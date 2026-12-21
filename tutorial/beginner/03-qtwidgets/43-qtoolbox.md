---
title: "QToolBox：折叠面板的切换、禁用与移除"
description: "标题栏点下去走的是哪条路，面板折叠时发生的是什么，removeItem 之后控件归谁，禁用当前展开的面板时接盘的怎么挑。行为对照 Qt 6.9.1 源码。"
classes:
  - QToolBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QToolBox：折叠面板的切换、禁用与移除

QToolBox 是一列从上往下摞起来的折叠面板，您点某个面板的标题，它的内容撑开，其余的面板收回去，同一时刻只有一块内容是展开的。页面的叠放和翻页它和 QTabWidget 是同类，区别在于 QTabWidget 只看得见当前的标签，而 QToolBox 的全部标题都竖着排在那里，分类的名称您一眼就能扫完，侧边栏的工具面板常用它。

创建它您就是往里加页面，每个页面配一个您起好名字的标题：

```cpp
#include <QToolBox>
#include <QScrollArea>

auto *toolbox = new QToolBox(this);
toolbox->addItem(brushPage, "画笔工具");
toolbox->addItem(shapePage, "形状工具");
toolbox->addItem(textPage, "文字工具");
connect(toolbox, &QToolBox::currentChanged,
        this, &MainWindow::onPanelSwitched);
```

## 标题栏点下去，走的是一条 setCurrentIndex 的路

您点一个标题，对应的面板就展开了，看着像是标题栏自带的翻页逻辑，其实那排标题是一批按钮。每个面板的标题是 qtoolbox.cpp 文件内部私有的 QToolBoxButton，继承的是 QAbstractButton（`qtoolbox.cpp:25`），它出厂就设了 `Qt::NoFocus`（`qtoolbox.cpp:34`），不给键盘的焦点留位置，您的 Tab 键路过工具箱的时候不停在标题上。

按钮被点之后发出的是 `clicked`，它在 insertItem 里被连到了内部的 `_q_buttonClicked`（`qtoolbox.cpp:321`）。这个槽按发送者找到对应的面板，拿它的索引去调 `setCurrentIndex`（`qtoolbox.cpp:359–374`），所以您点标题和您在代码里写 `setCurrentIndex(i)`，走的是同一个函数。

同一个函数里有一处早退值得您留意：

```cpp
QToolBoxPrivate::Page *c = d->page(index);
if (!c || d->currentPage == c)
    return;
```

索引越界它静默地返回，要切的就是当前页它也静默地返回（`qtoolbox.cpp:391–392`）。您对着已展开的面板的标题再点一下，函数在早退处就出去了，`currentChanged` 一个都不发的，“再点一次收起面板”的交互在这里走不通。您想做点击收起的体验，只能由您在信号外面自己接一层，比如连 `currentChanged` 之外再接管标题的点击，或者干脆换成自己画的折叠面板。

## 面板的折叠是隐藏，展开是显示，页面本体一直都在

您的页面加进去之后不是直接放在工具箱里的，咱们看到每一页都被包进一个 QScrollArea，滚动区设了 `setWidgetResizable(true)`，边框去掉了，创建出来就是隐藏的（`qtoolbox.cpp:323–327`）。切换的时候做的只有两件事，旧页的滚动区 hide，新页的滚动区 show（`qtoolbox.cpp:394–401`），页面本体销毁了没有？没有，它其实一直待在滚动区里。咱们在页面上看到的东西没有变少。

这一点对您有两个影响。一个是面板收着的时候，里面的控件不显示但都活着，挂在上面的定时器照样跑，您有费资源的后台操作就别让它一直开着，就在 `currentChanged` 的槽里把它收一下。另一个是页面的初始化只在构造里跑了一次，指望每次展开都刷新数据的话，您得自己在 `currentChanged` 的槽里做。

还有一处是加页面时自动发生的。头一页加进去的当下就 `setCurrentIndex(0)`（`qtoolbox.cpp:337–338`），哪怕您后面还要继续加，头一页已经被点亮了，`currentChanged` 也就带上索引 0 发了出去。您的槽里有依赖页面就绪的逻辑，得留意它触发的时候后面的页还没加进去。往中间插页面走的是另一条路，整个布局会删掉了重建一遍，当前页的索引被挤动的时候，它会拿旧页面的新索引补一次 `setCurrentIndex`（`qtoolbox.cpp:340–349`），当前页跟着往后挪了一位，`currentChanged` 咱们也能听到响。

