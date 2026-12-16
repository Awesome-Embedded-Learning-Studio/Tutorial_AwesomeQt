---
title: "带参数的查询、批量写入和失败回滚"
description: "咱们用一个带单引号的书名逼出拼接 SQL 的散架现场，改用占位符绑定写入，再做事务回滚和不开事务的对照实验，看批量插入中途失败时表里剩下什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 带参数的查询、批量写入和失败回滚

上一篇咱们把记录写进了 SQLite，不过写入的句子都是写死的常量。真实的程序里，书名来自用户的输入框，里面什么字都可能有，这一篇咱们就从一个带单引号的书名动手，看看拼出来的 SQL 怎么散架、占位符绑定怎么把它安全送进去，然后做事务回滚和不开事务的对照实验。您读完的时候，手里的写入代码就有了一批可复用的骨架：带参数的 `prepare()` 加 `bindValue()`，包在 `transaction()` 和 `rollback()` 的里面，批量插入中途失败的时候，表里不会留下写了一半的数据。

行为基线还是 Qt 6.9 的文档和源码，片段笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，跑的仍是 offscreen 平台。连接的建法咱们沿用上一篇 `data-lab` 的写法，这一篇的实验数据库放在 `/tmp/data-lab-tx.sqlite` 里。表咱们只设了两列：`id INTEGER PRIMARY KEY` 和 `title TEXT`。

## 拼出来的 SQL，一个引号就能带散

最常见的写法是把值直接拼进语句里，咱们故意挑一个带单引号的书名试：

```cpp
QSqlQuery q(db);
const QString title = QStringLiteral("O'Neill 的航海日志");
const QString sql = QStringLiteral(
    "INSERT INTO reading (id, title) VALUES (1, '%1')").arg(title);
if (!q.exec(sql))
    std::printf("concat failed: %s\n",
                q.lastError().text().toUtf8().constData());
```

书名里的 `'` 正好把咱们手工包上去的引号对儿截断了，运行的结果是语法错：

```text
concat failed: near "Neill": syntax error Unable to execute statement
```

实验在咱们手里还有更重的一层意思：语法错还好，它当场就报了。要是拼接的值来自网络或者别的用户，同样的路子能把多余的子句送进您的 SQL 里，这就是教本上说的注入，值进语句的路只有一条是干净的。

## 占位符绑定，值和语句各走各的路

干净的走法是 `prepare()` 加 `bindValue()`，咱们在语句里留好绑定位，值由咱们从旁边递进去：

```cpp
QSqlQuery q(db);
q.prepare(QStringLiteral(
    "INSERT INTO reading (id, title) VALUES (:id, :title)"));
q.bindValue(QStringLiteral(":id"), 1);
q.bindValue(QStringLiteral(":title"),
            QStringLiteral("O'Neill 的航海日志"));
std::printf("prepared insert = %s\n", q.exec() ? "ok" : "failed");
```

```text
prepared insert = ok
```

同样的书名这下进去了，因为值是驱动在语句之外递交给 SQLite 的，SQLite 永远只把它当作普通的数据来处理，不会被当成语句的一部分来解析。占位符咱们有两种写法可选，写 `:name` 的是具名的，写 `?` 的是按位置的，位置版您用 `addBindValue()` 按顺序填。SQLite 的驱动两种都支持，这一点笔者在 Qt 6.9.1 的源码里核过（`qtbase/src/plugins/sqldrivers/sqlite/qsql_sqlite.cpp:714` 附近的 `hasFeature()`，其中查询准备、位置占位符和具名占位符都返回了 `true`），不过咱们建议您用具名版：语句里同一个值出现两次的时候，`:title` 这样的名字填错位置都不容易，`?` 排到第三个第四个就得数着填了。

批量写入是 `prepare()` 真正回本的地方。语句咱们只准备一次，循环里您只管换值执行，几千条记录走的也是同一份编译好的语句，这一点咱们在下面的事务实验里顺手就用上了。

## 事务包住批量写入，失败就整批退回

咱们往表里插四条记录，第三条故意把 `id` 绑成已有的 2，咱们制造一次主键失败，然后咱们把整个循环包在事务里：

```cpp
QSqlQuery q(db);
q.prepare(QStringLiteral(
    "INSERT INTO reading (id, title) VALUES (:id, :title)"));
db.transaction();
bool ok = true;
for (int id = 2; id <= 5; ++id) {
    q.bindValue(QStringLiteral(":id"), id);
    q.bindValue(QStringLiteral(":title"),
                QStringLiteral("批量记录 %1").arg(id));
    if (id == 3)
        q.bindValue(QStringLiteral(":id"), 2);   // 主键冲突：id 2 已经在了
    if (!q.exec())
        ok = false;
}
if (ok)
    db.commit();
else
    db.rollback();
```

调了 `transaction()` 之后，后面每条语句都只是暂存的草稿，而 `commit()` 才让它们生效，`rollback()` 咱们调它就是把草稿全部作废。咱们数一下回滚之后的行数：

```text
after rollback, rows = 1
```

表里剩下的 1 行是咱们绑定实验留下的，四条批量记录咱们一行都没有留下，这正是咱们要的效果：要么全进去，要么全不进去。导入一千条记录的路子上有一条坏了，您的界面可以提示失败、让用户修好再来一次，而不是留下一张不知道写到哪里的一半表。

## 不开事务的对照，草稿就变成事实了

同样的循环，咱们把 `transaction()` 和 `rollback()` 撤掉再跑一遍，失败的第三条照旧失败，可是结果就不一样了：

```text
without transaction, rows = 4
```

每条 `exec()` 在 SQLite 里都是自己的小事务，执行完就立即生效了，所以失败的只是中间的第三条，2、4、5 已经实实在在躺在表里了。给您的后果是具体的：用户重试一遍，写进去的 2、4、5 就成了重复记录，而 `id` 是主键，咱们重试的 2、4、5 又会以主键冲突失败，用户怎么试都过不去。事务在这件事上的代价很低，SQLite 本地写它的开销咱们可以忽略，咱们能包就包。

`transaction()` 是有返回值的，有的驱动不支持事务时会返回 `false`，咱们在 SQLite 上不用担心，可是代码要是打算跑在别的数据库上，开工之前您用 `QSqlDriver::hasFeature(QSqlDriver::Transactions)` 问一声驱动，这一句 doc.qt.io 的 QSqlDriver 文档里写明了。另外事务要短：事务开着的期间，其他连接对库里的写入会被挡在外面，咱们把查询、算数的活儿放在事务外面，事务里咱们只留写入。

## 参考链接

- [QSqlQuery（Qt 6 文档）](https://doc.qt.io/qt-6/qsqlquery.html) -- `prepare()`、两种占位符与 `bindValue()` 的官方说明。
- [QSqlDriver（Qt 6 文档）](https://doc.qt.io/qt-6/qsqldriver.html) -- `hasFeature()` 各特性的驱动支持表。
- [QSqlDatabase（Qt 6 文档）](https://doc.qt.io/qt-6/qsqldatabase.html) -- 事务接口与驱动支持的前提条件。

写法和证据您都拿到了，带参数的 `prepare()` 加事务的骨架，您可以直接搬进自己的写入路径里。
