---
title: "两个控件互相改值，怎样避免一轮又一轮通知"
description: "把 QSlider 和 QSpinBox 接成双向同步，实验看到值相等不发信号让链子自己收敛、QSignalBlocker 何时上场，以及映射不自逆时通知环怎样跑飞。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 两个控件互相改值，怎样避免一轮又一轮通知

本篇咱们来搭一个经典的双向同步：一个 `QSlider` 和一个 `QSpinBox` 显示同一个数值，拖动滑杆的时候，输入框跟着变了，在输入框里改了数的话，滑杆也会跟着走的。听起来是简单的，可两个控件互相改了值，通知会不会一轮接一轮地转下去，这正是本篇要亲手回答的问题。结束时您手里会有本篇建的两个可复现的实验工程了，其中一个收敛了、另一个跑飞了，两端程序笔者都实际运行过了。

Qt 的行为以 6.9.1 的源码为准核对，本篇的片段在笔者机器上用 Qt 6.12.0 编译通过了，输出也是笔者照实贴在正文里的。

## 双向同步的最简写法

咱们照直觉写。两个控件的取值范围都设成 8 到 48，初值都定成 12 的话，然后把彼此的 `valueChanged` 连到对方的 `setValue` 上。您在自己的工作目录里建一个 `notification-loop` 工程，`CMakeLists.txt` 照设置窗口的写法改个项目名，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QSignalBlocker>
#include <QSlider>
#include <QSpinBox>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QSlider slider(Qt::Horizontal);
    slider.setRange(8, 48);
    slider.setValue(12);
    QSpinBox spin;
    spin.setRange(8, 48);
    spin.setValue(12);

    int slider_signals = 0;
    int spin_signals = 0;
    QObject::connect(&spin, &QSpinBox::valueChanged, &app, [&](int v) {
        ++spin_signals;
        slider.setValue(v);
    });
    QObject::connect(&slider, &QSlider::valueChanged, &app, [&](int v) {
        ++slider_signals;
        spin.setValue(v);
    });

    fprintf(stderr, "-- set spin to 20, naive two-way sync\n");
    spin.setValue(20);
    fprintf(stderr, "slider signals = %d, spin signals = %d, slider = %d, spin = %d\n",
            slider_signals, spin_signals, slider.value(), spin.value());

    slider_signals = 0;
    spin_signals = 0;
    fprintf(stderr, "-- set spin to 20 again, value unchanged\n");
    spin.setValue(20);
    fprintf(stderr, "slider signals = %d, spin signals = %d\n",
            slider_signals, spin_signals);

    slider_signals = 0;
    spin_signals = 0;
    fprintf(stderr, "-- set spin to 32 with QSignalBlocker\n");
    {
        QSignalBlocker blocker(spin);
        spin.setValue(32);
    }
    fprintf(stderr, "slider signals = %d, spin signals = %d, slider = %d, spin = %d\n",
            slider_signals, spin_signals, slider.value(), spin.value());

    return 0;
}
```

连接用的还是上一篇推荐的四参数写法，接收者填了 `app`，Lambda 的寿命就被绑在了应用程序上，这一点与第 6 篇讲过的判断一致。两个计数器分别数两条通知在一场同步里各走了几趟，笔者构建运行之后看到的是：

```text
-- set spin to 20, naive two-way sync
slider signals = 1, spin signals = 1, slider = 20, spin = 20
-- set spin to 20 again, value unchanged
slider signals = 0, spin signals = 0
```

头两行有点反直觉：两条通知都只走了一趟，环并没有真的转起来。咱们把过程摊开来看就明白了。`spin.setValue(20)` 发了 `valueChanged(20)`，处理函数把滑杆设成了 20，滑杆跟着发自己的 `valueChanged(20)`，处理函数又调用了 `spin.setValue(20)`。可这时输入框已经是 20 了，值并没有发生过任何的变化，咱们再看下一步就懂了，`setValue` 这时什么信号都不发，环在这一步断了。那道闸门装在 Qt 的源码里：对照 6.9.1 的 `qabstractspinbox.cpp`，`QAbstractSpinBoxPrivate::setValue` 收到的是 `EmitIfChanged` 策略，只在新旧值不相等时才发射信号的，`QSlider` 底下的 `QAbstractSlider` 也是同样的约定。第二组的计数干脆是零，重复设同一个值的话，一条信号都没有的，这就是等值不发信号替咱们省下的工夫。

## 显式阻断什么时候上场

等值闸门管住的是“值没变”的情形，管不住的是“值变了但咱们不想让人听见”的情形。程序初始化或者批量恢复设置的时候，咱们经常要给控件赋值，却不想触发连接好的回调，`QSignalBlocker` 就是干这件事的，它的说明在 [Qt 文档 · QSignalBlocker](https://doc.qt.io/qt-6/qsignalblocker.html) 里。它是作用域形式的守卫，构造的时候它会阻断对象的一切信号，作用域结束的时候呢，它再恢复原来的状态，官方文档称它是 `blockSignals()` 的异常安全包装。

咱们把输入框挡住，再把它设成了 32。笔者实际运行看到的输出是这样的：

```text
-- set spin to 32 with QSignalBlocker
slider signals = 0, spin signals = 0, slider = 20, spin = 32
```

信号确实是一条都没有走的，但请您留意末尾的两个数：输入框到了 32，滑杆却还停在 20 的位置。阻断把双向同步也一起挡住了，这是它和等值闸门的本质区别。等值闸门只拦住值不变的通知，该同步的照常同步，显式阻断是把一切通知都掐掉的，同步得咱们自己动手补，比如阻断期间咱们干脆同时设两个控件，或者等咱们解除了阻断，再由咱们手动把另一个控件带过来。另外文档里还有一句要紧的话：被阻断期间发出的信号不会被缓存，错过就是错过了。

## 跑飞版的对照实验

双向同步还有一道更深的暗流：等值闸门能断掉环，前提是环转了一圈之后值能回到原处。要是两个方向的处理函数各自带了一点偏移，值每转一圈都变一次的话，闸门就永远等不到机会了。笔者写了一个跑飞版，两个方向的映射都是“加 2，到 48 就回 8”，咱们在 `notification-loop` 旁边再建一个 `runaway-loop` 工程，`main.cpp` 完整地给出：

```cpp
#include <QApplication>
#include <QSlider>
#include <QSpinBox>

