---
title: "从一次滚轮误改数值看事件的接收、忽略与过滤"
description: "您用合成的事件复现一次滚轮误改字号的过程，看清 QSpinBox 的滚轮步进和焦点策略的关系，再学会用事件过滤器把不想要的滚轮拦下来。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 从一次滚轮误改数值看事件的接收、忽略与过滤

咱们设想一个常见的场景，用户在设置窗口旁的列表里滚动，指针划过了字号输入框，字号就悄悄地变了。这一篇咱们就来复现这口气，把滚轮事件的来路走一遍。读完了，您能说出滚轮事件交给了谁、`QSpinBox` 为什么不看焦点就改值、焦点策略在这里管的是什么，还能亲手写出一个咱们自己的过滤器来把它拦住。行为核对咱们用的基线是 Qt 6.9.1 的源码，片段笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。

## 没有焦点也能改值的微调框

咱们到 Qt 6.9.1 的 `qtbase/src/widgets/widgets/qabstractspinbox.cpp` 里看它的 [`wheelEvent`](https://doc.qt.io/qt-6/qabstractspinbox.html)，第 1140 行开始的实现很短，把滚轮的角度增量换算成了步数，能步进的时候它就调 `stepBy()`，结尾把事件 `accept()` 了。这一路咱们找不到任何对焦点的检查，也就是说滚轮落在了微调框上，它就动手改了值，不管自己有没有被选中的。

咱们用合成的事件验证一遍。验证的代码里咱们造了一根 `QWheelEvent`，用 `QApplication::sendEvent()` 直接送进微调框（`sendEvent` 的细节咱们留到[下一篇](/gui/07-input-and-accessibility/05-sendevent-versus-postevent)细讲，这里咱们只用它送事件）：

```cpp
auto* wheel = new QWheelEvent(QPointF(20, 20), QPointF(20, 20), QPoint(0, 0),
                              QPoint(0, 120), Qt::NoButton, Qt::NoModifier,
                              Qt::NoScrollPhase, false);
QApplication::sendEvent(spin, wheel);
```

笔者把实验跑了一遍，微调框的值从 12 开始，焦点的去处咱们也打了出来：

```text
after unfocused wheel: value=13 focused=0
```

微调框是没有焦点的，滚轮还是把 12 改成了 13。咱们平时觉得滚轮只影响选中的控件，其实是被别的控件帮咱们挡住了，微调框自己是不挡的。

## 焦点策略在这里管什么

微调框的 `focusPolicy` 默认是 `Qt::WheelFocus`，咱们上一篇打过这个值，它是 StrongFocus 再加上滚轮的份额。滚轮的份额管的是另一件事，咱们到 `qapplication.cpp` 里看，`giveFocusAccordingToFocusPolicy` 这个函数在滚轮事件送达的时候被调了，滚轮这一档要求的档位就是 `WheelFocus`，控件带着这样的档位，滚轮扫过它的时候就能把焦点抢过去。咱们把实验里的微调框改成 `Qt::StrongFocus` 再试，事件还是送了同样的滚轮：

```text
after wheel with StrongFocus: value=14 focused=0
```

值照样从 13 变成了 14，因为 `wheelEvent` 是本来就不看焦点的。焦点策略改的是抢焦点的那一半，真实的鼠标滚轮扫过 StrongFocus 的控件时不会再抢走焦点了，可是改值的那一半还在。您要是想保住数值，就得另想办法了。

## 把滚轮拦在过滤器里

另想办法指的就是事件过滤器。`QObject::installEventFilter()` 咱们给目标控件装上一个观察员，事件会过观察员的 `eventFilter()`，观察员返回了 true，事件就不往下走了。咱们写一个只在微调框没有焦点时拦滚轮的过滤器：

```cpp
class WheelGuard : public QObject
{
public:
    using QObject::QObject;

protected:
    bool eventFilter(QObject* watched, QEvent* event) override
    {
        if (event->type() == QEvent::Wheel) {
            auto* spin = qobject_cast<QSpinBox*>(watched);
            if (spin && !spin->hasFocus()) {
                qDebug("filter: spin has no focus, wheel dropped");
                return true;
            }
        }
        return QObject::eventFilter(watched, event);
    }
};

spin->installEventFilter(&guard);
```

笔者装上它又跑了一遍，指针名义上还是把滚轮送给了没有焦点的微调框：

```text
filter: spin has no focus, wheel dropped
after guarded wheel: value=14
after focused wheel: value=15
```

过滤器把事件拦下了，值就停在了 14 没动。然后笔者把焦点给了微调框再送同样的滚轮，过滤器这次放行了，值变成了 15，有焦点的时候滚轮照常工作。把焦点给进去需要窗口能被激活的环境，无头的平台里这一步可能做不了。您想要的行为就是这个样子，选中的控件能被滚轮调，路过的不受惊。

> 配图待制作：咱们把滚轮事件从指针到微调框的路径画成一张分派图（对照：装过滤器前后两条路径）

## accept 和 ignore 的分工

事件收到了之后，控件用它身上的接受标记表态。官方文档在 [`QWheelEvent` 的说明](https://doc.qt.io/qt-6/qwheelevent.html)里写得很直接，您不处理滚轮事件就该调 `ignore()`，这样事件就会被送给父控件去处理了。真正的滚轮事件就是这样一层层往上找愿意接的人的，咱们在 Qt 6.9.1 的 `qapplication.cpp` 里能看到这个循环，事件没被接受的话就挪到父控件那里再送一遍，一直挪到窗口的顶层为止。咱们实验里的微调框把 `accept()` 写死在 `wheelEvent` 的结尾，所以滚轮到它这里就停了。

这里有一处合成事件的差别要交代给您。咱们用 `sendEvent()` 送出去的滚轮不是系统原生来的事件，Qt 6.9.1 的源码在滚轮分派那里写了注释，说明合成的事件不上抛，免得在 `QScrollArea` 这类容器里绕回原地。所以咱们复现不了“子控件 ignore 了父控件接着处理”的画面，要看那个循环得用真的滚轮。咱们把分界记下来就好了，真的滚轮会沿着父子链往上找，合成的滚轮只找咱们指定的那个接收者。

## 拦下来的那一下

滚轮误改数值的过程咱们从头走了一遍，控件是不看焦点就改值的，焦点策略只管抢不抢焦点这一件事的，过滤器把路拦在了半途。咱们的设置窗口里那根字号输入框要是也怕滚轮，装一个 `WheelGuard` 就够了。笔者在自己的窗口里装上之后，滚过列表再也不会惊动字号了。
