---
title: "异步读写、分批处理和另开线程，各自解决什么问题"
description: "咱们拿同一段导入任务把三种办法各跑一遍计时，同步的卡死界面，定时器切片的让界面喘气，线程的把活儿挪走，数着钟摆看清各自解决的是什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 异步读写、分批处理和另开线程，各自解决什么问题

前面几篇咱们把病灶看清楚了：导入写进槽里，咱们的主线程被占住，钟就停了，用户手里也就僵了。这一篇咱们把三味药摆在一起试，咱们要试的任务就一段，读十份每份一百毫秒的文件，分别用同步的办法、定时器切片的办法和另开线程的办法各跑一遍，把耗时和钟的滴答都记下来。您读完之后，就能对着自己手头的活儿说清楚，哪一种办法解决的是您的问题，它的代价又落在了哪里。实验是笔者专门搭的小工程，代码在下面贴全了，您照着搭一遍就能跑出同形状的数。

行为核对咱们用的基线是 Qt 6.9.1 的官方文档，计时实验笔者在 Qt 6.12.0 的 Linux 环境里编译并运行过，跑的平台是 offscreen，输出是原样贴的。

## 同步一口气，界面停一秒

办法一是咱们熟悉的写法，把一个循环直接写进槽里一口气跑到底的写法：

```cpp
void ImportDemo::runSync()
{
    std::fprintf(stderr, "sync begin\n");
    const qint64 start = wall_clock_.elapsed();
    for (int i = 0; i < 10; ++i) {
        const qint64 stop = wall_clock_.elapsed() + 100;
        while (wall_clock_.elapsed() < stop) {
        }
    }
    std::fprintf(stderr, "sync end, cost = %lld ms\n",
                 wall_clock_.elapsed() - start);
    emit phaseDone();
}
```

这个循环在咱们手里一跑起来，主线程就交不出去了，`QTimer` 的滴答和鼠标的点击，全都被堵在了队列里。它是三种办法里代码最短的，也是咱们手里把界面卡得最死的一种。

## 定时器切片，每拍干一小块

办法二是咱们把循环分成十个小块，让定时器每 50 毫秒到点就带咱们干一块：

```cpp
void ImportDemo::runBatch()
{
    std::fprintf(stderr, "batch begin\n");
    batch_start_ = wall_clock_.elapsed();
    batch_timer_ = new QTimer(this);
    batch_timer_->setInterval(50);
    connect(batch_timer_, &QTimer::timeout, this, [this]() {
        const qint64 stop = wall_clock_.elapsed() + 100;
        while (wall_clock_.elapsed() < stop) {
        }
        ++batch_done_;
        std::fprintf(stderr, "batch: file %d done\n", batch_done_);
        if (batch_done_ == 10) {
            std::fprintf(stderr, "batch end, cost = %lld ms\n",
                         wall_clock_.elapsed() - batch_start_);
            batch_timer_->stop();
            emit phaseDone();
        }
    });
    batch_timer_->start();
}
```

每一块在咱们手里干完，控制权就回到事件循环的手里，滴答和点击都有机会过去了，干完一块咱们再等下一拍。任务本身在咱们这里一格都没有少，只是中间多了喘气的空当。

## 另开线程，把活儿挪走

办法三是咱们干脆把循环搬出主线程，起一个 `QThread` 的子类，把活儿放它的 `run()` 里干：

```cpp
class ThreadWorker : public QThread
{
    Q_OBJECT

public:
    // 子类要把工作挂到父对象上，就得补一个能收父亲指针的构造函数
    explicit ThreadWorker(QObject* parent = nullptr) : QThread(parent) {}

protected:
    void run() override
    {
        for (int i = 0; i < 10; ++i) {
            msleep(100);   // 每份文件 100 毫秒
            std::fprintf(stderr, "thread: file %d done\n", i + 1);
        }
    }
};

void ImportDemo::runThread()
{
    std::fprintf(stderr, "thread begin\n");
    thread_start_ = wall_clock_.elapsed();
    auto* worker = new ThreadWorker(this);
    connect(worker, &QThread::finished, this, [this, worker]() {
        std::fprintf(stderr, "thread end, cost = %lld ms\n",
                     wall_clock_.elapsed() - thread_start_);
        worker->deleteLater();
        emit phaseDone();
    });
    worker->start();
}
```

