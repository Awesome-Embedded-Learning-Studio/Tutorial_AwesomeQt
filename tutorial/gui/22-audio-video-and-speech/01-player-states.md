---
title: "用 Qt Multimedia 组织播放器的播放、缓冲与停止状态"
description: "咱们把 QMediaPlayer 的 playbackState 和 mediaStatus 两个状态机接上打印，看着一段音频从加载、缓冲走到结束，再对照暂停与停止在位置上的差别。"
current_status:
  title: 示例有试跑记录
  detail: 第 22 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt Multimedia 组织播放器的播放、缓冲与停止状态

状态栏里的几行小字是播放器的脸面，您写的“正在播放”这样的文案，出处都是您接好的状态机。咱们这一卷做的是带声音和画面的界面，这一篇管的就是这几行字的出处。您带着第一卷的窗口手艺和第十六卷的定时器手感过来就够了，您读完之后，手里的程序能打印出 QMediaPlayer 从加载一段媒体走到播完的每一次状态变化，您也说得清哪行字该在哪个时刻出现。

咱们这卷的示例工程叫 `media-lab`，咱们六篇共用一个 `MediaLabWindow`，它是 QMainWindow 的子类。笔者往窗口里放了 `player_` 这个 QMediaPlayer 指针、`audio_output_` 这个 QAudioOutput 指针，还有您要用的 `position_slider_` 和 `status_label_` 两块控件。有个接线动作您别漏掉，Qt 6 的迁移说明里写得明白，QMediaPlayer 默认是不连任何音频输出的，咱们要自己调用 `player_->setAudioOutput(audio_output_)`，漏了这行的话，声音就不会有了。

## 两个状态机，各管各的事

QMediaPlayer 内部跑着的是两台状态机，咱们分开看。咱们数 `playbackState` 的格子，数下来的名字是 Stopped、Playing 和 Paused，它答的是“现在在不在出声”的问题。咱们数 `mediaStatus` 的取值，咱们数下来一共有八个（从 NoMedia 到 InvalidMedia，中间还备着一个给网络卡顿用的 StalledMedia），它答的是“手头的媒体准备到了什么程度”。两台机器的格子数不同，而且互不同步，所以界面文案要分别接它们的通知，这个咱们打印一遍就看清楚了。

实验用的媒体咱们用 ffmpeg 现做，一段六秒的正弦音就够：

```bash
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=6" -ar 44100 -ac 2 tone6s.wav
```

探针程序把两台状态机的通知接在了同一个打印函数上，笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 下编译运行了它，两台状态机的取值和顺序按 Qt 6.9.1 源码里的 `qmediaplayer.h` 核对过：

```cpp
player_ = new QMediaPlayer(this);
audio_output_ = new QAudioOutput(this);
player_->setAudioOutput(audio_output_);
connect(player_, &QMediaPlayer::playbackStateChanged,
        this, &MediaLabWindow::updateStatus);
connect(player_, &QMediaPlayer::mediaStatusChanged,
        this, &MediaLabWindow::updateStatus);
connect(player_, &QMediaPlayer::bufferProgressChanged,
        this, &MediaLabWindow::updateStatus);
```

`updateStatus()` 把三个读数合成一行打了出来，`setSource()` 之后咱们立刻调 `play()`，输出是摘录（ffmpeg 后端探测文件时自己往标准错误打了几行流信息，那不是程序打的，咱们删掉了它们，行序是保留的）：

```text
state=Stopped mediaStatus=LoadingMedia buffer=0 position=0
state=Stopped mediaStatus=LoadedMedia buffer=0 position=0
state=Playing mediaStatus=LoadedMedia buffer=0 position=0
state=Playing mediaStatus=BufferingMedia buffer=0.25 position=0
state=Playing mediaStatus=BufferedMedia buffer=1 position=0
state=Stopped mediaStatus=BufferedMedia buffer=1 position=6000
state=Stopped mediaStatus=EndOfMedia buffer=0 position=6000
```

