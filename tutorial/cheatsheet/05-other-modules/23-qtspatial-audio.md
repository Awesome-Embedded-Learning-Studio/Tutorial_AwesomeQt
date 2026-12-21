---
title: "Qt Spatial Audio 速查"
description: "QAudioEngine、QSpatialSound、QAudioListener 和 QAudioRoom 怎么创建、怎么设坐标和单位、怎么选输出模式和衰减模型，笔者按用法逐个讲。"
classes:
  - QAudioEngine
  - QSpatialSound
  - QAudioListener
  - QAudioRoom
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# Qt Spatial Audio 速查

您用 Qt Spatial Audio，做的是在三维空间里摆一个引擎、若干声源和一个听者的事，引擎替您算出带方向感的输出。笔者在本页按用法把四个类的常用设置讲一遍，机制和单位的来历都在手册页里，本页您只看怎么写。

## 创建引擎、声源和听者

您把引擎、声源、听者各建一个，声源和听者创建的时候把引擎当父对象传了进去：

```cpp
#include <QAudioEngine>
#include <QAudioListener>
#include <QSpatialSound>

QAudioEngine engine;
QSpatialSound sound(&engine);
sound.setSource(QUrl::fromLocalFile("shot.wav"));
sound.setPosition(QVector3D(300, 0, -200));
QAudioListener listener(&engine);
engine.start();
```

您调了 `engine.start()` 之后引擎就开始推数据，声源的位置和朝向您随时改，改了立刻就生效。一个引擎能接的听者只有一个，第二个 `QAudioListener` 您挂上去之后，等着您的就是一条拒绝警告。

## 设坐标和单位

坐标用的是 `QVector3D`，轴向是 x 向右、y 向上、z 向后的，默认的单位是厘米。您想要米作单位的话，设一次换算就行了，全场景都跟着您的设置变：

```cpp
engine.setDistanceScale(QAudioEngine::DistanceScaleMeter);  // 100
sound.setPosition(QVector3D(3, 0, -2));  // 右前方 3 米
```

`size`、`distanceCutoff` 和听者的位置走的也是这个换算，您不用另外乘。

## 选输出模式

您给戴耳机的用户配 `Headphone`，它才走完整的双耳合成，而 `Stereo` 和 `Surround` 都算扬声器模式，只差声道的映射：

```cpp
engine.setOutputMode(QAudioEngine::Headphone);
```

## 选距离衰减模型

默认的模型按对数衰减，设的 `size` 之内音量是恒定的，`distanceCutoff` 之外就听不见了。默认的门槛很小（0.1 和 50，单位跟您的换算走），您按场景设两个数：

```cpp
sound.setDistanceModel(QSpatialSound::DistanceModel::Logarithmic);
sound.setSize(50);
sound.setDistanceCutoff(3000);
```

您想要音量完全自己控制，就换 `ManualAttenuation` 好了，再配 `setManualAttenuation()` 的一个数，距离就不再影响您的音量了。

## 循环播放和总音量

`setLoops()` 由您填播放的次数，填的 `QSpatialSound::Infinite` 表示永远循环，引擎的总音量您用 `setMasterVolume()` 一句调完：

```cpp
sound.setLoops(QSpatialSound::Infinite);
engine.setMasterVolume(0.8f);
```

## 加一间房间的混响

您建一个 `QAudioRoom`，六个面各配了一种材质，反射和混响的总量交给四个增益属性调：

```cpp
#include <QAudioRoom>

QAudioRoom room(&engine);
room.setDimensions(QVector3D(1000, 300, 800));
room.setWallMaterial(QAudioRoom::FrontWall, QAudioRoom::ConcreteBlockCoarse);
room.setReflectionGain(0.7f);
room.setReverbGain(0.5f);
```

材质有 24 种供您选，吸音的选 `AcousticCeilingTiles`，反声的选 `Marble`。您的听者走进房间之后，混响才起得了作用。

| 目的 | 写法 |
| --- | --- |
| 坐标单位换米 | `engine.setDistanceScale(QAudioEngine::DistanceScaleMeter)` |
| 耳机模式 | `engine.setOutputMode(QAudioEngine::Headphone)` |
| 循环播放 | `sound.setLoops(QSpatialSound::Infinite)` |
| 不带定位的背景音 | `QAmbientSound` 挂引擎上 |
| 听者朝向 | `listener.setRotation(QQuaternion)` |

## 另见

- [手册：Qt Spatial Audio](/beginner/05-other-modules/23-qtspatial-audio)，厘米坐标、唯一听者、输出模式三档和衰减模型的来历。
- [教程：用 Qt Spatial Audio 比较声源移动与听者移动](/gui/22-audio-video-and-speech/05-spatial-audio-listener-versus-source)，声源动和听者动在参数上的对称性。
- [文档：QAudioEngine（Qt 6）](https://doc.qt.io/qt-6/qaudioengine.html)，[QSpatialSound](https://doc.qt.io/qt-6/qspatialsound.html)，[QAudioListener](https://doc.qt.io/qt-6/qaudiolistener.html)，[QAudioRoom](https://doc.qt.io/qt-6/qaudioroom.html)。
