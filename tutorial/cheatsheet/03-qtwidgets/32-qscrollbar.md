---
title: "QScrollBar 速查"
description: "QScrollBar 怎么创建、怎么配范围和两个步长、怎么用 valueChanged 驱动内容偏移、怎么从 QScrollArea 里拿滚动条、怎么用 QSS 调手柄，笔者按用法逐个讲。"
classes:
  - QScrollBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QScrollBar 速查

QScrollBar 就是您在窗口边上看到的那根滚动条，您拖它，内容的可见偏移就变了。笔者在本页按用法把它的 API 讲一遍，它的手柄为什么这么长、滚轮一格为什么走那么远，这些机制都收在了手册页里，本页您只看怎么用。

## 创建，配好范围和两个步长

创建的时候您把方向和父对象传进去，范围的上限是内容尺寸减去视口尺寸的结果，pageStep 给一屏的量，singleStep 给滚轮一格的量：

```cpp
#include <QScrollBar>

auto *bar = new QScrollBar(Qt::Horizontal, this);
bar->setRange(0, contentWidth - viewportWidth);
bar->setPageStep(viewportWidth);
bar->setSingleStep(30);
```

方向不给的话，出来的是竖的。内容不超出视口时您就 `setRange(0, 0)`，滚动条还留在原来的地方，只是没有可滚的余地了。内容尺寸变了之后您要重配一次范围，旧的 value 会被自动夹回新范围。

## 用 valueChanged 驱动内容偏移

滚动条的值就是内容的偏移量，您把它接给自绘的控件，在 `paintEvent` 里用负值做坐标系的平移：

```cpp
connect(bar, &QScrollBar::valueChanged, this,
        [this](int value) {
    m_offsetX = value;
    update();
});

// paintEvent 里：
painter.translate(-m_offsetX, 0);
drawContent(&painter);
```

`valueChanged(int)` 每次值变都发了，tracking 开着的时候拖动手柄是实时跟发的。translate 的参数是负的，value 增大是内容向左挪了，您写成正的滚动方向就反了。

## 从 QScrollArea 里拿它内部的滚动条

QScrollArea 自己管着内部的一对滚动条，您想微调步长或者监听滚动位置的话，直接把它们拿出来用就可以了：

```cpp
scrollArea->verticalScrollBar()->setSingleStep(30);
connect(scrollArea->verticalScrollBar(), &QScrollBar::valueChanged,
        this, &MainWindow::onScrolled);
```

改的就是 QScrollArea 内部那个对象了，您不用绕开滚动区域。滚动条的自动显隐归 QScrollArea 的策略管，咱们自己 new 出来的滚动条不会自动消失。

## 用 QSS 调手柄的最小尺寸

手柄细到您拖不住的时候，样式表里的 min-height（竖向是 min-height，横向是 min-width）就是手柄长度的下限了：

```css
QScrollBar:vertical { width: 12px; }
QScrollBar::handle:vertical { min-height: 30px; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0px; }
```

您调大 pageStep 也能让手柄变长，代价是点槽翻页的步长跟着变大了。您想动长度公式本身的话，QSS 是够不着的，就得用 QProxyStyle 重写 `subControlRect()` 或者改 `pixelMetric()` 了。

## 常用函数速览

| 函数或信号 | 干什么 |
| --- | --- |
| `setValue(int)` / `value()` | 设和读当前的偏移量，越界的值被夹回范围 |
| `setRange(int, int)` | 配范围，上限给内容尺寸减视口尺寸 |
| `setPageStep(int)` | 点槽翻一页的量，也决定了手柄的长度 |
| `setSingleStep(int)` | 方向键一小步的量，滚轮一格另按三个数相乘 |
| `valueChanged(int)` | 值变就发，您接它驱动重绘 |
| `setOrientation(Qt::Orientation)` | 构造之后换方向 |
| `setInvertedControls(bool)` | 反转键盘和滚轮的方向，滚动条默认就是反的 |

## 另见

- [手册：QScrollBar](/beginner/03-qtwidgets/32-qscrollbar)，手柄长度公式、滚轮步数怎么算出来、空范围时谁收起滚动条。
- [文档：QScrollBar（Qt 6）](https://doc.qt.io/qt-6/qscrollbar.html)，[QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)。
