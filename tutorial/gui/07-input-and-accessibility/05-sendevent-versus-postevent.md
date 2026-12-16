---
title: "立即送达还是稍后处理：用 sendEvent 和 postEvent 比较处理顺序"
description: "您自定义一个事件并给它装上日志，把 sendEvent 的立即调用和 postEvent 的排队处理摆在一起比，看清 `priority` 和事件循环各自起的作用。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 立即送达还是稍后处理：用 sendEvent 和 postEvent 比较处理顺序

第二卷第 4 篇[窗口为什么还在等下一次输入](/gui/02-object-collaboration/04-event-loop-and-long-task)咱们看过事件循环的样子，`app.exec()` 转起来的时候，窗口是在等下一件事的。事件从哪里来、什么时候被处理，Qt 给了两条路，就是咱们要比较的 `QCoreApplication::sendEvent()` 和 `QCoreApplication::postEvent()`。这一篇咱们自己造一个事件，日志也给您装好了，两条路咱们各走一遍。读完了，您能说出立即送达和排队等待各自的做法，事件对象归谁删除您也能说清，还能预判一串排队的事件按什么次序被处理。行为核对咱们用的基线是 Qt 6.9.1 的源码，片段笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。

## 自定义事件和它的日志

咱们造一个自己的事件类，类型用了 `QEvent::User` 往后的自定义值，又给它带了一个方便咱们辨认的标记：

```cpp
class PingEvent : public QEvent
{
public:
    static constexpr QEvent::Type kType = static_cast<QEvent::Type>(QEvent::User + 1);
    explicit PingEvent(const char* tag) : QEvent(kType), tag_(tag) {}
    const char* tag() const { return tag_; }

private:
    const char* tag_;
};

class Worker : public QObject
{
protected:
    bool event(QEvent* event) override
    {
        if (event->type() == PingEvent::kType) {
            auto* ping = static_cast<PingEvent*>(event);
            qDebug("handle %s", ping->tag());
            return true;
        }
        return QObject::event(event);
    }
};
```

`Worker` 重写了 `event()`，凡是送到它头上的事件都从这里过一遍，咱们造的 `PingEvent` 到这里就会被认出来，处理出来的次序就写在了日志里。

## 两条路各走一遍

实验的安排是这样的，咱们往队列里排了两个事件，名字给它们取了 posted A 和 posted B，然后紧跟着用 `sendEvent()` 送了一个 sent C：

```cpp
QCoreApplication::postEvent(&worker, new PingEvent("posted A"));
QCoreApplication::postEvent(&worker, new PingEvent("posted B"));
PingEvent sent("sent C");
QCoreApplication::sendEvent(&worker, &sent);
```

笔者把程序跑起来，日志是这样的：

```text
---- 1: two posted events, then one sent ----
handle sent C
queue: sent ran inline, posted are waiting
```

咱们看到 sent C 是当场被处理的，处理完了 `sendEvent()` 这一行才返回。排在它前面进队列的 posted A 和 posted B 还在等着，它们要等代码把手里的事做完、控制权回到事件循环，才轮得到被处理的。这就是两条路的分界，`sendEvent()` 是当场调用接收者的 `event()`，`postEvent()` 是把事件挂到队列上就返回了。

## 排队的次序和 priority

排队的次序咱们再看一层。官方文档在 [`QCoreApplication` 的 `postEvent` 说明](https://doc.qt.io/qt-6/qcoreapplication.html)里写得很清楚，`priority` 参数决定事件插在队列的什么位置，高 `priority` 的事件会插到队列前面，您看到的派发也就更早，`priority` 相同的按投递出来的次序处理。咱们又往队列里排了两个事件，一个挂了普通的 `priority`，另一个带着 1000 的高 `priority`，而且高 `priority` 的是排在后面的：

```cpp
QCoreApplication::postEvent(&worker, new PingEvent("posted normal"), 0);
QCoreApplication::postEvent(&worker, new PingEvent("posted high"), 1000);
```

咱们把控制权交回事件循环之后，处理出来的次序是这样的：

```text
handle posted high
handle posted A
handle posted B
handle posted normal
```

高 `priority` 的 posted high 虽然排在后面，却是被处理了的。接下来是 `priority` 相同的 posted A 和 posted B，它们按投递出来的次序走，普通 `priority` 的 posted normal 排在了末尾。您以后要预测一串排队事件的次序，按的就是这样的两条，`priority` 高的排在前面，`priority` 相同的按排队的次序来。

## 事件对象归谁删

两条路对事件对象的生死安排也不一样。官方文档在 `sendEvent` 的说明里写明了，事件发完了不会被删除，所以它推荐咱们在栈上造事件。咱们 send 的事件就放在了栈上，函数一走它自己就没了，文档推荐的就是这样写。`postEvent` 的安排正相反，事件是必须在堆上造出来的，队列接手了它的所有权，处理完了就删掉，您投递之后再碰它就是不安全的。`QObject::deleteLater()` 走的也是排队这一路，对象删除的事被排进了队列，这个关联官方文档在 `postEvent` 的说明里也提了一句。

## 该走哪一条

两边的分工咱们可以摆出来了。您要的是一个立即的答案、发完就要用结果的，用的就是 `sendEvent()`。您要把事情排进将来的、尤其是从别的线程往主线程递消息的，交的就是 `postEvent()`，它是线程安全的，`sendEvent()` 跨线程可没有这样的保证。咱们窗口里的大多数事件，咱们自己既没有 send 过也没有 post 过，它们是窗口系统送进来的，可是两条路就是它们进门的通道，认识了通道，第二卷第 4 篇里那圈[事件循环](/gui/02-object-collaboration/04-event-loop-and-long-task)在您眼里就有了看头。下一篇咱们回到鼠标，看看按住按钮拖出边界再松手的时候，Qt 给用户留了怎样的退路。
