---
title: "QStateMachine：异步启动、转换次序和属性恢复"
description: "start() 之后为什么没有马上进初始状态，信号转换核对的是什么，子状态和父状态的转换谁拦谁，assignProperty 什么时候写入、什么时候恢复，历史状态记的是哪一层，并行组有哪些讲究。行为对照 Qt 6.9.1 源码。"
classes:
  - QStateMachine
  - QState
  - QFinalState
  - QSignalTransition
  - QEventTransition
  - QHistoryState
  - QAbstractTransition
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QStateMachine：异步启动、转换次序和属性恢复

QStateMachine 管的是状态之间怎么切换，您把每个状态要改的属性和状态之间的转换登记进去，事件分发和属性同步就是它的活了。它的骨架是三个类，QState 是您登记属性和转换的地方，QStateMachine 其实自己兼着根状态，而 QFinalState 被进入之后整个流程就算结束了。要从外部工具里导入状态图的话，另一条路是走 Qt SCXML 的，手册里有 [Qt SCXML 状态图](/beginner/05-other-modules/13-qtscxml) 一页在讲它的用法。

咱们搭一个最小的状态机出来，十来行是够了的：

```cpp
#include <QStateMachine>
#include <QState>
#include <QFinalState>

auto *machine = new QStateMachine(this);
auto *idle = new QState();
auto *running = new QState();
auto *done = new QFinalState();
idle->assignProperty(startBtn, "enabled", true);
idle->addTransition(startBtn, &QPushButton::clicked, running);
machine->addState(idle);
machine->addState(running);
machine->addState(done);
machine->setInitialState(idle);
machine->start();
```

## start() 写下去，状态没有马上进去

您在构造函数里把机器搭好、调了 `start()`，紧接着就去读按钮的状态，所以 `enabled` 还没有变，`entered()` 其实也还没有响。原因在 `start()` 的实现里，它把启动动作用 `Qt::QueuedConnection` 排进了事件队列（`qstatemachine.cpp:2631–2648`），真正的初始化和进入初始状态是要等事件循环转到它才发生的（`qstatemachine.cpp:1745–1772`）。所以机器是没有事件循环就跑不起来的，主线程里咱们交给 `QApplication::exec()`，控制台程序里就是 `QCoreApplication::exec()` 了。

写法上您顺着机器的节奏来，您搭完机器就返回，`started()` 之后属性就都就位了。您要是在 `start()` 之后马上就要读状态，把它连到 `started()` 上就等价于等机器进完初始状态了。

## 信号转换核对的是发送者和信号序号

`addTransition()` 带信号指针的重载，背后生成的是一个 QSignalTransition 对象（`qstate.cpp:323–349`），转换是登记在出发状态上的。事件到达的时候咱们看它核对的两项，事件里带的发送者要和登记的发送者是同一个对象，事件的信号序号要和登记的序号相等（`qsignaltransition.cpp:201–212`）。所以同一个按钮的 `clicked` 发出来，只有当前活跃状态上登记过的转换才检查得到它，不活跃的状态上挂着同一条转换是不起作用的。

转换要加条件的时候，官方给的路径是继承 QSignalTransition 重写 `eventTest()`，“输入框非空才允许提交”这样的判断就是写在里面的。事件传进来的时候，包在里面的实际参数是您能拿到的，判断就用它们（`qsignaltransition.cpp:39–42` 的示例讲的就是这个做法）。

## 自定义事件靠 postEvent，转换类自己写

信号够不着的事件走的是机器的 `postEvent()`（`qstatemachine.h:109`），定时到点、协议消息都是它管的。事件进去之后走的是同一套转换选择，不过匹配它的不再是 QSignalTransition 了，而是您自己写的转换类。QEventTransition 是官方提供的通用版本，事件源和事件类型是构造函数给的，`setEventSource()` 定的是事件从哪个对象来（`qeventtransition.h:26`）。

您自定义的事件类型官方类是帮不上的，匹配的转换类要您自己从 QAbstractTransition 继承下来写，`eventTest()` 里返回真就表示转换是成立的。配套的进阶示例里就是这么写的，您去看 `src/examples/advanced/05-other-modules/12-qtstatemachine-advanced/` 就能对上号。

## assignProperty 什么时候写入，什么时候恢复

微步说的是一次转换的完整执行，源码里的叫法是 microstep，咱们看它是分三段走完的，退出旧状态、执行转换的内容、进入新状态（`qstatemachine.cpp:633–677`）。进入那一段里属性是写在 949 行的，`entered()` 是在 954 行发的，所以您的 `entered()` 槽里读到的属性已经是新值了。退出那一段是反过来的，`exited()` 是在 804 行发的，属性的恢复却要等到进入新状态的时候才写回去（`qstatemachine.cpp:653–659`、`qstatemachine.cpp:949`），所以 `exited()` 的槽里您读到的还是旧值。

默认的策略是不恢复的，状态退出之后属性就停在最后一次赋的值上了。您想让属性恢复进状态之前的值，就把机器的 `globalRestorePolicy` 设成 QState::RestoreProperties（`qstatemachine.cpp:141–146`），恢复的赋值会挂在进入的链上最外层的状态身上（`qstatemachine.cpp:653–659`）。嵌套的状态里同时设了同一个属性的话，生效的是最里面的赋值，恢复的值是被它盖住的。

