---
title: "QProgressBar 速查"
description: "QProgressBar 怎么创建、怎么设范围、怎么改显示文字、怎么开忙动画，笔者按用法逐个讲。"
classes:
  - QProgressBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QProgressBar 速查

QProgressBar 是显示任务进度的一根横条，您设一个范围再一路喂值，它就把完成的部分涂了出来。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，笔者都放在了手册页里，本页您只看怎么用。

## 创建，设范围和喂值

创建的时候把父对象一起传进去，范围和当前值您两句就摆好了：

```cpp
#include <QProgressBar>

auto *bar = new QProgressBar(this);
bar->setRange(0, 100);   // 最小值与最大值
bar->setValue(0);        // 当前值
bar->setValue(50);       // 涂到一半
```

`setRange` 一句就顶了 `setMinimum` 和 `setMaximum` 两句，参数您要小的在前，写反了是没有警告的，范围就被纠正成了单步。`reset()` 把条退回了起点，界面上回到了空白。您读当前的状态用 `value()`、`minimum()`、`maximum()`。

## 改显示文字：setFormat

条上默认显示的是百分比，您用 `setFormat` 改格式，占位符是有三个的，`%p` 是百分比的数字，`%v` 是当前的值，`%m` 是总共的值：

```cpp
bar->setFormat("已处理 %v 个，共 %m 个");   // 已处理 500 个，共 1000 个
bar->setFormat("%p%");                      // 50%，这是默认的写法
bar->setTextVisible(false);                 // 整块文字不显示
```

忙态下您算不出百分比，占位符替换出来是空的。文字的对齐用 `setAlignment()` 来调。

## 忙动画：setRange(0, 0)

总的工作量算不出来的时候，您把范围设成双零，条就改成了一段来回滚的动画，文字也不再显示了：

```cpp
bar->setRange(0, 0);    // 进入忙态，动画自己滚动
// ……任务结束后改回普通范围
bar->setRange(0, 100);
bar->setValue(100);
```

动画不需要您喂值，样式自己就把动画推起来了。任务收尾的时候您要把范围改回来，不然条就停在了忙态里，永远到不了完成的样子。

## 方向与外观

您用 `setOrientation(Qt::Vertical)` 把条转成了垂直的，默认的画法是从下往上长。`setInvertedAppearance(true)` 把生长的方向翻了过来：

```cpp
bar->setOrientation(Qt::Vertical);
bar->setInvertedAppearance(true);   // 改成从上往下
```

垂直条的默认宽是窄的，文字也是放不下的，您要看得清就得自己 `setFixedWidth()`。文字竖排的 `textDirection` 属性在现役样式下不起作用，数值您用外置的标签来显示。

## 信号

您能连的信号只有一个，值变了就发：

```cpp
connect(bar, &QProgressBar::valueChanged,
        this, [this](int v) { label->setText(QString::number(v)); });
```

`reset()` 是不发这个信号的，接在它上面的联动不会跟着回零，您要在 reset 之后手动刷新那些界面。

| API | 干什么 | 效果 |
| --- | --- | --- |
| `setRange(min, max)` | 设范围 | 双零进忙态，其余是普通范围 |
| `setValue(v)` | 喂当前值 | 值变了才发信号、才重画 |
| `reset()` | 退回起点 | 界面回到空白，不发信号 |
| `setFormat(str)` | 改显示文字 | `%p`、`%v`、`%m` 三个占位符 |
| `setRange(0, 0)` | 忙动画 | 不显示文字，样式自驱滚动 |

## 另见

- [手册：QProgressBar](/beginner/03-qtwidgets/35-qprogressbar)，忙动画由谁在推、reset 为什么不发声、节流怎么省帧。
- [手册：QProgressDialog：进度对话框](/beginner/03-qtwidgets/67-qprogressdialog)，带取消按钮的成品进度对话框。
- [文档：QProgressBar（Qt 6）](https://doc.qt.io/qt-6/qprogressbar.html)
