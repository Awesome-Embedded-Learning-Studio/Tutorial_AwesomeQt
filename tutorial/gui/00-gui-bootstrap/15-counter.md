---
title: "做一个可以反复点击的计数器"
description: "把上一篇的开关按钮换成三个按钮：加一、减一、清零。计数住在 main 里的一个 int 中，三个 lambda 按引用捕获它并更新 QLabel，讲清替换位置、捕获的生命周期和负数状态。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 15 节
  variant: published
---

# 做一个可以反复点击的计数器

读完了[点一下按钮](/gui/00-gui-bootstrap/14-first-click)，见过按钮的选中状态怎样切换文字的可见性。它管的只有开和关两档。这一篇咱们把它换成一个小计数器：三个按钮分别加一、减一、清零，上面的标签显示当前计数。仍然在 HelloQt 工程的 main.cpp 里改，CMakeLists.txt 的内容不用动。读完了这一篇，您就能反复点按钮，让标签上的数加一、减一，也能一下子清回到 0 了。

## 把开关换成三个按钮

这一篇要改的地方都在 main.cpp。请您在开头多补一行 `#include <QString>`。然后在上一节留下的代码上，把 `QLabel label(...)` 那两行的内容换成下面的计数标签，把 `QPushButton button(...)` 到 `QObject::connect(...setVisible);` 那一整行的代码换成三个按钮和三段 connect，把 window.resize 的两个数 360 和 180 改成 400 和 160。这些地方的代码都改好之后，从 window 声明到 window.show() 之间的代码应该长成这样：

```cpp
QWidget window;
window.setWindowTitle("Qt 6 入门");
window.resize(400, 160);

int count = 0;

QLabel count_label(QStringLiteral("当前计数：0"), &window);
count_label.setGeometry(40, 24, 300, 30);

QPushButton add_button(QStringLiteral("加一"), &window);
add_button.setGeometry(40, 80, 96, 36);

QPushButton sub_button(QStringLiteral("减一"), &window);
sub_button.setGeometry(152, 80, 96, 36);

QPushButton reset_button(QStringLiteral("清零"), &window);
reset_button.setGeometry(264, 80, 96, 36);

QObject::connect(&add_button, &QPushButton::clicked, &window,
                 [&count, &count_label] {
                     if (count < 99) {
                         ++count;
                     }
                     count_label.setText(QStringLiteral("当前计数：%1").arg(count));
                 });
QObject::connect(&sub_button, &QPushButton::clicked, &window,
                 [&count, &count_label] {
                     if (count > -99) {
                         --count;
                     }
                     count_label.setText(QStringLiteral("当前计数：%1").arg(count));
                 });
QObject::connect(&reset_button, &QPushButton::clicked, &window,
                 [&count, &count_label] {
                     count = 0;
                     count_label.setText(QStringLiteral("当前计数：%1").arg(count));
                 });

window.show();
```

`QApplication app(argc, argv);` 和末尾的 `return app.exec();` 不用动，其他头文件保持原来的样子。跟上一节的写法相比，`button.setCheckable(true);` 与 `button.setChecked(true);` 这两行删掉了，`toggled` 到 `setVisible` 的连接也删掉了。也许您注意到了：三个按钮都没有再调用 `setCheckable(true)`，它们报告的只有 clicked，而不管选中与否。

## 计数住在 main 的一个整数里

上面比上一篇多了一个普通的 C++ 变量：`int count = 0;`。它不在 QWidget 的成员里，也不在 QLabel 的成员里，它就住在 main 的函数体里。三个按钮要改的是同一个数，所以咱们把这个数放在它们都能碰到的地方。QLabel `count_label` 是显示用的控件，`setText` 把新的字符串写到它上面。`QStringLiteral` 是 Qt 的字符串字面量宏，它产生的是一个 QString。`QStringLiteral("当前计数：%1")` 里的 `%1` 是占位符，`arg(count)` 把整数 count 填了进去。`%1` 指的是第一个替换位置，三段 connect 都用它拼出了文字。这个示例的计数范围是 -99 到 99。`int` 的值有上限和下限，到了 `INT_MAX` 再加一，或者到了 `INT_MIN` 再减一，都会造成溢出的结果。C++ 标准把它定为未定义行为的一种，所以两处增减都要在改 count 之前比较边界。

