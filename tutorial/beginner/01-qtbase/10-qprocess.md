---
title: "QProcess：启动外部程序、读输出和收尾"
description: "整条命令塞给 start() 为什么起不来，启动失败藏在哪个信号里，栈上的 QProcess 在函数结尾会怎么处置还在跑的子进程，waitForFinished 卡住的到底是界面还是管道，两条通道怎么分开读，两个进程怎么串成管道。行为对照 Qt 6.9.1 源码。"
classes:
  - QProcess
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QProcess：启动外部程序、读输出和收尾

QProcess 管的是您的程序和另一个程序的来往，您给它一个程序名，它就把那个程序当成子进程启动了，stdout、stderr 和 stdin 三条通道都接到了您的手里。如果您只是想点火而不管结果，用它的静态 `startDetached()` 就够了，往源码深处走的版本，笔者写在源码分析的 [QProcess 源码拆解](/expert/01-qtbase/10-qprocess-expert) 一篇里。

创建它咱们用一个转码的例子，程序名和参数咱们分开传，启动失败的信号咱们也接着：

```cpp
auto *proc = new QProcess(this);
connect(proc, &QProcess::errorOccurred,
        this, [](QProcess::ProcessError e) { /* 启动失败或中途出错走这里 */ });
connect(proc, &QProcess::finished,
        this, [](int code, QProcess::ExitStatus s) { /* 进程结束走这里 */ });
proc->start("ffmpeg", QStringList() << "-i" << "in.mov" << "out.mp4");
```

## 把整条命令塞给 start()，Qt 6 是不拆的

您在别的语言里习惯了 `start("git status")` 的写法，到了 QProcess 上它会报启动失败的。因为 `start()` 认定的头一个参数是程序的名字，参数是它后面的 `QStringList`（`qprocess.h:221`），名字里的空格不会被切开，Qt 找的就是一个叫 “git status” 的程序，您猜得到，它找不到了。

要是您想拆整条命令，Qt 6 给的接口是 `startCommand()`，它调的 `splitCommand()` 把字符串按空格切开，切出来的头一段当程序名，剩下的当参数（`qprocess.cpp:2288–2296`）。切的时候它认双引号，引号里的空格不切分，三个连续的双引号代表一个字面上的引号（`qprocess.cpp:2435–2472`）：

```cpp
proc->start("git", QStringList() << "status");        // 参数分开传，稳
proc->startCommand("git \"log message\"");            // 整串传入，由 Qt 拆碎
```

您两样都能用，不过咱们推荐头一种，因为参数列表是结构化的，它没有引号转义的问题。Windows 上个别程序不遵守标准的命令行规则，给它们留的后门是 `setNativeArguments()`，那是 Windows 独有的 API，Unix 上没有它的对应物。

## 启动失败要自己问，start() 是不吭声的

您把程序名写错了，`start()` 的返回值是 `void`，它不会用返回值告诉您什么。失败走的是 `errorOccurred` 信号，它带的错误码是 `FailedToStart`（`qprocess.h:255`、`qprocess.h:85–92`），程序名是空串的时候，走的也是同一个错误码（`qprocess.cpp:2219–2221`）。

信号是异步的，同步写法里您问的接口是 `waitForStarted()`，它返回启动了没有，默认的等待时限是 30 秒（`qprocess.h:222`）。因为不查启动结果的代码会对着一个不存在的进程等上一路，所以咱们建议您同步异步都写上检查：

```cpp
QProcess proc;
proc.start("git", QStringList() << "status");
if (!proc.waitForStarted(3000)) {
    qDebug() << proc.errorString();   // "The process failed to start"
}
```

您调 `errorString()`，它返回的是给人看的描述，进程不存在的时候，它就是启动失败的那句。

## QProcess 走出作用域，还在跑的子进程会被杀掉

您在一个普通函数里写了栈上的 QProcess，函数结束的时候它析构，而它的析构不是安静地放手。它的开头是检查进程还在不在跑，在跑的话就打一行警告，然后它把子进程 `kill()` 了，再调 `waitForFinished()` 等它咽了气（`qprocess.cpp:1322–1331`）。您的命令跑了一半，您的函数一返回，子进程就被砍了。

