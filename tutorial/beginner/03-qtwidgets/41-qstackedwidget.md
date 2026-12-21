---
title: "QStackedWidget：堆叠页面与切换的细节"
description: "切换页面时两个入口为什么一个警告一个沉默，插入和删除页面时索引怎么挪、信号发不发，建议尺寸为什么按最大的页面算。行为对照 Qt 6.9.1 源码。"
classes:
  - QStackedWidget
  - QStackedLayout
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QStackedWidget：堆叠页面与切换的细节

QStackedWidget 管的是一叠页面，同一时刻只亮其中的一个，其余的全部藏着。它自己不带任何的导航界面，标签栏是 QTabWidget 的活儿，折叠面板交给了 QToolBox，咱们把页面和导航分开摆的时候用的就是它。QTabWidget 的页面区域，内部装的也是一个堆叠控件。

创建它您只要两步，咱们 new 一个出来，再把页面用 addWidget 一个一个地装进去，索引就从 0 开始排了：

```cpp
#include <QStackedWidget>

auto *stack = new QStackedWidget(this);
stack->addWidget(basicPage());    // 索引 0
stack->addWidget(networkPage());  // 索引 1
stack->setCurrentIndex(0);
connect(stack, &QStackedWidget::currentChanged,
        this, &SettingsDialog::onPageChanged);
```

这个壳是薄的一层，咱们能摸到的机制都住在它内部的 QStackedLayout 里。本页就把切换、增删和尺寸这几处顺着走了一遍。

## 切换的两个入口，一个警告一个沉默

您拿 `setCurrentWidget()` 切页的时候，传进去的指针并不在堆叠里，它就发了一条警告然后返回（`qstackedwidget.cpp:220–227`），原文里的字样是 “not contained in stack”。`setCurrentIndex()` 就没有这层的检查，您给了越界的索引，布局里 `widget(index)` 取回来的就是空指针，函数一声不响地直接返回（`qstackedlayout.cpp:277–280`）。切页没有反应的时候，您头一件事就是核对索引的合法性。

其实还有一处表现容易让人疑惑，您把索引设成当前的值，它是不发 `currentChanged` 的。入口处的守卫是 `!next || next == prev` 这一句，页面没有换人就直接返回了（`qstackedlayout.cpp:277–280`）。咱们的初始化逻辑要是靠信号来驱动，就得记得重复的 `setCurrentIndex()` 帮不上忙，刷新就得咱们自己调。

## 切换的内部，重绘被暂停，焦点跟着页面走

切换这件事比您想的要讲究，咱们看核心的那几行（`qstackedlayout.cpp:293–301`）：

```cpp
if (prev) {
    prev->clearFocus();
    if (d->stackingMode == StackOne)
        prev->hide();
}
d->index = index;
next->raise();
next->show();
```

整个切换包在父窗口的 `setUpdatesEnabled(false)` 和 `true` 之间（`qstackedlayout.cpp:281–288`、`329–330`），中间的状态进不了绘制，所以切页本身不闪。焦点这段才是容易出事的地方：切换前它记下了窗口的焦点控件，焦点落在旧页上的话，切完就替它安排了新家。头一个候选是新页里记着的焦点控件（`qstackedlayout.cpp:309–310`），找不到的话就沿焦点链扫一圈，挑头一个能 Tab、可见、可用的（`313–318`），最后兜底给的是新页本体（`323–324`）。表单类的页面切过去之后光标落在哪，由的就是这一段。`currentChanged` 是在末尾才发的，带的是新索引（`331`），您在槽里读到的一切都是切完之后的状态了。

## 插入和删除页面时，索引怎么挪，信号发不发

`insertWidget()` 的规则写在 `qstackedlayout.cpp:199–220`。越界的索引按追加算，负数也是这么处理。堆叠还空着的时候，新页直接上了位并且发出 `currentChanged`，所以您的第一页不用手动调 `setCurrentIndex()`。您插进去的位置不晚于当前索引的话，内部记的当前索引抬一格，当前的页面不换人，信号是不发的（`212–213`），导航控件靠 `currentChanged` 同步的话就不会被插入打扰。收尾的时候发出 `widgetAdded`，带的是新页的索引（`218`）。

删除绕了一站，`QStackedWidget::removeWidget()` 委托给 QLayout 的同名函数，后者找到了包装条目，随后的动作是 `delete takeAt(i)`（`qlayout.cpp:1297–1312`），删掉的其实是 QWidgetItem 这层包装，页面本体是完好的。后继的规则在 `takeAt` 里（`qstackedlayout.cpp:243–264`）：删的不是当前页、位置又在当前索引之前的话，索引就减了一格，信号是不发的（`257–259`）。删的正是当前页的话，堆叠里还有人就让同位置的新页补上来，删的是末位就取前一位（`249–253`）。删空了就直接发 `currentChanged(-1)`（`254–256`）。之后发出的 `widgetRemoved` 带的是删除前的索引（`260`），咱们维护“索引到页面名”这类映射靠的就是它。

