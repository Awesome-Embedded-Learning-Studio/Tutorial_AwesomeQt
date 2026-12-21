---
title: "QScxmlStateMachine：加载 .scxml 状态图和提交事件"
description: "这一页讲 QScxmlStateMachine 怎么把一份 .scxml 状态图加载进来跑起来，讲清加载失败时错误从哪里拿，事件提交进去什么时候才生效，状态的接收路子有哪几条，行为对照 Qt 6.9.1 源码。"
classes:
  - QScxmlStateMachine
  - QScxmlDataModel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QScxmlStateMachine：加载 .scxml 状态图和提交事件

QScxmlStateMachine 是 qtscxml 模块的引擎类，它加载一份用 SCXML 写的状态图文件，然后在事件循环里驱动着它跑起来了。SCXML 是 W3C 定的状态图 XML 语言，状态和转换的描述都写在 XML 里，您的 C++ 代码只管加载、提交事件和接收状态的变化。您想在 C++ 里亲手搭状态机的话，用的就是 QStateMachine 那一套，分工写在手册的 [QStateMachine](/beginner/05-other-modules/12-qtstatemachine) 一页。

咱们从最小的一段起步：

```cpp
#include <QScxmlStateMachine>

auto *machine = QScxmlStateMachine::fromFile(":/sm/trafficlight.scxml");
for (const auto &err : machine->parseErrors())
    qWarning() << err.toString();

machine->connectToState("green", this, &TrafficWindow::onGreen);
machine->start();
machine->submitEvent("next");
```

## 加载失败不返回空指针，start() 会一声不响地不跑

您按老习惯给 `fromFile()` 的返回值判空，把判断写成 `if (!machine)` 的样子，看着挺稳妥的，其实拦不住错误。文件打不开的时候，它自己造一个新的状态机对象，往对象里塞了一条 “cannot open for reading” 的错误，然后照样把这个对象返回给您（`qscxmlstatemachine.cpp:1394–1402`）。解析出错的路径也是一样的待遇，文档里写的是 “will always return a state machine”，它永远会给您一个机器（`qscxmlstatemachine.cpp:1413–1422`）。

错误收在 `parseErrors()` 的返回值里，列表的每个元素是一个 QScxmlError（`qscxmlstatemachine.cpp:1424–1428`）。更要紧的地方在 `start()` 里：它见到 `parseErrors()` 非空就直接返回了，连 `running` 属性的值都不变，您的程序不报错也不崩，状态机就是一动不动的（`qscxmlstatemachine.cpp:2276–2277`）。所以加载之后的检查不能落在判空上，咱们要过的是 `parseErrors()`，上面的创建代码就带了这段循环。

## submitEvent 提交的事件，本轮走完才处理

您在某个状态的回调里调了 `submitEvent("next")`，指望着状态能当场切过去的，回头去读 `activeStateNames()` 的时候，读到的还是老状态。事件其实并没有丢，它只是排进了队。`submitEvent(const QString &)` 造的是一个外部事件，交给了 `routeEvent()`（`qscxmlstatemachine.cpp:2057–2063`），最后落进了外部队列（`qscxmlstatemachine.cpp:489–495`）。

处理是在宏步循环里做的。一轮里只要还有能走的转换，它就接着往下走的。转换走不动了，它才去拿队列里的事件，内部队列的顺位在前头，外部队列的顺位在后面（`qscxmlstatemachine.cpp:586–605`）。队列空了、转换也走完了，它就发出了 `reachedStableState()`（`qscxmlstatemachine.cpp:621`）。所以回调里再提交的事件，至少要等下一轮的循环才被看见。您想把界面更新接在状态真正稳定之后，连的就是 `reachedStableState`。

## 接状态有三条路，entered 不在其中

习惯了 QStateMachine 的您会去找 `entered` 和 `exited`，QScxmlStateMachine 上其实没有这样两个信号。它自己声明的信号一共八个，和状态变化相关的只有 `reachedStableState` 和 `finished`（`qscxmlstatemachine.h:254–264`）。进了哪些状态、退了哪些状态，细粒度的版本走的是 QScxmlStateMachineInfo 的 `statesEntered` 和 `statesExited`，不过该类住在私有头文件里，随行的还有 `transitionsTriggered`（`qscxmlstatemachineinfo_p.h:72–76`）。

