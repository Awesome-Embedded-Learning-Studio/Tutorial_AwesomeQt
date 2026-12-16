---
title: "字号要能精确输入，音量要能来回试：QSpinBox 和 QSlider"
description: "咱们回到第一卷的字号输入框，把 QSlider 请到它旁边，用一个小工程看拖动、sliderMoved 和 tracking 各自的脾气，弄清精确输入和连续调节是两种不同的意图。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 字号要能精确输入，音量要能来回试：QSpinBox 和 QSlider

本篇是初读路线上的必读篇，您把第一卷的六篇都读完，又照[第四卷第 1 篇](/gui/04-type-color-order/01-whitespace-and-alignment)给窗口排过留白和间距的话，手里的 reader-settings 工程就够了。本篇用的那一版 SettingsWindow，就是[第一卷第 6 篇](/gui/01-first-window/06-increase-button-and-logs)之后又经[第四卷第 1 篇](/gui/04-type-color-order/01-whitespace-and-alignment)排过版的样子。咱们现在用的字号控件是 `QSpinBox`，您敲一个数，它就认下了这个数，一副又准又死板的脾气。这一篇咱们把 `QSlider` 请到它的旁边，同样的 8 到 48 磅，换成一趟拖动就滑到位的玩法，您读完会明白滑杆和输入框伺候的是两种意图，也会拿到一个能复现的小工程，看清 `sliderMoved` 和 `tracking` 这两样东西的脾气。行为核对的是 Qt 6.9.1 的源码与文档，示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。

## 两种意图，两种控件

咱们体会一下两个场面的差别。设置字号的时候，用户心里是有一个准数的，他敲 16 的时候要的就是 16，差一磅的话版面就变了样，所以他愿意敲键盘，也愿意看到框里明明白白写着的是 16 磅。调音量的时候是另一回事，用户的心里是没有 37 这个数的，他有的只是一句“再小声一点”的念头，来回地拖上几下，试到耳朵舒服了为止。两个场面要的工具是不同的，前一个要的是精确输入，后一个要的是连续调节，`QSpinBox` 和 `QSlider` 正好是一件伺候一样的分工。

咱们给设置窗口加滑杆的时候也是照这个意图来。字号是准数的活，输入框还是主角的位置，滑杆是给愿意拖一把的用户备下的近路，两个控件显的是同一个值。假如咱们做的是一个音量混合器，那滑杆就是主角了，输入框反而是给要填准数的用户留的门路。

## 把滑杆接进设置窗口

咱们的 `SettingsWindow` 现在的样子，您照第 4 篇搭到第 6 篇就齐了，`preview_label_`（预览文字）、`font_size_spin_`（字号输入框）和 `increase_button_`（增大按钮）三个成员都是挂在类上的，`size_row` 这一行里摆着的就有输入框和增大按钮。滑杆的加法咱们分两步，头一步在头文件的成员区添一行：

```cpp
QSlider* font_size_slider_; // 字号滑杆
```

第二步咱们在构造函数里把它建了出来，摆进了 `size_row`，再把它的变化接到已有的 `applyFontSize` 上：

```cpp
font_size_slider_ = new QSlider(Qt::Horizontal, this);
font_size_slider_->setRange(8, 48);
font_size_slider_->setValue(font_size_spin_->value());
size_row->addWidget(font_size_slider_);

connect(font_size_slider_, &QSlider::valueChanged,
        this, &SettingsWindow::applyFontSize);
```

咱们留心三处。范围用的是 8 到 48，跟输入框的 `setRange(8, 48)` 一字不差，两个控件显的才是同一个刻度。起步的值从输入框的当前值取，窗口一开两边就是一致的。连接用的是四参数写法，接收者填了 `this`，跟第一卷第 5 篇讲的道理是同一个。改字号的两条路这就都通了，敲框的路数也好，拖杆的路数也好，最后都是 `applyFontSize` 把预览给刷了一遍。

两个控件互相同步的做法，双向连接、等值闸门和 `QSignalBlocker` 的分工，第二卷的 [《两个控件互相改值，怎样避免一轮又一轮通知》](/gui/02-object-collaboration/10-avoid-notification-loops) 里已经连实验带源码讲过了，咱们这里不重讲，要接双向的读者照那一篇办就行。

