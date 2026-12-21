---
title: "QScrollArea：视口里的内容、自适应宽度和自动滚动"
description: "内容部件住在哪、setWidgetResizable 是怎么改部件大小的、追加内容后滚动为什么不到位、ensureWidgetVisible 的滚动规则、样式表刷在谁身上。行为对照 Qt 6.9.1 源码。"
classes:
  - QScrollArea
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QScrollArea：视口里的内容、自适应宽度和自动滚动

QScrollArea 管的是内容放不下时的滚动，您把一个部件交给它，超出可见区域的部分就靠滚动条够到。滚动条的本体是 QScrollBar 滚动条控件，而您看到的视口和滚动条框架归基类 QAbstractScrollArea，咱们把那部分写在手册的 [QAbstractScrollArea 基类](/beginner/03-qtwidgets/14-qabstractscrollarea-base) 一页里，这里不重复它的内容。

您创建它只要几行，配一个滚动区和一个内容部件就够了：

```cpp
#include <QScrollArea>

auto *scrollArea = new QScrollArea(this);
scrollArea->setWidgetResizable(true);
scrollArea->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);

auto *content = new QWidget;
auto *layout = new QVBoxLayout(content);
layout->addWidget(new QLabel("第一行"));
scrollArea->setWidget(content);
```

笔者在本页把内容部件的住处、自适应的计算、滚动链路的走向和样式表的落点顺着源码走一遍，最后教您跑配套的工程。

## 内容部件不住在本体里，它住在 viewport 下面

您拿对象树数一个滚动区，里面其实叠着三层。最外面是您的 QScrollArea 本体，中间是滚动区自带的 `viewport()`，它是 `qt_scrollarea_viewport` 这个名字的普通部件（qabstractscrollarea.cpp:251），而最里层才是您的页面。`setWidget` 干的事是把页面搬进 viewport 的屋檐下：

```cpp
// qscrollarea.cpp:237–247
delete d->widget;
d->hbar->setValue(0);
d->vbar->setValue(0);
if (widget->parentWidget() != d->viewport)
    widget->setParent(d->viewport);
if (!widget->testAttribute(Qt::WA_Resized))
    widget->resize(widget->sizeHint());
```

这段搬家的动作咱们逐行看。旧的页面部件直接被 delete 了（第 237 行），您想换掉页面又舍不得旧的，走 `takeWidget()` 的路就行，它会把部件的父对象清空后交还给您（qscrollarea.cpp:260–268）。两条滚动条的值归了零，新部件改了父对象挂到 viewport 上，您没手动改过尺寸的话，它按自己的 `sizeHint()` 摆好初始大小（第 243–244 行）。搬完还有两笔您平时看不见的小动作，部件的 `autoFillBackground` 被置真（第 246 行），部件装上了事件过滤器，内容尺寸一变您的滚动范围就跟着刷新（第 247 行）。

构造函数里也有两处看不见的设定，viewport 的背景角色被改成了 `QPalette::NoRole`（qscrollarea.cpp:107），而两条滚动条的 `singleStep` 被设成 20 像素（qscrollarea.cpp:108–109）。您滚动一格走的不是默认步长，该走的 20 是构造函数定的。

## setWidgetResizable 打开之后，内容是怎么被改大小的

您要是忘了设 `setWidgetResizable(true)`，窗口一大内容还是窄窄的一条，右边留白一大块的空间。开关本身的实现很薄，`setWidgetResizable` 只改标志位再重算您的几何（qscrollarea.cpp:352–358），真活全在它的 `updateScrollBars` 里（qscrollarea.cpp:145–193）。

它开口就取的是两把尺子（`qSmartMinSize` 与 `qSmartMaxSize`），从您部件的布局和尺寸策略里算出允许的最小和最大（qscrollarea.cpp:153–154）。resizable 为假的时候，视口装得下部件的当前尺寸就不出滚动条，您的部件谁也不动它。resizable 为真的时候，一句 `resize` 就把您的部件直接改到 `p.expandedTo(min).boundedTo(max)`（qscrollarea.cpp:185），所以真正约束您的部件的就是那两把尺子。

范围算完统一登记到您的滚动条上，咱们看摘录：

```cpp
// qscrollarea.cpp:188–191
hbar->setRange(0, v.width() - p.width());
hbar->setPageStep(p.width());
vbar->setRange(0, v.height() - p.height());
vbar->setPageStep(p.height());
```

