---
title: "QStateMachine 速查"
description: "QStateMachine 怎么创建、怎么加信号转换和事件转换、怎么用 assignProperty 改属性、怎么搭层次和并行状态，笔者按用法逐个讲。"
classes:
  - QStateMachine
  - QState
  - QFinalState
  - QSignalTransition
  - QEventTransition
  - QHistoryState
  - QAbstractTransition
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QStateMachine 速查

QStateMachine 是替您调度状态切换的，您登记状态和转换，事件分发就是它的活了。笔者在本页按用法把它的 API 讲一遍，创建的代码里连 CMake 的写法一起给您，往后依次是转换、属性赋值和层次并行的用法。它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建一台最小的机器

您在 CMake 的 find_package 里加上 StateMachine 组件，链接的时候写 Qt6::StateMachine 就行了：

```cpp
#include <QStateMachine>
#include <QState>
#include <QFinalState>

auto *machine = new QStateMachine(this);
auto *idle = new QState();
auto *running = new QState();
auto *done = new QFinalState();
machine->addState(idle);
machine->addState(running);
machine->addState(done);
machine->setInitialState(idle);
machine->start();
```

`setInitialState()` 定的是 `start()` 之后进的头一个状态，不设的话机器是拒绝启动的。状态都交给 `addState()` 之后就是归机器管的，您不用管它们的释放。

## 三种加转换的写法

信号触发的是最常用的，源对象、信号、目标状态一句就给全了，咱们平时接用户的操作，写的就是它：

```cpp
idle->addTransition(startBtn, &QPushButton::clicked, running);
```

它返回的是一条 QSignalTransition，守卫条件要加的话，您把判断写在继承下来的子类的 `eventTest()` 里就是了。转换触发之后的动作您写在 `triggered()` 信号的槽里，连法是下面这样的：

```cpp
auto *trans = idle->addTransition(startBtn, &QPushButton::clicked, running);
connect(trans, &QSignalTransition::triggered, this, [this]() {
    // 触发之后的动作写在这里
});
```

事件触发的转换用 QEventTransition，您把事件源和事件类型从构造函数给全：

```cpp
#include <QEventTransition>

auto *keyTrans = new QEventTransition(dialog, QEvent::KeyPress, running);
running->addTransition(keyTrans);
```

不带条件、进去就走的转换用的是目标状态的重载，您给它一个目标状态就成了：

```cpp
idle->addTransition(running);  // 返回一条无条件转换
```

三种写法的效果咱们放在一起看，转换都是登记在出发状态上的，轮得到它们的是状态活跃的时候。

## assignProperty，进状态自动改属性

每个状态下控件该是什么样，您把它们登记在状态上，进入的时候是机器替您写的：

```cpp
idle->assignProperty(startBtn, "enabled", true);
idle->assignProperty(stopBtn, "enabled", false);
idle->assignProperty(statusLabel, "text", "空闲");
```

参数是目标对象、Q_PROPERTY 的属性名和 QVariant 值，走属性系统的属性都是能写的，`enabled`、`text` 和 `visible` 是控件上常见的几个。属性上要挂过渡动画的话，您把动画加到转换上，属性值就是跟着动画走的。

## 子状态、历史状态和终态

子状态是您把父状态传进构造函数得来的，进入父状态的时候进的是它的初始子状态：

```cpp
auto *working = new QState();
auto *preparing = new QState(working);
auto *processing = new QState(working);
working->setInitialState(preparing);

auto *history = new QHistoryState(working);
history->setDefaultState(preparing);
working->addTransition(doneSignal, history);
```

您把转换的目标写成 QHistoryState 的话，效果就是回到上次离开时的子状态，嵌套的状态要整条恢复就再把 `setHistoryType(QHistoryState::DeepHistory)` 加上了。QFinalState 是终态的一种，顶层的终态被进入之后机器发的就是 `finished()` 了，父状态里的终态发的是父状态自己的 `finished()`。

## 并行组

一个状态要同时管两条线的时候，您把子模式设成并行，每个子组是同时活跃的：

```cpp
auto *connected = new QState(QState::ParallelStates);
auto *linkGroup = new QState(connected);
auto *authGroup = new QState(connected);
```

并行组是不设初始状态的，每个子组的内部各自排自己的状态和转换，您不用协调它们的次序的。

## 用 postEvent 驱动自定义事件

信号够不着的事件，咱们用机器的 `postEvent()` 就能把它们送进去：

```cpp
machine->postEvent(new QEvent(static_cast<QEvent::Type>(QEvent::User + 1)));
```

匹配它的转换类要您从 QAbstractTransition 继承下来自己写，`eventTest()` 里比的是事件类型。事件是排队处理的，`postEvent()` 调完就返回了，调用它的代码是不被阻塞的。

## 另见

- [手册：QStateMachine](/beginner/05-other-modules/12-qtstatemachine)，异步启动、转换次序和属性恢复的机制。
- [文档：QStateMachine（Qt 6）](https://doc.qt.io/qt-6/qstatemachine.html)，[QState](https://doc.qt.io/qt-6/qstate.html)，[QHistoryState](https://doc.qt.io/qt-6/qhistorystate.html)。
