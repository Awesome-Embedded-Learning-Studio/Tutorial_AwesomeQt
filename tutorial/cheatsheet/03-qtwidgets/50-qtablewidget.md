---
title: "QTableWidget 速查"
description: "QTableWidget 怎么建表、怎么读写格子、怎么设表头、怎么接信号、怎么加删行，笔者按用法逐个讲。"
classes:
  - QTableWidget
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTableWidget 速查

QTableWidget 是 Qt 给二维表格准备的现成控件，您摆出行列、放上数据就能用。笔者在本页按用法把它的常用 API 过一遍，行为和机制的解释都在手册页里，这里您只看怎么写。

## 建表，连同行列数和表头

行列数您可以传进构造函数，之后的行列也可以用 `setRowCount` 和 `setColumnCount` 随时改：

```cpp
#include <QTableWidget>
#include <QTableWidgetItem>
#include <QHeaderView>

auto *table = new QTableWidget(3, 4, this);   // 3 行 4 列
table->setHorizontalHeaderLabels({"姓名", "年龄", "城市", "备注"});
table->verticalHeader()->hide();              // 行号那排表头不要就藏掉
table->horizontalHeader()->setSectionResizeMode(0, QHeaderView::ResizeToContents);
table->horizontalHeader()->setStretchLastSection(true);
```

`setHorizontalHeaderLabels` 传的列表比列数短的时候，多出的列保持默认标题，多出来的标题就被忽略了，您让两边对齐就省心。`ResizeToContents` 让该列的宽度跟着内容自适应，`setStretchLastSection(true)` 让最后一列占满剩下的宽度。

## 写格子：setItem 和 item 的属性

一个格子装的是一个 `QTableWidgetItem`，您把文字、图标、复选框和自定义数据都挂在它身上：

```cpp
auto *item = new QTableWidgetItem("张三");
item->setIcon(QIcon::fromTheme("user-available"));
item->setCheckState(Qt::Checked);
item->setData(Qt::UserRole, 1001);            // 存自己的业务编号
item->setFlags(item->flags() & ~Qt::ItemIsEditable);  // 设成不可编辑
table->setItem(0, 0, item);
```

`Qt::UserRole` 及以上的角色是留给您存自定义数据的，读的时候用 `data(Qt::UserRole).toInt()` 取回。您想让某个格子不可编辑，把 flags 里的 `Qt::ItemIsEditable` 位去掉就行。

## 读格子：判空之后再用

空格子返回的是 `nullptr`，您读了就崩，判空是必须的：

```cpp
if (QTableWidgetItem *cell = table->item(0, 0)) {
    QString name = cell->text();
    int id = cell->data(Qt::UserRole).toInt();
}
```

您想拿走一个格子里的物件而不被删掉，靠的是 `takeItem(row, col)`，它把指针交到了您手上，之后放回原位、挪到别格或者删掉都随您。

## 接信号：三个常用的

您常用的三个信号里，`cellClicked` 管的是单击，`cellChanged` 管的是内容变化，`currentCellChanged` 管的是当前格子的移动，鼠标、键盘和程序调用都算在它的范围内：

```cpp
connect(table, &QTableWidget::cellClicked,
        this, [this](int row, int col) { showDetail(row); });
connect(table, &QTableWidget::cellChanged,
        this, &MainWindow::onCellChanged);
connect(table, &QTableWidget::currentCellChanged,
        this, [this](int curRow, int, int, int) { syncHighlight(curRow); });
```

`cellChanged` 和 `itemChanged` 是同一笔变化发出的两个信号，您连一个就够。您的槽里要再改格子内容的话，加一个值没变就返回的判断，改动套了改动就会递归。

## 加删行和批量填充

您加一行用的是 `insertRow`，删一行用的是 `removeRow`，清空用的是 `clearContents()`（表头留着）或者 `clear()`（全清）：

```cpp
int row = table->rowCount();
table->insertRow(row);
table->setItem(row, 0, new QTableWidgetItem("李四"));
table->removeRow(table->currentRow());
```

您批量填充或者重置数据的时候，把 `blockSignals(true)` 和 `blockSignals(false)` 夹在填充的两头，填充过程就不触发成串的 `cellChanged`。排序要用的话，`setSortingEnabled(true)` 放在数据填完了之后，您填的顺序才不会被排序打乱。

## 格子里放真控件：setCellWidget

您想让某格是一个按钮或者输入框，用的是 `setCellWidget`，控件从此归了表格管：

```cpp
auto *btn = new QPushButton("详情");
table->setCellWidget(row, col, btn);
connect(btn, &QPushButton::clicked, this, &MainWindow::showDetail);
```

您拿它管小表和个别交互格就够了，大表的自定义外观交给委托去画。

## 另见

- [手册：QTableWidget](/beginner/03-qtwidgets/50-qtablewidget)，物件归属、排序搬行、信号出口和 setCellWidget 代价的机制解释。
- [文档：QTableWidget（Qt 6）](https://doc.qt.io/qt-6/qtablewidget.html)，[QTableWidgetItem](https://doc.qt.io/qt-6/qtablewidgetitem.html)。
