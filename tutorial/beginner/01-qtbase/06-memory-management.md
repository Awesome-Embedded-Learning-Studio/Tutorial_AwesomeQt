---
title: "内存管理：对象树、QPointer 和智能指针"
description: "这一页讲对象树怎么接管子对象、手动 delete 子对象会不会出事、deleteLater 什么时候真的删、QPointer 怎么自动置空，还有 QSharedPointer 和对象树抢同一个对象的问题。行为对照 Qt 6.9.1 源码。"
classes:
  - QObject
  - QPointer
  - QSharedPointer
  - QWeakPointer
  - QScopedPointer
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 内存管理：对象树、QPointer 和智能指针

Qt 的内存管理主力是 QObject 的对象树，您给对象指定一个父对象，父对象析构的时候就把全部的子对象一并删掉。不属于 QObject 的类用不上它，那些您就交给标准库的智能指针。而 QSharedPointer，补的是 QObject 这边的空档，它让一个 QObject 也能走引用计数的路。对象树的机制本身在 [QObject：对象树、Q_OBJECT 宏和属性系统](/beginner/01-qtbase/01-qobject-meta-system) 一页讲过，本页讲的是它怎么用、哪里会出事。

创建它您只要把父对象传进构造函数，对象就挂进了对象树：

```cpp
QWidget window;                     // 父对象放在栈上，离开作用域自动析构
auto *button = new QPushButton("保存", &window);
auto *model  = new QStandardItemModel(&window);
// window 析构时 button 和 model 一起被删，一行 delete 都不用写
```

## 手动 delete 子对象，程序不会炸

您可能在别处听说过，按钮交给窗口管了，您再手动 delete 它一遍，窗口析构的时候会删它第二遍，程序就当场崩掉了。其实这件事在 Qt 里不会发生。QObject 析构的时候，会把自己从父对象的 children 列表里摘出去，摘除的动作在 setParent_helper 里做，它调的是 children.removeAt（qobject.cpp:1147–1148、qobject.cpp:2265），所以父对象手里已经没有它了，两种顺序您都可以写：

```cpp
delete button;   // 子对象死在前面，已经从 window 的 children 里摘掉
delete &window;  // 列表里没有 button 了，不会删第二遍
```

真正麻烦的是删掉之后留着的裸指针，button 还指向原来的地址，您再碰它，就是在用已经还给操作系统的内存，读成员的后果是未定义行为。QObject 本身就是普通的 C++ 对象，而 Qt 不为它设哨兵，删了之后指针就悬空了。想在这类对象死的时候收尾，您去连它的 destroyed() 信号（qobject.cpp:1041–1043），它发出的时候对象还在，槽里的代码还能安全地访问它自己。

## 父对象析构的时候，子对象按什么顺序死

QObject 的析构函数走的顺序是这样的。它清掉共享引用的记数（qobject.cpp:1028–1038），发出它的 destroyed()，断开自己身上的全部连接（qobject.cpp:1048–1137）。然后删除全部的子对象（qobject.cpp:1139–1140），最后把自己从父对象的列表里摘出去（qobject.cpp:1147–1148）。QPointer 的置空排在 destroyed() 以前，所以咱们在槽里看到的 QPointer 已经是空的了。

咱们再看 deleteChildren 的源码，它按列表的顺序逐个 delete（qobject.cpp:2213–2227），里面的一段注释写着不用 qDeleteAll，因为子对象的析构函数可能删掉自己的兄弟。创建得早的死得早，一个子对象要在析构里动兄弟的话，您要确认它排在了前面还是后面。

## deleteLater 把删除挪进事件循环

场景是您在槽里要删掉发信号的对象自己，直接 delete 的话，当前的调用栈还没走完，删了就崩。而 deleteLater() 不直接删对象，它投的是一个延迟删除的事件（qobject.cpp:2498–2499），事件里带着投递时事件循环的层数（qobject.cpp:2486–2494）。而事件循环收到它也不一定马上删，层数对得上的才删，对不上的就重新排队（qcoreapplication.cpp:1824–1838）。

由此您能推出三个边界。调用入口设了去重的标志，同一轮里您连投两次，生效的只有一次（qobject.cpp:2466–2469）。您还没进事件循环就调它，对象要等最外层的循环跑起来才删。而在没有事件循环的线程里调它的话，删除事件是永远轮不到处理的，对象就留着不动了。所以您要删的是短命的辅助对象时，确认它所在的线程跑着事件循环，或者干脆用栈的对象。

## QPointer：对象没了，它自己变空

QPointer 是给 QObject 用的观察指针，它只观察而不持有所有权，对象在别处被删了，它自己就变成空的，您不用写任何通知的代码。它的内部包着一个 QWeakPointer（qpointer.h:32–33），判空走的是 isNull()（qpointer.h:85–87）。

