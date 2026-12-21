---
title: "QTableWidget：单元格、排序和表格里的真控件"
description: "格子里的物件归谁管，排序为什么会让行搬家，cellChanged 和 itemChanged 是什么关系，往格子里放真控件的代价，行为对照 Qt 6.9.1 源码。"
classes:
  - QTableWidget
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTableWidget：单元格、排序和表格里的真控件

QTableWidget 管的是二维表格，您手头的成绩单、参数表、CSV 预览这一路的数据，您交给它就行，行列和单元格都由它替您管着。它走的是和 QListWidget、QTreeWidget 同一个路数，内部自带了一个模型（Model，存放数据的对象），您不用自己搭 Model/View 架构。数据量大、要跨窗口共享、或者要排序过滤的表格，您就交给 QTableView 配自定义模型，写在手册的 [QTableView](/beginner/03-qtwidgets/51-qtableview) 一页。

您创建它只要几行，行数列数直接传进构造函数就行了：

```cpp
#include <QTableWidget>
#include <QTableWidgetItem>

auto *table = new QTableWidget(3, 4, this);
table->setHorizontalHeaderLabels({"姓名", "年龄", "城市", "备注"});
table->setItem(0, 0, new QTableWidgetItem("张三"));
connect(table, &QTableWidget::cellChanged,
        this, &MainWindow::onCellChanged);
```

## 行列数一改，格子里的物件就动了

您把一个 10 行的表 `setRowCount(5)` 缩成了 5 行，后面 5 行连同它们的 `QTableWidgetItem` 一起被销毁了，再想拿回里面的数据是拿不到的。所以缩表和换数据之前，您要把要留的数据取出来。`clear()` 清掉的是全部内容，单元格、表头标签、选中状态都收进了它的清理范围（`qtablewidget.cpp:2541–2545`）。`clearContents()` 只清了单元格和选中，表头标签是留着的（`qtablewidget.cpp:2553–2557`）。您自定义过表头文字的话，重填数据用的就是 `clearContents()`。

## 格子里的物件归表格管，setItem 一次换一个

每个格子装的是一个 `QTableWidgetItem`，您 `setItem(row, col, item)` 放进去的同时，那个格子里原来的物件就被 `delete` 了（`qtablewidget.cpp:157–169`）。所以同一个 item 您 `setItem` 到两个位置是不行的，第二笔放进去的时候，第一笔的位置已经把它删掉了。您想把一个 item 从这个格子挪到那个格子，就要用 `takeItem()` 把它取出来了再放，`takeItem` 只从表里摘下了指针、不删对象（`qtablewidget.cpp:2014–2020`），摘下来的就归您管了。

您读取的时候，`item(row, col)` 对空格子返回的是 `nullptr`，`setRowCount(5)` 之后 5 行 20 列就全是空格子了，您一个 item 都还没放进去。所以读格子您要判空：

```cpp
if (QTableWidgetItem *cell = table->item(0, 0))
    qDebug() << cell->text();
```

## 排序一开，setItem 会让行搬家

排序开着的时候您往格子里放东西，行号就不是您写的那个了。`QTableModel::setItem` 发现排序列正好是您在填的列，就不按您给的行号放了，它按排序顺序算出一个新的落点，再把整行用 `moveRows` 挪了过去（`qtablewidget.cpp:178–207`）。您填十行数据，每做一次 `setItem` 就可能跳一次的，填完的行序和您写的顺序就对不上了。不止是放数据的动作，您改一个格子的值也会触发重排，数据一有了变动，`QTableWidgetPrivate::dataChanged` 检查到变的格子落在了排序列上，就调了 `ensureSorted` 再排一遍（`qtablewidget.cpp:1706–1716`）。

所以排序开关的时机，您要放在数据填完之后，`setSortingEnabled(true)` 写在填充代码的后面。填表和改值都排在它的前面，行序就一直是您说了算的。

## cellChanged 和 itemChanged 是同一个出口的两个名字

您连了 `cellChanged` 之后又连了 `itemChanged`，发现两个信号一起来了，这是正常的，它们本来就是同一笔变化发的两次。表格内部接线的时候，模型的 `dataChanged` 只接了一个槽 `emitItemChanged`（`qtablewidget.cpp:1601–1626`），它把两个信号都发了出来：

```cpp
// qtablewidget.cpp:1678–1684，摘录
void QTableWidgetPrivate::emitItemChanged(const QModelIndex &index)
{
    Q_Q(QTableWidget);
    if (QTableWidgetItem *item = tableModel()->item(index))
        emit q->itemChanged(item);
    emit q->cellChanged(index.row(), index.column());
}
```

