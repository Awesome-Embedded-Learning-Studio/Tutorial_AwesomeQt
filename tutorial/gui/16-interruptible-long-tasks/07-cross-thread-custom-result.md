---
title: "跨线程传一份自定义结果：QMetaType、复制成本与共享数据"
description: "把自定义结构体当成队列连接的信号参数，实验数出复制发生的次数，分清类型注册的真实边界，并顺着隐式共享看清哪些副本并不复制数据。"
current_status:
  title: 教材已成稿
  detail: 第 16 章 · 第 7 节
  variant: published
---

# 跨线程传一份自定义结果：QMetaType、复制成本与共享数据

您已经跟着前几篇把 `ImportWorker` 搬进了它自己的 `QThread`，也弄清了[从哪个线程发出信号、槽就在哪个线程执行](/gui/16-interruptible-long-tasks/06-which-thread-emits)。咱们以前送过的参数都是 `int` 和 `QString` 这样的基础类型，`progressChanged(int done, int total)` 送起来也一直是安稳的。这一篇咱们把信号参数换成自己写的结构体，让导入一次带回成功与失败的文件清单，结束时您手里会有一个能数出复制次数的实验，还有一份关于类型注册边界的判断依据。

笔者本机的 Qt 是 6.12.0，下面的片段和输出都出自这个版本，Qt 内部行为的出处则对到 6.9.1 的源码行号。

## 直接发一个结构体，复制发生在哪里

咱们给阅读器工程加一个结果类型 `ImportResult`，`ImportWorker` 在导入结束时用它把清单带回界面线程的槽里。连接是下面这行的样子：

```cpp
QObject::connect(&worker, &ImportWorker::resultReady, this,
                 &ReaderWindow::handleImportResult, Qt::QueuedConnection);
```

结构体本身的定义，咱们在下一节连同计数的拷贝构造一起给出。

想看清复制的过程，咱们给结构体装一个计数的拷贝构造函数，让它替咱们在两个线程之间跑一趟：

```cpp
std::atomic<int> g_resultCopies{0};

struct ImportResult
{
    QStringList succeeded;
    QStringList failed;
    ImportResult() = default;
    ImportResult(const ImportResult& other)
        : succeeded(other.succeeded), failed(other.failed)
    {
        g_resultCopies.fetch_add(1);
    }
    ImportResult& operator=(const ImportResult&) = default;
};
Q_DECLARE_METATYPE(ImportResult)
```

咱们在发送端的队列连接上把装好两条 `succeeded` 的结果 `emit` 出去，接收端的槽把计数打给咱们看。笔者机器上跑出来的输出是：

```text
worker: emit registered result
main: got 2 hits, copies so far = 1
```

咱们数了一遍，一趟跨线程传递留给咱们的只有一次拷贝构造。它发生在工作线程里：队列连接发射的那一下，`queued_activate` 把参数复制进 `QMetaCallEvent` 的存储里（6.9.1 源码 `qtbase/src/corelib/kernel/qobject.cpp:3959`，复制就在紧随其后的几行），事件排进接收线程的队列，槽执行时拿到的正是事件里存的参数，复制到这里就结束了。您以后写 `handleImportResult` 这样的接收槽时参数保持 `const ImportResult&`，就能避免多出来的一份拷贝。

这里还藏着一层省事的地方，咱们值得停下来看：从发射到投递，Qt 用 `QMetaType` 的通用机制复制参数，两个线程都不用知道 `ImportResult` 的定义细节。官方文档给它的定位正是如此：在元对象系统里为队列连接整理参数的类型。

## 名字找不着的类型：注册的真实边界

流传的说法常是“跨线程的信号参数必须 `qRegisterMetaType`”，咱们用实验把它裁准。同一个程序里再放一个不做任何注册的类型，改用字符串的写法连接：

```cpp
QObject::connect(&worker, SIGNAL(draftReady(DraftResult)),
                 &bench, SLOT(onDraft(DraftResult)), Qt::QueuedConnection);
```

