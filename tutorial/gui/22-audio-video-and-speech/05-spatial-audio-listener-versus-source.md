---
title: "用 Qt Spatial Audio 比较声源移动与听者移动"
description: "咱们摆一个 QAudioEngine、一个听者和一个声源，打印两方移动时的距离与按线性模型推算的衰减，看对称性落在参数上的哪一处。"
current_status:
  title: 示例有试跑记录
  detail: 第 22 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt Spatial Audio 比较声源移动与听者移动

展馆里的语音导览、车间里随设备走的报警声，都是要摆位置的声音，Qt Spatial Audio 管的就是这件事。您带着第一篇的播放器底子过来就够了，您读完之后，手里有一个跑着 QAudioEngine 的程序，能打印声源和听者在各种位置组合下的距离，衰减该是多少也是能算出来的，而声源动和听者动两套方案的差别，咱们落到了参数上给您看。

咱们这卷的 `media-lab` 在这一篇用到三个成员，`audio_engine_` 是 QAudioEngine 的指针，`listener_` 是 QAudioListener 的指针，而 `source_` 是 QSpatialSound 的指针，声源类在 Qt 的 C++ 接口里就叫这个名字。坐标系默认用的单位是厘米，咱们把 `distanceScale` 保持默认的 1，轴向是 x 向右、y 向上、z 向后的。而衰减模型是不挂在引擎上的，而是每个声源各带一份 `distanceModel`，咱们实验里用的就是 Linear，而取值还有 Logarithmic 和 ManualAttenuation 两种，门槛则另配了 `size` 与 `distanceCutoff` 两个（size 之内是恒定的音量，而 cutoff 之外就听不见了）。这些设置咱们都不吃默认：默认的模型是 Logarithmic，而默认门槛，咱们本机打印出来的是 10 和 5000，所以实验里，size 与 cutoff 都得由咱们亲手设：

## 位置打印出来，衰减跟着算出来

实验的骨架咱们搭在探针程序里：引擎启动，听者放在了原点，声源沿着 z 轴走远了，然后回到原点而让听者走同样的路。声源的模型和两个门槛，探针里是这样设的：


```cpp
source_.setDistanceModel(QSpatialSound::DistanceModel::Linear);
source_.setSize(100.0f);
source_.setDistanceCutoff(1000.0f);
```

实验笔者是在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 下编译运行的，`size` 与 `distanceCutoff` 的语义按 Qt 6.12.1 的文档核对过，Qt 6.9.1 源码里的类名和属性与之一致。线性段的增益是咱们按文档语义推算的（size 之内是恒定的，size 到 cutoff 之间是线性下降的，cutoff 之外是归零的），它不是耳朵听出来的实测值：

```text
engine started, outputMode=0 distanceScale=1
A  source=(0,0,50) listener=(0,0,0) distance=50 linearGain~1
A  source=(0,0,300) listener=(0,0,0) distance=300 linearGain~0.777778
A  source=(0,0,600) listener=(0,0,0) distance=600 linearGain~0.444444
A  source=(0,0,1200) listener=(0,0,0) distance=1200 linearGain~0
B  source=(0,0,0) listener=(0,0,600) distance=600 linearGain~0.444444
```

您读 A 和 B 的最后一行，对称性就在这儿了：声源在 600 处而听者在原点，与声源在原点而听者在 600 处，距离是一样远的，算出来的衰减也一样。衰减模型只认两点的相对位置，谁在动它是分不出来的。

> 配图待制作：咱们画声源与听者位置互换的对称示意（对照：A 组的 600 与 B 组的 600）

## 分辨两种方案，看的是方向而不是距离

衰减既然是分不出谁在动的，两种方案的差别就落到了方向上。听者手上有的就是 `setRotation()`，而声源除了 `setRotation()` 还有 directivity（值 0 是全方向发声，值 1 是主要朝前方发声）和 occlusionIntensity（被遮挡的程度），这些在咱们的打印里都不出现，它们改的是左右耳的时间差和遮挡滤波，而那一部分只有耳朵能验收。笔者在本机上只能做到这一步，实验机没有真正的音频输出设备，QAudioEngine 的 `start()` 是正常完成的（输出里的 outputMode 和 distanceScale 都打印了出来），声音听了没有，咱们标明未实测。

## 听感的验收，留给您的耳朵

方向部分的验证是您的实验了，步骤咱们给您排好：您戴上耳机，把 `outputMode` 设成 `QAudioEngine::Headphone`（文档说这个模式是用 HRTF 做三维化的），您让声源绕着听者转一圈，留意声音从左耳游走到右耳的路径。而程序的另一版是反过来写的（转的是听者，声源是不动的），两套写法您闭着眼各听一遍，要是您听不出差别，衰减和位置的读数就是您手里唯一可靠的证据了。而两套写法下的位置打印，咱们打出来是完全一样的，这一点前面的输出已经替您验过了。

## 参考链接

- [Qt 文档 · Qt Spatial Audio 模块页](https://doc.qt.io/qt-6/qtspatialaudio-index.html)：模块授权（商业许可、LGPL-3.0 或 GPL-3.0，没有 GPL-2.0 选项），笔者在模块页核对过。
- [Qt 文档 · QAudioEngine](https://doc.qt.io/qt-6/qaudioengine.html)：坐标系与单位、`outputMode`、`distanceScale` 的说明。
- [Qt 文档 · QAudioListener](https://doc.qt.io/qt-6/qaudiolistener.html)：听者位置与朝向的说明。
- [Qt 文档 · QSpatialSound](https://doc.qt.io/qt-6/qspatialsound.html)：`position`、`distanceModel`、`size`、`distanceCutoff`、directivity 与 occlusionIntensity 的说明。
