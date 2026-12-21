---
title: "Qt Spatial Audio：声源、听者和厘米坐标"
description: "空间音频的三个对象怎么分工，坐标默认为什么按厘米算，听者为什么只能有一个，输出模式的三档各走哪条路，距离衰减模型怎么选，房间的材质表长什么样。行为对照 Qt 6.9.1 源码。"
classes:
  - QAudioEngine
  - QSpatialSound
  - QAudioListener
  - QAudioRoom
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# Qt Spatial Audio：声源、听者和厘米坐标

Qt Spatial Audio 管的是带位置的声音：您给声源一个三维坐标，引擎按听者的位置和朝向算出双耳立体的输出。普通长音频的播放归 QMediaPlayer，短促的提示音归 QSoundEffect，手册的 [QMediaPlayer](/beginner/05-other-modules/04-qtmultimedia-player) 一页讲前者。模块里您打交道的是四个类，QAudioEngine 是您建的引擎，QSpatialSound 是您摆的声源，QAudioListener 是听者的位置，QAudioRoom 是您围出来的房间，而不带位置的背景音您用 QAmbientSound，它挂在您的引擎上但不参与定位。

摆一个最小的场景您只要几行，您的声源放在右前方，听者就坐在原点了：

```cpp
#include <QAudioEngine>
#include <QAudioListener>
#include <QSpatialSound>

QAudioEngine engine;
QSpatialSound shot(&engine);
shot.setSource(QUrl::fromLocalFile("shot.wav"));
shot.setPosition(QVector3D(300, 0, -200));
QAudioListener listener(&engine);
listener.setPosition(QVector3D(0, 0, 0));
engine.start();
```

## 坐标的单位是厘米，默认不是米

您给 `setPosition()` 写一个 2，本意是两米远了，实际放出去的声源离听者只有两厘米，声音是贴着您的耳朵响的。`setPosition()` 里把您给的数乘上了引擎的 `distanceScale`（`qspatialsound.cpp:57–64`），而 `distanceScale()` 读回来的时候又乘了 100（`qaudioengine.cpp:584–587`），默认值 1 对应的头文件常量就叫 `DistanceScaleCentimeter`（`qaudioengine.h:53–54`），所以整套 API 的默认单位是厘米。

您想要米作单位的话，在创建引擎之后加一句换算就行了：

```cpp
engine.setDistanceScale(QAudioEngine::DistanceScaleMeter);  // 100
```

声源的 `size` 和 `distanceCutoff` 走的是同一个换算（`qspatialsound.cpp:290、315`），听者的位置也一样（`qaudiolistener.cpp:59–67`），所以换算开关您设一处就够了，全场景都跟着您的设置变。

## 第二个听者进不来

引擎的公开接口里没有取听者的函数，听者是您自己 `new QAudioListener(&engine)` 挂上去的。一个引擎认的听者只有一个，第二个您挂上来的时候，`setEngine()` 查到位置已经被占了，就发一条警告然后把自己跟引擎的连接断掉（`qaudiolistener.cpp:108–126`），运行时您会看到这样的输出：

```text
Ignoring attempt to add a second listener to the spatial audio engine.
```

被拒的那个听者从此是孤儿，您在它上面设的位置朝向都不再进引擎。游戏里的听者跟着角色走，您复用同一个 `QAudioListener` 改坐标就行，不要每帧造一个新的。

## 输出模式三档，Headphone 才走双耳合成

您能选的 `OutputMode` 有 `Surround`、`Stereo`、`Headphone` 三档（`qaudioengine.h:29–33`）。名字容易让您以为 Stereo 是给耳机的，咱们看看源码里的分法：`setOutputMode()` 对三档的处理是一句 `SetStereoSpeakerMode(mode != Headphone)`（`qaudioengine.cpp:418–428`），这么写的效果，是 `Surround` 和 `Stereo` 两档都开着扬声器模式的，两档的差别只在声道的映射上，`Surround` 按设备的实际配置映射，而 `Stereo` 固定映射成双声道（`qaudioengine.cpp:66–67`）。只有 `Headphone` 把扬声器模式关掉了，走的是完整的双耳合成。

所以您要给耳机用户配的是 `Headphone`：

```cpp
engine.setOutputMode(QAudioEngine::Headphone);
```

`start()` 的时候这句设置还会再设一遍（`qaudioengine.cpp:494`），您在启动之前改完就行。

## 距离衰减默认按对数，ManualAttenuation 把引擎的衰减关掉

每个声源带的衰减模型是各自一份的，默认的那档是 `Logarithmic`（`qspatialsound_p.h:45`），而距离越远，声音就降得越缓了。`updateDistanceModel()` 里三档的映射是这样的（`qspatialsound.cpp:148–164`）：`Linear` 映到的是线性滚降，`Logarithmic` 走的是默认分支，而 `ManualAttenuation` 映到了“无滚降”，距离衰减从此不归引擎管了，音量只由您给的 `manualAttenuation` 一个数控制（`qspatialsound.cpp:336`）。

默认的两个门槛也在厘米上，`size` 的出厂值是 0.1 厘米，`distanceCutoff` 的出厂值是 50 厘米（`qspatialsound_p.h:46–47`）。`size` 之内音量是恒定的，`cutoff` 之外就听不见了，所以您不改参数的话，声源挪出半米就没了。教程那篇把两个门槛调到了 100 和 1000 的量级（见页尾另见），您照自己的场景设就行：

```cpp
shot.setDistanceModel(QSpatialSound::DistanceModel::Logarithmic);
shot.setSize(50);           // 半米内满音量
shot.setDistanceCutoff(3000); // 30 米外没声
```

## 房间材质是一张写死的表

`QAudioRoom` 让您用 6 个面加 24 种材质描述一个房间，材质从 `Transparent` 排到了 `UniformMaterial`（`qaudioroom.h:30–54`），墙面的枚举是左右、地板、天花板、前后各一面（`qaudioroom.h:57` 起）。在源码里每种材质是一对写好了的数，管着遮挡和阻尼（`qaudioroom.cpp:41–67`）：`Marble` 的遮挡是 4、阻尼是 1，声音碰上它就又亮又长了。`AcousticCeilingTiles` 的遮挡是 0、阻尼是 0.1，声音贴上去就被吸掉了。

您给房间的四个混响参数再调一层总的量：`reflectionGain`、`reverbGain`、`reverbTime`、`reverbBrightness`（`qaudioroom.h:22–25`）。房间的效果只在听者进了房间的时候生效，引擎每帧找的是包含听者的最小的那个房间（`qaudioengine.cpp:273–279`），声源在屋里而听者在屋外时，您听到的只有距离衰减。

## 另见

- [速查：Qt Spatial Audio](/cheatsheet/05-other-modules/23-qtspatial-audio)，引擎、声源、听者和房间的常用设置。
- [手册：QMediaPlayer](/beginner/05-other-modules/04-qtmultimedia-player)，不带定位的播放管线。
- [教程：用 Qt Spatial Audio 比较声源移动与听者移动](/gui/22-audio-video-and-speech/05-spatial-audio-listener-versus-source)，声源动和听者动在参数上的对称性。
- [文档：QAudioEngine（Qt 6）](https://doc.qt.io/qt-6/qaudioengine.html)，[QSpatialSound](https://doc.qt.io/qt-6/qspatialsound.html)，[QAudioListener](https://doc.qt.io/qt-6/qaudiolistener.html)，[QAudioRoom](https://doc.qt.io/qt-6/qaudioroom.html)，[模块总览](https://doc.qt.io/qt-6/qtspatialaudio-index.html)。
