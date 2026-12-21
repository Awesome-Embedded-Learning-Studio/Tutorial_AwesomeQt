---
title: "QMainWindow：主窗口的区域划分和区域协作"
description: "给 QMainWindow 自己配布局为什么被拦下，menuBar() 和 statusBar() 什么时候才真正创建，换中央控件时旧控件去了哪，状态栏的临时消息和普通组件怎么互相让位，面板的显示开关由谁维护，停靠区域的限制在哪生效。行为对照 Qt 6.9.1 源码。"
classes:
  - QMainWindow
  - QMenuBar
  - QAction
  - QToolBar
  - QStatusBar
  - QDockWidget
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMainWindow：主窗口的区域划分和区域协作

QMainWindow 管的是一扇应用主窗口里的区域划分，菜单栏、工具栏、停靠面板和状态栏各占您常见的那一圈，中间剩下的整块归中央控件。您做一两个控件的小工具，QWidget 是够用的。真的要摆出菜单、工具栏和侧边面板的时候，您就该换它上场，区域之间的协作它也替您做了。

咱们从一段最常用的骨架看起，您照着它就能摆出一个带菜单、工具栏和状态栏的主窗口：

```cpp
class MainWindow : public QMainWindow {
    Q_OBJECT
public:
    MainWindow(QWidget *parent = nullptr) : QMainWindow(parent) {
        auto *editor = new QTextEdit(this);
        setCentralWidget(editor);              // 中央控件，必须设
        QMenu *fileMenu = menuBar()->addMenu("文件(&F)");
        QAction *openAct = fileMenu->addAction("打开(&O)");
        openAct->setShortcut(QKeySequence::Open);
        connect(openAct, &QAction::triggered, this, &MainWindow::openFile);
        addToolBar("主工具栏")->addAction(openAct);  // 菜单和工具栏共用一个动作
        statusBar()->showMessage("就绪", 3000);
    }
};
```

## 给 QMainWindow 自己配布局，运行时会被拦下

您习惯给 QWidget 配一个 QVBoxLayout，到了 QMainWindow 里顺手也写了 `setLayout(new QVBoxLayout(this))`，运行时您的终端会出一条警告，您的布局没有生效。QMainWindow 生下来就自带一份内部的布局，菜单栏、工具栏、停靠面板和中央控件的位置全由它管（`qmainwindow.cpp:52`），普通控件的 `setLayout()` 见到已有的布局就把咱们的新布局拒收，发出警告还把它从窗口上摘了下来（`qlayout.cpp:84–96`）。

内容的布局您要配在中央控件自己身上，比如给 QTextEdit 外面套一层带侧栏的 QWidget，窗口架子上的事留给 QMainWindow。

## menuBar() 和 statusBar() 都是第一次调用才真正创建

您看上面那段骨架，您的构造函数里没有 new 过 QMenuBar 和 QStatusBar，菜单和状态栏却都出来了。两个访问函数都是懒创建的：`menuBar()` 在内部布局里找不到菜单栏的时候，就 new 一个新的再挂上去（`qmainwindow.cpp:463–471`），`statusBar()` 也是一样的，找不到就 new 一个新的 QStatusBar 再调 `setStatusBar()`（`qmainwindow.cpp:545–554`）。

随手调有随手的好处，代价是您想不显示状态栏的时候，只要您没调过 `statusBar()`，它就不会在您的窗口里出现。真的调过了又想去掉，您得用 `setStatusBar(nullptr)`，它会把控件隐藏并安排了删除。

## setCentralWidget 换控件时，把旧的中央控件删了

中央控件占的是其余区域剩下的全部空间，您必须设一个，不设的话中间就是一块空白。要看的一个行为是换的时候：`setCentralWidget()` 发现里面已有中央控件，就把旧的那个 `hide()` 再 `deleteLater()`（`qmainwindow.cpp:594–602`）。

也就是说您在一个编辑器里切换视图、把 QTextEdit 换成 QTableView 的时候，不需要也不能自己去 delete 旧的指针，Qt 已经替咱们安排了延迟删除。旧指针在延迟删除落地之前还活着，但您不该再拿它做任何事，换完就把旧的引用丢掉。

## showMessage 显示期间，addWidget 进状态栏的组件被藏起来

状态栏的左边给临时消息，右边给您想常驻的组件，咱们常说的两套 API 分别是 `addWidget()` 和 `addPermanentWidget()`。这里的机关在临时消息显示的几秒钟里：您用 `showMessage("已保存", 3000)` 发出一条消息，`addWidget()` 放进去的组件（光标位置标签等）会被整个藏起来，消息超时消失了它们才回得来。隐藏是 `hideOrShow()` 做的，它把临时消息前面的非永久组件逐个藏掉（`qstatusbar.cpp:556–575`），`showMessage()` 则是给超时挂了一个 QTimer，到点了 Qt 就会去调 `clearMessage()`（`qstatusbar.cpp:490–507`）。

`addPermanentWidget()` 放的组件不受影响，因为 `hideOrShow()` 的循环走到头一个永久项就停了，永久项是一直显示的。您想让行号在状态提示闪现的几秒里也不消失，您把它加成永久组件就行了。

## 面板的显示和隐藏，toggleViewAction 替您记着

