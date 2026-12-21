---
title: "自定义绘制 Widget：paintEvent、update 与 sizeHint"
description: "标准控件画不出来的东西，要靠您重写 paintEvent 拿 QPainter 自己画。这一页讲 update 与 repaint 谁快谁慢、绘制请求怎样合并、paintEvent 里再调 update 会不会出事、双缓冲归谁管，还有 sizeHint 与布局系统的配合。行为对照 Qt 6.9.1 源码。"
classes:
  - QWidget
  - QPainter
  - QPaintEvent
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 自定义绘制 Widget：paintEvent、update 与 sizeHint

QSS 和现成控件拼不出的视觉效果，圆形的进度条、自定义的仪表盘、带弧线的图表，出路都是您继承 QWidget，重写它的 `paintEvent()`，在里面拿 QPainter 画出来的。要接 GPU 渲染的话用 QOpenGLWidget，要画几十万个图元的场景的话用 QGraphicsView，咱们普通的自绘控件，走的是本页要讲的轻量路子。

一个能画东西的控件，它的骨架是这样的，咱们把绘制参数全部从 `width()` 和 `height()` 现算出来，不留写死的坐标：

```cpp
class Gauge : public QWidget {
    Q_OBJECT
protected:
    void paintEvent(QPaintEvent *) override {
        QPainter p(this);
        p.setRenderHint(QPainter::Antialiasing);
        int side = qMin(width(), height());
        p.drawEllipse(rect().center(), side / 2 - 10, side / 2 - 10);
    }
public:
    QSize sizeHint() const override { return {200, 200}; }
};
```

## 多次调用 update()，绘制请求会合并成一次

您改了一份数据就调一次 `update()`，一口气调了五次，您心里难免嘀咕界面要重画五遍的。其实不会的，`paintEvent` 只会执行一次的。

`update()` 走的路是这样的：它把您给的矩形和控件的矩形求交集，空了就直接返回，然后把区域交给窗口的绘制管理器去标记（`qwidget.cpp:11316–11330`）。绘制管理器发现那块区域已经记在脏区列表里了，就什么都不做，还没记的话就把它并进脏区，并且只在头一次请求的时候向事件队列投一条重绘请求（`qwidgetrepaintmanager.cpp:223–242`）。所以一帧之内您调多少次 `update()`，队列里就只剩一条请求的，`paintEvent` 也只跑一回的。您在事件处理里改完数据顺手调 `update()` 就够了，重绘的时机交给 Qt。

局部重绘也有现成的入口，`update(QRect)` 只标记您给的那块矩形。控件很大、变的只有一小格的时候，您把那个格子的矩形传进去，`paintEvent` 里的 `event->rect()` 就能读出这次要画的范围了。

## repaint() 不进队列，当场就画

您把 `repaint()` 和 `update()` 放在一起看，分岔就在标记的那一刻。它给绘制管理器带的是“现在就更新”的标记，请求不等事件循环的，马上就去驱动一次绘制的（`qwidget.cpp:11243–11252`）。连调三次 `repaint()` 就真的画了三次，合并、延迟这些优化它全不过的。

它的用处您多半碰不到，只有要在 `repaint()` 之后立刻读控件像素的场合才需要它。平时的刷新您用 `update()`，Qt 自己的文档注释里也是这样劝的（`qwidget.cpp:11256–11268`）。

## 在 paintEvent 里调 update()，不会递归

有一种流传很广的说法，您在 `paintEvent` 里调了 `update()` 会无限递归，把栈也撑爆了。咱们对着 6.9.1 的源码看，它其实不是这样的：`update()` 在标记以前检查了 `WA_WState_InPaintEvent` 属性，发现正处在绘制当中的话，就把区域装进一条延迟事件发了出去，当场就返回了（`qwidget.cpp:11321–11326`）。它排进事件队列了，到事件循环的下一圈才被送到，控件收到以后再走一遍 `update()` 的流程（`qwidget.cpp:9315–9316`）。同类的延迟事件还会被压缩的，两条能并成一条的（`qapplication.cpp:823–824`）。

所以在 `paintEvent` 里接着调 `update()` 是安全的，画面在下一次事件循环里更新了，忙起来也不会把绘制卡死的。`repaint()` 没有那样的豁免，绘制当中它照样当场驱动一次绘制的，所以您就别把它写进 `paintEvent` 里了。

## 双缓冲是 Qt 替您做好的，WA_PaintOnScreen 会绕开它

