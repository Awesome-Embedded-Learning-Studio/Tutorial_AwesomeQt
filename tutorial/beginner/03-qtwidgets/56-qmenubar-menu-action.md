---
title: "QMenuBar、QMenu 和 QAction：菜单怎么搭，命令住哪"
description: "标题里的 & 怎么变成 Alt 快捷键，菜单栏的键盘导航藏在哪，QAction 怎么让菜单和工具栏共用状态，菜单没展开时快捷键为何照样触发，exec 停在怎样的循环里。行为对照 Qt 6.9.1 源码。"
classes:
  - QMenuBar
  - QMenu
  - QAction
  - QActionGroup
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMenuBar、QMenu 和 QAction：菜单怎么搭，命令住哪

QMenuBar 是窗口顶上的一条菜单栏，您点它上面的标题，弹出来的下拉列表就是 QMenu，列表里的每一项背后站的是 QAction。QAction 自己是不画东西的，它把文字、图标、快捷键和勾选状态都装进了一个对象里，菜单、工具栏和右键菜单拿的都是它，咱们在本页把这套组合里几处容易被忽略的行为顺一遍。

咱们搭菜单，头一步建的就是菜单栏。QMainWindow 的 menuBar() 头一回被调用就建好菜单栏，addMenu 把新建的 QMenu 挂上去再返回它（`qmenubar.cpp:735–739`）：

```cpp
#include <QMenuBar>

auto *fileMenu = menuBar()->addMenu("文件(&F)");
fileMenu->addAction(m_openAction);     // QAction 建好后加进来
fileMenu->addSeparator();              // 分隔线
fileMenu->addAction(m_quitAction);
auto *recentMenu = fileMenu->addMenu("最近打开(&R)");  // 子菜单
recentMenu->addAction("清空列表(&L)");
```

## 标题里的 &，被菜单栏抓成了 Alt 快捷键

标题里写的“文件(&F)”，屏幕上显示的是带下划线的 F，键盘上按 Alt+F 时打开的也是它。菜单栏在重建菜单项的时候，对每个动作调了一次 `QKeySequence::mnemonic()`，把结果 `grabShortcut` 抓成了自己的快捷键（`qmenubar.cpp:169–172`）。mnemonic() 取 & 后头的一个字母，转成 Alt 加该键的序列，连着的 && 会被跳过（`qkeysequence.cpp:932–956`），所以您想在标题里显示一个真的 & 号，您就得写上两个。

Apple 平台上您是看不到下划线的，开关变量 `qt_sequence_no_mnemonics` 在 Apple 的编译分支里出厂就是 true，mnemonic() 进门就返回空的序列（`qkeysequence.cpp:26–28`），其余平台出厂的值是 false（`qkeysequence.cpp:119–120`），同一份代码在两边的表现就不一样。

您要是把一个字母给了两个菜单，其实也不是死局，`keyPressEvent` 数出重复的个数之后，从当前动作的下一个开始轮着跳（`qmenubar.cpp:1074–1096`），重复的助记符按一次跳一个。

## 菜单不点鼠标也能走，键盘的活都在 keyPressEvent 里

您把焦点给到菜单栏之后，您按上下方向键，选中的动作就跟着挪（`qmenubar.cpp:1048–1061`），回车和空格的按下落在当前动作上，有子菜单的弹出子菜单，没有的直接触发（`qmenubar.cpp:1031–1047`）。Esc 被认出来的时候，菜单栏就退出了键盘模式，把当前的动作清成空（`qmenubar.cpp:1064–1068`）。

不过键盘导航能不能用，源码查过样式的提示 `SH_MenuBar_AltKeyNavigation`（`qmenubar.cpp:1037`），样式的回答是不给的话，回车和空格就直接落在 `break` 上了。您在样式上定制菜单行为的时候，得知道这一层是问过样式的。

鼠标这边的规则是一次按下算数，您按住已经弹开的那个标题，菜单就收起了（`qmenubar.cpp:969–975`），松开时指针如果挪去了别的标题，触发的是新的那个（`qmenubar.cpp:988–1004`）。

## 一个 QAction 住两处，状态改的是同一份

咱们把命令写成 QAction，`addAction` 进了菜单，也 `addAction` 进了工具栏，两处摆的是同一个对象。您把动作 `setEnabled(false)`，菜单项和工具栏按钮就一起变灰了，因为 `setEnabled` 补发的 `ActionChanged` 事件会送到动作身上（`qaction.cpp:71–78`），QMenu 和 QToolBar 等的都是该事件（`qmenu.cpp:3587`、`qtoolbar.cpp:879`），收到就重画了自己的菜单项。勾选、文字、图标走的也是同一条路，改动作一次就够了。

您把动作禁了的时候，反向的便利也能看到：`QActionPrivate::setShortcutEnabled` 会把注册在快捷键表里的每一项一并关掉（`qaction.cpp:110–117`），所以灰了的菜单项，快捷键也是按不动的。

## 菜单没展开，快捷键照样触发

您给 QAction 写了 `Ctrl+S`，包含它的菜单整个收着，您按下 Ctrl+S，动作照样被触发了。`setShortcut` 的时候快捷键就注册进了全局的快捷键表，注册用的上下文默认是 `Qt::WindowShortcut`（`qaction.cpp:90–97`、`qaction.cpp:364–370`），它是不管菜单展不展开的。您想让快捷键只在菜单可见时生效，您得自己管 `enabled`，或者把上下文换成按对象算的 `WidgetShortcut`。

