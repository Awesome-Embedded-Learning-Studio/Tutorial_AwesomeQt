---
title: "QDial：旋钮控件"
description: "前面两篇我们分别讲了 QSlider 和 QScrollBar——一个是用户拖拽来调节参数的滑动条，另一个是配合滚动区域使用的滚动条。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QDial：旋钮控件


## 1. 前言 / 当你需要一个"旋钮"的时候

前面两篇我们分别讲了 QSlider 和 QScrollBar——一个是用户拖拽来调节参数的滑动条，另一个是配合滚动区域使用的滚动条。它们都属于 QAbstractSlider 的派生类，共享同一套 setRange / setValue / valueChanged 的数值模型。今天要讲的 QDial 是 QAbstractSlider 家族的第三个成员，也是视觉上最特殊的一个：它不画一条直线的滑槽，而是画一个圆形的旋钮。用户通过拖拽旋钮的指针来调整值，操作方式非常像现实世界中的音量旋钮、温度调节旋钮或者老式收音机的调频旋钮。

说实话 QDial 在日常开发中出现的频率不算高——大部分需要"调参数"的场景用 QSlider 就够了。但一旦你遇到了"仪表盘"风格的界面——比如车载中控面板、工业控制面板、音频混音器、仿真仪表——QDial 就成了不可替代的控件。圆形旋钮的隐喻在这些场景中比线性滑动条更直观，因为物理世界里的对应物就是旋钮而不是滑轨。今天我们来讲四个核心维度：setWrapping 控制旋钮是否能无限旋转还是到头就停、setNotchesVisible 在旋钮周围显示刻度标记、valueChanged 信号配合 QLabel 做实时数值反馈，以及一个仪表盘 UI 的综合示例把前面学的东西串起来。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QDial 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。它继承自 QAbstractSlider，和 QSlider、QScrollBar 是同辈兄弟，所以前面讲 QSlider 时学到的 setRange / setValue / setSingleStep / setPageStep / valueChanged 等接口在 QDial 上完全一致——区别只在于视觉呈现和交互方式。示例代码中用到了 QLabel、QVBoxLayout、QHBoxLayout、QGridLayout 和 QGroupBox 来搭建界面，全部在 QtWidgets 中。

## 3. 核心概念讲解

### 3.1 setWrapping：无限旋转 vs 有边界

QDial 的数值范围由 setRange(int min, int max) 定义，默认是 (0, 99)。旋钮的指针位置和数值之间是角度映射关系——最小值对应旋钮的起始角度，最大值对应终止角度。这里的关键问题在于：当用户把旋钮拧到最大值的位置，继续拖拽会发生什么？

答案是取决于 setWrapping 的设置。默认情况下 setWrapping 为 false，旋钮是"有边界"的——拧到最大值就到头了，不能再继续往前拧；拧到最小值也到头了，不能往回拧。指针会在边界处被"卡住"，就像拧到头的物理旋钮一样。这种模式适合那些有明确上下界的参数，比如温度设定（不能低于 0 度也不能高于 100 度）、音量（0 到 100）、风扇转速（0 到 max RPM）。

```cpp
auto *dial = new QDial;
dial->setRange(0, 360);
dial->setWrapping(false);  // 有边界：到 360 就到头，到 0 也到头
```

当 setWrapping 设为 true 时，旋钮变成"无限旋转"模式——数值到达最大值后，继续拖拽指针会直接回到最小值，反之亦然。视觉上就像一个没有起点和终点的环形，指针可以一直转下去。这种模式适合那些值域本身就是循环的场景，比如角度（0 到 360 度，转完一圈回到 0）、色相（HSL 色彩空间中的 hue 值，0 度和 360 度是同一个红色）、方位角（罗盘方向，0 度正北、90 度正东、360 度又回到正北）。

```cpp
auto *dial = new QDial;
dial->setRange(0, 359);
dial->setWrapping(true);  // 无限旋转：359 之后回到 0
dial->setNotchesVisible(true);
```

有一点需要注意：setWrapping 为 true 时，旋钮的有效角度范围是整整 360 度，也就是说最小值和最大值在圆环上的位置是紧挨着的。如果 max - min 的值太小（比如 setRange(0, 10)），旋钮上每两个相邻整数值之间的角度间距会非常大——指针转一小段就跳了很大的数值。反过来如果范围太大（比如 setRange(0, 3600)），刻度会非常密集，用户很难精确地调到一个特定的值。所以 wrapping 模式下的 range 设置要考虑"一圈的精度"是否满足你的交互需求。