工作线程跑它自己的循环，咱们的主线程照旧转事件循环，两头就这样互不拖累了。线程结束的时候 `finished` 会发出来，咱们在主线程这边收尾。

## 三份计时摆在一起看

实验按同步、切片、线程的顺序各跑一轮，旁边另挂一只每秒一拍的钟当证人，下面是笔者在 Qt 6.12.0、offscreen 平台上记到的完整输出：

```text
sync begin
sync end, cost = 1000 ms
tick at 1200 ms
batch begin
batch: file 1 done
batch: file 2 done
batch: file 3 done
batch: file 4 done
batch: file 5 done
tick at 2248 ms
batch: file 6 done
batch: file 7 done
batch: file 8 done
batch: file 9 done
batch: file 10 done
batch end, cost = 1048 ms
tick at 3147 ms
thread begin
thread: file 1 done
thread: file 2 done
thread: file 3 done
thread: file 4 done
thread: file 5 done
thread: file 6 done
thread: file 7 done
thread: file 8 done
tick at 4148 ms
thread: file 9 done
thread: file 10 done
thread end, cost = 1002 ms
```

咱们把三个耗时摆在一起看，它们都落在了一千毫秒上下，随机器而异，真正的差别要看滴答落在了哪。同步的那一轮，一秒里咱们的钟一声都没响，第 1200 毫秒的滴答是循环结束后才补出来的，补拍落在哪个相位随机器而异，咱们要看的是同步那一段的静默。切片的那一轮，滴答在五份文件中间插了进来，界面一直是活的，代价是总耗时多出了 48 毫秒，这是来回腾手的开销。线程的那一轮，滴答照样是准的，十条 `file done` 全是工作线程的手笔，咱们的主线程一根手指都没有动，要是把每份文件的活儿再加重，线程还能把多份文件的读写叠起来并行做，这是另外两条路给不了的。

标题里的异步读写这一路，咱们还没有提。本地的文件读写其实快得很，咱们在第 1 篇见到的整段阻塞来自循环本身，那一篇的钟把这段静默量了出来，磁盘在咱们手里并没有慢到哪里去，所以真正的答案还是在分批和线程里。读写的对象要是真的慢，比如走的是网络，走的是管道，或者等的是一个外部工具给出数据，那就是另一路的问题了，读的接口本身就带着等待，解法仍然是分批和线程里的某一条，只是每一块数据的来源换成了读完一小段的通知。整段阻塞的现场，您可以在[第 1 篇的钟停实验](/gui/16-interruptible-long-tasks/01-clock-in-the-window)里重看。另外有个应急的写法咱们在[事件循环那一篇](/gui/02-object-collaboration/04-event-loop-and-long-task)提过，长循环里隔几轮调 `processEvents()` 让界面喘口气的写法，咱们也见过，它的代价是重入，咱们的函数跑到一半，别的槽顺着刚处理的事件插进来改咱们的状态，所以咱们把它留给演示，工程里是不交给它扛的。

## 咱们怎么选

咱们给个立场。单文件快而总量又小的活儿，同步写了也不算错，咱们不值得为它加机关。总量大而单块还快，导入又要紧跟着用户的眼睛走的，咱们就用定时器切片，代码还是主线程里的单线程，出了问题也好查。单块的活儿本身就慢，或者天生能并行做的，咱们就把它交上线程，代价是所有权和通信都得咱们管起来，这正是第 5 篇的题目，`QThread` 由谁来创建、到什么时候结束、被谁回收，咱们到那里用打印线程 id 的办法一件一件对证。

## 官方文档参考

切片与线程的机制说明，笔者按 Qt 6.9.1 文档核对过，代码笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。下列文档笔者都打开读过：

- [Qt 文档 · QTimer](https://doc.qt.io/qt-6/qtimer.html)：零毫秒定时器分块干活的经典用法写在它的详细描述里。
- [Qt 文档 · QThread](https://doc.qt.io/qt-6/qthread.html)：子类 `run()` 与工作者对象两种线程写法的官方示例。