## removeItem 之后，控件还在您手里

您调 `removeItem(i)` 把一个面板撤下来，它的标题和滚动区从工具箱里消失了，它的页面本体没有删，还在您的手里。源码做的是把页面从内部的列表里摘掉，再把它重新认到工具箱的名下当子对象（`qtoolbox.cpp:453–463`），您的指针照样能用。想彻底放手的话，您得自己 delete：

```cpp
QWidget *removed = toolbox->widget(1);
toolbox->removeItem(1);
delete removed;
```

页面不走 removeItem、直接被 delete 的话，是它发出的 destroyed 信号触发内部清理来收场的（`qtoolbox.cpp:423–437`）。删的是当前页，工具箱跳到了 0 号页上去（`qtoolbox.cpp:442–445`），删的是最后一页，列表空了，咱们听到的 `currentChanged` 是带着负一发出来的（`qtoolbox.cpp:441`）。您的槽拿索引去查页面以前，要把负一的值挡在外面。

## 禁用当前展开的面板，工具箱自己挑一块接盘

`setItemEnabled(i, false)` 禁用的是那页的标题按钮（`qtoolbox.cpp:551`），标题的颜色变灰了，您的点击没了反应。逐项的属性也是一样，`setItemText`、`setItemIcon`、`setItemToolTip` 都是转发给标题按钮存的（`qtoolbox.cpp:587–601`），`isItemEnabled` 读的同样是按钮的可用状态（`qtoolbox.cpp:629`），按钮就是每页属性唯一的存放处，工具箱自己不维护别的表，咱们查属性都到按钮身上查。

看点在您禁用的是当前展开的那一页。工具箱不会让一块灰掉的标题顶着展开态，它从禁用的页往下，一页一页地试，碰上可用的就让它的标题接盘，往下走不通了再向上折返着找（`qtoolbox.cpp:552–569`）。这一趟走下来 `currentChanged` 是会发的，您的槽里记着旧索引的逻辑要意识到切换不是您亲手发的 `setCurrentIndex` 带出来的。所有的页都被禁了的话，这一趟试探空手而回，原索引传回去被同页的早退挡下，展开态留在禁用的页上，界面也就停在了那里，等您放开某一页。

## 跑一跑配套的工程

入门示例是一个系统控制面板样子的窗口，左边是四块折叠的面板，右边是一块日志的区域，您的每一步操作在日志里都有记录。咱们跟着日志走一遍。

```bash
cmake -S src/examples/beginner/03-qtwidgets/43-qtoolbox-beginner -B build/qtoolbox-beginner
cmake --build build/qtoolbox-beginner
./build/qtoolbox-beginner/43-qtoolbox-beginner
```

- 您启动它，日志里出现两条启动记录，高级选项的标题是灰的，点它没有反应。
- 您点显示设置之外的标题，旧面板收起，新面板撑开，日志里记下切换到了哪个面板。
- 您勾上底部“启用高级选项”的复选框，灰掉的标题亮了，工具箱自己跳过去把那一页展开，日志里能看到这条切换记录。

进阶示例演示的是样式表和动态的增删，完整的玩法见页尾另见里的教材篇目。它的工程在 `src/examples/advanced/03-qtwidgets/43-qtoolbox-advanced`，构建和运行的命令您照上面写，把路径换成它的就行。

## 另见

- [速查：QToolBox](/cheatsheet/03-qtwidgets/43-qtoolbox)，添加面板、切换、禁用和移除的速查卡。
- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，标签页容器，和 QToolBox 同管一叠页面。
- [手册：QStackedWidget](/beginner/03-qtwidgets/41-qstackedwidget)，不带导航的页面叠放，导航归您配。
- [手册：QScrollArea](/beginner/03-qtwidgets/44-qscrollarea)，包住每一页的滚动容器。
- [教程：选项太多时，比较 QTabWidget、QStackedWidget 与 QToolBox](/gui/08-window-commands-dialogs/07-tabs-versus-stack-versus-toolbox)，三种容器跑通了比的翻页行为。
- [文档：QToolBox（Qt 6）](https://doc.qt.io/qt-6/qtoolbox.html)，[QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html)，[QStyleOptionToolBox](https://doc.qt.io/qt-6/qstyleoptiontoolbox.html)。
