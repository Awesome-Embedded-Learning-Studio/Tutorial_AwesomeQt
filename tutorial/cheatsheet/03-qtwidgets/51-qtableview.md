---
title: "QTableView 速查"
description: "QTableView 怎么挂模型、怎么控制表头列宽、怎么合并格子、怎么藏列藏行，笔者按用法逐个讲。"
classes:
  - QTableView
  - QStandardItemModel
  - QHeaderView
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTableView 速查

QTableView 是模型驱动的表格视图，您把模型挂上去，它就负责画格子、接您的点选和编辑。笔者在本页按用法把它的 API 讲一遍，开头是挂模型和填数据的写法，往后依次是表头列宽、整行选中、合并格、藏列藏行和网格的用法。它为什么这样表现，笔者都放在手册页里，本页您只看怎么用。

## 挂上模型，填进数据

最省事的配法是 QStandardItemModel，行和列就是坐标的两根轴，一件格子占一个坐标的位置。您建好模型设好表头，挂给视图就出表格了：

```cpp
#include <QTableView>
#include <QStandardItemModel>

auto *model = new QStandardItemModel(this);
model->setHorizontalHeaderLabels({"姓名", "部门"});
model->appendRow({new QStandardItem("陈一"),
                  new QStandardItem("研发部")});
auto *table = new QTableView(this);
table->setModel(model);
```

`appendRow()` 一次追加一整行的格子，列表里的每件格子对应一列。以后您改模型里的数据，视图自己就把显示刷新了，不用您手动更新。数据量上万行的话，您换自定义模型，继承了 QAbstractTableModel，只写它的 `rowCount()`、`columnCount()`、`data()` 三个函数。

## 列宽：四种模式按列配

列宽的活都在表头上，您从 `horizontalHeader()` 拿到它。Interactive 是让用户拖的，Stretch 占满剩余的宽度，ResizeToContents 贴着内容的宽度，Fixed 是固定死的。实际的项目里常按列混着配：

```cpp
auto *header = table->horizontalHeader();
header->setSectionResizeMode(0, QHeaderView::ResizeToContents);
header->setSectionResizeMode(1, QHeaderView::Stretch);
header->setStretchLastSection(true);   // 末列占满，不用知道列数
header->setMinimumSectionSize(60);     // 列再窄也不小于 60
```

您只写一个模式不带列号时，就是全表都生效了。您想一次把所有的列贴着内容调，全表版的是 `table->resizeColumnsToContents()`，单列版的是 `resizeColumnToContents(int)`。

## 整行选中：setSelectionBehavior

出厂点一格亮的是一格，您想让点一格亮一整行的话，调一句就行了：

```cpp
table->setSelectionBehavior(QAbstractItemView::SelectRows);
```

连带的模式是 `setSelectionMode(QAbstractItemView::ExtendedSelection)`，Ctrl 加拖选的多选就归它管，不过它本来就是出厂的值，您不改也在。

## 合并格子：setSpan

`setSpan(row, column, rowSpan, columnSpan)` 从您指定的位置起合并几行几列，只显示左上角格子的内容：

```cpp
table->setSpan(0, 0, 1, 3);   // 第 0 行横跨三列
table->setSpan(2, 0, 3, 1);   // 第 0 列纵向合并三行
table->clearSpans();          // 全部恢复成独立的格子
```

合并记在视图这一层的内存里，所以同一个模型挂两只表格时，您要在每只表上各设一遍。`rowSpan()` 和 `columnSpan()` 读回某个位置的跨度，没合并的位置返回 1。

## 藏列藏行：hideColumn 和 hideRow

您藏一列用 `hideColumn(int)`，显示一列用的是 `showColumn(int)`，`setColumnHidden(int, bool)` 是等价的写法。行上对应的函数是 `hideRow()` 和 `showRow()`，`setRowHidden()` 也是等价的写法。藏列不改模型的任何东西，索引照常是有效的，所以您按可见的列做运算时，要自己去问表头的 `isSectionHidden()`：

```cpp
table->hideColumn(0);                 // 藏第一列
table->verticalHeader()->hide();      // 藏整个行号表头
```

## 网格与换行：showGrid 和 wordWrap

网格出厂是开着的，您用 `setShowGrid(false)` 关掉，您用 `setGridStyle(Qt::DashLine)` 把实线换虚线，。`setWordWrap(false)` 关掉格内的换行，长文本就折成了省略号。开关只管显示的样式，尺寸的事归表头管：

```cpp
table->setShowGrid(false);
table->setWordWrap(false);
table->verticalHeader()->setDefaultSectionSize(28);  // 行高统一 28
```

行高不够放折行文字的时候，您调 `resizeRowsToContents()` 让行撑开。

## 另见

- [手册：QTableView：模型驱动的表格、表头和合并格](/beginner/03-qtwidgets/51-qtableview)，出厂点选、藏列的落点、换行和合并格的机制。
- [手册：QHeaderView：表头控件](/beginner/03-qtwidgets/52-qheaderview)，表头的尺寸精度和状态存取。
- [手册：Model/View 架构：预置模型、角色和增删改](/beginner/03-qtwidgets/03-model-view)，模型侧的分工。
- [速查：QTableWidget](/cheatsheet/03-qtwidgets/50-qtablewidget)，自带模型那只表格的速查卡。
- [文档：QTableView（Qt 6）](https://doc.qt.io/qt-6/qtableview.html)，[QHeaderView](https://doc.qt.io/qt-6/qheaderview.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)。
