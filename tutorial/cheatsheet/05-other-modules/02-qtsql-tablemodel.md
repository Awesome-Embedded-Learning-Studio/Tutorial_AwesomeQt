---
title: "QSqlTableModel 速查"
description: "QSqlTableModel 怎么建、怎么选编辑策略、怎么提交回滚、怎么过滤排序、怎么显示关联表，笔者按用法逐个讲。"
classes:
  - QSqlTableModel
  - QSqlRelationalTableModel
  - QSqlRelationalDelegate
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSqlTableModel 速查

QSqlTableModel 把数据库里的一张表装进模型里，配上一个 QTableView 就能显示和编辑了，您不用手写 SQL。笔者在本页按用法把它的 API 过一遍，开头讲了创建，中间是编辑策略、提交回滚、过滤排序和增删行的用法，末尾是关联表的用法。它的行为为什么这样、哪里会出事，笔者放在手册页里，本页您只看怎么用。

## 创建并显示一张表

您要展示一张已有的表，连接设置好了，表名给了，数据查了回来，视图一挂就出来了：

```cpp
#include <QSqlDatabase>
#include <QSqlTableModel>
#include <QTableView>

QSqlDatabase db = QSqlDatabase::addDatabase("QSQLITE");
db.setDatabaseName("company.db");
db.open();

auto *model = new QSqlTableModel(this);
model->setTable("employees");
model->select();

auto *view = new QTableView;
view->setModel(model);
```

`setTable()` 声明的只是表名，真正去数据库里查数据的是 `select()`。默认策略下您双击单元格就能编辑，改动自己就写进了数据库。列头显示的是字段名，您想换成人看得懂的文字，用的就是 `setHeaderData()`：

```cpp
model->setHeaderData(0, Qt::Horizontal, "编号");
model->setHeaderData(1, Qt::Horizontal, "姓名");
view->hideColumn(0);   // 编号列不显示，数据还在
```

## 三种编辑策略：setEditStrategy

改动什么时候写进数据库，由 `setEditStrategy()` 说了算，您按提交的时机选一个：

```cpp
model->setEditStrategy(QSqlTableModel::OnManualSubmit);
```

| 策略 | 提交时机 | 适合 |
| --- | --- | --- |
| `OnFieldChange` | 每改一格立即提交 | 临时浏览，几乎不用 |
| `OnRowChange`（默认） | 焦点换到另一行时提交 | 简单的浏览加编辑 |
| `OnManualSubmit` | 您调 `submitAll()` 才提交 | 要校验、要撤销的正式界面 |

`OnManualSubmit` 下您改多少都不入库，点了保存才写。所以换策略要放在加载数据之前，编辑到一半换策略会把没提交的改动全丢掉。

## 提交与回滚：submitAll 和 revertAll

您要的保存和撤销，在手动策略下靠的就是下面两个函数：

```cpp
if (!model->submitAll()) {
    qWarning() << model->lastError().text();   // 失败原因在这里
}
model->revertAll();   // 放弃全部未提交的改动
```

`submitAll()` 把所有挂起的插入、修改、删除一次写进数据库，成功的行不会在重试时重复提交，失败的那次之后您修好原因再调一遍就行。`revertAll()` 把模型退回上次 `select()` 时的样子，用户改乱了想反悔，这一句就够了。

## 过滤与排序：setFilter 和 setSort

您要只看一部分行，或者要按某列的顺序排，写好了条件再查一次：

```cpp
model->setFilter("department = 'Engineering' AND salary > 50000");
model->setSort(3, Qt::DescendingOrder);   // 第 3 列降序
model->select();                          // 改完必须查一次才生效
```

`setFilter()` 的参数是 SQL 的 WHERE 条件，写的时候不用带 WHERE 关键字，AND、LIKE、IN 都是能写的。条件里有用户输入的话，您要记得把转义做了，这个函数是不做参数绑定的。`setSort()` 的第一个参数是列号，列号是从 0 数起的。

## 新增与删除行：insertRow 和 removeRow

加一行您拿 `rowCount()` 当位置，填完了格子再交出去，删一行就用当前选中的行号：

```cpp
int row = model->rowCount();
model->insertRow(row);
model->setData(model->index(row, 1), "新员工");
model->setData(model->index(row, 3), 50000.0);
model->submitAll();   // 手动策略下要这一句

model->removeRow(view->currentIndex().row());
model->submitAll();
```

新行进模型的时候会发 `primeInsert()`，您连上它给新行填默认值。手动策略下的删除只是标记，您调 `revertAll()` 就能把它们整批收回，而非手动策略一次只许插一行删一行，缓存里还有别的改动时这两口子会返回 false。

## 关联表：setRelation 和 QSqlRelationalDelegate

外键列要显示成另一张表的文字，您声明一次关联，查询就替您把 id 换成了名称：

```cpp
auto *model = new QSqlRelationalTableModel(this);
model->setTable("orders");
model->setRelation(1, QSqlRelation("customers", "id", "name"));
model->select();

view->setModel(model);
view->setItemDelegate(new QSqlRelationalDelegate(view));
```

`setRelation()` 的三个参数是本表的列号、关联表名、显示列名。装上了 `QSqlRelationalDelegate` 之后，编辑该列出来的是下拉框，用户选的是名称，写进表的还是 id。外键可能留空的表，您加一句 `model->setJoinMode(QSqlRelationalTableModel::LeftJoin)`，空外键的行才显示得出来。

## 另见

- [手册：QSqlTableModel：编辑策略、select 与提交](/beginner/05-other-modules/02-qtsql-tablemodel)，改动什么时候入库、select 为什么丢改动、没主键的表为什么改错行。
- [文档：QSqlTableModel（Qt 6）](https://doc.qt.io/qt-6/qsqltablemodel.html)，[QSqlRelationalTableModel](https://doc.qt.io/qt-6/qsqlrelationaltablemodel.html)，[QTableView](https://doc.qt.io/qt-6/qtableview.html)。
