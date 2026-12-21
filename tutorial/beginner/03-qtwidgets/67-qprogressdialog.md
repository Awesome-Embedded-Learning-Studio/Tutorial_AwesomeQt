---
title: "QProgressDialog：出场时机、取消的入口和忙碌指示"
description: "对话框为什么迟迟不出场，Esc 和标题栏的关闭钮会不会也发 canceled，setValue 在模态循环里替您做了什么，任务到顶时发什么信号，setRange(0, 0) 之后的动画由谁推。行为对照 Qt 6.9.1 源码。"
classes:
  - QProgressDialog
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QProgressDialog：出场时机、取消的入口和忙碌指示

QProgressDialog 管的是耗时任务的等待反馈，它是一只现成的对话框，一行描述加一条进度条加一枚取消按钮的整套家当，它都替您备好了。您要的只是一条摆进自己布局里的进度条，那是 QProgressBar 的地盘，两只的分工写在手册的 [QProgressBar](/beginner/03-qtwidgets/35-qprogressbar) 一页。

您创建它的时候，描述、取消按钮的文字、进度范围和父对象一起传进去就行了：

```cpp
#include <QProgressDialog>

auto *progress = new QProgressDialog("正在处理...", "取消", 0, 200, this);
progress->setWindowModality(Qt::WindowModal);
progress->setMinimumDuration(0);
connect(worker, &Worker::progressChanged, progress, &QProgressDialog::setValue);
connect(progress, &QProgressDialog::canceled, worker, &Worker::cancel);
```

三行设置加两条连接就能用起来了，不过它的出场有一个估时的机关，取消的入口也不止按钮一处，咱们把这几处顺着走一遍。

## 对话框迟迟不出场，minimumDuration 拿速度做了外推

您给预计几秒的任务配好了对话框，跑起来之后它过了两秒才露面。这不是卡住了，构造时启动的兜底定时器等着的是四秒钟，四秒之内它是不出手的（`qprogressdialog.cpp:31` 的常量 `defaultShowTime = 4000ms`）。这样设计的用意，是很快的任务不该闪出一只对话框来惊您一下，可多数任务等不了这么久，所以真正的出场靠的是另一套算法。

真正的裁决发生在 `setValue()` 里。您交出的值等于最小值的时候，比如常见的 `setValue(0)`，它只拨一遍计时钟和兜底定时器就返回了，钟是从您交出最小值的那次调用开始走的，构造函数里拨过的一次被您重拨掉了（`qprogressdialog.cpp:627–631`、`qprogressdialog.cpp:88–89`）。交出非最小值之后外推就开始了（`qprogressdialog.cpp:632–650`）：耗时过了五十毫秒的观察期（常量在 `qprogressdialog.cpp:33`），它拿已走的速度推全程，估算出来的剩余时间不低于 `minimumDuration` 才肯显示。

咱们代一组数进去看它多快做决定：一百步的任务走到第二步用了一百毫秒，外推出来的剩余约四点九秒，超了四秒的闸门，对话框当场就出来了（`qprogressdialog.cpp:652–656`）。预计五秒的任务，用户在第二步就见得着它了，不用干等四秒的。

兜底定时器到点触发的是 `forceShow()`，对话框还藏着的话它就补一次显示（`qprogressdialog.cpp:811–820`）。它得有活着的事件循环才发得了力，您在模态的紧循环里不泵事件的话，定时器等不到执行的机会，出场与否就全由 `setValue()` 里的外推裁决了。另有一个细节您可以留意，您中途调 `setMinimumDuration()` 是改得动的，不过兜底定时器只在进度值停在最小时的时候才跟着重拨（`qprogressdialog.cpp:727–730`），任务跑了一半才改的话，它是不认的。

您要让对话框一有进度就露面，构造以后写一句 `setMinimumDuration(0)` 就够了，属性文档也是这么写的（`qprogressdialog.cpp:719–720`）。

## 取消有三个入口，Esc 和标题栏的关闭钮也发 canceled

您只给取消按钮连了槽，用户按了 Esc 或者点了标题栏的关闭钮，任务还是照跑的，因为 `canceled` 的出处一共有三处，按钮只是其中的一处。取消按钮的 `clicked` 被转接成 `canceled`（`qprogressdialog.cpp:373`），Esc 走的是一枚快捷键，键序用的是 `QKeySequence::Cancel`，发的也是 `canceled`（`qprogressdialog.cpp:375`），标题栏的关闭钮更直接，`closeEvent` 里就替您发了 `canceled`（`qprogressdialog.cpp:744–748`），用户点 X 等于点了取消。

您点下取消之后，`cancel()` 做的是藏对话框、把内部的状态归位，末了把取消的标志置真（`qprogressdialog.cpp:580–587`）。标志置在 `reset()` 之后是有讲究的，`reset()` 清的恰恰是它，顺序倒过来的话取消就丢了。所以 `wasCanceled()` 从取消那一刻起是保持为真的，直到您下一次调 `reset()` 才落回去（`qprogressdialog.cpp:574–577`）。

您用空字符串把取消按钮藏掉的话，Esc 的快捷键跟着一起被删了（`qprogressdialog.cpp:370` 删按钮、`qprogressdialog.cpp:377–381` 删快捷键），没有取消按钮的对话框，Esc 也就不再发 `canceled` 了。不过标题栏的关闭钮还在的，它照样给您发的，您的取消处理还是得挂上的。

## 模态循环里 setValue 替您泵事件

