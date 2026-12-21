---
title: "QMainWindow：中央控件、停靠面板和布局状态"
description: "换中央控件时旧件去了哪，菜单栏和状态栏为什么懒创建，停靠区域的角落归谁，右键菜单里的显隐开关是谁造的，布局状态怎么存怎么取。行为对照 Qt 6.9.1 源码。"
classes:
  - QMainWindow
  - QDockWidget
  - QMenuBar
  - QStatusBar
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMainWindow：中央控件、停靠面板和布局状态

QMainWindow 管的是主窗口的骨架，菜单栏、工具栏、停靠面板和状态栏的位置与协作都归它安排。只要一块内容区的场合，您用 QWidget 就够了，模态对话框的事归 QDialog，而应用的主窗口要这几块区域同时在场，那就是 QMainWindow 的活。

搭一个最小的骨架您只要几行，中央控件、菜单、工具栏和状态栏就都齐了：

```cpp
#include <QMainWindow>
#include <QPlainTextEdit>

auto *editor = new QPlainTextEdit;
setCentralWidget(editor);
menuBar()->addMenu("文件(&F)")->addAction("退出(&Q)",
    this, &QMainWindow::close);
addToolBar("文件")->addAction("新建(&N)");
statusBar()->showMessage("就绪", 3000);
```

## 换中央控件时，旧件被藏起来排队销毁

您调了第二次 `setCentralWidget()`，旧的那块内容并没有当场消失，它走的路是隐藏加延迟删除。您换进新件以前，旧件被 `hide()` 藏了起来，又被 `deleteLater()` 排进了事件循环的销毁队列（`qmainwindow.cpp:594–602`），控制权一回到事件循环它就没了。文档里说的删除指的是结局，机制上是延迟的，中间没有任何公开的接口能把旧件从队列里救出来。

想留着旧件以后切回来的话，`takeCentralWidget()` 是唯一的路（`qmainwindow.cpp:611–620`），它做的是 `setParent(nullptr)`，把所有权交还给您，指针原样返回给您。顺序上是有讲究的，您得在换新件以前把旧件取走，晚了它就进了销毁的队列。

两种写法您按需选。临时换一块显示的界面、以后还要旧件的，就 `takeCentralWidget()` 收好了指针。真不要了就直接换，旧件就交给了 Qt 清理，那根指针您别再碰。

## 菜单栏和状态栏都是懒创建的

`menuBar()` 和 `statusBar()` 在您头一次调用的时候，Qt 这时才 new 出了栏，把它挂到了窗口上，以后的调用返回的都是同一个对象。示例里随手写 `statusBar()->showMessage(...)` 是安全的，状态栏就在那时生了出来。

这个脾气是有后果的，您把栏隐藏了再调取值的函数，栏自己是不会回来的，返回的还是隐藏着的栏。全屏切换里想恢复菜单栏和状态栏的话，您得自己记着 `show()`，本页配套的进阶工程就是这么做的。

## 四个停靠区，四只角，角落归谁由 setCorner 说了算

`addDockWidget()` 进门的第一件事是校验区域参数，`checkDockWidgetArea()` 验不过就打回（`qmainwindow.cpp:1026–1045`、`qmainwindow.cpp:933`）。上下两区的取向是横的，左右两区是竖的，部件要是在布局里已经有了，就会被摘了出来重新放好，区域真变了的话才发 `dockLocationChanged`。您调它的时候区域给错了，毛病您当场就能看见。

左右两区与上下两区在窗口的四只角上重叠，重叠的地带归谁，`setCorner()` 用一张 switch 表裁定合法的组合（`qmainwindow.cpp:629–651`），左上角认的是上区或左区，下面的两角是对称的，不合法的组合它 `qWarning` 拒收，不替您猜。默认的归属在布局的构造里定好（`qdockarealayout.cpp:2382–2385`），上面的两只角给上区，下面的两只角给下区。您想让左上角改归左区的话，一句 `setCorner(Qt::TopLeftCorner, Qt::LeftDockWidgetArea)` 就换了主人。