// 到 48 就回到 8，其余加 2，转一圈回不到原值
static int bump(int v)
{
    return v == 48 ? 8 : v + 2;
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QSlider slider(Qt::Horizontal);
    slider.setRange(8, 48);
    slider.setValue(12);
    QSpinBox spin;
    spin.setRange(8, 48);
    spin.setValue(12);

    QObject::connect(&spin, &QSpinBox::valueChanged, &app, [&](int v) {
        slider.setValue(bump(v));
    });
    QObject::connect(&slider, &QSlider::valueChanged, &app, [&](int v) {
        spin.setValue(bump(v));
    });

    spin.setValue(13);
    return 0;
}
```

初值定的是 12，起步却要咱们写成 13，这里头是有讲究的：初值已经是 12 的话，`setValue(12)` 就一条信号都不发了，环根本就没有被启动的机会了，咱们造成了第一次真正的变化，环才转得动起来了。`bump` 函数只有两行的，做一次加了 2 的运算，到顶了就绕回 8。程序是从 12 起步的，13 发出去之后 13 变了 15 再变 17，一路爬到 48 又跳回了 8，每个新值都不等于当前的值，闸门每一步都放行了。咱们看这个映射，它转一圈是回不到原值的，环就永远停不下来了，栈被一层又一层的递归调用给耗尽了。笔者运行的结果是程序连一行输出都没来得及打印，shell 报了 Segmentation fault，进程以段错误收了场，退出码是 139 的。读者照清单里的代码跑，应当也能在您自己的机器上复现这个崩溃的。

这一版的价值在于它划出了边界。咱们平时写的同步几乎都收敛，因为同步本身就是恒等的映射，转一圈就回到了原值。可只要有人在处理函数里加了换算、取整或者别的偏移，环就可能在不知不觉间变成了跑飞版。写双向同步时的自查就落在两处：映射是不是恒等的，处理函数里除了改对方还有没有别的副作用。拿不准的时候，咱们把其中一侧包进 `QSignalBlocker`，环就从根上断掉了。

## 跑飞之后，咱们的自查落在哪

现在您手里有本篇建的两个实验工程了：`notification-loop` 让您亲眼看到等值闸门与显式阻断的分工，`runaway-loop` 让您看到环跑飞的现场。咱们把滑杆装进设置窗口里并不算难，难的是咱们得记牢值相等不发信号的约定，也难在阻断会把同步一起挡住的这一点上。本卷到这一篇就收束了，窗口里的对象怎么协作这个话题，从所有权讲到了连接，从销毁讲到了类型的辨认，咱们都走过一遍了。

- [Qt 文档 · QSignalBlocker](https://doc.qt.io/qt-6/qsignalblocker.html)：作用域式的信号阻断与它的恢复时机。
- [Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)：滑杆的 `valueChanged` 与取值范围。
