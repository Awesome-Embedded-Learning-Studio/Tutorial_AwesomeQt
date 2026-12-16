---
title: "拖动播放进度时，预览位置和实际播放位置何时同步"
description: "咱们把 position_slider_ 接上真播放器，打印拖动时的滑杆值与 positionChanged 序列，看预览和播放两个时刻各自发生在哪。"
current_status:
  title: 教材已成稿
  detail: 第 22 章 · 第 2 节
  variant: published
---

# 拖动播放进度时，预览位置和实际播放位置何时同步

这一篇咱们把第十五卷练过的拖动实验搬到真播放器上。您在[《用 QSlider 试两种跳转时机，比较预览和播放位置的偏差》](/gui/15-reading-desktop-software/07-two-seek-timings-with-qslider)里已经量过 `sliderMoved` 和 `sliderReleased` 的分工，那里模拟的播放位置靠定时器在走，咱们这里换成真的 QMediaPlayer，预览和播放脱钩的距离、松手那一刻的同步，都要拿真实的 `positionChanged` 序列来量。您读完之后，手里有一组真播放器的位置打印，拖动路上哪一刻该刷预览、哪一刻该付跳转的代价，数字替您回答。

咱们接着用 `media-lab` 工程。`position_slider_` 的两条连接是这一篇的主角，咱们分工给 `sliderMoved` 的是预览，而跳转用的 `player_->setPosition()` 是由 `sliderReleased` 来调的：

```cpp
connect(position_slider_, &QSlider::sliderMoved,
        this, &MediaLabWindow::seekPreview);
connect(position_slider_, &QSlider::sliderReleased,
        this, &MediaLabWindow::commitSeek);
```

`seekPreview(int)` 把预览的目标时刻记下来刷给 `status_label_`，真正把位置交给播放器的是 `commitSeek()`。咱们没法用真鼠标拖滑杆，就在实验里调 `setSliderDown(true)` 来模拟按住滑块的动作，连着三步 `setSliderPosition` 走到了 20000、35000、48000，末了 `setSliderDown(false)` 松手，鼠标拖动走的通知路和它是一条。

## 播放位置的到达节奏

跳转的讨论之前，您得知道 `positionChanged` 多久来一次。笔者把位置序列打印了出来，实验是在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上做的，信号间隔随机器的负载会晃，下面是笔者摘录的：

```text
tick   t=118ms positionChanged 92
tick   t=218ms positionChanged 185
tick   t=317ms positionChanged 278
tick   t=417ms positionChanged 371
```

多数间隔是一百毫秒上下的，偶尔挤进一格五十毫秒的。您给进度条配的文字或者帧预览，如果您的文字按这个节奏跟着刷，观感上是够用的，它本来就是播放器自己对外报位置的节拍。

## 松手跳：拖动路上两个位置各走各的

只接 `sliderReleased` 的话，拖动期间滑杆的值和播放器的位置是两股道上的。咱们开着播放做拖动，摘了输出放在下面：

```text
tick    t=1517ms positionChanged 1486
move    t=1601ms sliderMoved 20000 (只记预览)
tick    t=1618ms positionChanged 1578
move    t=1801ms sliderMoved 35000 (只记预览)
move    t=2001ms sliderMoved 48000 (只记预览)
rel     t=2301ms sliderReleased 48000 -> setPosition
tick    t=2301ms positionChanged 48000
tick    t=2417ms positionChanged 48092
final   position=48928 state=1
```

您把这段序列读下来，能看清的是这些事。拖动路上滑杆报了 48000，而播放器还在 2000 出头自己往前走，两边谁也不理谁的，这正是预览便宜、跳转贵的时候要的形态。松手时刻 `positionChanged 48000` 紧跟着就到了，咱们两轮实测一次落在同一个调度里、一次隔了约七毫秒，毫秒级的对齐是随机器的调度而异的，跳转本身是一步也没有拖的。之后位置接着 48092、48185 地涨，播放从新位置续上了。

## 实时跳：每一步 `setPosition` 都立刻兑现

咱们把跳转改接到 `sliderMoved` 上，每一步拖动都付一次跳转的代价，跑出来的输出是这样的：

```text
move   t=1600ms sliderMoved 20000 -> setPosition
tick   t=1600ms positionChanged 20000
move   t=1800ms sliderMoved 35000 -> setPosition
tick   t=1800ms positionChanged 35000
move   t=2000ms sliderMoved 48000 -> setPosition
tick   t=2000ms positionChanged 48000
```

而每一步 `sliderMoved` 之后，`positionChanged` 都紧跟着带着新值到的，播放位置是跟得死紧的。跟得紧的代价您也看得见，三步拖动付了三次跳转，它把解码器拽起来三回了。第十五卷的模拟器量出了同一个方向的现象，而真播放器把代价报得更实在：本地文件上代价还扛得住，换到网络流或者硬解的片源上，您这三连跳就是三段加载。

> 配图待制作：咱们画拖动期间滑杆值与 positionChanged 的两条序列（对照：松手跳的分叉与实时跳的重合）

## 预览和跳转，各接到各的信号上

咱们把两组序列并排读完，接法就定了。预览的刷新接 `sliderMoved`，它的刷新是便宜的，而且拖动的每一步都有通知到。真正付跳转代价的 `setPosition`，咱们接到 `sliderReleased` 上，一次拖动只付一次的代价。VLC 在拖动路上给的是时间提示而不给画面，用的正是这个分工，您在[《研读 VLC 播放器：拖动进度时哪些提示跟着变化》](/gui/15-reading-desktop-software/06-vlc-seek-feedback)里已经见过它的样子，分工是一样的。`tracking` 属性您保持默认的开启就好，`valueChanged` 的落定值留给需要它的场合（比如把位置存回设置），这一篇的活 `sliderMoved` 加 `sliderReleased` 两个信号就够了。

## 参考链接

- [Qt 文档 · QMediaPlayer](https://doc.qt.io/qt-6/qmediaplayer.html)：`positionChanged` 的通知说明与 `setPosition` 的行为。
- [Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)：`sliderMoved`、`sliderReleased` 与 `tracking` 的说明，笔者核对的是 Qt 6 文档当前版本，通知顺序另在 Qt 6.9.1 源码 `qabstractslider.cpp` 中确认。
