---
title: "QSqlTableModel：编辑策略、select 与提交"
description: "界面上的编辑什么时候写进数据库，select 为什么会丢掉没提交的修改，submitAll 逐行做了什么，没有主键的表为什么改错行，外键列怎么显示成另一张表的文字。行为对照 Qt 6.9.1 源码。"
classes:
  - QSqlTableModel
  - QSqlQueryModel
  - QSqlRelationalTableModel
  - QSqlRelationalDelegate
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSqlTableModel：编辑策略、select 与提交

QSqlTableModel 把一张数据库表装进 Qt 的 Model/View 架构里，您给它一个表名，它替您生成 SELECT 语句，您的编辑直接发生在单元格里。只读的查询结果用 QSqlQueryModel，外键列要显示成另一张表的文字，那活归它的子类 QSqlRelationalTableModel，末尾的两节讲它。

创建它您只要一个表名加一句 `select()`，视图挂上去您就能看到数据：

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

默认策略下您双击单元格就能改，您的改动自己写进数据库。改动到底什么时候写进去、写的时候有什么条件，本页把这些地方顺着走一遍。

## 三种编辑策略，改动什么时候写进数据库

您在界面上改了一个单元格，这个改动经由 `setData()` 进了模型，它什么时候写到数据库，由 `EditStrategy` 说了算（`qsqltablemodel.h:28`）。它的取值有三个，`OnFieldChange` 每改了一格就写一格，`OnRowChange` 在您把焦点换到另一行的时候提交那一行，`OnManualSubmit` 把全部改动攒在了内存里，等您调 `submitAll()`。

换成不同的策略，咱们只改一句代码：

```cpp
model->setEditStrategy(QSqlTableModel::OnManualSubmit);
```

改动进了 `setData()` 之后，`OnFieldChange` 是当场调 `submit()` 提交的（`qsqltablemodel.cpp:561–562`），`OnRowChange` 的提交靠视图在换行时调模型的 `submit()`，它对两种自动策略都把活转给了 `submitAll()`（`qsqltablemodel.cpp:769–775`），而 `OnManualSubmit` 谁也不打扰，改动就搁在缓存里等着咱们。

值得说的是 `setEditStrategy()` 本身，它把缓存整个 `revertAll()` 掉了，然后才换成新的策略（`qsqltablemodel.cpp:822–826`）。所以您编辑到一半的时候切换策略，没提交的修改一个不剩地丢了，所以策略要定在加载数据之前。

## OnFieldChange 遇到新插入的行，会退回换行才提交

名义上 `OnFieldChange` 每改了一格就即时入库，新插入的行是例外，它退回 `OnRowChange` 的行为（`qsqltablemodel.cpp:806–809` 的注释写明了这一点）。也就是说您在 `OnFieldChange` 下点了新增，那一行的各个格子还是自由编辑，要等您换到别的行才一起提交，跟您对这个策略“永不手动提交”的预期对不上。

所以“插一行、填几格”的流程，您用 `OnManualSubmit` 反而省心，填错了 `revertAll()` 能整行收回，填好了 `submitAll()` 一次入库。

## select 会把没提交的修改一起丢掉

`select()` 重新生成了一遍查询，装数据的动作是清空缓存再执行新的查询（`qsqltablemodel.cpp:335–346`），它清掉的正是那些还没提交的编辑，文档在 `qsqltablemodel.cpp:324` 明说了会回退未提交的修改。咱们把它放进实际场景，`OnManualSubmit` 下您的刷新按钮要是直接调 `select()`，用户改了一半的数据就没了。稳妥的写法是刷新以前检查 `isDirty()`，脏了就弹一个确认框。

过滤条件走的是同一条路，`setFilter()` 在查询活动着的时候立刻重新 `select()`（`qsqltablemodel.cpp:1215–1219`），您的筛选动作同样会清掉未提交的编辑。`setSort()` 反而只是把列号和方向记下来（`qsqltablemodel.cpp:924–928`），要等您下一句 `select()` 才生效。所以过滤和排序改完都要调 `select()`，这一点两处是一致的。

## submitAll 逐行过缓存，全过了才整表重查

您调 `submitAll()` 的时候，它按行号的顺序把缓存过了一遍，插入、更新、删除各走各的 SQL（`qsqltablemodel.cpp:708–721`），成功了一行就把该行标成了已提交（`qsqltablemodel.cpp:733`）。中途哪一行提交失败了，循环当场就停了，剩下的行留在缓存里（`qsqltablemodel.cpp:738–739`），您查 `lastError()` 修好之后再次 `submitAll()`，之前成功的行不会重复提交。