### 3.2 setNotchesVisible：显示刻度

QDial 默认只画一个光秃秃的旋钮圆盘和一根指针，没有任何刻度标记。这在某些极简风格的 UI 中是没问题的，但如果你需要让用户直观地看到"当前值大概在范围的什么位置"以及"总共可调的范围有多大"，就需要把刻度标记打开。

setNotchesVisible(true) 会在旋钮圆盘的周围画上一圈小刻度线。这些刻度线的间距由 notchSize() 决定——默认情况下 notchSize 等于 singleStep()，也就是每走一个 singleStep 的距离画一根刻度线。

```cpp
auto *dial = new QDial;
dial->setRange(0, 100);
dial->setSingleStep(1);
dial->setNotchesVisible(true);   // 每 1 个单位一根刻度线
```

如果你觉得刻度线太密集或者太稀疏，可以通过 setSingleStep 来间接调整——因为 notchSize() 默认跟随 singleStep()。QDial 的刻度不像 QSlider 那样有独立的 setTickInterval 接口，刻度间距完全由 singleStep 决定。

还有一个视觉上的细节：setNotchesVisible 打开后，QDial 的圆盘尺寸会自动缩小一圈来给刻度线腾出空间。如果你发现旋钮变小了，这不是你的布局出了问题，而是 QDial 内部的尺寸计算把刻度线的空间纳入了考量。如果刻度线太密集导致几乎看不清每根线，说明你的 range 相对于 singleStep 来说太大了——要么增大 singleStep 来减少刻度数量，要么干脆关掉刻度显示，用旁边的 QLabel 来展示精确数值。

```cpp
// 音量旋钮：0-100，每 10 一格刻度
auto *volumeDial = new QDial;
volumeDial->setRange(0, 100);
volumeDial->setSingleStep(10);
volumeDial->setNotchesVisible(true);  // 只画 10 根刻度线

// 角度旋钮：0-359，每 1 度一格刻度（太密了）
auto *angleDial = new QDial;
angleDial->setRange(0, 359);
angleDial->setSingleStep(1);
angleDial->setNotchesVisible(true);   // 360 根刻度线，几乎看不清
```

在实际项目中，刻度更多是给用户一个"大致位置"的视觉参考，精确数值还是要靠旁边的 QLabel 或者 QLCDNumber 来展示。所以我的建议是：如果 range 在 20 以内就开刻度，超过 20 就关掉——太密集的刻度反而不如没有刻度。

### 3.3 valueChanged 信号与实时反馈

QDial 继承了 QAbstractSlider 的全套信号机制。最常用的就是 valueChanged(int)——每当旋钮的数值发生变化时触发，无论是用户拖拽指针、键盘操作还是代码调用 setValue。我们通常把 valueChanged 连接到一个 lambda 或者槽函数，在里面更新 QLabel 的文字来实时显示当前值。

```cpp
auto *dial = new QDial;
dial->setRange(0, 360);

auto *valueLabel = new QLabel("0");
valueLabel->setAlignment(Qt::AlignCenter);
valueLabel->setFont(QFont("Arial", 24, QFont::Bold));

connect(dial, &QDial::valueChanged, valueLabel,
        [valueLabel](int value) {
    valueLabel->setText(QString::number(value));
});
```

这段代码的效果是：用户拧旋钮的同时，旁边的数字标签会跟着实时变化。这就是 QDial 最典型的用法——旋钮做输入控件，QLabel 做数值回显。在仪表盘 UI 中，你可能还会根据值的变化来更新颜色（比如温度高了变红、低了变蓝）或者更新另一个控件的状态。

除了 valueChanged，QDial 还有从 QAbstractSlider 继承的 sliderMoved(int) 和 sliderReleased()。sliderMoved 只在用户拖拽旋钮指针时触发，代码调用 setValue 不会触发；sliderReleased 在用户松开鼠标时触发。这三个信号的适用场景和 QSlider 中的讨论完全一样，这里不再重复。大部分时候直接用 valueChanged 就够了。

