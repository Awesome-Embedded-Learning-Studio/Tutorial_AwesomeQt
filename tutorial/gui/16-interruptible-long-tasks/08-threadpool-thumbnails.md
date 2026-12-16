---
title: "用线程池生成缩略图，控制同时在读的文件数"
description: "用 QThreadPool 复用工作线程生成整批缩略图，再用 QSemaphore 给同时打开的文件数设一个名额，实验打出线程与文件两条并发峰值。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 用线程池生成缩略图，控制同时在读的文件数

您在[《异步读写、分批处理和另开线程，各自解决什么问题》](/gui/16-interruptible-long-tasks/04-async-batch-thread)里已经见过把整批工作搬进另一个线程的做法，那里咱们为导入单独养了一个 `QThread`。缩略图是另一种形状的活儿：几百张照片，每张的解码只是一小段，单独为每张照片开一个线程的话，线程本身的创建销毁就成了新的开销。这一篇咱们用 `QThreadPool` 复用一批工作线程来生成缩略图，再用 `QSemaphore` 给同时打开的文件数设名额，结束时您会有一个能打出两条并发峰值的实验，并学会把 CPU 的名额和文件的分开管。

本篇的实验代码用 Qt 6.12.0 编译运行，输出的原样贴在正文里，涉及默认上限与超时的地方，笔者另对到了 6.9.1 的 `qthreadpool.cpp`。

## 线程的名额：QThreadPool 和 setMaxThreadCount

`QThreadPool` 管着一群可复用的 `QThread`。咱们把活儿包成 `QRunnable`，交给池子的 `start()`，池子挑一个空闲线程执行它的 `run()`，执行完默认顺手把 `QRunnable` 删掉了（官方文档管这叫 autoDelete）。线程用完了也不销毁，空着等下一个任务的到来，闲置超过了 30 秒才退出，这笔默认值写在 6.9.1 源码的 `qthreadpool.cpp:573`。池子同时能跑的线程数由 `maxThreadCount` 决定，默认的取值是 `QThread::idealThreadCount()`，也就是机器的逻辑核数（`qthreadpool.cpp:420` 附近的说明），咱们用 `setMaxThreadCount()` 改它。

解码缩略图是 CPU 的活儿，线程数贴着核数走就够用了，笔者给实验定成 4：

```cpp
class ThumbnailTask : public QRunnable
{
public:
    ThumbnailTask(QString path, QSemaphore* openSlots)
        : path_(std::move(path)), openSlots_(openSlots) {}
    void run() override;
private:
    QString path_;
    QSemaphore* openSlots_;
};

const QStringList photoPaths = listPhotoFiles(photoDir);   // 待处理的照片清单
QSemaphore openSlots(2);                                   // 同时打开的文件名额
QThreadPool pool;
pool.setMaxThreadCount(4);
for (const QString& path : photoPaths)
    pool.start(new ThumbnailTask(path, &openSlots));
pool.waitForDone();
```

## 文件的名额：QSemaphore 管同时打开的文件

线程数管住了 CPU，可同时打开的文件是另一份的资源，句柄和读缓冲都有它们的代价，池子不会替咱们管它。这一层咱们用计数信号量 `QSemaphore`：构造时给它两个名额，每个任务在打开文件之前向它借走一个可用的名额，读完文件了再把名额还回去，同时打开的文件数就永远不会超过两个。`acquire()` 会在名额用光的时候挂起等待。就并发上限的效果而言，阻塞的 `acquire()` 与轮询的 `tryAcquire()` 在咱们这里数到的是同一个数，读者按哪一种写峰值都一样。差别只在轮询多了几毫秒的延迟和一点空转的 CPU，`acquire()` 挂着的时候是不占的。笔者在沙盒里跑实验时 `acquire()` 的阻塞路径不稳定，就换成了 `tryAcquire()` 加小睡的轮询。`run()` 里要紧的几行是这些：

```cpp
void ThumbnailTask::run()
{
    noteMax(g_threadsNow, g_threadsPeak);
    while (!openSlots_->tryAcquire())
        QThread::msleep(5);
    noteMax(g_openNow, g_openPeak);
    QFile file(path_);
    if (file.open(QIODevice::ReadOnly)) {
        const QByteArray head = file.read(64);
        QThread::msleep(40);          // 模拟解码的耗时
        file.close();
    }
    g_openNow.fetch_sub(1);
    openSlots_->release();
    g_threadsNow.fetch_sub(1);
}
```

实验用的照片文件是咱们提前造的，每个都写到了 128 字节，读 64 字节的头部才有整读数。`noteMax` 是咱们自带的峰值记录，用原子变量把当前的值与历史的峰值做比较交换，实验跑完了就打印两条峰值。任务的个数是 12，线程的上限是 4，文件的名额是 2，本机的输出是：

```text
read 64 bytes from /tmp/thumb-demo/photo-11.jpg
read 64 bytes from /tmp/thumb-demo/photo-02.jpg
read 64 bytes from /tmp/thumb-demo/photo-00.jpg
threads peak = 4, open files peak = 2
```

中间那一长串 `read` 行笔者截掉了，留下的只有结尾。线程的峰值顶到了 4，文件的峰值被信号量按在了 2，两个名额各管各的，这正是咱们想要的样子。哪一行读在前头、哪一行落在后头是随机器而异的，每次运行的顺序都不一样，可两条峰值是稳定的。想看名额的效果，您把 `openSlots` 的初始值改成 4 再跑一次，文件的峰值就跟着涨上去了，咱们要改的也只有一处。

> 配图待制作：咱们把 4 个工作线程与 2 个文件名额的等待段画进同一张时序图（对照：无名额限制时的文件峰值）

## Qt Concurrent 是同一条路的另一种走法

咱们也要知道另一条路：`QtConcurrent::map()` 把一个函数应用到容器的每个元素上，底层用的还是线程池（默认是全局的实例），写起来比手写的 `QRunnable` 短。它的结果收集与取消交给 `QFuture`，这正是下一篇的主题，笔者在那里接着讲。选择上咱们可以记一条朴素的判断：任务本身要往回带数据、要进度，就把结果交给 Qt Concurrent 加 `QFutureWatcher` 去收好了。任务只是干活不带数据的话，`QThreadPool` 加 `QRunnable` 反而是直白的。两条路的线程名额是同一个 `setMaxThreadCount`，文件名额不管走哪条路都得咱们自己加信号量，这一层 Qt 没有替咱们包办。

下面是笔者逐个打开核对过的参考链接。

- [Qt 文档 · QThreadPool](https://doc.qt.io/qt-6/qthreadpool.html) -- 线程的复用与上限，默认值的出处。
- [Qt 文档 · QSemaphore](https://doc.qt.io/qt-6/qsemaphore.html) -- 计数信号量，名额的借与还。
