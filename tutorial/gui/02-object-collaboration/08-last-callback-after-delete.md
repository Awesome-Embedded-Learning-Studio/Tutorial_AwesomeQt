---
title: "临时窗口的最后一次回调：QPointer 与延迟删除"
description: "用 QPointer 观察对象销毁后的指针状态，实验对比槽里直接 delete 发送者与 deleteLater 的差别，并把 Qt 的防护路径对回 6.9.1 源码。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 临时窗口的最后一次回调：QPointer 与延迟删除

本篇继续用咱们共用的设置窗口当背景。您已经知道对象树的析构会顺着父对象往下走了，也知道销毁会自动断开连接了。可是工程里总有些指针绕开了对象树，比如咱们随手存下的一个临时窗口指针，对象在别处被删掉了之后，手里剩下的就是一个悬空的指针。本篇咱们用实验看清两种对策：`QPointer` 让悬空变得可检测，`deleteLater` 让销毁的时机变得可安排，结束时您会拿到一个能复现的 `lifetime-delete-experiment` 工程。

Qt 的行为以 6.9.1 的源码为准核对，本篇的片段在笔者机器上用 Qt 6.12.0 编译通过了，输出也照实贴在了正文里。

## QPointer 是一个会自己清空的指针

普通 C++ 指针指向的对象被销毁之后，指针的数值没有变，变的是那块内存的归属，这就是悬空指针最难缠的地方。`QPointer<T>` 是 Qt 提供的受保护指针，它的模板参数 `T` 必须是 `QObject` 的子类。它用起来跟普通指针几乎是一样的，咱们记下它的定义。唯一的区别在于：指向的对象销毁时，它会把自己的值自动清空，`isNull()` 也返回 true 了。

咱们建一个 `lifetime-delete-experiment` 工程来亲眼看这件事的经过。笔者把 `main.cpp` 完整地给出，`CMakeLists.txt` 还是照设置窗口的样子改个项目名：

```cpp
#include <cstdio>

#include <QApplication>
#include <QPointer>
#include <QPushButton>
#include <QTimer>

class Bench : public QObject
{
    Q_OBJECT

public:
    Bench() : button_(new QPushButton) {}

    void runDirectDelete()
    {
        auto* timer = new QTimer(this);
        connect(timer, &QTimer::timeout, timer, [timer]() {
            fprintf(stderr, "direct: timeout, deleting sender now\n");
            delete timer;
        });
        timer->start(30);
    }

    void runDeleteLater()
    {
        auto* timer = new QTimer(this);
        connect(timer, &QTimer::timeout, timer, [timer]() {
            fprintf(stderr, "deferred: timeout, calling deleteLater\n");
            timer->deleteLater();
        });
        timer->start(30);
    }

    void runQPointer()
    {
        QPointer<QPushButton> guard(button_);
        fprintf(stderr, "qpointer before delete: isNull = %s\n",
                guard.isNull() ? "true" : "false");
        delete button_;
        fprintf(stderr, "qpointer after delete: isNull = %s\n",
                guard.isNull() ? "true" : "false");
        fprintf(stderr, "qpointer after delete: address = %p\n",
                static_cast<void*>(guard.data()));
    }

    QPushButton* button_;
};

#include "main.moc"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    Bench bench;
    QTimer::singleShot(0, &bench, [&bench]() {
        bench.runQPointer();
        bench.runDirectDelete();
        bench.runDeleteLater();
    });
    QTimer::singleShot(300, &app, &QCoreApplication::quit);
    return app.exec();
}
```

咱们构建并运行它，笔者机器上的输出是：

```text
qpointer before delete: isNull = false
qpointer after delete: isNull = true
qpointer after delete: address = (nil)
direct: timeout, deleting sender now
deferred: timeout, calling deleteLater
```

