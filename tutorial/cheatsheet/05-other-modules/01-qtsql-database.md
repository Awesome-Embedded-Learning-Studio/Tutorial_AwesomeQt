---
title: "QSqlDatabase 与 QSqlQuery 速查"
description: "怎么连 SQLite、怎么执行 SQL、怎么绑定占位符、怎么开事务、错误从哪里读，笔者按用法逐个讲。"
classes:
  - QSqlDatabase
  - QSqlQuery
  - QSqlError
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSqlDatabase 与 QSqlQuery 速查

连库、执行语句、管事务的活，QtSql 里您天天碰的就这几样。笔者在本页按用法把 API 讲一遍，行为背后的机制和会出的事，笔者都放在手册页里了，本页您只看怎么写。

## 连接一个 SQLite 库

您连 SQLite 只要几行，驱动名 `QSQLITE` 是大小写敏感的，`setDatabaseName()` 传的是文件的路径：

```cpp
#include <QSqlDatabase>
#include <QSqlError>

QSqlDatabase db = QSqlDatabase::addDatabase("QSQLITE");
db.setDatabaseName("myapp.db");   // 文件不存在会新建，目录不存在会报错
if (!db.open()) {
    qDebug() << db.lastError().text();
    return 1;
}
```

只连一个库的话，连接名是可以不起的，Qt 记的名字是 `qt_sql_default_connection`。您要同时连几个库，给 `addDatabase()` 的第二个参数传不同的名字，取的时候用 `QSqlDatabase::database("名字")`。您在程序退出以前调 `db.close()`，连接就收了。

## 执行 SQL 和遍历结果

`exec()` 执行的是一条 SQL，返回的是 `bool`，失败的原因您从 `lastError()` 读。查询的结果用 `next()` 一行一行走，`value()` 给您取值，写法是这样的：

```cpp
QSqlQuery query;
query.exec("SELECT id, name, salary FROM employees ORDER BY salary DESC");
while (query.next()) {
    int id = query.value(0).toInt();               // 按下标取
    QString name = query.value("name").toString(); // 按名字取
    double salary = query.value("salary").toDouble();
    qDebug() << id << name << salary;
}
```

`value()` 返回的是 QVariant，您用 `toInt()`、`toString()` 之类的转换落成具体的类型。按名字取的时候，名字跟的是结果集里的列名，SELECT 里写了 `AS 别名` 就得用别名了。UPDATE 和 DELETE 之类的语句不返回结果集，改到了几行看 `query.numRowsAffected()`，返回 0 的话说明 WHERE 没有匹配上。

## prepare 加绑定，防注入也提速

拼接 SQL 字符串是靠不住的，用户输入里一个单引号就把语句拆散了。您用 `prepare()` 加占位符，值您交给 `bindValue()` 来填：

```cpp
QSqlQuery query;
query.prepare("INSERT INTO employees (name, salary) VALUES (:name, :salary)");
query.bindValue(":name", "O'Brien");  // 单引号由驱动层转义，安全
query.bindValue(":salary", 78000.0);
query.exec();
```

两种占位符是等价的，命名占位符您写 `:name`，配的是 `bindValue(":name", v)`，位置占位符您写 `?`，配的是按顺序填的 `addBindValue()`。批量写入的时候 prepare 一次，循环里您只换值再 exec，语句编译一遍就够了。

## 事务，批量写入要么全成要么全回

事务的三个函数都长在 QSqlDatabase 上，`transaction()` 开的是事务，`commit()` 给您提交，`rollback()` 给您回滚，三步的返回值您都要检查：

```cpp
QSqlDatabase db = QSqlDatabase::database();
if (!db.transaction()) return;                 // 驱动不支持事务就返回 false
bool ok = true;
for (int i = 0; i < 50; ++i) {
    query.bindValue(":name", names[i]);
    if (!query.exec()) { ok = false; break; }
}
if (ok) db.commit();                           // 全部成功，一次落定
else    db.rollback();                         // 回到事务开始前的样子
```

不开事务的话，50 条 INSERT 是 50 次独立的写，中途失败的话前面进去的记录得您自己清。批量插入配上 prepare 来用的话，这里的用法和上一节是搭着的。

## 出错从 lastError() 读

QtSql 的操作失败不抛异常，错误您统一从 `lastError()` 拿，QSqlQuery 和 QSqlDatabase 两个类上都备了它：

```cpp
if (!query.exec("SELECT * FROM nonexistent_table")) {
    QSqlError err = query.lastError();
    qDebug() << err.type();             // QSqlError::StatementError
    qDebug() << err.nativeErrorCode();  // 数据库给的原生编号
    qDebug() << err.text();             // 拼好的完整描述
}
```

`type()` 告诉您问题出在连接、语句还是事务上，`text()` 里带的是数据库的原话，排查的时候您把出问题的 SQL 一起记进日志。

## 另见

- [手册：QSqlDatabase 与 QSqlQuery](/beginner/05-other-modules/01-qtsql-database)，连接名被顶掉时旧连接去了哪、value() 认的是别名还是列名、事务为什么挂在连接上。
- [文档：QSqlDatabase（Qt 6）](https://doc.qt.io/qt-6/qsqldatabase.html)，[QSqlQuery](https://doc.qt.io/qt-6/qsqlquery.html)，[QSqlError](https://doc.qt.io/qt-6/qsqlerror.html)。
