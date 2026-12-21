---
title: "QGroupBox：分组框的勾选、标题和边框"
description: "标题旁的勾选框为什么在对象树上找不到，取消勾选之后子控件是怎么被挨个禁用的，标题里的 & 记号把焦点递给谁，flat 之后边框和内容边距各变成什么样。行为对照 Qt 6.9.1 源码。"
classes:
  - QGroupBox
  - QStyleOptionGroupBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QGroupBox：分组框的勾选、标题和边框

QGroupBox 管的是视觉上的分组，它画出一个带标题的边框，把几个相关的控件框在一起，让您的用户一眼看清哪几个控件是一伙的。相邻的分工咱们得心里有数：只要一条分隔线，您用 QFrame。要分页切换的话，您用 QTabWidget，控件怎么摆进布局归布局系统管，手册的 [布局系统](/beginner/03-qtwidgets/01-layout-system) 一页讲的就是它。

创建它您只要两行，标题您传进构造，再给它挂上您要的布局，您的控件就被它框住了：

```cpp
auto *networkGroup = new QGroupBox("网络设置", this);
auto *form = new QVBoxLayout(networkGroup);
form->addWidget(new QLabel("服务器地址:"));
form->addWidget(new QLineEdit);
mainLayout->addWidget(networkGroup);
```

它的 API 看着很少，可是您把标题旁边的勾选框挂上、把标题里的 & 记号写上、或者把它设成 flat 之后，各有会让您愣一下的地方，咱们本页挨个走一遍。

## 勾选框在对象树上找不到，它是画上去的

您给分组框调了 `setCheckable(true)`，标题左边多出了一个勾选框，您想用 `findChild<QCheckBox*>()` 抓它来连信号，拿回来的却是空指针。它并不是一个真的 QCheckBox 对象，整个分组框的内部没有任何子控件叫勾选框，所以您在对象树上是找不见它的。

它出现在屏幕上走的是绘制的路。`paintEvent` 的活儿很薄，它建了一个 QStylePainter，填好一份要画的 QStyleOptionGroupBox，再调了 `drawComplexControl` 交给样式（`qgroupbox.cpp:278–283`）。填选项的时候，`initStyleOption` 见到了 checkable 为真，就把 `SC_GroupBoxCheckBox` 加进了 subControls，把 State_On 或 State_Off 写进了 state（`qgroupbox.cpp:80–86`），实际下笔画勾的是通用样式里的 `PE_IndicatorCheckBox`（`qcommonstyle.cpp:3839–3845`）。源码里其实还有一处旧的痕迹，`_q_setChildrenEnabled` 上方的注释还提着一个叫 qt_groupbox_checkbox 的对象，如今的代码里早就没有它了（`qgroupbox.cpp:617–621`），咱们读注释的时候别被它带偏。

点击判定在这里帮不上按钮信号的忙，它走的是命中测试。鼠标按下的时候，`mousePressEvent` 拿 `hitTestComplexControl` 算出您按在了哪个子控件上，落在勾选框或标题的矩形里都算压下（`qgroupbox.cpp:672–676`）。松开时它再测了一回，两回都落在标题区域才触发了切换（`qgroupbox.cpp:715–722`）。键盘其实也一样能切，`shouldHandleKeyEvent` 照平台的 ButtonPressKeys 主题提示认键，名单里通常就有空格了（`qgroupbox.cpp:728–739`）。所以您想响应勾选状态的变化，该连的是分组框自己的 `toggled(bool)`，QCheckBox 的信号在这里帮不上您。

## 取消勾选是挨个禁用子控件，您手动禁掉的保得住

您勾掉一个 checkable 的分组框，组里的输入框、下拉框就全部变灰了。这件事的实现落在 `setChecked` 里只有一句，它调了 `_q_setChildrenEnabled(b)`（`qgroupbox.cpp:604–614`），而那个函数遍历的是 `children()`，对每个子控件挨个调了 `setEnabled(false)`（`qgroupbox.cpp:622–639`）。分组框自己是保持可用的，不然下一次勾选就没人接了。

挨个禁用的路子里藏着一条豁免。禁用的方向上，已经是禁用状态的控件会被跳过。启用的方向上，带着 `WA_ForceDisabled` 标记的控件也会被跳过（`qgroupbox.cpp:629–635`）。所以您手动 `setEnabled(false)` 过的子控件，勾选轮回几轮都不会被拉起来了，您想让某个控件不受勾选开关管，禁它的那句就得留在您自己的代码里。

