---
title: "QScxmlStateMachine 速查"
description: "这张卡讲 QScxmlStateMachine 的常用写法，笔者按用法逐个讲，从加载启动讲到提交事件、接收状态和读写数据模型。"
classes:
  - QScxmlStateMachine
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QScxmlStateMachine 速查

QScxmlStateMachine 加载一份 `.scxml` 的状态图文件并驱动着跑，您在 C++ 侧提交事件、接收状态的变化就行。笔者在本页按用法把它的 API 讲了一遍，开头的一节是加载和启动，往后的几节依次是提交事件、接收状态和数据模型的读写。出错时会怎样、事件为什么排队，笔者都放在手册页里了，本页您只看怎么写。

## 加载 .scxml 文件并启动

状态图文件您放进资源里或者随程序一起分发，`fromFile()` 把它加载了进来，您加载完检查一遍 `parseErrors()`，干净了再启动：

```cpp
#include <QScxmlStateMachine>

auto *machine = QScxmlStateMachine::fromFile(":/sm/trafficlight.scxml");
for (const auto &err : machine->parseErrors())
    qWarning() << err.toString();   // 加载失败也返回机器，错误在这里
machine->start();
```

`fromFile()` 永远返回的是状态机，出错时错误收在 `parseErrors()` 的列表里，所以检查不能写成判空的样子。启动之前错误没清干净的话，状态机一声不响地不跑。`fromData()` 是它的兄弟，读的是 QIODevice 里的内容，参数里的文件名是报错时用的，咱们一般碰不到它。

## 提交事件触发转换

`.scxml` 里 `<transition event="next" target="green"/>` 等的就是一个叫 `next` 的事件，您在 C++ 侧用 `submitEvent()` 提交它：

```cpp
machine->submitEvent(QStringLiteral("next"));
machine->submitEvent(QStringLiteral("timer"), QVariantMap{{"seconds", 5}});  // 带数据
```

事件进的是外部队列，本轮走完了才被处理，所以您提交之后马上查状态，查到的还是旧值。带数据的版本把 QVariant 挂在了事件上，状态图里用 `_event.data` 取它的值。

## 接收状态变化

想知道某个状态进了还是退了，您拿 `connectToState()` 一句就把它连上了，槽里收到的是一个 bool：

```cpp
machine->connectToState("green", this, &TrafficWindow::onGreen);
machine->connectToState("red", this, [](bool active) {
    qDebug() << "red active:" << active;
});
```

您要当场查的话，`isActive("green")` 问的是单个状态，`activeStateNames()` 返回的是全部活跃状态的名字列表。界面更新要接在状态真正稳定的时刻，连的信号就是 `reachedStableState`，它在每轮事件处理完了之后发出。

## 接收 SCXML 的日志输出

状态图里写了 `<log label="sm" expr="'enter idle'"/>` 的话，输出是不会自己跑到终端上的，它以信号的形式出来，您连上才能见到：

```cpp
connect(machine, &QScxmlStateMachine::log,
        this, [](const QString &label, const QString &msg) {
    qDebug() << label << msg;
});
```

您连上之后，每个 `<log>` 的 label 和求值结果都会经过您的槽，想打到终端上、写进文件里还是显示在您的界面上，由您自己定。

## 读写状态图的变量

根元素 `datamodel="ecmascript"` 的状态机带自己的变量，C++ 侧的读写从 `dataModel()` 进去，咱们要的就在这里：

```cpp
auto *dm = machine->dataModel();
dm->setScxmlProperty("counter", 5, QString());
QVariant v = dm->scxmlProperty("counter");
```

`setScxmlProperty` 的第三个参数是报错用的上下文字符串，咱们在程序里调的话传空的就行。`datamodel` 写成 `null` 的话变量根本不存在，读写都拿不到东西的。

## 另见

- [手册：QScxmlStateMachine](/beginner/05-other-modules/13-qtscxml)，加载失败为什么不返回空指针、事件什么时候才被处理。
- [文档：QScxmlStateMachine（Qt 6）](https://doc.qt.io/qt-6/qscxmlstatemachine.html)，[QScxmlDataModel](https://doc.qt.io/qt-6/qscxmldatamodel.html)。
