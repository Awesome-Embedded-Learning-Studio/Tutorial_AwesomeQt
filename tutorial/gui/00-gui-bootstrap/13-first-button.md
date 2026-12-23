---
title: "给窗口放上第一个按钮"
description: "在 HelloQt 里把 QLabel 当窗口换成 QWidget 当窗口，再放上 QLabel 和 QPushButton：局部对象的声明顺序、父子关系、setGeometry 的四个数分别管什么。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 13 节
  variant: published
---

# 给窗口放上第一个按钮

上一节[让一行文字出现在桌面上](/gui/00-gui-bootstrap/12-hello-qt)让一个 QLabel 自己当了窗口，显示了一行字。接下来的任务是在同一个窗口里再放一个按钮，QLabel 就不合适了，它的用途只有显示文字。这一篇咱们换一个普通的 QWidget 当窗口来放文字和按钮，改动仍然落在 HelloQt 工程的 main.cpp 上，CMakeLists.txt 的内容不用动。读完了这一篇，您会看到一个标题为“Qt 6 入门”的窗口，上面放了一行字，下面放了一个写着“点一下”的按钮。

## 换一个 QWidget 当窗口

上一个版本里的 `QLabel label` 没有父控件，所以它自己就是窗口。这一篇的目标是把窗口和文字分开：`QWidget window` 是窗口，`QLabel label` 和 `QPushButton button` 是窗口里的两个控件。请您在 main.cpp 开头多加两个头文件：

```cpp
#include <QPushButton>
#include <QWidget>
```

请您把上一篇创建 QLabel 的那段换成下面这样。`QApplication app(argc, argv);` 和末尾的 `return app.exec();` 照旧保留：

```cpp
QWidget window;
window.setWindowTitle("Qt 6 入门");
window.resize(360, 180);

QLabel label("Qt 6 的第一行字", &window);
label.setGeometry(40, 24, 280, 30);

QPushButton button("点一下", &window);
button.setGeometry(40, 80, 120, 36);

window.show();
```

咱们看 `QWidget`，它是一扇普通的窗口，本身没有显示文字的能力。`window.setWindowTitle(...)` 给窗口设了标题，`window.resize(360, 180)` 给它一个宽 360、高 180 设备无关像素的初始大小。Qt 的窗口几何用设备无关像素计量，高分屏上再按设备像素比换成更多的物理像素。现在调用 `show()` 的是 window，而 label 不再调用 `show()`。

您看 `QLabel label("Qt 6 的第一行字", &window);` 里的第二个参数是父控件。把 `&window` 传给 QLabel 的构造函数，label 就住进了 window 里面，现在是 window 的子控件。`QPushButton button("点一下", &window);` 的写法也一样。新建的按钮认 window 做父控件，构造函数的第一个参数就是按钮上显示的文字。上一个版本给 label 调的 `setWindowTitle` 要去掉，因为现在的窗口是 window，标题的归属也变成了 window。

## 把窗口声明在两个控件前面

您可能想把 window 写在 label 和 button 的后面再把父控件补上去，请您别这么写。C++ 里局部对象的析构次序和声明次序相反：这里 window 声明在 label、button 前面，函数退出时按 button、label、window 的次序析构。两者的析构函数会把自己从 window 的子对象列表里移除。等最后 window 的析构函数执行时，它的子对象列表里已经没有 label 和 button。

咱们要是反过来写，把 window 写在 label 和 button 的后面再补上父控件，函数退出时的析构次序就变成了 window、button、label。window 的析构函数会 delete 它的子对象。可是还住在栈上的 label 和 button 不能交给 delete。它们不是堆上分配的对象。对栈对象调用 delete 属于未定义行为的一种。C++ 标准没有规定它的结果。等它们离开了作用域还会各自自动析构一次。它的后果可能是当场崩溃也可能过一会儿才显露出来。Qt 的 Object Trees & Ownership 文档演示过把声明次序颠倒过来的写法：父对象排在了最早析构的位置，错误地析构了还在栈上的子对象，等子对象出了作用域又被析构了一次，损坏已经造成了。所以父对象要放在最后析构，就得把它的声明放在最前面。

这里的写法里没有用 `new` 也没有手动 `delete`。label 和 button 是栈上的局部对象，离开 main 的时候会自动析构。以后用 `new QPushButton("...", &window)` 创建按钮的话，所有权就交给了 window：window 析构时会删掉它，您不要再删第二遍。Qt 官方文档把所有权规则写得很直接：用另一个对象做父对象创建的 QObject 会加入父对象的子对象列表，父对象被删除的时候，它也就被删除了。

## setGeometry 的四个数

咱们来读 `setGeometry(40, 24, 280, 30)` 给出的四个数：横坐标、纵坐标、宽度、高度。横坐标和纵坐标要从父窗口内容区的左上角量起，向右走了 40 设备无关像素、向下走了 24 设备无关像素，就到了 label 的左上角。宽度 280 和高度 30 是控件自己的尺寸，数值的单位是设备无关像素。按钮的 `setGeometry(40, 80, 120, 36)` 也是同样的意思，它和 label 的左边对齐，和 label 上边的距离是 56 设备无关像素。

请您在 HelloQt 的工程目录里重新构建并运行：

```bash
cmake --build build
./build/HelloQt
```

上面的 `./build/HelloQt` 适用于 Linux 单配置生成器。常见的生成器有 Unix Makefiles 和 Ninja。在 Windows 上用 MinGW 或 Ninja 的时候，程序的路径通常是 `build\HelloQt.exe`。用 Visual Studio 这类多配置生成器的时候，它的路径通常是 `build\Debug\HelloQt.exe`。请您按自己用的生成器选择路径。

您应该能在窗口里看到两行内容：上方是“Qt 6 的第一行字”，下方放了一个写着“点一下”的按钮。现在按钮按下去是没有反应的，咱们还没给它接上任何动作。窗口拉大时两个控件的位置不会跟着变，因为这里写的是固定的坐标和尺寸。请您把 40 改成 100，把 24 改成 60 再跑一次吧，就能看见 label 挪到了新的地方。

笔者在 Qt 6.12.1 上编译运行了这一篇的代码，并核对了两个控件的父控件和位置：label 和 button 的 `parentWidget()` 都指向 window，它们的位置与大小也和上面的四个数一致。程序退出时的析构次序是 button、label、window。

## 官方文档参考

笔者按 Qt 6.9.1 的官方文档核对了这一篇的说明，下面的几条可以点开对照。

- [Qt 文档 · QWidget](https://doc.qt.io/qt-6.9/qwidget.html) -- 顶层窗口、子控件与 setGeometry
- [Qt 文档 · QLabel](https://doc.qt.io/qt-6.9/qlabel.html) -- 显示文字的控件
- [Qt 文档 · QPushButton](https://doc.qt.io/qt-6.9/qpushbutton.html) -- 按钮的构造与文字
- [Qt 文档 · Object Trees & Ownership](https://doc.qt.io/qt-6.9/objecttrees.html) -- 父对象怎样管理子对象的生死
- [Qt 文档 · High DPI](https://doc.qt.io/qt-6.9/highdpi.html) -- 设备无关像素与设备像素比

下一节咱们读[点一下按钮](/gui/00-gui-bootstrap/14-first-click)，看按钮怎样让窗口里的文字发生变化。
