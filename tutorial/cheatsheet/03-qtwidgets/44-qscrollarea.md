---
title: "QScrollArea 速查"
description: "QScrollArea 怎么创建、怎么让内容自适应宽度、怎么控制滚动条策略、怎么精确滚动和自动滚到底，笔者按用法逐个讲。"
classes:
  - QScrollArea
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QScrollArea 速查

QScrollArea 管的是内容放不下时的滚动，您把一个部件交给它，超出的部分靠滚动条够到。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，都放在了手册页里，本页您只看怎么用。

## 创建，配上最常设的两个开关

您创建滚动区，配一个最简的内容部件，`setWidgetResizable(true)` 让内容的宽度跟着视口走，剩下的东西用布局往内容里摆就够了：

```cpp
#include <QScrollArea>

auto *scrollArea = new QScrollArea(this);
scrollArea->setWidgetResizable(true);
auto *content = new QWidget;
auto *layout = new QVBoxLayout(content);
layout->addWidget(new QLabel("第一行"));
scrollArea->setWidget(content);
```

`setWidget` 会接管内容部件的归属，它的父对象被改成了滚动区的 viewport，您不用管它的释放。想换掉内容又舍不得旧的，您用 `takeWidget()`，部件被摘下来交还给您。注意内容部件的布局要在 `setWidget` 以前建好，晚到的布局会让您的内容怎么 show 都不显示。

## 滚动条策略：ScrollBarAsNeeded 和它的两个同伴

滚动条的显隐由策略属性定，默认的策略是内容超出了才出现。您做表单页面时常想要只竖滚不横滚，这样的两条策略就一起设：

```cpp
scrollArea->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
scrollArea->setVerticalScrollBarPolicy(Qt::ScrollBarAsNeeded);
```

您还能选 `Qt::ScrollBarAlwaysOn` 和 `Qt::ScrollBarAlwaysOff`。您设了常驻之后，视口的可用尺寸会扣掉滚动条占的宽度，所以内容不会被滚动条盖住。

## 对齐：setAlignment

内容比视口小的时候，`setAlignment` 决定的是页面贴哪一边，默认贴的是左上角，咱们就拿它做居中：

```cpp
scrollArea->setAlignment(Qt::AlignHCenter | Qt::AlignVCenter);
```

笔者把它说成一句，效果只在内容装得下的方向上起作用，内容溢出的方向上滚动说了算，所以您设了对齐也看不到移动。

## 精确滚动：ensureVisible 和 ensureWidgetVisible

您想让某个内容滚到眼前，`ensureWidgetVisible` 传子部件进去就够了，位置由滚动区替您算：

```cpp
scrollArea->ensureWidgetVisible(newLabel);
```

它的原始版本 `ensureVisible(x, y)` 在内容坐标系里工作，四向留白的默认值是 50 像素。您的目标部件比视口还大的时候，滚动区让您的目标居中，而装得下的时候才做边缘对齐。焦点用 Tab 移动的时候，滚动区会自动对聚焦的部件调这个函数，所以表单里不用您写。

## 自动滚到底：滚动条 setValue 加延迟一轮

您追加内容后想滚到底，正规的姿势是改垂直滚动条的 value，不过要等布局更新完再取 `maximum()`，所以咱们用 `QTimer::singleShot(0, ...)` 延迟一轮事件循环：

```cpp
auto *vbar = scrollArea->verticalScrollBar();
QTimer::singleShot(0, this, [vbar]() { vbar->setValue(vbar->maximum()); });
```

或者照日志面板的做法，咱们在内容布局的最底部放一个一像素高的锚点部件，您每次追加后调 `ensureWidgetVisible(锚点)`，效果等价而且不用碰滚动条。

## 滚动条外观：样式表写 QScrollBar

您想统一滚动条的外观，样式表选 QScrollBar 和它的子控件，`::handle` 指的是滑块，`add-line`、`sub-line` 是两头的箭头，`add-page`、`sub-page` 是滑块之外的轨道：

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
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical {
    height: 0px;
}
```

水平方向您照搬这套选择器，把 `:vertical` 换成 `:horizontal`、把 `width` 换成 `height` 就行了。背景规则写在 QScrollArea 选择器上时刷的是 viewport，而边框是本体的事，所以两组规则您分开写。

| API | 干什么 |
| --- | --- |
| `setWidget(w)` | 设被滚动的内容部件，归属归滚动区 |
| `widget()` / `takeWidget()` | 读回内容部件 / 摘下部件交还给您 |
| `setWidgetResizable(true)` | 内容尺寸跟着视口走，受部件最小最大尺寸约束 |
| `setHorizontalScrollBarPolicy()` | 水平滚动条显隐策略，垂直方向同款 |
| `setAlignment()` | 内容装得下时的对齐方向 |
| `ensureWidgetVisible(w)` | 滚到让子部件可见，装不下时居中 |
| `verticalScrollBar()` | 取滚动条本体，改 value 就是滚动 |

## 另见

- [手册：QScrollArea](/beginner/03-qtwidgets/44-qscrollarea)，内容部件住在哪、自适应怎么算、滚动链路怎么走。
- [手册：QScrollBar](/beginner/03-qtwidgets/32-qscrollbar)，滚动条本体的一页。
- [文档：QScrollArea（Qt 6）](https://doc.qt.io/qt-6/qscrollarea.html)，[QAbstractScrollArea](https://doc.qt.io/qt-6/qabstractscrollarea.html)。
