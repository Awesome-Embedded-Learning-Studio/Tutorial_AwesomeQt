---
title: "QMediaPlayer：播放管线、状态信号和加载时序"
description: "播放器为什么自己不出声也不出画面，setSource 返回了媒体还没加载，进度条和播放位置互相驱动时谁听谁的，错误走的是哪个信号。行为对照 Qt 6.9.1 源码。"
classes:
  - QMediaPlayer
  - QAudioOutput
  - QVideoWidget
  - QMediaDevices
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMediaPlayer：播放管线、状态信号和加载时序

QMediaPlayer 是 QtMultimedia 模块里的播放引擎，您给它一个地址，它就替您解码并推进播放。出声的活它交给了 QAudioOutput 去做，出画面的活交给了 QVideoWidget，所以声音和画面都各有各的口。同模块的 QCamera 和 QMediaRecorder 管的是采集和录制，播放的部分归本页讲。

创建它您就是把三个对象连起来，您选好了文件，之后您的一句 `play()` 就让它响起来了：

```cpp
#include <QMediaPlayer>
#include <QAudioOutput>
#include <QVideoWidget>

auto *player = new QMediaPlayer(this);
auto *audio = new QAudioOutput(this);
auto *video = new QVideoWidget(this);
player->setAudioOutput(audio);
player->setVideoOutput(video);
audio->setVolume(0.8f);
player->setSource(QUrl::fromLocalFile("/path/to/media.mp4"));
player->play();
```

## 播放器自己不出声也不出画面，输出靠两个搭档

您要是只创建了播放器、没接输出的话，画面和声音就都出不来了，因为 QMediaPlayer 拿到文件之后的活只有解码，送出去的事它一件都不做了。音频您得挂在 QAudioOutput 上，视频您得接一个能出画面的对象，指向它们的两个属性都在播放器身上（`qmediaplayer.h:40–41`）。

这对分工的好处是，纯音频的应用您只创建 QAudioOutput 就够了，QVideoWidget 一个您也不用摆。反过来您把 `setAudioOutput(nullptr)` 传回去，音频输出就关掉了（`qmediaplayer.cpp:750`）。视频那一侧的接法更有意思，咱们一起看它的实现（`qmediaplayer.cpp:987–999`）：

```cpp
    auto *sink = qobject_cast<QVideoSink *>(output);
    if (!sink && output) {
        auto *mo = output->metaObject();
        mo->invokeMethod(output, "videoSink", Q_RETURN_ARG(QVideoSink *, sink));
    }
    d->videoOutput = output;
    d->setVideoSink(sink);
```

`setVideoOutput()` 收的是一个 QObject，它做的头一件事是试着把对象当成 QVideoSink，对象不是 sink 的话，它就反射调用的 `videoSink()` 方法，拿到方法返回的 sink。QVideoWidget 恰好声明了一个 `Q_INVOKABLE` 的 `videoSink()`（`qvideowidget.h:26`），所以您把整个控件递过去，播放器自己就找到了里面的渲染口。底层真正承重的是 QVideoSink，QVideoWidget 只是把它包进了普通控件的壳里，所以窗口缩放和布局都归控件的机制管。

您想指定声音走哪个设备的话，您就动用 QMediaDevices，它给的 `defaultAudioOutput()` 是系统默认的输出（`qmediadevices.h:35`），`audioOutputs()` 列出的是全部输出设备（`qmediadevices.h:31`）。做播放设置页的时候，您把列出的设备让用户挑一个，挑中的传给 QAudioOutput 的 `setDevice()`（`qaudiooutput.h:35`）。

## setSource 返回了，媒体还没有加载

您刚调完 `setSource()` 就去读 `duration()` 的话，读出来的多半是 0，这时候去更新界面上的时长，您的显示就成了 00:00。源码的文档注释里写着这件事的来历（`qmediaplayer.cpp:599–600`）：这个函数记下地址之后就返回了，加载完没完的不等，有错没错的也不查。

加载是异步的，`setSource()` 做的事您数一数只有四件，它停掉当前的播放，记下了地址，把媒体交给了后端，然后发了一个 `sourceChanged`（`qmediaplayer.cpp:611–621`）。解析文件头和探测格式的活都在后端线程里做，所以您要等两个信号来报信。`durationChanged` 带着总时长来了，您的滑块范围才有东西可设。`mediaStatusChanged` 报到 `LoadedMedia` 了，媒体才真的就绪。状态枚举的八档从 `NoMedia` 一路排到了 `EndOfMedia`（`qmediaplayer.h:66–77`），您接得住 `LoadedMedia`、`BufferedMedia` 和 `EndOfMedia` 三档就够用了。

错误走的是同一条路，加载要是失败了，它也不抛异常的，您的 `errorOccurred` 槽会收到错误码和一句人话描述（`qmediaplayer.h:191`）。五种错误码是现成的，文件打不开的是 `ResourceError`，格式不认的是 `FormatError`（`qmediaplayer.h:79–86`）。您在这里把出错的原因显示给用户，界面就不再是点了播放却毫无反应的样子。

