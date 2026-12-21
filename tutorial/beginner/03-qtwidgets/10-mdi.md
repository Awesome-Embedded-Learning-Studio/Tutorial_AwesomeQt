---
title: "QMdiArea：子窗口、排列和关闭的归属"
description: "addSubWindow 自动包的那一层为什么一关就删，内容控件自己也能拦下关闭，最后一个子窗口关掉后信号带的是空指针，子窗口最大化后标题栏的东西为什么搬进了主窗口菜单栏。行为对照 Qt 6.9.1 源码。"
classes:
  - QMdiArea
  - QMdiSubWindow
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMdiArea：子窗口、排列和关闭的归属

QMdiArea 是主窗口里的多文档区域，您往里面放多少个子窗口，它们的活动范围就限制在这块区域的边界之内，拖拽、层叠、级联和平铺的动作也都在这里发生。同类的活儿交给 QTabWidget 也能干，不过标签页一次只能露出一份文档，子窗口要并排对比的时候它就帮不上您的忙了，两种排法的取舍，[教材的那篇对比](/gui/09-documents-and-files/11-tabs-windows-or-mdi)里讲得更细，您可以翻过去看。

创建它您只要两行，区域安成主窗口的中央控件，再往里面添子窗口就行了：

```cpp
#include <QMdiArea>
#include <QMdiSubWindow>
#include <QTextEdit>

auto *mdiArea = new QMdiArea(this);
setCentralWidget(mdiArea);

auto *editor = new QTextEdit;
auto *subWin = mdiArea->addSubWindow(editor);
subWin->setWindowTitle("文档 1");
subWin->show();  // 没有这句，区域里什么都看不见
```

## addSubWindow 自动包的那一层，一关就删

您调 `addSubWindow(editor)` 传进去的是一个普通控件，出来的却是一个带标题栏和系统按钮的 QMdiSubWindow。包装器是 QMdiArea 替您建的，传进去的不是子窗口，它就建一个新的 QMdiSubWindow，接着就给包装器挂上 `Qt::WA_DeleteOnClose` 的属性，再把您的控件装进去（`qmdiarea.cpp:1962–1966`）。挂了这个属性，用户点关闭的时候，包装器连同里面的编辑器一起销毁，源码里的 closeEvent 在收尾的地方查的就是属性（`qmdisubwindow.cpp:3001–3005`），销毁走的还是 QWidget 自己的机制。

所以咱们平时写的模式里，关闭即销毁是出厂的行为，您不用再补一句 `setAttribute(Qt::WA_DeleteOnClose)`。岔路出在自己建包装器的写法上，您 `new QMdiSubWindow` 之后再交给 `addSubWindow()`，自动挂属性的那段代码就不会走到，用户点了关闭，子窗口只是藏了起来，对象和里面的内容还留在内存里，`subWindowList()` 的结果里也还站着它。走自己建的路线，属性就得您亲手挂上。

## 内容控件的 closeEvent 也能拦下关闭

您想给用户留一次保存确认的机会，拦的位置有两个选择，包装器的一层和内容控件的一层。咱们跟着源码看关闭事件的走法。事件进来了之后，头一件做的事是转交，QMdiSubWindow 的 closeEvent 调的是 `d->baseWidget->close()`，把一份关闭事件送给里面的控件（`qmdisubwindow.cpp:2990–2996`）。控件在自己的 closeEvent 里 `ignore()` 的话，`close()` 就返回了 false，包装器也跟着 ignore 了，窗口留在原地，删除的那一步根本走不到。

这一层看明白了，确认的逻辑写在内容控件的 closeEvent 里也能拦住整个关闭，而且只弹一次。写在包装器的一层也行，不过内容控件的 `close()` 照样会触发，两层都放确认的代码，用户就得连着见两个对话框了。咱们给的纪律只有一条，确认只写在其中的一层里，另一层什么都别放。改过没改不用您自己记，QTextEdit 底下的 QTextDocument 自带 `isModified()`，保存完调 `setModified(false)` 就复位了，教材的《关闭改过的文档：另存失败和取消退出后保留哪些内容》一篇，讲的是同一件事在顶级窗口上的走法。

