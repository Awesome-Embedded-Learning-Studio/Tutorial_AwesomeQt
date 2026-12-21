---
title: "QSqlDatabase 与 QSqlQuery：连接 SQLite、执行 SQL 和事务"
description: "连接名被顶掉时旧连接去了哪，驱动名写错了报什么，value() 按列名取值认的是别名还是列名，prepare 和绑定怎么走，事务为什么挂在连接上，错误从哪里读。行为对照 Qt 6.9.1 源码。"
classes:
  - QSqlDatabase
  - QSqlQuery
  - QSqlError
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSqlDatabase 与 QSqlQuery：连接 SQLite、执行 SQL 和事务

QtSql 模块管的是 SQL 数据库，您连库走 QSqlDatabase，执行语句和遍历结果的活归 QSqlQuery，出了错由 QSqlError 来描述，四者的分工是这样的。要让数据库表摆进界面里、由用户直接编辑的活是 QSqlTableModel 的，它的用法写在手册的下一页里。

SQLite 是您最常碰到的入门驱动，数据库就是本机的一个文件，您连上它只要几行：

```cpp
#include <QSqlDatabase>
#include <QSqlQuery>
#include <QSqlError>

QSqlDatabase db = QSqlDatabase::addDatabase("QSQLITE");
db.setDatabaseName("myapp.db");
if (!db.open()) {
    qDebug() << db.lastError().text();
    return 1;
}
```

## 连接名重复了，旧连接会被悄悄换掉

您只连一个数据库的时候，`addDatabase("QSQLITE")` 的第二个参数不用写，Qt 给它记的名字是 `qt_sql_default_connection`，这个名字的定义您能在 `qsqldatabase.cpp:39` 里找到。您要同时连两个库，比如本地连一个 SQLite 的，远端连一个 MySQL 的，就得给每个连接起自己的名字，取的时候用 `QSqlDatabase::database("local_db")`。

要是您把同一个名字传给了 `addDatabase()` 两遍，旧连接就会被您的新连接直接拿走换掉，只给您留下一条警告（`qsqldatabase.cpp:162–173`）。您的代码手里要是还握着旧连接的 QSqlDatabase 对象，它从此就是个失效的句柄，再拿它去查就读不到东西了。所以连接名您要么起得清楚，要么复用以前用 `contains()` 查一下，这个名字管的是 Qt 内部的一张连接表，和数据库文件的名字是两回事。

## 驱动名写错了，警告里会带着可用的驱动

驱动名是大小写敏感的，`"QSQLITE"` 写成 `"qsqlite"` 就找不到了。Qt 找驱动的路是这样的，它在内部的一张注册表里查一遍，查不到的再按插件加载，两处都没有的话它就发一条警告，警告里把现在可用的驱动名列出来（`qsqldatabase.cpp:664`），然后把连接换成内部的空驱动。您这时调 `open()` 拿到的是 `false`，`lastError()` 里给您的说法是驱动没有加载。

咱们写代码的时候，比较稳的做法是打印一遍 `QSqlDatabase::drivers()`，看看您要的名字在不在列表里，然后您往 `addDatabase()` 里传。构建里链接了 `Qt6::Sql` 不等于驱动插件也在，SQLite 的插件一般随 Qt 一起装，MySQL 和 PostgreSQL 的插件您得单独装开发包。

## SQLite 的数据库就是一个文件，文件不存在它给您建一个

`setDatabaseName()` 对 QSQLITE 驱动来说传的就是文件的路径，文件不存在的话，SQLite 在打开的时候给您新建一个空库，Qt 文档在 `setDatabaseName()` 的说明里也是这么写的（`qsqldatabase.cpp:848`），驱动底下走的是 `sqlite3_open_v2()`（`qsql_sqlite.cpp:826`）。所以您不需要提前建库，头一次 `open()` 就都就位了。

不过目录的这一层 SQLite 是不管的，路径里的目录不存在它就报错，新建的只有文件本身。您的路径按程序运行时的工作目录展开，同一个程序从不同的目录启动，就会在两个地方各落一个库文件了，数据丢了的时候，多数的原因出在这里。所以发布的时候您把路径拼成绝对路径，或者放到用户的数据目录里去。

## value() 按列名取值，认的是结果集里的名字

查询出来的结果一行是一行的，您取值有两条路，按下标走的是 `value(0)`，按名字走的是 `value("salary")`。按名字走的实现是这样的，它在结果集的记录里查这个名字的下标，查到了再按下标取值（`qsqlquery.cpp:457–463`），名字查不到就给您一个空的 QVariant，还有一条警告提醒您字段名不存在。

