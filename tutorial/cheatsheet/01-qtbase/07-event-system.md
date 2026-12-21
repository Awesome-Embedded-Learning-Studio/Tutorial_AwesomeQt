---
title: "事件系统 速查"
description: "您要用事件过滤器拦住某个控件的事件，要在 sendEvent 和 postEvent 之间挑一个，要给自己的数据登记一个事件类型号，笔者按用法逐个讲。"
classes:
  - QEvent
  - QCoreApplication
  - QObject
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 事件系统 速查

事件系统把鼠标、键盘、定时器这些底层输入包成了 `QEvent` 送到对象上，咱们平时要做的事不外乎三种，接事件的、拦事件的、自己发事件的。行为的来历咱们放在了手册页里，本页您只看怎么写。

## 拦住某控件的事件：installEventFilter 加 eventFilter

您不想改控件的子类，又想在它的事件到达之前插一脚，用的就是过滤器。过滤器对象可以是任何的 QObject，窗口或者工具类自己是常见的选择：

```cpp
#include <QEvent>
#include <QKeyEvent>

lineEdit->installEventFilter(this);
lineEdit->removeEventFilter(this);   // 卸载，装和卸要成对
```

```cpp
bool SettingsDialog::eventFilter(QObject *watched, QEvent *event) {
    if (watched == lineEdit && event->type() == QEvent::KeyPress) {
        auto *key = static_cast<QKeyEvent *>(event);
        if (key->key() == Qt::Key_Escape)
            return true;   // 拦下，控件收不到这个事件
    }
    return QDialog::eventFilter(watched, event);
}
```

返回了 true，事件就停在了您这里，返回了 false 或者基类的结果，事件就继续往控件走了。一个对象上装了多个过滤器的时候，后装的早一步看到事件。

## 同步发一个事件：sendEvent

您要某对象当场处理一个事件、并且马上拿到结果，用的就是 `QCoreApplication::sendEvent()`。事件对象是您自己的，在栈上建一个就够了：

```cpp
#include <QCoreApplication>

QKeyEvent press(QEvent::KeyPress, Qt::Key_A, Qt::NoModifier, "A");
bool handled = QCoreApplication::sendEvent(receiver, &press);
```

调用返回了，接收者的 `event()` 已经跑完了，`handled` 就是它的返回值。您别把它用在了接收者以外的线程上。

## 异步排队一个事件：postEvent

事件不急着处理、或者您在工作线程里要送到主线程去，用的就是 `QCoreApplication::postEvent()`。事件要用 `new` 造出来的，所有权交给了 Qt，处理完了它自己删：

```cpp
#include <QCoreApplication>

auto *event = new QKeyEvent(QEvent::KeyPress, Qt::Key_A, Qt::NoModifier, "A");
QCoreApplication::postEvent(receiver, event);   // 之后别再碰这个指针
```

函数一返回事件就进了队列，处理要等到事件循环转到它的时候。您想取消还没处理的事件，用的是 `QCoreApplication::removePostedEvents()`，手动 delete 是不能做的。

## 给自定义数据登记类型号：QEvent::registerEventType

您要传自己的数据，就派生一个 `QEvent` 的子类，类型号是交给 `registerEventType()` 来登记的，它给的号不会和内置的类型对上：

```cpp
#include <QEvent>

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

投递用的是 `postEvent()`，您在 `event()` 里比对好了 `kType`，再做静态的转换。`QObject::startTimer()` 和 `QTimer` 的底层，走的也是事件的路子。

| API | 同步还是异步 | 事件对象归谁 |
| --- | --- | --- |
| `sendEvent()` | 同步，返回时已处理完 | 您自己，栈堆都行 |
| `postEvent()` | 异步，排队等事件循环 | Qt，必须 `new`，处理完自动删 |

## 另见

- [手册：事件系统](/beginner/01-qtbase/07-event-system)，分发链的每一站、accept 与 ignore、过滤器顺序的来历。
- [教程：立即送达还是稍后处理：用 sendEvent 和 postEvent 比较处理顺序](/gui/07-input-and-accessibility/05-sendevent-versus-postevent)，两种发送方式的实验对照。
- [文档：QEvent（Qt 6）](https://doc.qt.io/qt-6/qevent.html)，[QCoreApplication（Qt 6）](https://doc.qt.io/qt-6/qcoreapplication.html)。
