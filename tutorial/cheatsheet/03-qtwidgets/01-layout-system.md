---
title: "布局系统 速查"
description: "五种布局怎么创建、怎么加控件、怎么设 stretch、怎么调间距，QSizePolicy 的七种策略怎么选，笔者按用法逐个讲。"
classes:
  - QLayout
  - QBoxLayout
  - QHBoxLayout
  - QVBoxLayout
  - QGridLayout
  - QFormLayout
  - QStackedLayout
  - QSizePolicy
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 布局系统 速查

布局是没有自己外观的对象，它替您的容器安排子控件的位置和大小，您建窗口界面基本就是选一种布局、往里加控件。笔者在本页按用法把五种布局和 QSizePolicy 讲一遍，表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，往里加控件

布局的构造函数直接传容器，挂载就完成了，您接着调 `addWidget()` 把控件交进去，`addLayout()` 塞进去的是另一个布局，用它可以嵌套出复杂的版面：

```cpp
#include <QVBoxLayout>
#include <QHBoxLayout>

auto *outer = new QVBoxLayout(widget);
outer->addWidget(new QLabel("标题"));

auto *row = new QHBoxLayout;      // 嵌套的布局可以不传容器
row->addWidget(new QPushButton("确定"));
row->addStretch();                // 弹性空白，把后面的控件推到右边
row->addWidget(new QPushButton("取消"));
outer->addLayout(row);
```

`addStretch()` 插入的是一段可伸缩的空白，您常用它把一组按钮推到一边。临时不挂容器直接创建的布局，加进去的控件是没有父对象的，您要么创建时就传容器，要么建完了立刻 `setLayout()`，手册页里讲了原因。

## 五种布局各管什么

五个类的声明笔者对着源码数了一遍（`kernel/qboxlayout.h:33–56`、`kernel/qgridlayout.h:35–81`、`kernel/qformlayout.h:62–111`、`kernel/qstackedlayout.h:19–64`），选布局看的是您要排的东西长什么样：

| 布局 | 排什么 | 常用的成员 |
| --- | --- | --- |
| QHBoxLayout、QVBoxLayout | 一行或一列 | `addWidget(w, stretch)`、`addLayout(l, stretch)`、`addStretch(stretch = 0)`、`addSpacing(size)`、`setStretch(index, stretch)` |
| QGridLayout | 行列网格，可以跨行跨列 | `addWidget(w, row, column, rowSpan, columnSpan)`、`setRowStretch`、`setColumnStretch`、`setColumnMinimumWidth` |
| QFormLayout | “标签加输入框”一行一条 | `addRow(labelText, field)`、`insertRow`、`removeRow`、`setRowWrapPolicy` |
| QStackedLayout | 若干页，一次显示一页 | `setCurrentIndex`、`setCurrentWidget`、`setStackingMode`，配 `currentChanged(int)` 信号 |

QStackedLayout 常见的是和左侧一列导航按钮搭配，您把每个按钮的 `clicked` 连到 `setCurrentIndex()`，点了哪个按钮就显示哪一页了。

## stretch：谁多分一点空间

窗口变宽变高之后的空间怎么分，是 stretch 说了算的，您可以在加控件的时候带上，也可以在代码写完的地方补一句 `setStretch()`，写法是下面的样子：

```cpp
row->addWidget(editor, 1);        // 文本框多分空间
row->addWidget(buttonBox, 0);     // 按钮保持自己的建议尺寸
outer->setStretch(0, 2);          // 第 0 项的伸缩设为 2
```

您可以这么理解，stretch 是 0 的控件保住自己的建议尺寸，非 0 的按比例切，两个控件都写 1 了就是各占一半。QGridLayout 对应的是 `setRowStretch()` 和 `setColumnStretch()`，管的是整行整列。

## 共有的成员：间距、留白和开关

五种布局都继承了 QLayout，下面这些成员是通用的（`kernel/qlayout.h:30–102`），您在任何一种布局上都能调：

| 成员 | 作用 |
| --- | --- |
| `addWidget(w)` | 追加一个控件 |
| `removeWidget(w)` | 从布局里摘掉，控件本身不删也不藏 |
| `setSpacing(int)` | 子项之间的间距 |
| `setContentsMargins(l, t, r, b)` | 布局四边的留白 |
| `setAlignment(w, alignment)` | 单个子项在自己那一格里的对齐 |
| `setSizeConstraint(...)` | 布局对容器最小、最大尺寸的约束方式 |
| `activate()` | 需要时立刻重排一遍，重排了返回 `true` |
| `invalidate()` | 作废缓存的几何信息，等下一轮事件循环重排 |
| `setEnabled(bool)` | 禁用期间布局当作不存在 |

默认的间距和留白是样式给的（`styles/qcommonstyle.cpp:4761–4778`）。笔者在 Fusion、100% 缩放下读到的是间距 6，直接挂在窗口上的布局四边留白是 11，嵌套在别的布局里的留白是 0。

## QSizePolicy：控件自己的伸缩意愿

布局分空间的时候，还要看每个控件自己的 QSizePolicy。您用 `setSizePolicy()` 给控件表态，水平垂直的方向各设一个：

```cpp
editor->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
label->setSizePolicy(QSizePolicy::Fixed, QSizePolicy::Fixed);
```

七种策略笔者从 `kernel/qsizepolicy.h:23–36` 里数了出来，每种都是三个标志位的组合，选的时候看您想让这个控件能不能变大、能不能变小、会不会主动抢空间：

| 策略 | 能比建议尺寸大 | 能比建议尺寸小 | 主动要空间 |
| --- | --- | --- | --- |
| Fixed | 否 | 否 | 否 |
| Minimum | 是 | 否 | 否 |
| Maximum | 否 | 是 | 否 |
| Preferred | 是 | 是 | 否 |
| MinimumExpanding | 是 | 否 | 是 |
| Expanding | 是 | 是 | 是 |
| Ignored | 是 | 是 | 否，建议尺寸不作数 |

拿不准的话您就用 Preferred，它是大多数控件的出厂值，想让哪个控件跟着窗口伸缩的，您就给它 Expanding，想让哪个纹丝不动的，您就给它 Fixed。

## 另见

- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，stretch 切的是整段空间、addWidget 之后控件什么时候摆好、一个容器挂两次布局会怎样。
- [文档：Layout Management（Qt 6）](https://doc.qt.io/qt-6/layout.html)，[QLayout](https://doc.qt.io/qt-6/qlayout.html)，[QBoxLayout](https://doc.qt.io/qt-6/qboxlayout.html)，[QGridLayout](https://doc.qt.io/qt-6/qgridlayout.html)，[QFormLayout](https://doc.qt.io/qt-6/qformlayout.html)，[QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html)，[QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html)。
