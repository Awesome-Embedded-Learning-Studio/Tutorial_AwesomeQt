---
title: "QTableWidget：便捷表格控件"
description: "前面我们聊了列表控件（QListWidget/QListView）和树形控件（QTreeWidget/QTreeView），它们分别处理一维线性数据和层级树形数据。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QTableWidget：便捷表格控件


## 1. 前言 / 二维数据的便捷容器

前面我们聊了列表控件（QListWidget/QListView）和树形控件（QTreeWidget/QTreeView），它们分别处理一维线性数据和层级树形数据。现实中还有一大类数据是二维的表格——成绩单、商品清单、配置参数表、CSV 数据导入预览——这些数据的行和列都有明确含义，需要用表格的形式展示和编辑。QTableWidget 就是 Qt 为这类二维数据提供的便捷控件，和 QListWidget、QTreeWidget 一样走的是"Model 和 View 合二为一"的路线：内部帮你管理了一个表格 Model，你不需要自己搭建 Model/View 架构，直接通过行号和列号操作单元格就行。

QTableWidget 适合的场景和它的"便捷系兄弟"完全一致——数据量不大、不需要跨控件共享数据、不需要自定义 Model 逻辑。一个学生成绩管理界面、一个系统参数配置表、一个 CSV 文件预览面板——这些场景下 QTableWidget 的开发效率远高于自己用 QTableView 配 QAbstractTableModel。代价同样也很熟悉：你不能在 Model 层做排序过滤，也不能给多个 View 共享同一份数据。但对于大量实际项目中的简单表格需求，这点代价完全不是问题。

今天的内容围绕四个方面展开。先看 setRowCount 和 setColumnCount 如何定义表格的尺寸，然后通过 setItem 和 item 来读写单元格的内容，接着研究 setHorizontalHeaderLabels 和 setVerticalHeaderLabels 来自定义表头，最后把 cellChanged、cellClicked 和 currentCellChanged 这三个核心信号串起来做一个完整的交互示例。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QTableWidget 和 QTableWidgetItem 都在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QTableWidget、QTableWidgetItem、QLabel、QPushButton、QLineEdit、QVBoxLayout、QHBoxLayout、QHeaderView 和 QInputDialog。

## 3. 核心概念讲解

### 3.1 setRowCount / setColumnCount 设置行列数

QTableWidget 的表格尺寸通过行数和列数来定义。setRowCount(int rows) 设置行数，setColumnCount(int columns) 设置列数。这两个方法可以在任何时候调用——创建 QTableWidget 后设置初始尺寸，或者在运行时动态调整表格大小。如果新设置的行数比当前少，多余的行会被删除（连同行中的 QTableWidgetItem 一起销毁）；如果新设置的行数比当前多，新增的行是空的。

```cpp
auto *tableWidget = new QTableWidget;

// 设置一个 5 行 3 列的表格
tableWidget->setRowCount(5);
tableWidget->setColumnCount(3);
```

QTableWidget 的行号从 0 开始，列号也从 0 开始。行号显示在表格左侧的垂直表头中（默认显示 1、2、3...），列号显示在表格顶部的水平表头中。如果你不想显示行号，可以调用 verticalHeader()->hide() 把垂直表头隐藏掉——这在行号没有实际含义的场景下很常见。

setRowCount 和 setColumnCount 有一个经常被忽略的细节：调用它们会清除表格中所有现有的单元格内容。如果你想把一个 10 行 3 列的表格重置为 5 行 3 列，setRowCount(5) 会保留前 5 行，删除后 5 行——这部分没问题。但如果你想"重新填充数据"，正确的做法是先 setRowCount(0) 清空所有行，再 setRowCount(newSize) 设置新行数，然后逐个填充。或者直接调用 clear() 清空所有内容后重新设置尺寸。

```cpp
// 清空并重新设置表格尺寸
tableWidget->clear();
tableWidget->setRowCount(10);
tableWidget->setColumnCount(4);
```

clear() 方法清空表格的所有内容——包括所有 QTableWidgetItem、表头标签和选中状态。clearContents() 只清空单元格内容但保留表头标签。如果你自定义了表头标签并且想保留它们，用 clearContents() 而不是 clear()。