## stop 之后位置回到开头，setPosition 还挑时机

三个控制槽的分工您记牢了就少走弯路。`play()` 和 `pause()` 的活各自转给了后端（`qmediaplayer.cpp:509–516`、`qmediaplayer.cpp:533–539`），`stop()` 停下之外还把播放的位置归回了开头（`qmediaplayer.cpp:551`）。您想做“停止后接着放”的功能的话，位置要赶在 `stop()` 以前存下来的，回头您用 `setPosition()` 送回去。

`setPosition()` 这边有两道门它过了才动（`qmediaplayer.cpp:567–571`）：后端报告 `isSeekable()` 为真它才执行，传入的负数被 `qMax(position, 0ll)` 压回了 0。文件还没加载完的时候 seekable 是假的，所以您在加载中调它等于白调，拖动进度条的功能要等 `seekableChanged` 报了真再放开。

状态变了，`playbackStateChanged` 就随之发出来了（`qmediaplayer.cpp:106–110`），三档对应的是播放中、暂停和停止。播放按钮的文字跟着它切换，因为播放会因为错误、因为播到了末尾、因为您调用了 `stop()` 而停，这些路都不经过按钮自己的 `clicked`，所以以状态信号为唯一的依据，按钮的文字才不会停在错的地方。

## 进度条和播放位置互相驱动，谁听谁的

您的进度条要两头通：播放位置推着您的滑块走，用户拖动滑块的话又得让播放跳过去。两头的信号您接着写，中间有一处会让您的滑块打架：

```cpp
connect(player, &QMediaPlayer::positionChanged, this, [this](qint64 pos) {
    if (!progressSlider->isSliderDown()) {
        progressSlider->setValue(static_cast<int>(pos));
    }
    timeLabel->setText(formatTime(pos));
});
connect(progressSlider, &QSlider::sliderMoved, player, &QMediaPlayer::setPosition);
```

`positionChanged` 是在位置变动时发出的（`qmediaplayer.h:170`），频率跟着解码的节奏走。用户拖住滑块的那段时间里，它每来一次就把您的滑块拽回播放位置，拖动的手感就毁了。`isSliderDown()` 为真的含义是用户的手还按在滑块上，这时您跳过更新，您的位置标签照常刷。用户的手松开了之后，`sliderMoved` 已经在拖动的过程中把每一次的落点都送给了 `setPosition()`，所以播放从松手的地方接着走，两头就不再抢您的滑块了。

拖动的落点和实际起播的位置也不是一回事，预览用哪个位置的问题，教材里对应的篇章讨论了它的时序，这里的骨架您照上面写就不出错。

## 播完了想再来一遍：loops 和 EndOfMedia

播到末尾的时候，`mediaStatusChanged` 报的是 `EndOfMedia`，状态也就退回了停止。循环播放不用您盯着这个信号手工重启，因为 QMediaPlayer 的 `loops` 属性管的就是这件事（`qmediaplayer.h:34`），默认的值是放一遍，您的 `setLoops(QMediaPlayer::Infinite)` 设成了无限循环，`Infinite` 的值就是 -1（`qmediaplayer.h:91`）。设了它之后，播到了末尾就自动从开头再来。

不是所有文件都有的封面图、标题和艺术家，走的是另一个口：您的 `metaData()` 返回的是 QMediaMetaData，字段的取法是用键去取值（`qmediaplayer.h:37`），`metaDataChanged` 信号来告诉您元数据就绪了。读不到字段的文件，`QVariant` 返回的是无效值，您按空值处理就好。

## 另见

- [速查：QMediaPlayer](/cheatsheet/05-other-modules/04-qtmultimedia-player)，播放管线和常用信号的速查卡。
- [手册：QCamera 摄像头](/beginner/05-other-modules/05-qtmultimedia-camera)，同一模块里采集这一侧。
- [教程：用 Qt Multimedia 组织播放器的播放、缓冲与停止状态](/gui/22-audio-video-and-speech/01-player-states)，状态机怎么组织。
- [教程：拖动播放进度时，预览位置和实际播放位置何时同步](/gui/22-audio-video-and-speech/02-seek-preview-versus-position)，seek 的时序。
- [教程：换一台电脑就无法播放时，分别核对格式、编码和媒体后端](/gui/22-audio-video-and-speech/04-playback-fails-on-another-machine)，播放失败的排查。
- [文档：QMediaPlayer（Qt 6）](https://doc.qt.io/qt-6/qmediaplayer.html)，[QAudioOutput](https://doc.qt.io/qt-6/qaudiooutput.html)，[QVideoWidget](https://doc.qt.io/qt-6/qvideowidget.html)，[QMediaDevices](https://doc.qt.io/qt-6/qmediadevices.html)，[QMediaMetaData](https://doc.qt.io/qt-6/qmediametadata.html)。
