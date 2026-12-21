---
title: "信号与槽 速查"
description: "connect 的四种写法、Qt::ConnectionType 的五个值、QMetaObject::Connection 的成员，笔者按用法逐个讲，每一张表都对着 Qt 6.9.1 的头文件标了行号。"
classes:
  - QObject
  - QMetaObject::Connection
current_status:
  title: 速查试稿待审
  detail: 笔者已按速查卡格式整理，正在打磨。
  variant: polishing
---

# 信号与槽 速查

信号与槽是 Qt 对象之间发通知的办法，`connect()` 的写法、连接类型和连接句柄，笔者在本页按用法讲一遍。这些写法的行为为什么会这样，笔者放在了手册页里，您在本页只看怎么用。

## connect 的函数指针写法

您要把一个信号接到成员函数上，您在 `connect()` 里传四个参数，发送者、信号、接收者、槽各自占了一个位置：

```cpp
#include <QObject>

connect(spinBox, &QSpinBox::valueChanged, this, &SettingsDialog::applyFontSize);
```

槽是 Lambda 的时候，您把 Lambda 放在槽的位置上，再给它配一个连接挂靠的 context 对象，它销毁了连接就自动断开：

```cpp
connect(spinBox, &QSpinBox::valueChanged, this, [this](int value) {
    previewLabel->setText(QString::number(value));
});
```

笔者把四种常用写法列在下面当速览，第三种的行为取自 `kernel/qobject.h:275–283`：

| 写法 | 连接类型 | 连接随谁断 |
| --- | --- | --- |
| `connect(sender, signal, receiver, slot, type)` | 由 `type` 决定，默认 `AutoConnection` | 发送者或接收者，任一销毁 |
| `connect(sender, signal, context, functor, type)` | 由 `type` 决定，默认 `AutoConnection` | 发送者或 context，任一销毁 |
| `connect(sender, signal, functor)` | 写死 `DirectConnection`，context 就是 sender | 发送者销毁 |
| `connect(sender, SIGNAL(...), receiver, SLOT(...), type)` | 由 `type` 决定 | 发送者或接收者，任一销毁 |

字符串写法您在新代码里就别用了，信号或者槽的名字拼错了，函数指针写法是编译不过的，字符串写法的报错要等到运行时才出现，报出来的内容是 `No such signal`、`No such slot`。

## 连接类型：Qt::ConnectionType

同一个信号上的槽，您想让它在哪个线程、什么时候执行，靠的是 `type` 这个参数。`BlockingQueuedConnection` 用在跨线程的时候，发射线程是原地等到槽执行完才返回的：

```cpp
connect(worker, &Worker::done, this, &MainWindow::onDone, Qt::QueuedConnection);
```

笔者把五个值的行为列在下面，分流的逻辑笔者标在了 `kernel/qobject.cpp:4090–4129`：

| 值 | 槽在哪个线程、什么时候执行 |
| --- | --- |
| `AutoConnection`，默认 | 发射时看接收者住不住在当前线程。住在就当场调用，不住就打包投到接收者线程的事件队列 |
| `DirectConnection` | 一律在发射信号的线程里当场调用 |
| `QueuedConnection` | 一律投到接收者线程的事件队列，等那个线程的事件循环来取 |
| `BlockingQueuedConnection` | 投递方式同上，发射线程原地等到槽执行完才返回。两个对象在同一线程时卡死，见手册页 |
| `UniqueConnection` | 和上面任意一个按位或。同一对信号槽已经连过，就不再连，Lambda 不适用 |

下面是笔者留下的组件，您可以切换连接类型，您也可以把接收者挪进工作线程再发射，看看槽走的是哪条路。

<SignalFlow />

## 连接句柄：QMetaObject::Connection

您要留着一条连接，等到以后好断开它的时候，接住 `connect()` 的返回值就行。句柄是能当真假判断用的，连接无效的时候它就是 `false`：

```cpp
QMetaObject::Connection conn = connect(btn, &QPushButton::clicked, this, &MainWindow::reload);
QObject::disconnect(conn);  // 只断这一条，同一信号上的其他连接不动
```

句柄的成员笔者列在下面（`kernel/qobjectdefs.h:654–695`）：

| 成员 | 作用 |
| --- | --- |
| `operator bool` | 这条连接还成立吗 |
| `QObject::disconnect(connection)`，这是 QObject 的静态函数 | 只断这一条，同一信号上的其他连接不动 |
| 拷贝 | 拷贝指向同一条连接，拿拷贝去 `disconnect()`，断的是原件 |

Lambda 是用不了 `UniqueConnection` 去重的，您要防重复连接的话，就得自己把句柄存进容器里了，连接之前判一下旧的还成不成立。

## 另见

- [手册：信号与槽](/beginner/01-qtbase/02-signal-slot)，`connect` 在哪个线程执行、排队连接的参数、UniqueConnection 对 Lambda 的处理，每一条都带实测。
- [文档（Qt 6）：Signals & Slots](https://doc.qt.io/qt-6/signalsandslots.html)，[QObject::connect](https://doc.qt.io/qt-6/qobject.html#connect)，[Qt::ConnectionType](https://doc.qt.io/qt-6/qt.html#ConnectionType-enum)，[QMetaObject::Connection](https://doc.qt.io/qt-6/qmetaobject-connection.html)。
