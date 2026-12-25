---
title: "信号与槽：连接的写法、线程和寿命"
description: "几件常查的事：不带 context 的三参数 connect 在哪个线程里执行，自定义类型做排队连接的参数要不要登记，BlockingQueuedConnection 死锁前 Qt 说了什么，UniqueConnection 对 Lambda 管不管用。行为对照 Qt 6.9.1 源码。"
classes:
  - QObject
  - QMetaObject::Connection
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 信号与槽：连接的写法、线程和寿命

信号与槽是 Qt 对象之间发通知的办法。发通知的一方只声明发生了什么，谁在听、听完了做什么，它是不知道的，您用 `QObject::connect()` 建立连接，槽写成成员函数是可以的，写成 Lambda 或者普通函数也是可以的。

日常的连接咱们用两种写法就覆盖了，一种的槽是成员函数，另一种的槽是 Lambda：

```cpp
// 接收者是成员函数，四参数写法
connect(spinBox, &QSpinBox::valueChanged, this, &SettingsDialog::applyFontSize);

// Lambda 作槽，第三个参数是 context：this 销毁时连接自动断
connect(spinBox, &QSpinBox::valueChanged, this, [this](int value) {
    previewLabel->setText(QString::number(value));
});
```

两个写法的行为差别是本页好几节的主角，您往下看就有。完整工程笔者放在 `src/examples/beginner/01-qtbase/02-signal-slot-beginner/`，构建和运行的命令笔者写在了页尾的配套工程一节里。

## 类里没写 Q_OBJECT，连接和发射都在编译期报错

您用函数指针连接一个没有 `Q_OBJECT` 的类的信号，编译器报的是 `static assertion failed: No Q_OBJECT in the class with the signal`。您在成员函数里 `emit` 这个信号的话，链接器报的换成了 `undefined reference to NoMeta::boom(int)`。

报错的来历，咱们在连接的模板里能找到：那里有一条 `static_assert`，要求的条件是信号的类带 `Q_OBJECT`（`qobject.h:250–251`）。信号的函数体是由 moc 生成的，moc 处理的只有带 `Q_OBJECT` 的类，所以发射的时候是找不到函数体的。`signals:` 这个关键字展开之后就是 `public` 了，`emit` 展开之后是空的（`qtmetamacros.h:43`、`qtmetamacros.h:47`、`qtmetamacros.h:51`），所以类外也能 `emit`，在类外写 `emit s.pinged(7)` 是能编译的，槽照样收到了 7。

按 6.9.1 的头文件，连接的这一步在编译期就被拦住了，信号是永远连不上的。您继承了 QObject 的类，头一件事写上的就是 `Q_OBJECT`。

## SIGNAL 和 SLOT 宏里写错名字，到运行时才知道

槽名拼错了的话，运行时出的是 `QObject::connect: No such slot Receiver::tkae(int)`，`connect()` 返回了 `false`。信号名拼错了的话，出的是 `QObject::connect: No such signal Sender::pingd(int)`。您换成函数指针写法的话，同样的拼写错误是编译不过的，错在了哪一行编译器会直接指出来。

所以您的新代码用函数指针写法。要连的信号有重载的时候，您用 `QOverload<参数类型>::of(&类::信号)` 指明是哪一个。Qt 6 砍掉了 Qt 5 时代一批带重载的常用信号，比如 `QComboBox::currentIndexChanged` 只剩下了 `int` 版本，带重载的例子现在有 `QCompleter::activated`。

两条路径在发射阶段的差别是很小的，咱们顺着连接建立的地方走一遍。函数指针写法要发送者的元对象按函数指针反查出信号的编号，一路查到了基类才停（`qobject.cpp:5240–5249`）：

```cpp
    int signal_index = -1;
    void *args[] = { &signal_index, signal };
    for (; senderMetaObject && signal_index < 0; senderMetaObject = senderMetaObject->superClass()) {
        senderMetaObject->static_metacall(QMetaObject::IndexOfMethod, 0, args);
        if (signal_index >= 0 && signal_index < QMetaObjectPrivate::get(senderMetaObject)->signalCount)
            break;
    }
```

应答它的是 moc 生成的代码。字符串写法是您在连接建立的时候按名字查出编号的，之后发射用的就是编号了（`qobject.cpp:4125–4126`），名字到编号的匹配只在 `connect()` 那一次发生。

