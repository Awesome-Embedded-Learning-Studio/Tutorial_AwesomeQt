---
title: "QDial：旋钮、刻度和角度映射"
description: "wrapping 打开之后键盘拧过头会跳过哪一格，非 wrapping 的旋钮为什么只占 300 度，方框里每个像素为什么都响应点击，刻度的间距怎么算出来。行为对照 Qt 6.9.1 源码。"
classes:
  - QDial
  - QAbstractSlider
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QDial：旋钮、刻度和角度映射

QDial 是圆形的旋钮控件，您拖动它，它的数值就跟着角度走。其实它和 QSlider、QScrollBar 继承自同一个基类 QAbstractSlider，数值模型是同一套的，您看到的 QSlider 是直线的滑槽，QScrollBar 是配着滚动区域用的，圆形的旋钮只有 QDial 一个，您的界面要模拟音量旋钮、仪表盘这类实物的时候，用它就对了。

咱们创建它，跟您创建滑条差不多，范围、wrapping（拧到头以后从另一端接着转的循环模式）和刻度，您都在构造以后设：

```cpp
auto *dial = new QDial(this);
dial->setRange(0, 99);
dial->setWrapping(false);       // 拧到 99 就到头
dial->setNotchesVisible(true);  // 圆盘周围画刻度
connect(dial, &QDial::valueChanged, this,
        [this](int value) { valueLabel->setText(QString::number(value)); });
```

## wrapping 打开之后，键盘拧过头会跳过一格

您的表盘开着 wrapping，范围设的是 0 到 359，指针停在了 359 上，您旁边的用户按了一下右方向键。所以照理说他接着走该落到 0，咱们实际看到的却是 1。

原因是 wrapping 改掉的是钳位函数。咱们顺着 bound 看，基类私有的 bound 是普通的夹逼，出界的值被压回端点（qabstractslider_p.h:88）。QDialPrivate 把它覆写了（qdial.cpp:56–70），wrapping 开着的时候，出界的值走的是取模回绕：

```cpp
    // qdial.cpp 第 63–66 行
    val = minimum + ((val - minimum) % (maximum - minimum));
    if (val < minimum)
        val += maximum - minimum;
    return val;
```

模数用的是 maximum 减 minimum，而值域里站着比它多一个的值。您从 359 出发按一下右键，这个按键就被翻译成了加一步，出处是 qabstractslider.cpp 的 842–844 行，加的量就是 singleStep。setSliderPosition 进门过的就是 bound，出处是 qabstractslider.cpp 的 460 行。所以 359 加 1 得 360，对模数 359 取模落在了 1，0 被整个跳了过去。反方向是对称的，您在 0 上减一步，负 1 对 359 取模在 C++ 里得到的仍是负 1，补了一圈回来落在 358，max 也被跳过了。

鼠标走的是另一条路。铺整圈的活儿在 valueFromPoint 的映射里，出处是 qdial.cpp 的 127–128 行。它把 max 减 min 个单位铺满了整圈 360 度，您拖着指针扫过正下方，数值就一路从 359 跨到了 0，两端的值都停得住。咱们把同一只表盘的两种输入比一比，键盘停不到 0 而鼠标停得到，咱们的差别就在取模上。Home 与 End 走的也不是加法，它们直接给的是端点值（qabstractslider.cpp:877–882），所以两个端点用键盘还是到得了，您按 Home 和 End 就行。

您在运行当中切 wrapping 的话，它只把标志位翻了再重画，当前的值是不重新钳的（qdial.cpp:303–309）。所以物理量（温度、压力、速度）您别开 wrapping，用户从最大值拧过了头就跳回最小值，这在逻辑上是错的。角度和色相的值域本来就循环，您开着 wrapping 才对。

## 非 wrapping 的旋钮只占 300 度，底部空档照样能点

您把 wrapping 关着，把鼠标按在旋钮的正下方，5 点钟到 7 点钟的位置都在空档里，指针会贴住最近的端点。空档里的点击没有失效，落不进有效的角度，被钳到了端点上。

咱们跟着 valueFromPoint 看映射的分叉（qdial.cpp:127–130），wrapping 分支把 360 度全铺上了，else 分支给的是 240 度的起点、300 度的跨度，公式里的 4π/3 是 240 度的起点角，10π/6 是 300 度的跨度。所以 min 站在 7 点钟而 max 站在 5 点钟，数值沿着 7 点钟、12 点钟、5 点钟的顺序顺时针走，底部空出来的只有 60 度。绘制侧的几何和它一致，指针停在 min 时算出的就是 4π/3，停在 max 时算出的是负 π/3（qcommonstyle.cpp:3212–3217）。

底下的 60 度空档照样算出一个数值来，按在右侧的超过 max，按在左侧的低于 min，然后进基类的夹逼（qabstractslider_p.h:88），分别压到了 max 与 min。类文档写的也是同一种语义，指针转进底部的空档就被钳到最近的端点（qdial.cpp:320–323）。您要靠点击做精确输入，底下的空档给不了中间值，您配一只 QSpinBox 做精调更稳。

## 方形区域里每个像素都响应点击，没有命中检查

您点在旋钮方框的角落上，离画出来的圆远得很，指针也照样跳了过去。mousePressEvent 门口查的只有三样，空范围、按的不是左键、发生时还按着别的键（qdial.cpp:242–247），检查过了就直接取点击点的角度来设值（qdial.cpp:249），半径压根不进它的考虑。源码注释自己写着本该照 QSlider 的样子做命中测试，只是 QDial 没有可测的子控件（qdial.cpp:250–253）。

