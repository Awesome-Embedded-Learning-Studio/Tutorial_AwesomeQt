---
title: "QSlider：拖拽、步进和刻度"
description: "不带参数构造出来的滑条为什么是竖的，您点击滑槽跳的是一页还是直达，拖拽中 value 什么时候更新，invertedAppearance 和 invertedControls 各翻哪一头，刻度归谁画。行为对照 Qt 6.9.1 源码。"
classes:
  - QSlider
  - QAbstractSlider
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSlider：拖拽、步进和刻度

QSlider 是您拖动手柄调值的滑动条，音量、亮度和播放进度这类您用拖动定位置的输入归它管。要精确敲一个数的场合您用 QSpinBox，同一个基类下的邻居还有 QScrollBar 和 QDial，咱们在这边学到的 `value()`、`setRange()` 和几个信号，到了 QScrollBar 和 QDial 那边也是通用的。

创建一根水平滑条您只要几行，范围和当前值咱们建的时候就设好：

```cpp
#include <QSlider>

auto *volume = new QSlider(Qt::Horizontal, this);
volume->setRange(0, 100);
volume->setValue(50);
volume->setSingleStep(1);
volume->setPageStep(10);
connect(volume, &QSlider::valueChanged, this, &Player::setVolume);
```

## 不带参数构造出来是竖的，范围只有 0 到 99

您写了 `new QSlider(this)`，摆出来的滑条是竖着的，而且拖不到 100。QSlider 自己的构造函数把 `Qt::Vertical` 传给了带方向的那个（`qslider.cpp:253–255`），数值的出厂默认写在基类的初始化表里，maximum 的出厂值是 99，pageStep 的出厂值是 10（`qabstractslider.cpp:178–180`）。

所以您要水平滑条，`Qt::Horizontal` 就得您自己传。范围您不设的话它停在 0 到 99，咱们建好一根就补一句 `setRange()`，补的这句能省掉大多数“滑条到了头数值还差一截”的疑惑。`setRange()` 改完了范围还会拿旧值重跑一遍 `setValue()`，源码注释写的是 re-bound（`qabstractslider.cpp:207–218`），您把上限从 100 收到 50，停在 80 的值就自己落到 50，`valueChanged` 跟着发的这一轮您依赖旧值的逻辑要防着。

## 您点击滑槽，跳过去的是一页的步进

您在滑槽上点一下，手柄挪了，挪过去的距离是 pageStep，手柄的中心并没有被送到点击处。`mousePressEvent` 对按键是分工的，用哪个键归样式的提示决定，绝对跳转键的默认是中键，页步进键的默认是左键（`qcommonstyle.cpp:5075–5080`）。左键落到滑槽上的时候，控件把您的点击处换算成一个值，比当前值大了就发 `SliderPageStepAdd`，小了就发 `SliderPageStepSub`，还挂上了连发让您按住不放继续跳（`qslider.cpp:348–365`）。中键才走绝对跳转的路，手柄的中心一步到点击处（`qslider.cpp:336–346`）。

门口有一道短路咱们要知道。最大值等于了最小值，或者事件到达时别的键还按着，`mousePressEvent` 一进门就把事件 ignore 了（`qslider.cpp:324–330`），范围退化成单点的滑条对鼠标没有反应，这不是它坏了。

两种点击走的都是同一个换算函数，可用的跨度是滑槽的长度减去一个手柄宽（`qslider.cpp:65–86`）。所以就算您走中键的绝对跳转，手柄的中心也只能到两端各留半个手柄宽的位置，贴边的十几像素您是点不到的，这里起作用的是映射的跨度。

## 拖拽中 value 一步一步跟上，靠的是 tracking

咱们拖手柄的时候，`sliderMoved` 一帧一封地发，`valueChanged` 也跟着一发不落地发。两个信号的咬合是这么来的：拖动改的一直是 sliderPosition，`setSliderPosition()` 把它夹进了合法的范围，发现变了就发 `sliderMoved`（`qabstractslider.cpp:457–470`），末尾因为 tracking 的默认是开着，又调了一次 `triggerAction(SliderMove)`，而 `triggerAction()` 的收尾一行是 `setValue(d->position)`（`qabstractslider.cpp:607–609`），value 就这样每一步追平了 position。

`setValue()` 本身会把您传入的值钳到范围内，值真的变了才发 `valueChanged`（`qabstractslider.cpp:496–520`）。所以您在程序里调 `setValue(500)` 而上限是 100，信号带出来的就是 100。

您把 tracking 关了，路就分成了两截：拖拽中 `valueChanged` 不再发，value 停在了旧值上，松手的时候 `setSliderDown(false)` 发现了 position 和 value 对不上，补的一次 `SliderMove` 让 value 跳到终点（`qabstractslider.cpp:435–441`）。重量级的提交逻辑您放在关 tracking 的这一路上，拖动的过程就轻了。

## 拖拽里您再用 setValue 改值，滑块会跟您的手打架

