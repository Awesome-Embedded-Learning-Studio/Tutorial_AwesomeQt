---
title: "QTableView：模型驱动的表格、表头和合并格"
description: "QTableView 怎么挂自定义模型，出厂点选为什么落在格子上，藏列为什么模型不知道，换行开着行高为什么不撑，合并格记在哪一层。行为对照 Qt 6.9.1 源码。"
classes:
  - QTableView
  - QAbstractTableModel
  - QStandardItemModel
  - QHeaderView
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTableView：模型驱动的表格、表头和合并格

QTableView 是 Model/View 架构里管二维表格的视图，它自己是不存数据的，您把模型挂上去，它就负责画格子、接您的操作。它和 QTableWidget 的分工是，后者的模型被封装在控件的内部，咱们拿不出它来共享，也换不掉它的模型，而 QTableView 随便换模型，您还能把同一个模型同时喂给表格和树。模型侧的架构在手册的 [Model/View 架构](/beginner/03-qtwidgets/03-model-view) 一页讲过，本页咱们看表格这一头。

最省事的挂法是您配一个 QStandardItemModel，一行一件格子地填：

```cpp
#include <QTableView>
#include <QStandardItemModel>

auto *model = new QStandardItemModel(this);
model->setHorizontalHeaderLabels({"姓名", "部门", "工龄"});
model->appendRow({new QStandardItem("陈一"),
                  new QStandardItem("研发部"),
                  new QStandardItem("3")});
auto *table = new QTableView(this);
table->setModel(model);
```

## 表格模型只剩三个函数要您写

您的数据一上量，QStandardItemModel 每格一件物件的存法就撑不住了，所以您会自己继承 QAbstractTableModel，把数据留在自己的结构里，视图问到哪格的时候，咱们才算哪格。这个基类替您把树形的活全剪掉了，咱们照着源码看三处，`parent()` 恒返回无效的索引（qabstractitemmodel.cpp:3822–3824），`hasChildren()` 只在根上问一次行列的总数，往下的层级一律返回 false（qabstractitemmodel.cpp:3835–3839），而 `index()` 不带内部的指针，边界查过了就直接建索引（qabstractitemmodel.cpp:3809–3811）。

所以您要写的只有 `rowCount()`、`columnCount()`、`data()` 三个函数，表头想自定义的话再补一个 `headerData()`。您声明一百万行乘十列，内存里也只是两个整数的事，因为视图滚动时问到的只是屏幕上的几十行，咱们在配套的进阶工程里能亲眼看到这一点。

## 出厂点选是格子级，整行高亮要您自己开

您点表格里的一个格子，亮起来的只有那个格子，旁边的格子纹丝不动，您也许以为自己的代码设错了。其实没设错，出厂的值就停在格子级，出厂的选择模式是 ExtendedSelection，选择的行为是 SelectItems，两个初值写在 QAbstractItemViewPrivate 的构造里，位置您可以在 qabstractitemview.cpp:50–51 找到。树视图在构造时把行为改成了整行，而 QTableView 没有改。

QTableView 的初始化只加了两样别的东西，咱们把两处都看清了。一是编辑触发器添了 AnyKeyPressed，焦点在表上时按一个可打印的键就进了编辑（qtableview.cpp:581）。二是把 Tab 键的导航打开了（qtableview.cpp:593）。点选的这一块，咱们没看到它改了哪个值。

想要点一格亮一整行的话，您自己调一句：

```cpp
table->setSelectionBehavior(QAbstractItemView::SelectRows);
```

不过反过来，您做的表要是精确到格子的复制粘贴，格子级的出厂值反而顺手，Ctrl 加拖选的多选本来就开着。

## Tab 在表格里走格子，不出控件

您把焦点放在表格上按 Tab，走到的其实是下一格，而不是下一个控件。QAbstractItemView 出厂的 tabKeyNavigation 是关的，关着的时候，Tab 会把焦点整个送给外面的控件（qabstractitemview.cpp:64）。而 QTableView 的初始化把它打开了（qtableview.cpp:593），所以按 Tab 时当前格朝下一格移动，Shift 加 Tab 是往回走一格的。

所以您想让 Tab 在控件之间跳的时候，进了表格反而跳不出去，用户想离开表格得用别的键。您代码里没有错，这层导航是表格自己开的。

## 藏列藏行只改表头，模型毫不知情

`hideColumn()`、`setColumnHidden()` 咱们看它们的实现，这批函数看着像在视图的身上做手脚，其实全是转手交给表头的。`setColumnHidden()` 校验完了列号，一句 `setSectionHidden()` 交给水平的表头就返回了（qtableview.cpp:2703–2708），而 `setRowHidden()` 同理交给竖表头（qtableview.cpp:2678–2683）。列藏起来了之后，模型的 `columnCount()` 一个不减，索引照常是有效的，只是视图把它们省了。

您要按可见的列做运算，比如把屏幕上的列号映射回模型的列号，视图不替您过滤，您得自己去问表头的 `isSectionHidden()`。教材里有一篇专讲屏幕行号映射回原始数据的，本页页尾的另见里链着。

## 换行开着，行高不会自己撑

`setWordWrap()` 出厂是开的，初值写在视图私有的构造里（qtableview_p.h:114）。它翻起来的时候，委托算高度时就会把放不下的文字折成几行。可您把一个长文本塞进格子里，看见的还是一行加省略号，因为表头默认是 Interactive 的（qheaderview_p.h:85），行高停在您设的值上，折出来的多行放不下，就按省略的模式截掉了。

