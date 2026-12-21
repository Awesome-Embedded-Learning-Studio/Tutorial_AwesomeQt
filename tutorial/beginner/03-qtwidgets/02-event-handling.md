---
title: "事件处理：重写、传播和过滤"
description: "您重写了事件函数之后事件是怎么送到的，键盘和鼠标为什么会往父控件爬，过滤器拦在哪一层，sendEvent 和 postEvent 一个同步一个排队。行为对照 Qt 6.9.1 源码。"
classes:
  - QWidget
  - QEvent
  - QKeyEvent
  - QMouseEvent
  - QCoreApplication
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 事件处理：重写、传播和过滤

Qt 的输入都装在事件里，您的鼠标按下变成了 `QMouseEvent`，键盘按下变成了 `QKeyEvent`，`QWidget` 用一组虚函数接住了它们，咱们重写哪个就处理哪一类。事件在到达您的处理函数以前，还得过过滤器的一关，被忽略的事件会沿着父链往上爬，咱们在本页把整条路走一遍。

接事件的代码您只要挑关心的虚函数重写，剩下的交给基类就行：

```cpp
class Canvas : public QWidget {
protected:
    void mousePressEvent(QMouseEvent *event) override {
        if (event->button() == Qt::LeftButton)
            m_origin = event->pos();
        else
            event->ignore();  // 不处理，传给父控件
    }
    void keyPressEvent(QKeyEvent *event) override;
};
```

## 过滤器排在 event() 前面，后装的排在调用序列前面

您给控件装了过滤器，重写了 `eventFilter()`，控件自己的 `mousePressEvent()` 您也重写了，同一个事件两边都改了，效果却是过滤器说了算。事件到达控件走的路线，`notify_helper` 里写得清楚了，头一步把事件送给该对象装着的每一个过滤器，其中一个返回了 `true`，事件就算被消费掉了，剩下的步骤就全部跳过了。都返回 `false` 的时候，才轮到对象自己的 `event()`（`qcoreapplication.cpp:1272–1275`）。

装两个过滤器的时候，调用的次序和安装的次序是反的。`installEventFilter()` 把新来的过滤器插到列表的最前面（`qobject.cpp:2364–2365`），分发的时候顺着列表从头走，后装的反而早一步见到事件。您装了 A 又装了 B，同一个事件 B 就比 A 早一步见到了。

所以 `eventFilter()` 里返回 `true` 的意思是“这事咱们办完了，别往下送”，返回 `false` 的意思是“咱们不碰，让它照常走”。您想让事件继续到控件的 `keyPressEvent()`，返回 `false` 就对了。咱们要把这层语义和 `accept()` 分清，一个拦的是事件本身，一个管的是传播，过滤器拦下的是整个事件，`accept()` 管的是事件还爬不爬父链。

## 键盘事件收不到，焦点和父链两个都要查

您给自定义面板重写了 `keyPressEvent()`，敲了半天键盘它一声不吭。键盘事件送的是当前焦点控件，您的面板没有焦点就什么都收不到，您要调 `setFocusPolicy(Qt::StrongFocus)` 把它变成能接焦点的控件，再让它真的拿到焦点。

不过您拿到了焦点，事件还有自己的关卡。`QWidget::event()` 收到 `QEvent::KeyPress` 并不马上交给您的 `keyPressEvent()`，Tab 和 Shift+Tab 用来换焦点的按键在前面就被截下来了，转手把焦点挪走了，挪成功了 `keyPressEvent()` 就不会被调用（`qwidget.cpp:9008–9020`）。剩下的键才送进您的 `keyPressEvent()`，但是事件没被接受的话，`QApplication::notify` 里的一段循环把原事件沿着 `parentWidget()` 一级一级地往上送，哪一层接受了就在哪一层停，一直爬到顶层的窗口才停下来（`qapplication.cpp:2698–2727`）。所以焦点控件不理的键，它的父面板是有机会处理的。

排查的顺序您可以照源码走：您的控件有没有焦点，按的键是不是被 `event()` 截走的那几种，最后才是处理函数里是不是 `ignore()` 了。子控件自己接受掉的键不会上来，您想在面板里拦的键要是被它消费了，装一个过滤器比重写面板的 `keyPressEvent()` 稳。

## 鼠标事件被忽略会爬父链，move 还受 mouseTracking 管

您在子控件上点了右键又没写处理，事件却出现在了父控件的 `mousePressEvent()` 里，这就是鼠标事件爬父链的样子。`QApplication::notify` 对鼠标事件有一条和键盘一样的循环，子控件处理完返回了，但是事件没被接受，代码就新建一个坐标换算过的同类事件送给父控件，一级一级地往上送（`qapplication.cpp:2763–2786`）。它就是给您留的后门，您想在面板的空白区域弹出右键菜单的话，子控件各自 accept 掉自己收到的点击，空白处的点击爬到了面板层，您在面板里就能接住。

