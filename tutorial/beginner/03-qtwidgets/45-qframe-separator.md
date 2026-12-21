---
title: "QFrame：分隔线、边框容器和样式表的接管"
description: "分隔线在源码里是怎么画出来的，工具栏的 addSeparator 造的为什么不是 QFrame，样式表写了 border 之后原生边框去了哪，addSpacing 和分隔线各管什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QFrame
  - QToolBar
  - QBoxLayout
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QFrame：分隔线、边框容器和样式表的接管

QFrame 的本职是给控件画一圈边框，您把它配成 `HLine` 或 `VLine`，它就成了分隔线，这是它最轻量的用法。要给一组控件套边框的是 QGroupBox，它自带了标题，QFrame 则由您自己安排形状和阴影。

创建一条水平分隔线您只要三句，形状您给 `HLine`，阴影您给 `Sunken`，高度您自己定好：

```cpp
auto *separator = new QFrame;
separator->setFrameShape(QFrame::HLine);
separator->setFrameShadow(QFrame::Sunken);
separator->setFixedHeight(2);
```

形状的枚举写在 `qframe.h:38–46`，阴影的写在 `qframe.h:48–52`，咱们下面顺着它的绘制走一遍，看看您设的这些值去了哪里。

## HLine 画出的横线，走的是样式的 CE_ShapedFrame

您设完了形状和阴影，界面上就有了一道上深下浅的凹线，线条的颜色您没有指定过，它跟的是当前样式的调色板。QFrame 自己是不画线的，它的 `paintEvent` 做的只是调 `drawFrame()`（`qframe.cpp:483–487`）：

```cpp
void QFrame::drawFrame(QPainter *p)
{
    QStyleOptionFrame opt;
    initStyleOption(&opt);
    style()->drawControl(QStyle::CE_ShapedFrame, &opt, p, this);
}
```

您设的 `HLine` 和 `Sunken` 被装进了 `QStyleOptionFrame`，真正的画笔在样式里。所以分隔线的颜色来自样式的调色板，Fusion 下它是一道偏灰的细槽，换了系统主题颜色就可能不同。您想精确控制颜色的话，样式表的 `border` 能接管，代价咱们在下面一节里说。

## 方向配对错了，线就变成一截矩形

您把 `VLine` 放进了垂直布局，或者把 `HLine` 放进了水平布局，界面上看到的就是一截又窄又长的矩形。`setFixedHeight(2)` 和 `setFixedWidth(2)` 各只锁了一个方向，横线锁了高，宽是交给布局去拉的，所以 `HLine` 要住进 QVBoxLayout 才有宽度可拉，`VLine` 要住进 QHBoxLayout 才有它要的高度。方向配对了，您还要保证布局在那个方向上有拉伸的余地，分隔线被塞进一段不放 stretch 的布局里的话，宽度就收成了零，界面上什么都没有了。

咱们给您的判断办法是一句话：横线在竖直的布局里拉宽，竖线在水平的布局里拉高。配上 stretch 的写法是这样的：

```cpp
auto *mainLayout = new QHBoxLayout;
mainLayout->addWidget(navPanel);
mainLayout->addWidget(vSeparator);      // VLine，高由布局拉
mainLayout->addWidget(contentPanel, 1);
```

## 工具栏的 addSeparator，造的并不是 QFrame

工具栏要在两组按钮之间画一道竖线的话，QToolBar 有现成的 `addSeparator()`。笔者读过它的源码，它只是把一个动作标成了 separator（`qtoolbar.cpp:745–749`），布局见到带 separator 标记的动作，新建的是一个 `QToolBarSeparator`（`qtoolbarlayout.cpp:692–697`）。它继承的是 QWidget，跟 QFrame 是没有亲缘的（`qtoolbarseparator_p.h:26`），画的时候调的是样式的 `PE_IndicatorToolBarSeparator`（`qtoolbarseparator.cpp:37–42`）。通用样式在这里画了一道 shaded line（`qcommonstyle.cpp:462–475`），Fusion 换成了深浅两道线自己拼（`qfusionstyle.cpp:447–460`），粗细由 `PM_ToolBarSeparatorExtent` 说了算，读写它的地方在 `qtoolbarseparator.cpp:31–36`。

所以工具栏分隔线的底下并没有一个 VLine 的 QFrame，实际是一个私有的 QWidget 子类。您拿不到它的指针，也改不了它的宽度和颜色。要自己控制的话，您手动建一个 `VLine` 的 QFrame，您用 `addWidget()` 把它塞进工具栏：

