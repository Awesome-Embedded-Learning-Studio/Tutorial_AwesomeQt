---
title: "没有人操作窗口的时候，程序在做什么"
description: "没有输入的时候，GUI 程序到底在忙什么：用普通 C++ 的小实验分清排队执行与真正的等待，再看事件循环怎么在没事可做时睡下、被唤醒后接着跑。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 7 节
  variant: published
---

# 没有人操作窗口的时候，程序在做什么

上一篇[程序为什么不再按咱们预想的顺序执行](/gui/00-gui-bootstrap/06-event-driven)里，加法窗口把算结果的时机交给了用户。现在换个时刻看它：把光标放在了那里，起身喝了半杯水。这半分钟里程序在做什么？它的循环会不会在空圈里不停问“有人点了吗”，还是能真的歇着？

## 给动作排一张时间表

咱们拿一段不碰窗口系统的普通程序给三个动作排一张时间表：队列里放三个按毫秒标好的动作，程序从队首逐个取了出来打印。

```cpp
#include <chrono>
#include <deque>
#include <iostream>
#include <string>
#include <thread>

struct Pending
{
    int due_ms;
    std::string what;
};

int main()
{
    std::deque<Pending> queue{{0, "点击“加一”"}, {400, "输入 2"}, {900, "松开鼠标"}};
    using clock = std::chrono::steady_clock;
    const clock::time_point start = clock::now();

    while (!queue.empty()) {
        Pending item = queue.front();
        queue.pop_front();
        std::this_thread::sleep_until(start + std::chrono::milliseconds(item.due_ms));
        std::cout << item.due_ms << " ms: " << item.what << '\n';
    }
    std::cout << "队列空了，循环停下来\n";
}
```

咱们把它编译运行了以后，终端里出现三行带时刻的输出，最后一行是结束的提示：

```text
0 ms: 点击“加一”
400 ms: 输入 2
900 ms: 松开鼠标
队列空了，循环停下来
```

这段小程序的代码里，三个时刻是提前写好的，队列也是自己填的。它按时取出了每一条，把时刻和文字打印出来了。这里没有登记处理函数的代码，也没有按事件类型挑代码的动作。给事件挑处理函数是下一篇的事。下一节咱们换一段程序，看操作系统让线程真正等起来的方法。

## 真实事件循环没有预排的剧本

真实的事件循环没有提前排好的日程，您可以拿下面的结构对照它。它不按 0、400、900 的顺序扮演用户。它每转一圈就查看有没有已经到达的消息，有了就取一条去分派。没有的话，就进入一次等待的状态，睡着的是这个线程。系统叫醒它的时候再开始下一轮。

```text
while (is_active) {
    while (!event_queue_is_empty)
        dispatch_next_event();
    wait_for_more_events();
}
```

这段示意把事件循环写成了两层。内层把排队的事件一个个分派出去，外层在没有事件的时候调用 `wait_for_more_events()`。Qt Wiki 的说明把这个等待称作阻塞式等待。它的意思是，等待的动作会一直持续到下一次事件的到来。这期间没有占着 CPU 空转的循环。这段示意是社区文档对概念结构的概括，没有对应某个版本的官方源码。咱们只借它认路。

