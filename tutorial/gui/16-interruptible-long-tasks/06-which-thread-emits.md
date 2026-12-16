---
title: "从哪个线程发出信号，槽又在哪个线程执行"
description: "咱们把导入工作者挪进工作线程后发信号，在发射处和槽里都打印线程 id，看 AutoConnection 怎么判、队列连接怎么等事件循环腾手、自定义参数怎么才能排队。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 从哪个线程发出信号，槽又在哪个线程执行

上一篇咱们把 `import_worker_` 挪进了 `import_thread_`，它发出去的信号就不再是从主线程来的了。这一篇咱们把问题问到底，看信号究竟是从哪个线程发出的，又看槽究竟是落到了哪个线程去执行，咱们在发射处和槽里都装上打印线程 id 的仪器，咱们把这些答案亲手对出来。您读完之后，`AutoConnection` 的判定规则您能背得出来，队列连接为什么非要事件循环腾手您也亲眼见过，跨线程传自定义参数的门道您也摸清了。事件循环被占住时事件怎么排队，咱们在[事件循环与耗时操作那一篇](/gui/02-object-collaboration/04-event-loop-and-long-task)量过，这一篇咱们把同样的现象放到跨线程的信号上再看一遍。

行为核对咱们用的基线是 Qt 6.9.1 的源码和文档，片段笔者在 Qt 6.12.0 的 Linux 环境里编译并运行过，跑的平台是 offscreen，输出是原样贴的。

## 发射不挑线程，执行才看接收者

咱们摆正一个容易含混的说法。`emit` 写在哪个线程的代码里，信号也就是从那个线程发出来的，咱们的 `ImportWorker` 挪进了工作线程，它的 `run()` 在工作线程里执行，里面的 `emit` 就都在工作线程上发生。槽落在哪就是另一件事了，Qt 在连接里替咱们决定。

```text
emit run        in thread 0x7d5635bff6c0
slot  progress  in thread 0x7d56398d8580
```

这两行是咱们实验里的摘录，发射和执行各占了一个 id，发射落在了线程一上，槽却跑在了线程二上。两头之间的桥就是连接类型，咱们没有指定类型，用的是默认值 `AutoConnection`。

## AutoConnection 怎么判

`AutoConnection` 不是连接那一刻就定死的，它是每次发射的时候现判的。判据写在源码的 `QMetaObject::activate()` 里，6.9.1 的源码在 qobject.cpp:4090 到 4104 附近：发射的时候，Qt 拿当前线程的 id 去比接收者的线程 id，接收者的线程 id 就是它的线程亲和性，上一篇咱们用 `moveToThread()` 改的也正是它。两边要是同一个线程的话，Qt 就按 `DirectConnection` 的路子立刻调用槽，两边要是不同的线程，就转 `queued_activate()` 的路（qobject.cpp:3959 起），把信号打包成事件投进接收者线程的队列，槽改天由接收者的事件循环来执行。咱们上一篇连接时写的那个接收者 `receiver` 住在主线程，所以每一发都判成了队列投递。

## 队列连接要事件循环腾手

队列投递有个绕不开的条件，槽的执行要等接收者的事件循环把事件取出来。咱们在实验里故意让主线程忙等了一秒半，把队列里的积压看得清清楚楚：

```text
main thread = 0x7d56398d8580
main busy loop begins at 0 ms
emit  run        in thread 0x7d5635bff6c0
main busy loop ends   at 1500 ms
slot  progress   in thread 0x7d56398d8580 at 1500 ms (1/3)
slot  result(3)  in thread 0x7d56398d8580 at 1500 ms
slot  result(5)  in thread 0x7d56398d8580 at 1500 ms
slot  finished   in thread 0x7d56398d8580 at 1500 ms (ok = 1)
```

咱们逐行读。工作线程在 200 毫秒的时候就发了 `progressChanged`，那时咱们的主线程正闷头忙等，事件躺在队列里动不了。咱们的主线程一腾出手，忙等一收了尾，攒下的四条槽就一口气全执行了，时间戳都挤在了 1500 毫秒上。id 咱们再对一遍，发射的 id 全部出自工作线程，执行的 id 全部落在了主线程，判定规则跟源码写的一句不差。您自己工程里要是发现跨线程的槽迟迟不来，就去想想接收者的事件循环是不是被谁占住了，答案多半就藏在了那里。

## 自定义参数要能被排队

队列投递替咱们把参数从发射线程搬到接收线程，搬的时候要复制参数，复制就得认得参数的类型。规则咱们照 6.9.1 的源码说。第一次排队投递的时候，每个参数类型都得能解出一个有效的 `QMetaType`，出处是 qobject.cpp 的 `queuedConnectionTypes()`，行号在 qobject.cpp:76 起的地方。解不出来的话，Qt 就发一条 Cannot queue arguments 的警告，出处写的是 qobject.cpp:92。而且这发信号就静默作废了，槽就永远不会执行了。

咱们在 Qt 6.12.0 上试的情形是这样的：`ImportResult` 这个自定义结构体定义在头文件里，`Q_DECLARE_METATYPE` 咱们连写都没写，跨线程的信号照样送达了，槽里拿到的数值分毫不差。原因是 Qt 6 的连接在新式写法下，编译那一刻就握着类型的元信息，排队时就不用再按名字查了。咱们的建议是这样，类型定义在本工程的头文件里、连接用的又是函数指针写法，您就不用额外注册，照常发就是了。类型要是隔着模块的边界，走的是字符串版的 `SIGNAL/SLOT` 连接，或者要在 QML 一类的动态场景里用，就按上一段的口径补上 `Q_DECLARE_METATYPE` 和 `qRegisterMetaType()`，把类型的名字也交给元类型系统备着，排队的时候才查得到。这一段咱们不指望您背下来，只希望参数送不到的时候，您手里多一条现成的排查路。

## 官方文档参考

线程 id 的打印是咱们实验装的仪器，机制说明笔者按 Qt 6.9.1 的源码（qobject.cpp）核对过，行号咱们都写在正文里，代码笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。下列文档笔者都打开读过：

- [Qt 文档 · Qt::ConnectionType](https://doc.qt.io/qt-6/qt.html#ConnectionType-enum)：`AutoConnection`、`QueuedConnection` 各类型的语义。
- [Qt 文档 · QMetaType](https://doc.qt.io/qt-6/qmetatype.html)：`qRegisterMetaType()` 与排队信号槽对类型的要求。
- [Qt 文档 · QThread](https://doc.qt.io/qt-6/qthread.html)：`started()` 跨线程投递可能滞后的说明。