有的代码想在拖动中限制范围，就在 `sliderMoved` 或 `valueChanged` 的槽里调 `setValue()`。您这么一写，滑块就会来回地跳。`mouseMoveEvent` 每一步都按鼠标的位置重算 position（`qslider.cpp:394`），tracking 又把 value 拉回了 position，而您那句 `setValue()` 刚把两个值一起写过，下一步就被鼠标覆盖了。

限制范围的正路是您在鼠标事件换算以前拦，或者干脆收窄 `setRange()` 的范围，让范围那边的 re-bound 替您做。您在槽里改值，等于是您在和鼠标抢同一个字段。

## invertedAppearance 翻画面，invertedControls 翻按键

两个属性的名字像一对，管的其实是两摊事，咱们分开看。`invertedAppearance` 进的是传给样式的选项，它和方向一起折进了 `upsideDown` 字段（`qslider.cpp:112–116`），画面就跟着翻了，坐标换算用的也是同一个字段，所以点击的位置和手柄一起翻，两边是不会各说各话的。

`invertedControls` 只翻了操作。方向键选哪一头是由它决定的（`qabstractslider.cpp:815–822`），滚轮的步数也由它取反（`qabstractslider.cpp:715`）。您只开了画面那一头，您按了右方向键，值却是在涨的，手柄却朝画面的左边走，因为最大值已经换到了左边。真要反转的话就两个一起设，视觉和操作就同步掉了头。

## 刻度是样式画的，开一处滑条就厚 5 像素

`paintEvent` 自己是一笔都不画的，它把 groove 和 handle 装进了选项，设过刻度的话再加上 `SC_SliderTickmarks`，整包都交给了样式（`qslider.cpp:282–293`）。刻度线长什么样是样式的决定，样式表能动 groove 和 handle 的外观，刻度本身没有留给样式表的入口，您想加标注就得子类化重绘，或者用您的 QProxyStyle 拦下 `drawComplexControl`。

刻度还占咱们的布局。`sizeHint()` 算厚度的时候在滑条本体之上，`TicksAbove` 或 `TicksBelow` 每开一处就加上 5 像素的厚度（`qslider.cpp:423–433`）。您开了刻度之后滑条挤到邻居，别当是样式串了，那是刻度占掉的厚度。

## 跑一跑配套的工程

入门示例是一块咱们能动手的颜色调色板，三根滑条管的是红绿蓝，各带刻度和自己的 QSS 配色，旁边的标签跟着数值动，下面还有透明度和笔刷的两根，右侧的大块预览实时变色。红通道那根挂了三个信号，拖动的时候日志标签显示的是 `sliderMoved`，松手时显示的是 `sliderReleased` 和最终的值。

```bash
cmake -S src/examples/beginner/03-qtwidgets/31-qslider-beginner -B build/qslider-beginner
cmake --build build/qslider-beginner
./build/qslider-beginner/31-qslider-beginner
```

您拖一拖红通道的滑条就能看到三个信号的分工，拖动过程中数值标签和日志是跟着手柄逐帧走的，松手那一下日志换成了 `sliderReleased`。

进阶示例是一根带自定义刻度标注的滑条，上方的两块标签分别显示 sliderPosition 和 value。tracking 的默认是开着的，您用鼠标拖，两块标签是同步逐帧更新的。您在代码里给滑条加一句 `setTracking(false)` 再拖，value 那块停在了旧值上，松手才跳到了终点，双值机制的区别在这两块标签上一眼可见。

```bash
cmake -S src/examples/advanced/03-qtwidgets/31-qslider-advanced -B build/qslider-advanced
cmake --build build/qslider-advanced
./build/qslider-advanced/31-qslider-advanced
```

## 另见

- [速查：QSlider](/cheatsheet/03-qtwidgets/31-qslider)，方向、范围、信号和刻度的速查卡。
- [手册：QScrollBar](/beginner/03-qtwidgets/32-qscrollbar)，同一基类下的滚动条。
- [手册：QDial](/beginner/03-qtwidgets/33-qdial)，同一基类下的旋钮。
- [手册：QSpinBox 和 QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox)，要精确输入数字时的选择。
- [手册：QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet)，groove 和 handle 子控件的写法。
- [教程：拖动播放进度时，预览位置和实际播放位置何时同步](/gui/22-audio-video-and-speech/02-seek-preview-versus-position)，sliderMoved 和 valueChanged 各接什么。
- [教程：给滑块换外观，别丢了焦点提示和可点击范围](/gui/13-style-and-custom-widgets/03-restyle-slider-keep-focus-and-hit-area)，定制外观时的可用性。
- [教程：两个控件互相改值，怎样避免一轮又一轮通知](/gui/02-object-collaboration/10-avoid-notification-loops)，槽里改值引起的通知环。
- [文档：QSlider（Qt 6）](https://doc.qt.io/qt-6/qslider.html)，[QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)。