咱们跑起来看现象：字符串写法的槽一次也没被调用，程序安静得像什么都没发生过。咱们换回函数指针写法连同一个类型，它就照常送达了。差别在类型查找的方式上。函数指针连接在建立时把每个参数的 `QMetaType` 记进连接对象（6.9.1 源码 `qobject.cpp:5329`），发射时直接取用记好的类型，而不查名字。字符串式的连接手里只有名字，发射时才用 `queuedConnectionTypes` 把名字换回类型的编号，换不着的时候只好放弃投递（`qobject.cpp:3964`），6.9.1 在此处打出的警告会提醒您用 `qRegisterMetaType()` 注册（`qobject.cpp:92`）。笔者要多说一句：换成较新的 Qt 版本时，同样的警告未必打印出来，连接悄悄失效的可能还在，咱们本机的 6.12.0 就是这样。

注册的边界咱们可以裁成两句话。编译期能看见类型的函数指针连接，`QMetaType` 会替咱们登记，注册这一步是可以省的。凡是靠名字找类型的场合（字符串式的 `SIGNAL/SLOT` 连接、`QVariant` 的存取、绑定脚本或跨插件的调用），才需要 `Q_DECLARE_METATYPE` 加上 `qRegisterMetaType` 的帮助，前者是给编译器看的声明，后者是给运行时用的登记。官方 [QMetaType 文档](https://doc.qt.io/qt-6/qmetatype.html)与咱们裁出的边界一致：只有把类型名以字符串形式解析回类型的操作，才对注册提出了要求。

把这套判断落回咱们的阅读器工程，笔者的做法是让 `ImportResult` 走函数指针连接，一行注册都是可以省的。等哪天您想让 `QMetaObject::invokeMethod` 按名字调它，您到时候再补上注册也来得及。

## 复制的是壳还是数据

计数告诉咱们拷贝构造跑了一次，可它没告诉咱们复制贵不贵，咱们接着看成员的类型。`ImportResult` 里放的是 `QStringList`，Qt 的容器是隐式共享的，拷贝构造只复制一个指向共享数据块的指针，再把共享数据的引用计数加一，几十万个文件名的清单复制起来也就几个字的事。真正的深复制发生在有人拿着其中一份去修改的时候，数据的分离要等到写时复制才发生。第十一卷把容器机制对到了源码，您可以回看[《隐式共享：复制一个千万元素的容器要多久》](/gui/11-views-of-one-dataset/03-copy-cost-and-implicit-sharing)，这里咱们不重复展开。

顺着咱们刚得到的观察，信号参数的设计取舍咱们就能自己推出来。结果类型的数据成员尽量挑隐式共享的容器，跨线程传的只是壳，发射端几乎不用付出复制的代价。要是塞进去一大块裸数组或者非共享的缓冲，每次投递都是实打实的深拷贝，导入的文件一多，发射端就会攒起一队待复制的数据。裸指针的成员又是另一个极端，顺着咱们前面数过的次数看，壳复制得再快也是白复制了，因为指着的还是同一块内存。更要紧的是释放的时机没有机制替咱们安排，两个线程谁动手都是错的。这样的成员不该出现在跨线程的结果里，咱们设计时就要把它挡在外面。

咱们把这一篇的判断收拢成三句话，方便您对照着改自己的工程。结果类型的数据成员挑隐式共享的容器，跨线程传的就是壳。连接用函数指针的写法，类型跟着编译期的信息走，按名字找类型的场合再补上注册。想知道复制花了几份钱，咱们就给类型装一个计数的拷贝构造函数，数字比咱们的猜测可靠。

下面是笔者逐个打开核对过的参考链接。

- [Qt 文档 · QMetaType](https://doc.qt.io/qt-6/qmetatype.html) -- 类型的运行时登记与按名查找，注册要求出自这里的说明。
