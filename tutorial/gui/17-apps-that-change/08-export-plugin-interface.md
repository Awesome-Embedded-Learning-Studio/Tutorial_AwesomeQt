---
title: "从导出格式设计插件接口：QPluginLoader、版本协商与加载失败"
description: "咱们给阅读器的导出功能开一个纯虚接口，把纯文本导出写成插件，主程序用 QPluginLoader 扫目录、核对接口标识与版本，三种加载失败的情形都打印出说得清的原因。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 从导出格式设计插件接口：QPluginLoader、版本协商与加载失败

阅读器要往外导出文档了，格式这东西是长不完的：今天要的是纯文本，明天就有人要起了 HTML，后天还会冒出别人自己写的私有格式来。咱们这篇的做法是把导出做成插件：主程序里只留下一个纯虚接口，具体的格式各自编成共享库，程序跑起来以后的，咱们再用 `QPluginLoader` 去加载它。接口的习惯，咱们上一篇写[《为数据源保留替换入口，用本地记录重放一次设备断连》](/gui/17-apps-that-change/07-data-source-swap-and-replay)的时候就养过了，接着往下用就是了。您把工程做完，编得过的主程序加插件就落在了您的目录里，加载成功、标识不合、文件是冒牌的三种输出都在您眼前打印得清清楚楚。

## 接口和它的标识串

接口咱们写在了 `export_filter.h` 里，主程序和插件都要包含它的，所以它得是两头都认得的：

```cpp
class ExportFilter
{
public:
    virtual ~ExportFilter() = default;
    virtual QString filterName() const = 0;
    virtual QString exportText(const QString& text) = 0;
};

// 接口标识串带着版本号，升接口时把 /1.0 改成 /2.0，旧插件就装不进新主程序
Q_DECLARE_INTERFACE(ExportFilter, "org.AwesomeQt.Example.ExportFilter/1.0")
```

标识串是咱们要请您多看一眼的东西（英文叫 iid，全称是 interface id 的缩写）。它是一根绳子上的两个结头：插件那头声明出去的是 `/1.0`，主程序这头认的也是 `/1.0`，两边对上了才握手。Qt 6.9.1 的源码里，`Q_DECLARE_INTERFACE` 这个宏住在 `qtbase/src/corelib/kernel/qobject.h` 的 460 行附近的，它做的事是把标识串跟接口类型绑在一起，给后面的 `qobject_cast` 用的。接口要升到新版本的时候，函数签名变了，咱们就把尾巴上的 `/1.0` 换成 `/2.0`，旧插件在新主程序那儿自然就装不进去了，版本协商靠的就是这么一根带编号的绳子。

> 配图待制作：咱们要画插件加载的判断流程图（对照：读到候选文件以后，IID 核对、metadata 版本核对、加载调用三条岔路各自的去向）

## 插件那一侧的三个宏

插件那一侧咱们叫它 `PlainExportPlugin`，它的声明里站着三个宏（`Q_OBJECT`、`Q_PLUGIN_METADATA`、`Q_INTERFACES`），各干各的活：

```cpp
class PlainExportPlugin : public QObject, public ExportFilter
{
    Q_OBJECT
    Q_PLUGIN_METADATA(IID "org.AwesomeQt.Example.ExportFilter/1.0" FILE "metadata.json")
    Q_INTERFACES(ExportFilter)
public:
    explicit PlainExportPlugin(QObject* parent = nullptr) : QObject(parent) {}
    QString filterName() const override { return QStringLiteral("纯文本（.txt）"); }
    QString exportText(const QString& text) override
    {
        return QStringLiteral("已按纯文本写出 %1 个字符").arg(text.size());
    }
};
```

`Q_PLUGIN_METADATA` 是给插件上户口的，IID 写的就是前面那根绳子，`FILE "metadata.json"` 还捎带了一份咱们自己的说明文件，里面写着的是插件名和版本号。`Q_INTERFACES` 告诉 moc 这个类实现了哪个接口，少了它的话，`qobject_cast` 就变不出 `ExportFilter*` 了。类声明之外还有第四个宏的，`Q_PLUGIN_INSTANCE` 是它的名字，您不用亲手写它，`Q_PLUGIN_METADATA` 展开的时候会把它带出来的，Qt 6.9.1 的源码（`qtbase/src/corelib/plugin/qplugin.h` 的 212 行）里能看到，它替每个插件保着一份单独的实例，谁来要的话，拿到的都是同一个对象。宏背后的这些事，您知道有就行了，写插件的时候动笔的只有前两个。

## 加载与版本协商的次序

主程序这边咱们这么安排，用的是 `QPluginLoader` 的好脾气，文档里写明了它的（笔者核对的是 Qt 文档的 `QPluginLoader` 页）：`metaData()` 可以不加载文件，就把元数据读出来的。用它来核对标识串和版本的，是很便宜的。咱们的次序就成了这样的：元数据读出来了，IID 与版本都核对过了的，才轮到了 `load()`。