## 不带 context 的三参数 connect，Lambda 一律在发射信号的线程里执行

您用 `connect(sender, signal, functor)` 连了一个 Lambda，在另一个线程里发射信号的时候，Lambda 当场就在那个线程里执行了，它是不等主线程的。

咱们读这个重载的实现，它把 sender 当成了 context，连接的类型是写死成了 `DirectConnection` 的（`qobject.h:275–283`）。

```text
三参数 connect(sender, signal, lambda)，在别的线程里发射、join 之后立刻看: Lambda 已经跑过，跑在发射线程里
四参数 connect，接收者住在主线程，在别的线程里发射后、跑事件循环之前: 槽被调 0 次
跑一轮事件循环后: 槽被调 1 次，在主线程
```

您的 Lambda 里碰了界面对象的话，您就是在非主线程碰了界面。`AutoConnection` 这个默认值仅仅对带接收者或者 context 的写法才成立。您的 Lambda 里要动界面的话，您就用带 context 的写法，context 传界面所在的窗口。

## 接收者住在别的线程时，AutoConnection 自动排队

发射的时候每条连接各自判断，咱们看分流的头一步，它比较的是当前线程和接收者的线程（`qobject.cpp:4090–4097`），接收者不在当前线程的时候就走排队（`qobject.cpp:4102–4105`）：

```cpp
            if ((c->connectionType == Qt::AutoConnection && !receiverInSameThread)
                || (c->connectionType == Qt::QueuedConnection)) {
                queued_activate(sender, signal_index, c, argv);
                continue;
```

咱们从这里能读出来，`AutoConnection` 是在这一步才决定走哪边的，依据是接收者的线程，并不是发射时所在的那个对象。

排队靠的是接收者线程的事件循环在转。您的主线程卡在 `wait()` 一类阻塞调用里的时候，排给主线程的调用是一直不执行的，`wait()` 返回了之后再跑一轮事件循环，排队的调用才到了。您阻塞等待另一个线程的时候，就别让它往主线程排队了。

## 自定义类型做排队连接的参数，不需要 Q_DECLARE_METATYPE

咱们把四种写法（Qt 6.12.0）都试下来，连接都是有效的，槽都被调到了，没有出 `Cannot queue arguments` 的警告。四种指的是函数指针写法和字符串写法，再乘上参数类型的两种情况，一种是参数类型在类定义处有完整的定义，另一种是只有前置声明的。带 `Q_DECLARE_METATYPE` 的对照组，结果是相同的。

来历咱们查到 moc 生成的元类型表：它给完整的参数类型直接建了接口，是不要求 `Q_DECLARE_METATYPE` 的（`qmetatype.h:2648–2662`）。

`Q_DECLARE_METATYPE` 和提前的 `qRegisterMetaType` 调用，您在 Qt 6 之下是不必写的了，多写了两行也不会出错就是了。

您看到 `QObject::connect: Cannot queue arguments of type ...` 的时候，再去查 Qt 为什么拿不到这个类型的元类型，打印的位置在 `qobject.cpp:86–97` 和 `qobject.cpp:117–122`。排队连接在发射的时候解析参数的类型，解析不出来就把自己记成了只能直接调用（`qobject.cpp:3961–3974`）：

```cpp
        argumentTypes = queuedConnectionTypes(m);
        if (!argumentTypes) // cannot queue arguments
            argumentTypes = &DIRECT_CONNECTION_ONLY;
```

```cpp
    if (argumentTypes == &DIRECT_CONNECTION_ONLY) // cannot activate
        return;
```

警告只在头一次解析的时候出一次，之后每次发射都在这里直接返回了，您看到的槽是不会被调到的。

## 同一线程里的 BlockingQueuedConnection，头里是一条警告，然后卡死

您把发送者和接收者放在了同一线程里，发射之后程序就不动了。stderr 上会出现的一行是 `Qt: Dead lock detected while activating a BlockingQueuedConnection: Sender is Sender(0x…), receiver is Receiver(0x…)`，程序是不会自己恢复的。

发射前的判断是这样的，咱们跟着 Qt 的代码走一遍：它判断接收者住不住在当前线程，住的话就 `qWarning`，然后照常投递了事件，并在信号量上做了等待（`qobject.cpp:4107–4129`）：

```cpp
            } else if (c->connectionType == Qt::BlockingQueuedConnection) {
                if (receiverInSameThread) {
```

