---
title: "从一次鼠标点击到一段 C++ 代码"
description: "一次鼠标点击怎样穿过系统消息、Qt 事件和按钮信号，最后调用一段 C++ 代码：分派做什么，回调和普通函数调用差在哪，为什么事件与信号不能混着叫。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 8 节
  variant: published
---

# 从一次鼠标点击到一段 C++ 代码

上一篇[没有人操作窗口的时候，程序在做什么](/gui/00-gui-bootstrap/07-event-loop)说，循环在没事的时候睡着，有消息的时候醒来。现在放一次具体的点击进去：鼠标移到字号加一的按钮上，按下了左键，再松开了。按钮闪了一下，一段 C++ 代码跑了。中间隔了几层。每一层的活计是什么、又该叫什么名字，咱们跟着走一遍。

## 点击在系统那里是两件事

您每天点按钮，系统收到的是鼠标的按下和松开两个动作。Windows 给窗口发送了 WM_LBUTTONDOWN 和 WM_LBUTTONUP，两条消息各有各的名字。别的系统可能用别的名字，不过把按下和松开分开送的做法很常见。

为什么非得等松开？Raymond Chen 在 2006 年的一篇 The Old New Thing 里，讲过：按钮上的动作发生在松开时。您按下以后把指针拖出按钮再松手，这次点击就取消了。他还提到了另一个原因：如果按下的那一刻就立即执行，把某个条目从列表里挪走了，后面的松开消息可能落到另一个条目上，按下的对象和松开的对象就对不上了。

等您读到[一个按钮也有自己的状态](/gui/00-gui-bootstrap/10-button-states)那篇，会从按钮状态的角度再看这件事。为了让按钮在指针拖出以后仍然能收到松开消息，按下时 GUI 工具包会把后续的鼠标事件抓住，直到松开的时候为止。Qt 的 QMouseEvent 文档也提到，鼠标在某个控件里按下了以后，Qt 就会自动把鼠标抓住了，这个控件还会继续收到鼠标事件的投递，直到最后一次按键松开的时候。

所以咱们在软件里说的点击，是由一个按钮把按下和松开配成一对之后才成立的结果。

## 消息送进窗口，再落到控件上

咱们可以这样看：系统收到了点击，判断点击的坐标落在哪一个窗口，把消息交给了这个窗口的窗口过程。窗口过程是一个由系统回调的函数，Windows 给它的名字是 WNDPROC。这个函数的内容由应用程序写，系统在消息到来的时候调用它。

您在窗口里看到很多控件，按钮只是其中的一块矩形。GUI 工具包还会做一次按坐标的命中测试，判断了一下指针落在哪个控件上，再把事件送给了它。

您若查 Qt 的 QMouseEvent 文档，会看到这样的说明：鼠标事件发生在某个控件里的按键按下或松开，或者光标移动的时候。控件不处理这个事件的时候，它沿着父控件的方向往上传播，直到某个控件接受了它为止。

您可以把上面这个路径记成一句话：鼠标按下的处理函数，在 Qt 里的名字是 mousePressEvent，要经过多层分派才轮到了。分派就是按事件的去向，把它交给该处理的对象。

## Qt 把系统消息变成事件

您翻开 Qt 的 The Event System 文档，会读到：事件发生的时候，Qt 创建对应 QEvent 子类的对象，把它送给了某个 QObject，调用它的 event() 函数。event() 的活通常是分派，按类型调用对应的处理函数。鼠标按下的时候，对应的处理函数就是 mousePressEvent，参数是 QMouseEvent 的指针。

到了这里，咱们写的那一行函数才开始跑。这里说的是窗口系统送来的鼠标事件：它由主线程的事件循环取出，处理函数的调用也归这个循环。代码如果调用 QCoreApplication::sendEvent() 同步派发了事件，调用栈就会不同了。那不在这一篇的鼠标路径里。

在 Qt 的文档里，信号接到的那个函数叫槽。您从外面看到的一次点击，里面却叠了很多层的活。最外面的是系统消息，接着是 Qt 的事件对象，再往下是 event() 与 mousePressEvent() 的处理、按钮的状态，最后是 clicked() 信号和槽的接力。每一层都有自己的名字，混着叫就容易把责任说错了。

C++ 的写法有好几种。您可以把函数指针、虚函数或存好的 lambda 交给框架。框架在事件发生的时候调用的，就是交给它的那个函数。

## 一只手上的小分派器

您可以看下面这段小程序：它没有窗口，也没有用 Qt 的库。它只做分派里最小的一半：输入是一个点击坐标，表里是几个按钮的记录，每个按钮登记了一个函数指针。循环按坐标挑中了按钮，就调用它登记的函数。