多只停靠面板叠着放的话，`tabifyDockWidget()` 把第二只叠成第一只的标签页，它的实现只有一行，转给了私有的布局（`qmainwindow.cpp:1110–1113`），您再配一句 `raise()`，默认亮出的面板就定了。

## 右键菜单里的显隐开关是白送的

您右键点在主窗口的空处，弹出的菜单里列着每只停靠面板和工具栏的开关。这些动作不是您写的，`contextMenuEvent` 从点击处的子部件向上找，只认 parent 是自己的 QMenuBar、QDockWidget、QToolBar 三类，鼠标落在停靠面板的内容区里的话则整个忽略（`qmainwindow.cpp:1387–1437`）。命中了以后调 `createPopupMenu()`，`findChildren` 把停靠面板都捞了出来，逐个地 `addAction(toggleViewAction())`，工具栏也是同样的待遇，中间隔了一道分隔线（`qmainwindow.cpp:1456–1500`），窗口里一只可显隐的部件都没有的时候返回 nullptr。

每只 QDockWidget 出生的时候就自带了自己的开关（`qdockwidget.cpp:622–627`），它是可勾选的 QAction，文字取的是窗口的标题。部件显示和隐藏的时候，勾选态就自动跟着走了（`qdockwidget.cpp:1653`、`qdockwidget.cpp:1658`），所以您把 `toggleViewAction()` 挂进自己的视图菜单，显隐和勾选永远是一致的，一行同步的逻辑都不用写。

想要自己的右键菜单的话，您重写 `createPopupMenu()` 返回新造的 QMenu 就行，所有权就归了调用方。

## saveState 认部件靠 objectName

窗口的几何用 QWidget 的 `saveGeometry()` / `restoreGeometry()` 一对存取，工具栏和停靠面板的布局则走 `saveState()` / `restoreState()`。`saveState()` 开了一只 QDataStream，流版本固定在了 Qt_5_0，写入版本标记和您给的 version 号，剩下的序列化全交给私有的布局（`qmainwindow.cpp:1206–1214`）。

认部件的钥匙是 `objectName`，这个名字得您亲自安排。文档叮嘱过它要每只工具栏和每只停靠面板各有一个唯一的名字（`qmainwindow.cpp:1192–1194`），重名的部件恢复时会互相覆盖。`restoreState()` 进门的第一件事是验货，数组为空、标记或版本号对不上的时候都返回 false（`qmainwindow.cpp:1233–1250`），此时的布局原样不动，不存在恢复了一半的中间态。晚创建的停靠面板也不怕，`restoreDockWidget()` 会给它补上保存过的状态（`qmainwindow.cpp:1055–1058`）。

调用顺序您要守住，布局的恢复得放在所有 `addToolBar()` 和 `addDockWidget()` 的后面，保存和恢复配同一组的 QSettings 键，两只面板的名字出厂就不同，这个习惯是值得养成的。

## 停靠开关只管以后落下的部件

`DockOption` 一共提供了六个可选的值，它们是动画、嵌套、叠放、强制叠放、竖排标签和整组的拖动（`qmainwindow.h:47–52`），`setDockOptions()` 一行转给了私有的布局（`qmainwindow.cpp:395–399`）。文档写明了时机的限制，这些开关只管的是停靠面板往哪儿落，不重排已经落好的面板，所以除了动画和竖排标签随时能改，其余的您要在加面板以前设好（`qmainwindow.cpp:388–392`）。`setDockNestingEnabled()` 是嵌套开关的别名，内部改的就是同一个位（`qmainwindow.cpp:896–906`）。

您发现嵌套和叠放设了不生效的话，头一个该查的就是调用的顺序，开关写在了加面板的后面。

## sizeHint 不在 QMainWindow 自己手里

