---
title: "QAbstractScrollArea：视口、滚动条和内容滚动的回调"
description: "继承 QAbstractScrollArea 自己做滚动控件时要过手的几处：画笔架在哪个对象上、滚动范围怎么报、滚动条的显隐牵动了什么、两个滚动区联动的信号环停在哪。行为对照 Qt 6.9.1 源码。"
classes:
  - QAbstractScrollArea
  - QScrollArea
  - QScrollBar
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QAbstractScrollArea：视口、滚动条和内容滚动的回调

QAbstractScrollArea 是滚动类控件的底座。您见到的 QTextEdit、QTableWidget、QGraphicsView 都是它的子类，QScrollArea 也是它的子类。它管的东西有三样，咱们数一下：视口（viewport）是实际显示内容的那块 QWidget，两条 QScrollBar 一横一竖地挂在边上，滚动发生的时候，虚函数 `scrollContentsBy()` 就来通知子类了。滚动条自己的信号和属性在手册的 QScrollBar 一页讲，拿现成容器装控件的活归 QScrollArea，本页讲的是您自己继承它时用得到的机制。

创建它的办法就是继承加重写，骨架您十行就摆得出来：

```cpp
class Timeline : public QAbstractScrollArea {
    Q_OBJECT
protected:
    void paintEvent(QPaintEvent *) override;         // 画在 viewport() 上
    void scrollContentsBy(int dx, int dy) override;  // 滚动条动了就调它
};

// 内容高 2000 像素，滚动范围报内容减视口
verticalScrollBar()->setRange(0, 2000 - viewport()->height());
verticalScrollBar()->setPageStep(viewport()->height());
```

骨架就这些了，剩下的活咱们顺着滚动条的值一动之后的调用链走。

## 滚动条的值一动，子类走的是 scrollContentsBy

您写了 `verticalScrollBar()->setValue(120)`，或者用户拖了滑块，滚动条发出的就是 `valueChanged`，接着就轮到子类了。内部接信号的槽有两个，垂直方向的是 `_q_vslide`，水平的叫 `_q_hslide`，它们算出这次和上次的差值，转头就把 `scrollContentsBy(dx, dy)` 调了一遍（`qabstractscrollarea.cpp:1363–1378`）。往右滚、往下滚的时候，差值是正的。

基类留下的默认实现只有一行，它对整个视口调了一次 `viewport()->update()`（`qabstractscrollarea.cpp:1328–1330`）。其实基类不搬像素，滚动的时候整块视口都是重画了的，快不快就看您把 `paintEvent` 写得便宜不便宜。QTextEdit 这样的子类各自重写了它，QScrollArea 的重写是把内容控件整个挪到新位置（`qscrollarea.cpp:323–328`），挪到哪是 `updateWidgetPosition()` 算出来的（`qscrollarea.cpp:135–141`）。

还有一句要您留意：`scrollContentsBy()` 是给子类重写的回调，您在程序里直接调它来滚动是错的，文档注释里写明了的，想编程滚动的话就走 `setValue()`（`qabstractscrollarea.cpp:1324`）。

## paintEvent 的画笔必须架在 viewport() 上

您重写 `paintEvent` 的时候，事件送进来的是视口的绘制事件。视口其实也是一个 QWidget，Paint、鼠标、滚轮这些事件都是打在它身上的，`viewportEvent()` 把它们一个个分派给各个处理函数了（`qabstractscrollarea.cpp:1036–1081`）。您能在文档注释里读到一句专门提醒的话，说的就是 QPainter 必须作用在 viewport() 上（`qabstractscrollarea.cpp:1098–1107`）。

视口的几何是布局扣掉滚动条之后剩下的矩形，`layoutChildren_helper()` 到了末尾才给它把尺寸定下来（`qabstractscrollarea.cpp:416`）。您要是画在 `this` 上，内容就铺到滚动条底下了，坐标也差着一圈滚动条的宽度。

视口坐标的原点在左上角，是不含滚动偏移的，咱们把偏移放回画笔里：`painter.translate(0, -verticalScrollBar()->value())`，之后就能拿内容坐标画了。另一条路是配套示例走的，拿滚动值除以行高算出头一个可见行的，只画视口装得下的几十行就够了，内容有上万行也不怕的。

## 滚动范围报内容减视口，多报一截就多滚一屏

您给滚动条设范围的时候，公式是内容大小减视口大小的，`maximum()` 的意思是“还能再滚多少”，它是不把视口自己算进去的。QScrollArea 算的就是这个，范围设的是 `v.height() - p.height()`，`pageStep` 设成了视口的高（`qscrollarea.cpp:188–191`），拖一页正好就换了一屏。

范围要是多报了一个视口高，滚到底的时候最后一行已经出了视口顶，用户看到的就是一片空白了。咱们拿配套示例能自己验出来：把 `timeline_scroll_area.cpp` 里 `updateScrollBarRange()` 的减法去掉，让范围直接报了内容高，重新编译了再滚到最底下，视口是空的了。改回去了，滑块到底时内容的最后一行正好贴着视口底边。

## 滚动条的显隐由 layoutChildren 算，出现一次视口就窄一圈

