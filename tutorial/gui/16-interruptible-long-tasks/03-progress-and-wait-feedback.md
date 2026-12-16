---
title: "进度能不能算出来：QProgressBar、QProgressDialog 和等待反馈"
description: "咱们把能算的进度放进状态栏，把算不出的交给忙碌指示，再给导入配一个带取消按钮的 QProgressDialog，看取消按下去之后到底发生了什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 进度能不能算出来：QProgressBar、QProgressDialog 和等待反馈

咱们接着上一篇走。钟已经告诉了咱们界面什么时候被卡住，可用户看到的是另一件事，他想知道的是“还要等多久”，而且最好随时能反悔。这一篇咱们给导入配上等待反馈，您读完之后，能算的进度怎么摆进咱们的状态栏，算不出来的怎么交给忙碌指示，取消的入口怎么给、给了之后谁负责兑现，就都有数了。第十四卷里有一篇[进度动画能否如实表达已完成的工作量](/gui/14-design-system-and-motion/11-progress-animation-honesty)，咱们在那里立过一条底线，进度条一动起来的那一刻，它就被用户当成了真话来读，这一篇咱们把这样的底线落到导入的界面上。

行为核对咱们用的基线是 Qt 6.9.1 的官方文档，片段笔者在 Qt 6.12.0 的 Linux 环境里编译并运行过，跑的平台是 offscreen，输出也是原样贴的。

## 能算出来的进度放进状态栏

导入的总量咱们是知道的，一共就是十份文件的事，每读完一份咱们就往前进一格。能算的进度，咱们给 `ReaderWindow` 配一个状态栏里的 `QProgressBar`：

```cpp
import_progress_ = new QProgressBar(this);
import_progress_->setObjectName(QStringLiteral("import_progress_"));
import_progress_->setRange(0, 10);
statusBar()->addPermanentWidget(import_progress_);
```

每处理完一份文件的时候，咱们就报一次数：

```cpp
import_progress_->setValue(done_);
std::fprintf(stderr, "progress %d/10 at %lld ms, busy value = %d\n",
             done_, wall_clock_.elapsed(), busy_bar_->value());
```

输出里那个 `busy value` 是咱们埋的另一路仪器，讲下一节的时候它就有用了。十份文件按每 200 毫秒一份的节奏喂进来，笔者在 Qt 6.12.0、offscreen 平台上记录的进度是这样的：

```text
progress 1/10 at 204 ms, busy value = -1
progress 2/10 at 393 ms, busy value = -1
progress 5/10 at 988 ms, busy value = -1
progress 8/10 at 1588 ms, busy value = -1
progress 10/10 at 1987 ms, busy value = -1
import reached 10/10 at 2088 ms
```

中间几行笔者省掉了，形状是没有变的。进度值和真实的工作量一步一步对得上，咱们报出来的就是真话，用户读它的时候不会被骗。这些数字随机器而异，咱们要看的是每一步的间隔跟喂文件的节奏合不合拍。

## 算不出来就别报百分比

可总有一些活儿是咱们算不出总量的。咱们说不准转换工具分几步走完，也等不来下载那边给的总长度，这时报的百分比就是在编。咱们第十四卷里说过，编出来的进度比没有进度更糟，因为它冒充的是真话。`QProgressBar` 给咱们留了一条路，忙碌指示的写法，是咱们把范围压成 0 到 0，用户从它那里能看出来的就只剩程序还活着，至于走到哪了，它就不说了。

```cpp
busy_bar_ = new QProgressBar(this);
busy_bar_->setRange(0, 0);
```

上面输出里的 `busy value = -1` 就是忙碌状态下的读数，范围压平了之后，咱们用 `value()` 是拿不到数的，想读也读不出一个像样的百分比来。这正是忙碌指示的本分，咱们连数字都拿不出来，假话自然也就撒不出来了。您在自己工程里核对忙碌指示的时候，就照这个办法查它的 `value()`，读数动没动咱们一眼就能看出来。

## 取消按钮按下之后发生什么

反悔的入口，咱们用 `QProgressDialog` 给。它自带的取消按钮是现成的，取消按钮一按下去的时候，`canceled()` 这个信号就发出来了：

```cpp
import_dialog_ = new QProgressDialog(QStringLiteral("正在导入…"),
                                     QStringLiteral("取消"),
                                     0, 10, this);
import_dialog_->setObjectName(QStringLiteral("import_dialog_"));
import_dialog_->setWindowModality(Qt::WindowModal);
connect(import_dialog_, &QProgressDialog::canceled,
        this, &ProgressDemo::cancelImport);
```

实验在第五份文件刚报完数的时候，替用户按了一次取消，笔者把那一小段输出贴在下面：

```text
progress 5/10 at 988 ms, busy value = -1
progress 6/10 at 1187 ms, busy value = -1
canceled at 1287 ms, done still = 6
progress 7/10 at 1387 ms, busy value = -1
progress 10/10 at 1987 ms, busy value = -1
import reached 10/10 at 2088 ms
```

这一段值得咱们逐行读。取消按钮是第 5 份报完数的那一拍里按下去的，那时咱们的主线程正埋头干第 6 份文件，按钮的点击事件要等这一拍干完、事件循环腾出手才送得进来，所以 `canceled` 落到咱们槽里的时候，`done` 已经走到了 6。取消到达和取消生效是咱们要分开的两件事，到达慢的那一拍，是这个短忙等挡的，要是导入写成第 1 篇里整段占住主线程的循环，咱们连取消的到达都要等到收尾才看得见。生效遥遥无期才是要紧的病根，咱们的循环里根本没查取消标志，导入才一路跑到了 10/10，按了等于没按。`QProgressDialog` 把入口递到用户手里就算交了差，按钮被按下去的那一刻起，活儿停不停是咱们说了算的事，咱们循环里要是不查取消标志，入口就是摆设了。怎么在导入的循环里守这个约定，临时文件怎么清、迟到的通知怎么接，咱们在这一卷的第 10 篇里专门交代。

状态栏的进度条和对话框里的进度，不是重复的两份，咱们把两处反馈分开用。常驻的进度条服务挂着窗口干别的活的用户，对话框服务专心等结果的用户，您的导入要是十几毫秒就完事，`QProgressDialog` 的默认参数会让它根本不露面，短任务短到不值得弹窗的时候，这正是文档里写的默认行为。

您动手的时候拿真活儿试一把：把十份文件换成一千份的规模，把取消的分支真的写进循环里，看取消按下去之后咱们的进度停在了第几格。停下的位置准不准，就是您这一篇学没学到的验收线。

> 配图待制作：咱们把状态栏里的确定进度和忙碌指示摆进同一张对照截图（对照：同一份导入在两种反馈下的样子）

## 官方文档参考

笔者按 Qt 6.9.1 文档核对过忙碌指示与取消按钮的行为，代码笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。下列文档笔者都打开读过：

- [Qt 文档 · QProgressBar](https://doc.qt.io/qt-6/qprogressbar.html)：`setRange(0, 0)` 切换忙碌指示的说明。
- [Qt 文档 · QProgressDialog](https://doc.qt.io/qt-6/qprogressdialog.html)：模态与非模态两种用法、`minimumDuration` 与 `canceled()`。