QMainWindow 自己是不重写 `sizeHint()` 的，窗口的建议尺寸出自私有的布局：布局状态的建议值，加上状态栏的高度，宽度取的是两者的较大（`qmainwindowlayout.cpp:2372–2381`），最小尺寸是同款的算法（`qmainwindowlayout.cpp:2383–2393`）。您 resize 主窗口时的底线，其实是布局里所有停靠面板与状态栏商量出来的，停靠面板里塞了要求很高的控件，整个窗口的最小尺寸就会跟着变大。

## 跑一跑配套的工程

入门工程是笔者搭的一只文本编辑器主窗口，中央放的是编辑区，左右各挂了一块停靠面板，底部还有输出的面板，菜单栏里的视图菜单挂着每只面板的显隐开关。

```bash
cmake -S src/examples/beginner/03-qtwidgets/55-qmainwindow-beginner -B build/qmainwindow-beginner
cmake --build build/qmainwindow-beginner
./build/qmainwindow-beginner/55-qmainwindow-beginner
```

这是 GUI 的程序，终端里是没有输出的，您动手能看到的东西是这样的。窗口的左边和右边各有一组标签页，点了标签就能切换面板。状态栏的左边出一条“就绪”的临时消息，几秒后消失了，右边永久显示的是光标位置和字符数，光标一动它就跟着更新了。视图菜单里勾掉了“属性”，右边的面板就收起了，菜单项的勾选态跟着变。关闭窗口再启动的话，窗口的大小、位置和面板的停靠状态都回到了您上次的摆法，因为这些进了 QSettings。

进阶工程演示的是多显示器和全屏的切换，笔者在这里放了三个实验。

```bash
cmake -S src/examples/advanced/03-qtwidgets/55-qmainwindow-advanced -B build/qmainwindow-advanced
cmake --build build/qmainwindow-advanced
./build/qmainwindow-advanced/55-qmainwindow-advanced
```

您按 F11 进全屏，菜单栏和状态栏一起藏了起来，再按 F11 退回的话，两个部件原样地回来了，窗口的大小也没变。View 菜单里的 Move to Screen 子菜单列着您机器上的每块屏幕，点一项窗口就挪过去了，状态栏里的屏幕信息跟着换。双屏的读者可以看到热插拔以后，打开子菜单见到的就是新的屏幕清单。

## 另见

- [速查：QMainWindow](/cheatsheet/03-qtwidgets/55-qmainwindow)，区域入口函数和布局状态存取的速查卡。
- [手册：QDockWidget](/beginner/03-qtwidgets/59-qdockwidget)，可停靠浮动面板的属性和特性。
- [手册：QMenuBar / QMenu / QAction](/beginner/03-qtwidgets/56-qmenubar-menu-action)，菜单系统的分工。
- [手册：QToolBar](/beginner/03-qtwidgets/57-qtoolbar)，工具栏的用法。
- [手册：QStatusBar](/beginner/03-qtwidgets/58-qstatusbar)，临时消息和永久控件。
- [手册：QMainWindow：主窗口的区域划分和区域协作](/beginner/03-qtwidgets/07-main-window-system)，区域协作的整体图景。
- [教程：给阅读器分出正文区、工具区和状态区：QMainWindow](/gui/08-window-commands-dialogs/01-qmainwindow-areas)，四大区域的实战摆放。
- [教程：把常用操作留在 QToolBar，把短时反馈放到 QStatusBar](/gui/08-window-commands-dialogs/04-qtoolbar-and-qstatusbar)，工具栏与状态栏的搭配。
- [教程：QDockWidget 浮动、停靠和工作区恢复](/gui/08-window-commands-dialogs/06-qdockwidget-save-restore)，停靠状态的持久化实战。
- [文档：QMainWindow（Qt 6）](https://doc.qt.io/qt-6/qmainwindow.html)，[QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html)，[QSettings](https://doc.qt.io/qt-6/qsettings.html)。
