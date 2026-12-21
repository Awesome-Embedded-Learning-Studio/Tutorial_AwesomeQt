---
title: "QDial 速查"
description: "QDial 怎么创建、怎么设范围和 wrapping、怎么开刻度，笔者按用法逐个讲。"
classes:
  - QDial
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QDial 速查

QDial 是圆形的旋钮控件，界面要模拟音量旋钮、仪表盘的时候您就用它。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事的讨论都在手册页里，本页您只看怎么用。

## 创建，连同范围和当前值

构造出来是 0 到 99 的范围，您用 setRange 换成自己的，初始值您用 setValue 设：

```cpp
#include <QDial>

auto *dial = new QDial(this);
dial->setRange(0, 240);
dial->setValue(0);
connect(dial, &QDial::valueChanged, this, &Dashboard::onSpeedChanged);
```

`valueChanged(int)` 在数值变化的时候发出，触发它的有用户的拖动、键盘的操作和代码里的 `setValue`，实时回显数值您就连它。当前的值您用 `value()` 读。默认的 wrapping 是关着的，刻度也是不画的，改法您看下面两节。

## 循环值域：setWrapping

值域本来循环的参数（角度、色相就是这样的），您把 wrapping 打开，拧过了最大值就从最小值接着走：

```cpp
auto *angleDial = new QDial(this);
angleDial->setRange(0, 359);
angleDial->setWrapping(true);
```

温度、速度的物理量您别开它，用户拧过了头就跳回最小值，逻辑上是错的。开关只影响以后的拖动，已经停着的指针是不动的（qdial.cpp:303–309）。

## 刻度：setNotchesVisible 和 notchTarget

您调 `setNotchesVisible(true)`，圆盘的周围就画出一圈刻度，刻度的间距由 `notchTarget` 和范围一起算出来，`notchTarget` 是您期望的像素间距，默认的值是 3.7（qdial.cpp:336–344）：

```cpp
auto *volumeDial = new QDial(this);
volumeDial->setRange(0, 100);
volumeDial->setSingleStep(10);
volumeDial->setNotchesVisible(true);   // 大约每 10 个单位一根刻度
volumeDial->setNotchTarget(10.0);      // 期望的槽距，只是建议值
```

刻度的间距是跟着 `singleStep` 走的，步长设 0 的话刻度连同键盘步进一起消失。范围大的时候刻度会密到看不清，您把步长调大，或者干脆关了刻度，把精确数值交给旁边的 QLabel。

## 拖动过程的三个信号

基类给您的还有三个过程信号，用户按住指针的时刻发的是 `sliderPressed`，拖动途中发的是 `sliderMoved`，松开的时刻发的是 `sliderReleased`。您要做拖动时的实时预览、松手才提交的逻辑，连的时候就分开：

```cpp
connect(dial, &QDial::sliderMoved, this, &Dashboard::previewValue);
connect(dial, &QDial::sliderReleased, this, &Dashboard::commitValue);
```

您只做数值回显的话，连 `valueChanged` 一个就够了。

## 常用成员速览

| 成员 | 干什么 |
| --- | --- |
| `setRange(min, max)` | 设范围，默认 0 到 99 |
| `setValue(v)` / `value()` | 设当前值 / 读当前值 |
| `setSingleStep(n)` | 键盘和滚轮的单步，也决定刻度间距 |
| `setPageStep(n)` | PageUp 与 PageDown 的页步 |
| `setWrapping(bool)` | 拧过端点要不要从另一端接着走 |
| `setNotchesVisible(bool)` | 画不画刻度 |
| `setNotchTarget(double)` | 期望的刻度像素间距，建议值 |
| `notchSize()` | 实际的刻度间距，单位是值 |
| `valueChanged(int)` | 数值变了就发，回显连它 |

## 另见

- [手册：QDial](/beginner/03-qtwidgets/33-qdial)，wrapping 键盘跳格的来历、300 度的有效角度、没有命中检查的点击和刻度间距的算法。
- [文档：QDial（Qt 6）](https://doc.qt.io/qt-6/qdial.html)，[QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)。
