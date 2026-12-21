---
title: "QToolBox 速查"
description: "QToolBox 怎么加面板、怎么切换当前页、怎么禁用一块面板、怎么改标题和图标，笔者按用法逐个讲。"
classes:
  - QToolBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QToolBox 速查

QToolBox 是一列的折叠面板，您点其中的某一块，它的内容就撑开，其余的收回去。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同最常改的几个属性

您创建一个空的工具箱，页面用 `addItem` 一块一块地加进去：

```cpp
#include <QToolBox>

auto *toolbox = new QToolBox(this);
toolbox->addItem(brushPage, "画笔工具");
toolbox->addItem(shapePage, QIcon::fromTheme("draw-brush"), "形状工具");
```

`addItem` 的返回值是新页面的索引，从 0 开始往下排的。带 QIcon 的重载给标题配了图标，图标画在文字的左边。您想在指定的位置插页面的话，用的是 `insertItem(index, widget, text)`，索引越界它落到的是队尾。

## 切换当前展开的面板

您在代码里切页面用的是 `setCurrentIndex(i)`，和用户点标题是同一个的效果，指定的页展开，其余的收起：

```cpp
toolbox->setCurrentIndex(0);
int cur = toolbox->currentIndex();
```

切换的时候发出 `currentChanged(int index)`，参数是新展开页的索引。您要在页面展开时刷新自己的数据，就连上它好了：

```cpp
connect(toolbox, &QToolBox::currentChanged,
        this, [this](int index) {
    if (index >= 0)
        refreshPage(index);
});
```

## 禁用一块面板

您想让某块面板暂时点不开，用的是 `setItemEnabled(i, false)`，标题变灰了，点击的效果是没有：

```cpp
toolbox->setItemText(3, "高级选项（专业版）");
toolbox->setItemEnabled(3, isPro);
```

`isItemEnabled(i)` 帮您读回启用状态。禁用的页标题还在列表里，用户看得见它的标题，但进不去它的内容，做功能分级的界面时您常用到它。

## 改标题的文字、图标和提示

页面上了架之后标题还想改的话，三个函数各管一样的东西，您照着用：

```cpp
toolbox->setItemText(1, "文字工具");
toolbox->setItemIcon(1, QIcon::fromTheme("draw-text"));
toolbox->setItemToolTip(1, "文本编辑相关的工具");
```

您改完立即生效，标题栏上的显示跟着换。

## 移除面板

`removeItem(i)` 帮您把页面从工具箱里撤下来，页面本体没有删的，您要释放的话就自己 delete：

```cpp
QWidget *removed = toolbox->widget(1);
toolbox->removeItem(1);
delete removed;
```

`count()` 帮您数页数，`widget(i)` 返回某页的指针，`indexOf(widget)` 返回某页的索引，三个常配合着用的。

| 函数 | 干什么 | 效果 |
| --- | --- | --- |
| `addItem` / `insertItem` | 加一块页面 | 返回新页的索引，头一页自动展开 |
| `setCurrentIndex` | 切换当前页 | 指定页展开，发出 `currentChanged` |
| `setItemEnabled` | 启用或禁用一块面板 | 禁用后标题变灰，当前页被禁会自动跳到别的可用页 |
| `setItemText` / `setItemIcon` / `setItemToolTip` | 改标题的文字、图标、悬浮提示 | 立即生效 |
| `removeItem` | 撤下一块面板 | 页面不删，控件留在工具箱名下，释放归您 |

## 另见

- [手册：QToolBox](/beginner/03-qtwidgets/43-qtoolbox)，点当前页的标题为什么没有信号、禁用当前页时接盘的怎么挑、removeItem 之后控件归谁。
- [文档：QToolBox（Qt 6）](https://doc.qt.io/qt-6/qtoolbox.html)。
