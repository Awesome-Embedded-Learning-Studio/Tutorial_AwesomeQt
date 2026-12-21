---
title: "QMainWindow 速查"
description: "QMainWindow 怎么搭中央控件、菜单栏、工具栏、状态栏和停靠面板，布局状态怎么存取，笔者按用法逐个讲。"
classes:
  - QMainWindow
  - QDockWidget
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMainWindow 速查

QMainWindow 是桌面应用主窗口的骨架，四块区域各有自己的入口函数。笔者在本页按用法把常用的 API 讲一遍，它的表现为什么会这样、哪一步会出事，都放在了手册页里，本页您只看怎么用。

## 创建，连同中央控件和四块区域

您要包含的头文件是 `<QMainWindow>`，CMake 链接的是 `Qt6::Widgets`。中央控件占了其中的一块，菜单栏、工具栏、状态栏各有自己的入口，您照下面的样子搭：

```cpp
#include <QMainWindow>
#include <QPlainTextEdit>

auto *editor = new QPlainTextEdit;
setCentralWidget(editor);
menuBar()->addMenu("文件(&F)");
addToolBar("文件");
statusBar()->showMessage("就绪", 3000);
```

`menuBar()` 和 `statusBar()` 都是懒创建的，您头一次调用的时候才生出来，以后的调用返回的是同一只。中央控件您只能放一个，再调 `setCentralWidget()` 的话旧件就被销毁了，要留着旧件的话就用 `takeCentralWidget()` 把指针取回来。

## 停靠面板：addDockWidget 和 tabifyDockWidget

停靠面板您自己 new，给它设好了内容再交给主窗口，初始的位置由区域参数定：

```cpp
auto *outlineDock = new QDockWidget("大纲", this);
outlineDock->setObjectName("outlineDock");
outlineDock->setWidget(new QTreeView);
addDockWidget(Qt::LeftDockWidgetArea, outlineDock);

auto *propsDock = new QDockWidget("属性", this);
propsDock->setObjectName("propsDock");
propsDock->setWidget(new QTreeView);
addDockWidget(Qt::LeftDockWidgetArea, propsDock);
tabifyDockWidget(outlineDock, propsDock);
outlineDock->raise();  // 默认亮出大纲
```

`tabifyDockWidget()` 把第二只叠成第一只的标签页，您配一句 `raise()` 就定了默认亮出的面板。四只角的归属可以用 `setCorner()` 改，比如您想把左上角划给左区的话，写 `setCorner(Qt::TopLeftCorner, Qt::LeftDockWidgetArea)` 就成了。

## 布局状态存取：saveState 和 restoreState

窗口的几何用 `saveGeometry()` / `restoreGeometry()`，工具栏和停靠面板的布局用 `saveState()` / `restoreState()`，两边您通常配着 QSettings 一起用：

```cpp
void MainWindow::closeEvent(QCloseEvent *event) {
    QSettings settings("MyCompany", "MyApp");
    settings.setValue("geometry", saveGeometry());
    settings.setValue("windowState", saveState());
    QMainWindow::closeEvent(event);
}

QSettings settings("MyCompany", "MyApp");
if (settings.contains("windowState"))
    restoreState(settings.value("windowState").toByteArray());
```

每只工具栏和每只停靠面板都要有唯一的 `objectName`，恢复的时候认部件靠的就是它。恢复要写在所有 `addToolBar()` 和 `addDockWidget()` 的后面，您写早了面板还没落座。

## 显隐开关：toggleViewAction

每只 QDockWidget 出生自带一只可勾选的 QAction，您把它挂进视图菜单，勾选和显隐就永远同步了：

```cpp
viewMenu->addAction(outlineDock->toggleViewAction());
```

您右键点主窗口的空处，Qt 拼菜单用的也是同一批开关，重写 `createPopupMenu()` 的话就能换成自己的。

## 另见

- [手册：QMainWindow](/beginner/03-qtwidgets/55-qmainwindow)，换中央控件时旧件的去向、停靠角落的归属、布局状态存取的机制。
- [文档：QMainWindow（Qt 6）](https://doc.qt.io/qt-6/qmainwindow.html)，[QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html)。
