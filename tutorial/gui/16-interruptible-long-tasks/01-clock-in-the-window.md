---
title: "在窗口里放一只走动的钟，观察批量导入何时阻塞界面"
description: "咱们给阅读器装上导入命令和一秒一拍的钟，再用一段同步的批量导入把界面卡住，看钟停在哪一拍，把“用户觉得卡”变成能读数的证据。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 在窗口里放一只走动的钟，观察批量导入何时阻塞界面

咱们假定您手里的 `reader-window` 工程还是第九卷结束时的样子，`central_text_` 里显示的仍是咱们一直用的文档，`file_watcher_` 守着的外部改动也还在管，状态栏照旧只报咱们写上去的短消息。这一篇咱们给阅读器添上批量导入，入口就是咱们加在文件菜单里的导入命令，配的快捷键是 Ctrl+I，咱们再把一秒跳一格的钟垫在状态栏的右下角。等您读完这一篇，您就能亲手把界面卡住两秒，也能从钟的滴答里读出卡住的确切时段，卡不卡这件事从此有数字了。事件循环为什么会被槽里的长循环拖住，咱们在[事件循环与耗时操作那一篇](/gui/02-object-collaboration/04-event-loop-and-long-task)里量过一次，滴答声停了整整三秒。不过当时的钟待在终端里，这一篇咱们把它搬进窗口，用户也就看得见了。

行为核对咱们用的基线是 Qt 6.9.1 的官方文档，片段笔者在 Qt 6.12.0 的 Linux 环境里编译并运行过，跑的平台是 offscreen，下面的输出也是原样贴的。

## 钟怎么走起来

钟的构造其实很省事，咱们要的就是一个 `QLabel` 加一个 `QTimer`。咱们把两个成员声明进 `ReaderWindow`：

```cpp
QLabel* clock_label_ = nullptr;   // 状态栏里的钟
QTimer* clock_timer_ = nullptr;   // 一秒一拍
QElapsedTimer wall_clock_;        // 从窗口建好开始计的墙钟
```

然后咱们在构造函数里把钟建好、接好、走起来：

```cpp
clock_label_ = new QLabel(this);
clock_label_->setObjectName(QStringLiteral("clock_label_"));
statusBar()->addPermanentWidget(clock_label_);
clock_label_->setText(QStringLiteral("已运行 0 秒"));

clock_timer_ = new QTimer(this);
clock_timer_->setObjectName(QStringLiteral("clock_timer_"));
clock_timer_->setInterval(1000);
connect(clock_timer_, &QTimer::timeout,
        this, &ReaderWindow::tickClock);
clock_timer_->start();
wall_clock_.start();
```

`addPermanentWidget()` 是您在这一卷之前没碰过的入口，它把小控件放进状态栏右侧的常驻位。这个分工跟第八卷定的是配套的，`showMessage()` 放的短消息过一会儿自己就没了，而钟是要一直走的东西，所以它得有自己的常驻位，咱们不能靠反复刷消息去给它续命。咱们把 `tickClock()` 写得简单就行，咱们在里面刷新文字，再把一行滴答的记录留在终端里：

```cpp
void ReaderWindow::tickClock()
{
    clock_label_->setText(
        QStringLiteral("已运行 %1 秒").arg(wall_clock_.elapsed() / 1000));
    std::fprintf(stderr, "tick at %lld ms\n", wall_clock_.elapsed());
}
```

这一行 `fprintf` 是咱们给自己装的仪器。用户看的是窗口右下角那个数字，咱们调试时读的是终端里的毫秒数，两份读数其实出自同一只钟，咱们对起来正好用。

## 给阅读器装上导入命令

导入的入口是一条 `QAction`，咱们把它挂进文件菜单，照第八卷的做法配上名字和快捷键：

```cpp
QAction* import_action_ = new QAction(QStringLiteral("导入…"), this);
import_action_->setObjectName(QStringLiteral("import_action_"));
import_action_->setShortcut(QKeySequence(QStringLiteral("Ctrl+I")));
QMenu* file_menu = menuBar()->addMenu(QStringLiteral("文件"));
file_menu->addAction(import_action_);
connect(import_action_, &QAction::triggered,
        this, &ReaderWindow::startImport);
```

真正的导入这一篇咱们拿假活儿顶上，`startImport()` 就在咱们的主线程里循环上十次，每一轮占住主线程两百毫秒的时间，权当咱们读了一份大文件。活儿是假的，形状可是真的，它就是您将来真导入时写在槽里的那个循环的样子：

```cpp
void ReaderWindow::startImport()
{
    std::fprintf(stderr, "import begin at %lld ms\n", wall_clock_.elapsed());
    // 模拟逐个读文件：每份文件占住主线程约 200 毫秒，中途不回到事件循环
    int files = 0;
    for (int i = 0; i < 10; ++i) {
        const qint64 stop = wall_clock_.elapsed() + 200;
        while (wall_clock_.elapsed() < stop) {
        }
        ++files;
    }
    std::fprintf(stderr, "import end at %lld ms, files = %d\n",
                 wall_clock_.elapsed(), files);
}
```

## 把界面卡住，看钟停在哪一拍

咱们的实验程序在窗口亮起来之后，用单次定时器替用户触发了一次 “导入…”，随后让程序在第七秒自己退了出去。下面是笔者在 Qt 6.12.0、offscreen 平台上记录的完整输出：

```text
tick at 1051 ms
tick at 2101 ms
import begin at 2603 ms
import end at 4603 ms, files = 10
tick at 4603 ms
tick at 5604 ms
tick at 6603 ms
```

滴答的具体毫秒数随机器而异，您跑出来的数不会跟笔者贴出来的完全一样，咱们要看的是形状。2603 到 4603 的这两秒里，咱们一行滴答都没有等到。其实钟没有坏，咱们的 `clock_timer_` 也没有停，它的一秒一次的超时事件老老实实排进了队列，只是主线程被导入的循环占着，负责取事件的手就腾不出来。第 4603 毫秒那一拍其实是补上的，导入结束的那一刻，积压的超时立刻执行，于是钟的读数从 2 秒直接跳到了 4 秒。窗口右下角缺掉的两格，就是用户看到的卡顿，界面冻了两秒，然后猛地跳了一下。

咱们把证据链摆直了。终端里的静默时段，跟用户手里按钮不亮、窗口拖不动的时段，其实是同一段。这一篇量的是它的长度，下一篇咱们从工具箱里取东西，替这类等待在咱们的界面上找一个说法。咱们的钟要一直诚实，进度才谈得上同样的诚实，进度条怎么替用户回答“还要多久”，那是第 3 篇的题目。至于这段被占住的主线程怎么腾出来，分批和线程各有各的解法，第 4 篇起咱们一个一个试。

> 配图待制作：咱们在导入前、导入中和导入后各截一张状态栏，钟的读数缺了两格（对照：同一时段终端里的滴答输出）

## 官方文档参考

`addPermanentWidget()` 与状态栏的分区，笔者按 Qt 6.9.1 文档核对过，代码笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。下列文档笔者都打开读过：

- [Qt 文档 · QStatusBar](https://doc.qt.io/qt-6/qstatusbar.html)：常驻小控件与临时消息的分工。
- [Qt 文档 · QTimer](https://doc.qt.io/qt-6/qtimer.html)：`interval`、`timeout()` 与粗粒度计时的说明。
