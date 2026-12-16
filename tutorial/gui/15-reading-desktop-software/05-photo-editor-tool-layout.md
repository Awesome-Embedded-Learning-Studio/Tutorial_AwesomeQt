---
title: "给照片编辑器安排工具：固定分栏还是可停靠面板"
description: "拿同一块工具区分别做成 QSplitter 分栏和 QDockWidget 停靠面板，编译一个对照小程序，看清两种安排各自交出去了什么、又各自留下了什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 15 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 给照片编辑器安排工具：固定分栏还是可停靠面板

您在[第八卷](/gui/08-window-commands-dialogs/06-qdockwidget-save-restore)里已经给阅读器装过能浮能停靠的书签面板，也在[第五卷](/gui/05-stretchable-window/07-splitter-position-restored)里用 `QSplitter` 把两栏比例交给了用户。这一篇咱们把路线倒过来走：不看 Qt 给了什么，看照片编辑器需要什么，再拿一个能编译的小程序把两种工具区安排摆在同一张桌上比。读完您手里会有一份对照程序的输出，能自己说出哪种安排适合您的工具窗口。

## 分栏版的宽窄是唯一交给用户的决定

笔者照相册编辑器的样子搭了分栏版，左边一栏竖排的工具列表，右边留给画布的那一大块，中间的那根手柄交给 `QSplitter` 来当。用户能做的事其实只有一件，把两栏的边界左右拖。拖完了边界还留在窗口里，工具栏也搬不到右边的位置去，更变不成一块独立的窗，画布的位置永远由代码安排在右侧。这样的安排适合工具用法相对固定的编辑器，工具就那么几个，位置放哪儿用户其实没有第二种期待，能调的宽窄已经够用了。

```cpp
auto* splitter = new QSplitter(root);
splitter->addWidget(tools);   // 工具列表，普通控件
splitter->addWidget(canvas);  // 画布，吃掉多出来的空间
splitter->setStretchFactor(1, 1);
```

工具面板在这里就是一个普通的 `QListWidget`，它的生老病死全挂在 `QSplitter` 这棵对象树上，咱们在第二卷里就说过这样的安排。它没有自己的标题条，也没有浮成独立窗的本事，这些都不是 `QSplitter` 的活。想让工具栏挪个边的话，得咱们自己在代码里把布局重新排过。

## 停靠版把四件事一起交了出去

停靠版把同一份工具列表装进了 `QDockWidget`，笔者把它安在了左停靠区。对照程序把它的 `features()` 打了出来，可移动、可关闭、可浮动这三项在笔者的输出里都是 yes，也就是说您抓着标题条就能把它挪到窗口任何一边，能把它浮出去变成独立的小窗，也能把它整个关掉了。工作区怎么存怎么恢复，[第八卷讲 QDockWidget 浮动、停靠和工作区恢复的那一篇](/gui/08-window-commands-dialogs/06-qdockwidget-save-restore)已经连实验带代码讲过了，咱们这里不重讲。

代价是跟着权利一起来的。用户关掉了工具面板的话，找回它的入口就得咱们备一项视图命令，好把面板的可见性切回来。浮出去的面板占着屏幕上另一块地方，用户把它拖到了哪儿、还收不收得回来，也都是咱们的界面状态，`saveState` 与 `restoreState` 要伺候的字节串所以跟着复杂了。这些代价在[研读 Krita 停靠面板的那一篇](/gui/15-reading-desktop-software/04-krita-dockers)里咱们从旁观察过一半，Krita 把画布、图层面板、笔刷面板全交给了停靠系统，面板的排列与显隐交给工作区存取，换来的是插画师按自己的桌面习惯重排整个工作区的自由。至于找回入口和默认位置的两样，那一篇里可是没有明写的，是笔者把同一笔代价接着往下推的两半，停靠版一样省不了。

## 最小对照程序与它的输出

两个版本咱们写进了同一个程序里，把两份的关键差别打在了标准错误上：

```cpp
fprintf(stderr, "== 分栏版 ==\n");
fprintf(stderr, "工具面板的父控件: %s\n",
        tools->parentWidget()->metaObject()->className());
fprintf(stderr, "QDockWidget 个数: %zu\n",
        static_cast<size_t>(splitRoot->findChildren<QDockWidget*>().size()));
fprintf(stderr, "== 停靠版 ==\n");
fprintf(stderr, "features 可移动: %s, 可关闭: %s, 可浮动: %s\n",
        dock->features().testFlag(QDockWidget::DockWidgetMovable) ? "yes" : "no",
        dock->features().testFlag(QDockWidget::DockWidgetClosable) ? "yes" : "no",
        dock->features().testFlag(QDockWidget::DockWidgetFloatable) ? "yes" : "no");
fprintf(stderr, "QSplitter 个数: %zu\n",
        static_cast<size_t>(dockWindow->findChildren<QSplitter*>().size()));
dock->setFloating(true);
fprintf(stderr, "浮出以后 isFloating: %s\n", dock->isFloating() ? "yes" : "no");
```

片段笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 的机器上编译并运行过，跑起来咱们看到的是：

```text
== 分栏版 ==
工具面板的父控件: QSplitter
QDockWidget 个数: 0
== 停靠版 ==
features 可移动: yes, 可关闭: yes, 可浮动: yes
QSplitter 个数: 0
浮出以后 isFloating: yes
```

两份清单咱们对着看，父控件那一行打出来的是 `QSplitter` 的类名，它确实只是布局里的一栏，差别就落在了父控件的身份上。分栏版里咱们找不出任何一个 `QDockWidget`，它的工具面板不过是布局里的一栏。停靠版里也找不出任何一个 `QSplitter` 的影子，面板的位置、显隐、浮沉全归主窗口的停靠系统管。把 `setFloating(true)` 调了一下，停靠面板自己就成了顶层窗口，分栏版连问这个问题的接口都没有。

> 配图待制作：咱们画的分栏版窗口示意，工具列表与画布隔一根手柄（对照：停靠版里同一份工具列表浮出窗口后变成的独立小窗）

## 判断落在用户的重排需求上

咱们的选择不靠罗列优缺点，靠一句话：用户会不会想改工具区的位置。工具用法固定、窗口面积紧张的话，分栏版其实便宜，一根手柄就把话讲完了，代码里也没有额外的状态要伺候。用户群体各有一套桌面习惯、面板多到一屏摆不下的话，停靠版才值得它的代价，找回入口、状态存取、默认位置一样都省不了。拿不准的话，您照本卷开头的记录法，把目标用户的操作记上一天，重排的需求自己会冒出来。

## 官方文档参考

- [Qt 文档 · QSplitter](https://doc.qt.io/qt-6/qsplitter.html)：分栏手柄与拉伸因子的约定，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html)：`features` 各枚举值与浮动、停靠的说明。