您挑顺手的连一个就够，连了两个就是同一件事处理两遍。还有一处您要留心，槽里如果又改了同一个格子的内容，新的一轮 `cellChanged` 马上又来了，改动连着改动就是无限的递归。断的办法有三样，您在槽里判断值没变就返回、批量填充的时候用 `blockSignals(true)` 拦住、或者您让改动本身绕开信号，您按自己的场景挑一样。

表头的文字变化不走上面说的出口。`QTableModel::itemChanged` 发现变化的是表头物件，发的就是 `headerDataChanged`（`qtablewidget.cpp:780–798`），`cellChanged` 里是收不到表头变化的，您要监听表头就去连 QHeaderView 的信号。

## 默认选中是格子级的，按一个键就进了编辑

您把树的默认行为搬到表格上是要失望的。QTableWidget 的构造只建了内部模型、接了信号线，选中的部分它一点没碰（`qtablewidget.cpp:1601–1626`），出厂值停在 QAbstractItemView 构造的初始化列表里，出厂的行为是 `SelectItems`，默认的模式是 `ExtendedSelection`（`qabstractitemview.cpp:50–51`）。点一下选中的是单个格子，Ctrl 和 Shift 的多选倒是现成的。您想要整行选中，`setSelectionBehavior(QAbstractItemView::SelectRows)` 这一句就要您自己写了。

编辑触发器倒是被改过一处，QTableView 初始化时给默认值追加了一个 `AnyKeyPressed`（`qtableview.cpp:581`），焦点在表格上时您按一个可打印的键，它就直接进了编辑。您只想要双击编辑，`setEditTriggers(QAbstractItemView::DoubleClicked)` 把触发器收紧就好了。

## setCellWidget 放的是真控件，所有权整个交给了表格

您想让某个格子放一个按钮或者输入框，用的是 `setCellWidget`，它把行列换成索引交给 QAbstractItemView 的 `setIndexWidget`（`qtablewidget.cpp:2319–2323`）。之前放在那个格子里的旧控件会被 `deleteLater` 删掉（`qabstractitemview.cpp:3332–3337`），控件从此归了表格管，您自己不要再删。名字上有一个地方您容易找错，QTableWidget 是没有 `setItemWidget` 的，您在 QListWidget 和 QTreeWidget 里见到的就是那个名字，表格这边有的只是 `setCellWidget`。

代价您也要清楚，控件盖在了 item 上面，item 本来的绘制和样式表的 `QTableWidget::item` 皮肤全都不生效了，一格就吃掉了一个 QWidget，几千行的表这么铺，内存和布局都是吃不消的。小表和个别交互格您用它就行，大表里做自定义外观走的还是委托（Delegate，替视图画格子的对象）的路子。

## 跑一跑配套的工程

入门示例是一只学生信息管理的窗口，左边的表格有 6 列，右边是您的详情面板，窗口上还有添加和删除的按钮，您构建之后就能打开它：

```bash
cmake -S src/examples/beginner/03-qtwidgets/50-qtablewidget-beginner -B build/qtablewidget-beginner
cmake --build build/qtablewidget-beginner
./build/qtablewidget-beginner/50-qtablewidget-beginner
```

您启动它，看到的就是填好了数据的表格。您点某一行，右侧面板就会出这一行的完整信息。您双击成绩格改一个数，右下角就会出您的“已修改”提示了，底部的统计跟着重算。您点“添加学生”，在对话框里输入了姓名就多出一行。您点“删除选中行”，确认之后那一行就没了。填充数据是在 `blockSignals(true)` 的保护下做的，您在启动时看不到成串的修改提示。

## 另见

- [速查：QTableWidget](/cheatsheet/03-qtwidgets/50-qtablewidget)，建表、读写格子、表头和常用信号的速查卡。
- [手册：QTableView](/beginner/03-qtwidgets/51-qtableview)，脱掉便捷壳、配自定义模型的表格。
- [手册：QHeaderView](/beginner/03-qtwidgets/52-qheaderview)，表头的列宽与排序指示器。
- [手册：Model/View 架构](/beginner/03-qtwidgets/03-model-view)，预置模型、角色和增删改。
- [教程：从 QTableWidget 的单元格迁到自定义表格模型](/gui/11-views-of-one-dataset/06-from-qtablewidget-to-model)，什么时候该换掉便捷壳。
- [文档：QTableWidget（Qt 6）](https://doc.qt.io/qt-6/qtablewidget.html)，[QTableWidgetItem](https://doc.qt.io/qt-6/qtablewidgetitem.html)，[QTableView](https://doc.qt.io/qt-6/qtableview.html)，[QHeaderView](https://doc.qt.io/qt-6/qheaderview.html)。
