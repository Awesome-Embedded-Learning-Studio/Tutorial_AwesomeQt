---
title: "QSlider：滑动条"
description: "前面几篇我们一直在讲各种输入框——QLineEdit 让用户输入文本，QSpinBox 让用户输入数字，QDateEdit 让用户选日期。这些控件有一个共同特征：用户需要精确地输入一个具体值。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QSlider：滑动条


## 1. 前言 / 当你需要一个"拖动调参"的控件

前面几篇我们一直在讲各种输入框——QLineEdit 让用户输入文本，QSpinBox 让用户输入数字，QDateEdit 让用户选日期。这些控件有一个共同特征：用户需要精确地输入一个具体值。但还有很多场景下我们并不需要精确值，而是需要一个"大致的范围"——音量调节、亮度调节、进度控制、透明度设置、播放进度跳转。这些场景的共同特征是：值域是连续的（或者至少是密集离散的），用户通过拖动滑块来快速调整到一个"差不多"的位置，而不关心它是 73 还是 74。

QSlider 就是 Qt 为这类场景提供的标准控件。它呈现为一个带刻度槽的滑动条，中间有一个可拖拽的手柄。用户可以拖动手柄，也可以点击槽的任意位置来跳转，还可以用键盘的方向键微调。和 QSpinBox 一样，QSlider 也有 setRange / setValue 来设定范围和当前值，但它没有文本输入框——它纯粹是一个可视化调节控件，强调的是"拖拽操作"而不是"精确输入"。

今天我们要把 QSlider 讲透四个维度：水平/垂直方向的创建与选择，setRange / setValue / setSingleStep / setPageStep 的行为机制，valueChanged / sliderMoved / sliderReleased 三个信号的区别和适用场景，以及通过 QSS 自定义滑块外观。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QSlider 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。它继承自 QAbstractSlider，这个基类也是 QScrollBar 和 QDial 的父类，所以今天学到的 setRange / setValue / setSingleStep / setPageStep 以及信号机制，在 QScrollBar 和 QDial 中完全通用。示例代码中用到了 QLabel 和 QFormLayout 来展示数值变化，同样在 QtWidgets 中。

## 3. 核心概念讲解

### 3.1 水平与垂直方向

QSlider 的构造函数接受一个 `Qt::Orientation` 参数来决定方向：`Qt::Horizontal` 创建水平滑动条（从左到右），`Qt::Vertical` 创建垂直滑动条（从下到上）。如果不传参数，默认是水平的。

```cpp
// 水平滑动条
auto *horizontalSlider = new QSlider(Qt::Horizontal);

// 垂直滑动条
auto *verticalSlider = new QSlider(Qt::Vertical);
```

方向的选择取决于你的布局空间和交互习惯。水平 Slider 适合放在窗口的底部或中间区域——比如音乐播放器的进度条、图片编辑器的透明度调节。垂直 Slider 适合放在窗口的左侧或右侧——比如文本编辑器的缩放控制、音频混音器的音量推子。

有一个容易忽略的细节：对于水平 Slider，最小值在左侧、最大值在右侧，从左往右拖是增大；对于垂直 Slider，最小值在底部、最大值在顶部，从下往上拖是增大。这个方向可以用 `setInvertedAppearance(bool)` 来反转——设为 true 后，水平 Slider 的最小值会出现在右侧，垂直 Slider 的最小值出现在顶部。但说实话这个功能在实际项目中几乎用不到，默认方向符合绝大多数人的直觉。

QSlider 还可以显示刻度标记，通过 `setTickPosition(QSlider::TickPosition)` 控制。常用的选项有 `QSlider::NoTicks`（无刻度，默认值）、`QSlider::TicksBelow`（水平 Slider 下方显示刻度）、`QSlider::TicksAbove`（上方显示刻度）、`QSlider::TicksBothSides`（两侧都显示）。`setTickInterval(int)` 设置刻度之间的间隔值——注意它和 singleStep / pageStep 是独立的概念，刻度标记只是视觉提示，不影响实际的步进行为。

```cpp
auto *slider = new QSlider(Qt::Horizontal);
slider->setRange(0, 100);
slider->setTickPosition(QSlider::TicksBelow);
slider->setTickInterval(10);  // 每 10 个单位画一个刻度标记
```

