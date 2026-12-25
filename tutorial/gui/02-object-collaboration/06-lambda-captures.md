---
title: "连接成员函数和 Lambda 时，谁还在引用局部变量"
description: "把设置窗口的 increaseFontSize 改写成 Lambda，从捕获列表出发弄清按值捕获与引用捕获的差别，并用实验看到引用捕获在函数返回后的真实后果。"
current_status:
  title: 教材已成稿
  detail: 第 2 章 · 第 6 节
  variant: published
---

# 连接成员函数和 Lambda 时，谁还在引用局部变量

本篇接着第一卷第 3 篇的[《给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化》](/gui/01-first-window/03-increase-button-and-logs)里的设置窗口往下走。您已经会用 `connect` 把按钮的 `clicked` 连到成员函数上，也知道编译器怎么检查新式连接的类型。咱们本篇要把 `increaseFontSize` 改写成 Lambda，顺路把捕获列表里藏的寿命问题摊开来讲，改完之后咱们的工程照常编译运行，您还会拿到两个独立的小实验，其中一个是能复现的读坏内存现场。

Qt 的行为以 6.9.1 的源码为准核对。这些片段在咱们本篇的机器上用 Qt 6.12.0 编译通过了，命令与输出都由笔者照实贴在正文里。

## 三行的槽函数，一个 Lambda 就写完

咱们翻开共用的 `reader-settings/settings_window.cpp`，按钮的连接目前长成下面的样子：

```cpp
connect(increase_button_, &QPushButton::clicked,
        this, &SettingsWindow::increaseFontSize);
```

对应的成员函数在文件末尾，笔者把它贴了出来：

```cpp
void SettingsWindow::increaseFontSize()
{
    font_size_spin_->setValue(font_size_spin_->value() + 2);
}
```

逻辑只有短短的一行，却要咱们在头文件里声明、在源文件里实现，名字占了两个地方。到了 C++11，`connect` 的最后一格就可以直接放一个 Lambda 了，咱们把它就地写出来：

```cpp
connect(increase_button_, &QPushButton::clicked, this, [this]() {
    font_size_spin_->setValue(font_size_spin_->value() + 2);
});
```

接着咱们删掉头文件里的 `void increaseFontSize();` 声明和源文件里的函数体，然后咱们在工程目录里重新构建一次：

```bash
cmake -B build && cmake --build build
```

笔者的编译干净通过了。`./build/reader-settings` 跑起来了之后，咱们点几下按钮，字号照旧一格一格地往上走。功能上没有变化的地方，变化的是它的形状：逻辑搬到了连接的地方，读代码的人在 `connect` 这一行就能看到按下按钮之后发生了什么，不用再跳到另一个函数了。

方括号里的 `this` 是新东西，它的名字叫捕获列表。咱们接下来把这一对括号讲清楚，因为它正是本篇标题里问的事。

## 捕获列表决定 Lambda 能用谁

Lambda 本质上是一个临时的函数对象，它住在连接发生的地方，却引用着外围作用域里的名字。C++ 要求函数对象在方括号里声明它想怎么拿到外围的变量：`[this]` 拿到当前对象的地址，`[step]` 把局部变量 `step` 复制了一份存进 Lambda 里，`[&step]` 只存 `step` 的引用。咱们把这段声明读进脑子里，后面的内容全都用得上它。

写法上的三种形式都合法，编译器不会拦您，差别全在寿命的长短上。咱们分开看：`this` 指向的对象活得跟窗口一样长，窗口只要还是活着的，Lambda 里的成员就是有效的。 `font_size_spin_` 就是有效的。按值捕获的副本归 Lambda 自己所有，外围变量死掉了它也活着。引用捕获最省的是内存，但它押上的是外围变量的寿命，变量一旦销毁了，引用就悬在了半空。

咱们在读者自己的工作目录里建一个独立小工程 `lambda-capture-experiment`，亲眼看一遍引用捕获的下场。笔者把 `main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QPushButton>
#include <QTimer>

class Bench : public QObject
{
    Q_OBJECT

public:
    void arm()
    {
        int step = 2;
        connect(&button_by_ref_, &QPushButton::clicked, this, [&step]() {
            fprintf(stderr, "reference capture, step = %d\n", step);
        });
        connect(&button_by_value_, &QPushButton::clicked, this, [step]() {
            fprintf(stderr, "value capture, step = %d\n", step);
        });
    }

    void fire()
    {
        button_by_ref_.click();
        button_by_value_.click();
    }

    QPushButton button_by_ref_;
    QPushButton button_by_value_;
};

#include "main.moc"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    Bench bench;
    bench.arm();
    QTimer::singleShot(0, &bench, [b = &bench]() { b->fire(); });
    QTimer::singleShot(100, &app, &QCoreApplication::quit);
    return app.exec();
}
```

