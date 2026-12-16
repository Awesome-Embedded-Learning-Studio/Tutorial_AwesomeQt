---
title: "QDockWidget 浮动、停靠和工作区恢复"
description: "咱们给阅读器加一个书签停靠面板，试它浮动与停靠的用法，再用 saveState 与 restoreState 把整个工作区存下来、原样恢复。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# QDockWidget 浮动、停靠和工作区恢复

咱们的主窗口到上一篇已经把命令、工具和状态都安排好了，可咱们的阅读器还缺一块拼图，用户看书时想把手边的书签面板摆在顺手的位置，这个位置不该由咱们写死。这一篇咱们给阅读器加一个 `QDockWidget` 做的书签面板，让您看到它怎样停靠在窗口边上、怎样浮成独立的小窗，然后把咱们整个的工作区用 `saveState` 与 `restoreState` 存下来，用户重新打开时咱们原样还给他。这套办法您在[《让用户调整两栏比例，重新打开时恢复 QSplitter 的分隔位置》](/gui/05-stretchable-window/07-splitter-position-restored)里见过一次，那篇恢复的是分隔条的位置，这一篇恢复的是整个主窗口的布局。您接着上一篇的 `reader-window` 工程往下做，您读完之后，工程里就有一块能拖能浮的书签面板了，状态往返笔者也验给您看了。代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译运行过，行为笔者按 Qt 6.9.1 的文档核对过。

## 一块能安家的面板

`QDockWidget` 是个带标题条的容器，咱们看见它自己一点儿内容都不装，内容是交给里面控件的。咱们把书签列表装进去，安在主窗口的左停靠区：

```cpp
bookmark_dock_ = new QDockWidget(QStringLiteral("书签"), this);
bookmark_dock_->setObjectName(QStringLiteral("bookmark_dock_"));
bookmark_list_ = new QListWidget(bookmark_dock_);
bookmark_list_->setObjectName(QStringLiteral("bookmark_list_"));
bookmark_list_->addItem(QStringLiteral("第一章 样例"));
bookmark_dock_->setWidget(bookmark_list_);
addDockWidget(Qt::LeftDockWidgetArea, bookmark_dock_);
```

`addDockWidget` 的头一个参数选咱们的停靠区，上下左右四边各有它自己的一个，中央留给咱们的正文区。用户抓着咱们面板的标题条，能把它拖到咱们的另一边去，也能让它在咱们手里浮出窗口来，浮出来的面板带着它自己的标题栏，能挪到屏幕的任何地方。`setObjectName` 这一行请您别省，`saveState` 认的是面板的名字，没有名字的面板存下来的状态恢复时对不上号，这是咱们后面验证的前提。

> 配图待制作：读者看到的阅读器停靠面板截图，书签面板停在左侧（对照：同一面板浮出窗口后带标题栏的样子）

## saveState 与 restoreState 的往返

存取的接口跟分隔条那一对是同一个脾气，`saveState()` 把主窗口的布局压进一个 `QByteArray`，`restoreState()` 吃进咱们同一个字节串，能解析就恢复了，并且给咱们返回 true。咱们借两个窗口做一次往返，咱们的第一个窗口把书签面板浮了起来，存下了状态，第二个窗口吃进的就是同一串字节：

```cpp
first.bookmarkDock()->setFloating(true);
const QByteArray state = first.saveState();
fprintf(stderr, "saved %d bytes, first dock floating = %d\n",
        state.size(), int(first.bookmarkDock()->isFloating()));

ReaderWindow second;
second.show();
const bool ok = second.restoreState(state);
fprintf(stderr, "restoreState returned %d, second dock: area = %d, floating = %d\n",
        int(ok), int(second.dockWidgetArea(second.bookmarkDock())),
        int(second.bookmarkDock()->isFloating()));
```

笔者在 offscreen 平台跑出来的输出是这样的：

```text
first dock: area = 1, floating = 0
saved 110 bytes, first dock floating = 1
restoreState returned 1, second dock: area = 1, floating = 1
```

您对着三行读一遍就看到往返的全貌，第一个窗口的面板安在 1 号停靠区，1 号在咱们这里是左区，浮起来之后咱们存下 110 字节的状态，字节多少随面板与布局而异，您跑出来的未必是同一个数。第二个窗口 `restoreState` 返回了 1，面板既回到了左区，也带着浮动的状态，跟存的时候一模一样。字节串不是这个窗口写出来的、或者版本对不上时，咱们拿到的返回值就会变成 false，您把返回值接住检查一下，别拿一份对不上的数据当恢复成功了。

咱们给用户的面板能力也有松紧可调，`QDockWidget` 的 features 属性管着它能不能被关掉、能不能拖走、能不能浮起来，默认给的是全开，您可以只放开其中几样，写死了不让拖的面板在工具类软件里也常见。用户把两块面板拖到同一个停靠区的时候，咱们还可以用 Qt 提供的 `tabifyDockWidget`，把它们摞成一叠选项卡了，省出来的空间又还给了正文区。这些开关存不进咱们的工作区状态也没有关系，它们是咱们在代码里定好的，`saveState` 存的是用户摆出来的样子，两边咱们分得清清楚楚。

## 时机与去处

真正交给用户的状态要走 `QSettings`，时机的安排咱们跟分隔条那篇走一样的路，咱们的恢复放在构造函数里，读到的字节串非空才灌进去，保存放在咱们覆写的 `closeEvent` 里：

```cpp
void ReaderWindow::closeEvent(QCloseEvent* event)
{
    QSettings settings(QStringLiteral("AwesomeQt"), QStringLiteral("ReaderWindow"));
    settings.setValue(QStringLiteral("window/state"), saveState());
    event->accept();
}
```

`QSettings` 在这里咱们只用到 setValue 和 value 两下，读写的细节第九卷有一篇《用 QSettings 保存已经应用的字号》专门讲它，到时候您回头把这一段补全就行。`saveState` 装进字节串的不止面板的浮与停，停靠在哪个区、工具栏的位置、每个面板的大小都在里面，所以咱们存一次就够了，不用给每个控件单独写保存的代码。您把程序关掉再打开，窗口还保持着用户上次摆的样子，工作区就真正归用户了。

布局能留住了，可正文区要是让用户塞进太多互相争地方的面板，咱们的窗口又会挤成一团了，下一站咱们换个角度，看看把一叠页面装进窗口的几种容器该怎么挑。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html) 与 [Qt 文档 · QMainWindow::saveState](https://doc.qt.io/qt-6/qmainwindow.html#saveState) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html)：停靠面板的浮动与内容。
- [Qt 文档 · QMainWindow::saveState](https://doc.qt.io/qt-6/qmainwindow.html#saveState)：工作区状态的字节串。
- [Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html)：本篇用到的键值持久化，细讲在第九卷。
