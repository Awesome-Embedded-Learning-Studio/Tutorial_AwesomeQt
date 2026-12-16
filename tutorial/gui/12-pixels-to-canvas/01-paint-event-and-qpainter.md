---
title: "窗口被遮住再露出来，画面怎样重建：绘制事件与 QPainter"
description: "用一块画布和几行日志回答窗口恢复显示的问题：绘制事件什么时候来，update 与 repaint 差在哪一步，画笔为什么只在绘制事件里拿得起来。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 窗口被遮住再露出来，画面怎样重建：绘制事件与 QPainter

您已经会搭一个带按钮的窗口，也在第二卷里跟着咱们走完了[从一次鼠标按下到预览更新](/gui/02-object-collaboration/03-from-mouse-press-to-preview)的路线。这一篇要回答的，是窗口没被任何人操作时的那件事：另一个窗口压上来再挪开，露出来的区域靠什么恢复原样。学完您能说出 `paintEvent` 什么时候来，`update` 与 `repaint` 的差别在哪，还能亲手触发一次在错误的位置拿画笔的报错，把像素值和日志这两样证据留在了手里。相关的行为笔者按 Qt 6.9.1 的源码核对过，出处是 qtbase 里的 qwidget.cpp，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 重建这件事不归咱们发起

`QWidget` 提供的重画入口是一个保护成员函数 `paintEvent`，窗口需要重画的时候由 Qt 调用它，别的时机咱们自己调它是没有用的。这一分工是整篇的地基：画面上的哪些像素需要恢复，能知道全部的只有 Qt 自己，别的窗口挪走了、窗口从最小化回来了、字体变了，这些变化都会让 Qt 决定该重画的是哪一块。咱们要做的事情就是把 `paintEvent` 覆写出来，在它被调到的时刻把整个画面，或者被要求的那一块，认认真真地画好。

初学者最容易出的错，是主动地调 `paintEvent`，或者干脆在构造函数里就画起来了。窗口在构造函数执行的时机还没有显示，画上去的内容也没有任何东西替咱们保存，显示系统要的其实是每次重画时都有人交出完整的画面。所以咱们要写的是“每当被问到就答一遍”的代码，画一次就完事的写法在这里是没有出路的。

## 三次请求合并成一次重画

笔者写了一个最小的工程 `paint-demo`，画布是一块 400×300 的 `PaintCanvas`，构造的时候用代码生成一张渐变图存进了成员 `image_`，画布的显示工作在 `paintEvent` 里完成，咱们在它的开头和结尾各打一行日志，计数器也跟着加了一：

```cpp
PaintCanvas::PaintCanvas(QWidget* parent) : QWidget(parent)
{
    image_ = QImage(400, 300, QImage::Format_RGB32);
    QPainter painter(&image_);
    QLinearGradient gradient(0, 0, 400, 300);
    gradient.setColorAt(0.0, QColor(30, 60, 120));
    gradient.setColorAt(1.0, QColor(220, 230, 245));
    painter.fillRect(image_.rect(), gradient);
    setFixedSize(400, 300);
}

void PaintCanvas::paintEvent(QPaintEvent* event)
{
    ++paint_count_;
    qDebug() << "paintEvent begin, count =" << paint_count_;
    QPainter painter(this);
    painter.drawImage(0, 0, image_);
    qDebug() << "paintEvent end";
}
```

这段代码里值得您看一眼的，是画笔的两个去向：构造函数里的 `QPainter` 对着成员 `image_` 画，`paintEvent` 里的 `QPainter` 对着 `this` 画。对着图像画是咱们自己在攒画面，对着控件画交出的就是窗口的显示内容。两者的边界后面还有一段要谈，咱们把实验跑起来再说。实验的驱动放在窗口里，程序跑起来 200 毫秒之后咱们就连调三次 `update`：

```cpp
void PaintCanvas::requestThreeUpdates()
{
    qDebug() << "slot begin: about to call update() three times";
    update();
    update();
    update();
    qDebug() << "slot end: three update() calls returned";
}
```

笔者在 offscreen 平台上跑了一遍，日志是这样的（平台插件自己的一行提示略去了）：

