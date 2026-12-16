---
title: "在另一线程查询数据，处理连接寿命和过期的查询结果"
description: "咱们把查询搬进工作线程，连接在哪个线程建就在哪个线程用，结果按请求代号送回界面线程，过期的结果当场丢弃，每一步都有线程 id 对证。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 在另一线程查询数据，处理连接寿命和过期的查询结果

界面线程里跑一次慢查询的话，窗口就僵在那儿了，这样的代价咱们在[《给工作对象安排 QThread，明确谁创建、谁结束、谁回收》](/gui/16-interruptible-long-tasks/05-qthread-ownership)里为导入任务付过一次学费了，查询也一样得由咱们搬到工作线程去。不过数据库连接比普通的活儿多一条约束，咱们这一卷要把三件事理清：连接该在哪个线程建，结果怎么送回界面，界面上已经不想要的旧结果往哪儿放。咱们一件一件来。您读完的时候，手里有一个能落进 `data-lab` 的查询工作者，再配上一个用请求代号丢弃过期结果的接收端，输出的每一行都由咱们带着线程 id 当证据。

行为基线笔者按 Qt 6.9 的文档核对，片段笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，平台照旧跑的是 offscreen。数据库文件咱们放在 `/tmp/data-lab-thread.sqlite` 里，表还是两列的 `reading`。

## 连接和线程，谁建谁用

Qt SQL 文档里关于线程的话说得很短，`QSqlDatabase` 的实例只能在创建它的线程里使用。咱们在第一篇里把界面线程的连接起名叫 `"reader"`，它归咱们的界面线程管，工作线程拿这个把手去查了数据，就是踩在文档明说不支持的路上了。另有一条是 Qt 6.8 起才有的 `QSqlDatabase::moveToThread()`，能把连接的归属挪个线程，doc.qt.io 的文档把这个 since 标注写得清楚，不过咱们这一卷用的是更朴素的路子：工作线程要查询的话，咱们就给它一个自己的连接，在它的线程里注册、它的线程里开，连接名咱们叫 `"worker-reader"`，跟界面的连接互不相扰。

```cpp
QSqlDatabase db;
if (QSqlDatabase::contains(QStringLiteral("worker-reader")))
    db = QSqlDatabase::database(QStringLiteral("worker-reader"));
else {
    db = QSqlDatabase::addDatabase(QStringLiteral("QSQLITE"),
                                   QStringLiteral("worker-reader"));
    db.setDatabaseName(QStringLiteral("/tmp/data-lab-thread.sqlite"));
    db.open();
}
```

这段代码咱们放在 `QueryWorker::run()` 里，注册之前用 `contains()` 查了一遍，因为咱们的 `run()` 会被反复调用，连接建一次就够用了，后面的调用把已有的取回来。连接的寿命跟着这个连接名走，程序退出的时候 Qt 会统一收走，咱们的工作者对象不用操心它。咱们这个“谁建谁用”的写法跟第十六卷的工作者对象骨架是同一套的：`QueryWorker` 是普通的 `QObject`，咱们用 `moveToThread()` 把它挪进线程，槽函数在跨线程的信号触发下于工作线程里执行。

## 结果走信号回来，线程 id 对证

咱们的工作者查完之后不碰任何控件，咱们把结果装进一个随信号走的 `QStringList`：

```cpp
std::fprintf(stderr, "worker  query in thread %p, generation %d\n",
             static_cast<void*>(QThread::currentThreadId()), generation);
QSqlQuery q(db);
q.exec(QStringLiteral("SELECT title FROM reading ORDER BY id"));
QStringList titles;
while (q.next())
    titles.append(q.value(0).toString());
emit resultsReady(generation, titles);
```

跨线程的信号会自动走队列连接，`resultsReady` 的参数被复制了一份排进界面线程的事件队列里，接收槽就在界面线程里执行了，这一点咱们用线程 id 打出来看得最直接。咱们的实验发起两代查询，两代的结果都送了回来，输出咱们贴在下面（线程 id 随机器而异）：

```text
main     thread 0x7f13a3ac5ec0
worker  query in thread 0x7f139f25f6c0, generation 1
receiver got generation 1 in thread 0x7f13a3ac5ec0
  stale, dropped
worker  query in thread 0x7f139f25f6c0, generation 2
receiver got generation 2 in thread 0x7f13a3ac5ec0
  current, rows = 2
```

咱们看输出就知道，查询发生在 `0x7f13...f6c0` 的线程里，接收槽就落在了 `0x7f13...5ec0` 里面，也就是咱们 `main()` 所在的界面线程里，控件的更新在这里做就是安全的。

## 过期的结果，用请求代号丢掉

真程序里的查询会发起很多次的：用户改个筛选条件就查一遍，可是结果回来的顺序没有保证，慢的那次可能压过快的那次。咱们给每次请求带一个只增不减的代号，界面线程维护着当前的代号，咱们的接收端就对着代号筛一遍：

```cpp
void ResultSink::onResults(int generation, const QStringList& titles)
{
    if (generation != currentGeneration)
        std::fprintf(stderr, "  stale, dropped\n");
    else
        std::fprintf(stderr, "  current, rows = %d\n", titles.size());
}
```

实验里咱们故意让代号在第一代查询发出之后、结果回来之前推进到 2 了，第一代的结果赶到时对不上号，咱们就当场丢掉，第二代的结果对上了才摆上界面。上面那段输出里 `stale, dropped` 那两行就是这场丢弃的现场。判定的动作咱们永远放在界面线程里做，工作者不需要知道界面此刻想要什么，两边只靠代号这么一个整数对齐了。窗口关掉、用户换页这样的“结果已经没人要”的时刻，走的都是同一条丢弃的路，您不必为了取消去停掉已经出发的查询。

## 参考链接

- [Threads and the SQL Module（Qt 6 文档）](https://doc.qt.io/qt-6/threads-modules.html) -- SQL 模块的线程约束与连接归属的官方说明。
- [QSqlDatabase（Qt 6 文档）](https://doc.qt.io/qt-6/qsqldatabase.html) -- 实例只能在创建线程使用、`moveToThread()` 自 Qt 6.8 起提供。
- [QMetaObject::invokeMethod（Qt 6 文档）](https://doc.qt.io/qt-6/qmetaobject.html#invokeMethod) -- 跨线程排队调用的几种写法。

数据到界面这一关咱们走通了，下一篇咱们把数字画成图，顺便看看坐标轴上的小动作会怎么误导看图的人。