自增主键列倒是有一处待遇，插入成功之后它把数据库生成的新键值 `lastInsertId()` 写回缓存里的那行（`qsqltablemodel.cpp:727–731`），所以新行的 id 您不用自己猜。

等全部的行都成功了，而 `OnManualSubmit` 会整表重新 `select()`（`qsqltablemodel.cpp:741–746`）。排序和过滤于是重新套了一遍，行在视图里的位置可能跳走，您正选着的那行也不例外，您看到的观感是“保存之后表格自己动了”。

## 没有主键的表，WHERE 里放的是整行的旧值

更新一行的 SQL 是 `updateRowInTable()` 生成的，WHERE 子句用的值来自 `primaryValues()`（`qsqltablemodel.cpp:597`）。咱们看这个函数的实现，它取的是主键索引，表上没有主键的时候，它就退回整个记录当键用了（`qsqltablemodel.cpp:1390–1399`），UPDATE 于是带上了“所有列的值都等于旧行”这样的条件。表里有两行完全一样的时候，您提交其中一行的修改，两行就一起被改了，您还看不出来。

`selectRow()` 的文档写了同样的条件，表上没有主键的时候，它就要求所有列的值都对得上（`qsqltablemodel.cpp:355`）。咱们建表的时候就把主键声明出来，这是使用该类的前提，在 SQLite 里写的就是 `PRIMARY KEY`。

## insertRows 只建缓存行，removeRows 的限制跟策略走

不管您设了什么策略，`insertRows()` 都不会主动地提交（`qsqltablemodel.cpp:1091`），它只是在缓存里多放了一个空行，同时发出了 `primeInsert()`（`qsqltablemodel.cpp:1124`），您连上这个信号，就能赶在新行进视图之前填好了默认值。非手动策略下还有数量的限制，咱们一次只许插一行，缓存里已经有改动的时候它直接返回 false（`qsqltablemodel.cpp:1103–1105`）。

`removeRows()` 在 `OnManualSubmit` 下允许咱们一次删掉多行，而非手动策略一次只许删一行，缓存里还有别的改动时它也返回 false（`qsqltablemodel.cpp:1051–1053`）。手动策略下的删除只是把缓存里的行标成 Delete（`qsqltablemodel.cpp:1059–1066`），您调 `revertAll()` 就能把它们整批收回，数据库里的数据一行都没动过。新插入还没提交的行走到删除时，它调的是 `revertRow()`，把它从缓存里整个抹掉了（`qsqltablemodel.cpp:1059–1060`）。

## 关联表的外键列，怎么显示成另一张表的文字

订单表里存的是客户 id，您想让界面上出现客户名称，用的是 QSqlRelationalTableModel 的 `setRelation()`（`qsqlrelationaltablemodel.cpp:484`），告诉它哪一列关联哪张表的哪个显示列。它重写了 `selectStatement()`，为每个关联列生成了一条 LEFT JOIN（`qsqlrelationaltablemodel.cpp:591–598`），查询直接替您把 id 换成了文字。

咱们跑进阶示例的时候，列头出来的是 `departments_name_2`。这是显示列和主表列重名时自动加的别名（`qsqlrelationaltablemodel.cpp:569–586`），多张关联表都选 `name` 的时候靠它区分列，您的代码不用管。默认的连接模式是 InnerJoin（`qsqlrelationaltablemodel.cpp:254`），源码里那句 FIXME 写着它的实现是坏的（`qsqlrelationaltablemodel.cpp:592`），外键留了 NULL 的行会整行消失，您想看到这些行就调 `setJoinMode(QSqlRelationalTableModel::LeftJoin)`。

它的读和写各有一条路。读的时候，`data()` 对改动过的行查字典换出显示值（`qsqlrelationaltablemodel.cpp:408–435`），字典是头一次用到时按关联表整表填的（`qsqlrelationaltablemodel.cpp:181–206`）。写的时候，`setData()` 把您给的显示文字在字典里反查回主键，查不到它就拒绝了这次写入（`qsqlrelationaltablemodel.cpp:451–463`）。所以用户在下拉框里选的是部门名称，写进员工表的依然是 `dept_id`，两层值您都不用手动换算。

## 下拉框编辑器由 QSqlRelationalDelegate 提供