rowCount() 和 columnCount() 分别返回当前的行数和列数。在遍历表格时这两个方法是基础。

### 3.2 setItem / item 单元格读写

QTableWidget 的每个单元格由一个 QTableWidgetItem 对象来承载数据。setItem(int row, int column, QTableWidgetItem *item) 把一个 item 放到指定行号和列号的位置上。如果那个位置已经有一个 item，旧的 item 会被替换并自动 delete。item(int row, int column) 返回指定位置的 item 指针，如果该位置没有设置过 item 则返回 nullptr。

```cpp
// 创建 item 并放入单元格
auto *nameItem = new QTableWidgetItem("Alice");
tableWidget->setItem(0, 0, nameItem);

auto *ageItem = new QTableWidgetItem("28");
tableWidget->setItem(0, 1, ageItem);

auto *cityItem = new QTableWidgetItem("北京");
tableWidget->setItem(0, 2, cityItem);
```

QTableWidgetItem 和 QListWidgetItem、QTreeWidgetItem 一样支持丰富的属性。setText(const QString &) 设置文本，setIcon(const QIcon &) 设置图标，setCheckState(Qt::CheckState) 设置复选框，setData(int role, QVariant) 存储自定义数据，setFlags(Qt::ItemFlags) 控制交互行为。和 QListWidgetItem 一样，setText 是最常见的操作，setIcon 和 setData 根据需要使用。

```cpp
auto *item = new QTableWidgetItem("Bob");
item->setIcon(QIcon::fromTheme("user-available"));
item->setData(Qt::UserRole, 1002);  // 存储 ID
item->setFlags(item->flags() | Qt::ItemIsEditable);  // 可编辑
tableWidget->setItem(1, 0, item);
```

读取单元格数据同样简单——先通过 item(row, col) 拿到 QTableWidgetItem 指针，然后调用 text()、data(role) 等方法获取内容。注意 item(row, col) 可能返回 nullptr，使用前必须判空。

```cpp
QTableWidgetItem *cell = tableWidget->item(0, 0);
if (cell) {
    QString name = cell->text();
    int userId = cell->data(Qt::UserRole).toInt();
    qDebug() << "姓名:" << name << "ID:" << userId;
}
```

QTableWidget 也提供了直接操作文本的便捷方法。setItem(row, col, new QTableWidgetItem("text")) 是设置文本的完整写法。如果你只是想快速设置某个单元格的文本内容而不需要配置其他属性，可以用 QTableWidgetItem 的构造函数直接传文本。反过来，如果你只是想读取文本，用 item(row, col)->text() 就够了。没有"setCellText"这种一步到位的方法——你必须先创建 QTableWidgetItem，然后 setItem。这是 QTableWidget 设计上的一个特点，初学者可能会觉得不够便捷，但好处是每个单元格都是独立的 item 对象，可以承载比纯文本丰富得多的信息。

QTableWidgetItem 的 setData(Qt::UserRole, value) 和 QListWidgetItem 的用法完全一致——用 Qt::UserRole 及以上的值存储自定义数据，通过 data(Qt::UserRole).toInt() 等方法读取。最常见的用法是在单元格中存储数据库记录的 ID，用户点击或编辑单元格时取出 ID 去做后续操作。

```cpp
// 写入自定义数据
auto *item = new QTableWidgetItem("高级工程师");
item->setData(Qt::UserRole, 3);  // 职级编号
tableWidget->setItem(0, 2, item);

// 读取自定义数据
QTableWidgetItem *cell = tableWidget->item(0, 2);
if (cell) {
    int level = cell->data(Qt::UserRole).toInt();
}
```

还有一个值得了解的方法是 takeItem(int row, int column)——它从表格中取出指定位置的 item 并返回指针，但不会 delete 它。这和 QListWidget 的 takeItem、QTreeWidgetItem 的 takeChild 是同一个模式。取出后你可以修改 item 的内容然后放回原位，或者放到另一个位置，或者手动 delete。

### 3.3 setHorizontalHeaderLabels / setVerticalHeaderLabels 表头

