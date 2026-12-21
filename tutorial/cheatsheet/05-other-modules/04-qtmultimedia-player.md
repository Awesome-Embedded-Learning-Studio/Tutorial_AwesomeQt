---
title: "QMediaPlayer 速查"
description: "QMediaPlayer 怎么搭播放管线、怎么控制播放、怎么接进度条和音量、怎么处理错误和元数据，笔者按用法逐个讲。"
classes:
  - QMediaPlayer
  - QAudioOutput
  - QVideoWidget
  - QMediaDevices
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMediaPlayer 速查

QMediaPlayer 是 QtMultimedia 的播放引擎，解码的活它管，出声出画面归它的两个搭档。笔者在本页按用法把 API 讲一遍，表现为什么会这样、加载的时序出在哪，都放在了手册页里，本页您只看怎么用。

## 搭播放管线，连同最常调的几项

您把播放器、音频输出和视频控件三样连起来，管线就通了：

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
```

`setVolume()` 收的是 0.0 到 1.0 的浮点数（`qaudiooutput.h:36`），静音的活用 `setMuted()`，音量不动而只关声音。纯音频的场合您不要 QVideoWidget，播 mp3 的播放器接一个 QAudioOutput 就够了。

## 选源和换输出设备

本地文件您用 `QUrl::fromLocalFile()`，网络流的话直接给 `QUrl`：

```cpp
player->setSource(QUrl::fromLocalFile("/path/to/media.mp4"));
player->setSource(QUrl("https://example.com/stream.m3u8"));
```

`setSource()` 换源的时候会把当前的播放停掉了再换。设备的选择走 QMediaDevices，它给的 `defaultAudioOutput()` 是系统默认的输出（`qmediadevices.h:35`），`audioOutputs()` 列出的是全部设备，您把用户挑中的传给 `audio->setDevice()`（`qaudiooutput.h:35`）。

## 播放控制

四个控制槽都是属性式的接口，您照下面的写法用就是了：

```cpp
player->play();              // 开始或恢复
player->pause();             // 暂停，位置不动
player->stop();              // 停止，位置归零
player->setPosition(30000);  // 跳到 30 秒处，单位毫秒
player->setLoops(QMediaPlayer::Infinite);  // 无限循环，值是 -1
```

读状态用的 `position()`、`duration()` 和 `playbackState()` 都是属性，`duration()` 在加载完成以前您读出来的就是 0。循环的开关是 `setLoops()`（`qmediaplayer.h:144`），设了之后播到了末尾就自动从头再来。

## 进度条两头接

您让播放位置推着滑块，拖动了滑块就跳位置，两行连接就写完了：

```cpp
connect(player, &QMediaPlayer::positionChanged, slider, &QSlider::setValue);
connect(slider, &QSlider::sliderMoved, player, &QMediaPlayer::setPosition);
connect(player, &QMediaPlayer::durationChanged,
        [slider](qint64 d) { slider->setRange(0, static_cast<int>(d)); });
```

用户按住滑块的期间，头一条连接会把您的滑块拽回播放位置，您用 `slider->isSliderDown()` 挡一下，松手了之后再放开。滑块的范围要等 `durationChanged` 来了再设。

## 状态和错误信号

状态变了您就换按钮的文字，出错了就显示原因，两头的活各归一个信号：

```cpp
connect(player, &QMediaPlayer::playbackStateChanged, this,
    [btn](QMediaPlayer::PlaybackState s) {
        btn->setText(s == QMediaPlayer::PlayingState ? "暂停" : "播放");
    });
connect(player, &QMediaPlayer::errorOccurred, this,
    [](QMediaPlayer::Error, const QString &msg) { qWarning() << msg; });
```

您接住 `errorOccurred` 之后，错误码有现成的五种，文件打不开的是 `ResourceError`，格式不认的是 `FormatError`（`qmediaplayer.h:79–86`）。加载的档位走 `mediaStatusChanged`，`LoadedMedia` 是就绪的意思，`EndOfMedia` 是播到了末尾（`qmediaplayer.h:66–77`）。

## 读元数据

标题、艺术家和封面的信息您从 `metaData()` 拿，字段的取法是用键取值：

```cpp
QMediaMetaData meta = player->metaData();
qDebug() << meta.stringValue(QMediaMetaData::Title);
auto cover = meta.value(QMediaMetaData::ThumbnailImage);
if (cover.isValid()) {
    pixmapLabel->setPixmap(QPixmap::fromImage(cover.value<QImage>()));
}
```

`metaDataChanged` 信号到了您再去读，读不到的字段返回的是无效的 `QVariant`，您按空值处理就好。

| 信号 | 何时发出 |
| --- | --- |
| `sourceChanged` | `setSource()` 记下新地址之后 |
| `durationChanged` | 后端解析出总时长 |
| `positionChanged` | 播放位置变动 |
| `playbackStateChanged` | 播放中、暂停、停止之间切换 |
| `mediaStatusChanged` | 加载、缓冲、播完等档位变化 |
| `errorOccurred` | 播放出错，带错误码和描述 |

## 另见

- [手册：QMediaPlayer](/beginner/05-other-modules/04-qtmultimedia-player)，播放管线怎么接、加载的时序、进度条两头为什么打架。
- [文档：QMediaPlayer（Qt 6）](https://doc.qt.io/qt-6/qmediaplayer.html)，[QAudioOutput](https://doc.qt.io/qt-6/qaudiooutput.html)，[QVideoWidget](https://doc.qt.io/qt-6/qvideowidget.html)。