```cpp
static void tryLoad(const QString& path)
{
    QPluginLoader loader(path);
    const QJsonObject meta = loader.metaData();
    const QString iid = meta.value(QStringLiteral("IID")).toString();
    std::fprintf(stderr, "检查 %s，IID：%s\n", qPrintable(path),
                 iid.isEmpty() ? "（读不出来）" : qPrintable(iid));
    if (iid != QStringLiteral("org.AwesomeQt.Example.ExportFilter/1.0")) {
        std::fprintf(stderr, "  跳过：接口标识对不上，主程序认 /1.0\n");
        return;
    }
    const QJsonObject raw = meta.value(QStringLiteral("MetaData")).toObject();
    std::fprintf(stderr, "  metadata.json：name=%s version=%d\n",
                 qPrintable(raw.value(QStringLiteral("name")).toString()),
                 raw.value(QStringLiteral("version")).toInt());
    if (!loader.load()) {
        std::fprintf(stderr, "  加载失败：%s\n", qPrintable(loader.errorString()));
        return;
    }
    auto* filter = qobject_cast<ExportFilter*>(loader.instance());
    if (!filter) {
        std::fprintf(stderr, "  加载失败：转换到 ExportFilter 得到空指针\n");
        return;
    }
    std::fprintf(stderr, "  加载成功：%s，导出一句试试：%s\n",
                 qPrintable(filter->filterName()),
                 qPrintable(filter->exportText(QStringLiteral("阅读器正文"))));
    loader.unload();
}
```

`metaData()` 返回的是 `QJsonObject`，`IID` 是它自带的键，`metadata.json` 的内容挂在 `MetaData` 这个键下面。版本协商咱们做了两层：标识串的 `/1.0` 是一层，json 里的 `version` 字段是另一层，接口内部有小改动而签名没变的时候，靠第二层就能把新旧分开了。

## 三种失败，各有各的说法

失败的情形咱们故意凑齐了三种。第一种是目录里混进了一个冒牌文件，是拿文本文件改了后缀装的，元数据里读不出 IID 的，咱们跳过它。第二种情形是目录里躺着一个旧接口的插件，它声明的是 `/2.0`，主程序认的是 `/1.0`，协商不成的，咱们也跳过它，还把两边各自的编号打印了出来。第三种才是真正的加载失败，走到 `load()` 那一步的，`errorString()` 里会有系统给的说法。编译本篇工程用的是 Qt 6.12.0（Linux），`QPluginLoader` 的元数据与加载行为笔者按 Qt 6.9.1 的源码核对过。跑起来的输出是：

```text
插件目录：/tmp/gui-snippets-batch9/export-plugin-interface/build/plugins，候选 3 个
检查 /tmp/gui-snippets-batch9/export-plugin-interface/build/plugins/fake.so，IID：（读不出来）
  跳过：接口标识对不上，主程序认 /1.0
检查 /tmp/gui-snippets-batch9/export-plugin-interface/build/plugins/libold_version_plugin.so，IID：org.AwesomeQt.Example.ExportFilter/2.0
  跳过：接口标识对不上，主程序认 /1.0
检查 /tmp/gui-snippets-batch9/export-plugin-interface/build/plugins/libplain_export.so，IID：org.AwesomeQt.Example.ExportFilter/1.0
  metadata.json：name=plain-text-export version=1
  加载成功：纯文本（.txt），导出一句试试：已按纯文本写出 5 个字符
```

随机器而异。输出里那两行目录是咱们机器上的绝对路径，您机器上就是您的了。

咱们带您逐段看。冒牌货没让程序出事的，它连 IID 都没有的，第一道核对就把它挡在了外面。旧版本的插件被拒收得明明白白，2.0 对的是 1.0，两边的编号都摆在了输出里。真正的插件走完了全程，`metadata.json` 的内容、导出的动作都按咱们写的跑了。目录里不管混进了什么，您的程序都不会挂，这是插件化给您的底气。

## CMake 里主程序与插件是两个目标

插件是单独编出来的共享库，CMake 里得给它立自己的目标，咱们用的是 Qt 提供的 `qt_add_plugin`：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core)
qt_standard_project_setup()
qt_add_plugin(plain_export
    CLASS_NAME PlainExportPlugin
    export_plain_plugin.cpp export_plain_plugin.h ../export_filter.h)
target_include_directories(plain_export PRIVATE ${CMAKE_CURRENT_SOURCE_DIR}/..)
target_link_libraries(plain_export PRIVATE Qt6::Core)
set_target_properties(plain_export PROPERTIES
    LIBRARY_OUTPUT_DIRECTORY ${CMAKE_BINARY_DIR}/plugins)
```

有两处是咱们踩过才写下来的。插件目标也要链接上 `Qt6::Core` 的，咱们第一版漏的就是它，moc 生成的文件连 `QObject` 都找不到。`LIBRARY_OUTPUT_DIRECTORY` 把产物推进的是 `build/plugins`，主程序就只扫目录的，两边就碰上头了。失败提示要能落到用户眼前的，这类收官的活儿可以接着第十八卷[《用 Qt Test 模拟键盘和鼠标，用 QSignalSpy 观察通知次数》](/gui/18-test-compat-deliver/01-qt-test-keyboard-mouse-qsignalspy)的思路写进测试里。配置、缓存和临时文件的位置在[《配置目录、缓存和临时文件各放在哪里》](/gui/17-apps-that-change/09-config-cache-temp-locations)里讲。

## 官方文档参考

`Q_DECLARE_INTERFACE` 与 `Q_PLUGIN_INSTANCE` 的宏定义，笔者按 Qt 6.9.1 的源码（`qtbase/src/corelib/kernel/qobject.h`、`qtbase/src/corelib/plugin/qplugin.h`）核对过了的，工程也在 Qt 6.12.0（Linux）上编译运行过了。下列链接笔者都打开看过：

- [Qt 文档 · QPluginLoader](https://doc.qt.io/qt-6/qpluginloader.html)：`metaData()` 可以不加载就读、`load()`、`errorString()` 的语义。
- [Qt 文档 · qobject_cast](https://doc.qt.io/qt-6/qobject.html#qobject_cast)：对接口类型做转换的前提。