这一次 `QObject::connect` 的第三个参数是上下文对象 `&window`，第四个参数换成了一个用方括号包起来的 lambda。上下文对象销毁的时候 Qt 会自动断开这个连接。咱们可以把它看成 C++ 里写在表达式现场的小函数。`[&count, &count_label] { ... }` 里花括号那段就是它的函数体。它没有留下自己的名字，只在按钮发出 clicked 的时候被调用。

`clicked` 是 QAbstractButton 定义的信号，QPushButton 继承了它。它的签名里带了一个表示选中状态的 bool 值。咱们在方括号后的 lambda 没有写参数。Qt 允许槽或 lambda 少收信号多带的参数。点一下标着加一的按钮，`++count` 就会把共享的数加一，`setText` 再把新的值写到标签上。按减一按钮的时候，`--count` 就会把 count 的值减 1。按清零按钮的时候，count 的值就变回 0。

## 这些引用为什么不会悬空

咱们在方括号里写的 `&` 是按引用捕获的记号。三个 lambda 共用 main 里的两个变量。两个变量的名字是 count 和 count_label。每个 connect 的第四个参数都是一个小 lambda，它们抓的东西写在方括号里：`&count` 和 `&count_label`。

这里的引用不会悬空，因为被引用的东西一直活到程序退出。咱们把 window、count、count_label 声明在前面，三个按钮排在了它们的后面。函数返回的时候，局部对象按声明的逆序析构。最早析构的是三个按钮，那时的 count_label 和 count 都还在，最后才轮到 window 的析构。按钮析构了以后，它和窗口之间的连接也跟着断开，之后谁也不会再调用它们了。

这里的名字都在 main 里。app.exec() 一直不返回的时候，它们也就不会析构了。反过来想：要是把 count 放进一个很快返回的函数，又把它的引用捕获进一个还活着的按钮 lambda，等那个函数返回了以后，按钮再被点击的时候，就会读到一个不存在的 int 了。把这样的引用叫作悬空引用：程序可能读到了垃圾数，也可能直接崩掉了。所以，count 和 count_label 都必须是比连接活得久的东西。咱们把它们放在 main 里，让它们的生命延续到 app.exec() 返回之后。按钮析构的时候，连接就断开了。

咱们在方括号里只列了用得到的两个名字，没有写 `[&]` 那样一把抓的写法。少抓一个名字就少一份要核对的生命周期。

## 反复点几下，看数字跟不跟

咱们回到 HelloQt 的工程目录并重新构建、运行：

```bash
cmake --build build
./build/HelloQt
```

上面的 `./build/HelloQt` 适用于 Linux 单配置生成器。常见的生成器有 Unix Makefiles 和 Ninja。在 Windows 上用 MinGW 或 Ninja 的时候，程序的路径通常是 `build\HelloQt.exe`。用 Visual Studio 这类多配置生成器的时候，它的路径通常是 `build\Debug\HelloQt.exe`。请您按自己用的生成器选择路径。

窗口刚出来的时候，标签上显示了“当前计数：0”。连点三次 `加一` 按钮的时候，标签变成了“当前计数：3”。点一次 `减一` 按钮的时候，标签变成了“当前计数：2”。点 `清零` 按钮的时候，标签回到了“当前计数：0”。再点一次 `减一` 按钮的时候，标签上显示了“当前计数：-1”。这些数都在 -99 到 99 的范围里。笔者在 Qt 6.12.1 的离屏平台上让程序自己按了这些按钮，读到的文本开头是“当前计数：0”，后来依次显示了 3、2、0、-1。到了 99 再点加一，或者到了 -99 再点减一，count 的值都不变。

咱们这个示例的计数可以到 -99，所以负数还会显示。想改成减到 0 就停住的话，可以把 `--count` 前面的条件改成 `count > 0`。上限和下限的数值也可以自己换，检查边界的写法不要丢。

## 官方文档参考

笔者按 Qt 6.9.1 的官方文档核对过这一篇涉及的行为。

- [Qt 文档 · Signals & Slots](https://doc.qt.io/qt-6.9/signalsandslots.html) -- 信号、槽与 connect 的官方概述
- [Qt 文档 · QObject::connect](https://doc.qt.io/qt-6.9/qobject.html#connect) -- 用 lambda 接收信号的写法
- [Qt 文档 · QString::arg](https://doc.qt.io/qt-6.9/qstring.html#arg) -- 把 %1 换成数值
- [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6.9/qabstractbutton.html) -- clicked 信号的参数与按钮状态

下一节咱们读[把加法计算器搬进窗口](/gui/00-gui-bootstrap/16-addition)。
