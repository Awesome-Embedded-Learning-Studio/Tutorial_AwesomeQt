---
title: "让一行文字出现在桌面上"
description: "从《第一个 CMake Qt 6 工程》的 HelloQt 出发，改 QLabel 的窗口标题、显示文字与窗口尺寸，再重新构建运行，看看这行字和标题栏各自出现在哪里。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 12 节
  variant: published
---

# 让一行文字出现在桌面上

读过了[为什么程序一忙起来就点不动了](/gui/00-gui-bootstrap/11-busy-window)，咱们知道窗口背后有事件循环在取事件。这一篇咱们让 Qt 画出第一个窗口，让那行字真的出现在桌面的显示器上。得有一个照[安装桌面版 Qt](/develop/01-install-qt)装好的 Qt 6 环境，还要照[第一个 CMake Qt 6 工程](/develop/02-cmake-first-project)把 HelloQt 建了出来，并且跑通过了一次。手里已经有了能跑的 HelloQt 工程的朋友，可以直接在这一篇里改它了。读完了这一篇，您能让 QLabel 上的文字、窗口标题和窗口尺寸各自变个样。

## 那行字住在 QLabel 里

咱们打开 HelloQt 的 main.cpp。《Qt 开发环境与工具》里的《第一个 CMake Qt 6 工程》在 `QApplication app(argc, argv);` 之后放了这几行：

```cpp
QLabel label("Hello, Qt 6!");
label.resize(400, 300);
label.show();
```

QLabel 是 Qt 用来显示文字的控件。创建 label 的时候咱们没有给它父控件，所以它自己就是一个顶层窗口，`label.resize(400, 300)` 定的也就是窗口的初始大小。`label.show()` 把窗口显示了出来，末尾的 `return app.exec();` 让程序留在事件循环里，等到窗口关掉的时候才返回。这时候的窗口还没有标题，那行字也还是原来的 `Hello, Qt 6!`。

## 改标题、改文字、改大小

要改的就是 main.cpp 里的三处。请您在 `QLabel label("Hello, Qt 6!");` 这一行把文字换成“Qt 6 的第一行字”。在它后面加上一行 `label.setWindowTitle("Qt 6 入门");` 的代码。再把 `label.resize(400, 300);` 的两个数改成 360 和 120。改过的这一段长这样：

```cpp
QLabel label("Qt 6 的第一行字");
label.setWindowTitle("Qt 6 入门");
label.resize(360, 120);
label.show();
```

`setWindowTitle` 是 QWidget 提供的成员函数。因为咱们没有给 label 父控件，所以它自己就是顶层窗口，设的标题会显示在窗口的标题栏里。QLabel 上的字和窗口标题是两回事，前者由构造函数的参数决定，运行时也可以用 `label.setText("...")` 来替换它的文字，后者只会出现在窗口的标题栏里。

`resize(360, 120)` 给的是初始尺寸，窗口的宽度是 360 个设备无关像素，而高度是 120 个设备无关像素。Qt 的窗口几何用设备无关像素计量，高分屏上再按设备像素比换成更多的物理像素。拖大窗口边框的时候，窗口还是能继续变大的。咱们不用改动头文件，main.cpp 开头的两行 `#include <QApplication>` 和 `#include <QLabel>` 已经够用了，`setWindowTitle` 和 `resize` 都是从 QWidget 继承下来的。CMakeLists.txt 和构建目录保持原来的样子。

## 重新构建，看看结果

请您回到 HelloQt 的工程目录，照第一个 CMake Qt 6 工程的办法重新构建：

```bash
cmake --build build
./build/HelloQt
```

上面的 `./build/HelloQt` 适用于 Linux 单配置生成器。常见的生成器有 Unix Makefiles 和 Ninja。在 Windows 上用 MinGW 或 Ninja 的时候，程序的路径通常是 `build\HelloQt.exe`。用 Visual Studio 这类多配置生成器的时候，它的路径通常是 `build\Debug\HelloQt.exe`。请您按自己用的生成器选择路径。

运行了以后，窗口的标题栏会显示“Qt 6 入门”，窗口里的那行字是“Qt 6 的第一行字”，窗口的高度比原来矮了不少。那行字还贴在了左边，竖直方向是居中的，因为咱们没有给 QLabel 设置对齐，QLabel 默认就是左对齐、垂直居中的。笔者在 Qt 6.12.1 上编译了这个 main.cpp，并用离屏平台（不把窗口弹到屏幕上的一种运行方式）读到：`label.text()` 的返回值是“Qt 6 的第一行字”，`label.windowTitle()` 的返回值是“Qt 6 入门”，`label.size()` 的宽和高是 360 与 120。在桌面上看到的标题和文字，就是刚刚设的两项。

想换个数再试的话，请您把 360 改成 500，把 120 改成 60 吧。重新构建了以后，看看那行字和窗口的样子。您也可以换一句窗口标题，看看标题栏和窗口里的字是不是各管各的。

## 官方文档参考

笔者按 Qt 6.9.1 的官方文档核对过这一篇的行为，下面的链接都可以点开对照。

- [Qt 文档 · QLabel](https://doc.qt.io/qt-6.9/qlabel.html) -- 显示文字的控件与它的文字属性
- [Qt 文档 · QWidget 的 windowTitle](https://doc.qt.io/qt-6.9/qwidget.html#windowTitle-prop) -- 顶层窗口的标题属性
- [Qt 文档 · QWidget 的 geometry](https://doc.qt.io/qt-6.9/qwidget.html#geometry-prop) -- resize 与窗口的位置、尺寸
- [Qt 文档 · 顶层窗口与子控件](https://doc.qt.io/qt-6.9/qwidget.html#top-level-and-child-widgets) -- 没有父控件的控件怎样自己成为窗口
- [Qt 文档 · High DPI](https://doc.qt.io/qt-6.9/highdpi.html) -- 设备无关像素与设备像素比

接下来要读的篇目是[给窗口放上第一个按钮](/gui/00-gui-bootstrap/13-first-button)。咱们把 QLabel 和 QPushButton 放进去。