后加进来的子控件也有人管。`childEvent` 在控件加入或完成装饰的时候看了一眼分组框的状态，未勾选就把新来的禁用，已勾选就把没被您压住的启用（`qgroupbox.cpp:357–380`）。还有一处联动是容易漏看的。您的整个分组框被外部禁用了又启用之后，`changeEvent` 的 EnabledChange 分支一看未勾选，就把子控件又压回了禁用（`qgroupbox.cpp:642–650`）。

嵌套的时候行为您得心里有数。外层取消了勾选，内层分组框是当普通子控件被 `setEnabled(false)` 的，内层自己的 checked 值原样保留着，外层恢复以后内层接着用以前的勾选状态。您想让外层连带清掉内层的勾选，就得自己在 `toggled` 的槽里写。

打开 checkable 的这个动作本身也有副作用。`setCheckable(true)` 顺带调了 `setChecked(true)`，把焦点策略设成了 StrongFocus。您关掉它的时候焦点策略退回了 NoFocus（`qgroupbox.cpp:521–548`）。您后面想用 `focusPolicy()` 微调键盘行为，要知道这里被动过了。`isChecked()` 的实现咱们也顺带看一眼，checkable 为假的时候它返回的永远是假（`qgroupbox.cpp:557–561`）。

## 标题里的 & 记号，Alt 加字母落给谁

您在标题里写了 “地址(&A)”，您在界面上按 Alt 加 A，焦点就跳到了组里的某个控件上。这个行为跟分组框可不可勾选是有关的，咱们把两条路分开看。

`setTitle` 是每次都重新抓助记符的，它释放旧的快捷号，再拿 `QKeySequence::mnemonic` 从标题里解析出新的（`qgroupbox.cpp:191–204`）。触发的时候，`event()` 的 Shortcut 分支分出了两路。不可勾选的分组框走 `_q_fixFocus`，把焦点送了出去。可勾选的直接触发了切换，再给自己调了 `setFocus`（`qgroupbox.cpp:287–302`）。同样的一个 Alt 加字母，两种分组框干的事完全两样，您做表单的时候要想清楚标题的助记符是给谁用的。

`_q_fixFocus` 挑人的顺序是有讲究的，咱们把它的代码过一遍。它沿着焦点链把分组框的后代扫了一圈，只收带 TabFocus 并且可见的控件，选中状态的 QRadioButton 排在了最前面，其余的按顺序取头一个（`qgroupbox.cpp:390–419`）。设计意图贴合的是典型用法，一组互斥的单选按钮住在了分组框里，Alt 加标题字母直接落到您选中的那一项上。

标题的对齐只有水平方向的几档，咱们能设的就是它们。`setAlignment` 改完触发了重绘和几何重算，值经 `initStyleOption` 的 textAlignment 传给了样式（`qgroupbox.cpp:260–266`），您想让标题居中或靠右就在这里设，垂直的位置归样式管。

## flat 之后边框只剩顶部一条线，内容边距却停在旧状态

您调了 `setFlat(true)`，整圈的边框没了，剩下的只有标题底下的一根线。通用样式画 `PE_FrameGroupBox` 的时候，见到 Flat 标记就只画顶部的一条阴影线，没有标记才画整圈的阴影矩形（`qcommonstyle.cpp:410–424`）。子控件的矩形同样看着这个标记，flat 时边框宽度取的是 0，标题左右的缩进也取了 0。非 flat 时标题左右各缩进了 8 像素（`qcommonstyle.cpp:4365–4403`）。标题留空的时候那根线还在，flat 的分组框在视觉上只剩了一根线，您调布局的时候别把它当成了不存在的容器。

Fusion 的画法咱们也照源码核了。Fusion 自己画 CC_GroupBox 的框，可是画框的一步它把 `PE_FrameGroupBox` 转交回了通用样式（`qfusionstyle.cpp:1768`），Flat 标记在那里照样是被认的，所以 Fusion 下的 flat 也只剩了一条线。Fusion 计算 `SC_GroupBoxContents` 的矩形时有自己的一套边距，它是不看 Flat 标记的（`qfusionstyle.cpp:3156–3175`），两种样式下 flat 的内容区域并不一样宽。

边距的更新有个反直觉的地方，咱们把它说清楚。内容边距由 `calculateFrame` 拿 `SC_GroupBoxContents` 的矩形算出来，一次写进了 `setContentsMargins`（`qgroupbox.cpp:424–433`），但是 `setFlat` 只做了 `updateGeometry` 加 `update`，边距它是不回头重算的（`qgroupbox.cpp:494–502`）。运行时您把 flat 切来切去，子控件区域还停留在算边距那一刻的形态，要等字体或样式的变更触发了 `changeEvent` 才重算（`qgroupbox.cpp:651–657`）。您真需要运行时切 flat，就在您自己的代码里补一句 `setContentsMargins`，把两种形态对齐了。

