---
title: "QToolBar：停靠、浮动和溢出"
description: "工具栏装不下时右端的箭头怎么工作，每个 action 背后的按钮是谁造的，addWidget 塞进来的控件归谁管，movable 和 floatable 各管什么，图标尺寸和按钮样式怎么从主窗口广播下来。行为对照 Qt 6.9.1 源码。"
classes:
  - QToolBar
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QToolBar：停靠、浮动和溢出

QToolBar 是 QMainWindow 里那排工具按钮的容器，您把高频的操作摆上去，用户一击就够到了。QMenuBar 管的是清单式的全部命令，QToolBar 管的是挑出来的那几条，而它还能被您拖着换边、浮成小窗。

创建它您只要一句 `addToolBar()`，工具栏就挂到了窗口的顶部：

```cpp
#include <QToolBar>

auto *bar = addToolBar("常用");          // QMainWindow 的成员
bar->setObjectName("mainBar");           // saveState 认的是这个名字
bar->setIconSize(QSize(20, 20));
bar->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
bar->addAction(new QAction(QIcon::fromTheme("document-new"), "新建", this));
```

它的机制大多不在自己的 `.cpp` 里，几何排列和溢出的计算都外包给了私有的 QToolBarLayout，咱们在本页把几处值得讲的顺着走一遍。

## 宽度不够时，右端冒出的箭头有两种工作方式

您把窗口压窄了，工具栏的右端出现一只小箭头，而它不是只会弹菜单的，工作的方式有个开关。源码里的 `setUsePopupMenu()` 分了两路（`qtoolbarlayout.cpp:97–118`），走展开那一路的时候，箭头连着内部的 `setExpanded`，您点一下整条工具栏就拉满了，被藏起来的按钮当场回来。走菜单那一路的时候，箭头换成了 `InstantPopup`，您点开的是一只 QMenu。

您切到哪一路，判据看的是 `checkUsePopupMenu()`（`qtoolbarlayout.cpp:119–125`），父窗口不是 QMainWindow、工具栏正浮着、或者展开后竖着的那一维比主窗口还宽，所以三种情况都走菜单。工具栏的主窗口还装得下它的话，它就当展开按钮用了。所以您看到的同一只箭头，窄窗和浮窗里点的结果是不一样的。

具体谁被裁掉了，具体的度量发生在 `layoutActions()` 里，头一行就放不下的项被藏起来，菜单模式下它们的 action 会被补进菜单。`addWidget` 塞进来的自定义控件进不了菜单，被裁掉的若全是这类，箭头干脆被禁用了，按钮还留在那儿提醒您有东西被收起来了。箭头的本体是 QToolBarExtension，出厂时的名字叫 `qt_toolbar_ext_button`（`qtoolbarextension.cpp:18`），您想用样式表单独打扮它的话，认这个 ID 选择器就够了。

## 每个 action 背后，是一只现做的按钮

您往工具栏里 `addAction()`，这个 action 并没有现成配好的按钮，布局的 `createItem()` 会替它现做一只 QToolButton（`qtoolbarlayout.cpp:677–721`）。按钮设成了 autoRaise、不收焦点，初始的样式直接取工具栏当时的图标尺寸和按钮样式，而这两样一变，每只按钮凭两条信号的连接跟着换（`qtoolbarlayout.cpp:703–708`）。

按钮的 `triggered` 统一汇流到工具栏的 `actionTriggered` 信号上（`qtoolbarlayout.cpp:710`），您想统一监听整条工具栏的点击，连它一个就够了，别的 action 不必挨个连。您要拿某只 action 背后的按钮，`widgetForAction()` 直接给您指针。分隔符走的是另一条路，造出来的对象叫 QToolBarSeparator，取向是跟着工具栏同步的（`qtoolbarlayout.cpp:692–697`），所以工具栏拖到侧边竖过来时，分隔线自己转成了横向的。

## addWidget 塞进来的控件，显隐和归属另有一套

您想在工具栏里放下拉框、输入框这类非按钮的控件，走的路是 `addWidget()`，它替您 new 一只 QWidgetAction 挂进来（`qtoolbar.cpp:782–788`）。QWidgetAction 是把现成的控件包装成 action 的类，控件的接管由它的 `requestWidget()` 落实，工具栏从此管着它的位置。

显隐的路子上有个会让您愣一下的地方。您直接对这个控件调 `hide()`，它是躲不掉的，工具栏按 action 的可见性管理槽位，所以显隐要走的路是 action 的 `setVisible()`。按钮的样式也管不到它，`toolButtonStyle` 只作用于工具栏自己包装的按钮，塞进来的控件外观全归您管。

同一只 QWidgetAction 不许同时放进两处的，`actionEvent()` 的 ActionAdded 分支带着断言，断言的原文是 `widgets cannot be inserted multiple times`（`qtoolbar.cpp:857–860`）。您想把它从一处挪到另一处的话，得让它从第一处退了场再加。撤下来的时候处置分了两种，咱们读 `takeAt()`（`qtoolbarlayout.cpp:140–157`）。您自带的控件经 `releaseWidget()` 归还，父级被清空了，后面的生死回到您手里。工具栏自造的包装按钮和分隔符则是藏起来再排队销毁的，不用您操心。

## movable 和 floatable，各管一段

