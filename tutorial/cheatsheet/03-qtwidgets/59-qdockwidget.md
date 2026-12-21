---
title: "QDockWidget 速查"
description: "QDockWidget 怎么创建、怎么设特性和停靠区、怎么叠成标签组、显隐开关怎么接，笔者按用法逐个讲。"
classes:
  - QDockWidget
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QDockWidget 速查

QDockWidget 是能停靠在主窗口边缘、也能浮成独立小窗的面板，Qt Creator 的项目树和输出窗就是它做的。笔者在本页按用法把它的 API 讲一遍，行为和机制您去手册页看，本页只管怎么写。

## 创建，装内容和交给主窗口

您创建时把标题和父对象传进去，内容是 `setWidget()` 装进面板的，`addDockWidget()` 把它安到了主窗口的某一区：

```cpp
#include <QDockWidget>

auto *dock = new QDockWidget(tr("书签"), this);
dock->setObjectName("bookmark-dock");     // saveState 恢复时认这个名字
dock->setWidget(new QListWidget(dock));
addDockWidget(Qt::LeftDockWidgetArea, dock);
```

区域有左、右、顶、底四个可选的值，您按位或组合它们就行。`setWidget()` 接管了部件的释放，部件的父对象跟着面板走，您不用管它。`setObjectName()` 给面板起的名字是 `saveState()` 恢复布局时的钥匙，您别省这一句。

## 特性开关：setFeatures

用户能对面板做的事，您用 `setFeatures()` 管，三只开关分别是管关闭的 `DockWidgetClosable`、管拖动换位的 `DockWidgetMovable`、管浮出窗口的 `DockWidgetFloatable`，另有一只 `DockWidgetVerticalTitleBar` 是让标题栏竖排的：

```cpp
dock->setFeatures(QDockWidget::DockWidgetMovable
                  | QDockWidget::DockWidgetFloatable);   // 不可关闭的固定面板
```

默认是三只全开的，`NoDockWidgetFeatures` 把全部都关掉了，用户什么操作都做不了。您去掉了 Closable 之后，视图菜单里对应的 `toggleViewAction` 也一起被禁用了（`qdockwidget.cpp:1421`），用户连重新打开的入口都没有，您做固定面板时要想好这一层。

## 停靠区域：setAllowedAreas

您要限制用户拖拽时能把面板停到哪几个区，用的是 `setAllowedAreas()`：

```cpp
dock->setAllowedAreas(Qt::LeftDockWidgetArea | Qt::RightDockWidgetArea);
addDockWidget(Qt::LeftDockWidgetArea, dock);
```

拖到不允许的区域时没有停靠预览，也停不进去的。它拦的只是拖拽，您代码里的 `addDockWidget()` 它拦不住，区域合不合您自己把关。

## 显隐开关：toggleViewAction

`toggleViewAction()` 返回一个现成的 QAction，您勾上它就显示面板，取消了勾选就隐藏面板，状态是自动同步的：

```cpp
auto *viewMenu = menuBar()->addMenu(tr("视图(&V)"));
viewMenu->addAction(dock->toggleViewAction());
```

您想在显隐变化的时候接自己的逻辑，连的信号是 `visibilityChanged(bool)`。面板浮出或停回主窗口的时候发 `topLevelChanged(bool)`，停靠的位置变了发 `dockLocationChanged(Qt::DockWidgetArea)`。

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `topLevelChanged` | 面板浮出窗口或停回主窗口 | `topLevel` |
| `visibilityChanged` | 面板显示或隐藏 | `visible` |
| `dockLocationChanged` | 停靠位置变了，浮出时给 `NoDockWidgetArea` | `area` |
| `featuresChanged` | `setFeatures()` 改了特性 | `features` |
| `allowedAreasChanged` | `setAllowedAreas()` 改了区域 | `areas` |

## 叠成标签组：tabifyDockWidget 和 raise

同一侧放几只面板嫌挤的话，`tabifyDockWidget(first, second)` 把 second 叠进 first 的标签组，您可以连着叠多只，`raise()` 定的是谁在最上面：

```cpp
tabifyDockWidget(fileDock, symbolDock);
tabifyDockWidget(fileDock, bookmarkDock);
fileDock->raise();    // 默认显示文件浏览器
```

两只面板都得 `addDockWidget()` 过了才能叠的，second 叠完就跟着 first 落在同一区了。标签上显示的文字用的是面板的 `windowTitle()`，您改标题，标签就跟着换字了。

## 另见

- [手册：QDockWidget](/beginner/03-qtwidgets/59-qdockwidget)，关掉 Closable 之后视图菜单的联动、allowedAreas 的拦截范围、setFloating 里窗口怎么重开。
- [手册：QMainWindow](/beginner/03-qtwidgets/55-qmainwindow)，主窗口与停靠区的编排接口。
- [文档：QDockWidget（Qt 6）](https://doc.qt.io/qt-6/qdockwidget.html)，[QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html)