咱们只把视图 `setModel()` 上去，您编辑关联列得到的还是个文本框，敲一个字典里没有的名称会被 `setData()` 拒掉，用户只会觉得是自己的输入出了问题。装上委托之后（delegate 就是替视图生成编辑控件的对象），`createEditor()` 会替咱们检查该列有没有关联，有就建一个绑到关联表上的 QComboBox（`qsqlrelationaldelegate.h:46–66`），编辑控件成了下拉框，名称是用户从列表里选的，敲错名称的失败就不存在了。

选完之后的回写是 `setModelData()` 做的，它把显示值和主键各写了一遍，显示值进了界面，主键进了数据库（`qsqlrelationaldelegate.h:86–110`）。咱们再看它的出处，这个类的实现整个内联在 `qsqlrelationaldelegate.h` 里，编译的条件是工程里得有 Qt Widgets，纯无界面的程序用不了它的下拉框。

## 跑一跑配套的工程

入门示例是咱们要跑的第一个工程，它是一个员工管理的窗口，表格、工具栏和筛选栏都齐了，用的策略是 `OnManualSubmit`：

```bash
cmake -S src/examples/beginner/05-other-modules/02-qtsql-tablemodel-beginner -B build/qtsql-tablemodel-beginner
cmake --build build/qtsql-tablemodel-beginner
./build/qtsql-tablemodel-beginner/02-qtsql-tablemodel-beginner
```

您启动它，窗口里的表格装了 8 行员工数据，按薪资的降序排好了，ID 列隐藏了。工具栏上给咱们备好了新增、删除、保存、撤销、刷新五个按钮，底部一行姓名和部门的筛选框。您可以改了一格不点保存，而直接去点刷新，格子里的内容回到数据库里的旧值，这就是前面说的 select 清缓存，点撤销也是同样的收回，点了保存之后改动入库，表格按排序的规则重新排。

进阶示例是咱们要跑的第二个工程，无界面的控制台程序，演示 `setRelation()` 的关联查询、过滤、排序、插行和改行：

```bash
cmake -S src/examples/advanced/05-other-modules/02-qtsql-tablemodel-advanced -B build/qtsql-tablemodel-advanced
cmake --build build/qtsql-tablemodel-advanced
./build/qtsql-tablemodel-advanced/02-qtsql-tablemodel-advanced
```

咱们真跑出来的是这样的（节选，列头的 `departments_name_2` 就是关联列的自动别名）：

```text
=== All Employees (dept_id mapped to department name) ===
id                  name                departments_name_2  salary
--------------------------------------------------------------------------------
1                   Alice               Engineering         72000
2                   Bob                 Engineering         65000
3                   Charlie             Marketing           58000
4                   Diana               Marketing           48000
5                   Eve                 Human Resources     55000
6                   Frank               Human Resources     42000
================================================================================

=== Multi-table JOIN (employees + departments + titles) ===
employee            department          title
------------------------------------------------------------
Alice               Engineering         Senior Engineer
Bob                 Engineering         Senior Engineer
Charlie             Marketing
Diana               Engineering
============================================================

Demo completed successfully. Exiting.
```

末段的两级关联（员工、部门、职位）是示例手写的 SQL JOIN，一次 `setRelation()` 管的只是其中一层，更深的关系要您自己写查询或者建 SQL 视图。

## 另见

- [速查：QSqlTableModel](/cheatsheet/05-other-modules/02-qtsql-tablemodel)，创建、策略、提交、过滤和关联表的速查卡。
- [教程：用 QSqlTableModel 编辑记录，选择逐行提交还是统一提交](/gui/21-database-report-print/03-qsqltablemodel-commit)，两种提交策略下的数据库对照实验。
- [教程：让桌面程序第一次打开 SQLite 数据库：Qt SQL 驱动与连接](/gui/21-database-report-print/01-first-sqlite-open)，连接和驱动从哪里来。
- [教程：带参数的查询、批量写入和失败回滚](/gui/21-database-report-print/02-parameterized-queries-transaction)，手写 SQL 时的参数化与事务。
- [教程：在另一线程查询数据，处理连接寿命和过期的查询结果](/gui/21-database-report-print/04-query-in-another-thread)，数据库连接在多线程下的限制。
- [文档：QSqlTableModel（Qt 6）](https://doc.qt.io/qt-6/qsqltablemodel.html)，[QSqlQueryModel](https://doc.qt.io/qt-6/qsqlquerymodel.html)，[QSqlRelationalTableModel](https://doc.qt.io/qt-6/qsqlrelationaltablemodel.html)，[QSqlRelationalDelegate](https://doc.qt.io/qt-6/qsqlrelationaldelegate.html)，[QTableView](https://doc.qt.io/qt-6/qtableview.html)。