停靠面板的可见性一变，视图菜单里的勾选状态也得跟着变，这件事 Qt 替您做了。每个 QDockWidget 生下来就自带一个 checkable 的 QAction，它的文本取自面板标题，触发时切换面板的显示（`qdockwidget.cpp:622–629`）。面板收到 Hide 事件时它被设成了未勾选，收到 Show 事件时又被设成了勾选（`qdockwidget.cpp:1649–1658`）。

您只要写 `viewMenu->addAction(dock->toggleViewAction())` 一句，菜单勾选和面板可见就是同步的，信号都不用您自己连。还有一个细节：面板的 features 里去掉 `DockWidgetClosable` 的时候，Qt 就会把该动作禁用了（`qdockwidget.cpp:1422`），菜单里那一项就变成了灰的。

## setAllowedAreas 只记一份掩码，拦人发生在拖拽时

您给面板写了 `setAllowedAreas(Qt::LeftDockWidgetArea | Qt::RightDockWidgetArea)`，想限制它只能停靠在左右的两侧。该函数本身做的事很轻，把掩码和 `DockWidgetArea_Mask` 求一下与就存了起来，再发出了一个 `allowedAreasChanged` 信号（`qdockwidget.cpp:1530–1537`）。真正的拦截发生在用户拖拽的过程中，拖到了不允许的区域时 Qt 就不给您吸附过去。

`QMainWindow::addDockWidget()` 是程序里直接安放面板的入口，它发现面板原来在另一个区域、这次换了地方，就给面板发了 `dockLocationChanged`（`qmainwindow.cpp:1026–1044`）。您要在停靠位置变化时保存布局，您就得连上该信号。

## 工具栏能不能拖，默认值出自样式

`setMovable()` 不写的话，工具栏多半也是能拖的，因为 QToolBar 初始化时问样式要 `SH_ToolBar_Movable` 的提示，照着它设了 movable（`qtoolbar.cpp:63`）。您想固定工具栏、不许用户拖走它，显式写一句 `setMovable(false)` 就够了。想让某几个工具栏固定、其余的能拖，您就逐个写。

## 跑一跑配套的工程

咱们跑的入门示例是一个简易文本编辑器，它的菜单栏、工具栏、状态栏和两个停靠面板都齐了，窗口的左侧是文件浏览器，右侧是您的文件信息面板，中间是咱们摆的 QTextEdit。

```bash
cmake -S src/examples/beginner/03-qtwidgets/07-main-window-system-beginner -B build/07-main-window-system-beginner
cmake --build build/07-main-window-system-beginner
./build/07-main-window-system-beginner/07-main-window-system-beginner
```

它是您双击就能跑起来的 GUI 程序，您的终端里看不到任何输出，您操作之后会看到这些：

- 启动时状态栏左边闪了一条“就绪 — 开始输入文本吧”，三秒后消失。消失之前，右边“字符数”之外的普通标签暂时看不到，这就是临时消息藏起普通组件的表现。
- 您在编辑区里移动光标，左侧的“行 x, 列 y”实时更新，右侧的字符数跟着您的输入变化。
- 视图菜单里有两项勾选，对应了两个停靠面板，勾掉一项面板就收起来，再勾上就回来，勾选状态和面板的可见始终一致。
- 您拖工具栏能挪到窗口的其余边缘，也能拖成了浮动的小窗口。拖文件浏览器面板时，它只肯吸附到左右的两侧。
- 改了内容就点窗口的关闭按钮，会弹出一个带“保存”“放弃”“取消”的确认框，这就是重写了 `closeEvent()` 的效果。

## 另见

- [速查：QMainWindow](/cheatsheet/03-qtwidgets/07-main-window-system)，主窗口各区域 API 的速查卡。
- [手册：QMainWindow：主窗口完整配置](/beginner/03-qtwidgets/55-qmainwindow)，这个类各区域配置的总览。
- [手册：QMenuBar / QMenu / QAction：菜单系统](/beginner/03-qtwidgets/56-qmenubar-menu-action)，菜单怎么搭。
- [手册：QToolBar：工具栏](/beginner/03-qtwidgets/57-qtoolbar)，工具栏的按钮和控件。
- [手册：QStatusBar：状态栏](/beginner/03-qtwidgets/58-qstatusbar)，临时消息和永久组件。
- [手册：QDockWidget：可停靠浮动面板](/beginner/03-qtwidgets/59-qdockwidget)，面板的停靠、浮动和保存。
- [教程：给阅读器分出正文区、工具区和状态区：QMainWindow](/gui/08-window-commands-dialogs/01-qmainwindow-areas)，五大区域在一个阅读器里的实际摆法。
- [教程：菜单、工具栏和快捷键共用一条 QAction 命令](/gui/08-window-commands-dialogs/02-qaction-shared-commands)，一个动作多处复用。
- [教程：把常用操作留在 QToolBar，把短时反馈放到 QStatusBar](/gui/08-window-commands-dialogs/04-qtoolbar-and-qstatusbar)，工具栏和状态栏的分工。
- [教程：QDockWidget 浮动、停靠和工作区恢复](/gui/08-window-commands-dialogs/06-qdockwidget-save-restore)，面板布局的保存与恢复。
- [文档：QMainWindow（Qt 6）](https://doc.qt.io/qt-6/qmainwindow.html)，[QMenuBar](https://doc.qt.io/qt-6/qmenubar.html)，[QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)，[QStatusBar](https://doc.qt.io/qt-6/qstatusbar.html)，[QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html)。
