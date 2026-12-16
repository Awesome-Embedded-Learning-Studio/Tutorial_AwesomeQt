---
title: "取消导入以后，临时文件和迟到的通知归谁处理"
description: "在文件边界上安排取消的检查点，实验打印从请求到清理的完整次序，再让窗口用状态标志接住迟到的通知，还给下一次导入留一条干净的路。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 取消导入以后，临时文件和迟到的通知归谁处理

您在前几篇里已经认识了 `import_worker_` 的 `cancel_requested_`，也见过 `import_dialog_` 的取消按钮。按钮按下去只是一瞬间的事，真正的取消在咱们的设计里是一段过程：工作线程要跑完当前的检查点，半途的临时文件要有人收，界面还会收到取消之前就发出的通知。这一篇咱们把整条路径走完，结束时您手里有一个打印清理次序的实验，窗口侧也多了一个能接住迟到通知的写法。

片段在笔者机器的 Qt 6.12.0 下编译通过，输出来自这一版的实测，线程方面的论断另对到了 6.9.1 的源码行号。

## 检查点安排在文件边界上

取消请求得让工作的循环看得见才行，这是咱们检查点设计的头一条。检查点不能随处在文件的中间开一个。咱们把检查放在两个文件的间隙里，也就是循环的头上：每处理完一个文件，咱们回头看一眼 `cancel_requested_`，看到了就停下来。这样写进文件的每一份都是完整的，清理的时候咱们知道留下的都是半途的。取消请求本身的传递也有讲究，笔者在这里遇上过一次真实的现象：`requestCancellation()` 若按普通槽的方式排队调用，它会排进工作线程的事件队列。当时的队列正被 `run()` 的调用占着，请求要等到整个导入结束之后才有它被执行的机会。所以咱们让这个函数只写一个原子的标志，由主线程直接地调用它，不进任何的队列：

```cpp
void ImportWorker::requestCancellation()
{
    cancel_requested_.store(true);   // 原子标志，主线程可以直接调用
}
```

咱们运行侧的形状是下面这样的，检查、清理、收尾依次排开了：

```cpp
for (int i = 0; i < total; ++i) {
    if (cancel_requested_.load()) {
        removeTempFiles();        // 只删半途的临时文件
        emit finished(false);
        return;
    }
    processFile(i);
    emit progressChanged(i + 1, total);
}
```

## 清理的次序，实验打给您看

咱们的实验把次序打在标准错误上，咱们让工作线程准备三个临时文件，跑到中途的时候收到取消请求：

```text
worker: prepared 3 temp files
main: progress 1/6
main: progress 2/6
main: progress 3/6
worker: saw cancel at file 4/6
worker: removed 3 temp files
worker: late notice arriving
main: import canceled, later notices ignored
main: finished(ok=0)
main: ignored late progress 6/6
```

从输出里咱们能读出完整的次序：工作线程在文件的边界上看见了标志，删掉了自己留下的临时文件，然后才发出了 `finished(false)`。清理发生在通知之前的这一段，顺序是咱们自己写的代码排出来的，它的价值在于窗口收到 `finished(false)` 的时候，磁盘上的临时目录已经干净了。想核对结果的话，您可以在清理之后加一行 `QDir::count()` 的输出，目录里剩下的文件数是零。

## 迟到的通知，窗口用标志接住

取消之后还有两类的通知走在路上，咱们就一类一类地接。一类是取消请求之前发出的 `progressChanged`，它们已经排进了队列，窗口收到的时候导入其实已经停了，直接刷进度条的话就会把显示退回去。另一类是笔者在实验里故意安排的迟到通知，`finished(false)` 之后工作线程又补发了一条进度。窗口侧的对策是把状态放在自己的成员里：

```cpp
void ReaderWindow::handleImportProgress(int done, int total)
{
    if (import_canceled_)    // 迟到的通知，一律忽略（置位见下方 handleImportFinished）
        return;
    import_progress_->setValue(done);
}

void ReaderWindow::handleImportFinished(bool ok)
{
    if (!ok)
        import_canceled_ = true;
}
```

线程的收尾咱们沿用第 5 篇的接法，把 `import_worker_` 的 `finished(bool)` 用带接收者的四参数 connect 接到 `QThread::quit` 上，窗口的槽里就不必再手写 `quit()` 了。

`disconnect()` 也能达到类似的效果，可它把正常的进度通知一起断了，下一次导入还得由咱们接回来。标志是只挡过期通知的闸门，下一次导入开始的时候咱们把它复位，两种写法的取舍就在这里。取消的入口也有同样的讲究，还有一层接法咱们要点破：`import_dialog_` 的 `canceled` 若按默认的 AutoConnection 直接连到工作者身上的 `requestCancellation()`，信号要跨线程排进工作者的队列里，恰好掉进咱们前面躲开的那类接法，打不断正在跑着的 `run()`。所以咱们把它连到窗口自己的槽上，由窗口直接地调用标志，按钮按下去的瞬间标志就立了起来，工作循环在下一个文件的边界就能看见。至于下一次的导入本身，咱们让 `startImport()` 在起步的时候清一次临时目录，上一回若因崩溃留下了残留，这一回起步的时候就把它们带走了。

> 配图待制作：咱们把取消后的检查点、删除与两条信号的时刻标进同一张时序图（对照：正常完成时的时序）

下面是笔者逐个打开核对过的参考链接。

- [Qt 文档 · QThread](https://doc.qt.io/qt-6/qthread.html) -- 事件队列与 `quit()` 的行为，本篇排队现象的核对出处。