## 级联和平铺，两行排完所有子窗口

子窗口多了，您手动摆位置就不现实了。QMdiArea 内置了两种排法，`cascadeSubWindows()` 把子窗口沿右下方的方向一段一段错开，每份的标题栏都露在外面，`tileSubWindows()` 把可用的面积切给每份子窗口，一份一块地互不重叠（`qmdiarea.cpp:2471–2487`）。函数返回的时候，子窗口就站到了新的位置上，您把两个函数接到菜单项上，用户点了就排。

排法和视图模式是两套的开关。`setViewMode(QMdiArea::TabbedView)` 把子窗口收进顶部的标签栏，外观贴近的是 QTabWidget，底层的管理机制没换，用户想回自由拖拽的样子，再调 `setViewMode(QMdiArea::SubWindowView)` 就行了（`qmdiarea.cpp:1521`）。定了不再切换的界面，用 QTabWidget 就省事了，[教材的那篇对比](/gui/09-documents-and-files/11-tabs-windows-or-mdi)里咱们摆过表格。

配着排法用的还有一个列表。`subWindowList()` 返回当前的全部子窗口，排序的方式是参数给的，`CreationOrder` 按创建的顺序，`StackingOrder` 按层叠的顺序，`ActivationHistoryOrder` 按最近激活的历史排（`qmdiarea.h:41–44`）。您做窗口菜单列文档的时候，创建的顺序就够用了。

## 最后一个子窗口关掉后，信号带的是 nullptr

`subWindowActivated(QMdiSubWindow *)` 是您跟住当前文档的地方，状态栏显示的文档名、窗口菜单的勾，靠的就是它来更新。它的参数可能为空，区域里最后一个活动子窗口没了的时候，槽函数收到的就是 nullptr（`qmdiarea.cpp:1066`、`qmdiarea.cpp:1074`），两处都是区域内部把 active 清空之后直接把空指针发了出来。所以槽函数的入口必须判空，判出来是空的就切到无文档的界面，直接调 `windowTitle()` 的话，您的程序当场就崩了。

```cpp
connect(mdiArea, &QMdiArea::subWindowActivated,
        this, [this](QMdiSubWindow *subWin) {
    if (!subWin) {
        m_statusLabel->setText("没有打开的文档");
        return;
    }
    m_statusLabel->setText("当前文档: " + subWin->windowTitle());
});
```

## 关闭的过程里，信号来得比销毁早

您在槽函数里遍历 `subWindowList()` 之前，还得知道一个时序的事，子窗口关闭的时候，区域会把别的子窗口激活，激活的信号就在被关的子窗口销毁之前发出来（`qmdiarea.cpp:1853–1859`，文档的注释里明说过）。`closeAllSubWindows()` 批量关闭的时候，激活的信号会一份一份地反复来，全部关完了才以一次 nullptr 收尾。

后果落在了您的两处代码上。头一处是列表的事，槽函数里拿到的列表可能还包含即将销毁的窗口，对它们调用方法就是在碰悬垂的指针，您要长期持有子窗口的指针，就得换成 `QPointer<QMdiSubWindow>` 的写法，对象一析构它就自动置空了。另一处是重活的事，槽函数里要是有重建菜单、刷列表一类的活，批量关闭会让它们跑了一遍又一遍，惯用的挡法是关闭之前设一个标志位，槽函数见到了标志就返回，`closeAllSubWindows()` 返回之后您再清标志补一次刷新。Qt 自己的内部代码也防了同一件事，关闭之前它把子窗口的列表复制了一份才遍历，注释里写明是怕 close 的过程改了列表（`qmdiarea.cpp:1870–1873`）。