滚动范围的上限是内容尺寸减视口尺寸，`pageStep` 直接取的是视口边长。内容支持 `heightForWidth` 的话还有一段收窄循环，算出的高度需要垂直滚动条时，它压着宽度给您重算高度，免得滚动条翻来覆去地出现又消失（qscrollarea.cpp:157–177）。

您设了 resizable 内容还是窄窄一条的话，去查内容布局算出的最小宽度，那才是真正卡住部件的尺子。您在内容里放了 `setFixedWidth(800)` 的部件而视口只有 400 像素宽，最小尺寸那把尺子就把内容撑到了 800，水平方向还是溢出了，所以这时关掉水平滚动条也盖不住溢出的事实。

## 刚加完内容就滚到底，为什么滚不到

您做日志面板，往您的内容布局里 `addWidget` 之后马上取垂直滚动条 setValue 到最大，滚到的位置常常差着半截。原因是您的布局不会立刻重算，Qt 要等事件循环空下来才处理您的布局，所以您取到的 `maximum()` 还是旧值。

```cpp
// 延迟一轮事件循环，等布局更新完再滚
QScrollBar *vbar = scrollArea->verticalScrollBar();
QTimer::singleShot(0, this, [scrollArea, vbar]() {
    vbar->setValue(vbar->maximum());
});
```

`singleShot(0, ...)` 把滚动操作排到了事件队列的末尾，布局更新完它才执行您的滚动，这样您滚到的就是新内容的底。配套示例走的是另一条路，咱们在内容布局的最底部放一个一像素高的锚点部件，追加消息后咱们调 `ensureWidgetVisible(锚点)`，效果是等价的，您看下一节它内部怎么算。

## ensureWidgetVisible 的滚动规则，装不下时对齐中心

`ensureWidgetVisible` 是最省心的精确滚动，咱们把它的三道工序看穿。头一道验的是出身，您的目标部件不是 `widget()` 后代的话直接返回（qscrollarea.cpp:450），所以嵌套滚动区里它只认外层的内容一脉。二道取您的目标矩形，支持输入法的部件改取光标矩形，文本框会滚到光标的位置，而普通部件取整个自身（qscrollarea.cpp:453–458）。三道做的是比较，目标已经落在您的可见矩形里就早退（qscrollarea.cpp:461），否则咱们分轴滚动。

滚动的方向有个反直觉的地方，目标比视口还高的时候，它对齐的是中心，取 `focusRect.center().y()` 减掉视口高度的一半（qscrollarea.cpp:473–474），装得下的时候才做边缘对边缘。咱们拿源码核过，装不下时它摆的是中心，您的目标就这样居了中。四向留白的默认值是 50 像素，`ensureVisible` 的文档注释里写明了这个数。

另外 Tab 键的体贴也出自这组函数，焦点移到您的下一个部件后，`focusNextPrevChild` 顺手调了 `ensureWidgetVisible` 把滚动跟上去（qscrollarea.cpp:400–408），所以您在表单里按 Tab 永远看得见焦点落在哪，靠的就是这一句。

## 滚动条牵着内容走，alignment 只在装得下时发言

滚动的联动链很短，而它的源头只有一个。滚动条的 `valueChanged` 连到了私有槽 `_q_vslide`（qabstractscrollarea.cpp:268），槽里算出位移的增量交给虚函数 `scrollContentsBy`（qabstractscrollarea.cpp:1372–1378），QScrollArea 的实现只做一件事，把您的部件交给 `updateWidgetPosition` 摆（qscrollarea.cpp:323–328）。手柄、键盘、滚轮全汇到了 setValue 那一点上，所以咱们程序化滚动的正规姿势是改滚动条的 value。

滚轮的路径值得咱们单独走一遍。视口收到了您的滚轮事件，按两个方向的分量谁大，把整个事件转发给对应的滚动条（qabstractscrollarea.cpp:1170–1176）。滚动条收到后进的是量化环节，delta 除以 120 得到的就是格数，乘上您的 `wheelScrollLines` 再乘 singleStep，单次封顶了一个 pageStep，凑不满一整格的余量留着跟下一个事件累积（qabstractslider.cpp:669–699），触控板的连续小位移就靠这个余量累积走通了。键盘的 Up 和 Down 各走一次 singleStep，而翻页键走 pageStep（qabstractscrollarea.cpp:1199–1221）。

