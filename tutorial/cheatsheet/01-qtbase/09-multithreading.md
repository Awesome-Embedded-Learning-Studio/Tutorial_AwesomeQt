---
title: "多线程 速查"
description: "后台任务怎么摆、线程池怎么提交、QtConcurrent 怎么取结果、共享数据怎么上锁，笔者按用法逐个讲。"
classes:
  - QThread
  - QThreadPool
  - QRunnable
  - QFutureWatcher
  - QMutex
  - QMutexLocker
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 多线程 速查

耗时的活不能跑在主线程，不然您的界面就卡住了。笔者在本页把后台任务的几种摆法逐个讲一遍，开头的是工作对象加 QThread，往后依次走的是线程池、QtConcurrent 和互斥锁。每种摆法为什么会这样、哪一步会出事，笔者放在了手册页里，本页您只看怎么写。

## 后台任务：QObject 加 moveToThread

任务要长期跑、要报进度的话，您就用这一套摆法，工作对象负责的是干活，QThread 管的是线程本身：

```cpp
#include <QThread>

auto *thread = new QThread(this);
auto *worker = new Worker;          // 您自己的 QObject 子类，不给父对象
worker->moveToThread(thread);
connect(thread, &QThread::started, worker, &Worker::doWork);
connect(worker, &Worker::workFinished, this, &MainWindow::onFinished);
connect(worker, &Worker::workFinished, thread, &QThread::quit);
connect(thread, &QThread::finished, thread, &QThread::deleteLater);
thread->start();
```

任务结束后 `quit()` 让线程的事件循环退出了，`deleteLater()` 在线程结束之后把对象回收了。咱们摆完这一套，槽就跑在了新线程，进度和结果走的是信号槽，界面上改控件的事都归主线程的槽做。

## 批量小任务：QThreadPool 加 QRunnable

一次一批、互不依赖的短任务，您扔给线程池，线程的数量它自己管：

```cpp
#include <QThreadPool>
#include <QRunnable>

class Task : public QRunnable {
    void run() override { process(item); }
};

QThreadPool::globalInstance()->start(new Task());
```

任务跑完了之后，出厂的自动删除机制会把对象回收，您 `start(new ...)` 扔进去就不用管了。要压住并发的话您就调 `setMaxThreadCount()`，默认的值是机器的逻辑核心数。QRunnable 发不了信号，要结果回传的话您就换 watcher 的路子。

## 函数异步：QtConcurrent::run 加 QFutureWatcher

就一个函数要放到后台跑的话，您用 `QtConcurrent::run()`，取结果的时候配上 QFutureWatcher：

```cpp
#include <QtConcurrent>
#include <QFutureWatcher>

auto *watcher = new QFutureWatcher<int>(this);
connect(watcher, &QFutureWatcher<int>::finished, this, [watcher]() {
    emit done(watcher->result());
    watcher->deleteLater();
});
watcher->setFuture(QtConcurrent::run([]{ return compute(); }));
```

`finished` 到了之后，`result()` 是立刻就拿得到的。容器批量加工走的是 `QtConcurrent::mapped()` 和 `filtered()`，返回的也是 QFuture，取法是一样的。您在主线程里直接调 `result()` 或 `waitForFinished()`，界面就冻住了，等待的事就交给 watcher。

## 共享数据：QMutex 加 QMutexLocker

几条线程要读写同一份数据的话，您给数据配一把 QMutex，每个碰它的函数都走锁：

```cpp
#include <QMutex>
#include <QMutexLocker>

void Counter::increment() {
    QMutexLocker locker(&m_mutex);
    ++m_count;
}

int Counter::value() const {
    QMutexLocker locker(&m_mutex);   // m_mutex 声明成 mutable
    return m_count;
}
```

QMutexLocker 出了作用域就自动解锁了，函数中间 `return` 了您也不用担心漏解。锁是要配满的，少护了一个函数，其余的加锁都拦不住漏网的路径。

## 选哪种，一张表看清

| 场景 | 用什么 | 一句话 |
| --- | --- | --- |
| 长期后台任务，要报进度 | `QObject` 加 `moveToThread` | 槽在新线程，信号槽回传结果 |
| 一批互不依赖的短任务 | `QThreadPool` 加 `QRunnable` | 自动排队复用线程，跑完自删 |
| 单个函数异步调用 | `QtConcurrent::run` | 返回 QFuture，配 watcher 取结果 |
| 容器批量加工 | `QtConcurrent::mapped` / `filtered` | 同样走 QFuture 和 watcher |
| 线程间共享数据 | `QMutex` 加 `QMutexLocker` | 作用域锁，出作用域自动解锁 |

## 另见

- [手册：多线程](/beginner/01-qtbase/09-multithreading)，moveToThread 为什么能让槽跑在新线程、哪些等待会冻住界面、锁怎么配。
- [文档：QThread（Qt 6）](https://doc.qt.io/qt-6/qthread.html)，[QThreadPool](https://doc.qt.io/qt-6/qthreadpool.html)，[Qt Concurrent（Qt 6）](https://doc.qt.io/qt-6/qtconcurrent.html)，[QMutex](https://doc.qt.io/qt-6/qmutex.html)。
