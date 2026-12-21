---
title: "QFrame 速查"
description: "QFrame 当水平线、竖线、带标题的分隔线和边框容器怎么写，addSpacing 什么时候替它上场，笔者按用法逐个讲。"
classes:
  - QFrame
  - QBoxLayout
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QFrame 速查

QFrame 配上了形状和阴影，就能当分隔线或边框容器来用的，本页笔者按用法把写法过一遍。它的绘制走样式的哪一步、样式表怎么接管，这些行为是手册页的事，本页您只看怎么用。

## 水平分隔线，HLine 加 Sunken

设置面板里两个分组之间要一道横线的话，您建一个 QFrame，形状您给 `HLine`，阴影您给 `Sunken`，高度您锁住：

```cpp
#include <QFrame>

auto *line = new QFrame;
line->setFrameShape(QFrame::HLine);
line->setFrameShadow(QFrame::Sunken);
line->setFixedHeight(2);
```

效果是一道凹进去的细线，颜色是当前样式的调色板给的，释放您不用管，父布局会把它收走的。它要住进 QVBoxLayout 或别的竖向布局里才有宽度可拉。

## 竖直分隔线，VLine 加 Sunken

工具栏的按钮组之间、两栏界面的左右之间要一道竖线的话，写法和横线是对称的，您锁的是宽度：

```cpp
auto *line = new QFrame;
line->setFrameShape(QFrame::VLine);
line->setFrameShadow(QFrame::Sunken);
line->setFixedWidth(2);
toolbar->addWidget(line);   // 或放进 QHBoxLayout
```

效果是一道竖直的凹线，它要住进水平方向的布局才有高度。QToolBar 自带的 `addSeparator()` 造的是样式内部的私有控件，您是拿不到指针的，要控制宽度就用本节的写法。

## 带文字的分隔线，线加标题加线

分隔线的中央要写“基本信息”这样的标题的话，QFrame 是画不了字的，您用 QHBoxLayout 把两条线夹一个 QLabel 拼出来：

```cpp
auto *row = new QHBoxLayout;
row->setContentsMargins(0, 6, 0, 6);

auto *makeLine = []{
    auto *l = new QFrame;
    l->setFrameShape(QFrame::HLine);
    l->setFrameShadow(QFrame::Sunken);
    l->setFixedHeight(2);
    return l;
};

auto *label = new QLabel("基本信息");
label->setStyleSheet("color: #555; font-weight: bold; padding: 0 8px;");
row->addWidget(makeLine(), 1);
row->addWidget(label);
row->addWidget(makeLine(), 1);
```

您给两条线各带一个 stretch 1，剩余的宽度就拉满了，文字停在了中间，效果是现代设置页常见的分区标题。

## 边框容器，StyledPanel 加 Raised

一组控件要一个带边框的外壳的话，QFrame 您配成 `StyledPanel` 加 `Raised`，边框的样式跟着当前风格走：

```cpp
auto *box = new QFrame;
box->setFrameShape(QFrame::StyledPanel);
box->setFrameShadow(QFrame::Raised);
auto *layout = new QVBoxLayout(box);
layout->addWidget(new QLabel("第一项"));
layout->addWidget(new QLabel("第二项"));
```

效果是一圈微微凸起的面板，子控件是被布局收在边框内的。要圆角和自定义颜色的话就挂样式表的 `border`，挂了之后原生边框就不再画了，两套您选一套。

## 只要间距时用 addSpacing

两个控件之间您只要留点空隙、不需要一道可见的线的话，QBoxLayout 的 `addSpacing()` 更轻，它塞进布局的是一段透明的空白，控件是没有的：

```cpp
layout->addWidget(new QLabel("基本信息"));
layout->addSpacing(16);
layout->addWidget(new QLabel("高级信息"));
```

您看到的是 16 像素的空白，画出来的东西一点都没有，背景和父控件是一致的。要让用户看出分区的话，立一道 `HLine` 才是对的。

## 另见

- [手册：QFrame](/beginner/03-qtwidgets/45-qframe-separator)，分隔线怎么画出来的、工具栏的分隔线是什么、样式表怎么接管边框。
- [文档：QFrame（Qt 6）](https://doc.qt.io/qt-6/qframe.html)，[QBoxLayout](https://doc.qt.io/qt-6/qboxlayout.html)，[QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)。
