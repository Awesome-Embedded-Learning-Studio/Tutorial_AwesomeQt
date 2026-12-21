---
title: "QDockWidget：停靠、浮动和特性开关"
description: "关掉 Closable 之后视图菜单里会发生什么，allowedAreas 拦拖拽拦不住代码，setWidget 对旧部件做了什么，setFloating 里窗口怎么重开，restoreState 靠什么认面板。行为对照 Qt 6.9.1 源码。"
classes:
  - QDockWidget
  - QMainWindow
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QDockWidget：停靠、浮动和特性开关

QDockWidget 管的是能拖、能浮、能关的面板，您在 Qt Creator 里见到的项目树和输出窗，都是它摆出来的。编排的活归 QMainWindow，`addDockWidget()`、`tabifyDockWidget()` 和 `saveState()` 这些接口都在它的手里，面板自己只管装内容的事，管住自己的特性。咱们在本页把几处容易出意外的地方顺着走一遍。

创建它您只要几行，父对象写成主窗口了，显示和释放就都归它管了：

```cpp
auto *dock = new QDockWidget(tr("书签"), this);
dock->setObjectName("bookmark-dock");   // saveState 恢复时认这个名字
dock->setWidget(new QListWidget(dock));
dock->setAllowedAreas(Qt::LeftDockWidgetArea | Qt::RightDockWidgetArea);
addDockWidget(Qt::LeftDockWidgetArea, dock);
menuBar()->addMenu(tr("视图(&V)"))->addAction(dock->toggleViewAction());
```

特性的默认值是 Closable、Movable、Floatable 三只全开的（`qdockwidget_p.h:83–85`），允许停靠的区域默认是四个边缘都行（`qdockwidget_p.h:86`），您什么都不设，它就已经能到处停了。

## 关掉 Closable，视图菜单的开关跟着灰掉

您想做一个固定面板，就把 `DockWidgetClosable` 从 `setFeatures()` 的参数里去掉了。标题栏上的关闭按钮跟着消失，可用户从界面的“视图”菜单里点显隐开关的时候，面板还是被藏了起来，您要是不知道两处行为的来历，多半会以为程序出了毛病。

咱们到 `setFeatures()` 里看出处（`qdockwidget.cpp:1421`）：

```cpp
d->toggleViewAction->setEnabled((d->features & DockWidgetClosable) == DockWidgetClosable);
```

Closable 一不在场的时候，和面板配对的 `toggleViewAction` 就被整条禁用了，菜单里的项点不动。不过它要是在您自己的代码里被直接 `triggered`，`toggleView` 还是会执行的，勾选了调 `show()`，取消了调 `close()`（`qdockwidget.cpp:627–628`、`663–672`）。关闭的事件那边还有一道，没有 Closable 的面板拒收 `closeEvent`，主窗口已经隐藏了才放行，不然应用根本退不出去了（`qdockwidget.cpp:1589–1600`）。

所以做固定面板的时候，两个出口您都不用单独操心。菜单的入口是禁用挡着的，代码里调的 `close()` 会被 `closeEvent` 拒掉，用户从哪里都关不掉您的固定面板了。

## allowedAreas 拦的是拖拽，拦不住 addDockWidget

您给面板设了 `setAllowedAreas(Qt::BottomDockWidgetArea)`，又在代码里写了 `addDockWidget(Qt::TopDockWidgetArea, dock)`，面板还是被安安稳稳放到了顶部，什么警告都不给的。设了区域就该被拦，是咱们想当然的想法，限制只在用户拖拽的时候生效。

拖动的时候，布局拿落点算出了一条插入路径，跟着用 `isAreaAllowed()` 检查路径对应的区域，不允许就把路径清空了，停靠的预览和落位都不发生（`qmainwindowlayout.cpp:3133–3145`）。检查本身就是 `(allowedAreas() & area) == area` 的位运算（`qdockwidget.h:70`）。而您在代码里调用的 `addDockWidget()` 进的是布局的另一个入口，一路都没有碰过区域的检查（`qmainwindowlayout.cpp:1720–1733`）。

所以 `setAllowedAreas()` 管的是用户能把面板拖到哪，您程序里的 `addDockWidget()` 它管不着，区域合不合您的布局，得您自己把关。

## setWidget 换内容，旧部件只藏不删

您调 `setWidget(new QListWidget)` 换掉了旧的内容部件，旧的指针还有效。它的实现只有一行，做的是转给布局的 `setWidgetForRole()`（`qdockwidget.cpp:1394–1398`），布局对旧部件做的是 hide 加 `removeWidget()`，到此为止了（`qdockwidget.cpp:407–413`），部件的本体还挂在对象树上，没有人会销毁它的。

咱们对照 `setCentralWidget()` 看就很清楚了：中央部件被换下的时候是 hide 加 `deleteLater()`，排队销毁的（`qmainwindow.cpp:594–600`）。一家人里各有各的脾气，`setWidget()` 对旧部件是安全的，换下来接着用是没有问题的。您要是不要旧部件了，就得给它找个新的父对象，或者干脆手动释放了它。

## setFloating 一步里窗口整个重开

您把停靠的面板拖出了主窗口，它成了独立的小窗，拖回去又变回了面板。切换的成本比看上去重，`setFloating()` 转给的是私有实现（`qdockwidget.cpp:1459–1463`），真正的活在一个函数里做完了（`qdockwidget.cpp:1183–1247`）。本体 hide 了（1201–1202），算好了窗口旗标（1204–1215），浮动的基底是 `Qt::Tool`，停靠的基底是 `Qt::Widget`，窗口管理器肯画原生装饰就补上标题和关闭按钮的旗标，不肯的话就换 `FramelessWindowHint`，然后 `setWindowFlags()` 重建了平台窗口（1224），摆好了几何再 show 回来（1227–1233）。面板切换时那一瞬的闪动，就是重建的代价。