内容一有了变化，`AsNeeded` 策略下滚动条出不出来的事，是 `layoutChildren_helper()` 替咱们算的：策略是 `ScrollBarAlwaysOff` 的话它就不摆出来，是 `ScrollBarAsNeeded` 的话，就看 `minimum() < maximum()` 成立不成立了（`qabstractscrollarea.cpp:299–313`）。内容没有超出一屏的话，滚动条就自己收起来了，超了它就自己出来。

滚动条占下的宽度是从视口里扣的，滚动条的容器摆好了，视口才在末尾定了几何（`qabstractscrollarea.cpp:406–416`），所以垂直滚动条一出现的话，视口就窄了十几个像素，`resizeEvent` 跟着来了一遍，您写在绘制里依赖 `viewport()->width()` 的计算会自动重排。水平一条要出、垂直一条要收的连锁情况，`layoutChildren()` 就替您算上第二遍了（`qabstractscrollarea.cpp:284–293`）。界面跟着跳一下的观感就出在这里，怕跳的话您把策略在设计的时候定死，运行当中就不来回切了。

还有一处容易让咱们误会：策略设成 `ScrollBarAlwaysOff` 收起的是滚动条的模样，但是滚动没有关。滚轮事件到了视口，`wheelEvent` 把它原样转给了水平或垂直滚动条（`qabstractscrollarea.cpp:1170–1177`），滚动条对象一直都在的，值走它的，内容滚它的。您想连滚动一起拦，就得自己重写一遍 `wheelEvent()` 了。

## 两个滚动区联动，环在 setValue 的同值检查处停下来

表格对比、主从联动的界面，经常是要两个滚动区一起滚的。咱们把两边的 `valueChanged` 直接互连，A 变了设 B，B 变了又设 A，看着像要无限转下去的环，其实转一圈就停了：`setValue()` 进门查一步的，这次的值和位置跟上一次一样就直接返回了（`qabstractslider.cpp:500–501`），`valueChanged` 只有值真变了才发（`qabstractslider.cpp:503`、`qabstractslider.cpp:519`）。环是不会失控的，不过值设得再勤，滚动也会显得发涩的。

您要是拿 `blockSignals(true)` 包住 `setValue()` 做静默同步，代价您也要知道的：`valueChanged` 到 `_q_vslide` 的内部连接也被按住了，目标区域的 `scrollContentsBy()` 就不会被调了，视口就不重画了，设完了您自己补一句 `viewport()->update()`。范围差得远的两边别同步像素值，咱们同步的是比例，拿 value 除以 maximum 的比值换算过去。

## 跑一跑配套的工程

入门示例是一个继承 `QAbstractScrollArea` 的时间轴控件，正好把本页的机制都过了一遍。窗口上头是时间轴的画面：主刻度带上了数字，中间夹着次刻度和几个彩色的圆点，您拖动滑块或者滚滚轮，顶部的标签实时报着当前滚动位置对应的时间单位。窗口的下头是控制面板，摆着滚动到顶部、滚动到底部的两个按钮，还有一个在 `AsNeeded` 和 `AlwaysOn` 之间切换策略的按钮。您切到 `AlwaysOn`，内容没滚满一屏的话，滚动条也一直摆在那里的。

```bash
cmake -S src/examples/beginner/03-qtwidgets/14-qabstractscrollarea-base-beginner -B build/qabstractscrollarea-base-beginner
cmake --build build/qabstractscrollarea-base-beginner
./build/qabstractscrollarea-base-beginner/14-qabstractscrollarea-base-beginner
```

窗口程序跑起来终端里是没有输出的，您看到的都在窗口里。点了滚动到底部的按钮，刻度滚到末尾了，标签报出最大的时间单位。点了切换策略的按钮，按钮文字跟着换掉了，滚动条的显隐随之变化。您拉伸窗口的话，滚动范围跟着重算了，刻度不会滚出一屏空白的地方。

## 另见

- [速查：QAbstractScrollArea](/cheatsheet/03-qtwidgets/14-qabstractscrollarea-base)，滚动条入口、策略和回调的速查卡。
- [手册：QScrollArea：滚动区域容器](/beginner/03-qtwidgets/44-qscrollarea)，拿现成容器装控件。
- [手册：QScrollBar：滚动条](/beginner/03-qtwidgets/32-qscrollbar)，滚动条本身的信号和属性。
- [手册：自定义绘制 Widget：paintEvent、update 与 sizeHint](/beginner/03-qtwidgets/05-custom-widget-paint)，paintEvent 的写法。
- [手册：QAbstractItemView：视图基类](/beginner/03-qtwidgets/15-qabstractitemview-base)，列表、树、表格共同的基类，滚动继承自本页的机制。
- [教程：从 QAbstractScrollArea 的视口理解内容坐标和可见范围](/gui/05-stretchable-window/09-viewport-coordinates)，视口坐标与内容坐标的换算。
- [教程：超出一屏的设置项：QScrollArea 与 QScrollBar 的分工](/gui/05-stretchable-window/08-scrollarea-versus-scrollbar)，什么时候用哪个。
- [文档：QAbstractScrollArea（Qt 6）](https://doc.qt.io/qt-6/qabstractscrollarea.html)，[QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html)，[QScrollBar](https://doc.qt.io/qt-6/qscrollbar.html)。
