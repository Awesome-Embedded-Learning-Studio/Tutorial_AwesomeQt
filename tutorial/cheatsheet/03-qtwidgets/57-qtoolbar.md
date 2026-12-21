---
title: "QToolBar 速查"
description: "QToolBar 怎么创建、怎么放 action 和自定义控件、怎么管停靠和外观，笔者按用法逐个讲。"
classes:
  - QToolBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QToolBar 速查

QToolBar 是 QMainWindow 上的工具栏，您把高频操作摆成一排按钮，用户一击就够到了。笔者在本页按用法把它的 API 讲一遍，它的行为为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同最常改的几个属性

在 QMainWindow 里一句 `addToolBar()` 就创建好了，名字您要起，保存窗口状态时认的就是它：

```cpp
#include <QToolBar>

auto *bar = addToolBar("常用");
bar->setObjectName("mainBar");
bar->setIconSize(QSize(20, 20));
bar->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
```

`setIconSize` 定的是整条工具栏的图标尺寸，`setToolButtonStyle` 定的是图标和文字的摆法，四个取值您按密度挑：`ToolButtonIconOnly` 只显图标的，`ToolButtonTextOnly` 只显文字的，`ToolButtonTextBesideIcon` 的文字在右侧，`ToolButtonTextUnderIcon` 的文字在下方。

## 放 action，分隔线分组

`addAction` 把一条 QAction 以按钮的形式摆上去，同一个 action 您也能挂进菜单，两处的状态是自动同步的。`addSeparator` 插的是一条分隔线，帮您把相关的按钮分成组：

```cpp
auto *newAction = new QAction(QIcon::fromTheme("document-new"), "新建", this);
bar->addAction(newAction);
bar->addSeparator();
bar->addAction(undoAction);
```

想统一监听整条工具栏的点击，您连 `actionTriggered` 一个信号就够了。您要拿某条 action 背后的按钮，`widgetForAction()` 直接给您指针。

## 塞自定义控件：addWidget

下拉框、输入框这类非按钮的控件走的是 `addWidget()`，它返回一只包装用的 QWidgetAction，您拿这个返回值就能撤下它：

```cpp
auto *combo = new QComboBox;
combo->addItems({"10", "12", "14"});
bar->addWidget(combo);
```

塞进来的控件外观全归您自己设，`toolButtonStyle` 是管不到它的。显隐要走 action 的 `setVisible()`，您直接对控件调 `hide()` 是躲不掉的。

## 停靠行为：movable、floatable 和 allowedAreas

三个属性各管一段的，咱们按需求挑着设：

```cpp
bar->setMovable(false);                                   // 整条固定，不许拖
bar->setFloatable(false);                                 // 能换边停靠，浮不出窗口
bar->setAllowedAreas(Qt::LeftToolBarArea | Qt::RightToolBarArea); // 只许停两侧
```

初始的停靠位置由 `addToolBar(Qt::LeftToolBarArea, bar)` 这样的重载指定，您不指定的话它停在顶部。`movable(false)` 是最严的一档，浮动和换边都停了。

## 从主窗口摘下和加回

`removeToolBar()` 做的是把工具栏从布局摘出来，对象是不销毁的。加回来之后它是藏着的，您要补一句 `show()`：

```cpp
removeToolBar(bar);
// 之后想让它回来
addToolBar(bar);
bar->show();
```

## 用户开关工具栏：toggleViewAction

每条工具栏出生就带一只显隐的开关，您把它加进菜单，用户勾上勾下就能开关工具栏了：

```cpp
auto *viewMenu = menuBar()->addMenu("视图(&V)");
viewMenu->addAction(bar->toggleViewAction());
```

开关的文字跟着工具栏的标题走，您不用再另写一份。

## 常用函数速览

| 函数 | 作用 |
| --- | --- |
| `addAction(QAction *)` | 把 action 摆成按钮，返回值可用来插位或移除 |
| `addWidget(QWidget *)` | 塞自定义控件，返回包装它的 QWidgetAction |
| `addSeparator()` | 插一条随取向转的分隔线 |
| `insertAction(before, action)` | 在指定位置插入 |
| `setIconSize(QSize)` | 整条的图标尺寸 |
| `setToolButtonStyle(...)` | 图标与文字的摆法 |
| `setMovable(bool)` / `setFloatable(bool)` | 拖动与浮出的开关 |
| `setAllowedAreas(...)` | 收窄允许停靠的区域 |
| `toggleViewAction()` | 取出生自带的显隐开关 |
| `widgetForAction(QAction *)` | 拿 action 背后的按钮指针 |

## 另见

- [手册：QToolBar](/beginner/03-qtwidgets/57-qtoolbar)，溢出箭头的两种工作方式、addWidget 控件的显隐和归属、主窗口的样式广播。
- [文档：QToolBar（Qt 6）](https://doc.qt.io/qt-6/qtoolbar.html)，[QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html)。
