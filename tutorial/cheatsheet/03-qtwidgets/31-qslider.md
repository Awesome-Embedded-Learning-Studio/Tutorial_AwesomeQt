---
title: "QSlider 速查"
description: "QSlider 怎么创建、怎么设范围和步进、三个信号各接什么、怎么开刻度和换外观，咱们按用法逐个讲。"
classes:
  - QSlider
  - QAbstractSlider
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSlider 速查

QSlider 是您拖动手柄调值的滑动条，音量、亮度这类大概位置的输入归它管。咱们在本页按用法把它的 API 过一遍，开头是创建和数值的那一组，往后是信号、刻度和外观的用法。它的表现为什么会这样，都放在手册页里了，本页您只看怎么用。

## 创建，连同范围和步进

方向您在构造时传进去，不传的话出来的是竖的：

```cpp
#include <QSlider>

auto *volume = new QSlider(Qt::Horizontal, this);
volume->setRange(0, 100);     // 出厂是 0 到 99
volume->setValue(50);         // 超范围的值会被钳到边界
volume->setSingleStep(1);     // 方向键每次 ±1
volume->setPageStep(10);      // PageUp/PageDown 和点击滑槽每次 ±10
```

`value()` 读的是当前的值。QSlider 是只收整数的，0.0 到 1.0 的浮点范围您映射到 0 到 100，取值的时候再换算回来。

## 三个常用信号，平时连的是 valueChanged

`valueChanged(int)` 在值变化的时候发出，鼠标、键盘、点击滑槽和代码里的 `setValue()` 都算。`sliderMoved(int)` 只在您按住手柄拖动的时候逐帧发出，带的是手柄当前的位置。`sliderReleased()` 在松手的时候发出，它是不带参数的，您要自己调 `value()` 拿到终点：

```cpp
connect(volume, &QSlider::valueChanged, this, &Player::setVolume);
connect(volume, &QSlider::sliderMoved, this, [this](int pos) {
    preview(pos);   // 只在拖动中来，键盘改值不会走这里
});
connect(volume, &QSlider::sliderReleased, volume, [volume]() {
    commit(volume->value());
});
```

实时的预览您连 `sliderMoved`，最终的提交连 `valueChanged` 或 `sliderReleased`。键盘改的值不走 `sliderMoved`，预览也要照顾键盘的话就并到 `valueChanged` 上。

## 您点击滑槽的两种跳法

您用左键点滑槽，手柄按 pageStep 向点击处跳了一格，按住了还能连发。您用中键点滑槽，手柄的中心一步到点击处。默认的分工您不用写任何代码，想换按键或改成直达的话，就走您的 QProxyStyle 改 `SH_Slider_AbsoluteSetButtons` 和 `SH_Slider_PageSetButtons` 两个样式提示。

## 刻度：setTickPosition 和 setTickInterval

咱们开刻度用的就是两个函数，`setTickPosition` 决定了刻度画在哪，`setTickInterval` 决定了每隔多少值画一道，它影响的是显示，不影响咱们的步进：

```cpp
volume->setTickPosition(QSlider::TicksBelow);
volume->setTickInterval(10);
```

您不开的话出厂是 `NoTicks`。刻度开了一处，滑条在布局里就厚了 5 像素。

## 换外观：groove 和 handle 两个子控件

样式表里您用 `::groove` 画轨道、`::handle` 画手柄，咱们把 handle 的 margin 写成了负值，手柄才能伸出到滑槽的外面：

```css
QSlider::groove:horizontal { height: 6px; background: #E0E0E0; border-radius: 3px; }
QSlider::handle:horizontal { width: 16px; height: 16px; margin: -5px 0; background: #1976D2; border-radius: 8px; }
QSlider::sub-page:horizontal { background: #1976D2; border-radius: 3px; }
```

`::sub-page` 是手柄已滑过的一侧，`::add-page` 是没滑过的另一侧。刻度线没有对应的子控件，咱们用样式表是管不到它的。

## 另见

- [手册：QSlider](/beginner/03-qtwidgets/31-qslider)，点击滑槽跳的是一页的步进、拖拽中 value 何时更新、两个反转属性各翻哪一头。
- [文档：QSlider（Qt 6）](https://doc.qt.io/qt-6/qslider.html)，[QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)。
