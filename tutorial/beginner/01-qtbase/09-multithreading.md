---
title: "多线程：QThread、线程池和 QtConcurrent 的分工"
description: "界面卡住是因为耗时的活跑在了主线程，后台任务有三种安排的方式，队列连接靠线程的归属决定槽在哪执行，跨线程改控件会出事，阻塞等待会把界面冻住，共享的数据要上互斥锁。行为对照 Qt 6.9.1 源码。"
classes:
  - QThread
  - QThreadPool
  - QRunnable
  - QFutureWatcher
  - QMutex
  - QMutexLocker
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 多线程：QThread、线程池和 QtConcurrent 的分工

一个 QThread 管的是一条线程，您把任务交给它，它就把活干在了主线程以外。短命的、一次一批的小任务交给 QThreadPool，函数式的异步调用走 QtConcurrent，几个线程都要碰的数据用 QMutex 护住。它们不是四选一的竞争关系，咱们写一个界面程序的时候常常是几种都在用，所以按各自的用处分节走。

后台任务最常用的摆法是工作对象加 QThread，您照着下面的写法就能摆出来：

```cpp
auto *thread = new QThread(this);
auto *worker = new Worker;          // Worker 是您自己的 QObject 子类
worker->moveToThread(thread);
connect(thread, &QThread::started, worker, &Worker::doWork);
connect(worker, &Worker::workFinished, this, &MainWindow::onFinished);
connect(worker, &Worker::workFinished, thread, &QThread::quit);
thread->start();
```

## 继承 QThread 写任务，槽会跑错线程

QThread 自己也是从 QObject 继承来的，所以您在它身上写个槽、连个信号，看着是顺理成章的。您要是把耗时的函数设成了它的槽，您再从主线程发信号去触发，就会发现函数是在主线程里跑的，界面照样是卡住的，因为槽跟着的是对象的线程归属，而您没有移动过 QThread 自己，它生在主线程就住在主线程了。

真正在新线程里执行的只有 `run()`，您调 QThread::start() 启动线程之后，跑的就是这个虚函数，所以咱们看到任务确实换了个线程，它的默认实现是转进事件循环（`qthread.cpp:778–781`）。所以走继承的路子时，任务代码得放进 `run()` 的重写里，放到槽里是不行的。

两种写法咱们更常用工作对象的那一套，原因不光是习惯的。任务写在了 `run()` 里，它就不能再当槽被信号触发了，进度也没法用信号往回报了，结果您得自己搬。工作对象那边就灵活了，`moveToThread()` 一句就把整个对象连同它的槽搬进了新线程，进度和结果走的是信号槽的通道，主线程只管接就行了。

## moveToThread 之后，槽为什么在新线程执行

`moveToThread()` 改的是对象的线程归属，之后发给它的队列连接一律投到新线程的事件队列里去执行。归属不是想改就能改的，您会在三种情况下被它拒绝，源码里写得是很直白的，对象挂着父对象的被拒（`qobject.cpp:1665–1667`），对象是窗口部件的被拒（`qobject.cpp:1668–1670`），调用者所在的线程不是对象现在的归属线程也被拒（`qobject.cpp:1683–1692`）。所以您创建工作对象的时候不给它父对象，您挪完之后，线程对象倒是可以挂在主线程的窗口名下，替您管释放。

咱们回头看槽为什么在新线程执行，靠的是连接类型的自动判断。信号发射的时候，Qt 看的是接收者住不住在发射线程里，不住就把这次的调用包成事件，排进了接收者线程的队列（`qobject.cpp:4102–4104`），真正的执行要等那个线程的事件循环转到这里。这也是 `started` 能触发工作对象槽的原因，QThread::start() 把 `started` 发在了新线程里，接收的工作对象已经住进了同一条线程。

队列连接要拷贝的是参数，参数的类型得是 Qt 认识的。您的自定义结果类型没有注册元类型的话，连接建好了也没用，发射的时候收到的是一条警告，槽是调不上的（`qobject.cpp:92–96`）。所以自定义类型您要用 `Q_DECLARE_METATYPE` 加 `qRegisterMetaType()` 注册一下，跨线程的信号就能带着它跑了。

## 后台线程直接改控件，会出什么事

工作对象的槽里不能碰任何的窗口部件。控件住的是主线程，您从后台线程调 `label->setText()`，等于两个线程同时读写同一块的界面数据，崩不崩、什么时候崩，看的都是运气。Qt 也替您把守着入口，`moveToThread()` 见到窗口部件是直接拒绝搬迁的（`qobject.cpp:1668–1670`），所以正经的写法里，控件从头到尾都留在主线程里了。