```cpp
                semaphore.acquire();
```

警告之后是没有 `return` 的，同一线程又没有机会处理自己投给自己的事件，所以程序仍然卡在了 `acquire()` 上，它自己是不会退出的，您只能从外面杀掉，用 `timeout 5` 包着跑的话五秒后被杀，您看到的退出码是 124。

错误提示您是有的，就是 stderr 上的那一行警告了，别指望有更多的。您用之前要确认 `sender->thread() != receiver->thread()` 在对象的整个生命周期内都成立，`moveToThread()` 之后您再确认一次。

## UniqueConnection 只对成员函数生效，对 Lambda 直接拒绝

咱们把成员槽用函数指针写法加 `UniqueConnection` 连两次，等触发了一次信号之后，槽只被调了 1 次。字符串写法的结果也是 1 次。Lambda 加上 `UniqueConnection` 的时候，连接是无效的，警告的内容是 `QObject::connect(Sender, Receiver): unique connections require a pointer to member function of a QObject subclass`。

咱们看到的函数指针路径，查到槽不是成员函数的时候就拒绝了（`qobject.cpp:5287–5289`），头文件里还有一条断言拦着 Lambda 加 `UniqueConnection` 的组合，调试构建之下是会触发的（`qobject.h:265–267`）。字符串路径同样是实现了去重的，它沿着同一信号上的连接逐个比对（`qobject.cpp:3617–3629`）。

字符串写法之下 `UniqueConnection` 也是可靠去重的，您不必担心它。您的 Lambda 要去重的话，您就把连接的句柄存下来，每次连接的时候判一下句柄还成不成立。

## 连接的另一头没了，连接跟不跟着走

咱们做了个对照，带 context 的写法之下，context 删除的前后各触发一次，Lambda 共被调了 1 次，删除之后就不再被调了。您把接收者删掉再发射的话，程序是不崩溃的，连接随着接收者自动断开了。

三参数写法是没有独立的 context 的。您在 Lambda 里捕获的别的对象被删了之后，连接却还是留着的，下一次发射摸到的就是野指针了。您把被捕获的对象当 context 传进去，或者您用 QPointer 包起来，调用的时候判一下它是不是空的。

## 一次发射有多贵

一千万次发射取平均的粗测之下，直接调用成员函数的开销是 0.2 纳秒，函数指针连接的开销是 36.6 纳秒，字符串写法的连接是 22.6 纳秒。这些数字是随机器和 Qt 版本变的，您只看量级就够了：一次发射是几十纳秒，是一次普通函数调用的上百倍。字符串写法在发射阶段并没有更慢的迹象，名字到编号的匹配是只在 `connect()` 那一次发生的。

## 跑一跑配套的工程

配套的两个示例都是控制台程序，您照下面的命令各自构建一次，就能跑起来的。

入门示例是笔者跑过一遍的程序，它依次演示了七种用法。

```bash
cmake -S src/examples/beginner/01-qtbase/02-signal-slot-beginner -B build/signalslot-beginner
cmake --build build/signalslot-beginner
./build/signalslot-beginner/02-signal-slot-beginner
```

您跑出来的输出和下面是对得上的，线程的地址是每次都不一样的：

```text
========== Qt 信号槽基础示例 ==========
Qt 版本: 6.12.0
当前线程: QThread(0x61f1b12bb7d0, name = "Qt mainThread")

--- 示例 1: 基础信号槽连接 ---
[槽函数调用] 值改变为: 1 (第 1 次)
[槽函数调用] 值改变为: 2 (第 2 次)
[槽函数调用] 值改变为: 0 (第 3 次)

--- 示例 2: Lambda 表达式作为槽 ---
[Lambda] 捕获到值变化: 1   (Lambda 调用次数: 1 )
[Lambda] 捕获到值变化: 2   (Lambda 调用次数: 2 )

--- 示例 3: 一个信号连接多个槽 ---
触发一次信号，三个槽都会被调用:
[槽函数调用] 值改变为: 1 (第 1 次)
[槽函数调用] 值改变为: 1 (第 1 次)
[额外 Lambda] 也收到通知: 1

--- 示例 4: 连接的管理与断开 ---
[槽函数调用] 值改变为: 1 (第 1 次)
断开连接后再触发信号:

--- 示例 5: QTimer 定时器信号槽 ---
[定时器] 单次触发 Tick 1

--- 示例 6: 跨线程信号槽 ---
[工作线程] doWork 在线程 QThread(0x7fffd7e564d0) 中执行
[发射线程] 直接执行，收到: "工作完成！"
[主线程] 排队收到: "工作完成！"

--- 示例 7: Lambda 捕获类成员 ---

========== 所有示例执行完毕 ==========
```

