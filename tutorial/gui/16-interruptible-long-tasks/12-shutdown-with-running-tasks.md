---
title: "用户关窗时仍有任务在运行，怎样安排退出顺序"
description: "在关闭窗口的路径上安排请求取消、退出事件循环与限时等待，实验走完三种退出顺序并打印各自的现场，再看一眼线程没停就销毁 QThread 的真实代价。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 用户关窗时仍有任务在运行，怎样安排退出顺序

您走到第十六卷的这一篇时，`import_thread_` 里可能正跑着咱们的导入，`converter_process_` 可能还没有退出的迹象，而用户已经点上了窗口的关闭按钮。关闭是一条不能拖延的路径，顺序排错了的话，轻则会留下半份的临时文件，重则程序就当场中止了。这一篇咱们把退出的顺序安排清楚：请求取消、退出事件循环、限时等待、再关窗，结束时您会拿到一个走过三种退出路径的实验，也亲眼见到线程没停就销毁 `QThread` 的代价。

本篇实验在笔者机器的 Qt 6.12.0 上运行，三个场景的输出都按原样贴出，析构防护的论断另对到了 6.9.1 的 `qthread.cpp`。

## 关窗的顺序是排出来的，不是猜的

咱们把关闭的动作写成一个固定的次序，每一步都有它的道理。请求取消要排在最前面的位置上，而且走的是直接调用，上一篇刚说过其中的道理，排队调用会排在忙着的 `run()` 后面。`thread.quit()` 排在第二步的位置上，它只是让事件循环退出的请求生效。循环本身还堵在 `run()` 的调用里，等工作循环看见了取消标志并返回之后，退出才真正地发生。`thread.wait(超时)` 排在第三步的位置上，它等的是线程整体的结束而不是某一个槽的返回，超时的时间给个一两秒，等到了咱们就放心关窗，没等到的话就把窗口留住。

```cpp
void ReaderWindow::closeEvent(QCloseEvent* event)
{
    import_worker_->requestCancellation();   // 直接调用，不排队
    import_thread_.quit();
    if (import_thread_.wait(1000)) {
        event->accept();                     // 线程结束了，放行
    } else {
        event->ignore();                     // 暂时留住窗口
        statusBar()->showMessage(QStringLiteral("正在结束后台任务…"));
    }
}
```

留住窗口之后咱们还有一条收尾的路：把 `import_thread_` 的 `finished` 信号接到一个重发关闭的槽上，线程真正结束的时候窗口再自己关一次。用户看到的状态栏文字与随后自动关闭的窗口，比一个冻结的界面要友好得多了。

## 三种退出路径的实验

咱们的实验安排了三个场景，分别是听话的工作线程、不理会取消的工作线程，以及咱们完全不等就销毁 `QThread` 的写法。前两个场景的输出是这样的：

```text
closeEvent: request cancel, then quit the event loop
polite worker: stopped at round 5/20
closeEvent: wait(1000ms) returned true, window can close
--- second scenario ---
stubborn worker: cancel requested, run() keeps looping
closeEvent: wait(300ms) timed out, keep window and show waiting text
closeEvent: waiting without limit
stubborn worker: finished ignoring cancel
closeEvent: thread finished, only now safe to destroy the QThread
```

听话的线程在检查点上停了下来，等待一次就通过了，窗口也顺利地关闭了。不理会取消的线程让 300 毫秒的等待超了时，窗口按咱们的安排留了下来，随后那次不限时的等待等到了线程的结束，销毁 `QThread` 的时机被咱们排在了它后面。要说清楚的是，实验是控制台的程序，咱们的主线程在这里等得起。真实的窗口里这一步要换成 `finished` 信号重发关闭的路线，不限时的 `wait()` 会把界面一起冻住的。等待的判据写在 `wait()` 的文档里：到了期限还没结束就返回 false，这就是咱们判断该不该关窗的依据（6.9.1 的 `QThread::wait` 落在 `qthread.cpp:950`）。

## 线程没停就销毁，后果是什么

第三个场景是最坏的写法：请求了取消却不等待，直接让 `QThread` 出了作用域。6.9.1 的源码在销毁的路径上放了最重的一道防线，线程还在运行的时候，`~QThread` 的路径会走到 `qFatal` 的调用去防住它。咱们查到的消息是 “QThread: Destroyed while thread … is still running”，读出来就是线程还活着就被销毁了。

它的落点在 6.9.1 源码的 `qthread.cpp:463`。咱们本机的 6.12.0 跑这一段时程序当场中止了，进程收到的是中止信号，后面的输出一行也没有。

这道防线只救得了调试阶段的咱们，发布出来的程序同样会中止，只是用户看到的少了消息而已。所以销毁的资格咱们要靠前两步挣来才拿得到：取消请求发出去了，事件循环退出了，`wait()` 返回了 true，这三样凑齐了，`QThread` 的析构才是安全的。`converter_process_` 那边的情况轻一些，`QProcess` 的析构会把还活着的进程终止掉。转换在半途被打断之后会留下什么样的现场，咱们手里没有实验的直证，只能推测它同样需要上一篇那套清理的安排。

> 配图待制作：咱们把关窗退出的三条路径与等待、中止的分岔画成流程图（对照：无等待直接析构的路径）

## 卷收束

从第 1 篇窗口里走动的钟开始，到这一篇排好的退出顺序为止，咱们把一个长任务从生到死的路径走完了：它阻塞界面时咱们看见了，搬进线程时咱们安排了所有权，传结果时咱们数过复制的成本，取消时咱们清理了现场，最后连用户不等它跑完就关窗的路也铺平了。这些安排拼在一起的时候，就是阅读器工程里 `import_thread_`、`import_worker_`、`import_progress_` 与 `converter_process_` 各就各位的由来。目录里排在下一卷的是《组织会不断变化的应用》，咱们在那里换一个视角，看应用长年累月的变化里结构怎样跟着长。

下面是笔者逐个打开核对过的参考链接。

- [Qt 文档 · QThread](https://doc.qt.io/qt-6/qthread.html) -- `wait()` 的期限语义与析构的警告，本篇退出顺序的核对出处。