```text
paintEvent begin, count = 1
paintEvent end
slot begin: about to call update() three times
slot end: three update() calls returned
paintEvent begin, count = 2
paintEvent end
```

咱们把槽函数开头和结尾的日志摆在一起看，中间没有出现过任何的 `paintEvent`。三次 `update` 返回的时候，画面的像素一个都没有动，重画被排进了事件队列里，等到槽函数返回了、事件循环接手了，`paintEvent` 才跟着来了，而且只来了一次，计数从 1 跳到了 2。Qt 文档在 `QWidget::update` 一页写的就是这个行为：多次调用 `update`，合并之后的通常结果是一次绘制事件。笔者还翻过 Qt 6.9.1 的 qwidget.cpp，`update` 的实现把区域记下来交给了重绘管理器，真正的处理发生在事件循环轮到的时候，注释里写明的目的就是更快的速度和更少的闪烁。

> 配图待制作：三次 update 的时间线示意图（对照：咱们在槽函数里连调了三次 update 与合并后的一次 paintEvent）

## repaint 是当场就画的

咱们回到同一块画布上做一个对照实验，槽函数里改调的函数换成了 `repaint`：

```cpp
void PaintCanvas::requestImmediateRepaint()
{
    qDebug() << "slot begin: about to call repaint()";
    repaint();
    qDebug() << "slot end: repaint() returned";
}
```

这一次的日志，咱们会看到多出来的一层意思：

```text
slot begin: about to call repaint()
paintEvent begin, count = 3
paintEvent end
slot end: repaint() returned
```

`repaint` 是不排队的，它让 `paintEvent` 在自己返回之前就执行完了，所以计数 3 出现在了槽函数的两行日志中间。笔者在 Qt 6.9.1 的源码里看到，`repaint` 走的是重绘管理器的立即路径，把区域标成了马上要处理的。日常写界面用 `update` 就够了，Qt 文档也是同样的态度，理由就是咱们刚看到的合并能力。`repaint` 留给少数必须同步拿到画面的场合，比如您要在槽函数返回之前截到刚画好的内容。

> 配图待制作：update 合并前后的重绘次数对照图（对照：咱们三次 update 只来了一次 paintEvent 与 repaint 当场一次请求一次回调）

## 画笔为什么拿不起来

最后的实验里，咱们把画笔放到错误的位置去，在 `paintEvent` 外面直接构造一个对着控件的 `QPainter`：

```cpp
void PaintCanvas::tryPainterOutsidePaintEvent()
{
    QPainter painter(this);
    qDebug() << "painter active =" << painter.isActive();
}
```

```text
QWidget::paintEngine: Should no longer be called
QPainter::begin: Paint device returned engine == 0, type: 1
painter active = false
```

画笔的构造没有成功，`isActive` 返回的是 false，还给咱们留了两行警告。控件不是随时都能画的设备，`QWidget` 只在 `paintEvent` 执行期间把自己的绘制引擎交给画笔用，出了这个窗口期，引擎就是空的，`QPainter::begin` 自然就失败了。这跟排期是同一件事的两面：控件画面的绘制时机归 Qt 安排，咱们只能在被安排到的时刻画。想在 `paintEvent` 之外攒画面的话，办法咱们这回已经用过了，对着 `QImage` 画好了存进成员，等 `paintEvent` 来了再贴到窗口上。

## 官方文档参考

更新与重绘的行为，笔者以 Qt 6.9.1 的 qwidget.cpp 源码和 Qt 文档核对过，编译与运行是在 Qt 6.12.0（Linux）上完成的。

- [Qt 文档 · QWidget::paintEvent](https://doc.qt.io/qt-6/qwidget.html#paintEvent)：绘制事件的职责说明，以及绘制事件之外不应对着控件使用画笔的边界。
- [Qt 文档 · QWidget::update](https://doc.qt.io/qt-6/qwidget.html#update)：调度一次绘制事件的行为，多次调用会合并的说明。

窗口画面的来源理清之后，细节的问题马上就来了。下一篇咱们把 1 像素的线放到像素格上放大了看，看看线宽、半像素和抗锯齿怎样一起决定一条线的清楚程度。
