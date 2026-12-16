---
title: "给工作对象安排 QThread，明确谁创建、谁结束、谁回收"
description: "咱们给阅读器的导入配上 ImportWorker 和 import_thread_，用 moveToThread 把工作者挪进线程，打印线程 id 追踪它由谁创建、何时结束、在哪个线程被删。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 给工作对象安排 QThread，明确谁创建、谁结束、谁回收

上一篇咱们把导入的活儿搬进了工作线程，用的是 `QThread` 子类。这一篇咱们换成官方更推荐的写法，咱们把工作者对象交给 `moveToThread()`：给 `ReaderWindow` 添上 `import_worker_` 和 `import_thread_` 两个成员，咱们再把工作者挪进线程里跑。您读完之后，就答得上自己工程里的三个问题，工作者由谁创建的，它到什么时候结束，最后又在哪个线程被咱们删掉，而且每个答案都有一行打印出来的线程 id 当证据。线程的寿命咱们管不好，代价是直接的，工作线程还在跑的时候 `QThread` 对象就被删掉，程序会当场崩给咱们看，Qt 文档里把这样的警告写得明明白白。

行为核对咱们用的基线是 Qt 6.9.1 的源码和文档，片段笔者在 Qt 6.12.0 的 Linux 环境里编译并运行过，跑的平台是 offscreen，输出是原样贴的。

## 工作者就是一个普通的 QObject

`ImportWorker` 是咱们新开的 `import_worker.h`，它的基类不是 `QThread`，在咱们手里就是个带信号槽的 `QObject`，导入的循环咱们写在它的 `run()` 槽里：

```cpp
#pragma once

#include <QObject>
#include <QThread>
#include <cstdio>

/// @file    import_worker.h
/// @brief   导入工作者：被挪到工作线程里跑的 QObject。

class ImportWorker : public QObject
{
    Q_OBJECT

public:
    explicit ImportWorker(QObject* parent = nullptr) : QObject(parent)
    {
        std::fprintf(stderr, "worker ctor   in thread %p\n",
                     static_cast<void*>(QThread::currentThreadId()));
    }

    ~ImportWorker() override
    {
        std::fprintf(stderr, "worker dtor   in thread %p\n",
                     static_cast<void*>(QThread::currentThreadId()));
    }

public slots:
    /// @brief 导入的主循环：跑在工作线程里。
    void run()
    {
        std::fprintf(stderr, "worker run    in thread %p\n",
                     static_cast<void*>(QThread::currentThreadId()));
        for (int i = 0; i < 3; ++i) {
            QThread::msleep(200);
            emit progressChanged(i + 1, 3);
        }
        emit finished(true);
    }

signals:
    void progressChanged(int done, int total);
    void message(const QString& text);
    void finished(bool ok);

private:
    std::atomic<bool> cancel_requested_{false};
};
```

构造函数和析构函数里的两行打印是咱们装的仪器，一会儿用它们对证回收的地点。`cancel_requested_` 这一员咱们这一篇还用不上，它是给取消那一篇备的料。

## 谁创建，谁挪进线程

在咱们 `ReaderWindow` 的这一头，咱们持有 `import_thread_` 和 `import_worker_` 两个成员，搭起来的次序有讲究：

```cpp
ImportWorker* import_worker_ = new ImportWorker();   // 不能有父亲
QThread* import_thread_ = new QThread(this);
import_worker_->moveToThread(import_thread_);

// 线程一启动，就把导入任务送进工作线程（队列连接）
connect(import_thread_, &QThread::started,
        import_worker_, &ImportWorker::run);
// 任务做完，让线程退出
connect(import_worker_, &ImportWorker::finished,
        import_thread_, &QThread::quit);
// 线程退出之后，工作者在自己出生的线程里被删
connect(import_thread_, &QThread::finished,
        import_worker_, &QObject::deleteLater);
```

创建的地点是咱们的主线程，`import_worker_` 在构造的时候就落在了主线程上，这一点咱们一会儿在打印里看得见。`moveToThread()` 把它的线程亲和性改到了 `import_thread_` 上，改的时候 Qt 要查三样东西，源码在 qobject.cpp 的 `moveToThread()`（6.9.1 的 qobject.cpp:1655 起）：工作者不能有父亲（qobject.cpp:1665 的警告），控件也是挪不得的（qobject.cpp:1669），而且必须由它当前所在的线程来调用（qobject.cpp:1684 的警告）。所以咱们给它的构造不传父亲，挪的时机也放在主线程还没启动别的事的时候。

## 谁结束，谁回收

结束的链条咱们用三条 connect 串起来，次序值得您多看一眼。咱们在 `run()` 里发 `finished(true)`，接的是 `quit()`，它等价的正是 `exit(0)`，让线程里的事件循环退场（qthread.cpp:764 的 `quit()`，qthread.cpp:644 的 `exec()`）。`QThread::finished` 发出来之后的事，文档也交代了，线程里就不再处理普通的事件，只剩延迟删除的活儿还能跑，文档里明确说了这一刻适合接 `deleteLater()`，咱们就照做了。回收的地点光说不行，咱们跑给您看：

```text
main thread   = 0x71ac632c5580
worker ctor   in thread 0x71ac632c5580
worker run    in thread 0x71ac5efff6c0
progress 1/3
progress 2/3
progress 3/3
worker dtor   in thread 0x71ac5efff6c0
wait ok, thread isRunning = 0
```

线程 id 是平台的句柄，数值随机器而异，咱们对的是相等关系。构造的那一行跟主线程是同一个 id，说明工作者是出生在主线程的，`run` 和析构两行换成了另一个 id，说明导入是跑在工作线程里的，工作者最后也是在工作线程里被咱们删掉的，`deleteLater` 的删除发生在它自己的线程上，咱们没有跨线程动手。窗口退场的时候咱们还补一道保险，让 `quit()` 走在 `wait()` 的前面：

```cpp
ReaderWindow::~ReaderWindow()
{
    if (import_thread_->isRunning()) {
        import_thread_->quit();
        import_thread_->wait();
    }
}
```

`wait()` 把咱们的主线程停在那里，一直等到工作线程真正退出了为止。要是咱们省掉 `quit()` 直接 `wait()`，而线程的事件循环还没人叫它退，主线程就永远停在那里了。要是咱们连 `wait()` 都不要就放窗口析构，线程还在跑的时候 `QThread` 对象就没了，崩溃就按文档警告的那样来。咱们把 `quit` 加 `wait` 这对搭档守住，退场就是干净的。

您动手验的时候有个现成的破坏性实验：把接 `deleteLater()` 的 connect 注释掉再跑一遍，工作者就没人删了，咱们在输出里看不到 dtor 那一行。这时咱们再补一条 `delete import_worker_` 写进窗口的析构试试，析构就会在咱们的主线程里执行，跟咱们打印出来的 id 一对照，跨线程删对象的错法一眼就现形了。

## 官方文档参考

笔者按 Qt 6.9.1 的源码（qobject.cpp、qthread.cpp）核对过线程的亲和性与退出次序，行号咱们都写在正文里，代码笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。下列文档笔者都打开读过：

- [Qt 文档 · QThread](https://doc.qt.io/qt-6/qthread.html)：工作者对象加 `moveToThread()` 的官方示例，`finished` 之后只剩延迟删除的说明，还有删除运行中的 `QThread` 会崩溃的警告。
- [Qt 文档 · QObject](https://doc.qt.io/qt-6/qobject.html)：线程亲和性与 `moveToThread()` 的约束。