```cpp
#include <iostream>
#include <string>
#include <vector>

struct Click
{
    int x;
    int y;
};

struct Button
{
    std::string label;
    int left;
    int right;
    void (*onClick)();
};

void addOne()
{
    std::cout << "字号加一\n";
}

void cancel()
{
    std::cout << "取消字号修改\n";
}

int main()
{
    std::vector<Button> buttons{
        {"字号加一", 10, 90, addOne},
        {"取消", 100, 150, cancel},
    };

    Click click{120, 20};
    for (const Button& button : buttons) {
        if (click.x >= button.left && click.x <= button.right) {
            button.onClick();
            break;
        }
    }
}
```

这段程序输出了 `取消字号修改`。`addOne` 和 `cancel` 都是用来回调的函数，`onClick` 是登记它们的字段。登记只记下了函数的位置。函数要等到点击数据来到的时候才被调用，接着程序就挑中了 `button.onClick()` 这一行。真实工具包里的流程还会多出几件事：命中测试、焦点、捕获、传播。您在这里只留下了按位置挑一个函数来调的骨架。

您看，这里的 onClick 是 C++ 的函数指针，调用它的语句就是普通函数调用。回调讲的是什么时候来调用这段代码，跟它跑在哪个线程上是两件不同的事。

咱们在这段程序里，调用的发生就在同一个线程里。Qt 默认的 connect 用 AutoConnection：信号发出的时候，接收者住在发出信号的线程，槽的调用就立即发生。接收者住在另一个线程的时候，事件排进了队列，等那个线程的事件循环来处理。Signals and Slots 的文档说，直连的槽调用像一次普通函数调用，其实不依赖 GUI 事件循环。

## 事件和信号不是一回事

您会在 Qt 里碰到两种东西：事件（event）是 QEvent 及其子类的对象，由 event() 分派给了对象。信号（signal）是 QObject 上声明的一种通知，用 connect() 连到了槽。鼠标按下送到的是鼠标事件，按钮最后发出来的 clicked(bool) 是一个信号。

Qt 文档里的那句话值得记下来：信号发出的时候，连上的槽通常立即执行，就像一次普通的函数调用，信号槽的机制完全不依赖任何 GUI 事件循环。您从这里可以看到：信号可以由代码主动发出，也可以来自按钮根据几个事件算出的结果。

后续写按钮的时候，您会看到：在默认不自动重复的普通鼠标路径上，clicked 的发出要等两个动作：一个是在按钮里按下的瞬间，另一个是在按钮里松开的瞬间。Qt 的接口还允许代码调用 click() 或 animateClick()，也接受快捷键的触发，或者在开着 autoRepeat 的时候按住按钮。这些入口发出的是同一个 clicked 信号。

所以在 Qt 的代码和文档里看到鼠标事件和 clicked 信号时，您最好不要把它们统称为点击事件。按钮对象根据事件算出的是要不要发出 clicked。clicked 来自按钮的判决，不能拿它当系统消息的名字。

## 参考资料

- Raymond Chen, [Why do user interface actions tend to occur on the release, not on the press?](https://devblogs.microsoft.com/oldnewthing/20061216-13/?p=28703)（The Old New Thing，2006 年 12 月 16 日）：按钮上的动作等松开、按住拖出会取消、以及按下就执行会导致按下与松开的对象对不上。它以 Win32 的 `WM_LBUTTONDOWN`、`WM_LBUTTONUP` 为例，不是说 Qt 的实现。
- [Microsoft Learn · Window Procedures](https://learn.microsoft.com/en-us/windows/win32/winmsg/window-procedures)：`WNDPROC` 是一个指向回调函数的类型，系统用窗口过程处理发给窗口的消息。适用于 Win32 窗口。
- [Qt 文档 · The Event System](https://doc.qt.io/qt-6.9/eventsandfilters.html)：事件对象、`event()` 与具体事件处理函数的分派关系，以及事件传播。核对的是 Qt 6.9 系列文档。
- [Qt 文档 · QMouseEvent](https://doc.qt.io/qt-6.9/qmouseevent.html)：鼠标按下、松开、移动事件，以及鼠标抓取和事件向父控件传播的说明。
- [Qt 文档 · Signals and Slots](https://doc.qt.io/qt-6.9/signalsandslots.html)：信号与槽的调用语义，以及它与 GUI 事件循环相互独立的那句话。

点击把咱们带进了 mousePressEvent 的处理代码，也带进了 clicked 的信号处理。这些代码跑完了，窗口又该显示新的字了。下一篇[窗口里的文字为什么能一直留在那里](/gui/00-gui-bootstrap/09-repaint)，去看屏幕上那些像素是谁在什么时候画的。