信号倒是有节制的。`topLevelChanged` 只在浮动状态真变了才发（`qdockwidget.cpp:1235–1236`），同一场里 `dockLocationChanged` 也是跟着发的，回停靠的时候给实际区域，浮出的时候给 `NoDockWidgetArea`（`qdockwidget.cpp:1237–1243`）。浮动中的面板每次 resize 都把几何记进 `undockedGeometry` 了（`qdockwidget.cpp:1725–1728`），您下次把它拔出来，它还能回到老的位置。

## 面板藏起来时，开关和 visibilityChanged 一起动

您在“视图”菜单里取消了勾选，面板藏了，QAction 的勾选状态自己也回去了，您一行同步代码都没写过。同步藏在 `event()` 的两条分支里（`qdockwidget.cpp:1647–1667`）：Hide 来了，开关被置成了未勾选，发出的是 `visibilityChanged(false)`（`qdockwidget.cpp:1652–1655`），Show 来了就反向同步（`qdockwidget.cpp:1657–1667`）。

Show 的分支里多了一道检查，面板的右下角要是落到了屏幕可用区左上角之外，信号照样给的是 false（`qdockwidget.cpp:1666`）。所以 `isVisible()` 为真而 `visibilityChanged` 给了 false 的情形是存在的，面板被挪出屏幕时您就会见到。想让菜单开关永远和面板一致的话，您不用写代码，想在您自己的逻辑里接显隐变化，`visibilityChanged` 就是您的入口。

## restoreState 靠 objectName 认面板

您存了布局，重开程序的时候却恢复不回来，面板各回各的默认位置。`saveState()` 写入每个面板的时候，写的是它的 objectName，名字是空的当场给一条警告（`qdockarealayout.cpp:1862–1867`）。恢复的时候，序列化里读出的名字拿去和窗口里每个面板的 objectName 对，对上了才把位置、尺寸和可见性还给它（`qdockarealayout.cpp:1952–1958`），对不上的变成一个占位记录留着（`qdockarealayout.cpp:1960–1978`）。

所以 objectName 要在创建的时候就设好，也不要在版本之间改它的名字，改了等于把旧布局的钥匙扔了。窗口标题您可以随便改，认面板认的是 objectName，标题只是给人看的。

## tabifyDockWidget 把 second 挪进 first 的区

您想让几只面板叠成一叠标签，`tabifyDockWidget(first, second)` 就把 second 塞进 first 所在的标签组（`qdockarealayout.cpp:3199–3201`）。second 原来停在哪一区是没关系的，它跟着 first 走了，出来的时候还给 second 发一条 `dockLocationChanged`，参数取的是 first 的区域（`qmainwindowlayout.cpp:1746–1753`）。first 要是不在布局里的话，函数就直接返回了，什么都不做（`qdockarealayout.cpp:3195–3197`），所以两个面板都得 `addDockWidget()` 过才能叠。

想让哪只标签待在最上面的话，您叠完补一句它的 `raise()` 就行了，本页配套的工程里就是这么摆的。标签上显示的文字用的是面板的 `windowTitle()`，您改标题，标签就跟着换字了。

## 跑一跑配套的工程

入门示例是一只模拟 IDE 的主窗口，咱们看到的中间是编辑区，左边三只面板叠成了一组标签，底部两只叠成了另一组：

```bash
cmake -S src/examples/beginner/03-qtwidgets/59-qdockwidget-beginner -B build/59-qdockwidget-beginner
cmake --build build/59-qdockwidget-beginner
./build/59-qdockwidget-beginner/59-qdockwidget-beginner
```

所有面板的特性都只剩 Movable 和 Floatable 了，Closable 被去掉了。您看标题栏，上面是没有关闭按钮的，“视图”菜单里的五条显隐开关整条是灰的，点了也没反应，两处都出自上面讲的 `setFeatures()`。您把文件浏览器拖到右边停好了，状态栏会给一条它已到右侧的提示，那是 `dockLocationChanged` 发出的，把它拖出窗口浮动的时候，状态栏就改说它已浮动了，那是 `topLevelChanged` 发出的。您关掉程序重开，布局不记得上一次的样子，这个工程里没有接持久化的代码。

进阶示例接的是完整的存取流程，咱们接着跑：

```bash
cmake -S src/examples/advanced/03-qtwidgets/59-qdockwidget-advanced -B build/59-qdockwidget-advanced
cmake --build build/59-qdockwidget-advanced
./build/59-qdockwidget-advanced/59-qdockwidget-advanced
```

三只面板带全了特性，View 菜单里有一条 Reset Layout 的菜单项。您拖乱面板的位置，关掉程序重开了之后，布局就回到上次的样子了，靠的是 `saveState()`、`restoreState()` 和 QSettings，认面板用的就是上面讲的 objectName。您把三行 `setObjectName()` 去掉再编译，保存的时候会出警告，恢复也就靠不住了。

## 另见

- [速查：QDockWidget](/cheatsheet/03-qtwidgets/59-qdockwidget)，特性、信号和常用函数的速查卡。
- [手册：QMainWindow](/beginner/03-qtwidgets/55-qmainwindow)，主窗口与停靠区的编排接口。
- [教程：QDockWidget 浮动、停靠和工作区恢复](/gui/08-window-commands-dialogs/06-qdockwidget-save-restore)，saveState 与 restoreState 的完整流程。
- [文档：QDockWidget（Qt 6）](https://doc.qt.io/qt-6/qdockwidget.html)，[QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html)
