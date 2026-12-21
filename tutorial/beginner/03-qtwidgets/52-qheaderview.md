---
title: "QHeaderView：列宽、列号和排序箭头"
description: "这一页讲列宽的五个档位、Stretch 怎么分宽度、程序调宽和用户拖动为什么走同一个函数、逻辑索引和视觉索引怎么换算、隐藏列的尺寸记忆、排序箭头和排序接线的分工。行为对照 Qt 6.9.1 源码。"
classes:
  - QHeaderView
  - QTableView
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QHeaderView：列宽、列号和排序箭头

QHeaderView 是 Qt 里的表头控件，表格顶上画列名、可拖宽、可排序的表头条就是它，您用 `horizontalHeader()` 拿到的是水平表头，用 `verticalHeader()` 拿到的是垂直的。表头的数据是问模型要的，每个分区的文字都从模型的 `headerData()` 读，它只管您看到的分区排多宽、排第几、点了给谁发信号。

它和视图的分工是这样的：QTableView 管数据格子的显示，QHeaderView 管格子外头的框架，两个对象的配合靠几条信号来衔接。创建和最常用的几行配置放在一起，您照着就能用起来：

```cpp
#include <QHeaderView>
#include <QTableView>

auto *header = tableView->horizontalHeader();
header->setSectionResizeMode(0, QHeaderView::ResizeToContents); // 编号列贴内容
header->setSectionResizeMode(1, QHeaderView::Fixed);
header->resizeSection(1, 120);                                  // 名称列固定 120
header->setStretchLastSection(true);                            // 末列吃掉剩余宽度
header->setSortIndicator(0, Qt::AscendingOrder);                // 第 0 列画升序箭头
```

## 列宽有五个档位，全局一句会覆盖逐列的设置

`setSectionResizeMode()` 的档位有五个：Interactive 用户可拖、程序也可改，Fixed 固定了拖不动，Stretch 平分了剩余宽度，ResizeToContents 按的是内容算，Custom 只是 Fixed 的别名。您平时拖得动的 Interactive 就是出厂值。

这个函数的重载有两个，覆盖关系是容易让您愣一下的地方。单参数的版本把所有列设成同一种模式，实现里拿列数重置了两个计数器，拉伸列和按内容的列各归各（`qheaderview.cpp:1231–1236`）。所以您要是逐列设过策略，之后又调了一次单参数版本，逐列的设置就全没了。双参数的版本只动指定的列，按新旧模式增减了计数（`qheaderview.cpp:1264–1290`），安全的混搭靠它来做。

还有一处例外您得知道：`stretchLastSection()` 开着的时候，末列自己设的模式会被无视，源码的文档注释写明了这件事（`qheaderview.cpp:1256–1258`），而它的出厂值是 `false`（`qheaderview_p.h:70`）。您给末列写了 `Fixed` 又发现它跟着窗口缩放，查查是不是哪里开了 `setStretchLastSection(true)`。

## Stretch 平分剩余宽度，零头给了排在前面的列

几列设了 Stretch，视口一变它们就重新分了宽度。分的算法在私有的 `resizeSections` 里，咱们把分配的几行看一眼（`qheaderview.cpp:3733–3741`）：

```cpp
int stretchSectionLength = -1;
int pixelReminder = 0;
if (numberOfStretchedSections > 0 && lengthToStretch > 0) { // we have room to stretch in
    int hintLengthForEveryStretchedSection = lengthToStretch / numberOfStretchedSections;
    stretchSectionLength = qMax(hintLengthForEveryStretchedSection, q->minimumSectionSize());
    pixelReminder = lengthToStretch % numberOfStretchedSections;
}
```

非拉伸列的宽度从总长里逐个扣掉，剩下的除以拉伸列数就是基准，每列的下限守住 `minimumSectionSize()`。除不尽的零头存进 `pixelReminder`，后面的循环里逐列加一像素直到用完（`qheaderview.cpp:3769–3772`）。咱们拿三列分十像素做例子，每列分到的基准是三像素，排最前头的列多拿了一像素。零头不做四舍五入的处理，排在前面的列吃加成，您对不齐像素的时候，根子在分配的规则里。

## 程序调宽和用户拖动走的是同一个函数

您在代码里调 `resizeSection()`，进来它就把尺寸夹在了最小和最大之间（`qheaderview.cpp:870–871`）。列要是正藏着的话，尺寸就不进条目表了，改存进 `hiddenSectionSize` 的映射里（`qheaderview.cpp:871–874`），等它重新显示了再放回去。末列要是在被拉伸的话，尺寸就另记了一份 `lastSectionSize`（`qheaderview.cpp:892–893`），视口一变它接着吃剩余的宽度。

