---
title: "从鼠标按下到预览更新"
description: "咱们在增大按钮上做按下、移出、松开的对照实验，比较 pressed 与 clicked 两份日志的差别，把字号加大的动作接在 clicked 上，并看到字号到上限后预览不再变化。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 从鼠标按下到预览更新

咱们回到操作的一线，假定您手里的 `reader-settings/` 已经照着第一卷搭好，增大按钮也连上了日志和槽。工具链还是您用熟的 Qt 6 加 CMake 加 C++17。等您读完这一篇，您就要能说出鼠标事件、信号、槽各自管哪一段了，也就是按下、点击、动作三步的分界画在哪里，并且亲眼见过字号到了上限之后再点按钮时咱们的预览为什么不动。行为核对咱们用的基线是 Qt 6.9.1 的源码与官方文档，实验片段笔者在 Qt 6.12.0 上编译运行过，版本差异笔者会当场注明。

## 两份日志的对照

咱们造一个小工程 `mouse-exp`，咱们的日志槽放在一个小类里，`signal_logger.h` 的全文放在下面了：

```cpp
#pragma once

#include <QDebug>
#include <QObject>

/// @file    signal_logger.h
/// @brief   把按钮的 pressed、released、clicked 各记一声。

class SignalLogger : public QObject
{
    Q_OBJECT

public slots:
    /// @brief 记一次按下。
    void logPressed() { qDebug("pressed"); }
    /// @brief 记一次松开。
    void logReleased() { qDebug("released"); }
    /// @brief 记一次点击。
    void logClicked() { qDebug("clicked"); }
};
```

`main.cpp` 咱们只留建按钮和连接的活儿：

```cpp
#include <QApplication>
#include <QPushButton>

#include "signal_logger.h"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QPushButton button("增大字号");
    button.show();

    SignalLogger logger;
    QObject::connect(&button, &QPushButton::pressed,
                     &logger, &SignalLogger::logPressed);
    QObject::connect(&button, &QPushButton::released,
                     &logger, &SignalLogger::logReleased);
    QObject::connect(&button, &QPushButton::clicked,
                     &logger, &SignalLogger::logClicked);

    return app.exec();
}
```

接下来就是您自己的手上场了。咱们做两组操作，第一组是您平时的直接点击，也就是按下去之后在按钮上松开的样子。第二组是咱们按住左键不放的版本，把指针移出了按钮再松开。咱们两组各做一次就好，您盯着终端看咱们的日志，笔者把自己那次操作的原样记录贴在这里了：

```text
pressed
released
clicked
----
pressed
released
```

第一组的三条全响了，第二组只有 `pressed` 和 `released` 响了，`clicked` 缺席了。咱们这一篇要追的就是缺下的那一声。

## 按钮内部怎么分这三步

咱们到 Qt 6.9.1 的源码里看按钮怎么处理鼠标，文件是咱们要翻的 `qtbase/src/widgets/widgets/qabstractbutton.cpp`。鼠标按下的时候，`mousePressEvent`（第 937 行）把按钮标成了按下的状态，`pressed` 就发出来了。您按住不放移动指针时，`mouseMoveEvent`（第 985 行）会检查咱们的指针还在不在按钮的范围里，一旦离开了范围，按下的状态就被它撤掉了，跟着 `released` 也发出来了。鼠标松开的时候，就轮到 `mouseReleaseEvent`（第 956 行）分两路处理了，指针还在按钮上就算咱们完成了一次点击，私有的 `QAbstractButtonPrivate::click()`（第 345 行）经 `emitClicked`（第 377 行）在第 381 行发出 `clicked`，`released` 也是这一路带出来的。指针已经移出去了，它就只把按下的状态撤掉，一个信号也不发给咱们。

所以第二份日志缺 `clicked` 的原因咱们看清了，点击这个概念在 Qt 里是按下和松开都发生在按钮上才算数的。这个安排其实是给用户留退路，您按下去又反悔了，把咱们的指针拖出来再松手，动作就不会执行了。官方文档对 `clicked` 的说明同样是按下加释出的这样一个组合，出处见 [QAbstractButton 文档](https://doc.qt.io/qt-6/qabstractbutton.html)的信号说明。

## 增大字号为什么接在 clicked 上

第一卷咱们写的连接是这样的：

```cpp
connect(increase_button_, &QPushButton::clicked,
        this, &SettingsWindow::increaseFontSize);
```

现在您能说出咱们给增大按钮挑的连接选得对在哪里了。字号加大是有后果的动作，咱们的预览马上会变，把它接在 `clicked` 的身上之后，用户拖出去反悔的那一路就永远不会触发它了。要是当初接在了 `pressed` 上，按下那一刻预览就变了，移出去松手咱们也没法撤回。信号与槽本身的语法咱们在 [信号与槽](/beginner/01-qtbase/02-signal-slot) 里已经练过了，这一篇补的是发射时机这半边。

## 到了 48 再点一次，咱们只补一句

咱们把字号点到 48 之后再点增大按钮，预览就不动了，`valueChanged` 也就一声不响了，这个现象和它的机制咱们在第一卷第 6 篇已经拿源码核过一遍了，`setValue` 把越界的值夹回了 48，数值在咱们眼前没有变，信号也就没有发出来了。咱们这里只补一个本篇的新观察，`clicked` 还是每一下都照发的，按钮的点击和输入框的通知各走各的路，沉默的只有后者。

## 三段各自管什么

走完整条链之后咱们可以分工了。鼠标事件这一段归控件的内部管，它替咱们辨认手势，决定咱们的手势算不算一次点击，咱们通常不用插手。信号这一段是控件对外的广播，`pressed` 报的是按下，`released` 报的是松开，`clicked` 报的是一个确认过的点击，咱们挑自己关心的那一声来听就好。槽这一段才是咱们自己的业务，字号加大、预览刷新都是在这里做的。哪个信号带什么后果，咱们挑的时候想清楚了，连接写对了，反悔的路径和上限的静默就都由 Qt 替咱们守住了。

## 官方文档参考

本篇的两份日志与夹值输出笔者都在 Qt 6.12.0、CMake 4.4、GCC 的环境下实测过，按钮与输入框的行为核对自 Qt 6.9.1 源码 `qtbase/src/widgets/widgets/` 下的 `qabstractbutton.cpp` 与 `qspinbox.cpp`。

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 咱们关心的 `pressed`、`released` 与 `clicked` 的发射时机说明

[Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html) -- 您要查的 `value` 属性的取值范围与 `valueChanged` 的说明

---

您可以在自己的 `reader-settings/` 里复做咱们的实验，给三个信号都接上您自己的日志，按住移出松手之后看您的第二份日志，再把字号点到 48 之后您多点几次，对照 `clicked` 与 `valueChanged` 谁响了谁没响。下一篇咱们问一个更底层的问题，这些信号和槽靠什么活着，也就是 `app.exec()` 里的那圈事件循环，以及耗时操作把它拖住时窗口的样子。
