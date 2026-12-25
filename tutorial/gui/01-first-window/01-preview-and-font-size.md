---
title: "给阅读器摆上预览文字和字号输入框"
description: "把裸窗口改造成 SettingsWindow 类：预览文字和字号输入框各自的职责，QVBoxLayout 与 QHBoxLayout 怎么分工，改了输入框预览为什么还不动。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 给阅读器摆上预览文字和字号输入框

这一篇需要您手里有一个能跑的 reader-settings 工程。还没有的话，您照 [develop 的 CMake 教程](/develop/02-cmake-first-project)的办法建一个：工程名叫 reader-settings，把 main.cpp 里的 QLabel 换成一个 QWidget 窗口，标题设成“阅读器设置”，再给它 resize(360, 200)。main.cpp 是下面这样：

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

窗口跑起来之后，咱们把窗口代码从 main.cpp 里拆出来，放进一个叫 SettingsWindow 的类里，然后咱们摆上一行预览文字和一个字号输入框，排版的事交给布局类去管。这一篇结束的时候，您有一个有自己的类的工程，窗口里显示着预览文字了，输入框您也能调数值了，不过预览还不会跟着字号变，那一步是下一篇信号槽的事。程序行为笔者按 Qt 6.9.1 的文档核对，本篇的代码笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 把窗口代码搬进 SettingsWindow 类

main.cpp 现在只剩入口的职责了，窗口自己的事归 SettingsWindow 管。咱们在工程目录里新建 settings_window.h 和 settings_window.cpp 两个文件，头文件里放类的声明：

```cpp
#pragma once

#include <QWidget>

class QLabel;
class QSpinBox;

/// @brief 阅读器设置窗口：摆放预览文字和字号输入框。
class SettingsWindow : public QWidget
{
    Q_OBJECT

public:
    explicit SettingsWindow(QWidget* parent = nullptr);

public slots:
    /// @brief 把预览文字的字体设成 pointSize 磅。
    void applyFontSize(int pointSize);

private:
    QLabel* preview_label_;    // 预览文字
    QSpinBox* font_size_spin_; // 字号输入框
};
```

类声明里有几处值得咱们停下来看。`Q_OBJECT` 是 Qt 的宏，带它的类才接受元对象编译器（moc）的加工，信号槽那一套的家底都记在 moc 生成的代码里。眼下这个类还没有自己的信号，不过下一篇咱们就要连接信号了，这个宏咱们按习惯带上，第二篇再细说它此刻起的作用。头文件顶上那两行前向声明（`class QLabel;` 和 `class QSpinBox;`）是咱们给编译器的预告，咱们在这里只需要告诉编译器类型是存在的，指针占个位置就够了的，完整的头文件留给 .cpp 去 include，编译也就能快一点了。两个成员变量咱们用尾下划线命名，一眼就能认出它们是类的成员，跟函数里的局部变量区分得开的。咱们把 `applyFontSize` 放在 `public slots:` 底下，此刻您把它当成一个普通成员函数读就行，slots 的含义到下一篇连接信号时才兑现。

main.cpp 咱们换成了这个样子：

```cpp
#include "settings_window.h"

#include <QApplication>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    SettingsWindow window;
    window.show();

    return app.exec();
}
```

入口不管窗口里有什么，它只负责创建 `SettingsWindow`、显示、进入事件循环这几步的。窗口内部咱们怎么改，main.cpp 咱们都不用跟着动，这就是拆类的直接好处。

## 控件的创建与排版

类的实现咱们放在 settings_window.cpp 里：

