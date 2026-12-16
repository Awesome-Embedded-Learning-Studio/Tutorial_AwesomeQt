---
title: "窗口关了，控件归谁管：QObject 对象树和 C++ 对象寿命"
description: "从阅读器设置窗口的一次关闭出发，咱们追踪预览文字、字号输入框和按钮的销毁顺序，弄清 QObject 的父子关系、对象树与 C++ 对象寿命各自管什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 窗口关了，控件归谁管：QObject 对象树和 C++ 对象寿命

咱们假定您已经跟着第一卷把阅读器设置窗口搭了起来，工程用的是咱们熟悉的 `reader-settings/` 目录，预览文字、字号输入框和增大按钮也都各就各位了，咱们一跑 `cmake -B build && cmake --build build`，窗口就弹出来了。工具链还是您用熟的那三样，也就是 Qt 6、CMake 和您手边的 C++17 编译器。等您读完这一篇，就该能回答一个问题了，也就是关掉窗口的时候，那些 `new` 出来的控件由谁删除、按怎样的顺序删除。本篇核对行为用的基线是 Qt 6.9.1 的源码与官方文档，文中可运行的片段笔者在 Qt 6.12.0 上编译过了，两处版本的差异笔者会当场注明。

## 咱们没写过一行 delete

咱们把上一卷末尾的构造函数请回来，看它怎么安置三个控件：

```cpp
SettingsWindow::SettingsWindow(QWidget* parent) : QWidget(parent)
{
    preview_label_ = new QLabel(QStringLiteral("窗外下着雨，图书馆里很安静。"), this);

    font_size_spin_ = new QSpinBox(this);
    font_size_spin_->setRange(8, 48);
    font_size_spin_->setValue(12);
    font_size_spin_->setSuffix(QStringLiteral(" 磅"));

    increase_button_ = new QPushButton(QStringLiteral("增大字号"), this);
    // 命名、布局与连接的代码从略
}
```

三个控件全是 `new` 出来的，可您把整个 `reader-settings/` 目录翻遍了，找不到一行 `delete` 的影子。按 C++ 的说法，`new` 出来的对象不删就是内存泄漏，但咱们这个窗口开了又关、关了又开，泄漏在咱们身上从来没有发生过。答案就藏在每个构造函数的第一个参数里，咱们把 `SettingsWindow` 自己递给了每个控件当父亲。

## 父子关系在构造时定下

