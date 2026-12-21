---
title: "QStatusBar：临时消息、永久控件和尺寸把手"
description: "两条临时消息前后脚来时定时器怎么走，消息出现时左区的控件去了哪，两个 add 的位置怎么排，removeWidget 之后怎么加回来，尺寸把手和整条栏的高度由谁定。行为对照 Qt 6.9.1 源码。"
classes:
  - QStatusBar
  - QMainWindow
  - QSizeGrip
  - QProgressBar
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QStatusBar：临时消息、永久控件和尺寸把手

QStatusBar 管的是主窗口底部的状态栏，它给您的程序一个低干扰的地方，放操作反馈的短消息和常驻的小控件。菜单栏、工具栏和停靠面板归 QMainWindow 的另外几个接口管，状态栏您用 `statusBar()` 拿，窗口里还没有的话它会替您建一个（`qmainwindow.cpp:545–553`），右下角拖窗口用的把手 QSizeGrip 也归它带着。

摆出一条能干活的状态栏，您只要这几行：

```cpp
#include <QStatusBar>

auto *bar = statusBar();                      // 没有时它会替您建一个
bar->showMessage("文件已保存", 3000);         // 左区临时消息，3 秒后消失
bar->addWidget(new QLabel("行 1, 列 1"));     // 左区，消息来了要暂时让位
bar->addPermanentWidget(new QLabel("UTF-8")); // 右区，始终可见
```

## 两条消息前后脚来，旧定时器其实已经重启了

您在短时间内连着调了两次 `showMessage`，头一条带 5 秒的超时，隔了一秒又发了带 3 秒的一条。后一条会在什么时候被清掉，坊间的说法是旧消息的定时器还在跑，但是它会把新消息提前清掉，其实 QStatusBar 里只有一只定时器。超时大于 0 的时候，`showMessage` 建出了定时器，`timeout` 信号直连了 `clearMessage`，随后的 `start(timeout)` 每次都把旧的倒计时作废重走（`qstatusbar.cpp:494–499`）。所以 B 消息会在它发出之后的第 3 秒被清，A 的 5 秒早已被覆盖，新消息是不会被旧消息提前清掉的。

您把超时传 0 的话更干脆，定时器是不启动的，现有的还被删掉了（`qstatusbar.cpp:500–502`），消息就常驻到 `clearMessage` 或者下一条消息来接班的时候。

同一条消息还有一处细节值得您留心。把和当前一模一样的文本再发一遍，函数在比较 `tempItem` 之后就直接返回了（`qstatusbar.cpp:504–505`），`messageChanged` 也不发了，界面上的字一个不动，但是定时器已经重启了。您靠 `messageChanged` 统计消息条数的话，统计消息条数的代码在这里会漏掉一次变化，倒计时却悄悄重新走了。

## 消息出现的时候，左区的控件去了哪

临时消息亮出来的时候，您放进去的 `addWidget` 控件就不见了，消息退了它们又回来。这趟来去是 `hideOrShow()` 办的：列表是它挨个遍历的，走到第一枚永久项的时候就停了（`qstatusbar.cpp:558–565`），右区的控件压根轮不到被藏。左区控件逐个 hide 了，显式显示标记同时被清掉了（`qstatusbar.cpp:566–568`），消息消失的那一次，show 分支就是靠标记的缺失把它们放回来的（`qstatusbar.cpp:569–571`）。

文字上屏走的是另一条路。`paintEvent` 把 `tempItem` 画进了 `messageRect`（`qstatusbar.cpp:629`），这块矩形的右界推到了第一枚可见永久件的左缘（`qstatusbar.cpp:91–120`），所以您看到的控件确实从屏幕上离开了，腾出来的地方由 `drawText` 画上了文字，没有谁叠在谁的上面。

`clearMessage` 只把 `tempItem` 清空了（`qstatusbar.cpp:517–527`），您上一条发过什么它是不记得的，消息的栈也是没有的，清掉之后回到的是左区控件本来的样子。`currentMessage()` 把 `tempItem` 原样奉还给您（`qstatusbar.cpp:536–540`），没有消息的时候返回的是空串，您拿它判断状态栏当前是不是在显示临时消息。

知道了来去，摆放就定了：您把任何时刻都得看见的信息放 `addPermanentWidget`，比如要常驻的连接状态和进度，偶尔让一让位无妨的放 `addWidget`，比如跟着光标走的位置。

## addWidget 和 addPermanentWidget 的位置怎么排

`addWidget` 的活是转手交给 `insertWidget` 干的，落点由私有的 `indexToLastNonPermanentWidget()` 来定（`qstatusbar.cpp:229–234`），它从列表的尾部往前找第一枚非永久件（`qstatusbar.cpp:62–71`）。所以您每次 add，新件都落在已有的左区件后面、全部永久件以前，与添加的时机无关，`addPermanentWidget` 的位置则直接押尾（`qstatusbar.cpp:294–299`）。`insertWidget` 的索引越界了会发一条 qWarning，然后回落到合法的位置（`qstatusbar.cpp:263–268`）。临时消息在场的时候，新进的左区件当场就被藏了（`qstatusbar.cpp:270–271`），免得它闪了一下又被收起来。

摆上屏幕靠的是 `reformat()`（`qstatusbar.cpp:417–474`），旧的布局它整只删掉再重建。左区件依次入了列，中间一只 `addStretch(0)` 起了弹性占位的作用（`qstatusbar.cpp:455`），永久件排在弹性空档的后面，把手挂在了最右边。您看到的左边普通件、中间空档、右边永久件加把手，几何来源就在这段重建的代码里。

## removeWidget 之后再想加回来，show 会被拦下

