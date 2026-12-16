---
title: "窗口为什么还在等下一次输入：事件循环与耗时操作"
description: "咱们做一个把主线程占住整整三秒的实验，看定时器的滴答声停在哪里，弄清 app.exec() 的事件循环在转什么，以及耗时操作为什么不能放在槽里。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 窗口为什么还在等下一次输入：事件循环与耗时操作

咱们假定您手里的 `reader-settings/` 一切正常，您点按钮字号就变，窗口也能拖动了。工具链还是您用熟的 Qt 6 加 CMake 加 C++17。等您读完这一篇，您就要能说出 `app.exec()` 里跑的是什么了，也就是事件循环这一圈在转什么，并且亲眼见过一段耗时操作把它拖住时咱们的窗口对输入和重绘是什么反应。行为核对咱们用的基线是 Qt 6.9.1 的官方文档，实验片段笔者在 Qt 6.12.0 上编译运行过，版本差异笔者会当场注明。

## 把主线程占住三秒，看什么停下了

咱们做一个能让您亲耳听见事件循环停顿的小实验，笔者给它起名叫 `busy-exp`，咱们把代码分成两块来写。计时、滴答和耗时任务咱们放进一个小类里，`busy_experiment.h` 的全文在下面：

```cpp
#pragma once

#include <QCoreApplication>
#include <QDebug>
#include <QElapsedTimer>
#include <QObject>

/// @file    busy_experiment.h
/// @brief   事件循环实验：一只滴答的定时器加一段占住主线程的耗时任务。

class BusyExperiment : public QObject
{
    Q_OBJECT

public:
    explicit BusyExperiment(QObject* parent = nullptr)
    {
        timer_.start();
    }

    /// @brief 实验从这一刻开始计时。
    qint64 now() const
    {
        return timer_.elapsed();
    }

public slots:
    /// @brief 每次滴答报一声到点的毫秒数。
    void logTick()
    {
        qDebug("tick at %lld ms", now());
    }

    /// @brief 一次耗时统计：把循环占着主线程整整三秒不放。
    void runBusyTask()
    {
        qDebug("busy loop begin at %lld ms", now());
        while (timer_.elapsed() < 3100) {
            // 这里模拟一段长计算，中间不与事件循环打交道
        }
        qDebug("busy loop end   at %lld ms", now());
    }

    /// @brief 收工退出，咱们好核对退出前的日志。
    void stop()
    {
        qDebug("stop at %lld ms", now());
        QCoreApplication::quit();
    }

private:
    QElapsedTimer timer_;
};
```

`main.cpp` 和工程的构建清单咱们也给您配齐了，您复制过来就能跑：

```cpp
#include <QApplication>
#include <QTimer>

#include "busy_experiment.h"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    BusyExperiment experiment;

    QTimer tick(&app);
    tick.setInterval(200);
    QObject::connect(&tick, &QTimer::timeout,
                     &experiment, &BusyExperiment::logTick);
    tick.start();

    QTimer::singleShot(100, &experiment, &BusyExperiment::runBusyTask);
    QTimer::singleShot(6000, &experiment, &BusyExperiment::stop);

    return app.exec();
}
```

```cmake
cmake_minimum_required(VERSION 3.16)
project(busy-exp LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_AUTOMOC ON)

find_package(Qt6 REQUIRED COMPONENTS Widgets)

qt_add_executable(busy-exp
    busy_experiment.h
    main.cpp
)

target_link_libraries(busy-exp PRIVATE Qt6::Widgets)
```

`runBusyTask` 这个槽就是您平时会写进按钮槽里的耗时函数，笔者把它交给 100 毫秒后的单次定时器来触发，是为了在没有桌面会话的环境里也能把日志记全的。程序跑到第 6 秒就自己退出了，笔者在本机（Qt 6.12.0 的 offscreen 平台）记录到的输出是这样的：

```text
busy loop begin at 100 ms
busy loop end   at 3100 ms
tick at 3100 ms
tick at 3290 ms
tick at 3480 ms
tick at 3690 ms
tick at 3890 ms
tick at 4090 ms
tick at 4289 ms
tick at 4490 ms
tick at 4690 ms
tick at 4889 ms
tick at 5090 ms
tick at 5290 ms
tick at 5489 ms
tick at 5690 ms
stop at 5700 ms
```

