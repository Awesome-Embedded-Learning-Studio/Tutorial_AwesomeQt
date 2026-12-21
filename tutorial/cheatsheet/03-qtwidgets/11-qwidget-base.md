---
title: "QWidget 速查"
description: "QWidget 怎么设大小和位置、怎么显隐和调层级、怎么约束尺寸、怎么改窗口标志，笔者按用法逐个讲。"
classes:
  - QWidget
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QWidget 速查

QWidget 是所有界面控件的共同基类，笔者按场景把它的常用用法讲了一遍，开头讲的是创建，往后依次讲的是大小和位置、显隐和层级、尺寸约束、窗口标志这几类。这些行为为什么会这样，笔者都写在了手册页里，本页您只看怎么用。

## 创建，连同窗口属性

创建顶级窗口的时候，您把大小、位置、标题一起设好，show 之后就都在屏幕上了：

```cpp
#include <QWidget>

auto *window = new QWidget;
window->resize(800, 600);        // 客户区大小，不含边框
window->move(100, 100);          // 含边框的位置
window->setWindowTitle("演示窗口");
window->setWindowIcon(QIcon(":/icons/app.png"));
window->show();
```

`resize` 给的是客户区那一套，实际的窗口比它要宽一圈。`move` 给的是含边框的位置，这两套坐标您别混着读。子控件身上这几个函数也在的，不过几何归布局管，您手写的值会被布局覆盖回去。

## 显示、隐藏和统一入口

您要让控件消失又出现的话，`hide()` 和 `show()` 就够了，要按条件切换的时候，用的就是统一入口 `setVisible(bool)`，连到信号上就成了一句：

```cpp
connect(checkbox, &QCheckBox::toggled,
        panel, &QWidget::setVisible);
```

隐藏是不释放内存的，您再 show 的时候，内容和选中状态都是还在的。您查可见状态用的是 `isVisible()`，它要求控件自己和整条父链上的控件都可见。`isHidden()` 查的范围只有控件自己有没有被隐藏过，父窗口藏起来的话，它读出来是假的。

## 重叠时的层级：raise 和 lower

您把几个同级子控件叠在一起的时候，`raise()` 把一个顶到了最前，`lower()` 把一个压到了最后，它们管的只是绘制的顺序：

```cpp
frontLabel->raise();
backLabel->lower();
```

您调了它们，子控件还是永远画在父控件的上面的，raise 和 lower 对此也是无能为力的。

## 尺寸约束：setFixedSize 和 setMinimumSize

您不想让控件被布局拉伸的话，`setFixedSize()` 一句就把最小、最大一起设了，还补了一次 resize。您只怕控件被压扁的，设 `setMinimumSize()` 就行了：

```cpp
btn->setFixedSize(120, 40);        // 大小焊死
textEdit->setMinimumSize(300, 200); // 只设下限
textEdit->setMaximumSize(QWIDGETSIZE_MAX, QWIDGETSIZE_MAX); // 放开上限
```

`setFixedSize()` 不改的是尺寸策略，最大尺寸已经卡死了，布局一分空间都多不出来的。您想让控件占满一行，靠的是放开最大尺寸那一句。

## 窗口标志：setWindowFlags

窗口标志管的是无边框、置顶、工具窗口这些行为的开关，多个标志您用 `|` 组合起来，在 show 以前就设好了：

```cpp
window->setWindowFlags(Qt::FramelessWindowHint
                       | Qt::WindowStaysOnTopHint);
```

show 之后您再改标志，原生窗口就要销毁重建了，窗口闪了一下还变成了不可见的，要您自己补一句 `show()`。无边框的窗口拖不动也拉不小，这两样得您自己接鼠标事件的，手册页里讲了做法。您只想开关单个标志的话，写一句 `setWindowFlag(Qt::Tool, on)` 也是行的。

## 另见

- [手册：QWidget](/beginner/03-qtwidgets/11-qwidget-base)，resize 的两套坐标、show 后改标志为什么要重建、isVisible 和 isHidden 差在哪。
- [文档：QWidget（Qt 6）](https://doc.qt.io/qt-6/qwidget.html)，[QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html)。
