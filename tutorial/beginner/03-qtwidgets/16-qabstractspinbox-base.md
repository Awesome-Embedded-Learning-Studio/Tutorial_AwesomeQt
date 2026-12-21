---
title: "QAbstractSpinBox：只读、步进和编辑收尾"
description: "只读挡住的是键盘还是箭头，editingFinished 在哪两处发出，validate 和 fixup 收尾时怎么接力，方向键、Ctrl 和滚轮的步数怎么算出来。行为对照 Qt 6.9.1 源码。"
classes:
  - QAbstractSpinBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QAbstractSpinBox：只读、步进和编辑收尾

QAbstractSpinBox 是 QSpinBox、QDoubleSpinBox、QDateTimeEdit 共同的基类，上下箭头、内嵌的输入框、步进的入口和编辑收尾的流程都在它的名下，数值的语义留给子类去填。咱们平时摆的整数框、小数框和日期框，都是站在它上面的。QSpinBox 与 QDoubleSpinBox 的日常用法，写在手册的 [QSpinBox 与 QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox) 一页里。

创建的时候您照子类来摆，基类本身是很少直接实例化的：

```cpp
auto *spin = new QDoubleSpinBox(this);
spin->setRange(0.0, 10.0);
spin->setSingleStep(0.5);
spin->setDecimals(1);
spin->setReadOnly(true);
connect(spin, &QDoubleSpinBox::valueChanged,
        this, &SettingsDialog::onOpacityChanged);
```

## 只读挡住的是键盘，箭头也一起停了

您调了 `setReadOnly(true)`，您的本意也许只是不让用户敲键盘，而实际的表现更严格了，箭头按钮和上下方向键也一起停了。`setReadOnly` 改的只是内部的标志和内嵌 QLineEdit 的只读属性（`qabstractspinbox.cpp:302–309`），而按钮的按下、方向键和滚轮，动手之前都要过 `stepEnabled()` 的检查，它见到了只读标志就返回空的（`qabstractspinbox.cpp:543–545`），方向键走的也是同一个检查（`qabstractspinbox.cpp:1012–1013`）。

不过代码里调的 `stepBy()` 是不查只读标志的（`qabstractspinbox.cpp:616–652`），所以您在外部按钮里调它照样能走。配套工程里的锁定步进框就是这么写的，框被设成了只读，调值的活交给两边的按钮。

## Enter 和失焦，editingFinished 只在这两处发出

您在框里改了值，valueChanged 已经响了好几次，您想等用户确认完了再收一次数，接的就是 `editingFinished`。咱们能数出来的发射点只有两个，按了 Enter 的时候，`keyPressEvent` 调了 `interpret()` 把文本解释成值，也把事件标成了 ignore 往上送，然后发出了 `editingFinished`，顺手还发了内嵌输入框的 `returnPressed`（`qabstractspinbox.cpp:1049–1056`）。您的焦点离开之后，`focusOutEvent` 走的就是同一条路（`qabstractspinbox.cpp:1184–1200`）。

所以一次编辑里两个信号的节奏是错开的，valueChanged 跟着您的每一次变化走，editingFinished 只在收尾的时候响一次。您要做防抖、要在用户确认之后才提交，接的是 editingFinished，实时跟变的活别放在它的槽里。

## 收尾时 validate 与 fixup 的接力

您敲进去的文本，按了 Enter 之后是怎么变成值的？基类的 `interpret()` 拿 `validate()` 查了当前的文本，返回值不是 Acceptable 的话，它就请 `fixup()` 把文本修了一遍，再验证了一次（`qabstractspinbox.cpp:1899–1907`）。修好了就用修正后的值，修不好就恢复上一次的值（`qabstractspinbox.cpp:1908–1911`）。整条链走完了之后，`editingFinished` 是照发不误的，值被恢复成了旧值它也发（`qabstractspinbox.cpp:1055`）。

所以您别把 editingFinished 当成输入合法的凭据，收尾逻辑里该读 `value()` 的就读，值的合法性在信号发出以前已经被 interpret 定过了。您想自己定越界的数钳回边界的行为，重写的是 `fixup()`，`validate()` 里给可修正的输入返回 Intermediate，fixup 才有接手的机会。

## 步进的值一律交给 bound 处理

您点箭头、按方向键、滚滚轮，最后都汇到了 `stepBy()`，它算出的候选值交给私有函数 `bound()`（`qabstractspinbox.cpp:641`）。wrapping 关着的时候 bound 做的是钳位，越界的值被压回边界（`qabstractspinbox.cpp:1718–1727`），wrapping 开着的时候换成了回绕，超过最大值的回到最小值，反过来走的路也是一样的。QSpinBox 没有重写它的 `stepBy()`，用的就是基类里的实现。