公开的路子是三条。头一条走的是 `connectToState()`，状态被激活的时候槽收到 `true`，退出的时候收到 `false`，`onEntry()` 和 `onExit()` 是它的辅助包装（`qscxmlstatemachine.h:87–127`、131–141）。要当场查的话走查询的路子，`isActive("green")` 问的是单个状态在不在活跃集里，`activeStateNames()` 一次列出的是全部活跃状态的名字，`compress` 参数管的是要不要把父状态压掉（`qscxmlstatemachine.h:84–85`）。日志的接法是第三条路子，SCXML 文件里的 `<log label="..." expr="..."/>` 不会往终端打字，它在事件循环里排队发出了 `log(label, msg)` 信号（`qscxmlexecutablecontent.cpp:397–414`），咱们连上这个信号才能看到日志，您的槽里收到的就是 label 和求值出来的字符串，想落终端的话就自己在槽里调 `qDebug()`。

## 数据模型有 null、ecmascript 和 cplusplus 三种

SCXML 允许状态机带自己的变量，变量的定义写在 `<datamodel>` 里，转换条件 `cond` 与动作 `<assign>` 读写的是它的值。Qt 的编译器按根元素的 `datamodel` 属性挑实现：属性空着或者写的是 `null`，用的就是无数据模型。根元素写的是 `ecmascript` 的话，用的就是 JS 实现。写的是 `cplusplus` 开头的话，用的就是生成出来的 C++ 类（`qscxmlcompiler.cpp:1402–1410`）。您挑的实现定下了变量能不能从 C++ 侧摸到，它的差别就在这里了。

`null` 是最省事的，代价是变量真的不存在，`scxmlProperty()` 查什么都返回空的 QVariant（`qscxmlnulldatamodel.cpp:239–242`）。`ecmascript` 的实现住在运行期插件里，状态机初始化的时候按 “ecmascriptdatamodel” 这个键把插件装了进来（`qscxmldatamodel.cpp:145–162`），插件内部的求值用的是 QJSEngine，表达式的语法就是咱们熟悉的 JS（`qscxmlecmascriptdatamodel.cpp:11–13`）。`cplusplus` 走的是 qscxmlc 代码生成，生成头文件的名字取自根元素 `name` 属性拼上 DataModel（`qscxmlcompiler.cpp:1407–1412`）。

C++ 侧的读写走的是 `dataModel()->scxmlProperty()` 和 `setScxmlProperty()`，咱们从 `dataModel()` 进去就能碰到它们，前者的返回值是 QVariant，后者带一个用来报错的 `context` 参数。变量只在状态图内部流转的话，`ecmascript` 配上 `cond` 与 `<assign>` 就够用了。变量要和您的界面同步的话，就得走 `setScxmlProperty()` 的路子从 C++ 侧写进去。

## 编译期生成还是运行时加载，类名从哪来

咱们在 CMake 里写 `qt6_add_statecharts()`，这个宏把 `.scxml` 交给了 qscxmlc 编译器，编译期生成一个新的 C++ 类，生成的头文件和源文件直接进您的目标（`Qt6ScxmlMacros.cmake:5–68`）。生成的类名默认取根元素 `name` 属性的值，没写 `name` 的话才退回文件名，您也可以用 `--classname` 选项把名字定下来（`qscxmlc.qdoc:37`、72–74）。Qt 自带的交通灯例子里，`statemachine.scxml` 的根元素写着 `name="TrafficLightStateMachine"`，静态例子的 C++ 代码里实例化的正是 `TrafficLightStateMachine machine;`。

运行时加载的 `fromFile()` 走的是另一条路，它拿到的是基类指针，改状态图不用重编您的程序，代价是没有生成类上的强类型接口。两种方式其实并不冲突，原型阶段咱们用 `fromFile()` 跑通它，结构定了再切到编译期生成，也是常见的走法。

## 另见

- [速查：QScxmlStateMachine](/cheatsheet/05-other-modules/13-qtscxml)，加载、提交事件和数据模型读写的速查卡。
- [手册：QStateMachine](/beginner/05-other-modules/12-qtstatemachine)，在 C++ 里搭状态机的那一套。
- [教程：用 Qt State Machine 表达暂停、恢复与失败重试](/gui/17-apps-that-change/05-qstatemachine-pause-resume-retry)，六状态八转换的完整脚本。
- [文档：QScxmlStateMachine（Qt 6）](https://doc.qt.io/qt-6/qscxmlstatemachine.html)，[QScxmlDataModel](https://doc.qt.io/qt-6/qscxmldatamodel.html)，[QScxmlCompiler](https://doc.qt.io/qt-6/qscxmlcompiler.html)，[Qt SCXML 模块总览](https://doc.qt.io/qt-6/qtscxml-index.html)。
