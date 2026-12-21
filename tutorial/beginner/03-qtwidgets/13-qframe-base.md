---
title: "QFrame：边框、分隔线和被继承的框"
description: "一圈边框由谁画出来，frameWidth 的公式藏在样式里还是类里，边框宽度怎么折进内容区，HLine 分隔线怎么画，样式表一上原生边框为什么就不画了。行为对照 Qt 6.9.1 源码。"
classes:
  - QFrame
  - QLabel
  - QGroupBox
  - QStyle
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QFrame：边框、分隔线和被继承的框

QFrame 管的是控件四周的一圈边框，形状和立体感由您来设，它就照着画给您。QLabel、QGroupBox、QScrollArea 的 `setFrameShape()` 都是从它继承来的，您调懂了它，一批常用控件的边框就都会调了。窗口的骨架归 QWidget 管，看得见的边框装饰归 QFrame 来加。

```cpp
#include <QFrame>

auto *box = new QFrame(this);
box->setFrameShape(QFrame::Box);      // 矩形框
box->setFrameShadow(QFrame::Raised);  // 凸起
box->setLineWidth(2);

auto *line = new QFrame(this);        // 一条水平分隔线
line->setFrameShape(QFrame::HLine);
line->setFrameShadow(QFrame::Sunken);
line->setFixedHeight(2);
```

## 边框由 QStyle 画，QFrame 只负责打包

您给 QFrame 设了形状，跑起来一圈凸起的框就出来了，动手画的其实不是 QFrame。它的 `paintEvent` 只有一步，起了 QStylePainter 就调 `drawFrame()`（`qframe.cpp:483–485`），咱们把它当成打包的动作来读。打包的活由 `initStyleOption` 来做，它把形状、`lineWidth`、`midLineWidth` 填进了 QStyleOptionFrame（`qframe.cpp:195–226`），凸起和凹入转成了状态位，然后咱们在 `qframe.cpp:490–499` 看到 `style()->drawControl(QStyle::CE_ShapedFrame, ...)`，整包交给了当前的样式。

样式接了单，咱们看它的分发（`qcommonstyle.cpp:2354–2402`）。Box 的分支走了 `qDrawShadeRect`，Panel 的分支走了 `qDrawShadePanel`，StyledPanel 转成了 `drawPrimitive(QStyle::PE_Frame)`，立体感取了 Plain 的时候，换的全是 `qDrawPlainRect`，您看到的就是单色的平边框。

画笔握在样式手里的，您重写子类的 `paintEvent` 又不调基类，样式就永远收不到那次绘制请求了，边框也就不会出现了，设什么形状都救不了。内容想和边框共存的话，您让 `QFrame::paintEvent(event)` 跑在前面，自己的绘制收在后面，顺序反了的话，样式拿到的是整个 `frameRect`，边框线条就压在了您画好的内容上面。

## frameWidth 的公式在样式里，不在 QFrame 里

`frameWidth()` 返回的数不是 QFrame 自己算的，它问样式要了一次 `SE_ShapedFrameContents`，拿返回的矩形和原矩形的差，算出四边的宽度（`qframe.cpp:385–398`）。公式真正写在通用样式的 `SE_ShapedFrameContents` 分支里（`qcommonstyle.cpp:2973–3028`），咱们照它整理成表，形状和立体感的组合不同，算式就跟着变了：

| 形状与立体感 | frameWidth() |
| --- | --- |
| NoFrame | 0 |
| Box + Plain | lineWidth |
| Box + Raised / Sunken | lineWidth * 2 + midLineWidth |
| Panel，立体感任意 | lineWidth |
| HLine、VLine | 照 Box 的规则 |
| StyledPanel | 由当前样式决定 |
| WinPanel | 固定为 2 |

StyledPanel 的宽度走的是另一个分支，取样式报出来的 `PM_DefaultFrameWidth`（`qcommonstyle.cpp:2966–2972`、`3006–3010`），换一个样式数值它就变了，您别拿公式硬算，读 `frameWidth()` 的返回值就好。WinPanel 固定的是 2，而且 `initStyleOption` 把它落进了 default 分支，您设的 `lineWidth` 被换成了 `frameWidth`（`qframe.cpp:212–223`），调线宽对它是不起作用的，Qt 文档也把它标成了给旧代码留的值。

## 边框宽度折进 contentsMargins，子控件自动让位

算完的四边宽度没有被丢掉，`setFrameRect` 转头就把它们调 `setContentsMargins` 写了进去（`qframe.cpp:454–460`）。布局管理器拿到的内容区已经扣掉了边框，所以您在 QFrame 里用布局放子控件，把控件塞进布局就够了，它们会自动落在边框的内侧。手动 `setGeometry()` 就没它让位了，位置要您自己算：