用户拖表头的分隔线时，落点也到了同一个函数里，咱们看非级联分支的三行代码（`qheaderview.cpp:2708–2710`）：

```cpp
int delta = d->reverse() ? d->firstPos - pos : pos - d->firstPos;
int newsize = qBound(minimumSectionSize(), d->originalSize + delta, maximumSectionSize());
resizeSection(d->section, newsize);
```

手势拿按下时记下的原始宽度加位移，把上下限再夹了一遍，最后调的还是 `resizeSection()`。所以您接管 `sectionResized` 信号重算什么的时候，您分不清这次调用来自代码还是拖动，其实也不需要分，两条路在同一个函数里会合了。

## 列号有两套，没人动过列时它们是同一个数

模型给列发的编号咱们叫它逻辑索引，屏幕上排第几的是视觉索引，表头管的就是这两套的换算。用户拖列换位动的只是视觉索引，模型的列号永远不变。

实现比您想的懒得多，`visualIndex()` 开头就有个直通的捷径（`qheaderview.cpp:1083–1088`）：

```cpp
if (d->visualIndices.isEmpty()) { // nothing has been moved, so we have no mapping
    if (logicalIndex < d->sectionCount())
        return logicalIndex;
} else if (logicalIndex < d->visualIndices.size()) {
```

没人动过列的时候，映射数组是空的，逻辑索引就原样返回了，两套编号此时就是同一个数了。一旦有列被移动过了，两张互相反查的数组才建起来。您要问用户动没动过列，`sectionsMoved()` 查的就是映射数组空不空。

换位默认是关的，`movableSections` 的出厂值是 `false`（`qheaderview_p.h:67`），您写一句 `setSectionsMovable(true)` 才放开。第一列另有豁免：私有的 `allowUserMoveOfSection0` 注释写明表格视图为真、树视图为假（`qheaderview_p.h:73`），所以表格的第一列默认拖得动，树的第一列拖不动，放开它要您调 `setFirstSectionMovable(true)`。

## 隐藏的列尺寸有记忆，显示回来是原来的宽

咱们看 `hideSection()`，它在藏列以前把当前的宽度取出来存进了 `hiddenSectionSize`（`qheaderview.cpp:1023–1026`）：

```cpp
int size = d->headerSectionSize(visual);
if (!d->hasAutoResizeSections())
    resizeSection(logicalIndex, 0);
d->hiddenSectionSize.insert(logicalIndex, size);
```

显示回来的时候，存过的尺寸放回去，没存过的拿 `defaultSectionSize` 兜底（`qheaderview.cpp:1032–1035`）。藏着的列您查 `sectionSize()` 报的是 0（`qheaderview.cpp:634–635`），所以总长的计算里不含它。模型侧的世界一点没变，`columnCount()` 还是原来的数，被藏的列数据照在。

所以遍历可见列的时候，您用 `isSectionHidden()` 过滤一遍。拿用户看到的第几列去调 `hideSection()` 是错的，接口吃的是逻辑索引，您得用 `logicalIndex()` 转一道。

## 排序箭头只是显示件，排序的接线在视图手里

您点表头，箭头翻了，数据纹丝不动了，这是最常让人困惑的一处。原因咱们分开看：箭头是归 QHeaderView 管的，排序是归视图管的。

咱们把点击翻转的判定翻出来看，它的家在 `mouseReleaseEvent` 里，所以门槛是列可点击、按下松开又落回了同一列（`qheaderview.cpp:2831–2851`），它压根不看箭头的显示开关。翻转的活交给 `flipSortIndicator()`，默认的是升序起跳，模型的 `Qt::InitialSortOrderRole` 能改每列的初值（`qheaderview.cpp:3853–3877`）。`setSortIndicator()` 自己只改了内部状态再发出 `sortIndicatorChanged`，排序它是不做的（`qheaderview.cpp:1404–1433`），传 -1 的话还能把箭头收掉。

接信号去排序的是视图。`QTableViewPrivate::sortIndicatorChanged` 的槽体就一句 `model->sort()`（`qtableview.cpp:1021–1023`），而排序的接线只在您写了 `setSortingEnabled(true)` 的时候才建立（`qtableview.cpp:2732–2746`）。所以箭头翻了数据不动的话，就是接线没接上的缘故，您补一句 `tableView->setSortingEnabled(true)` 就通了。您手动管理排序也行，自己把 `sortIndicatorChanged` 连到代理模型的 `sort()` 上，效果是一样的。