`CMakeLists.txt` 跟设置窗口的写法一样，您把项目名换成 `lambda-capture-experiment` 就能直接用。这里的时序值得咱们停下来看一眼：`arm()` 里两个 Lambda 连接成功后就返回了，栈上的局部变量 `step` 随之销毁了。真正的点击发生在事件循环里，离 `arm()` 的返回已经隔了一个完整的往返。咱们运行程序，笔者机器上的输出是：

```text
reference capture, step = 32764
value capture, step = 2
```

按值捕获打印的 2 是对的。引用捕获打出来的 32764 是垃圾，那个位置早就不归 `step` 了，读到的字节纯属偶然。运气好的一面是它只是读错数，标准对访问已销毁变量的定位是未定义行为，换一天编译器、换一个优化级别的话，它就可能崩掉咱们的进程，也可能不声不响地把错值写进逻辑里。您机器上打出来的数字多半跟 32764 不一样，因为您读到的是同一块栈内存里的随机内容。

回到设置窗口的场景。`[this]` 之所以安全，是因为接收者参数填了 `this`，连接的寿命跟窗口绑在了一起，Lambda 不会在窗口死了之后还被调用。但只要 Lambda 里引用了 `this` 以外的局部变量，咱们面前就还是同一个陷阱。

## 带接收者的四参数写法给 Lambda 上保险

`connect` 有一个四个参数的重载，它的形状是发送者、信号、接收者、函数体。前面两个实验都用了它，第三个参数就是接收者了，官方文档里的说法是 context。它替咱们干两件事：一是决定回调在哪个对象的事件循环里执行，跨线程的场合它会变成关键，《让长任务可以中断》那一卷里的《从哪个线程发出信号，槽又在哪个线程执行》会展开它的用法。二是连接是跟着接收者一起消失的，接收者一销毁了，Qt 就自动把对应的连接断掉。

咱们再建一个 `context-connect-experiment` 工程来验证第二件事，笔者把 `main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QObject>
#include <QPushButton>
#include <QTimer>

class Preview : public QObject
{
    Q_OBJECT

public:
    void showStep(int v) { fprintf(stderr, "preview shows step = %d\n", v); }
};

#include "main.moc"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    QPushButton button;

    auto* preview = new Preview;
    QObject::connect(&button, &QPushButton::clicked, preview, [preview]() {
        preview->showStep(2);
    });

    QTimer::singleShot(0, [&button, preview]() {
        fprintf(stderr, "-- click while preview alive\n");
        button.click();
        fprintf(stderr, "-- deleteLater the context object\n");
        preview->deleteLater();
    });
    QTimer::singleShot(50, [&button]() {
        fprintf(stderr, "-- click after context gone\n");
        button.click();
        fprintf(stderr, "-- still alive, no crash\n");
    });
    QTimer::singleShot(100, &app, &QCoreApplication::quit);
    return app.exec();
}
```

`preview` 在 Lambda 里被引用捕获了，然后又被延迟删除了。要是连接没有随接收者的销毁一起断掉，第二次点击就会是一次对已释放内存的读取。咱们实际跑下来，输出是这样的：

```text
-- click while preview alive
preview shows step = 2
-- deleteLater the context object
-- click after context gone
-- still alive, no crash
```

第二次点击什么都没发生，程序安静地退出了。接收者死了，连接也跟着死了，Lambda 根本没有机会执行了，捕获列表里写了什么也就不再要紧了。咱们多写一个参数，换来的确定性比省下的敲键值钱得多。

不带接收者的三参数 `connect` 也是合法重载，可是在这样的写法下，Lambda 悬空了就没有任何东西替它收尾。官方文档如今明确建议咱们带上接收者，还提供了 `QT_NO_CONTEXTLESS_CONNECT` 宏，定义它就能把三参数的写法整个禁掉，这段说明笔者在 [connect 的文档页](https://doc.qt.io/qt-6/qobject.html#connect-4)里核对过了。

## 现在窗口里是什么样子

您的设置窗口里，`increaseFontSize` 已经从成员函数变成了带接收者的 Lambda，头文件里少了一个声明，`settings_window.cpp` 里按钮的连接一望即知。咱们把窗口跑起来点一遍按钮，字号到 48 磅封顶的行为跟改写之前一致。下一篇是咱们的[《换一份文档，怎样撤掉旧连接又不影响其他窗口》](/gui/02-object-collaboration/07-replace-connection-safely)的那一篇，咱们处理另一头的问题：窗口不止一个、连接不止一条的时候，怎么把其中一条干干净净地撤掉，又不碰坏别人的。

- [Qt 文档 · QMetaObject::Connection](https://doc.qt.io/qt-6/qmetaobject-connection.html)：连接句柄的语义说明。
- [Qt 文档 · QObject::connect](https://doc.qt.io/qt-6/qobject.html#connect-4)：带接收者的四参数重载。