QTableWidget 默认的水平表头显示列号（1、2、3...），垂直表头显示行号（1、2、3...）。这对于实际应用来说通常不够友好——用户更希望看到"姓名"、"年龄"、"城市"这样的列标题，而不是"A列"、"B列"。

setHorizontalHeaderLabels(const QStringList &labels) 设置水平表头（列标题）。传入的 QStringList 中每个元素对应一列的标题。如果列表长度小于列数，多余的列保持默认标题；如果大于列数，多余的标题被忽略。

```cpp
tableWidget->setHorizontalHeaderLabels(
    {"姓名", "年龄", "城市", "职业"});
```

setVerticalHeaderLabels(const QStringList &labels) 设置垂直表头（行标题）。用法和 setHorizontalHeaderLabels 完全一致，每个元素对应一行的标题。垂直表头在实际开发中使用频率远低于水平表头——大部分表格只需要有意义的列标题，行号用默认的 1、2、3... 就够了。

```cpp
// 给前几行设置有意义的行标题
tableWidget->setVerticalHeaderLabels(
    {"第一行", "第二行", "第三行"});
```

QTableWidget 的水平表头和垂直表头都是 QHeaderView 对象，你可以通过 horizontalHeader() 和 verticalHeader() 获取它们的指针。QHeaderView 提供了丰富的列宽控制方法——setSectionResizeMode 控制列宽策略，setStretchLastSection(bool) 控制最后一列是否占满剩余空间。

QHeaderView::Interactive 是默认模式——用户可以通过拖拽表头分隔线来手动调整列宽，列宽不会自动变化。QHeaderView::Stretch 让所有列等比例拉伸占满整个表格宽度，用户不能手动调整。QHeaderView::ResizeToContents 根据内容自动调整列宽，每列的宽度刚好容纳最长的内容。QHeaderView::Fixed 需要配合 setSectionWidth(int logicalIndex, int size) 使用——列宽固定为指定值，用户不能拖拽。

```cpp
// 第一列根据内容自适应，最后一列自动拉伸
tableWidget->horizontalHeader()->setSectionResizeMode(
    0, QHeaderView::ResizeToContents);
tableWidget->horizontalHeader()->setStretchLastSection(true);
```

如果你不想显示某个方向的表头，调用 horizontalHeader()->hide() 或者 verticalHeader()->hide()。隐藏垂直表头在大部分场景下都是合理的——行号通常没有实际含义，隐藏后表格看起来更清爽。

你还可以单独设置某个表头单元格的属性——horizontalHeaderItem(int column) 返回指定列的水平表头 QTableWidgetItem 指针，你可以修改它的文本、字体、对齐方式等。setHorizontalHeaderItem(int column, QTableWidgetItem *item) 替换整个表头单元格。这在需要让某一列的表头显示图标或者特殊样式时很有用。

```cpp
// 给第一列的表头加一个图标
auto *headerItem = new QTableWidgetItem("姓名");
headerItem->setIcon(QIcon::fromTheme("user-available"));
tableWidget->setHorizontalHeaderItem(0, headerItem);
```

### 3.4 cellChanged / cellClicked / currentCellChanged 信号

QTableWidget 提供了大量的信号来响应表格的各类交互事件。其中在日常开发中使用频率最高的三个是 cellChanged、cellClicked 和 currentCellChanged。

cellChanged(int row, int column) 在单元格数据发生变化时发射。触发它的操作包括程序调用 item->setText() 等方法修改了单元格数据、用户双击编辑了单元格文本（前提是 flags 包含 ItemIsEditable）。参数是发生变化的单元格的行号和列号。这个信号和 QListWidget 的 itemChanged、QTreeWidget 的 itemChanged 是同一个性质——你在槽函数中需要注意 blockSignals 防止递归。

```cpp
connect(tableWidget, &QTableWidget::cellChanged,
        [tableWidget](int row, int col) {
    QTableWidgetItem *item = tableWidget->item(row, col);
    if (item) {
        qDebug() << "单元格变化: (" << row << "," << col
                 << ") ->" << item->text();
    }
});
```