所以生命期您要跟着需求定。同步等结果的短命令，栈对象就够用了。异步跑的长命令，咱们把对象 `new` 出来挂到对象树上，父对象您写 `this`，结束的信号里再 `deleteLater()`。如果您想要的语义是“我退了你也退”，倒是能利用这个析构行为，不过它靠的是一行警告加一次强杀，清理的时机不在您的手里，您想要 orderly 的退出，还是您自己连 `finished` 信号来收尾。

## waitForFinished 卡的是您的界面，不是管道

`waitForFinished()` 是阻塞的，等的终点是进程结束或者超时，默认的时限是 30 秒，您传 -1 就是不限时的等（`qprocess.cpp:2082–2095`、`qprocess.h:225`）。它在 GUI 线程里跑的时候，事件循环停了，界面就冻住了，窗口拖不动也点不了。网上流传的一个说法是子进程的输出超过 64KB 就会把内核管道塞满，子进程就卡在了写上，您卡在等上，两边对峙成了死锁。咱们对着 6.9.1 的源码读下来，QProcess 自己不会让这件事发生：`waitForFinished()` 的私有人在等的同时一直轮询着读管道，读到数据就塞进自己的内存缓冲（`qprocess_unix.cpp:1253–1285`、`qprocess.cpp:1136–1141`），内核管道被它排空了，卡死的不是管道。真实的代价是内存，子进程写出了 1GB 而您一直不读，您的程序就涨了 1GB 的驻留。

所以大量输出的场景里，真正的麻烦从死锁换成了内存，而答案还是同一个，您连上 `readyReadStandardOutput` 信号及时取走数据。`waitForFinished()` 咱们留给非 GUI 线程或者控制台程序用，GUI 线程里它就是界面的冻结按钮。

## stdout 和 stderr 是两条独立的通道

`readAllStandardOutput()` 和 `readAllStandardError()` 读的是两个通道，默认的模式就是分离的 `SeparateChannels`（`qprocess_p.h:298`）。两个函数返回的是 `QByteArray`，输出里有二进制的时候字符串转换会烂掉，文本输出您用 `QString::fromUtf8()` 转过去。

有个细节咱们提醒您，`MergedChannels` 模式下 `readAllStandardError()` 是不干活的，它发一行警告就返回了空（`qprocess.cpp:2158–2172`），因为合并之后 stderr 已经并进了 stdout，Unix 上的实现，就是把 STDOUT 再 dup2 了一份到 STDERR 上（`qprocess_unix.cpp:583–599`）。您要从合并流里读，读的是 `readAllStandardOutput()`。

## 给子进程喂 stdin，喂完要关写通道

子进程读标准输入的场景，比如您用 grep 过滤一段文本，您用 `write()` 往里送字节，送完了调 `closeWriteChannel()`，它把 stdin 通道关上了，子进程读到 EOF 才知道输入完了（`qprocess.cpp:1455–1459`）：

```cpp
QProcess proc;
proc.start("grep", QStringList() << "Qt");
proc.write("Qt6 rocks\nhello\n");
proc.closeWriteChannel();
proc.waitForFinished();
qDebug() << QString::fromUtf8(proc.readAllStandardOutput());
```

要是您不关写通道，grep 读了按行到 EOF 才出结果的程序就一直等着，您也等着它，两边就都停在了那里。这个关闭只关了 stdin，stdout 和 stderr 的读通道不受它影响。

## 两个进程串成一条管道

您想把一个程序的输出接给另一个程序的输入，shell 里竖一条线的事，到了 QProcess 里就是 `setStandardOutputProcess()`，它把源进程的 stdout 通道接到目标进程的 stdin 通道上（`qprocess.cpp:1567–1572`）：

```cpp
QProcess ls, grep;
ls.setStandardOutputProcess(&grep);
ls.start("ls", QStringList() << "/tmp");
grep.start("grep", QStringList() << ".txt");
grep.waitForFinished(-1);
qDebug() << QString::fromUtf8(grep.readAllStandardOutput());
```

等待的时候咱们等的是链的末端，`grep.waitForFinished()` 返回了，末端出了结果，头上的 ls 也就喂完了。这里的管道是操作系统层面的直连，数据不过您的程序的手，您中途想改内容的话，您就得起两个分开的进程，自己当了那个中转。