前四行是 `QPointer` 的部分。`delete` 执行之前句柄是活的，执行之后 `isNull()` 变成了 true，连地址都被清成了 nil。悬空从此是可检测的，咱们用 `if (guard.isNull())` 就能把过期回调挡在门外。官方文档的[QPointer 说明](https://doc.qt.io/qt-6/qpointer.html)里的措辞是：受保护指针在对象销毁时自动清空，适合存放那些归别人所有、随时可能销毁的对象。

咱们还得给 `QPointer` 划一下使用的边界，免得它被用错了地方。它并不是智能指针的替代品，所有权的计数它也不参与，对象归谁删、什么时候删，`QPointer` 是一概不管的，它只负责观察而已。官方文档的建议是：函数参数不必用 `QPointer` 来声明，普通指针就够了，因为传递的那一刻对象是存在的。它的用武之地是把指针存上一段时间，比如存成了成员，等将来咱们在某个回调里再拿出来用。`QSharedPointer` 才是管所有权的工具，两者的分工咱们不要混。

另外文档里有一处细节值得咱们知道：对 `QWidget` 及其子类，旧版本里 `QPointer` 是在 `QWidget` 的析构函数里被清空的，如今改成了在 `QObject` 的析构函数里清空。从这里咱们也能看出来，在控件销毁过程的某些阶段里，`QWidget` 特有的部分已经没了，而 `QPointer` 要等到 `QObject` 那一层的析构才变成空的。在这两步之间咱们把指针拿来当 `QWidget` 用，依然是不安全的。

## 槽里直接删发送者，Qt 接得住，但别依赖

输出里还有一段值得咱们停下来看：`direct: timeout, deleting sender now` 这一行之后，让笔者意外的是，程序并没有崩掉的迹象。定时器在自己的超时槽里直接 `delete` 了自己，也就是信号还在发射的过程中，发送者被销毁了。这在 Qt 6 里居然是安全的，笔者去 6.9.1 的源码里找到了防护的位置。`qtbase/src/corelib/kernel/qobject.cpp` 的 `QMetaObject::activate` 里维护着 `senderDeleted` 标记，信号发射过程中发送者若被销毁了，发射循环结束后的清理就会被跳过，析构中的对象不会再被访问。

不过文档在 `~QObject()` 的说明里给咱们了明确的警告：对象正在处理递交给它的事件时，直接删掉它的话就可能引发崩溃，跨线程的场合更是必须用 `deleteLater()`。防护只覆盖了发射循环这一小段，覆盖不了别的路径。比如同一个信号还要通知的其他槽，它们手里的裸指针在直接 `delete` 之后就已经悬空了，`QPointer` 之外的任何持有者都不受保护。

`deleteLater()` 走的是另一条路。`deleteLater()` 不做立刻的销毁，它往事件队列里投递一个删除的事件，等控制权回到了事件循环、本轮的通知全部走完之后，对象才被删除了。上面输出里的 `deferred` 一行就是它的现场，程序同样安静地退出了。代价是销毁时机从确定变成了“稍后”，需要立刻释放大块资源的场合，咱们要掂量一下这个延迟。

## 两种工具的分工

咱们的判断可以落成两条。手里要长期存一个别人所有的对象时，咱们就用 `QPointer`，悬空是可检测的。要在回调里终结发送者自己的话，或者删除的时机牵扯线程与事件队列，就用 `deleteLater()` 了，销毁会被安排到安全的时点。两者并不互斥的，临时窗口的指针用 `QPointer` 存着，窗口自己关闭时咱们调 `deleteLater()`，这是 Qt 程序里常见的搭配。

下一篇是咱们的[《从对象名和属性表认识运行时类型，何时需要 qobject_cast》](/gui/02-object-collaboration/09-runtime-type-and-qobject-cast)的那一篇，咱们换一个视角看对象，看的是名字、属性与运行时的类型辨认。本篇源码依据的出处是 Qt 6.9.1 的 `qtbase/src/corelib/kernel/qobject.cpp`，`~QObject()` 的清理路径与 `QMetaObject::activate` 的 `senderDeleted` 防护都在笔者查看过的范围里。