cellClicked(int row, int column) 在用户单击一个单元格时发射。参数是被点击的单元格的行号和列号。这个信号是最常用的——点击表格中的某一行来选中并执行某个操作（比如点击学生列表中的某一行来显示该学生的详细信息）。它和 cellPressed 不同——cellPressed 在鼠标按下时就发射，cellClicked 在鼠标释放时发射（完整的一次点击操作）。

```cpp
connect(tableWidget, &QTableWidget::cellClicked,
        [tableWidget](int row, int col) {
    QTableWidgetItem *item = tableWidget->item(row, col);
    if (item) {
        qDebug() << "点击: (" << row << "," << col
                 << ") " << item->text();
    }
});
```

currentCellChanged(int currentRow, int currentColumn, int previousRow, int previousColumn) 在当前单元格发生变化时发射。参数是新的当前行号、当前列号，以及之前的行号和列号。这个信号和 cellClicked 的区别在于：cellClicked 只响应鼠标点击，而 currentCellChanged 在任何导致当前单元格变化的操作后都会触发——包括鼠标点击、键盘导航（方向键、Tab 键、PageUp/PageDown）和程序调用 setCurrentCell。如果你需要"无论用户怎么操作，当前高亮单元格变了就要响应"的逻辑，用 currentCellChanged。

```cpp
connect(tableWidget, &QTableWidget::currentCellChanged,
        [](int curRow, int curCol,
           int prevRow, int prevCol) {
    qDebug() << "当前单元格: (" << curRow << "," << curCol
             << ") 之前: (" << prevRow << "," << prevCol << ")";
});
```

除了这三个核心信号，QTableWidget 还有 cellDoubleClicked(int row, int column)——双击单元格时发射；cellActivated(int row, int column)——在单元格上按回车或双击时发射（取决于激活策略）；cellEntered(int row, int column)——鼠标移入单元格时发射（需要开启 MouseTracking）。currentItemChanged(QTableWidgetItem *current, QTableWidgetItem*previous) 也在当前 item 变化时发射，它传的是 item 指针而不是行列号。

## 4. 踩坑预防

第一个坑是 item(row, col) 返回 nullptr 时直接调用 text() 会崩溃。这种情况在单元格从未被 setItem 设置过时会发生——QTableWidget 的单元格默认是"空"的，不包含任何 QTableWidgetItem。即使你 setRowCount(5) 了，5 行 20 列一共 100 个单元格默认都是 nullptr。你需要对每个要操作的单元格先 setItem 创建 item，之后才能用 item(row, col) 读取。如果你想让表格的所有单元格在创建时都有默认的空 item，可以在 setRowCount/setColumnCount 后遍历所有单元格并 setItem(row, col, new QTableWidgetItem(""))。

第二个坑是 cellChanged 信号在初始化填充数据时也会被触发。和 QTreeWidget 一样，如果你在 cellChanged 槽函数中有保存到数据库等重量级操作，批量填充数据时应该先 blockSignals(true)，填充完再 blockSignals(false)。

第三个坑是 setItem 会接管 QTableWidgetItem 的所有权，不要对一个已经 setItem 过的 item 再次 setItem 到另一个位置。如果你想移动一个 item，先用 takeItem 取出来，再 setItem 到新位置。直接把同一个 item 指针 setItem 到两个位置会导致内存错误。

第四个坑是 setHorizontalHeaderLabels 传入的列表长度和 columnCount 不匹配时不会报错。多余的标题被忽略，不够的列保持默认。养成习惯：setHorizontalHeaderLabels 的列表长度始终和 columnCount 保持一致。

第五个坑是 QTableWidget 的 clear() 会同时清除表头标签。如果你自定义了表头标签并且想保留它们，用 clearContents() 只清空单元格内容。如果用 clear() 后又发现表头没了，你需要重新调用 setHorizontalHeaderLabels。

## 5. 练习项目