刻度标记在高精度调节场景下很有用——它给用户一个视觉参考，让用户大致判断"当前滑块在整条滑动条的什么位置"。但如果你只是做一个简单的音量调节，不需要刻度，保持默认的 NoTicks 就行。

### 3.2 setRange / setValue / setSingleStep / setPageStep

这四个方法定义了 QSlider 的数值行为。和 QSpinBox 一样，`setRange(int min, int max)` 设定取值范围，`setValue(int)` 设定当前值。但 QSlider 有两个步进概念：`setSingleStep(int)` 和 `setPageStep(int)`。

```cpp
auto *slider = new QSlider(Qt::Horizontal);
slider->setRange(0, 1000);
slider->setValue(500);
slider->setSingleStep(1);
slider->setPageStep(50);
```

singleStep 控制的是"小步进"——当用户按键盘左右方向键时，每次移动的数值量。默认值是 1。pageStep 控制的是"大步进"——当用户按键盘 PageUp / PageDown 键时，每次移动的数值量。默认值是 10。另外，当用户点击滑块槽（而不是手柄）时，手柄也会以 pageStep 为步长向点击位置跳一格。

这里的交互模型可以这样理解：拖拽手柄是"自由调节"，不涉及步进，用户可以把值设为范围内的任意整数；键盘方向键是"精细调节"，按 singleStep 步进；点击槽或者按 PageUp/PageDown 是"粗略调节"，按 pageStep 步进。这种分层操作模型让同一个 Slider 同时满足"快速定位"和"精确微调"两种需求。

```cpp
auto *volumeSlider = new QSlider(Qt::Horizontal);
volumeSlider->setRange(0, 100);
volumeSlider->setValue(50);
volumeSlider->setSingleStep(1);   // 方向键每次 ±1
volumeSlider->setPageStep(10);    // PageUp/Down 每次跳 ±10

auto *seekSlider = new QSlider(Qt::Horizontal);
seekSlider->setRange(0, 3600);    // 假设视频 1 小时，以秒为单位
seekSlider->setSingleStep(5);     // 方向键每次 ±5 秒
seekSlider->setPageStep(30);      // PageUp/Down 每次跳 ±30 秒
```

有一点需要特别注意：QSlider 只支持 int 类型的值。如果你需要处理浮点范围（比如 0.0 到 1.0 的透明度），需要手动做映射——把 0.0-1.0 映射到 0-100 或者 0-1000 的整数范围，在取值时再换算回来。这不是 Qt 的设计缺陷，而是 QAbstractSlider 作为底层基类选择了最通用的整数类型。

```cpp
// 透明度 Slider: 0.0 - 1.0 映射到 0 - 100
auto *opacitySlider = new QSlider(Qt::Horizontal);
opacitySlider->setRange(0, 100);
opacitySlider->setValue(80);

// 取值时转换
double opacity = opacitySlider->value() / 100.0;  // 0.8

// 设值时转换
opacitySlider->setValue(static_cast<int>(opacity * 100 + 0.5));
```

setValue 时如果传入的值超出了 setRange 的范围，行为和 QSpinBox 一样——会被静默钳位到最近的边界。setValue 也会触发 valueChanged 信号。

### 3.3 valueChanged / sliderMoved / sliderReleased 信号区别

QSlider 继承自 QAbstractSlider，而 QAbstractSlider 提供了三个和值变化相关的信号。这三个信号的触发时机不同，理解它们的区别是用好 QSlider 的关键。

`valueChanged(int)` 是最常用的信号。每当 Slider 的值发生变化时触发——无论是用户拖动手柄、点击槽、按键盘，还是代码调用 setValue。它反映的是"值已经确定性地变了"。在实际项目中，你大部分时候连接的就是这个信号。

`sliderMoved(int)` 只在用户拖动手柄的过程中触发。它是一个"实时追踪"信号——用户每拖动一点，sliderMoved 就发射一次，携带的是手柄当前所在位置的值。注意：sliderMoved 不会在代码调用 setValue 或者键盘操作时触发，它纯粹是鼠标拖拽行为的信号。