您在主线程的循环里推进度，您每走一步调一次 `setValue()`，界面居然还刷新得了，取消按钮居然也点得动的。这样的生命力是 `setValue()` 自己给的：对话框显示过了而且是模态的时候，它每次都替您泵一轮 `QCoreApplication::processEvents()`（`qprogressdialog.cpp:621–625`），一枚标志挡住了递归（`qprogressdialog.cpp:623`）。

代价是您自己的代码路径可能被半路插进来的事件重入的。泵出去的事件里有用户点的按钮、有定时器到点的回调，它们的槽在您两次 `setValue()` 之间就执行了，假如那些槽又碰了正在处理的数据，就乱掉了。属性文档也提醒过别在 `paintEvent` 里用进度对话框了（`qprogressdialog.cpp:605–609`），重入的防护您得自己做的。

单步耗时长的话，您把 worker 的 `progressChanged` 信号跨线程连到 `setValue` 上是更稳的摆法，投递是自动排队的，`setValue` 落在了主线程执行。后台线程碰不得对话框的函数的，控件只有主线程能调的，取消的意图要靠 `canceled` 信号送回去，worker 在循环里查自己的原子标志收工。

## 任务到顶不发 canceled，autoClose 和 autoReset 各管一个动作

有人说进度到了顶还会补发一次 `canceled` 的，咱们翻过 `setValue()` 的尾部，里面只调了 `reset()`，没有发射的语句（`qprogressdialog.cpp:660–661`），`reset()` 的身体里同样没有。完成和取消在信号的层面是分开的，您的完成逻辑挂在任务自己的信号上就好了。

咱们看看 `reset()` 干的收尾活儿：`autoClose` 为真它就藏对话框，进度条归了零，取消的标志清掉了，兜底定时器也停了下来（`qprogressdialog.cpp:554–572`）。两个开关的默认值都是真（`qprogressdialog.cpp:63–64`），进度一到了顶，对话框自动关掉了，多数的任务这样就够了。

您想在完成后留一只对话框给用户看结果的话，两个开关就得一起关了：

```cpp
progress->setAutoClose(false);
progress->setAutoReset(false);
```

只关 `autoClose` 不关 `autoReset` 的话，进度条弹回了零但对话框留着的，看上去像重来了一遍。两个都关了的话，收尾的时机就攥在您自己的手里了，用户看完您调 `close()` 或者 `reset()` 都行的。

## setRange(0, 0) 之后的忙碌指示，动画得您自己喂

任务的总步数不知道的时候，您调 `setRange(0, 0)`，进度条就进入忙碌指示了，两头都为零它就不再按百分比走了（`qprogressbar.cpp:169–172`）。动画由谁在推的问题上，两派样式给的是两种答案。通用样式画的是一根四像素宽的竖线，横坐标是拿当前的值取模算出来的，值不动线就不动了（`qcommonstyle.cpp:1565–1572`）。Fusion 是自己挂了一只动画对象的，帧率定在了六十，不用外人推的（`qfusionstyle.cpp:247`、`qfusionstyle.cpp:1257–1262`）。

走通用样式的话就麻烦了，QProgressDialog 的 `setValue()` 有去重的逻辑，同值直接就返回了（`qprogressdialog.cpp:616–617`），您的值喂不进去的。好在忙碌模式下进度条放行越界的值，两头为零的时候越界检查是短路的（`qprogressbar.cpp:285–288`），所以您拿定时器递增着喂 `setValue(value() + 1)` 就能一路穿过去重了，线是一步一步挪的。序列要从 1 起数的，`setValue(0)` 走的是拨钟的分支，到不了重绘的那段（`qprogressdialog.cpp:627–631`）。忙动画还有别的细节，手册的 [QProgressBar](/beginner/03-qtwidgets/35-qprogressbar) 一页讲得更全了。

## 跑一跑配套的工程

您跑的入门示例是一个带后台线程的演示窗口，主窗口里摆了一枚开始按钮加一行状态文字。

```bash
cmake -S src/examples/beginner/03-qtwidgets/67-qprogressdialog-beginner -B build/67-qprogressdialog-beginner
cmake --build build/67-qprogressdialog-beginner
./build/67-qprogressdialog-beginner/67-qprogressdialog-beginner
```

您点开始处理，对话框是马上出来的，后台线程以三十毫秒一步的节奏走两百步。描述文字会随阶段换话术的，解析的时候、计算的时候、写入的时候各有各的话，进度条是一路跟着走的。任务到了顶对话框也不自己关的，标签停在完成的那句上，“处理完成! 共耗时 X.X 秒”里的耗时数，您机器上打出来是几就是几，主窗口底部的状态文字也同步着走的。半路点了取消或者按了 Esc，描述就变成了已取消的字样，后台线程在下一步查到标志就退了，主窗口底部的状态文字也记下了这次取消。示例把两个收尾开关都关了，收尾的活儿由任务结束的信号手动做的。

## 另见

- [速查：QProgressDialog](/cheatsheet/03-qtwidgets/67-qprogressdialog)，创建、推进度、取消和收尾开关的速查卡。
- [手册：QProgressBar](/beginner/03-qtwidgets/35-qprogressbar)，忙动画由谁推、setValue 高频喂值时谁在省帧。
- [手册：QDialog](/beginner/03-qtwidgets/60-qdialog)，模态的三种挡法和关闭的语义。
- [教程：进度能不能算出来：QProgressBar、QProgressDialog 和等待反馈](/gui/16-interruptible-long-tasks/03-progress-and-wait-feedback)，取消按下去之后到底发生了什么。
- [文档：QProgressDialog（Qt 6）](https://doc.qt.io/qt-6/qprogressdialog.html)，[QProgressBar](https://doc.qt.io/qt-6/qprogressbar.html)。