输出的说明是这样的。示例 6 的三行对应本页的两条行为，第二行来自三参数写法的 Lambda，它跑在了工作线程里，第三行来自以主线程对象为 context 的写法，主线程 `wait()` 返回了之后它才收到。示例 5 靠的是一行 `processEvents()` 来等定时器，按代码推断的话，您把那一行注释掉，程序就会停在示例 5 那里了。

进阶示例演示的是连接类型、跨线程同步、捕获和断开，您跑起来就能对着本页的行为看。

```bash
cmake -S src/examples/advanced/01-qtbase/02-signal-slot-advanced -B build/signalslot-advanced
cmake --build build/signalslot-advanced
./build/signalslot-advanced/02-signal-slot-advanced
```

笔者对它的说明是这样的。演示 1 用 `DirectConnection` 的时候，`doWork` 跑在了主线程里，和 Worker 所在的线程是不同的。换成了 `QueuedConnection` 之后，`doWork` 就跑在了 Worker 所在的线程里。演示 2 是跨线程的 `BlockingQueuedConnection`，主线程等槽执行完了才解除阻塞。演示 3 是裸指针捕获和 QPointer 捕获的对照。这个示例有三处是和本页对不上的。它的提示文字里写着无超时、无错误提示，不过警告其实是有的。卡死的机制咱们在本页说过了，就是 BlockingQueuedConnection 的同线程卡死。演示 4 和演示 5 的计数打印出来的值是 0，和它括号里的说明是不符的，这两块的示例代码是有问题的，Connection 句柄和 `UniqueConnection` 的行为请您以本页的实测为准。

## 另见

- [速查：信号与槽](/cheatsheet/01-qtbase/02-signal-slot)，`connect` 的写法、连接类型和连接句柄的速查表。
- [手册：QObject 与元对象系统](/beginner/01-qtbase/01-qobject-meta-system)，`Q_OBJECT` 和 moc 做了什么。
- [手册：事件系统](/beginner/01-qtbase/07-event-system)，排队连接靠的事件循环。
- [手册：多线程](/beginner/01-qtbase/09-multithreading)，线程和对象的归属。
- [教程：一改字号，预览就变：第一次连接信号与槽](/gui/01-first-window/02-first-signal-slot)，`connect` 的头一个例子。
- [教程：连接成员函数和 Lambda 时，谁还在引用局部变量](/gui/02-object-collaboration/06-lambda-captures)，捕获的寿命。
- [教程：换一份文档，怎样撤掉旧连接又不影响其他窗口](/gui/02-object-collaboration/07-replace-connection-safely)，断开一条连接。
- [教程：临时窗口的最后一次回调：QPointer 与延迟删除](/gui/02-object-collaboration/08-last-callback-after-delete)，回调赶上对象销毁。
- [教程：从哪个线程发出信号，槽又在哪个线程执行](/gui/16-interruptible-long-tasks/06-which-thread-emits)，跨线程时槽所在的线程。
- [教程：跨线程传一份自定义结果：QMetaType、复制成本与共享数据](/gui/16-interruptible-long-tasks/07-cross-thread-custom-result)，排队连接的参数怎么复制。
- [源码分析：信号槽底层 activate 调用链](/expert/01-qtbase/02-signal-slot-internals-expert)，发射的完整调用链。
- [源码分析：信号槽深度拆解——排队参数、无锁发射与 QML 桥](/expert/01-qtbase/18-signal-slot-deep-dive-expert)，排队参数的内部。
- [文档（Qt 6）：Signals & Slots](https://doc.qt.io/qt-6/signalsandslots.html)，[QObject::connect](https://doc.qt.io/qt-6/qobject.html#connect)，[Qt::ConnectionType](https://doc.qt.io/qt-6/qt.html#ConnectionType-enum)，[QMetaObject::Connection](https://doc.qt.io/qt-6/qmetaobject-connection.html)，[QPointer](https://doc.qt.io/qt-6/qpointer.html)。
