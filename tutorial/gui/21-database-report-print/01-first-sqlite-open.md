---
title: "让桌面程序第一次打开 SQLite 数据库：Qt SQL 驱动与连接"
description: "咱们把一份阅读进度表存进 SQLite 里，从驱动列表认起，注册连接、建表写入，再看三种最常见的打开失败各自长什么样。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 让桌面程序第一次打开 SQLite 数据库：Qt SQL 驱动与连接

您手里的桌面程序要是已经会摆窗口、会连信号槽，这一篇就能跟着做了。咱们要解决的事很具体：程序关掉之后，用户改过的数据到哪儿去了。文件和 JSON 的存法咱们在[《用 JSON 保存阅读进度，遇到旧字段和坏数据时怎样恢复》](/gui/09-documents-and-files/06-save-progress-as-json)里替您走过一遍了，这一篇咱们换成数据库来存。您学完的时候，咱们的程序能把一份阅读进度表写进 SQLite 里，建表、插入、查询咱们都会走一遍，打开失败的时候，咱们还能从报错里认出是哪一档原因。

这一卷的示例工程咱们叫 `data-lab`，窗口类是咱们写的 `DataLabWindow`，后面几篇的图表、报表和 PDF 都在这个窗口上加，咱们这一篇把地基打出来。整卷的行为基线按 Qt 6.9 的文档和源码核对，代码片段笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，界面跑的是 offscreen 平台，下面贴的输出都是那次运行的原文。还有一层前提咱们要交代：这些实验都跑在带 `QCoreApplication` 的工程里，少了它的话，咱们试过 `QSqlDatabase::open()` 在部分环境下会连程序一起带崩，所以您照片段跑的时候，请把代码放进有 app 对象的工程里。

## 动手之前，看看机器上有哪些驱动

Qt SQL 的能力咱们可以分成两层来看，SQL 语句怎么执行是一层，底层靠哪个数据库的驱动来对接是另一层。驱动是编译好的插件，咱们的程序启动之后就能用 `QSqlDatabase::drivers()` 把本机认得的都列出来，这是咱们这个工程 `main.cpp` 里的第一段：

```cpp
const QStringList drivers = QSqlDatabase::drivers();
for (const QString& d : drivers)
    std::printf("driver: %s\n", d.toUtf8().constData());
```

这一卷的实验都依赖这个模块，咱们在这里交代一次机器上的现状，后面几篇只补各自的新模块。本机装了 Qt 6.12.0 的 Qt SQL 模块，SQLite 的驱动插件在 `/usr/lib/qt6/plugins/sqldrivers/libqsqlite.so`。授权这块笔者在 doc.qt.io 的 Qt SQL 模块页（Qt 6.12）核对过：这个模块在商业许可之外，还提供开源的选项。开源这边走的是 GNU 宽通用公共许可第三版，或者您也能选 GNU 通用公共许可第二版。随模块带的 SQLite 库本身走 SQLite Blessing 许可，许可页把它单独列了一行。您的机器上装没装、装的是哪个版本，照这段代码列一遍就知道了。

运行输出随安装的驱动包而异，笔者机器上是这样：

```text
driver: QODBC
driver: QIBASE
driver: QMARIADB
driver: QMYSQL
driver: QPSQL
driver: QSQLITE
```

咱们这一卷用的是 `QSQLITE`。选它有个实际的理由：SQLite 的库已经编进 Qt 里了，数据库就是硬盘上的一个文件，数据库服务咱们不用装，用户名密码咱们也不用配，拷走文件就是拷走了全部数据。做桌面程序的本地记录，这一档对咱们是够用的。

## 给连接起个名字

打开一个数据库在咱们手里是三句话，咱们写在 `DataLabWindow::openDatabase()` 里：

```cpp
db_ = QSqlDatabase::addDatabase(QStringLiteral("QSQLITE"),
                                QStringLiteral("reader"));
db_.setDatabaseName(QStringLiteral("/tmp/data-lab-reader.sqlite"));
if (!db_.open()) {
    const QSqlError err = db_.lastError();
    std::printf("open failed: %s\n", err.text().toUtf8().constData());
    return;
}
```

第二个参数咱们传的是连接名，这一行值得咱们多看两眼。`QSqlDatabase` 的对象只是连接的一只把手，真正的连接由 Qt 按“驱动加连接名”登记在一张全局的表里。连接名就是登记表里的钥匙，咱们写了 `"reader"` 之后，程序里任何地方用 `QSqlDatabase::database(QStringLiteral("reader"))` 都能把把手取回来，咱们不必把这个成员传来传去。连接名的默认值是空字符串，咱们的程序只开一个库的时候，不起名咱们也能跑，可是咱们要同时读两个库的话，钥匙就得各有各的名字了。

数据库的名字在这里就是一个路径，文件要是还不存在的话，SQLite 在 `open()` 的时候自己建。咱们把文件放在 `/tmp/data-lab-reader.sqlite`，随用随删的，咱们不往别处散文件。

`open()` 返回 `false` 的时候，原因咱们从 `lastError()` 里取，这就是咱们后面一节的正题。

## 建表和写入

连接开好了，建表和插入咱们交给 `QSqlQuery`，接着咱们在 `openDatabase()` 里写：