有一点容易被忽略：QDial 还有一个 dialMoved(int) 信号，但这个信号在 Qt 6 中已经不推荐使用了——它和 sliderMoved 的行为基本一致。官方文档建议统一使用 QAbstractSlider 提供的标准信号，不要再用 QDial 自己的 dialMoved。

### 3.4 仪表盘 UI 的典型应用

现在我们把这些知识点串起来，做一个综合示例：一个模拟的汽车仪表盘面板。面板上有三个旋钮——速度表（0-240 km/h）、转速表（0-8000 RPM）、温度表（40-120 摄氏度）。每个旋钮旁边有一个 QLabel 显示当前精确数值，温度表还要根据温度值变色：低于 80 度显示蓝色（冷车状态），80 到 100 度显示绿色（正常），超过 100 度显示红色（过热警告）。

这个示例的完整代码在配套的 main.cpp 中，这里我们只讲关键的实现思路。

首先是旋钮的创建和配置。速度表和转速表的范围是有边界的——速度不可能从 240 直接跳回 0，所以 setWrapping(false)。温度表也是有边界的，min 设为 40 而不是 0，因为发动机水温不可能低于环境温度太多。

```cpp
// 速度表旋钮
auto *speedDial = new QDial;
speedDial->setRange(0, 240);
speedDial->setWrapping(false);
speedDial->setNotchesVisible(true);
speedDial->setSingleStep(10);

// 温度表旋钮
auto *tempDial = new QDial;
tempDial->setRange(40, 120);
tempDial->setWrapping(false);
tempDial->setNotchesVisible(true);
tempDial->setSingleStep(5);
```

然后是温度变色的逻辑。我们连接 tempDial 的 valueChanged 信号，在槽函数中判断温度区间，然后用 QPalette 或者 setStyleSheet 来改变 QLabel 的文字颜色。

```cpp
connect(tempDial, &QDial::valueChanged, tempLabel,
        [tempLabel](int temp) {
    tempLabel->setText(QString::number(temp) + " C");
    if (temp < 80) {
        tempLabel->setStyleSheet("color: #1976D2;");       // 蓝色：冷车
    } else if (temp <= 100) {
        tempLabel->setStyleSheet("color: #388E3C;");       // 绿色：正常
    } else {
        tempLabel->setStyleSheet("color: #D32F2F;");       // 红色：过热
    }
});
```

布局方面，三个旋钮用 QGridLayout 排成一行，每个旋钮上方是标题（"速度"、"转速"、"温度"），下方是数值标签。QDial 本身是正方形的，所以你不需要特别处理宽高比——把它扔进布局里就行，QDial 会自动保持圆形。

关于 QDial 的尺寸：QDial 的 sizeHint 返回的是一个比较小的值（通常是 50x50 左右），如果你希望旋钮在界面上更大，可以通过 setMinimumSize 或者 setFixedSize 来强制设定。不过要注意，QDial 的尺寸受 notchesVisible 影响——开了刻度后实际可绘制区域会缩小，所以你可能需要把 QDial 的尺寸设得比你想的稍大一点。

还有一个实战技巧：QDial 没有内置的"标题"或"单位"显示功能，所有文字信息都要靠外部的 QLabel 来补充。一种常见的布局模式是 QGroupBox 包裹 QDial + QLabel，GroupBox 的标题做分组说明，QLabel 放在 QDial 正下方做数值回显。

## 4. 踩坑预防

第一个坑是 setWrapping(true) 配合非循环语义的范围。如果你把 setRange(0, 100) 的温度旋钮设成 wrapping，用户把温度从 100 度拧过头会直接跳到 0 度——这在逻辑上是完全错误的。wrapping 只适合角度、色相这类值域天然循环的参数，物理量（温度、压力、速度）千万不要开 wrapping。

第二个坑是 QDial 的 minimumSize 在开了 notchesVisible 之后会变小。如果你发现旋钮的尺寸在开关刻度之间有明显跳变，可以不依赖 sizeHint，而是手动给 QDial 设一个固定的 minimumSize。

第三个坑是 QDial 拖拽精度的问题。因为 QDial 是圆形交互区域，用户在旋钮边缘拖拽的精度远高于在中心附近拖拽——中心附近很小的鼠标移动就对应了很大的角度变化。这是圆形控件的物理特性，Qt 没有做特殊处理。如果你的 range 很大（比如 0-1000），用户可能很难精确调到想要的值。一种解决方案是配合一个 QSpinBox 来做精确输入——旋钮做粗调，SpinBox 做精调，两者双向同步。