您查名字能不能查到，看的是查询结果里登记的名字，下标取值的路是不查名字的。您在 SQL 里写了 `SELECT salary * 12 AS annual_salary`，结果集里这个列就叫 `annual_salary` 了，原始的列名 `salary` 就查不到了。所以 `value()` 的参数跟着 SELECT 里实际出现的名字走，写了别名您就用别名，没有别名的话就用列名，按下标取值的路根本不查名字，咱们对着 `qsqlquery.cpp:438–445` 看一遍就清楚了。

## prepare 加绑定，SQL 的骨架和值分开走

把用户输入直接拼进 SQL 字符串是靠不住的，输入里带了一个单引号，SQL 的结构就散了，查询出错还是轻的，整张表被清掉了就严重了。您改用 `prepare()` 加 `bindValue()`，SQL 的骨架和值分开走，占位符是骨架上留的洞，值是后填进去的，单引号和特殊字符都由驱动层替您转义，填不进骨架里去的。

两种占位符是等价的，命名占位符您写 `:name`，配的是 `bindValue(":name", v)`，位置占位符您写 `?`，配的是按顺序填的 `addBindValue()`。Qt 在准备语句的时候，把命名占位符改写成驱动认识的形式（`qsqlresult.cpp:81`），改写的过程对您是透明的。列多了之后命名占位符不容易填错顺序，位置占位符写起来是短一些的，咱们按口味选就好。

预编译的好处还有一层，它是在批量写入的时候就兑现了。同一个 `prepare()` 您只编译一次，循环里换的只是绑定的值，数据库就不用把语句重新解析几十遍了，批量插入配合下面的事务一起用，速度的差别您跑一遍入门示例就能看出来了。

## numRowsAffected 告诉您语句真的改到了几行

`UPDATE` 和 `DELETE` 执行成功不等于改到了行，`WHERE` 条件没匹配上的时候语句照样返回 `true`，改动的行数是零。`numRowsAffected()` 返回上一条语句实际改动的行数（`qsqlquery.cpp:800–804`），咱们入门示例跑出来的是这样的：

```text
更新 Alice 薪资，受影响行数: 1
删除 Bob，受影响行数: 1
```

您拿返回的数判断操作有没有命中预期，删了应当存在的记录、结果却是 0，多半是条件写偏了。`numRowsAffected()` 的用法只对不返回结果集的语句有意义，SELECT 走的是 `next()` 一行一行遍历，方向是不一样的。

## 事务挂在连接上，提交之前活跃的查询要收尾

事务的三个函数 `transaction()`、`commit()`、`rollback()` 都长在 QSqlDatabase 上，事务它没有长在 QSqlQuery 上的，因为事务是连接级别的状态，一个事务里混着执行很多条语句是可以的。三个函数都查的是驱动支不支持事务，不支持的就会直接返回 `false`（`qsqldatabase.cpp:789–793`、`qsqldatabase.cpp:810–814`、`qsqldatabase.cpp:831–835`），所以 `transaction()` 的返回值您要检查，别当它一定成功了。

事务的价值在批量写入的时候就看得最直观了。50 条 INSERT 不开事务是 50 次独立的写，开了一个事务，它们就攒到 `commit()` 一次落定了，中途任何一条失败您调 `rollback()`，表就回到事务开始前的样子了。咱们入门示例里批量插入 50 条记录走的就是同样的流程，跑出来的输出在页尾的工程一节里。

提交的时候还有一处细节，有些数据库在连接上还挂着活跃的 SELECT 时，`commit()` 是会失败的，Qt 文档在 `commit()` 的说明里替您写明了后果（`qsqldatabase.cpp:801–804`），咱们把查询遍历完、或者让 QSqlQuery 出了作用域，再去提交就稳了。SQLite 本身不支持真正的嵌套事务，事务没提交的时候您再调一次 `transaction()`，行为是没有保证的，需要分段控制的话，SAVEPOINT 的 SQL 您直接执行就行。

## 错误都从 lastError() 走，类型和原生错误码分开看

QtSql 里几乎每个操作给您返回的都是 `bool`，失败了不抛异常，错误的信息统一从 `lastError()` 读，两个类上都备了 `lastError()`。QSqlError 给您的有四样，`type()` 是 Qt 分好的类型，`nativeErrorCode()` 是数据库给的原生编号，`databaseText()` 是数据库的原始描述，`text()` 是拼好的完整句子，类型划分一共是四种的，定义写在 `qsqlerror.h:20–23` 里给您了

