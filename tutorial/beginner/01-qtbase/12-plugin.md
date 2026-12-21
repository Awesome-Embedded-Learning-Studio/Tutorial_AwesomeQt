---
title: "QPluginLoader：接口、加载和卸载插件"
description: "加载插件以前 Qt 替您查了什么，instance() 里面发生了什么，接口对不对为什么要靠 qobject_cast，元数据怎么不加载就读到，卸载和静态编译各有什么限制。行为对照 Qt 6.9.1 源码。"
classes:
  - QPluginLoader
  - QLibrary
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPluginLoader：接口、加载和卸载插件

QPluginLoader 管的是把一个编成动态库的插件在运行时装进您的程序，装好了就给您一个根对象的指针。加载普通动态库您用的是 QLibrary，它只替您拿符号地址，插件的身份检查、根对象的管理和出错原因的报告，这些活都归 QPluginLoader 管了，官方的文档，How to Create Qt Plugins 里讲的就是这套用法。接口怎么定、插件怎么写，咱们从最小的一段开始：

```cpp
// 接口头文件里：声明接口和它的标识符
Q_DECLARE_INTERFACE(TextProcessorInterface,
                    "org.example.TextProcessorInterface.1.0")

// 主程序里：加载并验证
QPluginLoader loader(pluginPath);
QObject *root = loader.instance();
auto *processor = qobject_cast<TextProcessorInterface*>(root);
if (processor)
    qDebug() << processor->process("hello");  // 输出: HELLO
```

## 加载以前，Qt 版本和调试配置就得对上

您把插件文件的路径交给 QPluginLoader，它没急着替您打开文件。头一步是扫插件的元数据段，扫描的时候连 dlopen 都不调，`.qtmetadata` 段是它直接在文件里找的（`qlibrary.cpp:745–747`）。元数据里记着插件编译时用的 Qt 版本号，主程序的 Qt 大版本必须和它一样，插件的小版本和补丁版本也不能超过主程序的（`qlibrary.cpp:784`），官方文档给它起的名字是 minor 允许老不允许新。主程序是 release 编译而插件是 debug 编译的时候（反过来也一样），检查同样过不了（`qlibrary.cpp:796–799`）。

任何一步没过的话，您从 `instance()` 拿到的就是 `nullptr`，`errorString()` 会把原因说给您听。配套工程里加载一个不存在的文件，咱们跑出来的错误信息是 `The shared library was not found.`，它的原文在 `qlibrary.cpp:772` 里。插件和主程序用的得是同一套 Qt 编译，根子在刚才的版本检查上，您换一个 Qt 版本重编插件，旧的插件文件装上去也是装不进的。

## instance() 里替您做了一次 load()

您可以直接调 `load()`，不过省掉它也是可以的，`instance()` 自己就会替您调（`qpluginloader.cpp:139–144`）。`load()` 把版本检查做完了以后，动态库是它加载的，从里面解析一个叫 `qt_plugin_instance` 的导出函数，拿到了手才能造根对象（`qlibrary.cpp:589–594`）。这个函数是 moc 替您生成的，每个用了 `Q_OBJECT` 和插件宏的类，编译完都替您带着一份。

`instance()` 给您的就是根组件对象的指针，根组件的删除不跟着 QPluginLoader 的析构走，要等到库卸载的时候才删（`qpluginloader.cpp:128–132`）。想手动清理的话，您调 `unload()`，卸载发生以前根对象会替您删好。

## 根对象只有一个，卸载会把它删掉

您对同一个插件文件造两个 QPluginLoader，分别调了 `instance()`，拿到的却是同一个对象。moc 生成的实例函数里放了一个静态的 QPointer，对象还在的时候返回的是它，不在了才新建（`qplugin.h:212–220`）。所以插件内部的全局状态，您从哪个 `instance()` 看进去，看到的都是同一份，您写插件的时候要按单例来想。

卸载的路数比加载谨慎。QPluginLoader 给自己设了 `PreventUnloadHint`（`qpluginloader.cpp:77`），引用计数归零的时候才真的卸库（`qlibrary.cpp:558–570`），卸库以前根对象就被 `delete` 掉了（`qlibrary.cpp:560`）。所以您从根对象 `qobject_cast` 出来的接口指针，在 `unload()` 以后就不能碰了，碰了就是悬空指针。多个 QPluginLoader 指着同一个文件的时候，您得每一个都调过 `unload()`，库才肯走卸载的路。

## 接口对不对，要靠 qobject_cast 而不是 IID 检查

一个常见的误会，是您以为 IID 字符串对不上，插件就装不进去了。咱们对着源码看，QPluginLoader 的加载检查只有 Qt 版本、调试配置和架构要求，IID 是不在名单里的（`qlibrary.cpp:782–802`）。`Q_PLUGIN_METADATA(IID ...)` 里的字符串被 moc 记进了插件的元数据（`qtmetamacros.h:56`），moc 处理它的时候只是把它编成元数据里的一个键（`qobject.cpp:1421–1422`），而加载器不检查它，成败也不受它的影响。

真正的类型检查发生在 `qobject_cast` 那里。`Q_DECLARE_INTERFACE` 替您的接口特化了一个 `qobject_cast`，它调对象的 `qt_metacast()`，把接口的 IID 字符串传进去比（`qobject.h:462–468`、`qobject.h:449`）。moc 给插件类生成的 `qt_metacast()` 里，带着 `Q_INTERFACES` 列的每个接口的字符串，比对上了就把转好的指针还给您，比对不上的话返回的就是 `nullptr`（`generator.cpp:505–512`）。所以接口头文件里的 IID 和插件里 `Q_INTERFACES` 认的那个，得出自同一个宏的定义，您手写两份字符串，大小写差了一个字母，`qobject_cast` 就给您全数返回 `nullptr`，插件装着也是用不上的。

