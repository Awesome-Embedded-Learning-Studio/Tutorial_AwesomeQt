---
title: "事件系统：一条事件从系统到您的函数要走哪几站"
description: "您点一下鼠标，Qt 把它包成一个 QEvent，走完分发链才落到您的函数里。本页讲这条链的每一站、accept 和 ignore 送它去哪、过滤器和 postEvent 各自的门道。行为对照 Qt 6.9.1 源码。"
classes:
  - QEvent
  - QCoreApplication
  - QObject
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 事件系统：一条事件从系统到您的函数要走哪几站

事件系统管的是底层输入的递送，您点一下鼠标或者敲一个键，这些请求到了 Qt 手里都会被包成一个 `QEvent`，再送到对应的对象上。信号槽是对象和对象之间的通信，您的代码里事情已经发生了，它才去通知别的对象，两边的分工是不一样的。

最常用的接法是装一个事件过滤器，您不用改目标控件的类，就在旁边把它的事件看住了：

```cpp
#include <QEvent>
#include <QKeyEvent>

lineEdit->installEventFilter(this);

bool SettingsDialog::eventFilter(QObject *watched, QEvent *event) {
    if (event->type() == QEvent::KeyPress) {
        auto *key = static_cast<QKeyEvent *>(event);
        if (key->key() == Qt::Key_Escape)
            return true;   // 拦下，控件收不到这个事件了
    }
    return QDialog::eventFilter(watched, event);
}
```

## 一条事件到您的函数手里，中间要过哪几站

您调用了 `app.exec()` 之后，程序就停在了 `QEventLoop::exec()` 里，一圈一圈地问操作系统要新的事件（`qeventloop.cpp:130`）。窗口上的一点一动，到了 Qt 手里都会被包成 `QEvent` 的子类对象，鼠标的动作包成了 `QMouseEvent`，按键的动作包成了 `QKeyEvent`。

分发是从 `QCoreApplication::notifyInternal2()` 开始的，它查完了接收者所在的线程，转给了 `notify()` 的实现，又进了 `doNotify()`，最后落到了 `QCoreApplicationPrivate::notify_helper()` 的门口（`qcoreapplication.cpp:1078–1104`、`qcoreapplication.cpp:1255–1280`）。到您的函数门口的最后一站是它，QWidget 的事件在这里受到了区别对待，咱们后面会讲到。`notify_helper()` 干的事情是这样的，它把事件交给过滤器们过了一遍，见着有人拦下了就直接返回，谁都没拦才调接收者的 `event()`：

```cpp
    // 头一道交给应用程序级的过滤器看
    if (...sendThroughApplicationEventFilters(receiver, event)) {
        filtered = true;
        return filtered;
    }
    // 再交给挂在接收者身上的过滤器
    if (sendThroughObjectEventFilters(receiver, event)) {
        filtered = true;
        return filtered;
    }
    // 谁都没拦，才送到接收者自己的 event()
    consumed = receiver->event(event);
```

所以您重写的两处都在链上，过滤器的位置靠前，`event()` 的位置靠后。整条链都受线程的约束，事件只送到接收者所在的线程里（`qcoreapplication.cpp:1078–1082`）。

## event() 是分诊台，具体的处理函数在它后面

`event()` 返回的是“事件处理了没有”，具体的处理函数是被它叫起来的。QObject 的默认实现里认得定时器和子对象增减的事件（`qobject.cpp:1402–1410`），QWidget 把它覆写了，鼠标按下的事件在它这里转给了 `mousePressEvent()`（`qwidget.cpp:8982–8984`）。您平时重写的那些处理函数，个个都是从 `event()` 里被调出来的。

控件禁用的时候，您重写的 `mousePressEvent()` 是等不到调用的，`QWidget::event()` 的开头有一道闸，禁用了的控件，它的鼠标、键盘、滚轮事件直接返回 false，后面的分发根本不会走（`qwidget.cpp:8936–8960`）。

您的写法可以这样挑，只想处理一类的输入，就重写对应的处理函数，把 `event()` 留给基类的实现，收尾记得调一下基类的同名函数，默认的行为就保住了。要拦的事情跨了多种事件类型，或者控件的子类您写不了，用的就是事件过滤器。

## 子控件不接的鼠标事件，会往父控件再送一遍

您给子控件重写了 `mousePressEvent()`，又在里面调了 `event->ignore()`，不过事情还没有走完。分发循环里有一条往父控件去的路，子控件不接的事件，它就构造一份坐标换好了的副本送进父控件，一层一层地往上走，见着有人 accept 了或者走到了顶层的窗口才停（`qapplication.cpp:2765–2780`）。

accept 说的就是到此为止，ignore 说的就是我不接了，事件往上一辈的控件走。您想让某处的 ignore 到此为止，而不往上一辈传了，就把 `Qt::WA_NoMousePropagation` 这个属性设了，循环见到了它就停（`qapplication.cpp:2778–2779`）。

还有一个连带的效果您要留意，子控件 ignore 掉的鼠标事件，父控件里处理空白的 `mousePressEvent` 是会响的，两处都写了弹菜单的逻辑，同一次点击就弹出了两个菜单。

## 过滤器拦在 event() 的前面，后装的早一步看到

过滤器是挂在目标对象身上的，装的时候用的是 `installEventFilter()`。它做的事是把过滤器对象插到列表的头一个位置（`qobject.cpp:2350–2373`），分发的时候顺着列表从头往后问（`qcoreapplication.cpp:1232–1247`），所以咱们看到的效果是，后装的过滤器早一步看到事件，两个都返回了 true 的话，前面那个就说了算。