我们来做一个综合练习：创建一个"学生信息管理表"窗口。中央是一个 6 列 QTableWidget（学号、姓名、性别、年龄、专业、成绩），预先填充 5-8 条学生数据。水平表头使用 setHorizontalHeaderLabels 设置有意义的列标题，垂直表头隐藏。表格支持行选择模式（setSelectionBehavior(QAbstractItemView::SelectRows)），点击某一行时在右侧面板用 QLabel 显示该行的完整信息。窗口上方有"添加学生"按钮和"删除选中行"按钮——添加时弹出一个 QInputDialog 逐项输入学生信息（或者用多个 QLineEdit 组成的输入面板），删除时删除当前选中的整行。双击单元格可以原地编辑（默认行为，flags 包含 ItemIsEditable）。cellChanged 信号用于在状态栏实时显示"已修改: (行, 列)"。currentCellChanged 信号用于在右侧面板同步更新当前行的详情。底部有一个 QLabel 显示"总计 X 名学生，平均成绩 Y.Y 分"。

提示：遍历所有行取成绩列的值来计算平均分。添加行时先 setRowCount(rowCount + 1)，然后为新行的每列创建 QTableWidgetItem 并 setItem。删除行时用 removeRow(int row) 一次性删除整行。

## 6. 官方文档参考链接