`sliderReleased()` 在用户松开鼠标手柄时触发，不带参数。它只告诉你"用户完成了一次拖拽操作"，但你需要自己调用 value() 来获取最终值。

```cpp
auto *slider = new QSlider(Qt::Horizontal);
slider->setRange(0, 100);

// 值变化（所有来源都触发）
connect(slider, &QSlider::valueChanged,
        this, [](int value) {
    qDebug() << "值变为:" << value;
});

// 用户正在拖拽（只有鼠标拖拽触发）
connect(slider, &QSlider::sliderMoved,
        this, [](int position) {
    qDebug() << "拖拽中，位置:" << position;
});

// 用户松开手柄
connect(slider, &QSlider::sliderReleased,
        this, [slider]() {
    qDebug() << "松开手柄，最终值:" << slider->value();
});
```

为什么要区分这三个信号？因为不同场景对"实时性"和"确定性"的要求不同。拿音量调节举例：如果你希望在用户拖动的过程中实时听到音量变化，连接 sliderMoved；如果你只需要在用户选定了最终值之后才更新音量（避免拖动过程中频繁触发昂贵的音频系统重新配置），连接 sliderReleased 后调用 value() 或者连接 valueChanged 但加一个防抖逻辑。

还有一种常见的模式是"sliderMoved 做实时预览，valueChanged 做最终提交"。比如图片编辑器中的亮度调节——拖动过程中 sliderMoved 信号实时更新预览（轻量操作），拖动结束后的 valueChanged 信号触发实际的图像重计算（重量操作）。但这种模式有一个陷阱：如果用户是通过键盘操作而不是鼠标拖拽来改变值，sliderMoved 不会触发，你的预览就不会更新。所以更安全的做法是统一用 valueChanged 做所有事情，只在"操作频率过高导致性能问题"时才考虑拆分。

还有一个辅助信号 `actionTriggered(int)` 会告诉你触发了哪种动作（SliderSingleStepAdd、SliderPageStepAdd、SliderMove 等），但这个信号在实际开发中很少用到。

### 3.4 QSS 自定义滑块外观

默认的 QSlider 外观是平台原生风格——Windows 上是那种蓝色的系统滑块，macOS 上是灰色的圆角滑块。但在自定义 UI 中，我们经常需要完全控制滑块的外观。QSS 提供了完整的子控件选择器来定制 QSlider 的每个视觉组成部分。

QSlider 的 QSS 子控件有三个：`groove`（滑槽，即背景轨道）、`handle`（手柄，即用户拖拽的那个小方块或小圆点）、`add-page` 和 `sub-page`（已填充区域和未填充区域）。

```css
QSlider::groove:horizontal {
    height: 6px;
    background: #E0E0E0;
    border-radius: 3px;
}

QSlider::handle:horizontal {
    width: 16px;
    height: 16px;
    margin: -5px 0;
    background: #1976D2;
    border-radius: 8px;
}

QSlider::sub-page:horizontal {
    background: #1976D2;
    border-radius: 3px;
}
```

这段样式定义了一个蓝色的圆形手柄和灰色的滑槽，手柄左侧的槽填充为蓝色。groove 的 height 控制滑槽的粗细，handle 的 margin 负值让手柄在垂直方向上超出滑槽（这样手柄才能被拖拽——如果手柄和滑槽一样大就太小了）。sub-page 是手柄左侧（已滑过的区域），add-page 是手柄右侧（未滑过的区域）。

对于垂直方向的 Slider，子控件名称变成 `groove:vertical`、`handle:vertical` 等。垂直 Slider 的 groove 宽度用 width 而不是 height，handle 的 margin 也要相应调整。

```css
QSlider::groove:vertical {
    width: 6px;
    background: #E0E0E0;
    border-radius: 3px;
}

QSlider::handle:vertical {
    width: 16px;
    height: 16px;
    margin: 0 -5px;
    background: #1976D2;
    border-radius: 8px;
}

QSlider::sub-page:vertical {
    background: #1976D2;
    border-radius: 3px;
}
```

伪状态也可以用——`:hover` 和 `:pressed` 让手柄在鼠标悬停和按下时呈现不同的视觉效果。

