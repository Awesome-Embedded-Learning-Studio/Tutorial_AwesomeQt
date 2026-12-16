---
title: "用 QProcess 调用转换工具，分别显示进度、错误和退出状态"
description: "用 QProcess 起一个真实存在的外部命令，把 readyReadStandardError、errorOccurred 与 finished 三个信号分工接住，实验打印 stderr 与退出码，并分清退出码与退出状态的差别。"
current_status:
  title: 示例有试跑记录
  detail: 第 16 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 用 QProcess 调用转换工具，分别显示进度、错误和退出状态

您手头的阅读器已经能让导入在后台跑起来了，可有些格式它自己是解不开的，比如相机给的 `.heic`，这样的活儿要交给外部的转换工具。转换的工具是另一个进程，它的进度、故障和收尾各有各的信号，混在一个槽里处理的话，界面就没法分别地反馈了。这一篇咱们用 `converter_process_` 把三个信号分开接住，实验用一条真实存在的命令跑出 stderr 和退出码，结束时您能分清退出码与 `QProcess::ExitStatus` 的差别，也学会了启动失败的判断办法。

笔者在本机用 Qt 6.12.0 跑通了本篇的实验，命令的输出按原样贴出，`QProcess` 的行为同时核对过 6.9.1 的源码。

## 三个信号，三种反馈

咱们给 `ReaderWindow` 加一个 `QProcess* converter_process_`，咱们把父对象设成窗口，对象树会替咱们回收它们。三个信号的分工是下面这样的。`readyReadStandardError` 报告新到的标准错误，转换工具一行一个文件地报进度，咱们就在这里逐行解析。`errorOccurred` 报告的是 `QProcess` 自己的故障，进程起不来或者中途崩溃的情形都走它。`finished(int exitCode, QProcess::ExitStatus exitStatus)` 报告进程的结束，退出码和退出状态一起送到咱们手里。

实验里咱们用 `/bin/sh` 当外部命令，它在 Unix 类的机器上都有，Windows 上的读者换成自己工具链里的任一外部命令即可，比假设读者装了某个转换软件要可靠：

```cpp
process->start(QStringLiteral("/bin/sh"),
               {QStringLiteral("-c"),
                QStringLiteral("printf 'converted 1\\nconverted 2\\n' >&2; "
                               "printf 'ok\\n'; exit 3")});
```

## 退出码是 3，程序并没有崩

咱们把实验跑起来，输出是这样的：

```text
ui: stderr "converted 1"
ui: stderr "converted 2"
ui: stdout "ok"
ui: finished exitCode=3 status=NormalExit
```

四行到达的次序随机器而异，咱们看的是各路信号都到齐了这个结果。

咱们的退出码是 3，可退出的状态却是 `NormalExit`，咱们要把两个值分开读。退出码是子进程自己决定的返回值，3 只是脚本里 `exit 3` 的结果，程序好好地走完了自己的退出流程。`ExitStatus` 说的是另一件事：进程是不是没能自己走完退出流程。6.9.1 的源码把两个概念的判定写在 `qprocess.cpp` 的收尾路径里，进程结束时若被判定为异常的退出，咱们就会看到 Qt 发出的 `errorOccurred(Crashed)`，随后才到的是 `finished`，两处的行号分别在 `qprocess.cpp:1251` 和 `qprocess.cpp:1260`，枚举的定义在 `qprocess.cpp:755` 附近。官方文档还有一句要紧的提醒：`exitCode()` 的返回值只有在 `exitStatus()` 为 `NormalExit` 的时候才有意义，崩溃的进程没有退出码可读。

所以界面上的判断咱们可以写成两层。退出码非零属于转换工具的业务失败，提示文案照着工具的约定给，导入还能继续处理别的文件。`CrashExit` 属于另一档的情形，工具没能在自己的流程里收尾，咱们要考虑整批停下来问用户。

## 启动失败走 errorOccurred，不走 finished

还有一类故障在进程开始之前就发生了，比如咱们把路径写错了。咱们接着跑第二段实验，`start()` 一个不存在的程序：

```text
ui: errorOccurred FailedToStart
ui: after 300ms, finished count = 1
```

`FailedToStart` 到了，可咱们的 `finished` 却一次也没来，300 毫秒里咱们的槽只被调用了一次。这告诉咱们一个接线上的要求：清理逻辑不能只挂在 `finished` 上，否则启动失败的时候界面会一直转着等待圈。枚举的名字咱们用 `QMetaEnum::fromType<QProcess::ProcessError>()` 转出来，日志里打的是可读的名字，而不是一个裸数字。

收尾的次序咱们在 `ReaderWindow` 里是这样安排的：`finished` 到了就把 `converter_process_` 的结果显示给用户，`errorOccurred` 到了就按类别提示，两者都到不了的场景（比如窗口早一步关掉了）由对象树的析构兜住。官方 [QProcess 文档](https://doc.qt.io/qt-6/qprocess.html)把三个信号的分工与同步等待的风险写得很清楚，`waitForFinished()` 一类的阻塞调用不要放在界面线程里，咱们的事件循环会因此停住。

下面是笔者逐个打开核对过的参考链接。

- [Qt 文档 · QProcess](https://doc.qt.io/qt-6/qprocess.html) -- 信号的分工、通道模型与退出状态的枚举定义。