## sliderMoved 和 valueChanged 不是一条信号

拖动的时候杆子里其实走着两条通知，`valueChanged` 咱们已经熟了，另一条 `sliderMoved` 是拖动专属的。它们的分工咱们在临时目录里建个 spin-and-slider 工程来看，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QSlider>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QSlider slider(Qt::Horizontal);
    slider.setRange(8, 48);
    slider.setValue(12);

    int moved_count = 0;
    int changed_count = 0;
    QObject::connect(&slider, &QSlider::sliderMoved, &app,
                     [&moved_count](int position) {
                         ++moved_count;
                         fprintf(stderr, "sliderMoved %d\n", position);
                     });
    QObject::connect(&slider, &QSlider::valueChanged, &app,
                     [&changed_count](int value) {
                         ++changed_count;
                         fprintf(stderr, "valueChanged %d\n", value);
                     });

    fprintf(stderr, "-- setValue(20) without any drag\n");
    slider.setValue(20);
    fprintf(stderr, "sliderMoved = %d, valueChanged = %d\n", moved_count, changed_count);

    fprintf(stderr, "-- turn tracking off, set 32\n");
    moved_count = 0;
    changed_count = 0;
    slider.setTracking(false);
    slider.setValue(32);
    fprintf(stderr, "sliderMoved = %d, valueChanged = %d, value = %d\n",
            moved_count, changed_count, slider.value());
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen ./build/spin-and-slider` 跑，看到的是：

```text
-- setValue(20) without any drag
valueChanged 20
sliderMoved = 0, valueChanged = 1
-- turn tracking off, set 32
valueChanged 32
sliderMoved = 0, valueChanged = 1, value = 32
```

程序设的值没有出手拖过，`sliderMoved` 就一次都不走的，`valueChanged` 是照发的，两回实验都是这个样子的。这个分界在源码里是写得明白的，Qt 6.9.1 的 `qtbase/src/widgets/widgets/qabstractslider.cpp` 第 496 行起的 `QAbstractSlider::setValue()`，它只在 `d->pressed` 的时候才发 `sliderMoved`，也就是用户的手指正按在杆子上拖着的那一段路。所以咱们接哪条就看想跟什么，拖动的每一小步是 `sliderMoved`，值的每一次落定是 `valueChanged`，想看拖动的轨迹的话就连前者，想跟着值的落定干活的话就连后者。

## tracking 拦的是拖动路上的通知

还有一道 `tracking` 属性管着拖动路上的通知密度，默认是开着的，文档在 [Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) 里的说法是，开着的时候拖到哪 `valueChanged` 就跟到哪，关掉的话这个通知要等落定才来。咱们关掉它之后程序设值照样发了 `valueChanged`，对照源码也就不奇怪了，第 496 行起的 `setValue()` 走的是自己的发通知路径，不问 `tracking` 的开关，`tracking` 拦的是拖动路上的连发。

咱们的选择落在用途上。预览的文字是跟着字号变的，一次改一磅的重排咱们承受得起，`tracking` 开着的话，拖的时候预览就活起来了。拖一下代价就很大的场合，比如要把值发给硬件的、或者拖一步就要算一轮大图的，咱们就把 `tracking` 关掉，让通知等落定了再来。

## 咱们带走的是什么

这一篇咱们把设置窗口的字号行补齐了，输入框管的是精确输入，滑杆管的是连续调节，两个控件守着的是同一个 8 到 48 的刻度。挑控件的时候咱们就问一句，用户的心里是有准数、还是只有个方向，有准数的就给能敲字的框，只有方向的就给能拖的杆，两头都照顾的话就并排摆，同步的活照第二卷第 10 篇的方案接。下一篇咱们接着输入的线走，看 `QDoubleSpinBox` 的小数步进和旋钮状的 `QDial`。

## 官方文档参考

- [Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html)：输入框的范围与后缀，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)：`sliderMoved` 与 `tracking` 的说明。
- [两个控件互相改值，怎样避免一轮又一轮通知](/gui/02-object-collaboration/10-avoid-notification-loops)：双向同步与通知环的实验在这一篇里。