咱们再补一点，属性上挂了动画的话，您把动画加到转换上，写入就推迟到动画结束之后了，`propertiesAssigned()` 信号就是为延迟写入准备的（`qstate.h:82`），没有动画的状态它进入完成之后马上就发。

## 子状态和父状态的转换谁拦谁

机器处于子状态的时候父状态也是活跃的，咱们把一个信号连在两层的转换上，一个信号连在两层的转换上，两边看起来都是匹配的，但是实际执行的只有一条。机器选转换的次序是从最深的活跃原子状态出发的，按自己、父状态、祖父状态的顺序挨个查，哪个状态上找到了匹配的就停在那里，不再往上查了（`qstatemachine.cpp:514–545`）。所以子状态的转换是更早被查到的，父状态上同名的转换是没有机会执行的。

您想让父状态的转换赢的话，就别在子状态上登记同一个信号的转换。多条转换被同时选中的话，机器还有一轮冲突清理要做的，来源是后代状态的把来源是上层状态的挤掉（`qstatemachine.cpp:597–612`），和上面的次序是同一件事的两种写法。

## 历史状态记的是哪一层

QHistoryState 是个占位用的状态，您把转换的目标写成它，意思就是回到上次离开父状态时待过的子状态。它记的东西是状态退出的时候写下的，浅历史只记父状态的直接子状态，深历史把活跃的原子后代都记下来（`qstatemachine.cpp:766–783`），两种类型的切换在 `setHistoryType()` 的参数里（`qhistorystate.h:23–27`）。

父状态的子状态又有子状态的话，浅历史记下的只是中间的一层，恢复的时候从中间按各自的初始状态往下走，最底层的现场是没有的。您要把整棵活跃链都恢复出来的话，就设成 QHistoryState::DeepHistory 好了。父状态一次都没进过、历史还是空的时，恢复走的是默认状态，`setDefaultState()` 指的就是它（`qhistorystate.h:16`）。

## 并行组和状态机自己不许并行

一个状态要同时管两条独立的线，连接状态和认证状态是典型的例子，子模式就设成 QState::ParallelStates 了（`qstate.h:29–30`），进入它的时候每个子状态组是同时活跃的。并行组上 `setInitialState()` 是没有意义的，源码里是直接拒绝并且给出警告的（`qstate.cpp:456–459`）。反过来也是一样的，设了初始状态之后再把子模式改成并行，初始状态就被清掉了（`qstate.cpp:492–496`）。警告碰到了的话，您要检查的就是该不该把它当并行组用。

容易出错的是把机器本身设成并行，QStateMachine 是继承自 QState 的，`setChildMode(QState::ParallelStates)` 编译是能过的，但是机器是带着错误跑不起来的，错误枚举里专门有一项是留给它的（`qstatemachine.cpp:2499–2503`）。所以并行是加在普通的状态组上的，机器自己保持默认的互斥模式，您就不会碰到它了。

## 进入终态之后 finished 从哪发出来

QFinalState 被进入之后机器是不马上停的。子状态里的终态触发的是父状态的 `finished()` 信号，这是在进入状态的流程里写死的（`qstatemachine.cpp:969–978`），您可以用它表达一个子流程是跑完了的，而流程接着从父状态往下走。顶层的终态进来之后，事件处理循环发现根状态下有终态是活跃的，就把处理停下来了，机器的 `finished()` 就是在这时候发的（`qstatemachine.cpp:1006–1019`）。

要是您把“回到初始”的逻辑连在机器的 `finished()` 上，顶层的终态一进去它就发了，子流程的 `finished()` 是碰不到它的。两层各连各的信号，流程也就不会乱了。

## 另见

- [速查：QStateMachine](/cheatsheet/05-other-modules/12-qtstatemachine)，创建、转换、属性赋值和层次状态的速查卡。
- [手册：Qt SCXML 状态图](/beginner/05-other-modules/13-qtscxml)，状态图用文件描述、交给框架导入的路子。
- [教程：给导入流程画状态图，找出不能再次点击的命令](/gui/17-apps-that-change/04-import-state-diagram)，枚举状态图怎么画，状态机是拿它起头的。
- [教程：用 Qt State Machine 表达暂停、恢复与失败重试](/gui/17-apps-that-change/05-qstatemachine-pause-resume-retry)，一台六个状态八条转换的机器完整跑一遍。
- [教程：需要把状态图交给外部工具时，再考虑 Qt SCXML](/gui/17-apps-that-change/06-qscxml-when-to-hand-off)，手写和导入的界线是怎么划的。
- [文档：QStateMachine（Qt 6）](https://doc.qt.io/qt-6/qstatemachine.html)，[QState](https://doc.qt.io/qt-6/qstate.html)，[QFinalState](https://doc.qt.io/qt-6/qfinalstate.html)，[QSignalTransition](https://doc.qt.io/qt-6/qsignaltransition.html)，[QEventTransition](https://doc.qt.io/qt-6/qeventtransition.html)，[QHistoryState](https://doc.qt.io/qt-6/qhistorystate.html)，[QAbstractTransition](https://doc.qt.io/qt-6/qabstracttransition.html)。