您的 `mouseMoveEvent()` 另有一条附加条件。鼠标没按键的移动，只有开了 `setMouseTracking(true)` 的控件才能收到，没开的控件上，它们在爬父链的循环里直接被扔掉了，只留下应用级过滤器见它们的机会（`qapplication.cpp:2771–2778`）。您要做跟着鼠标走的悬停提示，tracking 不开的话，`mouseMoveEvent()` 在没按键的时候就是不来。

写了重写函数之后在结尾调一次基类实现，是把默认行为保住的办法。基类的实现里常做的就是把事件的归宿定下来，您跳过了它，事件的接受状态就全由您自己决定了。

## sendEvent 当场处理完，postEvent 排进队列

您在程序里想凭空造一个按键事件送给控件，`QCoreApplication` 给了您两条路。`sendEvent()` 拿着您的事件直接调分发函数，函数返回的时候事件已经处理完了（`qcoreapplication.cpp:1538–1545`），所以栈上的事件对象您尽管用，用完了就销毁，它不等队列的。`postEvent()` 把事件放进接收者所在线程的队列就返回了，事件要等事件循环转起来了才被送到（`qcoreapplication.cpp:1622–1641`），队列会接管您 `new` 出来的事件并在送完之后删掉它，所以它必须堆着放，您不能碰它第二次，栈对象是万万不能用的。

```cpp
// 同步，返回时画板已经收到了 C 键
QKeyEvent press(QEvent::KeyPress, Qt::Key_C, Qt::NoModifier);
QCoreApplication::sendEvent(canvas, &press);

// 异步，进了队列再送
QCoreApplication::postEvent(canvas,
    new QKeyEvent(QEvent::KeyPress, Qt::Key_C, Qt::NoModifier));
```

两种投递在按钮的槽函数里连用，打印出来的次序是不一样的，配套的工程里您可以把它俩都点一遍看差别。模拟用户操作测界面逻辑的话，您用 `sendEvent` 就够了，跨线程的通知归 `postEvent` 管，线程安全是它自带的说法。

## 跑一跑配套的工程

入门示例是一个画板加五个按钮：画板重写了鼠标、键盘和 resize 的事件函数，主窗口给画板装了过滤器拦 Ctrl+Z，底部的两个按钮分别用 `sendEvent` 和 `postEvent` 送一个 C 键过去，您点了就能看到两种投递的次序差别。

```bash
cmake -S src/examples/beginner/03-qtwidgets/02-event-handling-beginner -B build/02-event-handling-beginner
cmake --build build/02-event-handling-beginner
./build/02-event-handling-beginner/02-event-handling-beginner
```

您启动它的时候，终端会出一条 resize 的日志，尺寸的数值以您机器上窗口布局给的为准：

```text
[Canvas] 尺寸变化: QSize(-1, -1) -> QSize(680, 412)
```

- 您按住左键在画板上拖，线条就跟着出来了。鼠标没按键在板上移动，底部的状态栏跟着换坐标，这就是 tracking 开着的效果。
- 按 C 清空画板，按 R 换颜色，按加号和减号改笔宽，每一步终端都有日志。
- 画几条线之后按 Ctrl+Z，终端打出 `[EventFilter] 拦截 Ctrl+Z！执行撤销`，最后一条线没了，画板的 `keyPressEvent()` 没有收到它。
- 您点 “sendEvent 测试”，终端打出投递一行、清空一行、完成一行，三行紧挨着。您点 “postEvent 测试”，投递和已加入队列的两行在前头，清空的那一行落在事件循环转回来的时候。

## 另见

- [手册：QWidget 基类](/beginner/03-qtwidgets/11-qwidget-base)，事件函数之外 QWidget 还管什么。
- [速查：事件处理](/cheatsheet/03-qtwidgets/02-event-handling)，常用事件虚函数和过滤器 API 的速查卡。
- [教程：从鼠标按下到预览更新](/gui/02-object-collaboration/03-from-mouse-press-to-preview)，`pressed` 和 `clicked` 谁早谁晚。
- [教程：从一次滚轮误改数值看事件的接收、忽略与过滤](/gui/07-input-and-accessibility/04-wheel-event-accept-ignore-filter)，accept、ignore 和过滤器在滚轮上的用法。
- [教程：按下后移出按钮，用户还有没有机会放弃操作](/gui/07-input-and-accessibility/06-press-drag-out-release)，按下和松开落在不同控件时的事件走向。
- [源码分析：事件循环源码拆解](/expert/01-qtbase/07-event-loop-internals-expert)，事件循环内部的机制。
- [源码分析：事件循环源码深潜——退出协议、postEventList 内部与平台后端](/expert/01-qtbase/20-event-loop-deep-dive-expert)，postEvent 的队列在源码里的样子。
- [文档：The Event System（Qt 6）](https://doc.qt.io/qt-6/eventsandfilters.html)，[QWidget（Qt 6）](https://doc.qt.io/qt-6/qwidget.html)，[QCoreApplication（Qt 6）](https://doc.qt.io/qt-6/qcoreapplication.html)，[QEvent（Qt 6）](https://doc.qt.io/qt-6/qevent.html)。
