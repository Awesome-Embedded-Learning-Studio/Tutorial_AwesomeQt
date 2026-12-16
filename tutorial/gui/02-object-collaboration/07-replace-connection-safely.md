---
title: "换一份文档，怎样撤掉旧连接又不影响其他窗口"
description: "用 QMetaObject::Connection 保存连接句柄，实验验证 disconnect 只断一条、对象销毁时自动断开，并把两处行为对回 Qt 6.9.1 的源码。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 换一份文档，怎样撤掉旧连接又不影响其他窗口

本篇还是围着咱们共用的阅读器设置窗口转。您已经会连接信号与槽了，也知道 Lambda 连接该带上接收者了。现在咱们假设一个新的需求：设置窗口之外还要开一个预览文档的小窗口，它也想跟着字号一起变化的。可它关闭了之后，字号再变时它的回调不能被误触发，别的窗口更不能跟着断线。本篇咱们就把连接的句柄与断开的一整套行为用实验过一遍，结束时您手里会多一个可复现的 `connection-toggle` 实验工程。

Qt 的行为以 6.9.1 的源码为准核对，本篇的片段在笔者机器上用 Qt 6.12.0 编译通过了，输出也照实贴在了正文里。

## connect 的返回值是一条连接的句柄

咱们前面写过的 `connect` 调用一直没接返回值，其实它每次都返回了一个 `QMetaObject::Connection` 对象。官方文档对它的定位是：一条信号槽连接的句柄，可以拿来检查一条连接是不是有效的，也可以把它交给 `disconnect` 去断开了。句柄本身是很轻的，复制、赋值、析构都不会动到底下的连接，它只是一张写着门牌号的纸条。

咱们在设置窗口的场景里试想一下两个窗口的处境。主窗口把 `font_size_spin_` 的 `valueChanged` 连给了自己的槽，文档窗口也把同一个信号连给了自己的一份回调。两条连接挂在了同一个信号上，彼此是互不隶属的。要是文档窗口关闭时咱们只想撤掉自己的连接，就得把它创建时的句柄给留住了：

```cpp
// 文档窗口建立连接的时候，句柄存进自己的成员里
doc_conn_ = connect(font_size_spin_, &QSpinBox::valueChanged,
                    this, &DocWindow::showPointSize);

// 文档窗口关闭时，只撤自己的一条
disconnect(doc_conn_);
```

咱们给 `disconnect` 带上一个句柄之后，断开的就只有对应的连接了，主窗口的连接原封不动。这是 `disconnect` 几种重载里最精确的了。

## 实验只断一条连接

光读文档咱们不放心，笔者建了一个 `connection-toggle` 实验工程来验证它。笔者把 `main.cpp` 完整地给出，`CMakeLists.txt` 照设置窗口的样子改个项目名就行：

```cpp
#include <cstdio>

#include <QApplication>
#include <QPushButton>
#include <QTimer>

class Bench : public QObject
{
    Q_OBJECT

public:
    Bench()
    {
        conn_a_ = connect(&button_a_, &QPushButton::clicked, this, [this]() {
            fprintf(stderr, "button A reports total = %d\n", ++total_);
        });
        connect(&button_b_, &QPushButton::clicked, this, [this]() {
            fprintf(stderr, "button B reports total = %d\n", ++total_);
        });
    }

    QMetaObject::Connection conn_a_;
    int total_ = 0;
    QPushButton button_a_;
    QPushButton button_b_;
};

#include "main.moc"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    Bench bench;
    QTimer::singleShot(0, &bench, [&bench]() {
        fprintf(stderr, "-- both connected\n");
        bench.button_a_.click();
        bench.button_b_.click();
        fprintf(stderr, "-- disconnect A only\n");
        QObject::disconnect(bench.conn_a_);
        bench.button_a_.click();
        bench.button_b_.click();
    });
    QTimer::singleShot(100, &app, &QCoreApplication::quit);
    return app.exec();
}
```

A、B 两个按钮各连了一条回调，两轮点击中间把 A 的句柄交给 `QObject::disconnect`。咱们构建并运行，笔者机器上的输出是：

```text
-- both connected
button A reports total = 1
button B reports total = 2
-- disconnect A only
button B reports total = 3
```

第一轮两个按钮都报了数，第二轮只剩 B 出声了。A 的连接被句柄精确地撤掉了，B 没有受到一点的牵连，这正是文档窗口关闭时咱们想要的效果。

## 对象销毁时，连接自己就断了

句柄方式是挺好用的，但每个窗口都得存自己的句柄、退出时还得记得断开它，这个负担其实可以不背。上一篇的[《连接成员函数和 Lambda 时，谁还在引用局部变量》](/gui/02-object-collaboration/06-lambda-captures)里咱们已经见过接收者参数的机制了，它在这里同样生效：接收者一销毁了，挂到它身上的连接就会被 Qt 自动断掉。对象树的析构顺着父对象往下走，子控件销毁时它们参与的所有连接都会被清理。

咱们去 Qt 6.9.1 的源码（`qtbase/src/corelib/kernel/qobject.cpp`）里把这件事对清楚。它的 `QObject::~QObject()` 里有一段显式的清理，注释写着的就是 disconnect all receivers，析构函数把本对象作为接收者的连接逐条移除。发送者一侧也有对应的处理，同文件的 `QMetaObject::activate` 维护着一个 `senderDeleted` 标记，信号发射过程中发送者若被销毁了，后续的清理就会被跳过，避免析构中的对象再被访问。

文档层的说法在 [QObject 类的说明](https://doc.qt.io/qt-6/qobject.html)里也有。`QObject::~QObject()` 的说明写明：对象析构时，所有与它有关的信号槽连接自动断开，发给它的事件从队列里移除，并且官方的建议是咱们用 `deleteLater()`，而不是直接 `delete`。下一篇咱们就会接着这个建议往深里走了。

咱们把两种方式放在一起比较之后，选择就有了依据。连接的生存期跟窗口一致时，靠销毁自动断开就够了，代码里连句柄都不用存了。连接需要在对象还活着的时候就撤，比如换文档、切换数据源的场合，句柄加 `disconnect` 才是合适的工具。设置窗口的工程里，两条连接都是跟着窗口走的，咱们一行断开的代码都不用写。

## 收尾

您现在有一个能复现的 `connection-toggle` 工程了，也有了两条判断的依据了：是按句柄断，还是按寿命断的。下一篇是[《临时窗口的最后一次回调：QPointer 与延迟删除》](/gui/02-object-collaboration/08-last-callback-after-delete)，咱们处理销毁时机本身的问题。临时窗口的最后一次回调来得比销毁晚半步的时候，`QPointer` 与 `deleteLater` 会各自替咱们挡住什么，咱们到时候用实验来回答。

- [Qt 文档 · QMetaObject::Connection](https://doc.qt.io/qt-6/qmetaobject-connection.html)：连接句柄的语义说明。
- [Qt 文档 · QObject](https://doc.qt.io/qt-6/qobject.html)：析构自动断开连接与 deleteLater 的建议。
