---
title: "点一下按钮，让窗口里的文字发生变化"
description: "用 QPushButton 的 toggled 信号连到 QLabel 的 setVisible：把按钮变成能保持按下的开关，讲清 QObject::connect 的四个参数，看第一下点击藏起文字、第二下又让它回来。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 14 节
  variant: published
---

# 点一下按钮，让窗口里的文字发生变化

读完了[给窗口放上第一个按钮](/gui/00-gui-bootstrap/13-first-button)，把 QLabel 和 QPushButton 放进了 QWidget 窗口，按钮按下去还没有任何的反应。这一篇用 `QObject::connect` 把按钮的通知接到标签的显示开关上，让标签的文字跟着按钮来回切换。手里的 HelloQt 工程仍来自上一节，CMakeLists.txt 可以不动了。读完了这一篇，您点一下按钮的时候，窗口里的字就会藏起来，再点一下它又回来了。

## 让按钮成为一个开关

普通的 QPushButton 按一下只报告一次 clicked，松手以后恢复原来的样子。要是让它保留自己当前是选中还是没选中的状态，它就能起一个开关的作用。QPushButton 是 QAbstractButton 的子类。调用它的 `setCheckable(true)`，按钮就有了被选中的能力。再调用它的 `setChecked(true)`，让它一出来就处在选中的状态。请您在 main.cpp 开头补上一行头文件：

```cpp
#include <QObject>
```

咱们要在上一节那句 `button.setGeometry(40, 80, 120, 36);` 的后面、`window.show();` 的前面，添上下面的几行。

```cpp
button.setCheckable(true);
button.setChecked(true);

QObject::connect(&button, &QPushButton::toggled,
                 &label, &QLabel::setVisible);
```

按钮进入可选中状态的时候，它的选中状态每点一下翻转一次。翻转的时候会发出 `toggled(bool)` 信号。这个信号带了一个布尔值（bool 就是只取 true 和 false 两个值的类型）：翻到选中时是 true，而翻到没选中时是 false。QLabel 的 `setVisible(bool)` 刚好也收一个布尔值。传 true 的时候 label 显示出来。传 false 的时候 label 藏起来。咱们用 `QObject::connect` 把两者接上，label 的显示或隐藏就跟着按钮的翻转走。

Qt 把发出的通知叫作信号（signal），接收通知的函数叫槽（slot）。`toggled` 是 QAbstractButton 定义的信号，QPushButton 也继承了它。`setVisible` 是 QWidget 的一个成员函数，QLabel 也继承了它。咱们用到的信号和槽都是 Qt 现成写好的，不用自己声明新的。

## connect 的四个参数

这一行 connect 里的四个参数，咱们按位置一个一个看：

- 第一个参数 `&button`：发出通知的对象。
- 第二个参数 `&QPushButton::toggled`：它发出的信号。
- 第三个参数 `&label`：接收通知的对象。
- 第四个参数 `&QLabel::setVisible`：收到通知后要调用的槽。

前两个参数说了通知从哪来、信号叫什么，后两个参数说了通知送到哪、由哪个函数接住。咱们写的 `&button` 与 `&label` 前面都有一个 `&`，取的是对象地址。两个 `&` 后面跟着的 `QPushButton::toggled` 和 `QLabel::setVisible` 没有括号，指的是成员函数本身。

这里用的是 Qt 5 起支持的函数指针连接写法，传进 connect 的是信号和槽的成员函数指针。Qt 还有一种更早的字符串写法，用的是 `SIGNAL(...)` 和 `SLOT(...)` 宏。咱们在编译的时候就能看见每个参数的类型和每个返回值的类型。Qt 会检查信号和槽的参数是否兼容。槽或 lambda 的参数可以比信号少，多出来的参数会被忽略，`clicked(bool)` 接一个无参数的 lambda 就靠这个规则。参数的类型也要能按 Qt 的规则转换，否则 connect 的编译就会失败。这里的 `toggled` 带一个 bool，`setVisible` 的参数也收一个 bool，两边的类型对得上。眼下照着上面的四个参数写就行。

## 点一下，看它藏起来

咱们回到 HelloQt 的工程目录并重新构建、运行：

```bash
cmake --build build
./build/HelloQt
```

上面的 `./build/HelloQt` 适用于 Linux 单配置生成器。常见的生成器有 Unix Makefiles 和 Ninja。在 Windows 上用 MinGW 或 Ninja 的时候，程序的路径通常是 `build\HelloQt.exe`。用 Visual Studio 这类多配置生成器的时候，它的路径通常是 `build\Debug\HelloQt.exe`。请您按自己用的生成器选择路径。

窗口刚出来的时候，按钮处在选中的状态，文字还是看得见的。点一下按钮的时候，它翻到了没选中，`toggled` 发出了 false，label 就被藏了起来，窗口里只剩下了按钮。再点一下的时候，按钮回到了选中，`toggled` 发出了 true，文字又出来了。笔者在 Qt 6.12.1 上用离屏平台让程序自己点了两下，读到的结果是：开始的时候 checked 为 true，label 是可见的。点了一下以后 checked 为 false，label 就不可见了。再点一下以后 checked 变回了 true，label 又可见了。

漏掉 `setChecked(true)` 的时候，窗口刚出来的时候按钮就处在没选中的状态，第一下点击会把它翻到选中的状态，而 `setVisible(true)` 对一个本来就可见的标签没有变化。得点到第二下的时候才能看见文字藏起来。咱们把初始状态设成选中。第一下点击的时候标签就消失。

## 官方文档参考

笔者按 Qt 6.9.1 的官方文档核对了这一篇的行为。下面几条链接可以在遇到对应的名字时再回来查。

- [Qt 文档 · Signals & Slots](https://doc.qt.io/qt-6.9/signalsandslots.html) -- 信号、槽与 connect 的官方概述
- [Qt 文档 · QObject::connect](https://doc.qt.io/qt-6.9/qobject.html#connect) -- connect 的参数与函数指针写法
- [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6.9/qabstractbutton.html) -- setCheckable、setChecked 与 toggled
- [Qt 文档 · QWidget 的 visible 属性](https://doc.qt.io/qt-6.9/qwidget.html#visible-prop) -- setVisible 与控件的显示、隐藏

下一节咱们读[可以反复点击的计数器](/gui/00-gui-bootstrap/15-counter)。