```cpp
auto *frame = new QFrame();
frame->setFrameShape(QFrame::Box);
frame->setFrameShadow(QFrame::Raised);
frame->setLineWidth(3);
frame->setMidLineWidth(1);
frame->setFixedSize(200, 100);

auto *inner = new QWidget(frame);
inner->setGeometry(frame->contentsRect());  // (7, 7, 186, 86)
```

咱们拿 Box 加凸起算一遍，每侧的边框带是 3 + 1 + 3 = 7，`contentsRect()` 返回的就是 `(7, 7, 186, 86)`。它的 x 和 y 是边框的偏移量，起点已经让边框挪走了，您图省事写成 `setGeometry(0, 0, contentsRect().width(), contentsRect().height())`，inner 的左上角就和边框叠上了。

## HLine 和 VLine，一条线是怎么画的

您把形状设成 `HLine` 或 `VLine`，QFrame 就成了一条线。`sizeHint()` 给线形的形状备了专门的返回值，HLine 备的是 `QSize(-1, 3)`，VLine 备的是 `QSize(3, -1)`（`qframe.cpp:464–478`），所以您刚创建出来的是 3 像素粗的一小段，长度留给布局去拉了。咱们的惯例是 HLine 配垂直布局、`setFixedHeight(2)` 定粗细，宽度就自动拉满了，VLine 咱们换成水平布局。

线条的绘制也归通用样式管（`qcommonstyle.cpp:2406–2419`）：Plain 的时候画一条 `lineWidth` 宽的实线，凸起或凹入时走的却是 `qDrawShadeLine`，一条线也有了立体感。线的颜色来自调色板的 `WindowText`，样式没给您设颜色的 API，想改颜色的话，您用 QSS 重描。

## 样式表一上，原生边框就不画了

您给 QFrame 或者它的子类写了 QSS 的 `border`，回头调 `setFrameShape()` 也是没动静的，这是设计好的行为，两个系统您叠不出效果来。带样式表的控件绘制由 QStyleSheetStyle 接管，咱们看 `CE_ShapedFrame` 的分岔：规则里没有自定义边框的话，请求转给了底层样式，有的话原生框整体跳过了，边框改由 `PE_Widget` 的通道来画（`qstylesheetstyle.cpp:4528–4540`）。内容区的计算也换了来源，`SE_ShapedFrameContents` 直接返回了样式表的 `contentsRect`（`qstylesheetstyle.cpp:6202–6207`）。

所以咱们的取舍是，要立体框您就别写 `border`，要自己描边就别指望 Shape 和 Shadow 了，您挑一头就行。

## 跑一跑配套的工程

```bash
cmake -S src/examples/beginner/03-qtwidgets/13-qframe-base-beginner -B build/13-qframe-base-beginner
cmake --build build/13-qframe-base-beginner
./build/13-qframe-base-beginner/13-qframe-base-beginner
```

窗口上半是 3×3 的组合矩阵，咱们把行安排成 Box、Panel、StyledPanel，列安排成了凸起、凹入、平面，每个格子里的框都用 lineWidth 2 画出来，九种观感给您摆在一起了，差别一眼就看出来了。中间的分组框演示了分隔线，左边垂直布局里是一条凹入的 HLine，右边水平布局里是一条凹入的 VLine。底部的两个 QSpinBox 调 lineWidth 和 midLineWidth，您拖动数字，矩阵里九个框的粗细跟着变了，Box 那一行配上凸起或凹入的组合，midLineWidth 加厚边框带的效果您能看清楚。

## 另见

- [速查：QFrame](/cheatsheet/03-qtwidgets/13-qframe-base)，形状、线宽和分隔线的速查卡。
- [手册：QLabel](/beginner/03-qtwidgets/34-qlabel)，继承 QFrame 的文字显示控件。
- [手册：QGroupBox](/beginner/03-qtwidgets/38-qgroupbox)，带标题的分组框。
- [手册：QAbstractScrollArea 基类](/beginner/03-qtwidgets/14-qabstractscrollarea-base)，滚动区的共同基类。
- [教程：留白、QFrame 分隔线与 QGroupBox 分组框](/gui/05-stretchable-window/06-whitespace-qframe-and-qgroupbox)，分隔线各占多少地方。
- 文档：[QFrame（Qt 6）](https://doc.qt.io/qt-6/qframe.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)，[QLabel](https://doc.qt.io/qt-6/qlabel.html)，[QGroupBox](https://doc.qt.io/qt-6/qgroupbox.html)。
