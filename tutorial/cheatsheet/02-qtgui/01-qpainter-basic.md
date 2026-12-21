---
title: "QPainter 速查"
description: "QPainter 怎么创建、怎么设画笔画刷、怎么画直线矩形椭圆和文字、怎么填色块、怎么触发重绘，笔者按用法逐个讲。"
classes:
  - QPainter
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPainter 速查

QPainter 是 Qt 里管画图的类，您把画布交给它，再用它的一串 draw 函数把内容画上去的。笔者在本页按用法把它的 API 讲一遍，开头是创建和画笔画刷的用法，往后依次是基本图形、文字、色块和重绘的用法。它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，画布在 paintEvent 里交

您要在一个控件上画东西，入口是您覆写的 `paintEvent`，画笔的构造函数里传当前控件，构造完成画笔就是可用状态了，咱们要的 `#include` 也只有一个头：

```cpp
#include <QPainter>

void Canvas::paintEvent(QPaintEvent *) override {
    QPainter painter(this);   // 画布就是当前这个控件
    painter.setRenderHint(QPainter::Antialiasing);  // 边缘平滑一点
    painter.drawLine(0, 0, 100, 100);
}
```

`setRenderHint(QPainter::Antialiasing)` 开的是抗锯齿，斜线和圆弧的边缘就不再有锯齿了。函数返回时画笔自己就收了工，您不用再调 `end()`。

## 画笔管边框，画刷管填充

QPen 定的是边框和线条的颜色、宽度、线型，QBrush 定的是内部用什么填，咱们把两个都设上，缺了谁就缺哪一半的：

```cpp
QPen pen(Qt::blue, 2);          // 蓝色 2 像素
pen.setStyle(Qt::DashLine);     // 线型改成虚线
painter.setPen(pen);
painter.setBrush(QColor(173, 216, 230));  // 内部浅蓝填充
painter.drawRect(20, 20, 150, 80);
```

画刷给的是 `QColor` 的时候就是纯色填充，换成 `QLinearGradient` 就是渐变的。您只想要边框不要填充，画刷就给您换成 `painter.setBrush(Qt::NoBrush)`。反过来只填色不描边的，画笔就给您换成 `painter.setPen(Qt::NoPen)`。

## 画基本图形

常用的绘制函数咱们一把就够用了，参数都是左上角加宽高的：

```cpp
painter.drawLine(20, 20, 180, 100);       // 直线，两点坐标
painter.drawRect(20, 20, 150, 80);        // 矩形，左上角 + 宽高
painter.drawEllipse(20, 20, 150, 80);     // 椭圆，外接矩形
painter.drawRoundedRect(20, 20, 150, 80, 10, 10);  // 圆角矩形，末两位是圆角半径
```

画多边形的话，您把顶点收进 `QPolygon` 再交给 `drawPolygon`，顶点的顺序就是描边的顺序。这些函数吃的都是当前的画笔和画刷，您设了一次，后面的绘制就接着用了。

## 画文字

文字推荐您用 QRect 加对齐标志的版本，给的是一块区域和一个对齐方式，Qt 就替您把位置算好了：

```cpp
painter.setPen(Qt::black);
painter.setFont(QFont("Arial", 14, QFont::Bold));
painter.drawText(rect(), Qt::AlignTop | Qt::AlignHCenter, "标题在这");
```

咱们再看 `QFont`，它的后两个参数是字号和粗细的。用 `drawText(x, y, text)` 版本的话，y 指的是文字的基线，也就是字母坐着的底线，传 0 会把字的大半截画到控件的外面。

## fillRect 快速填色块

咱们要用色块就找 `fillRect`，它拿颜色把矩形填满的，不描边也不管当前的画笔：

```cpp
painter.fillRect(rect(), QColor(240, 248, 255));   // 整块刷成浅色背景
```

画窗口底色、画分区背景的活，您用它就比设画笔画刷再画矩形省事了。

## 触发重绘，交给 update

画面需要变化的时候，您改成员变量，随后调了 `update()`，Qt 就会替您安排一次 `paintEvent`，画笔是在事件里拿的：

```cpp
void Canvas::setColor(const QColor &c) {
    m_color = c;
    update();   // 安排一次重绘
}
```

`update()` 连调几次也只换来一次 `paintEvent` 的，多次修改就合并成一次重画了。您不要自己去调 `paintEvent()`，画笔只能在 Qt 派来的那次事件里拿得起来的。

## 常用函数速览

| 函数 | 干什么 |
| --- | --- |
| `drawLine` | 按两点坐标画直线 |
| `drawRect` / `drawRoundedRect` | 画矩形 / 圆角矩形，左上角加宽高 |
| `drawEllipse` | 画椭圆，给外接矩形 |
| `drawPolygon` | 按 `QPolygon` 里的顶点画多边形 |
| `drawText` | 画文字，推荐 QRect 加对齐标志的版本 |
| `fillRect` | 拿颜色填满一块矩形，不描边 |
| `setPen` / `setBrush` | 设边框 / 设填充 |
| `setRenderHint` | 设渲染质量，最常用的是抗锯齿 |
| `update`（QWidget 上） | 安排一次 `paintEvent` |

## 另见

- [手册：QPainter](/beginner/02-qtgui/01-qpainter-basic)，画笔为什么只能在 paintEvent 里拿、update 怎么把请求合并了。
- [文档：QPainter（Qt 6）](https://doc.qt.io/qt-6/qpainter.html)，[QPen](https://doc.qt.io/qt-6/qpen.html)，[QBrush](https://doc.qt.io/qt-6/qbrush.html)。
