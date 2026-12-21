---
title: "QAbstractScrollArea 速查"
description: "继承 QAbstractScrollArea 自己做滚动控件时用到的入口，笔者按用法逐个讲。"
classes:
  - QAbstractScrollArea
  - QScrollBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QAbstractScrollArea 速查

QAbstractScrollArea 是滚动类控件的基类，您继承它，就得到一块视口加两条滚动条的底子，自己重写好了绘制和滚动回调，就能做出能滚的控件。笔者在本页按用法把常用的入口讲一遍，机制和为什么会这样的讲解归手册页，本页您只看怎么用。

## 创建，继承它自己画

创建没有现成的控件可拿，您写一个子类，重写好了绘制和滚动回调，构造里把滚动范围设好了：

```cpp
#include <QAbstractScrollArea>

class Timeline : public QAbstractScrollArea {
    Q_OBJECT
protected:
    void paintEvent(QPaintEvent *) override;         // 画在 viewport() 上
    void scrollContentsBy(int dx, int dy) override;  // 滚动条动了就调它
};

// 范围报内容减视口，pageStep 一般设成视口的大小
verticalScrollBar()->setRange(0, m_contentHeight - viewport()->height());
verticalScrollBar()->setPageStep(viewport()->height());
```

`m_contentHeight` 是您自己记的内容总高，范围报的内容减视口，拖到最底时内容的末尾正好贴着视口底边。窗口拉伸让视口变了大小，您就在 `resizeEvent()` 里把范围重设一遍。

## 滚动条入口和常用操作

两条滚动条您用 `horizontalScrollBar()` 和 `verticalScrollBar()` 拿，拿到手的就是普通的 QScrollBar。滚到顶了传 0，滚到底了传 `maximum()`，监视滚动位置的话就连 `valueChanged`：

```cpp
connect(verticalScrollBar(), &QScrollBar::valueChanged, this,
        [this](int value) { qDebug() << "滚动位置" << value; });
verticalScrollBar()->setSingleStep(20);  // 滚轮一格走 20
```

`setSingleStep()` 定的是滚轮一格的量，图片查看器里您嫌一格走得太小就调它。

| 入口 | 干什么 |
| --- | --- |
| `horizontalScrollBar()` / `verticalScrollBar()` | 拿两条滚动条 |
| `value()` / `setValue()` | 读、设滚动位置 |
| `maximum()` | 还能再滚多少 |
| `setSingleStep()` / `setPageStep()` | 滚轮一格、翻一页的量 |
| `valueChanged` | 滚动位置变了就发 |

## 滚动条策略 setVerticalScrollBarPolicy

滚动条什么时候出现的问题，您拿两个策略函数来管：

```cpp
setVerticalScrollBarPolicy(Qt::ScrollBarAsNeeded);  // 默认，超出才出
setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOn);  // 一直摆着
setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOff); // 收起来
```

`AsNeeded` 是默认的策略，内容一超滚动条自己出来的。设成 `AlwaysOff` 只是收起了它的模样，但是滚动没有关，滚轮照样能滚的，您想连滚动一起拦就要自己重写 `wheelEvent()`。

## scrollContentsBy 和刷新视口

滚动条动了起来，基类就调您重写的 `scrollContentsBy(int dx, int dy)`，默认的实现把整个视口刷了一遍，您想省就把重写写成只刷需要的部分。刷新内容用的是 `viewport()->update()`，它只刷视口那一块的，直接调 `update()` 连滚动条一起刷了，多数场合是浪费的。

## 另见

- [手册：QAbstractScrollArea](/beginner/03-qtwidgets/14-qabstractscrollarea-base)，视口坐标、滚动范围和联动信号环这些机制的讲解。
- [手册：QScrollArea：滚动区域容器](/beginner/03-qtwidgets/44-qscrollarea)，拿现成容器装控件。
- [手册：QScrollBar：滚动条](/beginner/03-qtwidgets/32-qscrollbar)，滚动条本身的信号和属性。
- [文档：QAbstractScrollArea（Qt 6）](https://doc.qt.io/qt-6/qabstractscrollarea.html)，[QScrollBar](https://doc.qt.io/qt-6/qscrollbar.html)。