movable 和 floatable 是两个独立的属性，管的东西并不重叠。movable 管的是整条能不能被您拖动，它的默认值来自风格提示，构造里按的是 `SH_ToolBar_Movable` 这个提示（`qtoolbar.cpp:63`），所以同一份代码在不同平台上，开箱即拖还是即不动都可能是对的，您要固定位置就显式写 `setMovable(false)`。floatable 管的是能不能浮出主窗口变成独立的小窗，默认的值是 true。

设了 `setFloatable(false)` 的工具栏仍然能在窗口的四个边之间拖动停靠，所以您想彻底固定的话，要的是 `setMovable(false)`。您想知道工具栏浮没浮着，`isFloating()` 的实现就是 `isWindow()`（`qtoolbar.cpp:589–592`），部件成了顶层窗口，`topLevelChanged` 信号同时发出了。停靠的区域可以用 `setAllowedAreas()` 收窄，越界的位在函数里被静默裁掉了（`qtoolbar.cpp:606–614`），用户把工具栏拖向不允许的区域时，您会看到它弹回去，不落新的位。

## 从主窗口摘下来，工具栏只是藏起来了

您调了 `removeToolBar()` 之后，工具栏并没有走到销毁的路，源码里做的是从布局摘出来加一句 hide（`qmainwindow.cpp:800–806`）。所以摘下来的对象还在，您再 `addToolBar()` 把它加回来，它却是藏着的，重新加回的路径里没有一句 show，得您亲手调 `show()`。您想让用户在菜单里开关某条工具栏的话，这层的显隐不用您手动管，下一节的 toggleViewAction 干的就是这件事。

## 图标尺寸和按钮样式，主窗口广播着发

同一窗口摆了多条工具栏，您想它们风格一致的话，您不用挨条设。QMainWindow 收编一条工具栏的时候，把自己当前的图标尺寸和按钮样式推了过去，同时连上的还有 `iconSizeChanged` 和 `toolButtonStyleChanged` 两条信号（`qmainwindow.cpp:739–745`），您日后在主窗口上一改，条条工具栏跟着换了。

工具栏这头留了口子。收到广播的时候，它查的是您有没有显式设过尺寸，您显式设过的就不被覆盖了（`qtoolbar.cpp:78–87`）。`setIconSize()` 传了无效尺寸的话，它向上找主窗口的尺寸，再找不到就取 `PM_ToolBarIconSize` 这个像素度量的值（`qtoolbar.cpp:685–688`）。运行中换了全局风格，没显式设过的工具栏会在样式变化的事件里重取，不会停在旧值上的。

## toggleViewAction 出生自带，saveState 认的是 objectName

每条工具栏出生就带一只显隐的开关，构造里 new 好了可勾选的 QAction，触发时直连内部的显隐槽（`qtoolbar.cpp:61–64`）。您调 `toggleViewAction()` 把它取出来，加进自己的视图菜单里，用户勾上勾下的时候，工具栏就显了隐了，文字跟着工具栏的标题走（`qtoolbar.cpp:902`）。

存档这边有个要求咱们要交代。`QMainWindow::saveState()` 的工具栏部分按行序列化，每条工具栏写进的是 objectName 加一个状态字节，而 objectName 为空时存档现场直接发了警告（`qtoolbararealayout.cpp:1240–1245`），该工具栏的状态就存得不完整了。所以开头代码里的 `setObjectName()` 您是不能省的，恢复工作区靠的就是名字。

## 跑一跑配套的工程

配套的入门工程在 `src/examples/beginner/03-qtwidgets/57-qtoolbar-beginner/`，您照下面的命令构建：

```bash
cmake -S src/examples/beginner/03-qtwidgets/57-qtoolbar-beginner -B build/57-qtoolbar-beginner
cmake --build build/57-qtoolbar-beginner
```

运行您用下面的命令：

```bash
./build/57-qtoolbar-beginner/57-qtoolbar-beginner
```

跑起来的是一只 GUI 程序，您会看到三条工具栏。文件操作的工具栏用纯图标的小按钮，格式的工具栏里嵌着字体下拉框和字号输入框，绘图的工具栏是大图标加文字在下方，而且只允许停靠在左右两侧。您把窗口压窄，放不下的按钮收进右端的箭头里，拖宽了它们回来。视图菜单里三条工具栏各有一项开关在等着您，您勾掉一项它就没了，勾回来又出现了。您也可以抓着把手把格式的工具栏拖到右侧竖过来，分隔线和下拉框跟着换了方向。

## 另见

- [速查：QToolBar](/cheatsheet/03-qtwidgets/57-qtoolbar)，创建、放 action、塞控件和停靠属性的速查卡。
- [手册：QMainWindow](/beginner/03-qtwidgets/55-qmainwindow)，工具栏和停靠区所在的宿主窗口。
- [教程：把常用操作留在 QToolBar，把短时反馈放到 QStatusBar](/gui/08-window-commands-dialogs/04-qtoolbar-and-qstatusbar)，工具栏配图标、状态栏配短消息的完整做法。
- [教程：菜单、工具栏和快捷键共用一条 QAction 命令](/gui/08-window-commands-dialogs/02-qaction-shared-commands)，同一个 action 挂到多处时状态怎么同步。
- [文档：QToolBar（Qt 6）](https://doc.qt.io/qt-6/qtoolbar.html)
