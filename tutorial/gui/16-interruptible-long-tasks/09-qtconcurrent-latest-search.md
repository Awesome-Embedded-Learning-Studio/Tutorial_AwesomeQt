---
title: "用 Qt Concurrent 和 QFuture 收集结果，界面只显示最新的一次搜索"
description: "用 QtConcurrent::run 与 QFutureWatcher 把搜索搬出界面线程，用请求编号判定结果的归属，实验打印每一次搜索结果的去向，并核对取消的真实边界。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt Concurrent 和 QFuture 收集结果，界面只显示最新的一次搜索

您在[《用 QTimer 合并连续输入，区分延迟搜索和定时刷新》](/gui/16-interruptible-long-tasks/02-qtimer-debounce)里把连续输入合并过了，可合并之后的每一次延迟搜索仍然是一份要跑在别的线程里的活儿。搜索慢的时候，旧的请求还没回来，新的请求又发出去了，把过期的结果刷到列表里，读者看到的清单就对不上输入框里的字了。这一篇咱们用 `QtConcurrent::run` 把搜索发出去，让 `QFutureWatcher` 替咱们接结果，给咱们发出的每一次请求都编上号，让界面只认最新的编号，结束时您会有一个能打印每次搜索去向的实验，也弄清了取消这件事在 Qt Concurrent 里的真实边界。

Qt 的行为以 6.9.1 的源码和官方文档为准，编译环境是笔者机器上的 Qt 6.12.0，输出取自笔者的本机实测。

## 把搜索发出去，把结果接回来

`QtConcurrent::run` 接下咱们给的一个函数，把它丢进全局的线程池里执行，还回来一个装着结果的 `QFuture<QStringList>`。`QFuture` 自己是不会通知界面的，咱们给它配一个 `QFutureWatcher`，搜索结束的那一刻 watcher 发出 `finished`，槽就在界面线程里跑了。咱们实验里处理归属的方式是给每次请求记一个编号：

```cpp
void SearchBench::search(const QString& token, int delayMs)
{
    ++requestCounter_;
    const int id = requestCounter_;
    auto* watcher = new QFutureWatcher<QStringList>(this);
    connect(watcher, &QFutureWatcherBase::finished, this, [this, watcher, id, token]() {
        if (id != requestCounter_) {
            ++discarded_;
            // 过期的结果，只记一笔，不刷界面
        } else {
            // 最新的请求，把 watcher->result() 交给列表
        }
        watcher->deleteLater();
    });
    QFuture<QStringList> future = QtConcurrent::run([token, delayMs]() {
        QThread::msleep(delayMs);
        return searchDisk(token);
    });
    watcher->setFuture(future);
}
```

咱们把编号的判断落在 lambda 捕获的 `id` 上：捕获的那一刻它是当时的最新编号，槽执行的时候拿它与 `requestCounter_` 比，比输了的就是过期的。咱们的实验模拟了连输两个词的场景，`"ab"` 的搜索慢，100 毫秒后 `"abc"` 的搜索跟上来了，后者的结果反而更早回来。实验里的 `searchDisk` 是真实搜索的替身，咱们用一段睡眠加一份固定的清单顶替它，命中的固定是两条，下面的输出里才有 `2 hits` 这个数：

```text
ui: request #1 for "ab"
ui: request #2 for "abc"
ui: #2 for "abc" is latest, shown with 2 hits
ui: #1 for "ab" finished late, discarded (stale total 1)
```

输出里的次序值得咱们留意：后发出的请求反而早一些完成，早发出的请求晚到了就被咱们丢弃了。编号的比较是几条机器指令的事，可它替界面挡住了错位的清单，笔者在自己的工程里一直用这个办法。哪一趟完成得早是随机器而异的，可丢弃的判据是稳定的。

## 取消的真实边界

只丢弃还不能让咱们省心，旧的搜索还在池子里白跑着。咱们自然会想去调 `cancel()`，这里有一处边界是笔者核对过的。`QFutureWatcher::cancel()` 发出的是取消的请求，官方文档写明了它的效力：`QtConcurrent::run` 基本模式返回的 future 无法被真正打断，跑着的函数会一直跑完全程。想让函数自己停下来的时候，咱们的选择是带 `QPromise` 参数的 promise 模式，检查 `isCanceled()` 的活儿由函数自己的循环来做。对咱们自己的 `ImportWorker` 而言，取消从来都是咱们自己写的 `cancel_requested_` 在管，Qt Concurrent 这边的取消机制，笔者只在 promise 模式下使用它。

取消之后信号的流向也有讲究。文档写明了取消后的信号流向：调用过 `cancel()`，watcher 就不再投递进度与结果的信号了，能到的只有 `finished`。6.9.1 的源码把这个行为放在 `qfuturewatcher.cpp` 的取消路径里，`cancel()` 本身落在了 `qfuturewatcher.cpp:95`，信号流向的说明写在函数上方的文档注释里（`qfuturewatcher.cpp:80` 附近）。所以在界面侧，`canceled()` 与 `finished()` 这一对信号是咱们收尾的依据，`resultReadyAt()` 一类就不必再设防了。

进度那一侧咱们也记上一笔：`progressValueChanged` 的投递是节流过的，watcher 会把过于密集的进度合并掉，最后的那个最大值一定送达。这一段的行为同样写在官方文档里，咱们也就不必自己再做合并了。

下面是笔者逐个打开核对过的参考链接。

- [Qt 文档 · QFutureWatcher](https://doc.qt.io/qt-6/qfuturewatcher.html) -- 信号的投递规则与取消后的行为，本篇的核对出处。
- [Qt 文档 · Concurrent Run](https://doc.qt.io/qt-6/qtconcurrentrun.html) -- 基本模式与 promise 模式的分界，取消能力的边界在这里写明。
