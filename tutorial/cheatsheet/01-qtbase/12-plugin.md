---
title: "QPluginLoader 速查"
description: "QPluginLoader 怎么定义插件接口、怎么加载和验证、怎么读元数据、怎么拿错误信息，笔者按用法逐个讲。"
classes:
  - QPluginLoader
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPluginLoader 速查

QPluginLoader 在运行时把一个编成动态库的插件装进您的程序，装好了就给您一个根对象的指针。笔者在本页按用法把它的 API 讲一遍，开头是接口的定义和加载，往后是元数据、错误处理、自动发现和卸载的写法。行为和机制的解释都在手册页里，本页您只看怎么用。

## 定义接口，连同 IID

您要的接口就是一组纯虚函数，插件和主程序都包含它的头文件。`Q_DECLARE_INTERFACE` 给接口挂一个全局唯一的标识符字符串，而 `qobject_cast` 靠它来认接口：

```cpp
#include <QObject>
#include <QString>

class TextProcessorInterface {
public:
    virtual ~TextProcessorInterface() = default;
    virtual QString process(const QString &input) = 0;
    virtual QString name() const = 0;
};

#define TextProcessorInterface_iid "org.example.TextProcessorInterface.1.0"
Q_DECLARE_INTERFACE(TextProcessorInterface, TextProcessorInterface_iid)
```

IID 在您手里得是两个字面量完全一致，官方建议您用倒写的域名加接口名，版本变了就换它的后缀。

## 实现插件

您的插件类继承 QObject 和接口，带上 moc 要的 `Q_PLUGIN_METADATA` 和 `Q_INTERFACES` 两个宏，元数据和类型转换的代码就由 moc 替您生成了：

```cpp
class UpperCasePlugin : public QObject, public TextProcessorInterface {
    Q_OBJECT
    Q_PLUGIN_METADATA(IID TextProcessorInterface_iid
                      FILE "metadata.json")
    Q_INTERFACES(TextProcessorInterface)

public:
    QString process(const QString &input) override {
        return input.toUpper();
    }
    QString name() const override { return "Upper Case Converter"; }
};
```

两个宏缺了任何一个，`qobject_cast` 都给您返回 `nullptr`，插件装上了也是用不了的。`FILE` 指定的 JSON 里可以写版本、作者这些自己的键，您不写它也是行的。

## 加载并验证接口

`instance()` 把您的插件装进内存，返回根对象给您，您用 `qobject_cast` 把它转成接口的指针，转换失败时拿到的是 `nullptr`：

```cpp
#include <QPluginLoader>

QPluginLoader loader(pluginPath);
QObject *root = loader.instance();
if (!root) {
    qDebug() << loader.errorString();
    return;
}
auto *processor = qobject_cast<TextProcessorInterface*>(root);
if (processor)
    qDebug() << processor->process("hello");
```

转换类型您要用 `qobject_cast`，`static_cast` 就免了，后者在类型不对的时候转出的是坏指针，您一调函数就崩了。

## 加载以前读元数据

`metaData()` 不加载插件也是能读的，您拿它做兼容性检查，版本不合适您就跳过它：

```cpp
QPluginLoader loader(path);
QJsonObject meta = loader.metaData();
if (meta["version"].toInt() < 2)
    return;  // 太老，跳过
loader.load();
```

返回的 QJsonObject 里有 `IID`、`className`、Qt 版本，加上您在 `Q_PLUGIN_METADATA(FILE ...)` 的 JSON 里写的键。

## 扫描目录自动发现插件

您不硬编码路径的话，用 QDir 列出目录里的动态库文件，咱们逐个试着加载，接口对得上的收下，对不上的就跳过：

```cpp
QDir dir(app.applicationDirPath() + "/plugins");
QStringList filters;
#ifdef Q_OS_WIN
    filters << "*.dll";
#elif defined(Q_OS_MAC)
    filters << "*.dylib";
#else
    filters << "*.so";
#endif
dir.setNameFilters(filters);
for (const QFileInfo &fi : dir.entryInfoList(QDir::Files)) {
    QPluginLoader loader(fi.absoluteFilePath());
    if (qobject_cast<TextProcessorInterface*>(loader.instance()))
        loaded.append(loader.fileName());
    loader.unload();
}
```

路径您要用绝对路径，`QPluginLoader` 对不带目录的文件名会去 `QCoreApplication::libraryPaths()` 里找，找的地方和您想的不一定一样。

## 拿失败的原因

`errorString()` 返回最近一次失败的原因，文件不存在、Qt 版本不匹配、缺了 `qt_plugin_instance` 函数，说的都是人话，您打印出来就能定位：

```cpp
QPluginLoader loader(path);
if (!loader.load())
    qWarning() << loader.errorString();
```

加载失败时它是具体的英文描述，您没有失败记录的时候，它返回的是 `Unknown error`。

## 卸载插件

`unload()` 在没有别的 QPluginLoader 引用同一个文件的时候才真的卸库，卸库以前根对象就被删掉了，您从接口拿的指针不能再用：

```cpp
loader.unload();  // 根对象已删，processor 指针作废
```

您只想释放根对象、库留着的话，没有单独的 API，卸载是唯一的手动出口，其余的交给程序退出就行。

| 用途 | API | 一句话 |
| --- | --- | --- |
| 定义接口 | `Q_DECLARE_INTERFACE` | 给接口挂全局唯一的 IID |
| 实现插件 | `Q_PLUGIN_METADATA` + `Q_INTERFACES` | 缺一个 `qobject_cast` 就失败 |
| 加载取根对象 | `instance()` | 返回 `nullptr` 时问 `errorString()` |
| 转接口指针 | `qobject_cast` | 失败给 `nullptr`，不用 `static_cast` |
| 不加载读元数据 | `metaData()` | 返回 QJsonObject，做兼容性检查 |
| 拿失败原因 | `errorString()` | 人话描述，可直接打印 |
| 卸载 | `unload()` | 根对象被删，接口指针作废 |

## 另见

- [手册：QPluginLoader](/beginner/01-qtbase/12-plugin)，加载以前的版本检查、根对象的生存期和 IID 与 `qobject_cast` 的真实关系。
- [文档：QPluginLoader（Qt 6）](https://doc.qt.io/qt-6/qpluginloader.html)，[How to Create Qt Plugins](https://doc.qt.io/qt-6/plugins-howto.html)。