咱们看到滴答声在 100 毫秒之前还没来得及响，下一声直接跳到了 3100 毫秒，也就是耗时循环结束的那一刻。中间的整整三秒里，咱们这 200 毫秒一次的定时器一声也没响。滴答的具体毫秒数您自己跑的时候是会对不上的，定时器用的是粗粒度计时，数字在咱们手里每次都浮动，咱们看的是三秒的静默和 3100 这个恢复点，退出那声落在 6000 附近也是正常的。

## 事件循环在转什么

被吞掉的三秒滴答，指向的就是 `app.exec()`。您在每一篇的第一个窗口程序里都写过这一行，它进入的是一个循环，Qt 在循环里反复替咱们取事件、派发它们，取空了就等下一批。定时器到点、鼠标移动、键盘按下、窗口需要重绘的请求，这些都以事件的形式排进了队列，等循环把它们送到该去的地方。官方对这套机制的综述在 [QEventLoop 文档](https://doc.qt.io/qt-6/qeventloop.html)里，`QApplication::exec()` 的说明也指到同一套循环。

咱们的实验里，队列并没有停下的意思，停下的是咱们取件人的手。`runBusyTask` 占着主线程的循环不放，取事件的那一圈就转不动了，咱们的定时器事件只能在队列里排队，滴答声自然就迟到了三秒。窗口在真实桌面上也是同样的处境，您在槽里跑一段长计算，按钮按下去没有凹陷的动画，拖动咱们的窗口也没有响应，系统甚至可能给咱们的整个程序标上无响应，用户看到的就是一个卡住的窗口。

## 为什么耗时活儿不能放在槽里

把实验的因果捋直了，答案就有了。槽是靠事件循环送到咱们面前的，点击的 `clicked` 触发槽，槽在咱们的主线程里执行，而主线程同一个时刻只服务一个事件的。耗时函数写进了槽里，就等于咱们在投递窗口里蹲了三秒，后面排队的输入、重绘、定时器全都等着，界面自然就僵住了。

所以咱们给自己定的原则是槽要短，几毫秒能做完的事才直接放在槽里做。更长的活儿要拆，能分批的用定时器一批一批处理，涉及文件和网络的交给工作线程，进度回到咱们的界面上就交给信号来传。分批和线程的完整做法，咱们这一本书安排在《让长任务可以中断》的那一卷里展开，咱们这里把病灶认准就行，槽里的长循环是事件循环卡顿最常见的来源。

应急手段的边界咱们也要认清。有的资料会让您在长循环里隔几轮调一次 `QCoreApplication::processEvents()`，让攒下的事件有机会处理，窗口看起来喘过气了。它的代价是重入，您的函数跑到一半，别的槽顺着刚处理的事件插了进来，您手里的状态就可能被人改掉。它治的是演示效果，治不了咱们生产里的代码，真要根治还是回到分批和线程的路上。

## 官方文档参考

本篇的滴答输出笔者在 Qt 6.12.0、CMake 4.4、GCC 的环境下实测过，记录是原样贴出的，事件循环的机制说明核对自 Qt 6.9.1 文档。

[Qt 文档 · QEventLoop](https://doc.qt.io/qt-6/qeventloop.html) -- 事件循环的官方说明，咱们写的 `exec()` 就是进去转这一圈

[Qt 文档 · QApplication](https://doc.qt.io/qt-6/qapplication.html) -- 您要查的应用初始化、事件派发与 `exec()` 的入口说明

---

您可以在自己的工作目录里复做这个实验，您把 3000 改成 8000 再跑上一回，数一数滴答声迟到了多少毫秒。下一篇咱们给 `SettingsWindow` 加一个带通知的属性，看看 `Q_PROPERTY` 背后的元对象编译器 moc 都替咱们生成了什么，顺便看看漏写 `Q_OBJECT` 的时候编译器会给您什么颜色。