部件的定位由 `updateWidgetPosition` 摆，每个轴上做的是二选一，部件小于视口的轴用对齐坐标，大于视口的轴用滚动坐标（qscrollarea.cpp:135–143）。所以 `setAlignment` 只管内容装得下时靠哪边，内容溢出的方向上它无效，滚动说了算。默认的对齐是左上角，您 `setAlignment` 改完它立即重摆（qscrollarea.cpp:500–506）。

## sizeHint 有天花板，滚动区不会撑爆您的窗口

您往滚动区里放了一张三千像素的长图，您的窗口布局没有跟着涨，这个结果出自 `sizeHint()` 的封顶。有部件时建议尺寸取部件的 sizeHint 或当前尺寸，再被 36 行字高乘 24 行字高封了顶（qscrollarea.cpp:363–381），所以再长的内容也只贡献一个巴掌大的建议值。策略是常驻滚动条的时候，建议宽度主动补上了滚动条的条宽，而 `maximumViewportSize` 反着做同一件事，从您的视口尺寸里扣掉常驻滚动条（qabstractscrollarea.cpp:535–546），一边补一边扣的功夫，空间分配就抵平了。

## 滚动条样式表写在 QScrollArea 上，颜料刷在 viewport 上

您想统一各平台的滚动条外观，用样式表自定义 QScrollBar 就够了，滑块、轨道、箭头按钮都有对应的子控件选择器：

```css
QScrollBar:vertical {
    background: #F5F5F5;
    width: 8px;
    margin: 0;
}
QScrollBar::handle:vertical {
    background: #C0C0C0;
    min-height: 30px;
    border-radius: 4px;
}
QScrollBar::handle:vertical:hover {
    background: #A0A0A0;
}
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {
    height: 0px;
}
QScrollBar::add-page:vertical, QScrollBar::sub-page:vertical {
    background: none;
}
```

背景规则的收件人有一层映射在起作用，样式表拿到您的 QAbstractScrollArea 时，返回的其实是它的 viewport（qstylesheetstyle.cpp:2513–2516）。所以您写 `QScrollArea { background-color: white; }`，颜料刷在您的 viewport 上，本体是不受影响的。滚动区本体那圈边框另走 QFrame 的绘制路径，您想动边框就单独写 `border`，两个盒子分开对待了才不白写。

## 跑一跑配套的工程

配套的入门工程在 `src/examples/beginner/03-qtwidgets/44-qscrollarea-beginner`，它是一个消息日志查看器的窗口，滚动区里挂满了消息标签，底部的锚点负责自动滚动，滚动条和气泡的外观都写在样式表里。您这样构建和运行：

```bash
cmake -S src/examples/beginner/03-qtwidgets/44-qscrollarea-beginner -B build/44-qscrollarea-beginner
cmake --build build/44-qscrollarea-beginner
./build/44-qscrollarea-beginner/44-qscrollarea-beginner
```

窗口起来后您在输入框打字，回车或点了发送，消息气泡就追加到底部去了，视口自动滚到您的最新一条。点批量添加的按钮，二十条消息一口气进来了，而滚动仍然稳稳停在底部，这就是锚点加延迟滚动在起了作用。清空按钮把标签逐个移除但保留了锚点，这个写法您遍历布局删部件时可以直接套用。它是一个图形界面的程序，终端里是没有输出的，您看到的就是窗口本身。

## 另见

- [速查：QScrollArea](/cheatsheet/03-qtwidgets/44-qscrollarea)，创建、自适应、滚动条策略和精确滚动的速查卡。
- [手册：QAbstractScrollArea 基类](/beginner/03-qtwidgets/14-qabstractscrollarea-base)，视口和滚动条框架的所属基类。
- [手册：QScrollBar](/beginner/03-qtwidgets/32-qscrollbar)，手柄长度和滚轮步数的计算。
- [教程：超出一屏的设置项：QScrollArea 与 QScrollBar 的分工](/gui/05-stretchable-window/08-scrollarea-versus-scrollbar)，两个类怎么分工。
- [文档：QScrollArea（Qt 6）](https://doc.qt.io/qt-6/qscrollarea.html)