## 标题一改，最小尺寸就跟着走

分组框是不覆写 `sizeHint()` 的，它覆写的是 `minimumSizeHint()`，咱们看看它的算法。标题文字的宽度加一个空格的宽度打了底，checkable 的时候再叠上了勾选框的宽度和间距，高度取的是文字和勾选框的较大者（`qgroupbox.cpp:451–469`）。所以勾选框一开，分组框的最小尺寸就变长了。

`setTitle` 本身的开销也不轻，咱们把它做的事数一数。文字一变它就调了 `update` 加 `updateGeometry`，布局系统的脏标记跟着往上冒，`calculateFrame` 也被顺带重跑了，内容边距也就跟着标题走了（`qgroupbox.cpp:191–204`）。您拿标题当状态栏用，一秒一改地刷计数文字，每秒都是一轮几何重算的活，紧凑的布局里能感觉出来。省事的办法是您给分组框一个够宽的 `setMinimumWidth`，标题在宽度里怎么变，布局都不用重排了。

## 样式表的入口是 ::title 和 ::indicator

您想改标题和勾选框的样子，QSS 的选择器写 `QGroupBox::title` 和 `QGroupBox::indicator`。::title 和 ::indicator 两个子控件名字是样式表自己定义的映射，它把 `SC_GroupBoxLabel` 对到了 ::title，把 `SC_GroupBoxCheckBox` 对到了 ::indicator（`qstylesheetstyle.cpp:266–267`），勾选框最终仍走 `PE_IndicatorCheckBox` 的绘制（`qstylesheetstyle.cpp:3259–3265`）。您写 ::indicator 的宽高规则就能改勾选框的尺寸，写 ::title 的规则管的是标题文字。

标题文字的颜色另有一条默认的路，咱们也看一眼。调色板没给 WindowText 设画刷的时候，`initStyleOption` 会去问样式的 `SH_GroupBox_TextLabelColor` 提示，把结果存进了 option 的 textColor（`qgroupbox.cpp:88–91`）。您自绘时想跟平台的风格保持一致，读这个字段是比硬编码颜色稳妥的。

## 跑一跑配套的工程

入门示例是一个综合演示的窗口，里面立了三个分组框。“基本设置”里放的是输入框和下拉框，另有一个您能勾的复选框。“网络配置（使用代理）”是 checkable 的分组框。“界面偏好”的标题居中，里面还嵌套了主题和字体的两个子分组框。咱们勾选或取消“网络配置”的时候，窗口底部的状态栏会记上一笔。

```bash
cmake -S src/examples/beginner/03-qtwidgets/38-qgroupbox-beginner -B build/qgroupbox-beginner
cmake --build build/qgroupbox-beginner
./build/qgroupbox-beginner/38-qgroupbox-beginner
```

它是一个带界面的程序，终端里是不出东西的，您要看的都在窗口里。启动之后代理地址的输入框和端口的输入框一开始是灰的，您把“网络配置（使用代理）”勾上了，灰着的输入框这时才亮，勾掉又灰了回去。“界面偏好”的标题在边框的中上方，两个子分组框的边框和边距都比外层的窄。

咱们再建进阶的示例，它演示的是自绘的分组框，圆角的边框配一条压在边框线上的标题背景条，边框和标题的颜色跟着勾选的状态分了两态。

```bash
cmake -S src/examples/advanced/03-qtwidgets/38-qgroupbox-advanced -B build/qgroupbox-advanced
cmake --build build/qgroupbox-advanced
./build/qgroupbox-advanced/38-qgroupbox-advanced
```

您在窗口里取消勾选，输入框里已经敲过的内容原样留在了原地，分组框的外面还有一个对照的控件，取消的前后它都不受影响。

## 另见

- [速查：QGroupBox](/cheatsheet/03-qtwidgets/38-qgroupbox)，创建、勾选、对齐和扁平模式的速查卡。
- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，控件怎么摆进分组框里的布局。
- [教程：留白、QFrame 分隔线与 QGroupBox 分组框](/gui/05-stretchable-window/06-whitespace-qframe-and-qgroupbox)，三种划分边界的手段各占多少地方。
- [教程：从外边距到行间距，找出多嵌套的一层布局](/gui/05-stretchable-window/05-find-the-extra-nested-layout)，嵌套布局的间距排查工具。
- [文档：QGroupBox（Qt 6）](https://doc.qt.io/qt-6/qgroupbox.html)，[QStyleOptionGroupBox](https://doc.qt.io/qt-6/qstyleoptiongroupbox.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)。