## startDetached 起一个不要您管的进程

`QProcess::startDetached("程序", 参数)` 起了进程就脱离，返回值只回答您起没起来，起成的进程和您的 QProcess 断开关系，您读不到它的输出，也收不到它的信号（`qprocess.cpp:2650–2660`）。Unix 上它像守护进程一样跑在自己的会话里，您的程序退出了它也不受影响（`qprocess.cpp:2307–2308`）。打开浏览器、调起编辑器这类点火就不管的场合，是它的地盘。

成员版本的 `startDetached()` 也存在（`qprocess.cpp:2346–2357`），它用您在对象上设好的程序、参数和工作目录起进程，起完了它同样脱离。脱离之后能带过去的设置只剩少数几个 setter，您把工作目录和环境变量设好了，起完就改不了了。

## terminate 和 kill，一个讲道理一个不讲

收不走的子进程要您动手，而两个函数的差别在信号上。Unix 上 `terminate()` 发的是 SIGTERM，程序收到它可以收拾了再退，`kill()` 发的是 SIGKILL，内核直接把它收走了，没有商量的余地（`qprocess_unix.cpp:1121–1134`）。所以顺序咱们建议 terminate 起手，超时了再 kill，给子进程一个保存现场的机会。它们在 Windows 上的行为完全是另一套，terminate 对控制台程序基本无效的缘由，咱们在源码分析那篇里拆过，链接在页尾的另见里。

## 跑一跑配套的工程

咱们入门示例跑的是一个控制台程序，它用五个函数各演示了一处：您同步跑 `echo`，异步跑 `sleep` 收实时的输出，咱们再分离启动一个文件管理器，设好了环境变量跑 `sh -c`，末了给 grep 喂 stdin 再关通道：

```bash
cmake -S src/examples/beginner/01-qtbase/10-qprocess-beginner -B build/10-qprocess-beginner
cmake --build build/10-qprocess-beginner
./build/10-qprocess-beginner/10-qprocess-beginner
```

您跑完它自己退出。输出里的示例一打印 echo 的一行和退出码 0，示例二两秒后打印异步的结束信息，示例四打印 `MY_CUSTOM_VAR` 的值，示例五打印 grep 挑出的两行 Hello。分离启动的示例会在您的桌面开一个文件窗口，没有图形环境的机器上它报启动失败，正好是 `startDetached()` 返回 false 的样子。

咱们进阶示例演示的是 `MergedChannels` 和 `SeparateChannels` 的对比、信号驱动的异步读取、`setStandardOutputProcess()` 串管道、崩溃检测和 terminate 加 kill 的两阶段超时：

```bash
cmake -S src/examples/advanced/01-qtbase/10-qprocess-advanced -B build/10-qprocess-advanced
cmake --build build/10-qprocess-advanced
./build/10-qprocess-advanced/10-qprocess-advanced
```

您跑它，四个演示依次打印各自的小节，合并模式下 stderr 的行混在 `readAllStandardOutput()` 的结果里，分离模式下两路是分开的，崩溃检测的演示对照了正常退出和 `CrashExit`。

## 另见

- [速查：QProcess](/cheatsheet/01-qtbase/10-qprocess)，启动、读通道和收尾的速查卡。
- [源码分析：QProcess 源码拆解](/expert/01-qtbase/10-qprocess-expert)，从 vforkfd 到 Windows 退出码判定的完整拆解。
- [教程：用 QProcess 调用转换工具，分别显示进度、错误和退出状态](/gui/16-interruptible-long-tasks/11-qprocess-converter)，三个信号的分工和退出码的判断。
- [教程：用户关窗时仍有任务在运行，怎样安排退出顺序](/gui/16-interruptible-long-tasks/12-shutdown-with-running-tasks)，退出路径上怎么安置还在跑的子进程。
- [文档：QProcess（Qt 6）](https://doc.qt.io/qt-6/qprocess.html)，[QProcessEnvironment](https://doc.qt.io/qt-6/qprocessenvironment.html)，[QIODevice](https://doc.qt.io/qt-6/qiodevice.html)。