缓冲的数字随机器而异，咱们的实验机上是 0.25 一跳跳到了 1。有几个时刻值得您盯着看，`LoadedMedia` 到了，您才看到状态走进 Playing。播完了的时候 playbackState 自己回到了 Stopped，position 停在了 6000 而不归零，buffer 在结束时反而清了零。所以播完的那行字，您要接的是 `EndOfMedia`，光看 playbackState 的话，播完了和还没开播是分不出来的。

> 配图待制作：咱们把两台状态机在这次播放里的时序画进同一张对照图（对照：playbackState 的三格与 mediaStatus 的取值变化）

## 缓冲这件事，本地文件也要走

有的朋友以为缓冲是网络播放才有的概念，咱们的输出说明本地文件也走了一遍 BufferingMedia。咱们判断起来不难，`bufferProgress()` 返回 0 到 1 之间的小数，1 就是这块媒体全部进了缓冲。而网络流上它会慢慢涨，您可以在界面上显示“缓冲 25%”这样的字，本地文件上它一瞬就到了 1，那行字多半是来不及露脸的。所以缓冲文案要拿它做条件而不是做常驻显示，文档对 `bufferProgress` 的说明也是这个意思。

## 停止和暂停，位置一个归零一个保留

状态栏里的“停止”“暂停”不是随便写的，它们背后的动作完全不同，咱们拿读数来对照。咱们让播放走到大约两秒，接着咱们依次做暂停、恢复、停止、再播，四组读数就打在下面了。

```text
after pause  state=2 status=5 position=2043
after resume state=1 status=5 position=2043
after stop   state=0 status=2 position=0
play again   state=1 status=4 position=0
```

咱们把数字对照枚举来读，您就清楚了，暂停把位置留在了 2043 毫秒，恢复是从原地继续的。停止把位置清了零，mediaStatus 退回到了 LoadedMedia（取值 2）。再点播放的话，它要走的是 BufferingMedia（取值 4）这一遍，然后才轮到 BufferedMedia（而且这一遍是重放的）。play again 那一行抓的是重放开头缓冲没完成的一瞬，打印的时机晚一点的话，那里就是 status=5 了。这对按钮的可用性有直接的推论，咱们能推出：暂停按钮只在 Playing 时亮，停止之后您想续播，就只能从头来一遍了。咱们给用户的文案就得写准，写了“暂停”的地方，回来时的画面和声音必须还在原处。

## 没有音频输出设备时，播放照走，声音没有

咱们的实验机没有真正的扬声器，只有 WSLg 提供的一个处于挂起状态的虚拟输出，`pactl list sinks` 打出来的名字是 RDPSink，状态写的是 SUSPENDED。笔者在这个环境里跑了上面的程序，而播放从头到尾都没有报错，咱们也没等到一次 `errorOccurred`，六秒走完了，EndOfMedia 照常出现了，只是耳朵听不到东西了。这一点您要记下，设备缺失并不等于出了错误，很多机器的音频设备被占用或者干脆不存在时，QMediaPlayer 照样走完了状态机。咱们做自动化验证时，靠的正是这些状态和位置读数，而不是耳朵。

您的 `status_label_` 现在可以照着这套读数写字了，LoadingMedia 的时候写“正在读取”，BufferingMedia 且 buffer 小于 1 的时候写“缓冲中”，EndOfMedia 的时候写“播完了”。下一篇咱们把进度滑杆接上播放器，拖动时的预览位置和真实播放位置要分两个时刻处理。

## 参考链接

- [Qt 文档 · QMediaPlayer](https://doc.qt.io/qt-6/qmediaplayer.html)：`playbackState`、`mediaStatus`、`bufferProgress` 的说明与枚举表。
- [Qt 文档 · Qt Multimedia 模块页](https://doc.qt.io/qt-6/qtmultimedia-index.html)：模块授权（商业许可、LGPL-3.0 或 GPL-2.0）、FFmpeg 后端说明、Qt 6.6 起的权限 API，笔者在模块页核对过。
- [Qt 文档 · Changes to Qt Multimedia](https://doc.qt.io/qt-6/qtmultimedia-changes-qt6.html)：播放器默认不连音频输出的迁移说明，以及 Linux 上音频依赖 PulseAudio 的备注。