置空的机制咱们顺着源码走一遍。您把一个 QObject 赋给 QPointer 的时候，Qt 在对象上挂一份外部的记数数据（qsharedpointer.cpp:1528–1555）。对象析构的时候，析构函数把数据的 strongref 清零，好让全部弱引用都知道对象已经死了（qobject.cpp:1028–1038）。

它的典型去处是您手里生命周期不归您管的裸指针，网络请求的 reply、异步回调里捕获的窗口都是。访问之前您判一次空就行：

```cpp
QPointer<QNetworkReply> reply = mgr->get(request);
// reply 可能已经在别处被删了
if (reply) {
    reply->abort();
}
```

另有一个限制您要知道，QPointer 是不能升级成 QSharedPointer 的，因为它背后挂着的记数数据创建的时候 strongref 被设成 -1，表示的是对象不归共享指针管（qsharedpointer.cpp:331–335）。

## 一个对象别交给两套机制

您把同一个 QObject 交给 QSharedPointer 管，又给它指定了 parent，麻烦就来了。父对象析构的时候直接 delete 它，而 Qt 在析构里查到还有强引用，于是打出了一条警告，原文写的是程序畸形并且可能崩溃（qobject.cpp:1030–1034）：

```text
QObject: shared QObject was deleted directly. The program is malformed and may crash.
```

所以您给每个对象只安排一套机制，UI 控件的归属是对象树，程序里的共享数据归 QSharedPointer。回指共享对象的地方用配对的 QWeakPointer。用它的时候，咱们通过 toStrongRef() 或 lock() 临时提升成强引用，出处是 qsharedpointer_impl.h 的 707 到 709 行。提升的结果只在本轮使用，咱们不把它存成成员变量，因为两个对象互相持有强引用的话，最后就谁也等不到析构了。

## QScopedPointer 出局，std::unique_ptr 顶上

QScopedPointer 的赋值和构造，从 Qt 6.2 起就被标了废弃。提示写的是换用 std::unique_ptr，出处是 qscopedpointer.h 的 137 到 138 行。老代码里见到它您不必动手改，新代码您直接写 std::make_unique。名字的对应关系是 data() 就成了 get()，take() 就成了 release()，批量替换的时候别把别的类里的 data() 一起换掉。

## 跑一跑配套的工程

入门示例把对象树、QSharedPointer、QWeakPointer 和 QPointer 各演了一遍，运行起来您能看到每个对象创建和销毁的日志：

```bash
cmake -S src/examples/beginner/01-qtbase/06-memory-management-beginner -B build/06-memory-management-beginner
cmake --build build/06-memory-management-beginner
./build/06-memory-management-beginner/06-memory-management-beginner
```

对象树的演示里您会看到任务 A、B、C 依次创建，父对象析构之后它们又按同样的顺序销毁了。进阶示例加上的是引用计数的逐行追踪和循环引用的正反两版对比：

```bash
cmake -S src/examples/advanced/01-qtbase/06-memory-management-advanced -B build/06-memory-management-advanced
cmake --build build/06-memory-management-advanced
./build/06-memory-management-advanced/06-memory-management-advanced
```

咱们看进阶示例的输出，互相持有的两个 Node 在场景一里引用计数永远不归零，场景二换成了 QWeakPointer 回指，两个对象就都正常析构了。

## 另见

- [速查：内存管理](/cheatsheet/01-qtbase/06-memory-management)，对象树、deleteLater、QPointer 和智能指针的速查卡。
- [手册：QObject：对象树、Q_OBJECT 宏和属性系统](/beginner/01-qtbase/01-qobject-meta-system)，对象树和属性系统的机制。
- [手册：信号与槽](/beginner/01-qtbase/02-signal-slot)，连接的写法、线程和寿命。
- [教程：在栈、父对象和智能指针之间选择一种所有权安排](/gui/02-object-collaboration/02-stack-parent-smart-pointer)，三种安排各自的取舍。
- [教程：临时窗口的最后一次回调：QPointer 与延迟删除](/gui/02-object-collaboration/08-last-callback-after-delete)，QPointer 和 deleteLater 配合的实例。
- [教程：给工作对象安排 QThread，明确谁创建、谁结束、谁回收](/gui/16-interruptible-long-tasks/05-qthread-ownership)，跨线程的时候谁管对象。
- [源码分析：对象树与所有权源码拆解](/expert/01-qtbase/21-object-tree-ownership-expert)，析构链条的完整拆解。
- [文档：QObject（Qt 6）](https://doc.qt.io/qt-6/qobject.html)，[QPointer](https://doc.qt.io/qt-6/qpointer.html)，[QSharedPointer](https://doc.qt.io/qt-6/qsharedpointer.html)，[Object Trees & Ownership](https://doc.qt.io/qt-6/objecttrees.html)。