```css
QSlider::handle:horizontal:hover {
    background: #1565C0;
    transform: scale(1.1);
}

QSlider::handle:horizontal:pressed {
    background: #0D47A1;
}
```

不过 QSS 不支持 transform 属性——要实现悬停时手柄放大的效果，你需要用更大的 handle 尺寸配合透明边框来模拟。或者更彻底地，通过继承 QSlider 并重写 paintEvent 来实现完全自定义的绘制。QSS 方案适合大部分中等定制需求的场景；如果你需要非常复杂的滑块外观（比如带渐变色、带纹理、带动画），自定义绘制是唯一选择。

还有一个实用的小技巧：可以通过 `setStyleSheet("QSlider::groove:horizontal { ... } QSlider::handle:horizontal { ... }")` 的方式把样式直接写在代码里，也可以通过 `qApp->setStyleSheet()` 全局设置。后者适合需要统一主题的项目。

## 4. 踩坑预防

第一个坑是 QSlider 只支持 int。如果你需要浮点范围，必须自己做整数映射。设范围时要考虑精度——比如你需要 0.00 到 1.00 的精度，就把 range 设为 0 到 100；需要 0.000 到 1.000，就设为 0 到 1000。

第二个坑是 sliderMoved 只在鼠标拖拽时触发。如果你用 sliderMoved 做"实时预览"，用户通过键盘改值时你的预览不会更新。要么把预览逻辑也接到 valueChanged 上，要么确保 sliderMoved 和 valueChanged 的处理逻辑一致。

第三个坑是 QSS 中 handle 的 margin 负值。如果 margin 没设成负值，手柄会被夹在滑槽的范围内——看起来会非常小，几乎无法拖拽。对于水平 Slider，`margin: -5px 0` 让手柄在垂直方向超出 5px；对于垂直 Slider，`margin: 0 -5px` 让手柄在水平方向超出。

第四个坑是 setValue 会触发 valueChanged。在初始化阶段如果你不想让信号处理逻辑被意外触发，记得用 blockSignals(true) 临时屏蔽。这一点和 QSpinBox 的处理方式完全一样。

第五个坑是 setRange 的默认值是 (0, 99)。如果你不手动设范围，Slider 只能在 0 到 99 之间滑动。这个默认值在大部分场景下都太小了——养成创建 Slider 后立刻设 setRange 的习惯。

## 5. 练习项目

我们来做一个综合练习：创建一个"颜色调色板"窗口，覆盖 QSlider 的核心用法。窗口左侧是三组水平 Slider，分别控制颜色的 R / G / B 分量（范围 0-255），每个 Slider 旁边有一个 QLabel 显示当前数值（如 "R: 128"）。窗口右侧是一个大号的 QLabel，背景色实时跟随三个 Slider 的值变化。窗口底部还有两个 Slider：一个是"透明度"Slider（范围 0-100，对应 0.0-1.0），用来调整颜色预览区域的透明度；另一个是"笔刷大小"Slider（范围 1-50，默认 10），旁边显示当前笔刷大小的像素值。所有的 Slider 都使用自定义 QSS 样式——R 通道用红色风格，G 通道用绿色风格，B 通道用蓝色风格，透明度和笔刷用灰色风格。

几个提示：RGB Slider 的值变化时需要构建一个 QColor 并调用 QPalette 或者 setStyleSheet 来更新 QLabel 的背景色；透明度 Slider 需要做整数到浮点的映射；笔刷大小 Slider 可以添加刻度标记帮助用户判断位置。

## 6. 官方文档参考链接