第四个坑和 QSlider 一样——setValue 会触发 valueChanged。在初始化阶段如果不想让信号处理逻辑被意外触发，用 blockSignals(true) 包一下。

第五个坑是 QDial 没有 invertedAppearance 属性。QSlider 有 setInvertedAppearance 来反转方向（让最小值出现在右侧或顶部），但 QDial 没有这个功能——它的最小值始终在 7 点钟方向（约 225 度位置），最大值始终在 5 点钟方向（约 -45 度位置），顺时针方向增大。如果你需要逆时针增大，只能自己在信号槽里做映射。

## 5. 练习项目

我们来做一个综合练习：创建一个"音频混音器"面板，覆盖 QDial 的核心用法。面板上放置四个通道，每个通道包含一个 QDial（音量控制，范围 0-100）、一个 QLabel 显示当前音量值、一个 QLabel 显示通道名称（如 "CH1"、"CH2" 等）。四个通道水平排列。面板底部有一个主音量 QDial（范围 0-100），控制总输出音量。所有 QDial 都显示刻度标记，主音量 QDial 的尺寸要大于通道 QDial。当任何通道音量超过 85 时，对应的数值标签变为红色警告。当主音量为 0 时，面板中央显示一个 "MUTED" 标签。

提示：使用 QGridLayout 来排列四个通道和主音量旋钮；QDial 的尺寸可以通过 setFixedSize 或者 setMinimumSize 来区分主音量和通道音量；音量超过 85 的判断在 valueChanged 的槽函数中做。

## 6. 官方文档参考链接