后台线程想把结果送到界面上的话，路是有的，一是发信号让主线程的槽去改控件，二是走 `QMetaObject::invokeMethod()` 的路把调用投递过去。您把进度百分比放进信号的参数里，主线程的槽接到之后再调 `setValue()`，顺序就是对的。

## BlockingQueuedConnection 用在同一线程，程序就停在那

咱们把 `Qt::BlockingQueuedConnection` 的意思摊开看，它的意思是您投递过去之后，发射的线程是停住不动的，等接收的线程把槽执行完再走。它的判断在源码里就一句，接收者和发射者在同一条线程的时候，Qt 打一条死锁的警告（`qobject.cpp:4109–4113`），然后照样投递、照样地等，等的事件永远不会来，因为执行它的线程正停在了那句等待上。

您在同一条线程里用它，程序就冻在了那一行了。咱们拿不准的时候用默认的 `Qt::AutoConnection`，Qt 自己会按线程的归属挑。

## 线程池里的任务跑完，谁负责删它

QRunnable 不是从 QObject 来的，所以没有信号可发，它是替 QThreadPool 打工的一次性任务，您往池子里塞的就是它。`start()` 里它要么立刻占住一条空闲的线程，要么排队等着（`qthreadpool.cpp:493–501`）。任务跑完了之后，工作线程看 `autoDelete()` 的值，是 `true` 就把对象删掉了（`qthreadpool.cpp:63–72`），而 QRunnable 里这个成员的出厂值就是 `true`（`qrunnable.h:19`）。

所以扔进去不管的写法是安全的，任务跑完了，它自己就把自己收拾了。您要留着对象复用的话，您就得 `setAutoDelete(false)`，并且您自己保证池子跑完之前它一直活着，否则工作线程读到的就是一个已经析构的对象。要结果通知的话，QRunnable 给不了您信号，您把结果存进自己的队列，或者换成 QFutureWatcher 的路子。

线程的数量由 `maxThreadCount()` 管，出厂的值是当时机器的逻辑核心数（`qthreadpool.cpp:615–619`）。批量任务超过了这个数的就排队，这也是线程池比手动开线程省心的地方，您调一句 `setMaxThreadCount()` 就把并发压住了。

## QtConcurrent::run 的结果，别在主线程里等

`QtConcurrent::run()` 返回的是一个 QFuture，函数被扔进了全局线程池去跑（`qtconcurrentrun.cpp:231`）。看着是异步的，有个地方会让您把异步写成了同步，`future.result()` 要等结果出来才能返回的，它内部是等编号为零的那个结果到位（`qfuture.h:309–312`），您在主线程里一调它，界面就从这一句开始冻住了，跟没开线程是一个效果的，`waitForFinished()` 也能把您冻住（`qfuture.h:102`）。

主线程里取结果的正路是 QFutureWatcher，咱们连它的 `finished`（`qfuturewatcher.h:140`），等您用 `setFuture()` 挂上之后，任务完成它就在主线程发信号了，您在槽里调 `result()`，那时结果早就在了，等待是一瞬间就过的：

```cpp
auto *watcher = new QFutureWatcher<int>(this);
connect(watcher, &QFutureWatcher<int>::finished, this, [watcher]() {
    emit loadDone(watcher->result());
    watcher->deleteLater();
});
watcher->setFuture(QtConcurrent::run([]{ return loadImage(); }));
```

配对的 `QtConcurrent::mapped()` 和 `filtered()` 是给容器批量加工用的，它们返回的同样是 QFuture，取结果的路子也一样，您照旧走 watcher。

## 共享数据上 QMutexLocker，别手动配对加锁解锁

信号槽管的是传递，几条线程要读写同一份数据的时候，咱们还得给它们配互斥锁。用 QMutex 手动加锁解锁是麻烦的，每个出口您都得配对，您在一个函数里写了 `lock()`，中间某个分支提前 `return` 忘了解锁，锁就永远留在那了。QMutexLocker 把这事交给了作用域，它一构造就加上了锁（`qmutex.h:232`），不管函数怎么出去，析构都会把锁给您解开（`qmutex.h:249`）：

```cpp
void Counter::increment() {
    QMutexLocker locker(&m_mutex);
    ++m_count;
}

int Counter::value() const {
    QMutexLocker locker(&m_mutex);   // m_mutex 要声明成 mutable
    return m_count;
}
```

读函数也是 const 的，锁的成员要加上 `mutable`，您才能在 const 函数里加锁。锁护的是数据而不是代码，所以碰它的函数，您得让每个都走同一把锁，漏掉了一个函数，别的加锁都是白加的。

## 跑一跑配套的工程