[Qt 文档 -- QTableWidget](https://doc.qt.io/qt-6/qtablewidget.html) -- 便捷表格控件

[Qt 文档 -- QTableWidgetItem](https://doc.qt.io/qt-6/qtablewidgetitem.html) -- 表格单元格条目

[Qt 文档 -- QHeaderView](https://doc.qt.io/qt-6/qheaderview.html) -- 表头控件

[Qt 文档 -- QAbstractItemView::SelectionBehavior](https://doc.qt.io/qt-6/qabstractitemview.html#SelectionBehavior-enum) -- 选中行为枚举

---

到这里，QTableWidget 的核心用法就全部讲完了。setRowCount 和 setColumnCount 定义了表格的基本骨架，setItem 和 item 让你通过行列号精确操作每个单元格的数据，setHorizontalHeaderLabels 和 setVerticalHeaderLabels 给表格加上有意义的表头，cellChanged、cellClicked 和 currentCellChanged 三个信号覆盖了表格控件最常见的交互需求。当你的数据是二维表格且不需要复杂的自定义 Model 时，QTableWidget 就是效率最高的选择。

## 进阶：QTableWidget 进阶


[3.49 QTreeView 进阶](49-qtreeview) 结尾把下一站指到二维表，说 QTableWidget 的壳与 QTreeWidget 同族，48 篇攒下的读壳经验正好复用。本篇接的就是这一棒。壳里的事咱们读细：默认选中跟树不一样，setItem 在排序开着时会自己搬行，cellChanged 与 itemChanged 是同一个出口的两个名字，setSpan 的记录放在视图手里。冻结首行首列压轴，它要第二只表格配合才做得出来。46-49 篇讲过的虚拟化、委托链、selectionModel 通用机制，本篇只挂链不重讲。

引用文件咱们交代清楚。QTableWidget 侧，咱们主要读 qtablewidget.cpp 与 qtablewidget.h，setSpan 与尺寸调整的几个函数在 qtableview.cpp，QSS 的落点在 qstylesheetstyle.cpp，位于 widgets/styles 目录，官方冻结示例在 qtbase/examples 里，路径在 widgets/itemviews 下，名字叫 frozencolumn/。配套示例完整玩法放结语，正文引用文件名加行号。

### 默认选中是格子级加扩展多选，树的默认搬过来不成立

49 篇咱们验过 QTreeView 构造把选择行为改成 SelectRows，整行选中开箱即得。QTableWidget 没有这一步。它的两个构造只建内部模型，再调 QTableWidgetPrivate::setup，出处 qtablewidget.cpp 第 1873-1890 行，setup 只做信号接线，不碰选择（第 1601-1626 行），中间隔着的 QTableViewPrivate::init 也不碰，出处 qtableview.cpp 第 577-603 行。出厂值停在 QAbstractItemView 构造的初始化列表，SelectItems 加 ExtendedSelection，出处 qabstractitemview.cpp 第 50-51 行。笔者在本机拿 offscreen 模式建了一只三行三列的空表，行为打出来是 SelectItems，模式是 ExtendedSelection，与源码对上了。想要整行选中，您自己调 setSelectionBehavior(SelectRows)，Ctrl 加拖选的 Excel 手感，ExtendedSelection 本来就在位。

编辑触发器倒是被动过一处。咱们翻 init 能看到，加了一句 AnyKeyPressed（qtableview.cpp 第 581 行），所以焦点在表格上时按一个可打印键就能进编辑，不必等双击。

### setItem 在排序开着时会自己搬行

咱们从 QTableModel::setItem 读起，出处 qtablewidget.cpp 第 157-213 行。旧 item 被 delete，第 163-169 行，格子里的老物件不会留给您，想拿走就用 takeItem。排序开着、您设的又正是排序列时，代码走进有序插入，算出落点后 moveRows 把整行挪过去（第 180-207 行），这一步才是要紧处。填表时每 setItem 一次行就跳一次，填完的表行序已经不是您写的顺序了。

排序的兜底还有一层，咱们看 QTableWidgetPrivate::dataChanged，它在数据变化时检查排序列，命中就 ensureSorted（qtablewidget.cpp 第 1707-1717 行），开排序之后连改一个数字都会引发重排。所以纪律是数据填完再 setSortingEnabled(true)，反过来写就要吃行序的亏。

### cellChanged 与 itemChanged 是同一个出口的两个名字

两组信号都声明在 qtablewidget.h 第 278-295 行，item 系带 QTableWidgetItem 指针，cell 系带行列号，您挑顺手的用。咱们追到实现里看，它们不是两件事，出口只有一个：

```cpp
// itemChanged 与 cellChanged 的唯一出口（qtablewidget.cpp 第 1676-1681 行，摘录）
void QTableWidgetPrivate::emitItemChanged(const QModelIndex &index)
{
    Q_Q(QTableWidget);
    if (QTableWidgetItem *item = tableModel()->item(index))
        emit q->itemChanged(item);
    emit q->cellChanged(index.row(), index.column());
}
```

触发链咱们顺着追一遍。QTableWidgetItem::setData 改完数据，去调 QTableModel::itemChanged，出处 qtablewidget.cpp 第 1390-1413 行，它发 dataChanged（第 780-802 行），setup 里接好的线把咱们引到 emitItemChanged，接线在第 1617-1618 行。您在槽里改同一个格子，信号再发一轮，没拦着就是无限循环，三样任选：加布尔闸，blockSignals，或者槽里判断值没变就返回。自动算总分的场景尤其容易中招，合计列的更新咱们盯着这根线。

表头 item 走的是岔路。咱们在 itemChanged 的实现里能看到，发现 item 是表头物件时，发的是 headerDataChanged（qtablewidget.cpp 第 784-793 行），所以行列表头的文字变化不进 cellChanged，监听表头得用 QHeaderView 的信号。

### setCellWidget 放进真控件，所有权规则要读清楚

setCellWidget 声明在 qtablewidget.h 第 248-249 行，咱们看实现，换成索引再调 QAbstractItemView::setIndexWidget，出处 qtablewidget.cpp 第 2319-2323 行。旧控件被 deleteLater（qabstractitemview.cpp 第 3332-3336 行），所有权整个交给表格，文档把话说得很直白，被替换的 QLineEdit 会被删掉。

一个名字上的事您记准。QTableWidget 没有 setItemWidget，那个名字属于 QTreeWidget（qtreewidget.h 第 276 行）和 QListWidget（qlistwidget.h 第 213 行），表格这边的对应物叫 setCellWidget，迁移代码别找错函数。代价也直说：每个格子一只 QWidget，控件盖在 item 上，item 本来的绘制和 QSS ::item 皮肤全都不管用，几千行的表这么铺，内存和布局都吃不消。小表和特殊交互格用它，大表用委托，46-47 篇讲过的路。

编辑相关咱们顺手说三个函数。editItem，openPersistentEditor，closePersistentEditor，都声明在 qtablewidget.h 第 242-246 行，实现都是换回索引再调基类，出处 qtablewidget.cpp 第 2244-2280 行。想给一列常驻编辑器，openPersistentEditor 配委托，比每格 setCellWidget 轻。

### 表头也是 QTableWidgetItem，住在另一排数组

表头的读取与设置，咱们用三个函数，horizontalHeaderItem，setHorizontalHeaderItem，takeHorizontalHeaderItem，声明在 qtablewidget.h 第 220-226 行。set 的时候 item 的 view 指针指到表上，take 的时候置回空（qtablewidget.cpp 第 2073-2096 行）。便利函数 setHorizontalHeaderLabels，内部就是逐列造 item 再 set。表头 item 与数据 item 分开存，所以表头也有一套 QTableWidgetItem 的本事，字体、对齐这些照设不误。

### setSpan 的记录放在视图手里，插删行列会挪、排序不挪

setSpan 与 clearSpans 是 QTableView 的接口，咱们从声明看起，qtableview.h 第 80、83 行，QTableWidget 靠继承拿到，类声明见 qtablewidget.h 第 192 行。合并的记录存在视图私有侧的 spans 集合（qtableview_p.h 第 179 行），与模型里的 item 是两本记录，后面的行为差异全从这儿起头。

重叠的合并会被当面拒绝，笔者把处理代码翻出来给您看：

```cpp
// 重叠 span 直接拒绝（qtableview.cpp 第 715-720 行，摘录）
QSpanCollection::Span *sp = spans.spanAt(column, row);
if (sp) {
    if (sp->top() != row || sp->left() != column) {
        qWarning("QTableView::setSpan: span cannot overlap");
        return;
    }
```

对没合并过的格子调 setSpan(row, col, 1, 1)，同样被 qWarning 拒掉（qtableview.cpp 第 729-732 行），您就当这次调用不存在。对已有合并的左上角调 1x1 才是撤销，宽高归零后 span 被删除（第 721-724 行，删除动作在 updateSpan 第 104-107 行）。一口气全清用 clearSpans（第 3457-3462 行）。

插删行列时，视图会替咱们维护这本记录。updateInsertedRows 把每个 span 的上下沿平移，出处 qtableview.cpp 第 187-213 行，接线在第 975-1003 行，所以在合并过的表里插一行，合并块会跟着挪对位置。排序就不管了，QTableModel::sort 干的活，是把模型里的 tableItems 数组换序，出处 qtablewidget.cpp 第 497-547 行，span 一个字没动，内容却在记录底下换了行。又要排序又要合并的表没有两全接口，排序前 clearSpans，排完按新的行号重设。

示例里两处合并咱们看写法。setSpan(0, 0, 2, 1) 把项目列的产品 A 和 B 竖着并成一块，setSpan(4, 6, 2, 1) 并备注列的产品 E 和 F（frozen_table.cpp 第 67、69 行）。被盖住的格子还在模型里，item(4, 6) 照常拿得到，示例还给它改了文字（第 71 行），只是不画。

### 尺寸与皮肤：resizeRowsToContents 这几个函数，还有 QSS 的 ::item

尺寸调整的四个函数，resizeRowToContents、resizeRowsToContents、resizeColumnToContents、resizeColumnsToContents，声明在 qtableview.h 第 93-96 行，咱们从全体版看起。全体版一句话完事，调的是 QHeaderView 的 resizeSections，参数给 ResizeToContents，出处 qtableview.cpp，行号第 3321-3328 行与第 3350-3357 行，单行单列版取两边提示的较大者，一边是委托给的内容，一边是表头给的，行号第 3307-3318 行与第 3336-3347 行，所以调完的列宽至少容得下表头文字。这几个函数要逐格向委托要提示，格子多时开销跟着涨，填完数据调一次就够，别挂在每个 cellChanged 里。

QSS 侧咱们换个角度，QTableWidget::item 选择器改的是每个格子的皮肤，落点在 PE_PanelItemViewItem 原语，出处 qstylesheetstyle.cpp，第 4896-4900 行。行背景有一段兼容处理，同一行的底色借 item 的背景规则来画（第 4864-4886 行），所以给 item 设背景色就行。网格线的颜色归 gridline-color 属性管（第 692 行登记，第 5721 行接线）。

### 冻结：叠第二只表格，父对象挂在哪决定它跟不跟着滚

QTableWidget 自己没有冻结接口。官方 Frozen Column Example 的路数是叠一只子视图盖在数据区上，仓库示例照着做了，但父对象的选择有一处值得咱们对照着学。

挂到 viewport 上是最直觉的写法，仓库示例就是把 m_frozenTable 挂到主表 viewport 上，见 frozen_table.cpp 第 81 行。问题出在滚动上。表格滚动的实现，是 QAbstractItemViewPrivate 的 scrollContentsBy 里那句 viewport->scroll(dx, dy)（qabstractitemview_p.h 第 217-220 行），QWidget::scroll 连子控件一起平移，主表一滚，冻结块跟着内容一起走了。示例又没有滚动后重摆的代码，冻结效果在滚动时就散了，您跑起来一滚动就能看见。

官方示例的解法是结构性的，咱们看它怎么挂。frozenTableView 以 QTableView 自身为父，见 freezetablewidget.cpp 第 13 行，跟 viewport 平级，viewport 的平移带不走它，垂直滚动再拿两只视图的滚动条，用 valueChanged 互相同步（第 23-26 行），冻结视图的内容跟着主表滚，位置却停在左上不动。选中联动靠 setSelectionModel 共享一套选择模型（第 52 行），拖列宽的联动靠 sectionResized 信号，行号第 18-21 行。仓库示例的选中联动与列宽联动也都做对了（frozen_table.cpp 第 86、99-102 行），位置摆法也一致：横坐标从竖表头右边起，纵坐标从横表头下边起，尺寸取冻结区的行高列宽（第 111-122 行）。

还有一个便宜可捡。主表的行列表头本来就是 viewport 之外的独立控件（QTableViewPrivate::init，qtableview.cpp 第 577-603 行），天生不随视口滚，咱们要手工补的只有数据区里的行或列。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过，默认选中值另在本机 offscreen 模式实测对上。QTableWidget 属现成组件，链接 Qt6::Widgets 即可。

[Qt 文档 · QTableWidget](https://doc.qt.io/qt-6/qtablewidget.html) -- setItem、setCellWidget 与两组 cell/item 信号的定义处

[Qt 文档 · QTableWidgetItem](https://doc.qt.io/qt-6/qtablewidgetitem.html) -- 格子物件的数据角色与 clone

[Qt 文档 · QTableView](https://doc.qt.io/qt-6/qtableview.html) -- setSpan、clearSpans 与几个 resize 函数，51 篇的主角

[Qt 文档 · QHeaderView](https://doc.qt.io/qt-6/qheaderview.html) -- resizeSections 与表头信号

[Qt 文档 · Frozen Column Example](https://doc.qt.io/qt-6/qtwidgets-itemviews-frozencolumn-example.html) -- 冻结列的官方实现

---

QTableWidget 的壳咱们读到这里，便利该给的都给了，代价也都摆上了台面：每格一个物件的模型，排序与合并不能两全，控件铺格子费内存。下一站 [3.51 QTableView 进阶](51-qtableview)，脱掉壳直接配 QAbstractTableModel，万行级的表在那里才是正路。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/50-qtablewidget-advanced/，可执行文件 50-qtablewidget-advanced）。八行八列的表，项目列和备注列各有一处合并，左上角叠着一只一格的冻结表。顺手做两个实验：拖动主表第 0 列的边界，冻结块的宽度跟着变，这是 sectionResized 那对连接在干活。再垂直滚一下，看冻结块跟着内容走散，这就是正文说的滚动问题，修法您挑一个：滚动条 valueChanged 一响就把 updateFrozenTableGeometry 再调一遍，或者学官方示例把冻结表改挂到表格本体。示例没做这一步，正好留给您练手。

完成标准照旧。默认选中值是哪两样，您说得出。setItem 为什么在排序开着时搬行，您对得上调用链。cellChanged 的递归怎么断，您有数。setSpan 在插删与排序下各是什么表现，您答得上。冻结方案里父对象挂在哪决定什么，您讲得清。