您在 `eventFilter()` 里返回了 true，`notify_helper()` 就直接返回了，`event()` 和后面的处理函数都等不到了（`qcoreapplication.cpp:1268–1272`），拦下的效果就是这个。返回了 false 或者基类的结果，事件就照常往下走了。

还有一层过滤器装在 QApplication 的身上，看的是整个程序，主线程里的对象它都过目（`qcoreapplication.cpp:1210–1230`）。全局的快捷键和日志用它是够的，不过您别在里面干重活，每个事件都得从它的门口过一遍。

## postEvent 排队，sendEvent 立刻敲门

`sendEvent()` 是同步的，它调完了 `notifyInternal2()`，整条的分发链走完了、您的函数返回了，它才把控制权还给您，事件对象也是您自己的，栈上堆上都是可以的（`qcoreapplication.cpp:1538–1547`）。

`postEvent()` 把事件挂进了接收者所在的线程队列就回来了，处理要等到事件循环转到它的时候。所有权是它的代价，事件要用 `new` 分配的，处理完了 Qt 会替您删掉，删除的位置就在投递循环里的一个智能指针上（`qcoreapplication.cpp:1876`），您在别处再 delete 它就是双重释放。它还是线程安全的，工作线程往主线程投递的事件，用的就是它。

投递的函数里还有一步压缩，接收者手里还有没处理的事件、而新投的又是可压缩的类型，Qt 就把队列里旧的同类事件删了，只留下您新投的（`qcoreapplication.cpp:1651–1658`）。定时器和调整大小的事件是这么省的，所以您高频地调 `update()`，队列也不会无限地变长。

跨线程只有 `postEvent()` 是合法的，`sendEvent()` 被您用在了别的线程上，处理函数就跑在了错误的线程里。同一个线程里您要马上拿到结果，用的就是 `sendEvent()`，不急着要结果的话，就轮到 `postEvent()` 排队了。

## 自定义事件的类型号，要到 Qt 那里登记

您要传自己的数据，就派生一个 `QEvent` 的子类，类型号您不能随手写，随手写的号将来会跟 Qt 新增的号打起来，麻烦就来了。`QEvent::registerEventType()` 给您登记一个不冲突的号，登记的范围在 QEvent::User 到 QEvent::MaxUser 之间，登记满了才返回 -1（`qcoreevent.cpp:506–510`）：

```cpp
class DataReadyEvent : public QEvent {
public:
    static const QEvent::Type kType =
        static_cast<QEvent::Type>(QEvent::registerEventType());
    explicit DataReadyEvent(QVector<double> data)
        : QEvent(kType), data_(std::move(data)) {}
    QVector<double> data() const { return data_; }
private:
    QVector<double> data_;
};
```

接收的一端您在 `event()` 里比对 `event->type() == DataReadyEvent::kType`，比对上了再做一次静态转换。您的事件多半是从工作线程来的，投递用的就是 `postEvent()`。

## 跑一跑配套的工程

咱们跑的入门示例是一个控制台程序，它做了三件事，给一个对象同步发按键事件看 accept 和 ignore 的效果，装上过滤器把 Esc 键拦下了，再用两种发送方式各投一个自定义的事件，看看谁处理在了前面：

```bash
cmake -S src/examples/beginner/01-qtbase/07-event-system-beginner -B build/event-system-beginner
cmake --build build/event-system-beginner
./build/event-system-beginner/event-system-beginner
```

示例 1 里您发同一个按键，事件被 accept 的时候，日志写的是“处理结束”，换成了 ignore 之后写的就是“将继续传播”。示例 2 里 Esc 的日志行多了一句“目标对象不会收到此事件”，您把过滤器禁用了再发一次，目标对象自己的 `event()` 日志就出来了。示例 3 的日志能看出顺序，`[sendEvent]` 是处理完了才返回的，`[postEvent]` 的返回是提前了的，处理要等到循环转起来了才轮到它。

## 另见

- [速查：事件系统](/cheatsheet/01-qtbase/07-event-system)，过滤器、两种发送方式和自定义事件的速查卡。
- [源码分析：事件循环源码拆解](/expert/01-qtbase/07-event-loop-internals-expert)，事件循环和投递列表的内部实现。
- [源码分析：事件循环源码深潜](/expert/01-qtbase/20-event-loop-deep-dive-expert)，退出协议、postEventList 内部与平台后端的内容。
- [教程：窗口为什么还在等下一次输入：事件循环与耗时操作](/gui/02-object-collaboration/04-event-loop-and-long-task)，耗时任务卡住事件循环时的处理。
- [教程：从一次滚轮误改数值看事件的接收、忽略与过滤](/gui/07-input-and-accessibility/04-wheel-event-accept-ignore-filter)，accept、ignore 和过滤器配合的实战。
- [教程：立即送达还是稍后处理：用 sendEvent 和 postEvent 比较处理顺序](/gui/07-input-and-accessibility/05-sendevent-versus-postevent)，两种发送方式的实验对照。
- [文档：QEvent（Qt 6）](https://doc.qt.io/qt-6/qevent.html)，[QCoreApplication（Qt 6）](https://doc.qt.io/qt-6/qcoreapplication.html)，[QObject（Qt 6）](https://doc.qt.io/qt-6/qobject.html)，[事件与过滤器总览（Qt 6）](https://doc.qt.io/qt-6/eventsandfilters.html)。