[Qt 文档 -- QDial](https://doc.qt.io/qt-6/qdial.html) -- 旋钮控件

[Qt 文档 -- QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) -- 抽象滑动条基类（QDial 继承自此）

---

到这里，QDial 的四个核心维度就讲完了。setWrapping 决定了旋钮的旋转行为——有边界模式适合物理量，无限旋转模式适合角度和色相。setNotchesVisible 提供了刻度标记的视觉参考，但要注意小范围开刻度、大范围关刻度的实用建议。valueChanged 信号配合 QLabel 做实时反馈是 QDial 最常见的用法模式。仪表盘 UI 的综合示例展示了如何把旋钮、标签、颜色变化组合起来构建一个专业感的控制面板。QDial 看起来简单，但用好它需要理解它的交互特性——圆形拖拽的精度局限、wrapping 的语义约束、刻度密度的取舍——把这些搞清楚之后，车载面板、音频混音器、工业仪表这类需求都可以拿 QDial 来搞定。

## 进阶：QDial 进阶


[3.32 QScrollBar 进阶](32-qscrollbar) 收尾把家族最后一站留给咱们。QDial 把线性的值轴弯成一个圆，滑条与滚动条那套 range、tracking、步进原样继承，重做的活集中在钳位与角度映射上。钳位这头藏着一个模数少 1 的回绕，映射那头藏着一段被钳住的底部空档，咱们对着源码逐个认清，刻度与鼠标交互顺路收掉。

默认值照 32 篇的样子记下。不带参数构造出来，wrapping 关，出处 qdial.cpp 第 32 行，notchTarget 3.7 像素，出处第 35 行，刻度默认不显示，焦点策略 WheelFocus，出处第 52-53 行。范围与步长继承基类，0 到 99，singleStep 1，pageStep 10，invertedControls 保持 false，出处 qabstractslider.cpp 第 178-183 行。正文行号都带出处。Qt 内部实现主要指 qdial.cpp，键盘与滚轮那段在 qabstractslider.cpp，绘制与刻度落在 qcommonstyle.cpp、qfusionstyle.cpp 与 qstylehelper.cpp。笔者把这几个文件对着源稿断言逐条过了一遍，角度数字与刻度计算偏得最远，正文按源码改准。

### wrapping 换掉的是钳位函数，模数比值域少一个 1

QAbstractSliderPrivate 的 bound 是夹逼，出界的值被 qMax 与 qMin 压回端点，出处 qabstractslider_p.h 第 88 行。QDialPrivate 把这个虚函数覆写了，出处 qdial.cpp 第 56-70 行，咱们跟着它走：进函数头一件事是查范围，在范围内就直接返回，出处第 58-59 行，minimum 等于 maximum 时返回 minimum，出处第 61-62 行，出界才轮到取模回绕：

```cpp
// qdial.cpp 第 63-66 行
val = minimum + ((val - minimum) % (maximum - minimum));
if (val < minimum)
    val += maximum - minimum;
return val;
```

wrapping 关着时这个覆写不接管，走基类夹逼，出处第 67-69 行。模数用的是 maximum 减 minimum，值域里却站着比它多一个的值。您从 max 出发按一次右方向键，Key_Right 会被翻译成 SliderSingleStepAdd，出处 qabstractslider.cpp 第 842 行，triggerAction 再调 setSliderPosition，出处第 586 行，setSliderPosition 进门就过 bound，出处第 460 行，max 加一个 singleStep 落在 min+1，min 被整个跳过去。范围 0 到 359 的表盘，359 上按右，值到 1。反方向对称，0 上减一步，负 1 对 359 取模在 C++ 里仍是负 1，补一圈到 358，max 也被跳过。滚轮同走这道 bound，出处第 718 行，从 359 向上滚一格走三步，值直接落在 3。

鼠标路径跟键盘不一样，咱们看 valueFromPoint 怎么铺角度：整圈 360 度分给 max 减 min 个单位，出处 qdial.cpp 第 128 行。绘制侧 calcArrow 给出的几何相同，max 和 min 都落在正下方那一点，出处 qcommonstyle.cpp 第 3212-3214 行，右侧一点点是 max，左侧一点点是 min。您扫着指针过正下方，值从 359 连续跨到 0，min 摸得到。同一只 wrapping 表盘，鼠标能停在 0，键盘却停不到，来路就在模数上。Home 与 End 例外，它们直接给端点值，出处 qabstractslider.cpp 第 877-882 行。setWrapping 本身只翻转标志位再重画，不重新钳当前值，出处 qdial.cpp 第 303-310 行。

### 非 wrapping 只有 300 度，底部 60 度的点击被钳到最近端

角度映射的核心就两行，咱们盯着变量 a 看它的来路：

```cpp
// qdial.cpp 第 127-130 行
if (wrapping)
    v = int(0.5 + minv + r * (Q_PI * 3 / 2 - a) / (2 * Q_PI));
else
    v = int(0.5 + minv + r * (Q_PI * 4 / 3 - a) / (Q_PI * 10 / 6));
```

您拿鼠标点对中心做 atan2 得到 a，出处第 111 行，中心就是 width 除 2、height 除 2，出处第 109-110 行。小于负 90 度的角度加一整圈，归进 [−90°, 270°)，出处第 113-114 行。minimum 为负时区间整体抬到 0，算完再压回，出处第 119-123 行，末行处理 invertedAppearance 的翻转，出处第 135 行。

wrapping 那行把 360 度全铺上，非 wrapping 那行给的是 240 度起点、300 度跨度，min 站在 240 度，也就是 7 点钟，max 站在负 60 度，5 点钟，值从 7 点钟顺时针经 12 点钟走到 5 点钟。源稿写的 225 度到负 45 度、270 度范围、90 度死角都不对，公式里 4π/3 是 240 度，10π/6 是 300 度，底部空出来的只有 60 度。咱们再到绘制侧对一遍几何，calcArrow 在位置为 min 时算出 4π/3，为 max 时算出负 π/3，出处 qcommonstyle.cpp 第 3215-3217 行，刻度线的角度同款，出处 qstylehelper.cpp 第 219 行。min 与 max 相等时，箭头固定指 12 点钟，出处第 3210-3211 行。

底部 60 度那一段，点击并不失效。公式照样算出一个 v，右侧那半边算出的 v 超过 max，左侧低于 min，然后进基类的夹逼，出处 qabstractslider_p.h 第 88 行，分别压到 max 与 min。源稿把它当不可点的死角，实际的语义是钳到最近端，您点在 5 点钟下方，指针贴住 max 不动。

### 没有命中检查，方形区域每个像素都活着

mousePressEvent 门口只查三样，空范围、按的不是左键、发生时还按着别的键，出处 qdial.cpp 第 242-247 行。检查过了，直接 setSliderPosition(valueFromPoint(点击点))，第 249 行，连半径都不看。您点在方形区域的角落，离画的圆老远，atan2 照样算出一个角度，指针跳过去。源码注释把这事写明白了，第 250-253 行写着本该像 QSlider 那样做命中测试，只是 QDial 没有子控件可测。所以哪段区域点不动，答案是一个例外都没有，整个方形区域全热。move 与 release 同款直跳，出处第 280-291、262-273 行，release 用 setValue 定案，再把 sliderDown 抬起来，出处第 271-272 行。move 里包了一层 doNotEmit 开关，出处第 288、290 行，笔者翻遍 widgets 目录没有读到它的人，只有 qdial.cpp 这几处碰它，是个没人消费的旧开关。

子类化时算角度的中心顾虑，咱们可以放下。valueFromPoint 用的是 width/2、height/2，出处第 109-110 行，画刻度的 calcLines 用 width/2 加 0.5，出处 qstylehelper.cpp 第 202-203 行，画箭头的 calcArrow 用 width/2，再加 rect.left()，出处 qcommonstyle.cpp 第 3219-3220 行，三处同一个圆心。盘面本来就往里收 r/6 给刻度留位，common 与 Fusion 两侧都无条件这么做，出处 qcommonstyle.cpp 第 3709-3713 行，notchesVisible 只管刻度线画不画，刻度线画到外缘半径 r，出处 qstylehelper.cpp 第 223-229 行，圆心不动。源稿“开启刻度后中心点偏移”的说法按源码不成立。

### notchSize 数的是值，QDial 算个数，style 画线

绘制这分工，QDial 一笔不画，paintEvent 整体交给 CC_Dial，出处 qdial.cpp 第 227-233 行，刻度线由 style 侧的 QStyleHelper::calcLines 生成，common 直接画，出处 qcommonstyle.cpp 第 3717-3720 行，Fusion 委托 QStyleHelper::drawDial，出处 qfusionstyle.cpp 第 2723-2726 行与 qstylehelper.cpp 第 253-260 行。QDial 自己算的是 notchSize，单位是值，咱们记下它必为 singleStep 的正整数倍，属性注释在 qdial.cpp 第 336-344 行。链条在 notchSize() 里：

```cpp
// qdial.cpp 第 352-359 行
int l = qRound(r * (d->wrapping ? 6.0 : 5.0) * Q_PI / 6.0);
if (d->maximum > d->minimum + d->pageStep)
    l = qRound(l * d->pageStep / double(d->maximum - d->minimum));
l = qMax(l * d->singleStep / (d->pageStep ? d->pageStep : 1), 1);
l = qMax(qRound(d->target / l), 1);
```

整弧长按 wrapping 与否取 πr 或 5πr/6，折成每 pageStep 的弧长，再折成每 singleStep 的弧长，数一数 notchTarget 里装得下几个单步弧长，第 361 行返回 singleStep 乘上这个数。您回头看官方注释，它说尽量画“好看”的刻度数、画不下就隔行跳，出处 qdial.cpp 第 171-175 行，落到代码就是 notchSize() 里那段倍数链。

notchTarget 是像素目标，实际槽间距普遍疏于它。模型的整弧长只有真实刻度圆周的一半，刻度线画在半径 r 的外缘，出处 qstylehelper.cpp 第 223-229 行，wrapping 的真圆周是 2πr、非 wrapping 的真弧长是 5πr/3，模型给的却是 πr 与 5πr/6，出处 qdial.cpp 第 352 行，第 357 行的整数除法还会把单步弧长截短，两个方向都把槽间距往外推。咱们拿示例参数代一遍，旋钮 180 像素，r 是 90，范围 0 到 99，target 10，链条算出 notchSize 5，真实弧上每单位合 5πr/3 除以 99，约 4.76 像素，槽间距约 23.8 像素，是 target 的两倍多。您要精确槽距，调 target 只能粗调，细活得 QProxyStyle 或自己画。

刻度线本身还有一层规则，咱们接着看。calcLines 里，i 为 0，或者 tickInterval 乘 i 对 pageStep 取余为零，这些位置画长刻度，其余短一半，出处 qstylehelper.cpp 第 216、222 行。刻度数量按 (max + ns − 1 − min)/ns 向上取整，出处第 207 行，范围超过 1000 时只按 min 到 min+1000 的一段布点，出处第 210-213 行。

tickInterval 由 initStyleOption 填成 notchSize()，出处 qdial.cpp 第 103 行，这里藏着一条连锁，singleStep 设 0 会让 notchSize 返回 0，出处第 361 行，calcLines 见 tickInterval 为 0 直接返回空，出处 qstylehelper.cpp 第 205-206 行，键盘与滚轮的步进本来也全废了，表盘上连刻度一起消失。initStyleOption 还有个反直觉的填法，notchesVisible 关着时 tickPosition 填 TicksAbove，开着反而填 NoTicks，出处 qdial.cpp 第 97-102 行，传话靠 subControls 里的 SC_DialTickmarks，出处第 97-98 行，您读 dial 的 option 时，别照 tickPosition 的字面意思走。

### 键盘滚轮全走基类同一条路，表盘上照样回绕

键盘的动作表全在基类，咱们对着按键念：左右上下给 singleStep，PageUp 与 PageDown 给 pageStep，Home 与 End 给端点，出处 qabstractslider.cpp 第 785-889 行，Home 在第 877-879 行，End 在第 880-882 行。QDial 的类注释把同一张表复述了一遍，出处 qdial.cpp 第 180-187 行。这些动作都经 setSliderPosition 过 bound，出处 qabstractslider.cpp 第 460 行，wrapping 表盘上您按住方向键能一圈圈转。滚轮同路，步数按 wheelScrollLines 乘 singleStep 算，单次封顶一页，出处第 698 行，类注释给的简写是取它与 pageStep 里较小的那个，出处 qdial.cpp 第 189-193 行。

尺寸这块 QDial 很省事，sizeHint 与 minimumSizeHint 都是常数，100 乘 100 与 50 乘 50，出处 qdial.cpp 第 416-419、425-428 行，不问 style 要任何量。这与 32 篇滚动条找 style 要 extent 的路子不同，您布局时给个方形就行，拖成矩形它也只认短边画圆，出处 qcommonstyle.cpp 第 3709 行，多出来的部分是空白。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QDial 在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QDial](https://doc.qt.io/qt-6/qdial.html) -- 旋钮控件，wrapping、notchTarget、notchSize 属性定义

[Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) -- 抽象基类，range、两档步长与 triggerAction

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- CC_Dial 与 SC_DialTickmarks 的子控件体系

[Qt 文档 · QStyleOptionSlider](https://doc.qt.io/qt-6/qstyleoptionslider.html) -- notchTarget 与 dialWrapping 的传递载体

[Qt 文档 · QProxyStyle](https://doc.qt.io/qt-6/qproxystyle.html) -- 样式代理，改刻度画法的入口

---

QAbstractSlider 家族到这儿收完，下一程咱们离开滑动条家族去显示控件，QLabel 那篇讲 setTextFormat 的解析模式、setBuddy 的快捷键注册与文本交互权限，入口在 [3.34 QLabel 进阶](34-qlabel)。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/33-qdial-advanced/，可执行文件 33-qdial-advanced）。窗口左边一只 180 像素的旋钮，范围 0 到 99，notchTarget 10，出处 nonlinear_dial.cpp 第 43-48 行，右边面板报内部线性值、对数输出与累计旋转增量。对数映射在 linearToLog，把 0 到 99 映成 1 到 1000，公式是 10 的 dialValue 除 99 乘 3 次方，出处第 120-131 行，音量旋钮低段精细高段粗，靠的就是对数曲线。穿越点修正在 handleValueChanged，阈值取 (max − min + 1)/2，这里就是 50，出处第 150-160 行，wrapping 开着时值从 99 跨到 0，差值负 99 被修成加 1，累计增量不乱跳。面板上的按钮切换 wrapping，出处第 170-186 行，切换后累计值清零，出处第 184-185 行。

实验补两步。您开着 wrapping 把旋钮拧到 99，按一下右方向键，面板的内部线性值显示 1，min 被模数跳了过去，来路在 qdial.cpp 第 63-66 行。再点旋钮方框左下角的空白，圆外老远的位置，指针照样跳，那是没有命中检查的直跳，出处第 249 行。

完成标准照旧。非 wrapping 的有效角度与底部空档各多少度、公式在哪两行，您报得出。wrapping 下键盘跨过 max 落在哪、鼠标扫过正下方落在哪，您分得开。实际槽间距疏于 notchTarget 的来路在源码哪几行，您指得出来。