```cpp
#include "settings_window.h"

#include <QHBoxLayout>
#include <QLabel>
#include <QSpinBox>
#include <QVBoxLayout>

SettingsWindow::SettingsWindow(QWidget* parent) : QWidget(parent)
{
    setWindowTitle(QStringLiteral("阅读器设置"));

    preview_label_ = new QLabel(QStringLiteral("窗外下着雨，图书馆里很安静。"), this);

    auto* size_label = new QLabel(QStringLiteral("字号"), this);
    font_size_spin_ = new QSpinBox(this);
    font_size_spin_->setRange(8, 48);
    font_size_spin_->setValue(12);
    font_size_spin_->setSuffix(QStringLiteral(" 磅"));

    auto* size_row = new QHBoxLayout;
    size_row->addWidget(size_label);
    size_row->addWidget(font_size_spin_);

    auto* main_layout = new QVBoxLayout(this);
    main_layout->addWidget(preview_label_);
    main_layout->addLayout(size_row);

    applyFontSize(font_size_spin_->value());
}

void SettingsWindow::applyFontSize(int pointSize)
{
    QFont font = preview_label_->font();
    font.setPointSize(pointSize);
    preview_label_->setFont(font);
}
```

咱们看控件是怎么创建的。每个 `new QLabel(...)` 都带了 `this`，新建的控件把窗口记成自己的父亲，窗口销毁时它们就跟着销毁了，咱们自己不用写 delete，这样的安心来自 Qt 的对象树，第二卷会专门讲它的机理。`QSpinBox` 是带上下箭头的数值输入框，咱们用 `setRange(8, 48)` 给它定了可调范围，用 `setValue(12)` 给了初值，`setSuffix` 咱们让它把框里的样子变成 12 磅，单位也就跟着数值一起出现了。

排版的分工在两个布局类身上。`QVBoxLayout` 是竖着排的布局，咱们把预览文字放进它的第一行，底下的一行咱们再单独安排。底下那一行本身是 `QHBoxLayout` 横着排的，装的是字号标签和输入框这一对。布局对象其实不算控件，它做的是安排控件位置的幕后工作，`main_layout` 咱们用 `this` 构造，它就接管了窗口的整个客户区，窗口拉伸时控件就跟着重新排列了。咱们把小布局用 `addLayout` 塞进大布局，嵌套就是这么做的。您注意 `size_row` 构造时没传父对象，它进了 `main_layout` 之后，布局会替它安排归宿的，这是布局体系自己的安排，您照着这个写法用就顺手。

构造函数最后一句 `applyFontSize(font_size_spin_->value())` 把预览文字的字体设成了输入框当前的值，也就是输入框里的 12 磅。`applyFontSize` 本身很短：它取出预览文字现在的字体，字号咱们改掉，字体咱们再设回去，动作就这三下的。函数写好了，控件也摆好了。

## 构建一下，观察一个现象

CMakeLists.txt 里咱们要把新文件登记进目标，moc 要扫头文件的，列表里咱们不能少了 settings_window.h：

```cmake
qt_add_executable(reader-settings
    settings_window.h
    settings_window.cpp
    main.cpp
)
```

AUTOMOC 咱们在 develop 的 CMake 教程里已经打开了，CMakeLists.txt 的其他行不用动。咱们照旧构建：

```bash
cmake -B build
cmake --build build
```

咱们把窗口跑起来，预览文字就在上方了，底下一行是字号标签和输入框的，框里显示的就是 12 磅这样的数值。这里咱们停下来做一个观察：您用鼠标点输入框的上下箭头，或者您直接在框里输个数，数值变了，预览文字的字却一动不动。预览不动不是咱们写错了。输入框和预览之间咱们还没有接上任何联系，输入框不知道预览的存在，预览也不知道谁在改字号的。牵起这根线的机制叫信号与槽，下一篇咱们就来接它。

## 官方文档参考

程序行为笔者以 Qt 6.9.1 为基线核对过 [Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html) 与 [Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html)，本篇代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html)：数值输入框的范围、后缀与初值接口。
- [Qt 文档 · QLabel](https://doc.qt.io/qt-6/qlabel.html)：预览文字用的显示控件。
- [Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html)：布局类的总览，QVBoxLayout 与 QHBoxLayout 的分工说明。

控件摆好了，联系咱们还没接上。下一篇咱们用 connect 把输入框的 valueChanged 连到 applyFontSize，您一改字号预览就跟着变。