这里也是 `static_cast` 害人的地方。`static_cast<TextProcessorInterface*>(root)` 是能编译过的，类型不对的时候转出来的是坏指针，您一调函数就崩了。`qobject_cast` 转不动的时候给的是 `nullptr`，您还能打印一句 `errorString()` 和类名定位原因。

## 不加载就能读的 metaData()

您想在加载以前知道插件是谁、支持什么，调 `metaData()` 就够了。官方注释里的说法是它又快又省、不用真的加载插件（`qpluginloader.cpp:151–154`），实现里读的就是扫描阶段解析好的元数据（`qpluginloader.cpp:156–161`）。返回的 QJsonObject 里有 `IID`、`className`、Qt 版本这些键，您也可以在 `Q_PLUGIN_METADATA(FILE "xxx.json")` 指定的 JSON 里放自己的键，比如您的插件版本、作者、依赖列表。加载以前的兼容性检查，靠的就是它：

```cpp
QPluginLoader loader(path);
QJsonObject meta = loader.metaData();
if (meta["version"].toInt() < REQUIRED_VERSION) {
    qDebug() << "插件太老，跳过:" << loader.fileName();
    return;
}
loader.load();
```

## 静态编译的 Qt 里用不了它

您的程序要是静态链接 Qt，QPluginLoader 就帮不上忙了，官方文档写明该场合的插件也得静态链接（`qpluginloader.cpp:69–72`），`setFileName()` 在该配置下给您一条警告就返回（`qpluginloader.cpp:311–314`）。静态插件的路数是链接期登记，`Q_IMPORT_PLUGIN(PluginName)` 展开出来的是一个全局对象，程序启动时它把插件的实例函数和元数据登记进一个全局表（`qplugin.h:194–202`），之后的加载走的是静态插件自己的通道。插件要不要做成静态的，您看部署的形态：插件随主程序发布、更新走整体安装包的话，静态的就省心了，插件由第三方交付、单独替换的话，动态的 QPluginLoader 才是给它的。

## 跑一跑配套的工程

入门示例是一个文本处理的小程序，咱们把两个插件放进 plugins 目录，一个替您转大写，一个替您反转字符串，主程序发现了它们就加载，用接口把输入处理了一遍，末尾还演示了读元数据和加载失败的报错。

```bash
cmake -S src/examples/beginner/01-qtbase/12-plugin-beginner -B build/12-plugin-beginner
cmake --build build/12-plugin-beginner
./build/12-plugin-beginner/12-plugin-beginner
```

咱们在 6.12 的动态库上跑出来的关键几行是这样的：

```text
成功加载: "Text Reverser" v "1.0.0"
  测试: "libreverse_plugin.so" -> "os.nigulp_esreverbil"
成功加载: "Upper Case Converter" v "1.0.0"
  测试: "libuppercase_plugin.so" -> "LIBUPPERCASE_PLUGIN.SO"
完整元数据 JSON: "{\"IID\":\"org.example.TextProcessorInterface.1.0\",\"archlevel\":1,\"className\":\"ReversePlugin\",\"debug\":false,\"version\":396288}"
插件 IID: "org.example.TextProcessorInterface.1.0"
预期的错误（文件不存在）: "The shared library was not found."
```

有一处看点您跑的时候会注意到，示例想打印插件的类名，却拿 `metaData["className"]` 当对象取了 `stringValue`，而元数据里 `className` 是个纯字符串键，所以那一行打出来是空的。示例代码咱们不改，您读元数据的时候取 `meta["className"].toString()`，就能拿到 `ReversePlugin` 了。

进阶示例演示的是版本协商和加载失败的情形，插件是用内联对象模拟的，`QPluginLoader` 的 load/unload 流程照真实的插件走，您跑一遍就能看到三条路：

```bash
cmake -S src/examples/advanced/01-qtbase/12-plugin-advanced -B build/12-plugin-advanced
cmake --build build/12-plugin-advanced
./build/12-plugin-advanced/12-plugin-advanced
```

您会看到插件版本 1、要求版本 1 的时候加载放行，要求版本 99 的时候被拒了，对着不存在的文件 `load()` 返回 false、`unload()` 也返回 false，这和上面源码里写的引用计数是一致的。

## 另见

- [速查：QPluginLoader](/cheatsheet/01-qtbase/12-plugin)，加载、验证接口、读元数据和错误处理的速查卡。
- [教程：从导出格式设计插件接口：QPluginLoader、版本协商与加载失败](/gui/17-apps-that-change/08-export-plugin-interface)，三种加载失败的情形都在终端里打印出原因。
- [教程：为数据源保留替换入口，用本地记录重放一次设备断连](/gui/17-apps-that-change/07-data-source-swap-and-replay)，接口替换数据源的完整做法。
- [源码分析：QPluginLoader 源码拆解](/expert/01-qtbase/12-plugin-loader-expert)，加载校验、元数据格式和 QFactoryLoader 的目录扫描。
- [文档：QPluginLoader（Qt 6）](https://doc.qt.io/qt-6/qpluginloader.html)，[QLibrary](https://doc.qt.io/qt-6/qlibrary.html)，[How to Create Qt Plugins](https://doc.qt.io/qt-6/plugins-howto.html)。
