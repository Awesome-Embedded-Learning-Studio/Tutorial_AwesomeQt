---
title: "自定义绘制 Widget 速查"
description: "paintEvent 怎么写、update 和 repaint 怎么选、局部重绘怎么给、sizeHint 和抗锯齿怎么配，笔者按用法逐个讲。"
classes:
  - QWidget
  - QPainter
  - QPaintEvent
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 自定义绘制 Widget 速查

标准控件画不出的效果，您就继承 QWidget，把 `paintEvent()` 重写了，拿 QPainter 自己画出来的。笔者在本页按用法把几组 API 讲一遍，它们的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## paintEvent 的基本写法

您要自己画一个控件的话，就把 `paintEvent()` 重写了，在里面建一个绑到本控件的 QPainter，一笔一笔地画完就收：

```cpp
#include <QPainter>
#include <QPaintEvent>

void Gauge::paintEvent(QPaintEvent *event) {
    Q_UNUSED(event);
    QPainter painter(this);
    painter.setRenderHint(QPainter::Antialiasing);
    painter.setPen(QPen(QColor("#3498DB"), 8));
    painter.drawArc(arcRect, 90 * 16, -180 * 16);
}
```

您不要自己调 `paintEvent`，要刷新画面的话就调 `update()`，Qt 会挑时机来调它的。圆弧和文字想边缘平滑的话，`Antialiasing` 那一句就要写的，角度的单位是 1/16 度，所以写的是 `90 * 16`。

## 数据变了就调 update()

数据或者状态变了，您就调一次 `update()`，画面在事件循环的下一圈刷新：

```cpp
void Gauge::setValue(int v) {
    m_value = qBound(0, v, 100);
    update();          // 全部重画
    // update(cellRect);  只重画这个矩形
}
```

它有带矩形的重载，`update(QRect)` 只标记您给的那块区域。控件很大、变的只有一小格的时候，您把那个格子的矩形传进去，别的区域就不画了。

## 想立刻画完用 repaint()

咱们把 `repaint()` 和 `update()` 放在一起看，用法是长得一样的，区别在于它是当场画完的，不等事件循环的：

```cpp
gauge->repaint();
QPixmap shot = gauge->grab();   // 拿到的是刚画完的画面
```

您只有要在下一行马上读到最新像素的场合才用它，平时的刷新一律交给 `update()`。

## 告诉布局您要多大：sizeHint 和 minimumSizeHint

控件进了布局，布局要知道您想要多大、最小能缩到多小的，答案就分别写在 `sizeHint()` 和 `minimumSizeHint()` 的里面：

```cpp
QSize sizeHint() const override { return {200, 200}; }
QSize minimumSizeHint() const override { return {100, 80}; }
```

它们只提建议的，布局分下来的实际尺寸和它不一样是常态，所以绘制参数您要用 `width()` 和 `height()` 现算。想固定宽高比的话，您就配合 `setSizePolicy` 和 `heightForWidth()` 一起用。

## 常用项速览

| 要做什么 | 写法 |
| --- | --- |
| 开抗锯齿 | `painter.setRenderHint(QPainter::Antialiasing)` |
| 全部重画 | `update()` |
| 只重画一块 | `update(rect)`，配合 `event->rect()` |
| 当场重画 | `repaint()` |
| 建议尺寸 | 重写 `sizeHint()` |
| 最小尺寸 | 重写 `minimumSizeHint()` |
| 线端圆角 | `QPen(color, width, Qt::SolidLine, Qt::RoundCap)` |

## 另见

- [手册：自定义绘制 Widget](/beginner/03-qtwidgets/05-custom-widget-paint)，绘制请求的合并、paintEvent 里调 update 的下场、双缓冲归谁管。
- [文档：QPainter（Qt 6）](https://doc.qt.io/qt-6/qpainter.html)，[QWidget（Qt 6）](https://doc.qt.io/qt-6/qwidget.html)。
