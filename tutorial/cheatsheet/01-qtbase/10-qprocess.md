---
title: "QProcess 速查"
description: "QProcess 怎么启动外部程序、怎么读两条通道、怎么收 stdout 喂 stdin、怎么串管道和分离启动，笔者按用法逐个讲。"
classes:
  - QProcess
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QProcess 速查

QProcess 是您启动外部程序的那个类，您把程序名和参数列表传给 `start()`，stdout、stderr 和 stdin 三条通道就都在您的手里了。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，笔者都放在手册页里了，本页您只看怎么用。

## 创建，连同启动失败的检查

创建的时候把父对象传进去，它就归对象树管了。`start()` 的返回值是 `void`，启动失败您从 `errorOccurred` 信号或者 `waitForStarted()` 的返回值里问：

```cpp
#include <QProcess>

auto *proc = new QProcess(this);
connect(proc, &QProcess::errorOccurred, this, [](QProcess::ProcessError e) {
    qDebug() << "进程出错:" << e;
});
connect(proc, &QProcess::finished, this,
        [](int code, QProcess::ExitStatus s) { /* 正常结束走这里 */ });
proc->start("ffmpeg", QStringList() << "-i" << "in.mov" << "out.mp4");
```

同步写法里您用 `waitForStarted()` 问启动了没有，默认的等待时限是 30 秒，启动失败的时候，`errorString()` 给您一句能看的原因。

## 整串命令：startCommand

`start()` 认的是程序名加参数列表，您手里只有一条整串命令的时候，`startCommand()` 替您切开，双引号括起来的部分不按空格拆：

```cpp
proc->startCommand("git \"log message\"");
```

它切完的头一段当程序名，剩下的当参数，效果和您手动传 `start(program, args)` 是一样的。

## 读输出：两条通道和 waitForFinished

stdout 和 stderr 默认是两条独立的通道，`readAllStandardOutput()` 和 `readAllStandardError()` 各读各的，返回的都是 `QByteArray`，文本您自己转：

```cpp
QProcess proc;
proc.start("ls", QStringList() << "-la");
proc.waitForFinished();
QString out = QString::fromUtf8(proc.readAllStandardOutput());
```

`waitForFinished()` 是阻塞的，进程结束了它才返回，默认的时限是 30 秒，您传 -1 就是不限时。它卡住的是您的事件循环，GUI 线程里的界面会冻结，长时间或者大输出的命令您改用下面的信号驱动写法。

## 异步读：readyRead 信号加 finished

进程在跑的时候一有新输出，您就听见 `readyReadStandardOutput` 和 `readyReadStandardError` 响一次，您在槽里把数据取走，结束的信号咱们连的是 `finished(int exitCode, QProcess::ExitStatus exitStatus)`：

```cpp
connect(proc, &QProcess::readyReadStandardOutput, this, [=] {
    qDebug() << QString::fromUtf8(proc->readAllStandardOutput());
});
connect(proc, &QProcess::finished, this,
        [=](int code, QProcess::ExitStatus s) { proc->deleteLater(); });
proc->start("sleep", QStringList() << "2");
```

异步跑的进程对象您得让它活着到进程结束，父对象加 `deleteLater()` 就是干这个的。

## 喂 stdin：write 和 closeWriteChannel

子进程读标准输入的时候，您用 `write()` 送字节，送完了您调 `closeWriteChannel()` 关掉写通道，子进程读到了 EOF 才会收工：

```cpp
proc.start("grep", QStringList() << "Qt");
proc.write("Qt6 rocks\nhello\n");
proc.closeWriteChannel();
```

不关写通道的话，按行等到 EOF 才出结果的程序就一直不出结果，您也别想等到 `finished`。

## 串管道：setStandardOutputProcess

您把源进程的 stdout 接给目标进程的 stdin，两个进程就串成了一条 shell 式的管道，数据是在系统层面直连的，不过您的程序的手：

```cpp
QProcess ls, grep;
ls.setStandardOutputProcess(&grep);
ls.start("ls", QStringList() << "/tmp");
grep.start("grep", QStringList() << ".txt");
grep.waitForFinished(-1);
```

等的时候您等链的末端就够了，末端出了结果，头上的进程也就喂完了。

## 分离启动：startDetached

只要点火不要回音的场合，静态的 `QProcess::startDetached("程序", 参数)` 起了进程就脱离，返回值只回答您起没起来，它的输出和信号您都拿不到：

```cpp
bool ok = QProcess::startDetached("xdg-open", QStringList() << "/tmp");
```

起成的进程是独立的，您的程序退出它也不受影响，您拿它调浏览器和编辑器这类点火就不管的活正合适。

## 工作目录和环境变量

`setWorkingDirectory()` 定的是子进程在哪个目录里跑，环境变量您从系统环境拿一份出来改，您再拿 `setProcessEnvironment()` 整份设回去：

```cpp
QProcessEnvironment env = QProcessEnvironment::systemEnvironment();
env.insert("MY_VAR", "hello");
proc.setProcessEnvironment(env);
proc.setWorkingDirectory("/tmp");
proc.start("sh", QStringList() << "-c" << "echo $MY_VAR");
```

`setProcessEnvironment()` 做的是整份替换，增量补它是不做的，所以咱们从 `systemEnvironment()` 起手再往里加。

## 常用函数速览

| 函数 | 干什么 |
| --- | --- |
| `start(program, args)` | 启动子进程，参数分开传 |
| `startCommand(command)` | 把整串命令切开再启动 |
| `waitForStarted()` / `waitForFinished()` | 阻塞着等启动和结束，默认等 30 秒 |
| `readAllStandardOutput()` / `readAllStandardError()` | 一次读空一条通道 |
| `write()` / `closeWriteChannel()` | 给子进程喂 stdin，喂完关写通道 |
| `setStandardOutputProcess()` | 把两个进程串成管道 |
| `startDetached()` | 起一个脱离管理的进程 |
| `terminate()` / `kill()` | Unix 上发 SIGTERM 和 SIGKILL |
| `exitCode()` / `exitStatus()` | 读退出码和退出状态 |

## 另见

- [手册：QProcess](/beginner/01-qtbase/10-qprocess)，整串命令为什么不拆、启动失败藏在哪、waitForFinished 卡的是界面还是管道。
- [源码分析：QProcess 源码拆解](/expert/01-qtbase/10-qprocess-expert)，从 vforkfd 到 Windows 退出码判定的完整拆解。
- [教程：用 QProcess 调用转换工具，分别显示进度、错误和退出状态](/gui/16-interruptible-long-tasks/11-qprocess-converter)，三个信号的分工和退出码的判断。
- [文档：QProcess（Qt 6）](https://doc.qt.io/qt-6/qprocess.html)，[QProcessEnvironment](https://doc.qt.io/qt-6/qprocessenvironment.html)。
