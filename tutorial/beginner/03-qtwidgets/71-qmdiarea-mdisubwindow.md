---
title: "QMdiArea / QMdiSubWindow：子窗口的添加、排列和关闭"
description: "addSubWindow 之后为什么看不见子窗口、removeSubWindow 该传壳还是传内容、未保存的检查写在谁的 closeEvent 里、平铺和层叠对哪些子窗口生效、subWindowActivated 什么时候发。行为对照 Qt 6.9.1 源码。"
classes:
  - QMdiArea
  - QMdiSubWindow
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMdiArea / QMdiSubWindow：子窗口的添加、排列和关闭

QMdiArea 管的是主窗口中央的那块子窗口区域，您把文档控件交给它，它替您排布、切换和记焦点。QMdiSubWindow 是每个子窗口的壳，标题栏和最小化、最大化、关闭的按钮都长在壳上，您写的编辑器是壳里的内容。同样是多份文档摆在了一起，用标签页装的就归 QTabWidget，几种排法的取舍咱们在另见里给了教程的链接。

创建它您要的就是下面几行，中央控件的位子交给 QMdiArea，内容的入口交给 addSubWindow：

```cpp
#include <QMdiArea>
#include <QMdiSubWindow>

auto *mdiArea = new QMdiArea(this);
setCentralWidget(mdiArea);

auto *editor = new QTextEdit;
auto *sub = mdiArea->addSubWindow(editor);
sub->setWindowTitle("未命名 1");
sub->show();
```

## addSubWindow 过了，窗口却看不见

addSubWindow 您调过了，区域里却是空的，传进去的控件没有踪影。addSubWindow 做的事是创建壳、把内容挂上去（`qmdiarea.cpp:1963–1965`），跟着把壳交给了 appendChild，替您挂进区域、挑好了位子、抬到了前台（`qmdiarea.cpp:1969`）。整条路都是安顿的活，里面没有调 show() 的语句，所以壳是建好了的、位子也排好了的，咱们却看不见它。您补一句 `sub->show()`，它才露面给您看。

## removeSubWindow 要传壳，传内容控件只摘内容

removeSubWindow 的参数有两种传法，结果是不一样的。您传 addSubWindow 的返回值，它做的是完整的拆卸，断开了信号、移出了列表、把父对象清空（`qmdiarea.cpp:2004–2009`），壳还在您手里，重新挂回去或者手动 delete 都随您。您传的要是内容控件，走的就是另一条路：源码里只调了 `setWidget(nullptr)`，把内容摘了下来（`qmdiarea.cpp:2020–2021`），壳没有被移出了列表，还留在了区域里。

您要彻底移走一个文档，传的就是返回值那个壳。您只想换掉内容，调的就是壳上的 `setWidget()`。

## close 一声，壳和内容一起删

创建壳的时候，addSubWindow 就给它挂上了 `WA_DeleteOnClose`（`qmdiarea.cpp:1964`）。close 一旦被接受了，壳就自己删自己了（`qmdisubwindow.cpp:3001–3005`），内容控件是壳的子对象，壳没了它跟着就没了。所以内容控件您永远不要自己 delete，closeAllSubWindows 关全部的时候，走的也是每个壳 `close()` 同一条路（`qmdiarea.cpp:1874–1878`），每个文档都会被删干净了。

## 没保存的检查，写在内容控件的 closeEvent 里

壳收到关闭请求的时候，它的 closeEvent 开头问的是内容控件，接不接受取决于 `d->baseWidget->close()` 的返回值（`qmdisubwindow.cpp:2990–2994`）。内容控件的 closeEvent 里 ignore 了，`close()` 就返回了 false，壳就不关了，区域里的东西一样也不会少。所以“有改动就问一声”的检查您写在内容控件里：派生一个 QTextEdit 的子类重写 closeEvent，或者给它装一个事件过滤器拦 `QEvent::Close` 的写法也行，两种做法都是通的。

您要关全部的话，每个壳都是要被问一遍的，所以关闭以前，每个有改动的文档都会各问各的。

## 平铺和层叠，看不见的窗口不在名单里

两个排列函数调的都是 rearrange。两处的行号是 `qmdiarea.cpp:2471–2477` 和 `qmdiarea.cpp:2484–2487`。rearrange 收集名单的时候，不可见的子窗口直接跳过（`qmdiarea.cpp:902–903`），最小化而且没有卷起的也跳过，最大化的和卷起的（shaded，只剩标题栏的收起状态）还原成普通大小再摆（`qmdiarea.cpp:908–911`）。排列以前您不用手动收拾窗口，看不见的它不碰，挡着的它自己还原。

## 切到 TabbedView，当前的子窗口马上最大化

setViewMode(QMdiArea::TabbedView) 您一调，区域的顶部就立起一个标签条（`qmdiarea.cpp:1533`），当前的子窗口还原成普通的大小，跟着又最大化了（`qmdiarea.cpp:1556–1562`），其余的藏起来变成标签。您不想要自动最大化的话，给 QMdiArea 设的选项是 `QMdiArea::DontMaximizeSubWindowOnActivation`。切过去之后子窗口都不可见了，平铺和层叠再调也没有东西可摆了。

## subWindowActivated 什么时候响，nullptr 什么时候来

子窗口被激活了，信号就带着它发出来了（`qmdiarea.cpp:1049`）。活动窗口失活了而没有接替者，或者最后一个窗口关掉了，参数就成了 nullptr（`qmdiarea.cpp:1066`、`qmdiarea.cpp:1074`）。您要在槽函数的开头判空，关掉最后一个文档时拿到的就是它。

还有一处容易误会的地方：窗口已经是活动的，您再 setActiveSubWindow 同一个，源码里查到 `child == active` 就返回了，信号就不再响了。setActiveSubWindow 传 nullptr 也是合法的，做的是把当前的活动窗口失活（`qmdiarea.cpp:1807–1810`），槽里收到的是 nullptr，您照空指针处理。

## 跑一跑配套的工程

```bash
cmake -S src/examples/beginner/03-qtwidgets/71-qmdiarea-mdisubwindow-beginner -B build/qmdiarea-beginner
cmake --build build/qmdiarea-beginner
./build/qmdiarea-beginner/71-qmdiarea-mdisubwindow-beginner
```

窗口打开了以后，您看到的是一个 MDI 编辑器的架子。工具栏上有新建、层叠、平铺和关闭所有的按钮，文件菜单里也有关闭当前的入口。您点几次新建，点一下就多出了一个未命名 N 的编辑器，区域里它们各自占一块地盘。您点层叠，窗口一叠一地错开，每份的标题栏都露着。您点平铺，它们就等分着铺满了区域。窗口菜单的下半段列出了所有打开的文档，您点哪个，哪个就升到了前台。编辑菜单的复制和粘贴只对当前活动的编辑器生效，一个文档都没有的时候，关闭当前就是灰的了。

## 另见

- [速查：QMdiArea](/cheatsheet/03-qtwidgets/71-qmdiarea-mdisubwindow)，添加、排列、活动窗口和关闭的速查卡。
- [手册：QMainWindow](/beginner/03-qtwidgets/07-main-window-system)，主窗口的区域划分，QMdiArea 常放的位置。
- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，标签页式的多页容器。
- [教程：多份文档放在标签页、独立窗口还是 QMdiArea 子窗口里](/gui/09-documents-and-files/11-tabs-windows-or-mdi)，三种排法的取舍。
- [文档：QMdiArea（Qt 6）](https://doc.qt.io/qt-6/qmdiarea.html)，[QMdiSubWindow](https://doc.qt.io/qt-6/qmdisubwindow.html)。
