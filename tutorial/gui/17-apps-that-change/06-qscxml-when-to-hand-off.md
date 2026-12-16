---
title: "需要把状态图交给外部工具时，再考虑 Qt SCXML"
description: "咱们把第 5 篇那台六状态八转换的 ImportStateMachine 写成一份 SCXML 文件，让 qscxmlc 生成状态机类跑一遍完整脚本，再看看状态图什么时候值得交给代码以外的工具。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 需要把状态图交给外部工具时，再考虑 Qt SCXML

上一篇[《用 Qt State Machine 表达暂停、恢复与失败重试》](/gui/17-apps-that-change/05-qstatemachine-pause-resume-retry)的结尾留了个问题，问的是流程大到外部工具也要读的时候怎么办，咱们现在就来办它。办的办法，是咱们把第 5 篇的导入机写成了一份 SCXML 文件（SCXML 的全称是 State Chart XML，一种描述状态图的 XML 格式，W3C 有公开的规范），再让 Qt 的编译工具 `qscxmlc` 把它生成一个 C++ 类，编进工程里跑了完整脚本。图要是需要交给代码以外的人或者工具，比如画设计图的人、写用户手册的人，代码就不够用了，像这样的一份文件就是给它们的。您跟着把工程跑完，最小路径就随时能复现了，什么时候值得搬、什么时候不值得，咱们把自己用下来的判断也摆在了篇尾。

## 同一台导入机，两种写法并排放着看

第 5 篇的 `ImportStateMachine` 里立了六个状态、八条转换，状态与转换都写在了 C++ 源码里，咱们节选它的两条边来看：

```cpp
// 第 5 篇的写法（节选）：状态与转换都在 C++ 源码里
idle_state_->addTransition(this, &ImportStateMachine::startRequested,
                           running_state_);
```

咱们把同一幅图换进 SCXML 的写法，八个转换都留在了文件里：

```xml
<scxml xmlns="http://www.w3.org/2005/07/scxml" version="1.0" initial="idle" name="ImportMachine">
  <state id="idle">
    <transition event="command.start" target="running"/>
  </state>
  <state id="running">
    <transition event="command.pause" target="paused"/>
    <transition event="command.fail" target="retry_wait"/>
    <transition event="command.finish" target="done"/>
  </state>
  <state id="paused">
    <transition event="command.resume" target="running"/>
  </state>
  <state id="retry_wait">
    <transition event="command.fail" target="failed"/>
    <transition event="command.retry" target="running"/>
  </state>
  <state id="failed">
    <transition event="command.retry" target="running"/>
  </state>
  <final id="done"/>
</scxml>
```

`<scxml>` 标签里的 `name` 属性不是摆设，`qscxmlc` 会拿它当生成的类名，所以咱们写的是 `ImportMachine`。您对着第 5 篇的八条 `addTransition` 逐条数过来，SCXML 里的转换是一条没有少的。失败信号挂两条边的两段路设计也照搬了：`command.fail` 在 running 与 retry_wait 各有一条边，前者走到了 retry_wait 里，后者落到了 failed 里。两种写法表达的是同一件事。C++ 版本的好处，是它跟其余的 C++ 代码贴在一起，跳转和断点都留在了源码里。SCXML 版本的好处，是图本身成了一份独立的文件，编辑器、画图工具、文档生成器都读得了它，用不着谁再去解析 C++ 了。

> 配图待制作：咱们把导入流程的状态图做成一页对照（对照：第 5 篇 QStateMachine 代码里的六状态八转换，右边 SCXML 文件里对应的 state 与 transition 元素）

## qscxmlc 生成一个类，CMake 里一行接上

生成这一步不需要您手动跑命令，CMake 把它接进了构建过程。Qt 提供的函数叫 `qt6_add_statecharts`，咱们在 CMakeLists.txt 里写下这几行：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core Scxml)
qt_standard_project_setup()
qt_add_executable(import-scxml main.cpp)
qt6_add_statecharts(import-scxml import_machine.scxml)
target_link_libraries(import-scxml PRIVATE Qt6::Core Qt6::Scxml)
```

构建的时候，`qscxmlc` 会读 `import_machine.scxml` 的内容，在构建目录里生成出了 `import_machine.h` 和 `import_machine.cpp`，咱们在 `main.cpp` 里直接 `#include "import_machine.h"`，就能用上生成的 `ImportMachine` 类了。驱动它的代码是下面这样：