```cpp
QSqlQuery query(db_);
query.exec(QStringLiteral(
    "CREATE TABLE IF NOT EXISTS reading ("
    "id INTEGER PRIMARY KEY, title TEXT NOT NULL,"
    "total_pages INTEGER NOT NULL, finished_pages INTEGER NOT NULL)"));
query.exec(QStringLiteral("DELETE FROM reading"));
query.exec(QStringLiteral(
    "INSERT INTO reading (title, total_pages, finished_pages) VALUES"
    "('Qt 6 入门', 320, 128), ('机械设计手册', 1040, 1040)"));
QSqlQuery count_query(db_);
count_query.exec(QStringLiteral("SELECT COUNT(*) FROM reading"));
if (count_query.next())
    std::printf("open ok, rows = %d\n", count_query.value(0).toInt());
```

表咱们叫它 `reading`，四列：自增的 `id`、书名、总页数、读到的页数，是咱们这一卷一路用下去的示例数据，数字都是编的，您换成自己的记录就行。`CREATE TABLE IF NOT EXISTS` 让这一段每次启动都安全地跑一遍，`DELETE` 是为了让反复运行时的输出稳定。咱们数一数行数当证据：

```text
open ok, rows = 2
```

`exec()` 返回 `false` 的时候，咱们同样去查 `lastError()`，SQL 写错了的话（比如把 `INTEGER` 拼成了 `INTEGER4`），报错文本就会带着 SQLite 的原话回来，这一档咱们下一篇讲批量写入的时候还会用到。

## 三种打开失败，各自的报错长什么样

打开这一步的失败是新手最常碰上的，咱们把三档各做了一次实验，都写在咱们工程的 `main.cpp` 里，输出咱们在下面原样贴出来。

第一档是驱动名写错了。您可能以为 `addDatabase()` 当场会报错，其实它什么都没说，只是给回来一个无效的把手：

```cpp
QSqlDatabase bad = QSqlDatabase::addDatabase(
    QStringLiteral("QSQLFOO"), QStringLiteral("bad-driver"));
std::printf("bad driver isValid = %s\n", bad.isValid() ? "true" : "false");
bad.setDatabaseName(QStringLiteral("/tmp/data-lab-bad.sqlite"));
std::printf("bad driver open = %s\n", bad.open() ? "ok" : "failed");
```

```text
bad driver isValid = false
bad driver open = failed
```

识别的办法就在 `isValid()`：`addDatabase()` 之后这个值是 `false` 的话，说明驱动名在咱们传的登记表里对不上号，后面怎么设名字都不会开成功。咱们把 `QSQLITE` 拼成 `QSQLITE3` 的话，咱们也会落在这一档里，拼错了别去查路径，回头查驱动名的拼写。

第二档是路径所在的目录不存在。这一档里 SQLite 当然能把文件自己建出来，可是目录它是建不了的，咱们把实验跑给您看：

```cpp
QSqlDatabase missing = QSqlDatabase::addDatabase(
    QStringLiteral("QSQLITE"), QStringLiteral("bad-path"));
missing.setDatabaseName(QStringLiteral("/no-such-dir/data-lab.sqlite"));
if (!missing.open())
    std::printf("bad path error: %s\n",
                missing.lastError().text().toUtf8().constData());
```

```text
bad path error: unable to open database file Error opening database
```

“unable to open database file”是 SQLite 的原话，咱们看到它就去查目录在不在、写权限有没有，这两样占了咱们碰上的绝大多数。

第三档是同一个连接名注册了两次。这一档的表现最隐蔽，咱们单独跑了一个小实验，两个把手咱们都用 `"dup"` 这个名字：

```cpp
QSqlDatabase a = QSqlDatabase::addDatabase(
    QStringLiteral("QSQLITE"), QStringLiteral("dup"));
QSqlDatabase b = QSqlDatabase::addDatabase(
    QStringLiteral("QSQLITE"), QStringLiteral("dup"));
std::printf("after re-add, a open = %s\n", a.open() ? "ok" : "failed");
std::printf("after re-add, b open = %s\n", b.open() ? "ok" : "failed");
```

```text
after re-add, a open = failed
after re-add, b open = ok
```

第二次 `addDatabase()` 会把旧的登记顶掉，咱们手里攥着的 `a` 从此就开不开了，而程序还不报错，写调用的人很难想到是名字被占了。Qt 6.9.1 的源码里给这个行为配了一条警告（`qtbase/src/sql/kernel/qsqldatabase.cpp:170`），咱们在读源码的时候看到它挂在 `qt.sql.qsqldatabase` 的这个日志分类下，而分类默认是关的，所以咱们在控制台上一条信息都没看见。您排查的时候想让这类话说出来，咱们可以给环境变量加 `QT_LOGGING_RULES="qt.sql*=true"` 试试，能不能打开以您手头的 Qt 版本实测为准，笔者在 6.12.0 上没有把它打印出来。

还有一层咱们要交代的是连接的寿命。连接登记在 Qt 的全局表里，程序退出的时候由 Qt 自己收走，咱们的示例没有手工去调 `removeDatabase()`，因为窗口和连接活到 `main()` 结束就够了。您要是想在程序中途关掉某个连接，注意把所有用着的 `QSqlDatabase` 把手都放掉，然后咱们才去删名字，不然 Qt 会在控制台提醒咱们连接还有使用方。

## 参考链接

- [Qt SQL 模块（Qt 6.12 文档）](https://doc.qt.io/qt-6/qtsql-index.html) -- 模块分层、CMake 接入与授权条款。
- [QSqlDatabase（Qt 6 文档）](https://doc.qt.io/qt-6/qsqldatabase.html) -- 连接登记、连接名与线程约束的官方说明。
- [QSqlError（Qt 6 文档）](https://doc.qt.io/qt-6/qsqlerror.html) -- 错误类型与报错文本的取法。

下一篇咱们把写入升级成带参数的绑定语句，再加上事务和回滚的做法，看看批量插入中途失败时表里到底留下了什么。