咱们入门示例故意打了一条查不存在表的 SQL，跑出来的错误是这样的：

```text
错误类型: 2
错误编号: "1"
错误描述: "no such table: nonexistent_table Unable to execute statement"
```

类型 2 对上的是 `StatementError`，说明是语句的问题。同一节里还有一条违反 NOT NULL 约束的插入，跑出来的是 `"NOT NULL constraint failed: employees.name Unable to fetch row"`，从描述里就能看到是哪一列的约束。您把 `type()`、原生的编号、出问题的 SQL 一起记到日志里，回头排查的时候线索就全了，您要是只往日志里记一句“执行失败”，回头就什么都查不了了。

## 跑一跑配套的工程

咱们入门示例是个控制台程序，它建了库、建了表，您跑它走的是直接执行 SQL、预编译绑定、错误处理和事务的完整一条流程：

```bash
cmake -S src/examples/beginner/05-other-modules/01-qtsql-database-beginner -B build/qtsql-database-beginner
cmake --build build/qtsql-database-beginner
./build/qtsql-database-beginner/01-qtsql-database-beginner
```

您启动它，终端里出的输出是这样的：

```text
=== 1. 数据库连接与建表 ===
数据库连接成功
驱动名称: "QSQLITE"
支持事务: true
employees 表就绪

=== 2. 基础 SQL 操作 ===
插入 3 条记录

--- 所有员工 ---
  # 3 "Carol" "Engineering" 92000
  # 1 "Alice" "Engineering" 85000
  # 2 "Bob" "Marketing" 65000

更新 Alice 薪资，受影响行数: 1
删除 Bob，受影响行数: 1

=== 3. 预编译与参数绑定 ===
命名占位符插入成功（含特殊字符 O'Brien）
位置占位符插入成功

--- Engineering 部门薪资 > 75000 ---
   "Alice" salary: 88000
   "Carol" salary: 92000
   "O'Brien" salary: 78000

=== 4. 错误处理 ===
错误类型: 2
错误编号: "1"
错误描述: "no such table: nonexistent_table Unable to execute statement"

约束冲突: "NOT NULL constraint failed: employees.name Unable to fetch row"

=== 5. 事务管理（批量插入） ===
事务提交成功，批量插入 50 条记录
```

第 3 节里带单引号的名字 `O'Brien` 值得您看一眼，它靠绑定安全地进了库，换成拼字符串的话，这个名字能把 SQL 拆散了。示例在当前目录留下的是一个 `company.db` 文件，您删掉它再跑一遍，输出还是一样的，因为示例每次都把表清空了再写。

进阶示例给咱们演示的是连接池和事务的提交、回滚：

```bash
cmake -S src/examples/advanced/05-other-modules/01-qtsql-advanced -B build/qtsql-advanced
cmake --build build/qtsql-advanced
./build/qtsql-advanced/01-qtsql-advanced
```

三个演示是连着走的，您能看到连接池借出和归还连接的日志，看到事务提交之后 5 条记录进了表，再看到回滚的演示里假装业务规则不达标，表里的记录还是提交那次的 5 条，您数一数，没有多出来的一条。它的库开在了内存里，运行完不会留下任何文件的痕迹。

## 另见

- [速查：QSqlDatabase 与 QSqlQuery](/cheatsheet/05-other-modules/01-qtsql-database)，连接、执行和事务的速查卡。
- [手册：QSqlTableModel 数据库表与界面](/beginner/05-other-modules/02-qtsql-tablemodel)，把数据库表直接摆进界面的用法。
- [教程：让桌面程序第一次打开 SQLite 数据库：Qt SQL 驱动与连接](/gui/21-database-report-print/01-first-sqlite-open)，从驱动列表认起，看三种打开失败长什么样。
- [教程：带参数的查询、批量写入和失败回滚](/gui/21-database-report-print/02-parameterized-queries-transaction)，拼接 SQL 的散架现场和事务的对照实验。
- [教程：在另一线程查询数据，处理连接寿命和过期的查询结果](/gui/21-database-report-print/04-query-in-another-thread)，连接跨线程的用法。
- [文档：QSqlDatabase（Qt 6）](https://doc.qt.io/qt-6/qsqldatabase.html)，[QSqlQuery](https://doc.qt.io/qt-6/qsqlquery.html)，[QSqlError](https://doc.qt.io/qt-6/qsqlerror.html)，[SQL Driver](https://doc.qt.io/qt-6/sql-driver.html)。