咱们从 Qt 4.0 说起，QWidget 的绘制默认就走后台缓冲了，画完了再整体上屏，您不需要在 `paintEvent` 里自己写防闪烁的代码（`qwidget.cpp:9832–9834`）。擦背景和画内容都发生在缓冲区里的，屏幕上只有前一幅或者后一幅的，没有中间态的。

有一个属性能把双缓冲绕开的，其实就是 `setAttribute(Qt::WA_PaintOnScreen, true)`。设了它，控件被判定为要直接画到屏幕上了，脏区不再并进窗口级别的缓冲，而是控件自己攒着、自己请求更新的（`qwidget_p.h:317`、`qwidgetrepaintmanager.cpp:187–195`）。它是给嵌原生渲染上下文的特殊场合留的，普通自绘控件碰了它，闪烁就有机会回来了。您的控件要是闪，您头一眼就查一下它有没有被设上。

## 不重写 sizeHint()，布局就不知道您要多大

QWidget 的 `sizeHint()` 基类版本，控件没有挂布局的时候返回 `QSize(-1, -1)`，一个无效的尺寸（`qwidget.cpp:8837–8842`）。您把没重写它的控件丢进布局，布局拿不到合理的建议值，控件就可能被压得很小的，甚至看不见的。自定义控件给出 `sizeHint()` 和 `minimumSizeHint()` 的两个值，这件事就算交代清楚了。

给了建议值，布局把控件拉伸了以后，您的画面还能不能跟得上，其实是看 `paintEvent` 里的坐标怎么算的。半径、圆心、字号这些量您都从 `width()`、`height()` 出发去算，控件从 200 长到 400 画面就跟着长了。写死了坐标的话，控件变大了内容却不变，就出笑话了。

## 跑一跑配套的工程

入门示例是咱们要跑的圆形仪表盘窗口，两个仪表盘并排着的，下方的滑块各自控制一个，另外还有随机值、重置和快速刷新的三个按钮。

```bash
cmake -S src/examples/beginner/03-qtwidgets/05-custom-widget-paint-beginner -B build/05-custom-widget-paint-beginner
cmake --build build/05-custom-widget-paint-beginner
./build/05-custom-widget-paint-beginner/05-custom-widget-paint-beginner
```

您拖动任意一个滑块，对应的仪表盘以动画滑到那个值，弧线按数值从绿转黄再转红的，中心是当前的数值，弧的两端标着 0 和 100。您点“随机值”，两个仪表盘就一起动的。您点“快速刷新”，会看到短时间里的数值连跳，画面却不闪也不卡的，背后起作用的就是绘制请求的合并。

进阶示例画的也是咱们常用的环形进度圈，它的 `heightForWidth()` 保证窗口怎么拉它都是正方形的。

```bash
cmake -S src/examples/advanced/03-qtwidgets/05-custom-widget-advanced -B build/05-custom-widget-advanced
cmake --build build/05-custom-widget-advanced
./build/05-custom-widget-advanced/05-custom-widget-advanced
```

您拖动滑块，圆环按进度补满一圈的，窗口标题里跟着显示当前的进度值。您把窗口拉宽，圆环也保持圆形的，变化的只是它周围的留白。

## 另见

- [速查：自定义绘制 Widget](/cheatsheet/03-qtwidgets/05-custom-widget-paint)，paintEvent、update 与 sizeHint 的用法速查卡。
- [手册：QWidget 基类](/beginner/03-qtwidgets/11-qwidget-base)，控件的事件、坐标和属性体系。
- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，sizeHint 和 sizePolicy 在布局里怎么被用。
- [手册：图形视图](/beginner/03-qtwidgets/08-graphics-view)，海量图元要走场景图时的另一条路。
- [教程：窗口被遮住再露出来，画面怎样重建：绘制事件与 QPainter](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)，绘制事件的完整流程。
- [源码分析：事件循环源码深潜](/expert/01-qtbase/20-event-loop-deep-dive-expert)，update 的请求走的正是事件循环这一层。
- [文档：QPainter（Qt 6）](https://doc.qt.io/qt-6/qpainter.html)，[QWidget（Qt 6）](https://doc.qt.io/qt-6/qwidget.html)，[QPaintEvent（Qt 6）](https://doc.qt.io/qt-6/qpaintevent.html)，[QSizePolicy（Qt 6）](https://doc.qt.io/qt-6/qsizepolicy.html)。