```cpp
#include "import_machine.h"

static void reportState(ImportMachine* machine)
{
    const char* names[] = { "idle", "running", "paused", "retry_wait", "failed", "done" };
    for (const char* name : names) {
        if (machine->isActive(QString::fromLatin1(name))) {
            std::fprintf(stderr, "状态机到达：%s\n", name);
            return;
        }
    }
}

int main(int argc, char* argv[])
{
    QCoreApplication app(argc, argv);
    ImportMachine machine;
    QObject::connect(&machine, &QScxmlStateMachine::reachedStableState, &machine,
                     [&machine] { reportState(&machine); });
    QObject::connect(&machine, &QScxmlStateMachine::finished, &app,
                     [] { std::fprintf(stderr, "状态机已结束，退出\n"); QCoreApplication::quit(); });
    QTimer::singleShot(2000, &app, [] { QCoreApplication::exit(2); });
    QTimer::singleShot(0, &machine, [&machine] { machine.start(); });
    QTimer::singleShot(20, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.start")); });
    QTimer::singleShot(40, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.pause")); });
    QTimer::singleShot(60, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.resume")); });
    QTimer::singleShot(80, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.fail")); });
    QTimer::singleShot(100, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.retry")); });
    QTimer::singleShot(120, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.fail")); });
    QTimer::singleShot(140, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.fail")); });
    QTimer::singleShot(160, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.retry")); });
    QTimer::singleShot(180, &machine, [&machine] { machine.submitEvent(QStringLiteral("command.finish")); });
    return app.exec();
}
```

这里有个咱们自己碰上的次序问题要交给您。最初那一版把 `machine.start()` 和九颗请求都排在了 `exec()` 以前，结果每次运行，机器都一动不动地停在 idle。文档（笔者核对的是 Qt 文档的 `QScxmlStateMachine` 页）写着它需要事件循环才能正常工作，咱们的观察也吻合：把起步和提交全都挪进 `QTimer::singleShot`，让它们落到事件循环里去跑了，转换就逐个发生了。您复现的时候要是发现机器一动不动，那就查一查事件是不是在事件循环转起来以前就交出去了。

编译本篇工程用的是 Qt 6.12.0（Linux），SCXML 的行为与生成的类结构，笔者按 Qt 6.9.1 的源码（qt_src/qt6.9.1/qtscxml/）核对过。咱们跑完整脚本，输出的次序跟第 5 篇的打印是逐行对应的：

```text
状态机到达：idle
状态机到达：running
状态机到达：paused
状态机到达：running
状态机到达：retry_wait
状态机到达：running
状态机到达：retry_wait
状态机到达：failed
状态机到达：running
状态机到达：done
状态机已结束，退出
```

咱们带您对照第 5 篇逐行读的。起步进了 idle，`command.start` 把机器带进了 running，`command.fail` 让它落进了 retry_wait，重试把它送回了 running，第二次失败又落进了 retry_wait，等待里再来一次失败的，才落到了 failed 里，等从 failed 里重试了，就回到了 running，最后的 `command.finish` 送它进了终态，`finished` 信号就响了，程序也退出了。同一幅图走出了同一条路，咱们换掉了写法，脚本走的还是同一条路。

## 什么时候值得搬，什么时候不值得

笔者的判断可以压成一句：图需要离开代码去旅行的时候，才值得咱们搬。具体的情形咱们数过三种。头一种情形是状态图由不做 C++ 的人维护，画图的人改了 SCXML，您的构建直接跟着更新，不用他来动源码了。第二种是图要进用户手册或者设计文档的情形，SCXML 文件本身就是一份机器可读的图，工具链是能直接吃它的。第三种是同一幅图要在运行时被重新解释的情形，换图走的是 `QScxmlStateMachine::fromFile` 的路，从文件把机器载入就行了，程序不用重新编译的。

反面咱们同样看得清楚。图很小、只服务一个窗口、没人拿它画文档的话，搬过去反而多了一层：工程多依赖一个 Scxml 模块，生成的代码住在构建目录里，调试的时候您要在 XML 和生成的 C++ 之间来回跳。本篇的导入机两边都在二十行上下，写哪一边咱们都没省下事来。还有一处代价不大但要记着的：`qscxmlc` 不认 `datamodel="cpp"` 这样的写法，它当场报了编译错误，咱们第一版就吃过这个亏，数据模型那套特性要按它支持的子集来写。

所以下一篇的设备源问题，咱们就不用状态图了，那是一个数据流动的活儿，接口是比图合适的，请您接着看[《为数据源保留替换入口，用本地记录重放一次设备断连》](/gui/17-apps-that-change/07-data-source-swap-and-replay)。

## 官方文档参考

SCXML 生成的类结构与 `submitEvent` 的行为，笔者按 Qt 6.9.1 的源码（qt_src/qt6.9.1/qtscxml/）核对，`qt6_add_statecharts` 的调用写法来自本机 Qt 6.12.0 自带的 CMake 宏定义，工程也在 Qt 6.12.0（Linux）上编译运行过了。下列链接笔者都打开看过：

- [Qt 文档 · QScxmlStateMachine](https://doc.qt.io/qt-6/qscxmlstatemachine.html)：`fromFile`、`submitEvent`、`reachedStableState` 与事件循环前提的说明。
- [Qt 文档 · Qt SCXML 模块](https://doc.qt.io/qt-6/qtscxml-index.html)：模块入口，含 SCXML 规范的对应说明。