所有权您要单独留心，removeWidget 的注释写明页面不会被删除，父对象和父窗口也都还是原来的堆叠控件（`qstackedwidget.cpp:163–177`）。您想复用这个页面，删完了补一句 `setParent(nullptr)` 就行。您不要它了，就紧接着 delete 了指针，或者一开始就把生命周期交给了对象树。

## 空容器里 currentIndex 是 -1

堆叠里一个页面都没有的时候，`currentIndex()` 返回的是 -1，`widget(-1)` 取回来的就是空指针。源码里对这个空掉的情况写了明确的分支，您删掉最后一页走的就是它（`qstackedlayout.cpp:253–256`）。您要是没查 `count()` 就拿 `widget(currentIndex())` 接着用，程序会崩的。防御的写法只要一句，取指针以前看一眼 `count() > 0` 就够了。

## 建议尺寸取所有页面的最大值

`sizeHint()` 的计算从零起步，逐页取 `expandedTo` 的最大值（`qstackedlayout.cpp:416–432`），`minimumSize()` 也是同样的算法（`437–447`）。后果您一用就能感到：有一页只有几行输入框，另一页装了满满一整棵树，堆叠控件就按大树那一页的尺寸向父布局汇报了，小页面切过去的时候留白一大片，不过窗口不会切一次就跳一次尺寸。您想让窗口跟着当前页收缩，就在 `currentChanged` 的槽里调 `adjustSize()`，或者把那一页某个轴的尺寸策略设成 Ignored，sizeHint 的计算里被 Ignored 的轴按零计入（`425–428`）。

## 给堆叠配一个导航控件

堆叠自己不带导航的，咱们配 QComboBox 或者 QListWidget 都只要一行信号连接，两边的索引也是天生对齐的：

```cpp
auto *nav = new QListWidget;
nav->addItems({"个人信息", "网络设置", "外观"});
connect(nav, &QListWidget::currentRowChanged,
        stack, &QStackedWidget::setCurrentIndex);
```

换 QComboBox 的话，把 `currentIndexChanged` 连到同一个槽就行了。您要是让两个导航控件同时控制一个堆叠，切换的时候记得互相同步当前项，同步的动作包在 `blockSignals(true)` 里，循环触发就断在了这一步。布局上您把导航控件放在左侧定个宽度，堆叠控件占了剩下的空间，QSplitter 能让您拖动比例。

## 跑一跑配套的工程

入门示例是笔者搭的一个“系统偏好设置”风格的窗口，左侧是 QListWidget 的导航列表，顶部还有一排 QComboBox 是用来快速跳转的，右侧的堆叠控件装了五个页面。

```bash
cmake -S src/examples/beginner/03-qtwidgets/41-qstackedwidget-beginner -B build/41-qstackedwidget-beginner
cmake --build build/41-qstackedwidget-beginner
./build/41-qstackedwidget-beginner/41-qstackedwidget-beginner
```

窗口起来了之后，您点左侧列表里的“网络设置”，右侧的内容就换成了网络设置那一页，顶部的下拉框也跟着停在同一项上了。反过来您从下拉框挑“关于”，左侧的选中项和右侧的页面一起换过去，这就是两个导航控件互相同步、又都连着堆叠控件的样子。

## 另见

- [速查：QStackedWidget](/cheatsheet/03-qtwidgets/41-qstackedwidget)，创建、切换、导航搭配和增删页面的速查卡。
- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，自带标签栏的多页容器。
- [手册：QToolBox](/beginner/03-qtwidgets/43-qtoolbox)，折叠面板式的多页容器。
- [手册：QSplitter](/beginner/03-qtwidgets/42-qsplitter)，拖杆分尺寸的容器。
- [教程：选项太多时，比较 QTabWidget、QStackedWidget 与 QToolBox](/gui/08-window-commands-dialogs/07-tabs-versus-stack-versus-toolbox)，同一叠页面装进三种容器的比较。
- [教程：选项卡、侧边导航和逐步引导的取舍](/gui/03-task-and-structure/10-tabs-sidebar-or-wizard)，按任务长度选多页容器。
- [文档：QStackedWidget（Qt 6）](https://doc.qt.io/qt-6/qstackedwidget.html)，[QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html)。