Qt 6.9 的 [QEventLoop 文档](https://doc.qt.io/qt-6.9/qeventloop.html)把 `exec()` 描述成进入事件循环并等待退出请求，`processEvents()` 则去处理排队中的事件。等 Qt 进场以后您可以再看这些 API 的名字，这里认住循环的结构就够了。

## 用 poll 看一次真实的等待

您若在 Linux 或类 Unix 系统上写 C++ 程序，可以把一个文件描述符和这次等待的时限一起交给内核。文件描述符是内核给打开的文件、管道或终端编的号，0 号通常就是标准输入的编号。下面的程序用一个 `pollfd` 结构调用 poll：字段 0 选的是标准输入，POLLIN 表示想等它可读的意思，最后的 revents 由内核填回结果。

```cpp
#include <poll.h>
#include <cstdio>
#include <iostream>

int main()
{
    pollfd input{0, POLLIN, 0};
    std::cout << "等三秒。\n";
    int ready = poll(&input, 1, 3000);
    if (ready == 0) {
        std::cout << "三秒到了，没有人操作\n";
    } else if (ready < 0) {
        std::perror("poll");
        return 1;
    } else if (input.revents & POLLIN) {
        std::cout << "标准输入可读了\n";
    } else if (input.revents & (POLLHUP | POLLERR | POLLNVAL)) {
        std::cout << "标准输入关闭或出错了\n";
        return 1;
    } else {
        std::cout << "标准输入有事件，但不是可读数据\n";
        return 1;
    }
}
```

这段程序还检查了 revents。您可以对着代码看：poll 返回的正数并不等于标准输入可读，只有 POLLIN 置位的那一刻才算可读，POLLHUP、POLLERR、POLLNVAL 则走单独处理的分支。

咱们把它编译出来就可以直接运行 `./wait`。不按键的时候，三秒后它打印超时的提示。按 Enter 的时候，它会提前说标准输入可读了。

```bash
g++ -std=c++17 wait.cpp -o wait
./wait
```

您要稳定地量出超时，可以用 bash 的进程替换：

```bash
time ./wait < <(sleep 5)
```

`<(...)` 是 bash 的进程替换，它让 `sleep 5` 的输出接到一个管道，作为 `./wait` 的标准输入。这根管道的关闭要等五秒之后。这期间的终端按键也到不了 wait。管道正常保持打开、调用也没有被信号打断的时候，poll 的超时会在三秒后返回。系统调用被没有重启系统调用的信号中断时，poll 的返回值是 -1，errno 的值被设为 EINTR。上面 ready < 0 的分支会报错退出。您可以使用上面的命令写法，不过它只适用于 bash。

笔者在 Linux 机器上看到，bash 的 time 报出 real 3.005、user 0.002、sys 0.000。实际过了三秒，CPU 只忙了约两毫秒。要观察等待时的进程状态，请在 `./wait` 还在等的那三秒里从另一个终端运行 `ps -o pid,stat,comm -C wait`。另一个终端里看到的 STAT 列是 S。等 time 打印完了、进程退出了以后，ps 就查不到它了。

不调用 poll 的话，您可以用一个 while 循环盯着钟表走到三秒，CPU 的用户态时间就会接近三秒。要让 CPU 真的空下来，得用把睡眠交给内核的做法。那个转不完的 while 循环只会让它一直忙着。

poll 属于类 Unix 系统通用的 POSIX 接口。POSIX 是这一路系统共用的一套接口标准。您若换到 Windows，桌面程序会用 Win32（Windows 提供给应用的一套接口）的消息机制，而不用 poll。接收消息的那一步常常是 GetMessage。微软的 [GetMessage 文档](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getmessage)说，GetMessage 会一直阻塞到有消息被投递进来的时候才返回。macOS 和别的系统也各有自己的等待接口，不过挂起线程、等事件再醒来的分工差不多。

## 循环什么时候醒来

即使您不动窗口，定时器到点、窗口系统要求重绘、别的程序送来消息，都可能成为把循环叫醒的原因。加法窗口启动以后也要靠这个循环收到画面和点击的消息。

您可以把循环的一圈分成几步：取一件事件、交给处理函数、再回来等下一件。处理函数返回的时刻决定循环什么时候能取下一件。如果处理函数忙了三秒，这三秒里它就回不到等待的地方，新来的事件只能在队列里排着。后面第 11 节讲的是[为什么程序一忙起来就点不动了](/gui/00-gui-bootstrap/11-busy-window)。那里接着聊的就是这件事。

循环就在创建窗口的那个线程里。Qt 的文档把这样的线程称作主线程。您不要把循环想成另外一条线程。人不动窗口的时候，睡下的就是它。

## 参考资料

- Qt Wiki, [Threads Events QObjects](https://wiki.qt.io/Threads_Events_QObjects)：事件循环的示意循环，以及“wait_for_more_events()”的“阻塞、不忙等”说法。它是社区 wiki，不是 Qt 官方 API 文档，也不是某个版本的源码。
- Qt 文档 · QEventLoop：`exec()` 进入事件循环、`processEvents()` 处理排队中的事件，核对的是 Qt 6.9 系列文档。
- Microsoft Learn · GetMessage function：Windows 桌面上，GetMessage 阻塞到有消息投递才返回。
- [Microsoft Learn · Using Messages and Message Queues](https://learn.microsoft.com/en-us/windows/win32/winmsg/using-messages-and-message-queues)：Win32 的消息循环用 GetMessage 和 DispatchMessage 取消息、分派消息。
- [poll(2) — Linux manual page](https://man7.org/linux/man-pages/man2/poll.2.html)：Linux 上 poll 的 timeout 与阻塞语义，属于 POSIX 接口，Windows 上没有这个函数。

下一篇讲的是[从一次鼠标点击到一段 C++ 代码](/gui/00-gui-bootstrap/08-click-to-callback)。咱们跟着一次点击走一遍：看它怎样从系统消息变成 Qt 的事件，再变成按钮的信号，最后落到一段咱们写的 C++ 上。
