---
title: "QMainWindow 速查"
description: "QMainWindow 怎么摆出菜单栏、工具栏、状态栏和停靠面板，怎么换中央控件，怎么把面板的显示开关挂进菜单，笔者按用法逐个讲。"
classes:
  - QMainWindow
  - QMenuBar
  - QAction
  - QToolBar
  - QStatusBar
  - QDockWidget
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMainWindow 速查

QMainWindow 是桌面应用主窗口的骨架，菜单栏、工具栏、状态栏、停靠面板和中央控件各占您常见的那一块，笔者在本页按区域把常用的写法过一遍。每个区域的表现为什么会那样，笔者都放在手册页里了，本页只讲怎么用。

## 创建主窗口，连同菜单栏

```cpp
#include <QMainWindow>
#include <QMenuBar>

auto *window = new QMainWindow;
auto *editor = new QTextEdit(window);
window->setCentralWidget(editor);              // 中央控件，必须设
QAction *openAct =
    window->menuBar()->addMenu("文件(&F)")->addAction("打开(&O)");
openAct->setShortcut(QKeySequence::Open);
```

`menuBar()` 第一次调用时替您把菜单栏建好，返回的就是它。`setCentralWidget()` 设中间的内容区，您不设的话中间就是空白的。括号里的 `&F` 是快捷键标记，用户按了 Alt+F 就能拉开文件菜单。

## 加工具栏，复用菜单里的动作

```cpp
#include <QToolBar>

QToolBar *toolBar = window->addToolBar("主工具栏");
toolBar->addAction(openAct);                   // 和菜单共用同一个动作
toolBar->addSeparator();                       // 分隔线
auto *searchEdit = new QLineEdit;              // 也能放普通控件
toolBar->addWidget(searchEdit);
```

笔者常用的 `addToolBar()` 建一个工具栏并把它返回给您，同一个 QAction 加了进去之后，用户点菜单或点工具栏按钮触发的就是同一份逻辑。`addWidget()` 把任意的控件嵌进工具栏，它会跟着工具栏一起挪的。

## 状态栏：临时消息和永久组件

```cpp
#include <QStatusBar>

QStatusBar *bar = window->statusBar();
bar->showMessage("已保存", 3000);              // 临时消息，3 秒后消失
auto *posLabel = new QLabel("行 1, 列 1");
bar->addWidget(posLabel);                      // 临时消息显示期间被藏起
auto *countLabel = new QLabel("字符数: 0");
bar->addPermanentWidget(countLabel);           // 永远显示
```

`showMessage()` 的第二个参数是毫秒，超时后消息就自动消失了，您不传的话消息一直在，您得手动调 `clearMessage()`。您想一直可见的信息，加到 `addPermanentWidget()` 里就好了。

## 加停靠面板，把显示开关挂进菜单

```cpp
#include <QDockWidget>

auto *dock = new QDockWidget("文件浏览器", window);
dock->setAllowedAreas(Qt::LeftDockWidgetArea | Qt::RightDockWidgetArea);
dock->setWidget(new QTreeWidget);
window->addDockWidget(Qt::LeftDockWidgetArea, dock);

auto *viewMenu = window->menuBar()->addMenu("视图(&V)");
viewMenu->addAction(dock->toggleViewAction()); // 勾选与面板可见同步
```

`setAllowedAreas()` 限制的是面板能吸附的边缘，您不写就是四面都允许的。`addDockWidget()` 的头一个参数定了初始的位置。`toggleViewAction()` 是面板自带的勾选动作，您把它加进菜单，就有了显示和隐藏的开关，信号都不用您自己连。

## 常用 API 速览

| API | 干什么 |
| --- | --- |
| `setCentralWidget(w)` | 设中央控件，换控件时旧的被删除 |
| `menuBar()` | 取菜单栏，没有就建 |
| `addToolBar(title)` | 建工具栏并返回 |
| `statusBar()` | 取状态栏，没有就建 |
| `showMessage(text, ms)` | 状态栏临时消息，超时自动消失 |
| `addDockWidget(area, dock)` | 把面板安到指定的边缘 |
| `tabifyDockWidget(a, b)` | 两个面板叠成标签页 |

## 另见

- [手册：QMainWindow：主窗口的区域划分和区域协作](/beginner/03-qtwidgets/07-main-window-system)，setLayout 为什么被拦、临时消息和普通组件怎么互相让位。
- [手册：QDockWidget：可停靠浮动面板](/beginner/03-qtwidgets/59-qdockwidget)，面板的停靠、浮动和保存。
- [文档：QMainWindow（Qt 6）](https://doc.qt.io/qt-6/qmainwindow.html)，[QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html)。