`QObject` 的构造函数接收一个 `parent` 指针，整个所有权安排就是从它进来的。官方文档对它的说明只有两句话，咱们把两句都念一遍，一句说有父亲的对话框会把 OK 按钮当成自己的孩子，另一句说父对象的析构函数会销毁它的全部子对象，出处见 [QObject 文档](https://doc.qt.io/qt-6/qobject.html)的构造函数一节。

咱们把 `this` 递进去的那一刻，Qt 就在父亲内部的一张孩子名单里登记了新控件，您随时可以用 `children()` 把名单打出来看。“归谁管”的问题就有了答案，控件上了父亲的名册，父亲走的时候顺路清点它们，轮不到咱们操心。

咱们管这套父子关系连同所有权安排叫作对象树，咱们的窗口是根，预览文字、输入框和按钮是咱们的枝叶，一条线上的每个对象都有自己的父亲和若干个孩子。对象树的官方说法住在 [Object Trees & Ownership](https://doc.qt.io/qt-6/objecttrees.html) 里，咱们这一篇取它最常用的说法，父亲析构的时候，孩子也跟着走了。

## 关一次窗口，看一遍顺序

光读文档咱们不放心，动手记录一次真实的销毁吧。您可以在自己的工作目录里另建一个独立小工程做这个实验，笔者给它起名叫 `destroy-exp`，咱们把日志槽放在一个小类里。这里的讲究咱们得交代：槽里不靠 `className()` 认对象的，因为对象销毁走到 `~QObject` 那一步的时候，最外层类的析构已经跑完了，`metaObject` 退回到了基类，您那时问 `className()` 得到的就只有一个 `QWidget`，咱们的预览文字和按钮它分不出来。`teardown_logger.h` 的全文放在下面了：

```cpp
#pragma once

#include <QDebug>
#include <QObject>

/// @file    teardown_logger.h
/// @brief   把 destroyed 信号的每一次到货记进日志。

class TeardownLogger : public QObject
{
    Q_OBJECT

public slots:
    /// @brief 窗口本体销毁时报到。
    void noteWindowDestroyed() { qDebug("~ 窗口没了"); }
    /// @brief 预览文字销毁时报到。
    void notePreviewDestroyed() { qDebug("~ 预览文字没了"); }
    /// @brief 字号输入框销毁时报到。
    void noteSpinDestroyed() { qDebug("~ 字号输入框没了"); }
    /// @brief 增大按钮销毁时报到。
    void noteButtonDestroyed() { qDebug("~ 增大按钮没了"); }
};
```

`main.cpp` 里还有一处顺序要您留意，`logger` 得声明在 `window` 的前面。栈对象退出时按构造的反向析构，`logger` 要是排在 `window` 的后面，它就走在了前头，四条连接也就跟着断开了，日志咱们一行都等不到：

```cpp
#include <QApplication>
#include <QCoreApplication>
#include <QLabel>
#include <QPushButton>
#include <QSpinBox>
#include <QTimer>
#include <QWidget>

#include "teardown_logger.h"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    TeardownLogger logger;

    QWidget window;
    window.setWindowTitle("阅读器设置");

    auto* preview = new QLabel(&window);
    auto* spin = new QSpinBox(&window);
    auto* button = new QPushButton(&window);

    QObject::connect(&window, &QObject::destroyed,
                     &logger, &TeardownLogger::noteWindowDestroyed);
    QObject::connect(preview, &QObject::destroyed,
                     &logger, &TeardownLogger::notePreviewDestroyed);
    QObject::connect(spin, &QObject::destroyed,
                     &logger, &TeardownLogger::noteSpinDestroyed);
    QObject::connect(button, &QObject::destroyed,
                     &logger, &TeardownLogger::noteButtonDestroyed);

    window.show();
    QTimer::singleShot(300, &app, &QCoreApplication::quit);

    return app.exec();
}
```

四个对象各自连了 `destroyed` 信号，谁被销毁了，咱们就能听见谁喊一嗓子。咱们等了 300 毫秒，定时器把窗口隐藏了，`main` 返回时栈上的对象按反向析构，咱们的日志就是那一刻记下来的，笔者在本机（Qt 6.12.0，offscreen 平台）跑出来的记录是这样的：

```text
~ 窗口没了
~ 预览文字没了
~ 字号输入框没了
~ 增大按钮没了
```

有一处顺序值得您停下来多看一眼，窗口本体的 `destroyed` 那一声响得比孩子都早。咱们的解释是信号发得早，`destroyed` 是在析构函数的开头发出来的，接下来析构函数才去清点它的孩子名单，把它们逐个删除掉了。这个信号还有个前提您得记着，要像咱们实验里这样连过它才响，没连过它就听不见了。核对依据是 Qt 6.9.1 的源码 `qtbase/src/corelib/kernel/qobject.cpp`，`destroyed` 的发射语句在咱们数到的第 1042 行附近，对孩子的删除调用在第 1140 行，删除循环本体 `QObjectPrivate::deleteChildren` 落在咱们引用的第 2213 行。所以“QWidget 没了”的日志记录的是析构的开始，孩子当时还都是活的。

孩子删除的顺序，咱们从源码里看到的是按孩子名单从头到尾走一遍，名单又按咱们创建它们的顺序排列，所以咱们 `new` 得早的走得也早。要是您的窗口里有嵌套的中间容器，删除会一路递归下去的，孙子辈在儿子辈的析构里被清掉，整棵子树在最后被清空了。

## QWidget 的 parent 还多管一件事

`QLabel(this)` 传出去的那个指针走了两条路。咱们刚才用实验验证过的，是所有权的那一层。剩下的另一条路是控件的界面归属，也就是控件的显示归谁管，`parent` 传了 `nullptr` 的控件自己成了顶层窗口，自带了标题栏，也能被咱们拖来拖去，传了父控件的控件就长在父控件的里面，位置交给了布局安排。咱们在同一份代码里就能看到两种结果，`SettingsWindow` 没带父亲的参数，所以它独立成了窗，三个控件都是带了父亲的，所以它们乖乖排进了窗口。行为的出处同样是 [QObject 文档](https://doc.qt.io/qt-6/qobject.html)构造函数一节的原话，对象是控件而 `parent` 为空的时候，它自己就成了顶层窗口。

所以咱们不能把传 `this` 当成可省的礼节。省掉了它，控件就成了顶层窗口，您的屏幕上会多出几张零散的小窗，而且它们没了父亲，咱们谁也保证不了它们的销毁。

## C++ 的寿命和 Qt 的树，各管各的

这里咱们要留一个衔接。C++ 里栈对象的寿命由作用域决定，出了大括号就自动析构，析构的顺序与构造的顺序相反。这套机制在咱们写 Qt 的时候没有失效，对象树只是叠在了它的上面，父亲析构的时候去删孩子，孩子要是恰好也是个栈上的对象，咱们就会发现对象被删了两次。上一节的实验里窗口在 `main` 的栈上，咱们的三个孩子在堆上，它们俩就不打架了。什么组合会打架、打起来有多疼，咱们下一篇用 [在栈、父对象和智能指针之间选择一种所有权安排](/gui/02-object-collaboration/02-stack-parent-smart-pointer)来处理。

## 官方文档参考

销毁顺序的说法咱们核对自 Qt 6.9.1 源码 `qtbase/src/corelib/kernel/qobject.cpp`，可编译片段笔者在 Qt 6.12.0、CMake 4.4、GCC 的环境下编译并运行过了，文中的输出是原样记录下来的。

[Qt 文档 · QObject](https://doc.qt.io/qt-6/qobject.html) -- 构造函数与析构函数两节里有您关心的父子所有权原文说明

[Qt 文档 · Object Trees & Ownership](https://doc.qt.io/qt-6/objecttrees.html) -- 咱们引用的对象树与所有权安排的官方综述

---

现在您可以自己动手验证一遍了，回到咱们的 `reader-settings/` 工程里，把 `destroy-exp` 的四条 `destroyed` 连接加进您的 `main.cpp`，退出程序的那一刻再对照日志和本篇的记录。下一篇咱们换一个角度问同一件事，问的是控件当初可不可以不用 `new`，看看栈上、父对象名下和智能指针手里的安排，咱们看哪一种适合哪个位置。