[Qt 文档 -- QSlider](https://doc.qt.io/qt-6/qslider.html) -- 滑动条控件

[Qt 文档 -- QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) -- 抽象滑动条基类（信号和步进行为定义在此）

[Qt 文档 -- QSlider::TickPosition](https://doc.qt.io/qt-6/qslider.html#TickPosition-enum) -- 刻度位置枚举

---

到这里，QSlider 的四个核心维度就全部讲完了。水平/垂直方向的选择取决于你的布局空间和交互设计。setRange / setValue / setSingleStep / setPageStep 四个方法覆盖了从"范围约束"到"分层步进"的完整数值行为。valueChanged / sliderMoved / sliderReleased 三个信号各有分工——valueChanged 是"值变了就通知"的全能选手，sliderMoved 是"用户正在拖"的实时追踪器，sliderReleased 是"用户拖完了"的终点通知。QSS 自定义外观则让你可以在不写绘制代码的前提下把默认的系统风格滑块改造成任何你想要的样子。QSlider 看起来只是一个简单的拖拽控件，但用好它涉及数值映射、信号选择、样式定制等多层细节——把这些搞清楚后，音量调节、进度跳转、参数微调这类需求都不在话下了。

## 进阶：QSlider 进阶


[3.30 QDateTimeEdit 进阶](../../legacy/advanced/03-qtwidgets/30-qdatetimeedit-advanced) 收尾把咱们送到了 QAbstractSlider 家族，QSlider 从它继承（qslider.h 第 17 行），没有行编辑框也没有节段，手柄在 groove 上的位置本身就是值。它自己的接口比输入类那几位少得多，调值的事全在拖拽链路里，咱们按次序走，从拖拽中哪个值算数认起，跟着是点击怎么变成数值、刻度归谁画、方向反转翻哪一头。笔者把 qslider.cpp 与 qabstractslider.cpp 对着源稿断言逐条过了一遍，按钮分工与 tracking 的默认行为两处偏得最远，正文按源码改准。

咱们顺手记下默认值。不带参数的 QSlider 构造出来是垂直方向（qslider.cpp 第 253-255 行），要水平得显式传 Qt::Horizontal，默认范围 0 到 99，pageStep 10，tracking 默认开（qabstractslider.cpp 第 178-180 行）。正文行号都带出处，示例在 examples/advanced/03-qtwidgets/31-qslider-advanced/，Qt 内部实现指源码树里的 qslider.cpp 与 qabstractslider.cpp，style 侧的实现落在 qcommonstyle.cpp 与 qfusionstyle.cpp。

### 拖拽中 sliderPosition 走在 value 前面，值落地有两条路

QAbstractSlider 的私有数据里存着 value 与 position 两个数，构造初始化表里各占一位（qabstractslider.cpp 第 178-180 行）。咱们拖动手柄或按方向键，动的一直是 position，入口是 setSliderPosition（第 457 行），传入值当场夹进合法范围（第 460 行），其余动作都在这十来行里。

范围本身动的时候，值会被重新夹一遍。setRange 把范围改掉后，拿旧的 value 再跑一次 setValue，源码注释写着 re-bound（qabstractslider.cpp 第 207-218 行）。所以您把上限从 100 收到 50，停在 80 的值会自己落到 50，valueChanged 跟着发一轮，咱们依赖旧值写的逻辑得防着这一下。

sliderMoved 有个安静的细节，它只在滑条被按住时发（第 466-467 行），程序里自己调 setSliderPosition 不会惊动它。您想在拖拽中每帧知道手柄在哪，连 sliderMoved 就够，它转播的就是 position。

头文件里这些信号各占一行（qabstractslider.h 第 87-95 行），valueChanged 管值，sliderPressed 与 sliderReleased 管按下的起止，sliderMoved 转播拖拽过程，rangeChanged 与 actionTriggered 跟在后面。sliderPressed 与 sliderReleased 的发源地是 setSliderDown，状态一翻就发（qabstractslider.cpp 第 433-438 行），按下那一发来自 mousePressEvent，它抓到手柄后调 setSliderDown(true)，出处 qslider.cpp 第 379 行。键盘与滚轮的步进最终也汇进 triggerAction，出处 qabstractslider.cpp 第 888 行，它每跑一次都发 actionTriggered，出处第 607 行，您想旁听所有输入，连 actionTriggered 就够。

值的落地有两条路。tracking 开着时（默认就是），setSliderPosition 末尾直接 triggerAction(SliderMove)（第 468-469 行），而 triggerAction 的收尾一行是 setValue(d->position)（第 609 行），所以拖拽中 valueChanged 一步一步都在发，value 与 position 始终咬合。源稿出过一道调试题，说拖拽中预览不动、松手才跳，咱们把前提找出来，其实是有人显式 setTracking(false)，默认行为下不会这样。

tracking 关掉后才走第二条路。咱们看松手那一端，mouseReleaseEvent 调 setSliderDown(false)，出处 qslider.cpp 第 414 行，它发现 position 与 value 不等，就补一次 triggerAction(SliderMove)，出处 qabstractslider.cpp 第 440-441 行。

```cpp
// qabstractslider.cpp setSliderDown 的补提交（第 440-441 行）
if (!down && d->position != d->value)
    triggerAction(SliderMove);
```

tracking 开着，您在 sliderMoved 的槽里读 value()，拿到的东西与信号参数同值。tracking 关了才分出两截，拖拽中 value 停在上一次的旧值，松手才追上 position，双值机制的差别，全看 tracking 开不开。源稿叮嘱别在 sliderMoved 槽里拿 value() 当手柄当前位置，这个提醒只在 tracking 关闭时成立，照着默认行为记反而会记错。

### 左键的默认差事是页步进，绝对跳转轮到中键

源稿把 “点击 groove，手柄中心跳到点击处” 当成点击的默认行为，咱们读 mousePressEvent（qslider.cpp 第 324 行起）就会看到按钮是分工的，哪个键干什么由 style hint 决定。绝对跳转键的 hint 叫 SH_Slider_AbsoluteSetButtons，默认给 Qt::MiddleButton，出处 qcommonstyle.cpp 第 5075-5077 行。页步进键的 hint 叫 SH_Slider_PageSetButtons，默认 Qt::LeftButton，出处第 5078-5080 行。笔者核对到这两行才对上，左键点 groove 走的是页步进分支，控件把点击处换算成 pressValue 与当前值比大小，选 SliderPageStepAdd 或 Sub，还 setRepeatAction 让按住连发，出处 qslider.cpp 第 348-365 行。中键按下才走绝对跳转，手柄中心一步到点击处，出处第 336-345 行。

```cpp
// qslider.cpp 绝对跳转分支（第 338-344 行，节选）
const QPoint center = sliderRect.center() - sliderRect.topLeft();
setSliderPosition(d->pixelPosToRangeValue(d->pick(ev->position().toPoint() - center)));
triggerAction(SliderMove);
```

门口还有一道守卫值得您记下。minimum 与 maximum 相等，或者事件发生时别的键还按着，mousePressEvent 一进门就 ignore 返回，出处 qslider.cpp 第 327-330 行。范围退化成单点的滑条对鼠标装死，您别当它失灵，那是源码里写好的短路。

两处共用同一个换算函数 pixelPosToRangeValue，出处第 65 行。咱们拿水平方向算，可用跨度是 groove 左端到 groove 右端减一个手柄宽，出处第 74-77 行，换算交给 QStyle::sliderValueFromPosition 做线性映射，出处第 82-84 行，实现的入口在 qstyle.cpp 第 2268 行，两端自带夹取。绝对跳转在传坐标前减掉半个手柄（qslider.cpp 第 338-343 行，注释写明用 center 减 topLeft），手柄中心因此对齐点击点，也正因此中心最远只能到 groove 两端各留半个手柄宽的位置。源稿说的半个手柄无效区是真的，只是它归在中键名下。

拖拽阶段维持的是您的抓取点。按下时 clickOffset 记下按点相对手柄左上角的偏移（第 377 行），mouseMoveEvent 每次拿鼠标坐标减掉这个偏移再换算（第 394-395 行），您按在手柄边缘，拖起来就还是边缘跟手，手柄不会跳到鼠标中心。

想改交互曲线或限制范围，动手的位置在 mouseMoveEvent 里 setSliderPosition 之前，把换算结果夹好再交出去。您要是反过来，在 sliderMoved 或 valueChanged 的槽里 setValue，就会跟鼠标打架。mouseMoveEvent 每一步都按鼠标重算 position，tracking 又把 value 拉回 position（第 609 行），而 setValue 刚把 value 与 position 一起写过（第 505-511 行），下一步就被覆盖，滑块在拖拽中反复跳回。拖拽期间别用 setValue 改值，源稿警告的正是这层互相覆盖。

### 刻度归 QStyle 画，QSS 到这里没了手

QSlider::paintEvent 自己一笔都不画。它构造 QStyleOptionSlider，subControls 摆上 groove 与 handle，tickPosition 不是 NoTicks 才把 SC_SliderTickmarks 加进去，整包交给 QStylePainter 的 drawComplexControl，出处 qslider.cpp 第 282-293 行。刻度线长什么样、画多密，全是 style 的决定，QSS 能动 groove 与 handle 的外观，刻度线与标注文字没有入口，您试到这儿就该换路子了。

刻度的疏密也归 style 挑。tickInterval 是值的间隔，单位不是像素，setTickInterval 的文档写得分明（qslider.cpp 第 487-496 行，实现第 498 行）。您设 0，Fusion 就自己挑，拿 singleStep 试，间隔换算成像素不足 3 再换 pageStep，两样都不行给 1（qfusionstyle.cpp 第 2631-2642 行）。所以刻度忽密忽疏时，除了查 tickInterval，咱们也看看两档步长改没改。

刻度还占布局。sizeHint 给滑条算厚度时，在 PM_SliderThickness 之上，TicksAbove 或 TicksBelow 每开一处加 5 像素，出处 qslider.cpp 第 424-435 行，setTickPosition 落定后还会 updateGeometry，出处第 472-478 行。所以刻度一开，滑条在布局里就变厚，您要是看到它挤到邻居，别当成样式串了，那就是刻度占的厚度。

想插手有两条路。一条是 QProxyStyle，重写 drawComplexControl，在调基类的前后画自己的东西，您只拦关心的步骤，其余交给平台 style，原生外观保得住。另一条是子类化 QSlider 重写 paintEvent，让基类把 groove、handle 与系统刻度画完，再拿 QPainter 补标注，示例选了重写 paintEvent 的路子，出处 custom_tick_slider.cpp 第 69-103 行，基类绘制在第 72 行，标注文字画在第 101 行，横向位置按 groove 矩形的比例算，出处第 92 行。

initStyleOption 始终把控件的 tickPosition 填进 option，出处 qslider.cpp 第 111 行，没设过刻度的滑条，这个字段就是 NoTicks。您在 QProxyStyle 里拿 opt.tickPosition != NoTicks 当画标注的条件，控件又忘了 setTickPosition，您的绘制就永远不会跑，界面上什么都看不出来。要让标注独立于系统刻度存在，判断条件换成自定义属性，或学示例只看自己的 m_tickRatios，出处 custom_tick_slider.h 第 63 行。

### 反转是一对开关，一个管画与映射，一个管键盘滚轮

invertedAppearance 与 invertedControls 都是 QAbstractSlider 的属性，声明在 qabstractslider.h 第 29-30 行，名字像一对，管的却是两摊事，咱们分开看。

invertedAppearance 进的是绘制与换算共用的字段。initStyleOption 把它折进 QStyleOptionSlider::upsideDown，水平方向还要与 RightToLeft 异或一次（qslider.cpp 第 113-115 行），紧接着 direction 被强制设成 LeftToRight，注释写明用 upsideDown 顶替方向字段（第 116 行）。笔者读到这行注释停了一下，方向与反转在 option 里合并成了一个开关。upsideDown 既给 style 画 groove 高亮与手柄用，出处 qfusionstyle.cpp 第 2579-2586 行，又给数值换算用，出处 qslider.cpp 第 82-84 行，QStyle::sliderValueFromPosition 拿它决定坐标两端谁映射 min 谁映射 max，出处 qstyle.cpp 第 2268-2272 行。源稿说它只影响视觉，说小了，点击映射跟着视觉一起翻，翻得倒齐，两边不会各说各话。垂直滑条默认最大值在上，开反转后最大值到下。

invertedControls 只翻操作。键盘的左右、上下与翻页全按它选方向，出处 qabstractslider.cpp 第 822、842、856、869、872-875 行，滚轮方向也由它取反，出处第 715 行。Home 与 End 不参与，无条件去 SliderToMinimum 与 SliderToMaximum（第 878、881 行），您把方向键反转了，Home 还是奔最小值那头。

滚轮值得咱们单看一段。scrollByDelta 会把不足一步的零头攒起来，滚下一个事件时接着算（qabstractslider.cpp 第 695 行），按住 Ctrl 或 Shift 滚，步数直接按一整页算（第 678-680 行），水平方向的滑条还要把 delta 取一次反（第 675 行），invertedControls 的取反发生在步数算完之后，出处第 715 行。

只开 invertedAppearance 不开 invertedControls，画面反了、按键没反。您按右方向键，值在涨，手柄却朝画面的左边走，因为最大值那一端已经换到左边了，两头打架。真要反转就两个一起设，视觉与操作同步掉头。刻度不用操心，TicksAbove 与 TicksBelow 的方位是纯视觉，Fusion 直接读 tickPosition 不交换，出处 qfusionstyle.cpp 第 2538-2539 行，刻度线的值位置会跟着 upsideDown 翻转对齐手柄，出处第 2654 行，标 0 的线始终贴在最小值那一头。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QSlider 与 QAbstractSlider 都在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QSlider](https://doc.qt.io/qt-6/qslider.html) -- 滑动条控件，TickPosition 枚举与刻度接口在这页

[Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) -- 抽象基类，value、sliderPosition、tracking 与两个反转属性的定义

[Qt 文档 · QStyleOptionSlider](https://doc.qt.io/qt-6/qstyleoptionslider.html) -- 传给 style 的状态包，upsideDown、sliderPosition 与 subControls 字段

[Qt 文档 · QProxyStyle](https://doc.qt.io/qt-6/qproxystyle.html) -- 样式代理，拦截 drawComplexControl 的入口

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- drawComplexControl 与 sliderValueFromPosition 的正式说明

---

滑条认完，下一站 [3.32 QScrollBar 进阶](32-qscrollbar)。滚动条与 QSlider 同一个基类，今天认的双值机制、tracking 与页步进原样适用，多出来的滚动语义咱们去那边接着认。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/31-qslider-advanced/，可执行文件 31-qslider-advanced），窗口里一枚 CustomTickSlider 加两块标签（main.cpp 第 29、39-40 行），范围 0 到 100、初始值 50（第 30-31 行），两块标签分别挂在 sliderMoved 与 valueChanged 上（第 47-54 行），groove 下方画着 0% 到 100% 的五档标注，出处 custom_tick_slider.cpp 第 21、92-101 行。

实验咱们换中键走三步。示例的鼠标事件只拦左键，左键的按下与拖动都被换成了自己的直接映射，中键的按下与拖动原样交给基类（custom_tick_slider.cpp 第 42-52、54-63 行），咱们想看 QSlider 本来的拖拽链路，中键就是这枚滑条上唯一的入口。第一步您用中键按住手柄正中慢慢拖，两块标签就同步逐帧动了起来，posLabel 靠的是 sliderMoved，它转播的就是 position（qabstractslider.cpp 第 466-467 行），tracking 咱们没动、默认开着，所以每一步都补一次 setValue（第 468-469 与 609 行），valLabel 的 valueChanged 也跟着每帧发。第二步您在 main.cpp 第 31 行后面添一句 slider->setTracking(false)，换中键慢慢地拖一遍，posLabel 照旧一帧一帧地走，valLabel 却停在了旧值上，拖拽中的 valueChanged 一次都不发，等您松手才跳一次，补提交的出处就是 setSliderDown 的第 440-441 行。第三步您把手柄归回 50，左键在 groove 宽度九成的地方点一下松开，您再换中键点同一个点。左键一按下去就跳到了 90，页步进没了，连发也没了，因为左键的默认差事已经被示例换掉了。中键点的还是同一个地方，落点会抬到 92 上下，窗口几何不同会差个几分，中键比左键高出的部分不变，原因在映射的跨度上，基类算的是 groove 减一个手柄宽（qslider.cpp 第 74-77 行），换算前还减了半个手柄对齐中心（第 338-343 行），同一像素在更短的跨度里占的比例更大，值就抬了上去。您看同一个像素点出两个值，两套映射当场就分开了。

完成标准咱们照旧，tracking 开与关两条落地路的触发时机您说得清，左键与中键在同一枚滑条上各走哪套映射，您能分开报出两边的值，反转只开一半时手柄会朝哪边走您心里有数。