两个动作都设了 Ctrl+S，您又让它们住进同一个窗口，排在快捷键表前面的那个赢，另一个就永远不响了。您要避免的话，该快捷键您只给一个动作设，或者由您在动作之间切换 `enabled`。

## 勾选和互斥归 QAction 管，菜单只负责摆出来

`setChecked` 在值没变的时候直接返回，`checkable` 没开的时候只改标志不发 `toggled`（`qaction.cpp:878–892`），所以您对普通动作写勾选状态，菜单上是不会冒出对勾的，`setCheckable(true)` 是得写的。

多选一的组交给 QActionGroup。它出厂就是互斥的（`qactiongroup.cpp:99–102`），组内的动作被勾上时，原来的选中项被 `setChecked(false)`（`qactiongroup.cpp:25–40`）。有个细节咱们得留意，您把已选中的动作再点一下，互斥是不拦的，它就被取消了，组里会一个选中的都没有。您想堵住该空档，就在组信号的槽里检查 `checkedAction()`，空了就把上一项勾回去。

组还替您转发 `triggered` 和 `hovered`（`qactiongroup.cpp:42–48`），您连组就够，动作就不用挨个连了。

## exec 弹出的菜单，停在局部事件循环里

右键菜单里常见的 `QMenu::exec()`，进去之后建了一个局部的 `QEventLoop`，弹完菜单就进了该循环，菜单收起了才出来（`qmenu.cpp:2666–2672`），返回值是被触发的那个动作，取消时给的是空指针。也就是说 `exec` 之后的代码停着，窗口的消息循环却是活着的，您挂着的定时器和信号槽照常跑，您在 `exec` 前后各打一条日志，中间夹着的槽函数照样会执行。

事件循环这一层的来龙去脉，源码分析篇的《事件循环源码深潜——退出协议、postEventList 内部与平台后端》讲得比这里细，咱们本页知道 exec 是个局部循环就够了。

## 跑一跑配套的工程

咱们跑的入门示例是一个文本编辑器，菜单栏里的文件、编辑、格式、帮助四个菜单，格式里藏着一个字体大小的互斥组和两个可勾选项，菜单和工具栏共享的都是同一批 QAction：

```bash
cmake -S src/examples/beginner/03-qtwidgets/56-qmenubar-menu-action-beginner -B build/qmenubar-menu-action-beginner
cmake --build build/qmenubar-menu-action-beginner
./build/qmenubar-menu-action-beginner/56-qmenubar-menu-action-beginner
```

您启动它之后可以试这几样：

- 点开编辑菜单，没有输入过的文档里撤销、剪切和复制是灰的，您在编辑区敲几个字再打开，它们亮了，这是编辑器的 `undoAvailable` 和 `copyAvailable` 在推动作的 `enabled`。
- 格式菜单里的字体大小三项是互斥的，您选了“大字体”，原来选中的“中字体”自己掉勾。
- 在工具栏上右键，弹出来的是示例定制的上下文菜单，剪切和复制跟着有没有选中文字变灰。在编辑区里右键，您看到的却是 QPlainTextEdit 自带的标准编辑菜单，示例的占位文字写着“右键查看上下文菜单”，其实定制菜单在编辑区是看不到的。原因是右键事件被 QPlainTextEdit 自己接住了，它转手交给文本控件，弹标准的菜单（`qplaintextedit.cpp:2118–2121`、`qwidgettextcontrol.cpp:1060–1065`），事件没有往父窗口送，QMainWindow 的 `contextMenuEvent` 在编辑区上永远轮不到。这是示例代码和注释对不上的地方，示例咱们没有动，读者拿它当右键菜单行为的教学时，知道该右哪里就行。

## 另见

- [速查：QMenuBar / QMenu / QAction](/cheatsheet/03-qtwidgets/56-qmenubar-menu-action)，从建菜单栏到右键菜单的常用写法。
- [手册：QMainWindow 主窗口完整配置](/beginner/03-qtwidgets/55-qmainwindow)，菜单栏所在的窗口骨架。
- [手册：QToolBar 停靠、浮动和溢出](/beginner/03-qtwidgets/57-qtoolbar)，共享 QAction 的另一处住地。
- [手册：QStatusBar 状态栏](/beginner/03-qtwidgets/58-qstatusbar)，动作的 statusTip 显示在哪。
- [教程：菜单、工具栏和快捷键共用一条 QAction 命令](/gui/08-window-commands-dialogs/02-qaction-shared-commands)，把打开设置窗口的命令交给 QAction 的完整做法。
- [教程：从 QMenuBar 到右键菜单，按照当前选择安排命令](/gui/08-window-commands-dialogs/03-menubar-to-context-menu)，命令按用户有没有选中文字来启用。
- [源码分析：事件循环源码深潜——退出协议、postEventList 内部与平台后端](/expert/01-qtbase/20-event-loop-deep-dive-expert)，exec 依赖的事件循环的内部。
- [文档：QMenuBar（Qt 6）](https://doc.qt.io/qt-6/qmenubar.html)，[QMenu（Qt 6）](https://doc.qt.io/qt-6/qmenu.html)，[QAction（Qt 6）](https://doc.qt.io/qt-6/qaction.html)，[QActionGroup（Qt 6）](https://doc.qt.io/qt-6/qactiongroup.html)
