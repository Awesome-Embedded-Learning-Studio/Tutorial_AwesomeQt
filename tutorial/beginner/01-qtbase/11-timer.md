---
title: "QTimer：间隔、单次触发和线程归属"
description: "改间隔对运行中的定时器意味着什么，静态 singleShot 背后是什么对象，默认的 CoarseTimer 把间隔凑到哪里，跨线程 start 为什么起不来。行为对照 Qt 6.9.1 源码。"
classes:
  - QTimer
  - QElapsedTimer
  - QChronoTimer
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTimer：间隔、单次触发和线程归属

QTimer 管的是到点办事，您给它一个间隔，它就每隔您给的时长发一次 `timeout`，而您把要办的事连在信号上就行。量时间差是 QElapsedTimer 的活，更大的间隔范围和纳秒精度归 QChronoTimer（Qt 6.8 起），本页讲的是 QTimer。

创建它您只要几行，设好了间隔、连上了信号、再启动，三步就转起来了：

```cpp
#include <QTimer>

auto *timer = new QTimer(this);
timer->setInterval(1000);   // 间隔，单位毫秒
connect(timer, &QTimer::timeout, this, &MainWindow::refresh);
timer->start();             // 也可以合并成一句 timer->start(1000);
```

## 运行中改间隔，定时器换了新的 id

`setInterval()` 用在正在跑的定时器上的时候，源码里做的是杀掉旧的注册再启动一个新的（`qtimer.cpp:623–635`），所以运行中的间隔一改，倒计时是重新数的。离下一次的触发还剩 900 毫秒，您这时把间隔改成 5000，那么下一次的触发就要等满 5 秒。`start()` 走的也是同一个路数，您在定时器已经跑起来的时候调它，它就会停了再重启，id 跟着换成了新的（`qtimer.cpp:212–219`）。

您想在运行中调节拍又不重置相位的话，QTimer 没有给现成的开关，咱们得自己读出 `remainingTime()` 再补一个单次定时器来接续。

## 不设间隔就 start，得到的是一个零定时器

`interval` 的默认值是 0（`qtimer_p.h:52`），所以 `start()` 不带参数、间隔也没设的定时器是零定时器，事件队列一空了它就触发。这样的用法有一个正经的用途，咱们把大块的活切成小块，每次触发处理其中的一块，界面就有机会插进来刷新（`qtimer.cpp:62–69` 的类文档写的就是它）。文档同时提醒了咱们，拿零定时器把事件循环撑满了，界面就会乱了套（`qtimer.cpp:236–237`）。

静态的 `QTimer::singleShot(0, ...)` 走的是另一条路，它压根不建定时器就排了个队列调用给您（`qtimer.cpp:322–348`），效果就是下一轮的事件循环替您办这件事。

## 静态 singleShot 背后有一个您看不见的定时器

`QTimer::singleShot(3000, this, callback)` 之所以不用您管理任何对象，是因为源码里 new 了一个内部的 QSingleShotTimer，它的 parent 是事件分发器（`qsingleshottimer.cpp:24`），而它触发完会调 `delete this` 把自己收走（`qsingleshottimer.cpp:60–64`）。它在启动之前还会把自己挪到接收者所在的线程（`qsingleshottimer.cpp:41–58`），所以咱们的回调跑在上下文对象 `this` 的线程里。

您把 `this` 作为上下文传进去还有一个用处，窗口已经销毁了的话，连接就随对象一起断掉了，回调也就不会来了。不传上下文的版本没有这层保护，窗口销毁了之后回调照样进 Lambda，咱们在里面再碰窗口的成员就是悬空的。

## 跨线程调用 start，定时器起不来

主线程创建的 QTimer，您拿到工作线程里调 `start()`，源码里的线程检查把它拦下，给您返回一条警告加 0，定时器根本就没给您注册上（`qobject.cpp:1902–1905`）。`stop()` 有同样的检查（`qobject.cpp:1935–1937`）。定时器注册在创建它的那个线程的分发器上（`qobject.cpp:1907–1908`），而 `timeout` 也就在那个线程发，所以定时器属于哪个线程，答案就是创建它的那个线程。

您想让定时器在工作线程触发，您就得在工作线程里创建并启动它。`moveToThread()` 的路子也能走，咱们把一句启动调用排进目标线程的队列里，由那个线程自己的事件循环去执行。

## 默认的 CoarseTimer 会把间隔凑整