`removeWidget` 把列表里的项摘了出来，控件 hide 了，布局也重建了（`qstatusbar.cpp:351–359`），控件是没有 delete 的，父子关系还是留着的，您随时可以收回处置。机关出在显式隐藏的标记上：hide 之后，`insertWidget` 结尾的复活检查 `isExplicitlyHidden` 会把 show 拦下（`qstatusbar.cpp:274–275`），所以文档叮嘱重新入列要 `addWidget` 和 `show()` 两句一起调，只调前者的话控件还是躲着的。

频繁显隐的场景您换个路子更省事，add 一次就交差了，之后就全靠 `show()` 与 `hide()` 来回地切换，布局也会自动地跟着收缩，用不着每次都走 remove 加 add 的老路。

## 右下角的把手，最大化的时候自己藏起来

窗口右下角的斜纹把手，状态栏建出来的时候就默认带着（`qstatusbar.cpp:199`）。显隐的裁判权在 QSizeGrip 自己的手里，状态栏这边的 `tryToShowSizeGrip` 经 `invokeMethod` 调了它的 `_q_showIfNotHidden` 槽（`qstatusbar.cpp:74–84`），该槽多问了一句：顶层窗口最大化或全屏的话它就不出场（`qsizegrip.cpp:75–88`）。状态栏的 `showEvent` 会再试一次（`qstatusbar.cpp:589–596`）。窗口运行中在最大化和普通的状态之间来回切，把手自己跟着藏了又现身，咱们不用在自己的代码里伺候它。

窗口尺寸固定的话，您用 `setSizeGripEnabled(false)` 把它关掉了，关的时候连着一次布局的重建（`qstatusbar.cpp:397–403`）。

## 状态栏的高度被谁撑起来

`reformat()` 算高度的时候，`maxH` 起步于字体的行高（`qstatusbar.cpp:442`），随后每枚件取建议高度与 `maximumHeight` 的较小值来比（`qstatusbar.cpp:444–453`、`qstatusbar.cpp:456–462`），把手的 `sizeHint` 高度也参加了比较（`qstatusbar.cpp:464`），末尾的 `addStrut(maxH)` 把算出的值定成了整条栏的最低高（`qstatusbar.cpp:469`）。状态栏莫名偏高的时候，撑高它的赢家常常是把手，您把它关掉，或者给某个子控件设了 `maximumHeight`，栏就矮下来了。

窗口尺寸变化走的路也顺带交代了一句。resize 本身只有转给基类的一行，重活在 `event()` 的 LayoutRequest 分支里，strut 重算了一遍，没变的话就只重画不重建（`qstatusbar.cpp:651–665`），您 addWidget 之后高度没变的场景，走的正是省事的短路。

## 菜单动作的状态提示，一行连接代码都不用写

您给 QAction 调了 `setStatusTip("已选中 3 个文件")`，鼠标悬到了对应的菜单项或工具栏按钮上，状态栏就自动亮出了提示的文字，提示是不带超时的，鼠标移开了它也不自动清。链路是 QApplication 沿父链上传的 `QEvent::StatusTip`（`qapplication.cpp:2994–3002`），QMainWindow 的 `event()` 接到后直接转给了 `statusBar()->showMessage(tip)`（`qmainwindow.cpp:1270–1277`）。想让提示自己退场的话，您就发一条带超时的消息把它顶掉。

## 跑一跑配套的工程

配套的入门示例是一个带编辑器的主窗口，状态栏的左区放了光标位置标签和一只平时藏着的进度条，右区放了字符计数和编码的两枚永久件，工具栏上摆了新建、保存和模拟加载的动作，等您来点。

```bash
cmake -S src/examples/beginner/03-qtwidgets/58-qstatusbar-beginner -B build/58-qstatusbar-beginner
cmake --build build/58-qstatusbar-beginner
./build/58-qstatusbar-beginner/58-qstatusbar-beginner
```

您启动它的时候，左区亮出了“就绪 — 开始输入文本吧”，2 秒后它退了场，光标位置标签就回来了。您往编辑器里打字，右区的字符计数跟着涨，左区的“行 几, 列 几”也随您的光标走。您点了工具栏的“保存”，左区就亮出了“文件已保存”的消息，3 秒之后就消失了，期间光标标签被藏了起来，消息退了再回来，这就是左区件的待遇。您点了“模拟加载”，进度条就在左区现身了，一格一格地推进，“正在加载...”的消息一直常驻在场，走完之后进度条退了场，“加载完成”亮了 3 秒。全程右区的两枚永久件纹丝不动。

## 另见

- [速查：QStatusBar](/cheatsheet/03-qtwidgets/58-qstatusbar)，临时消息、左右两区和把手的速查卡。
- [手册：QMainWindow](/beginner/03-qtwidgets/55-qmainwindow)，中央控件、停靠面板和状态栏的宿主。
- [手册：QProgressBar](/beginner/03-qtwidgets/35-qprogressbar)，状态栏里最常见的嵌入件。
- [教程：把常用操作留在 QToolBar，把短时反馈放到 QStatusBar](/gui/08-window-commands-dialogs/04-qtoolbar-and-qstatusbar)，工具栏和状态栏的分工。
- [教程：在窗口里放一只走动的钟，观察批量导入何时阻塞界面](/gui/16-interruptible-long-tasks/01-clock-in-the-window)，用状态栏读出界面卡住的时刻。
- [文档：QStatusBar（Qt 6）](https://doc.qt.io/qt-6/qstatusbar.html)，[QSizeGrip](https://doc.qt.io/qt-6/qsizegrip.html)，[QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html)。
