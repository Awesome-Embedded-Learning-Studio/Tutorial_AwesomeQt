---
title: "用 CMake 构建第一个窗口：从 QApplication 到 QWidget"
description: "从零建起 reader-settings 工程：不到十行的代码，CMakeLists.txt 每一行为什么在那，终端里怎么构建、怎么运行，跑出一个标题为阅读器设置的窗口。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 用 CMake 构建第一个窗口：从 QApplication 到 QWidget

上一篇您把 Qt 的工具链装好了，这一篇咱们就用它干活。您跟着笔者在一个空目录里建起叫 reader-settings 的工程，十来行 C++ 和一份 CMakeLists.txt 咱们就写完了，构建和运行咱们都在终端里做，屏幕上就有咱们要的窗口了，它的标题写着阅读器设置几个字。这个窗口是咱们后面几篇的底子，字号输入框和信号槽都要长在它身上的，所以咱们把每一步都交代得慢一些。程序行为笔者按 Qt 6.9.1 的文档核对，构建命令笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 的 Linux 机器上实际跑通了。

## 工程目录里放什么

您在自己的工作目录里建一个 reader-settings 文件夹，里面放的是 CMakeLists.txt 和 main.cpp 两个文件，代码本身很短的，笔者把它整个贴出来：

```cpp
#include <QApplication>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    window.setWindowTitle(QStringLiteral("阅读器设置"));
    window.resize(360, 200);
    window.show();

    return app.exec();
}
```

咱们逐行看这些代码都在做什么。`QApplication` 是 Qt 图形程序的管理者，窗口、鼠标、键盘这些事件都归它调度的，每个图形程序里它都得是头一个被创建的 Qt 对象，咱们把命令行参数传给它。`QWidget` 是所有界面控件的基类，一个裸的 `QWidget` 就是一个空白窗口，咱们调用 `setWindowTitle` 给它写上阅读器设置的标题，再用 `resize` 给它一个 360×200 的初始大小。`show()` 让窗口显示出来的，不过窗口显示了不代表程序在跑，真正让程序活起来的是最后那句 `app.exec()`，它启动的是事件循环，程序就在里面等鼠标、等键盘、等重绘的各种事件，您把窗口关掉时它才返回，咱们把返回值交给 `main`。`QStringLiteral("阅读器设置")` 是造一个 Qt 字符串的高效写法，此刻您把它当成写字符串的固定格式就行，它高效靠的是隐式共享这一点，后面的《编辑一份副本时量一量内存：容器、字符串与隐式共享》那一篇，咱们再展开讲。

## CMakeLists.txt 每一行为什么在那

要构建一个 Qt 工程的话，光有编译器是不够的，Qt 的头文件在哪、库在哪、要不要跑元对象编译器，这些事咱们都交给 CMake 管。咱们把整份 CMakeLists.txt 贴出来，咱们逐行过一遍：

```cmake
cmake_minimum_required(VERSION 3.16)
project(reader-settings LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(CMAKE_AUTOMOC ON)

find_package(Qt6 REQUIRED COMPONENTS Widgets)

qt_add_executable(reader-settings
    main.cpp
)

target_link_libraries(reader-settings PRIVATE Qt6::Widgets)
```

头一行 `cmake_minimum_required(VERSION 3.16)` 声明咱们要的 CMake 最低版本，3.16 是 Qt 官方文档入门示例用的数，您机器上的 CMake 比这新完全没问题。`project(reader-settings LANGUAGES CXX)` 给工程起了名字，同时它声明了工程只用 C++，可执行文件的名字就跟着工程名走。`CMAKE_CXX_STANDARD` 设成 17 是 Qt 6 的硬要求，Qt 的头文件用到了 C++17 的特性，标准给低了报错会从 Qt 头文件的深处冒出来的。`CMAKE_CXX_STANDARD_REQUIRED ON` 是把要求做实的开关，编译器不支持的话，配置阶段就把咱们拦下了，这样的错不拖到编译期才冒出来。

`set(CMAKE_AUTOMOC ON)` 打开的是自动 moc（moc 是 Qt 的元对象编译器，类里写了 Q_OBJECT 宏就得靠它生成辅助代码）。这个工程眼下还没有咱们自己写的类，不过第四篇咱们要拆出 SettingsWindow 类，它带着 Q_OBJECT 宏的，这个开关咱们现在就打开，到时候 CMakeLists.txt 咱们就不用再动了。`find_package(Qt6 REQUIRED COMPONENTS Widgets)` 是让 CMake 找到 Qt 6 的 Widgets 模块（Widgets 就是桌面控件的那一套），REQUIRED 的意思是找不到就报错停下，它不悄悄混过去的。

最后两行把工程收拢成了目标：`qt_add_executable` 是 Qt 提供的目标命令，咱们把源文件列进去。咱们用 `target_link_libraries` 把 `Qt6::Widgets` 链接进来，PRIVATE 的意思是这层链接关系只归本工程自己用，单目标的工程里咱们看不出差别，等以后有了多个目标它的意义才显出来的。

## 在终端里构建和运行

命令咱们在工程目录里执行，配置和构建咱们各敲一条：

```bash
cmake -B build
cmake --build build
```

`cmake -B build` 的意思是把构建产物放进 build 目录，配置就在这一步完成了，CMake 探测编译器、找到 Qt、把构建规则都写好了。`cmake --build build` 照着这些规则真正地编译。笔者跑完第二句，末尾一行是这样的：

```text
[100%] Built target reader-settings
```

您看到 `[100%] Built target` 就说明可执行文件出来了，它就躺在 build 目录里的 reader-settings，咱们把它跑起来：

```bash
./build/reader-settings
```

屏幕上出现了咱们要的窗口，一个空白的，标题栏写的正是阅读器设置几个字，窗口宽 360 像素、高 200 像素的，大小是咱们用 `resize` 给的。程序一直运行着的，它在等您的事件，您点右上角的关闭按钮，`app.exec()` 就返回了，进程也就退出了。窗口里眼下还什么都没有，这是正常的，界面元素咱们从下一篇开始往上摆。

要是配置那一步报了 `Could not find Qt6`，多半是 CMake 不知道 Qt 装在了哪里。安装器装的 Qt 不在系统默认路径里，咱们把路径递给 CMake 时要写成下面的样子，引号咱们也要一起带上：

```bash
cmake -B build -DCMAKE_PREFIX_PATH="$HOME/Qt/6.9.1/gcc_64"
```

bash 不展开等号后面的波浪号的，CMake 自己也不会处理它的，写成 `~/Qt/...` 的话，您照样找不到 Qt 的。Windows 的 MinGW 版对应 `C:\Qt\6.9.1\mingw_64` 的写法。

## 官方文档参考

程序行为笔者以 Qt 6.9.1 为基线核对过 [Qt 文档 · QApplication](https://doc.qt.io/qt-6/qapplication.html) 与 [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)，构建命令笔者在 Qt 6.12.0（Linux）上实际执行过了。

- [Qt 文档 · CMake Get Started](https://doc.qt.io/qt-6/cmake-get-started.html)：官方的 Qt CMake 工程入门，本篇 CMakeLists.txt 的骨架来自这里。
- [Qt 文档 · QApplication](https://doc.qt.io/qt-6/qapplication.html)：事件循环与图形程序的职责说明。
- [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)：窗口与控件基类的属性和函数清单。

窗口跑通了。下一篇咱们用 Qt Creator 打开这个工程，在调试器里打断点看局部变量的值，咱们再回终端把同一个工程重新构建一遍。