`timerType` 的默认值是 `Qt::CoarseTimer`（`qtimer_p.h:56`）。粗定时器凑整的目标是让尽量多的定时器在同一时刻醒，好省掉 CPU 的唤醒（`qtimerinfo_unix.cpp:96–107`），而凑整允许的误差是间隔的二十分之一（`qtimerinfo_unix.cpp:124`），所以它可能比您要的时刻早醒一点。注册的时候类型还会被自动改：间隔不超过 20 毫秒的转成 PreciseTimer，不小于 20 秒的转成 VeryCoarseTimer（`qtimerinfo_unix.cpp:277–289`），而 VeryCoarse 的间隔按整秒算（`qtimerinfo_unix.cpp:79`）。

给 16 毫秒的游戏循环或者音频缓冲计时的时候，您加一句 `timer->setTimerType(Qt::PreciseTimer)`，它就不再凑整了，早触发的毛病也不会再有。

## 事件循环忙起来，错过的次数只补一发

`timeout` 的槽和定时器的触发在同一个线程里跑。您在槽里干了 3 秒的活，这 3 秒里到期的次数再多，源码里也只把下一次的时刻推到“现在加一个间隔”，一次都不多补给您（`qtimerinfo_unix.cpp:210–222`）。对 100 毫秒一次的采集来说，这就是丢点了。

所以耗时的活别放在 `timeout` 的槽里，您在槽里做一个标记或者取走数据就收，再把活丢给了工作线程。您想知道离下一次的触发还剩多久，`remainingTime()` 给的就是毫秒数，定时器停着的时候它是 -1，到期没来得及发的时候是 0（`qtimer.cpp:661–671`）。

## 量一段活干了多久，用的是 QElapsedTimer

QTimer 是到点发信号的，而 QElapsedTimer 是一块秒表，咱们量一段活干了多久就用它，它拿的是系统的单调钟，中途有人改了系统时间也不影响它的读数（`qelapsedtimer.cpp:57–58`）：

```cpp
QElapsedTimer wall;
wall.start();
decodeFrames();
qDebug() << "解码耗时" << wall.elapsed() << "毫秒";
```

`hasExpired(1000)` 帮您判超时，`restart()` 返回上一次的读数再归零。您想测两次的触发之间实际隔了多久，QTimer 自己是不会告诉您的，就在 `timeout` 的槽里用 QElapsedTimer 量。

## 跑一跑配套的工程

您想跑入门示例的话，它把本页的用法各跑了一遍，命令是下面的三行：

```bash
cmake -S src/examples/beginner/01-qtbase/11-timer-beginner -B build/11-timer-beginner
cmake --build build/11-timer-beginner
./build/11-timer-beginner/11-timer-beginner
```

您能看到的：重复定时器数到 5 自己停下了，秒表按秒打出了从 00:01 到 00:05 的读数，状态查询里那个剩余时间从 974 这样一路往下走了，停止后就变成了 -1，精度演示里 50 毫秒的定时器每次的实际间隔都带一点偏差，偏差一路累到了 20 毫秒，末尾那句提示说的就是会累积这件事。

您想比三种 timerType 的话，进阶示例把它们放在了一起比，后面还有 QElapsedTimer 和 QDeadlineTimer 的演示：

```bash
cmake -S src/examples/advanced/01-qtbase/11-qtimer-advanced -B build/11-qtimer-advanced
cmake --build build/11-qtimer-advanced
./build/11-qtimer-advanced/11-qtimer-advanced
```

三种类型各跑了 10 次 50 毫秒的定时器，Precise 和 Coarse 的平均偏差都是 0 毫秒，VeryCoarse 在这个档位上的平均偏差是 50 毫秒，因为它的间隔按整秒凑，您对上的正是前面凑整那一段。

## 另见

- [速查：QTimer](/cheatsheet/01-qtbase/11-timer)，创建、单次触发和常用查询的速查卡。
- [手册：多线程](/beginner/01-qtbase/09-multithreading)，QThread、线程池和 QtConcurrent 的分工。
- [手册：事件系统](/beginner/01-qtbase/07-event-system)，一条事件从系统到您的函数要走哪几站。
- [教程：在窗口里放一只走动的钟，观察批量导入何时阻塞界面](/gui/16-interruptible-long-tasks/01-clock-in-the-window)，事件循环被占满时界面僵住的现场。
- [教程：用 QTimer 合并连续输入，区分延迟搜索和定时刷新](/gui/16-interruptible-long-tasks/02-qtimer-debounce)，防抖定时器的用法。
- [源码分析：QTimer 源码拆解](/expert/01-qtbase/11-qtimer-expert)，定时器在分发器里的注册与触发。
- [文档：QTimer（Qt 6）](https://doc.qt.io/qt-6/qtimer.html)，[QElapsedTimer](https://doc.qt.io/qt-6/qelapsedtimer.html)，[QChronoTimer](https://doc.qt.io/qt-6/qchronotimer.html)，[QObject](https://doc.qt.io/qt-6/qobject.html)。