## 子窗口最大化后，标题栏的东西搬进了菜单栏

您的子窗口一最大化，样子就变了，自己的标题栏收起来，窗口的图标出现在主窗口菜单栏的最左角，最小化、还原和关闭的三个按钮出现在最右角。咱们看干活的是谁，是 QMdiSubWindow 内部的 ControlContainer，最大化的时候它把图标的标签用 `setCornerWidget` 放进菜单栏的左上角，把控件的按钮放进右上角，还原的时候原样摘下来（`qmdisubwindow.cpp:748–770`）。

这套搬运是有前提的，咱们把判断照源码列出来，子窗口得是最大化的状态，视图模式不能是 TabbedView 的，所在顶层窗口的菜单栏得可见（`qmdisubwindow.cpp:735`、`qmdisubwindow.cpp:1751–1757`）。所以标签页模式下您看不到这套动作。公开的 API 里找不到拦截它的开关，`DontMaximizeSubWindowOnActivation` 管的是激活新子窗口时跟不跟着最大化，是另一件事了，菜单栏的接管它管不到。您不想要图标和按钮进菜单栏，就得放弃子窗口的系统菜单和那几个按钮，给包装器带上 `Qt::CustomizeWindowHint` 一类的自定义标志，源码里只有在没带自定义标志的时候它才自动补全标准的按钮（`qmdisubwindow.cpp:1369` 附近初始化 ControlContainer 的分支），代价和收益您掂量着来。

## 跑一跑配套的工程

配套的工程是一个带菜单栏和工具栏的多文档文本编辑器，启动了之后就有两个子窗口，并且替您级联摆好了。

```bash
cmake -S src/examples/beginner/03-qtwidgets/10-mdi-beginner -B build/10-mdi-beginner
cmake --build build/10-mdi-beginner
./build/10-mdi-beginner/10-mdi-beginner
```

窗口打开了之后，您可以看到两个子窗口沿右下的方向错开，底部状态栏的左边是当前文档的名字，右边是文档的总数。工具栏上的按钮对应本页讲过的几处，新建文档的按钮添一个子窗口，级联排列和平铺排列的按钮切换布局，下一个和上一个是子窗口之间的轮转，标签页模式和子窗口模式切换的是视图。您往一个文档里敲几个字再关掉它，状态栏和窗口菜单就跟着变了，文件菜单里的关闭所有文档会一份一份收干净，状态栏停在没有打开的文档。

## 另见

- [速查：QMdiArea](/cheatsheet/03-qtwidgets/10-mdi)，创建子窗口、排列和信号的速查卡。
- [手册：QMainWindow](/beginner/03-qtwidgets/07-main-window-system)，QMdiArea 通常安在它的中央控件位置。
- [手册：QTextEdit](/beginner/03-qtwidgets/23-qtextedit)，子窗口里最常放的内容控件。
- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，一次看一份文档的多文档方案。
- [教程：多份文档放在标签页、独立窗口还是 QMdiArea 子窗口里](/gui/09-documents-and-files/11-tabs-windows-or-mdi)，三种排法摆在一起比。
- [教程：关闭改过的文档：另存失败和取消退出后保留哪些内容](/gui/09-documents-and-files/09-close-modified-document)，关闭确认在顶级窗口上的走法。
- [教程：谁能改动当前文档：区分界面状态、业务数据和持久化记录](/gui/17-apps-that-change/02-who-may-change-the-document)，修改标记该挂在哪一层。
- [教程：给每份文档分配独立的撤销历史](/gui/10-text-editing-and-search/08-undo-stack-per-document)，每份子窗口各自的那份撤销栈。
- [文档：QMdiArea（Qt 6）](https://doc.qt.io/qt-6/qmdiarea.html)，[QMdiSubWindow](https://doc.qt.io/qt-6/qmdisubwindow.html)，[QCloseEvent](https://doc.qt.io/qt-6/qcloseevent.html)。