按下、拖动、松开走的都是直跳。拖动里的每次 move 都按点击点重算了角度（qdial.cpp:280–291），松开的时候用 setValue 定案，再把按下的状态抬起来（qdial.cpp:262–273）。子类化算角度的时候圆心您不用担心，三处算的是同一个圆心。valueFromPoint 用的是方框的中点，出处是 qdial.cpp 的 109–110 行。画刻度的 calcLines 多加了 0.5，出处是 qstylehelper.cpp 的 202–203 行，画指针的 calcArrow 再加 rect 的左上角，出处是 qcommonstyle.cpp 的 3219–3220 行。

## 刻度的间距数的是值，singleStep 设 0 会让刻度全消失

您调刻度的疏密，改的是值的倍数，像素的间距是它换算出来的结果。notchSize 属性的单位是范围的格数，必为 singleStep 的整数倍（qdial.cpp:336–344），它的计算链条在 notchSize() 里：

```cpp
    // qdial.cpp 第 352–361 行
    int l = qRound(r * (d->wrapping ? 6.0 : 5.0) * Q_PI / 6.0);
    if (d->maximum > d->minimum + d->pageStep)
        l = qRound(l * d->pageStep / double(d->maximum - d->minimum));
    l = qMax(l * d->singleStep / (d->pageStep ? d->pageStep : 1), 1);
    l = qMax(qRound(d->target / l), 1);
    return d->singleStep * l;
```

它按弧长数出您的 notchTarget（期望的像素间距）里装得下几个单步的弧长，返回的是 singleStep 乘上去的倍数。模型用的弧长比真实刻度圆周短，实际的槽间距普遍比您给的 notchTarget 疏，您要精确的槽距，您调 target 只能粗调，细的部分要换 QProxyStyle，或者您自己画。范围大的时候刻度会密到看不清，您把 singleStep 调大，或者干脆关了刻度，把精确数值交给旁边的 QLabel。

您把 singleStep 设成 0 的话，牵出来的连锁是这样的。tickInterval 是 initStyleOption 填的，填的就是 notchSize()（qdial.cpp:103）。而 singleStep 为 0 的时候，notchSize() 返回的是 0，出处是 qdial.cpp 的 361 行，画刻度的 calcLines 见 0 就直接返回空，出处是 qstylehelper.cpp 的 204–206 行。刻度就整个没了，键盘和滚轮的步进也一起废了。默认值 0 到 99、singleStep 1 的表盘碰不到它，您手动设过步长的话留个心。

刻度的开关还有一处反直觉的填法。notchesVisible 关着的时候，option 里的 tickPosition 填的是 TicksAbove，开着了反而填 NoTicks（qdial.cpp:97–102）。真正传话的开关是 SC_DialTickmarks，它住在 subControls 的开关组里。您读 dial 的绘制选项时，别照 tickPosition 的字面意思走。

## 尺寸是常数，您给个方形就行

sizeHint 给的是 100×100，minimumSizeHint 给的是 50×50，两个都是写死的常数（qdial.cpp:416–427），不问样式要任何的量。您把它的区域拖成矩形，它只按短边的长度画圆（qcommonstyle.cpp:3707–3709），多出来的部分是空白，布局里您给它一个方形最省事。

## 跑一跑配套的工程

咱们打开入门示例，看到的是一块汽车仪表盘面板，速度、转速、温度的三只旋钮，底下另有一只开 wrapping 的角度旋钮。

```bash
cmake -S src/examples/beginner/03-qtwidgets/33-qdial-beginner -B build/33-qdial-beginner
cmake --build build/33-qdial-beginner
./build/33-qdial-beginner/33-qdial-beginner
```

终端里您看不到它的输出，它是带窗口的程序。您把温度从 40 一路拧过 100，温度标签的颜色从蓝变绿再变红，底部的状态栏跟着报冷车、正常和过热。下面的角度旋钮拧过 359，数值就直接回到了 0。

进阶示例是一只 180 像素的旋钮加一块信息面板，面板上您能读到内部线性值、对数映射输出和累计旋转增量，对数映射把 0 到 99 的值映成了 1 到 1000，面板上的按钮切换 wrapping，切换之后累计值就清了零。

```bash
cmake -S src/examples/advanced/03-qtwidgets/33-qdial-advanced -B build/33-qdial-advanced
cmake --build build/33-qdial-advanced
./build/33-qdial-advanced/33-qdial-advanced
```

您开着 wrapping 把旋钮拧到最大，然后您再按一下右方向键，面板上的内部线性值落到了 1，min 被跳了过去，来历就是上面第一节的取模。您再点方框左下角离圆很远的位置，指针也照样跳了过去，那是没有命中检查的直跳。

## 另见

- [速查：QDial](/cheatsheet/03-qtwidgets/33-qdial)，创建、范围、刻度和常用属性的速查卡。
- [手册：QSlider](/beginner/03-qtwidgets/31-qslider)，直线滑条的用法、步进和刻度。
- [手册：QScrollBar](/beginner/03-qtwidgets/32-qscrollbar)，配合滚动区域用的滚动条。
- [教程：连续调节中的步长、精度和单位：QDoubleSpinBox 与 QDial](/gui/06-choosing-controls/07-doublespinbox-and-qdial)，调节的活儿什么时候交给旋钮。
- [文档：QDial（Qt 6）](https://doc.qt.io/qt-6/qdial.html)，[QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)。