```cpp
auto *sep = new QFrame;
sep->setFrameShape(QFrame::VLine);
sep->setFrameShadow(QFrame::Sunken);
sep->setFixedWidth(2);
toolbar->addWidget(sep);
```

自己建的线是普通控件，样式表对它是照常生效的。工具栏拖动和方向切换时它的表现，咱们没有逐一样式测过，您用在固定工具栏上是最稳的。

## 样式表写了 border，原生边框就退场

您给 QFrame 配了 `StyledPanel` 加 `Raised`，同时又给它设了样式表的 `border`，界面上看到的是样式表的那圈边框，`StyledPanel` 的原生面板不见了。原因是样式表样式接管了绘制：`CE_ShapedFrame` 进了它手里的分支，边框规则里有原生边框的时候它才转回基础样式，没有的时候边框已经在 `PE_Widget` 里画过了（`qstylesheetstyle.cpp:4528–4536`）。两套边框不会叠加报错的，原生设置是被静默跳过的。

配套的示例正好带了这个看点，容器的代码里 `StyledPanel` 和 `Raised` 两句都在，末尾又挂了一段带 `border` 的样式表，您运行时看到的圆角灰框全部出自样式表，那两句原生设置是陪跑的。所以咱们的建议是二选一：要标准边框的话就只写 Shape 加 Shadow，要圆角和自定义颜色的话就让样式表接管。

## addSpacing 造的是空白，分隔线造的是控件

两个分组之间要留一点距离的话，您有两种手段，效果是相近的，底层的路数是两回事。`addSpacing(16)` 往布局里塞的是一个 `QSpacerItem`，一段透明的固定大小空白，画出来的东西一点都没有（`qboxlayout.cpp:963–965`）。QFrame 分隔线是一个完整的 QWidget，进了对象树，走的是事件和绘制。只是要呼吸感的话就用 `addSpacing`，要用户看出这里分区了才立一条线，为了几个像素的间距立控件是不值的：

```cpp
layout->addWidget(new QLabel("基本信息"));
layout->addSpacing(16);          // 纯空白，不画任何东西
layout->addWidget(makeLine());   // 换成 QFrame 才是一道可见的分隔
```

两者在同一个布局里混用是没问题的，间距您靠 spacing 收窄，分区的事交给线。

## 跑一跑配套的工程

您构建配套的工程，跑起来是一个 680×520 的主窗口：

```bash
cmake -S src/examples/beginner/03-qtwidgets/45-qframe-separator-beginner -B build/45-qframe-separator-beginner
cmake --build build/45-qframe-separator-beginner
./build/45-qframe-separator-beginner/45-qframe-separator-beginner
```

您启动它之后，窗口的顶部是一条工具栏，您能看到 New、Open、Save 的文件组，Cut、Copy、Paste 的编辑组，Help、About 的帮助组，组与组之间各立着一条您手动创建的 `VLine`。中央从上到下排了两个表单区，上头的区域写着“个人信息”，下头的写着“工作信息”，各自的标题两侧都伴着 `HLine`，组合出来的就是线加文字加线。下面那个圆角浅灰的容器就是上一节说的看点，`StyledPanel` 和 `Raised` 被样式表盖住了，边框的效果全部出自样式表。终端里是没有输出的，这是咱们说过的纯界面程序。

## 另见

- [速查：QFrame](/cheatsheet/03-qtwidgets/45-qframe-separator)，分隔线和边框容器的常用写法。
- [手册：QFrame 基类](/beginner/03-qtwidgets/13-qframe-base)，Shape、Shadow 和线宽组成的边框语言。
- [手册：QGroupBox](/beginner/03-qtwidgets/38-qgroupbox)，自带标题的分组容器。
- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，stretch 和 spacing 的分配规则。
- [手册：QToolBar](/beginner/03-qtwidgets/57-qtoolbar)，工具栏的用法。
- [教程：留白、QFrame 分隔线与 QGroupBox 分组框](/gui/05-stretchable-window/06-whitespace-qframe-and-qgroupbox)，三种分区手段各占了多少地方。
- [文档：QFrame（Qt 6）](https://doc.qt.io/qt-6/qframe.html)，[QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)，[QBoxLayout](https://doc.qt.io/qt-6/qboxlayout.html)。