您一重写了 `stepBy()`，bound 的钳位就整个被绕开，范围处理落到了您的手里，要么是您自己钳回 `[minimum, maximum]`，要么是您自己做循环。漏了的话，越界值传给 `setValue()` 会被它自己的范围检查压回边界，程序是不会崩的，您的循环却转不起来。

## 方向键、Ctrl 和滚轮的步数怎么算出来

您按了 PageUp 和 PageDown，一步顶的是十步（`qabstractspinbox.cpp:993–997`），普通的上下方向键走的是一步。按住 Ctrl 的时候方向键也是十步，修饰键是从样式提示 `SH_SpinBox_StepModifier` 读来的（`qabstractspinbox.cpp:828`），通用样式给它的默认值是 ControlModifier（`qcommonstyle.cpp:5413–5415`）。

滚轮走的是另一套算法，基类把每次的 angleDelta 累了起来，攒够了 120 个单位计一步，余数留了下来给下一轮接着算（`qabstractspinbox.cpp:1155–1158`），所以您拿触控板小幅滚动，是不会一次跳好步的。滚轮配着 Ctrl 的时候，您一步同样乘 10（`qabstractspinbox.cpp:1160`）。

## 按住不放，步进越来越快

`setAccelerated(true)` 开的是按住连发时的加速，箭头按钮和自动重复的方向键都算数。开着的重复定时器每走一次，间隔就按当前重复率的百分之五缩短，压到了 10 毫秒为止（`qabstractspinbox.cpp:1248–1252`）。加速变的是频率，每一步的步长还是 `singleStep()`，您在大范围里翻数值的时候开着它，能省下您不少手指。

## stepEnabled 定哪个方向放行

`stepEnabled()` 返回的是两个方向里哪个可用，它的默认实现里，只读的时候返回空，wrapping 开着的话两个方向就都放行了（`qabstractspinbox.cpp:546`），都关着的话就拿当前值和边界比，顶到最大值的上箭头变灰，压到最小值的下箭头变灰（`qabstractspinbox.cpp:548–556`）。这些行为您在源码里一眼就能对上号。

您要的是循环步进，`setWrapping(true)` 一句就够了，箭头也就不再变灰了，连 stepEnabled 都不用您自己写。不过 wrapping 管的是步进，键入的数字归 validate 与 fixup 管，两套机制各走各的。

## 跑一跑配套的工程

入门示例的窗口里，上面的一块是十六进制输入框，中间的一块是咱们设成了只读的锁定步进框，下面的两个计数标签在对比两种信号。valueChanged 和 editingFinished 各自触发了多少次，标签上都给咱们记着。

```bash
cmake -S src/examples/beginner/03-qtwidgets/16-qabstractspinbox-base-beginner -B build/qabstractspinbox-base-beginner
cmake --build build/qabstractspinbox-base-beginner
./build/qabstractspinbox-base-beginner/16-qabstractspinbox-base-beginner
```

十六进制框里您直接敲 0x 开头的值，或者您点箭头步进，下面的标签同步打出了十进制、十六进制和二进制的表示。您按了一次 Enter，标签的尾部就多出一句 `[editingFinished 触发]`，只是改值的时候它不出。

锁定步进框被设成了只读，连箭头按钮也没有了，您拿键盘的上下方向键去动它，它是不动的，缘由写在了头一节里。两边写着 `- 0.5` 和 `+ 0.5` 的按钮各调一次 `stepBy()`，值就按 0.5 的步长走，走到了 0.0 和 10.0 才停住。

信号对比框里您连续敲几个数字再按 Enter，valueChanged 的计数跟着每次变化涨，editingFinished 的计数只涨一次。您点了别处的焦点再回来改，editingFinished 也跟着涨了一次，那是失焦一路的行为。

## 另见

- [速查：QAbstractSpinBox](/cheatsheet/03-qtwidgets/16-qabstractspinbox-base)，属性、信号和步进函数的速查卡。
- [手册：QSpinBox 与 QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox)，整数与浮点微调框的用法。
- [手册：QDateTimeEdit](/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit)，同一基类上的日期时间输入。
- [教程：拆分一段带前缀的数值输入，认识 QAbstractSpinBox 的编辑过程](/gui/06-choosing-controls/08-qabstractspinbox-editing)，validate、valueFromText 和 keyboardTracking 各做什么。
- [文档：QAbstractSpinBox（Qt 6）](https://doc.qt.io/qt-6/qabstractspinbox.html)，[QSpinBox](https://doc.qt.io/qt-6/qspinbox.html)，[QValidator](https://doc.qt.io/qt-6/qvalidator.html)。