`setWordWrap()` 自己翻的只是标志，您看它的实现（qtableview.cpp:2820–2828），翻完请两只表头重排各自的尺寸，它不替您撑行高。您想让折行全显示出来的话，`resizeRowsToContents()` 您调一下就行，或者您把竖表头调到 ResizeToContents。万行级的表别把这句挂在数据变化的信号里反复调，它是逐格向委托要提示的。

## 网格和合并格，都记在视图这一层

网格出厂是开的，线型是实线的样式，两个初值挨着写在视图私有的构造里（qtableview_p.h:109–110）。`setShowGrid()` 翻的是一个标志（qtableview.cpp:2777–2783），翻完就重画了视口，画线用的笔是线宽一、样式取自 `gridStyle`（qtableview.cpp:1511），所以您 `setGridStyle()` 传什么它就画成什么。线的颜色归样式表的 `gridline-color` 管。

合并格的 `setSpan(row, column, rowSpan, columnSpan)` 住在 QTableView 身上，校验完了参数，就记进视图私有的集合里，再重画了视口（qtableview.cpp:3418–3424），集合的声明在 qtableview_p.h:89。合并只显示左上角格子的内容。记录在视图这一侧的写法带来两个推论，您给同一个模型挂两只表格时，合并的设置得在每只表上各来一遍，而替换模型时合并原样留着，因为它跟模型是没有关系的。

## 列宽默认您拖，自动调宽最多问一千行

两只表头出生时的整体调宽模式都是 Interactive，列宽行高由您拖（qheaderview_p.h:85）。您想让列自己适应内容的话，可选的写法有两种，`resizeColumnsToContents()` 一次调全表的列宽，而 `setSectionResizeMode()` 按列配模式，可选的是 Interactive、Stretch，其余的是 ResizeToContents 和 Fixed。

所以咱们得知道，按内容调宽不是扫全表的。QHeaderView 里管这件事的精度出厂是一千，写在私有的构造里（qheaderview_p.h:87），每列最多问前一千行的提示。所以百万行的表按内容调一次列宽，代价是一千行乘列数的提示，到不了一百万次，不过一千行乘列数依然不是白给的，大表还是固定列宽的做法最稳。老版本的手册说按内容调宽要扫全部的数据行，在 Qt 6 的这个精度机制下，这样的说法已经不成立了。

## 跑一跑配套的工程

笔者拿入门示例演示一只员工表，数据走的是 QSortFilterProxyModel，顶部有搜索框和部门的下拉，表格支持您点表头排序，窗口里还有一排按钮管筛选、合并和恢复的操作。

```bash
cmake -S src/examples/beginner/03-qtwidgets/51-qtableview-beginner -B build/51-qtableview-beginner
cmake --build build/51-qtableview-beginner
./build/51-qtableview-beginner/51-qtableview-beginner
```

您在搜索框里敲几个字，表格立刻只剩匹配的行，点中的行整行高亮，点任一表头就按它的列重新排序。点合并的按钮，部门列里相邻的同名格子并成一个，再点一下就恢复了。本程序是纯界面的，终端里是不会有日志的，您看到的东西都在窗口里。

咱们再跑进阶示例，它是一百万行乘十列的自定义模型，滚动是跟手的，点一格亮的是一整行：

```bash
cmake -S src/examples/advanced/03-qtwidgets/51-qtableview-advanced -B build/51-qtableview-advanced
cmake --build build/51-qtableview-advanced
./build/51-qtableview-advanced/51-qtableview-advanced
```

您在 `data()` 里加一行计数的打印，滚到底再滚回来的时候，计数涨的幅度跟着可见区的格数走，跟一百万的总数没关系，上一节说的“问到哪格才算哪格”就是咱们刚才看到的样子。把 `big_table_model.cpp` 第 74 行的 SelectRows 注掉再点格子，选中会从整行缩回被点中的格子。

## 另见

- [手册：QHeaderView：表头控件](/beginner/03-qtwidgets/52-qheaderview)，表头的尺寸精度、隐藏列和状态存取。
- [手册：QTableWidget：单元格、排序和表格里的真控件](/beginner/03-qtwidgets/50-qtablewidget)，自带模型的那只表格。
- [手册：Model/View 架构：预置模型、角色和增删改](/beginner/03-qtwidgets/03-model-view)，模型侧的分工和预置的模型。
- [速查：Model/View 架构](/cheatsheet/03-qtwidgets/03-model-view)，预置模型常用函数的速查卡。
- [速查：QTableWidget](/cheatsheet/03-qtwidgets/50-qtablewidget)，单元格操作的速查卡。
- [教程：从 QTableWidget 的单元格迁到自定义表格模型](/gui/11-views-of-one-dataset/06-from-qtablewidget-to-model)，迁移的路怎么走。
- [教程：让 QListView 和 QTableView 显示同一批照片](/gui/11-views-of-one-dataset/05-two-views-one-model)，一个模型喂两只视图。
- [教程：排序和筛选以后，把屏幕上的行号映射回原始数据](/gui/11-views-of-one-dataset/08-map-rows-back-through-proxy)，藏列和排序后行列号怎么对回去。
- [教程：列宽、隐藏列和排序提示：QHeaderView 的取舍](/gui/11-views-of-one-dataset/11-qheaderview-tradeoffs)，表头调宽的几种模式怎么选。
- [教程：去掉表格里的线：共同区域、连续性与行列误读](/gui/04-type-color-order/03-remove-the-grid-lines)，网格线怎么关、关了会误读什么。
- [文档：QTableView（Qt 6）](https://doc.qt.io/qt-6/qtableview.html)，[QHeaderView](https://doc.qt.io/qt-6/qheaderview.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)，[QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html)。