入门示例是一个控制台的程序，它把工作对象加 QThread、线程池、`QtConcurrent::run()` 配 QFutureWatcher、互斥锁计数的几种摆法挨个跑了一遍，每一步都打出了执行代码所在的线程号，咱们对着线程号就能看清哪段代码跑在哪条线程上。

```bash
cmake -S src/examples/beginner/01-qtbase/09-multithreading-beginner -B build/09-multithreading-beginner
cmake --build build/09-multithreading-beginner
./build/09-multithreading-beginner/multithreading_beginner
```

您跑完之后，终端里打出来的线程号是这样的：

```text
主线程 ID: 0x7db5a7ee9580
示例 1: QThread + moveToThread
[ 0x7db5a47ff6c0 ] Worker开始任务: "后台任务1"
[ 0x7db5a47ff6c0 ] 主线程收到进度: "后台任务1" 20 %
[ 0x7db5a47ff6c0 ] 主线程收到结果: "后台任务1" "任务完成！"
示例 2: 线程池最大线程数: 4
[ 0x7db5a47ff6c0 ] 任务 1 开始: "任务1"
[ 0x7db5a3ffe6c0 ] 任务 2 开始: "任务2"
示例 3: QtConcurrent::run
[ 0x7db5a47ff6c0 ] 开始计算...
[ 0x7db5a47ff6c0 ] 计算完成
示例 4: QMutex 线程安全
最终计数: 10000
正确！多线程访问安全
示例 5: 跨线程通信正确做法
[ 0x7db5a2ffc6c0 ] Worker开始任务: "跨线程测试"
[ 0x7db5a7ee9580 ] 主线程: "跨线程测试" 安全地收到进度更新: 20 %
```

示例 1 里有处现象值得您停一下，`Worker开始任务` 那行的线程号和开头打的主线程 ID 不一样，说明工作对象确实搬进了新线程，可进度和结果的那几行打的也是“主线程收到”这样的字样，线程号却和 Worker 的那行是同一个。问题的根子是在示例代码里的，connect 没有带接收者的上下文对象，槽就落在了发射信号的线程里执行，跟本页开头讲的继承 QThread 时槽会跑错线程是同一件事。示例 5 的最后一行才是正确的对照，同一个 Worker 换了 connect 的写法，带上了主线程对象做上下文，进度更新就真的回到了主线程 ID 的那一行。线程池的部分打印的最大线程数是按您机器的逻辑核心数给的，您机器上打出来是几就是几，八个任务是在这几条线程上轮着跑的。互斥锁的部分末尾数出了 `最终计数: 10000`，跟着一句多线程访问安全的确认，就是锁起了作用。

## 另见

- [速查：多线程](/cheatsheet/01-qtbase/09-multithreading)，QThread、线程池、QtConcurrent 和互斥锁的用法速查卡。
- [手册：信号与槽](/beginner/01-qtbase/02-signal-slot)，connect 的连接类型和信号槽的基本写法。
- [手册：事件系统](/beginner/01-qtbase/07-event-system)，事件循环怎么转，队列连接的投递落在哪一步。
- [教程：给工作对象安排 QThread，明确谁创建、谁结束、谁回收](/gui/16-interruptible-long-tasks/05-qthread-ownership)，线程和工作对象的寿命安排。
- [教程：从哪个线程发出信号，槽又在哪个线程执行](/gui/16-interruptible-long-tasks/06-which-thread-emits)，线程归属怎么决定槽的执行线程。
- [教程：用线程池生成缩略图，控制同时在读的文件数](/gui/16-interruptible-long-tasks/08-threadpool-thumbnails)，QThreadPool 在真实任务里的用法。
- [教程：用 Qt Concurrent 和 QFuture 收集结果，界面只显示最新的一次搜索](/gui/16-interruptible-long-tasks/09-qtconcurrent-latest-search)，watcher 收结果的完整流程。
- [源码分析：QThread 源码拆解](/expert/01-qtbase/09-qthread-internals-expert)，线程启动和事件循环的底层实现。
- [源码分析：信号槽底层——activate 调用链](/expert/01-qtbase/02-signal-slot-internals-expert)，队列连接在发射链路里的位置。
- [文档：QThread（Qt 6）](https://doc.qt.io/qt-6/qthread.html)，[QThreadPool](https://doc.qt.io/qt-6/qthreadpool.html)，[Qt Concurrent（Qt 6）](https://doc.qt.io/qt-6/qtconcurrent.html)，[QFutureWatcher](https://doc.qt.io/qt-6/qfuturewatcher.html)，[QMutex](https://doc.qt.io/qt-6/qmutex.html)，[线程基础（Qt 6）](https://doc.qt.io/qt-6/thread.html)。