尺寸的事也说一下。ResizeToContents 的精度出厂是一千，私有头的初始化写在那里（`qheaderview_p.h:87`），意思是最多掂量一千行的内容。表头自己是不扫模型的，它把问题转给所在视图的 `sizeHintForColumn()` 或 `sizeHintForRow()`（`qheaderview.cpp:4138–4145`），数行数的活在 `QTableView::sizeHintForColumn` 的循环里，数到精度值就停了下来（`qtableview.cpp:2499–2506`）。百万行的表要是卡在按内容算宽上，您调 `setResizeContentsPrecision()` 就帮得了忙。

## 默认列宽和最小列宽都问样式

您没设过任何尺寸的时候，列宽就是从样式来的。横表头问的是 `PM_HeaderDefaultSectionSizeHorizontal`，竖表头问的是 Vertical（`qheaderview.cpp:4033–4042`），您调了 `setDefaultSectionSize()` 就立起自定义标志，`resetDefaultSectionSize()` 再把裁定权交还给了样式。最小宽度的出厂值是 -1，真取值的时候横表头按字体最宽字符加了两倍 `PM_HeaderMargin`，竖表头按的是字高加边距（`qheaderview.cpp:1613–1621`）。所有档位的列宽都守住该下限，Stretch 分配时的 `qMax` 也是对着它的。

## 换表头会删掉旧的，恢复状态会代发一次排序信号

您想自定义绘制表头，就继承 QHeaderView 重写了 `paintSection()`，装进视图时用的是 `setHorizontalHeader()`。视图对旧表头是不留情的，新的装进来，旧的和 `this` 是父子关系就直接 `delete`（`qtableview.cpp:1368–1377`），所以旧表头上设的列宽策略、排序指示器全丢了，您要在新表头上重设。装好的表头归视图管，析构您不用操心。

您用 `saveState()` 与 `restoreState()` 存取的是整套表头状态，里头有列宽、有换列的映射、有隐藏列和它的尺寸记忆，排序指示器也收了进去。恢复完成的时候它额外发出一次 `sortIndicatorChanged`（`qheaderview.cpp:1849`），视图要是已经接上了排序线，恢复状态就当场触发一次排序了。您只想还原外观、不想让数据重排的话，您把恢复安排在 `setSortingEnabled(true)` 以前，时序就安全了。

## 跑一跑配套的工程

入门示例是商品清单的窗口，左边摆的是表格，右边摆的是控制面板。表头咱们用的是自定义的子类，每个分区名左边画了一个小色块。三个分组各演示了一类用法：四个按钮切换全局的列宽档位，六个复选框管各列的藏与显，下拉框加两个按钮设的是排序指示器。

```bash
cmake -S src/examples/beginner/03-qtwidgets/52-qheaderview-beginner -B build/52-qheaderview-beginner
cmake --build build/52-qheaderview-beginner
./build/52-qheaderview-beginner/52-qheaderview-beginner
```

窗口跑起来了之后，您能在表格里做的事有：

- 您点表头，箭头翻了，行序也跟着重排了，因为示例开了 `setSortingEnabled(true)`。
- 取消勾选某列的复选框，该列就消失了，重新勾上了，列宽还是原来的宽，尺寸记忆生效了。
- 您点“固定模式”给所有列上了 Fixed，再试着拖表头的话，拖不动了。点回“交互模式”就恢复了。
- 您缩放窗口，末列跟着吃掉剩余的宽度，起作用的是 `setStretchLastSection(true)`。

进阶示例演示的是一只分组表头，四列分成了两组，组头是合并出来的大格，咱们拿它看断层。

```bash
cmake -S src/examples/advanced/03-qtwidgets/52-qheaderview-advanced -B build/52-qheaderview-advanced
cmake --build build/52-qheaderview-advanced
./build/52-qheaderview-advanced/52-qheaderview-advanced
```

您点表头，箭头翻了，数据是不动的，示例自己开着箭头的显示却没开排序的接线，本页讲过的断层在这儿看得见。您补一句 `setSortingEnabled(true)` 再编译运行，排序就接活了。您拖动列宽，分组条就跟着伸缩了，因为分组表头接了 `sectionResized` 信号去重绘。

## 另见

- [速查：QHeaderView](/cheatsheet/03-qtwidgets/52-qheaderview)，列宽、排序、藏列和状态存取的速查卡。
- [手册：QTableView](/beginner/03-qtwidgets/51-qtableview)，模型驱动的表格和它的表头接线。
- [教程：列宽、隐藏列和排序提示：QHeaderView 的取舍](/gui/11-views-of-one-dataset/11-qheaderview-tradeoffs)，四档列宽模式和排序提示上手试。
- [文档：QHeaderView（Qt 6）](https://doc.qt.io/qt-6/qheaderview.html)，[QTableView（Qt 6）](https://doc.qt.io/qt-6/qtableview.html)，[QSortFilterProxyModel（Qt 6）](https://doc.qt.io/qt-6/qsortfilterproxymodel.html)。
