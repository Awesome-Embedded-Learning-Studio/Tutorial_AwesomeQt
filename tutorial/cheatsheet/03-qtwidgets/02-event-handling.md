---
title: "事件处理 速查"
description: "重写事件虚函数、开关 mouseTracking、装事件过滤器、sendEvent 和 postEvent 怎么选，笔者按用法逐个讲。"
classes:
  - QWidget
  - QEvent
  - QCoreApplication
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 事件处理 速查

Qt 把鼠标、键盘的输入装进事件对象里，再送给您的控件，您挑关心的重写对应的虚函数就接住了。笔者在本页把重写、过滤器和手动投递的用法各讲一遍，机制都在手册页里讲过了，本页您只看怎么用。

## 重写事件虚函数，结尾调一次基类

您在子类里把要处理的虚函数标上 `override`，Qt 分发到对应事件的时候就会调它。拿鼠标按下给咱们当例子：

```cpp
#include <QMouseEvent>

class Canvas : public QWidget {
protected:
    void mousePressEvent(QMouseEvent *event) override {
        if (event->button() == Qt::LeftButton) {
            m_origin = event->pos();
            event->accept();
        } else {
            event->ignore();
        }
        QWidget::mousePressEvent(event);
    }
};
```

常用的几个虚函数和它们对应的事件摆在下面，您重写哪个就接哪一类：

| 虚函数 | 对应事件 | 常用的取值函数 |
| --- | --- | --- |
| `mousePressEvent` | 鼠标按下 | `event->button()`、`event->pos()` |
| `mouseMoveEvent` | 鼠标移动 | `event->pos()`、`event->buttons()` |
| `mouseReleaseEvent` | 鼠标松开 | `event->button()`、`event->position()` |
| `keyPressEvent` | 键盘按下 | `event->key()`、`event->modifiers()` |
| `resizeEvent` | 大小改变 | `event->oldSize()`、`event->size()` |
| `wheelEvent` | 滚轮滚动 | `event->angleDelta()`、`event->pixelDelta()` |

结尾那句基类调用是把默认行为保住的，您跳过了它，事件的接受和传播就全归您管了。

## mouseTracking 和焦点策略，两个开关

鼠标没按键的移动事件默认是不送的，您想不按键也收 `mouseMoveEvent()`，就在构造函数里开了追踪。键盘的事件只认焦点控件，您的自定义面板要能收键，就得调一句 `setFocusPolicy` 了：

```cpp
Canvas::Canvas(QWidget *parent) : QWidget(parent) {
    setMouseTracking(true);          // 不按键也收 mouseMoveEvent
    setFocusPolicy(Qt::StrongFocus); // 能通过 Tab 或点击拿到焦点
    setFocus(Qt::OtherFocusReason);  // 需要的话直接给它焦点
}
```

忘了这两句，您见到的症状就是 move 不来、按键没反应，您对着它们查一遍就好。

## 事件过滤器：installEventFilter 加 eventFilter

您想在一个对象上拦另一个对象的事件，又不想改它的代码，过滤器就是干这个的了。装上了之后，被监视对象的所有事件都过您的 `eventFilter()`：

```cpp
canvas->installEventFilter(this);

bool MainWindow::eventFilter(QObject *watched, QEvent *event) override {
    if (watched == m_canvas && event->type() == QEvent::KeyPress) {
        auto *keyEvent = static_cast<QKeyEvent *>(event);
        if ((keyEvent->modifiers() & Qt::ControlModifier)
            && keyEvent->key() == Qt::Key_Z) {
            m_canvas->undo();
            return true;  // 事件被消费，不再往下送
        }
    }
    return QWidget::eventFilter(watched, event);
}
```

返回了 `true`，事件就停在您手里。返回了 `false`，它就照常往下走了。监视的对象多了，头一行的 `watched` 和 `event->type()` 检查是不能省的。过滤器不要了，`removeEventFilter()` 卸掉就行了。

## 手动投递：sendEvent 和 postEvent

您在程序里造一个事件送给控件，两条路按您的时机选：

```cpp
QKeyEvent press(QEvent::KeyPress, Qt::Key_C, Qt::NoModifier);
QCoreApplication::sendEvent(canvas, &press);      // 同步，返回时已经处理完了

QCoreApplication::postEvent(canvas,               // 异步，进了队列再送
    new QKeyEvent(QEvent::KeyPress, Qt::Key_C, Qt::NoModifier));
```

`sendEvent` 的事件可以放在栈上，它不等队列的。`postEvent` 的事件必须 `new` 出来，队列接管了之后替您删。模拟用户操作的测试，您用 `sendEvent` 就够了，跨线程的通知归 `postEvent` 管。

## 另见

- [手册：事件处理](/beginner/03-qtwidgets/02-event-handling)，过滤器排在哪一层、事件为什么爬父链。
- [文档：QWidget（Qt 6）](https://doc.qt.io/qt-6/qwidget.html)，[QEvent（Qt 6）](https://doc.qt.io/qt-6/qevent.html)，[QCoreApplication（Qt 6）](https://doc.qt.io/qt-6/qcoreapplication.html)。
