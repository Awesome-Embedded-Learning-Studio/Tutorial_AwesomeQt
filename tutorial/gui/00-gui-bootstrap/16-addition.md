---
title: "把加法计算器搬进窗口"
description: "从 HelloQt 工程副本出发，用两个输入框、按钮和结果标签做一个加法窗口，观察修改输入后留下的旧结果。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 16 节
  variant: published
---

# 把加法计算器搬进窗口

您已经做过[按钮计数器](/gui/00-gui-bootstrap/15-counter)，也认识 C++ 的函数和整数加法。这一篇咱们另建一份 [HelloQt 工程](/develop/02-cmake-first-project)，用 Qt Widgets 把命令行里的加法放进窗口。您输入两个数以后按按钮看结果，再观察改动输入时窗口留下了什么。笔者核对了 Qt 6.9 系列官方文档，也在 Linux 的 Qt 6.12.1 上编译并离屏运行过示例。

## 给两个数和结果各留一个位置

请您在新目录里，按《第一个 CMake Qt 6 工程》复制最初的 `CMakeLists.txt` 和 `main.cpp` 代码。新目录不要使用计数器工程的 `main.cpp`，也不要复制它的 `build/`。最初的 `main.cpp` 里有 `QLabel label("Hello, Qt 6!")`，而计数器工程的代码已经不同。请保留新目录里的 `QApplication`、`app.exec()` 和构建方式，删掉原本的 `QLabel label` 及其 `resize()`、`show()`。咱们需要的头文件是：

```cpp
#include <QApplication>
#include <QLabel>
#include <QLineEdit>
#include <QPushButton>
#include <QString>
#include <QWidget>
```

`QWidget` 给咱们一个窗口，而 `QLineEdit` 供用户输入一行文字。窗口里的按钮用 `QPushButton`，显示结果的控件用 `QLabel`。`QString` 是 Qt 的字符串类型。请您在 `main` 前面放一个普通函数，稍后咱们让窗口调用它：

```cpp
int add(int left, int right)
{
    return left + right;
}
```

咱们用这个函数做整数加法。窗口只把 -999 到 999 的整数交给它，咱们算出的结果在 -1998 到 1998 之间。这样咱们就避免了有符号整数溢出。

请您在 `main` 里保留 `QApplication app(argc, argv)`，紧接着按下面的顺序声明窗口和控件。咱们在末尾保留 `return app.exec()`：

```cpp
QWidget window;
QLineEdit leftEdit(&window);
QLineEdit rightEdit(&window);
QPushButton calculateButton("计算", &window);
QLabel resultLabel(&window);
```

咱们把 `&window` 交给控件，让它们成为窗口的子控件。窗口和控件都是函数里的局部对象，所以声明时要把窗口放在控件前面。离开作用域时控件依次销毁并从父对象的子对象列表移除，而窗口随后才销毁。请您保留声明顺序，局部对象的销毁不需要手动 `delete`。Qt 官方的[对象树说明](https://doc.qt.io/qt-6.9/objecttrees.html)展示了顺序相反时的危险。

## 手工安排控件

咱们让两个输入框横着排，而按钮和结果安排在下面。请您把下面的设置放在控件声明之后、窗口显示之前：

```cpp
window.resize(400, 180);
leftEdit.setGeometry(20, 20, 160, 30);
rightEdit.setGeometry(200, 20, 160, 30);
calculateButton.setGeometry(20, 65, 100, 30);
resultLabel.setGeometry(20, 110, 360, 30);
leftEdit.setPlaceholderText("第一个整数");
rightEdit.setPlaceholderText("第二个整数");
```

`setGeometry` 的四个数依次是相对父窗口的横坐标、纵坐标、宽和高。咱们用 `setPlaceholderText` 给空输入框放提示文字，它不会成为输入框的实际内容。这组尺寸只是让眼前的例子能摆下，您拉大窗口时会发现控件还不会跟着重新排布。

## 按下按钮才读取输入

请您在刚才的设置后、`window.show()` 前加上连接。咱们点击按钮后，花括号里的函数才读取两个输入框：

```cpp
QObject::connect(&calculateButton, &QPushButton::clicked, &window, [&] {
    bool leftOk = false;
    bool rightOk = false;
    int left = leftEdit.text().toInt(&leftOk);
    int right = rightEdit.text().toInt(&rightOk);
    if (!leftOk || !rightOk || left < -999 || left > 999 ||
        right < -999 || right > 999) {
        resultLabel.setText("请输入 -999 到 999 的整数");
        return;
    }
    resultLabel.setText(QString::number(add(left, right)));
});
```

咱们用 `text()` 取出文字，接着用 `toInt(&leftOk)` 转成整数的值。咱们从 `leftOk` 得知转换是否成功，对右边的输入也做同样的处理。如果输入的转换失败或者数值超出范围，显示提示的代码就会运行并从函数返回，所以不会调用 `add`。合法的相加结果由 `QString::number` 转回文字，再由 `setText()` 写到结果的标签里。方括号里的 `&` 让这段函数引用本作用域的控件，`window` 是连接的上下文。咱们的控件和窗口在 `app.exec()` 返回之前都还活着。

请您在连接后写 `window.show()`，然后在副本的工程目录构建并启动 `HelloQt`。您在左边输入 `3`、右边填写 `5`，点击计算按钮后就能看到结果了：`8`。再把左边的 `3` 改成 `7`，此时不要点按钮了，结果标签会继续显示 `8`。您再点一次按钮，结果会变成 `12`。咱们看到的旧 `8` 来自上一次点击，已经不对应当前输入了。

空输入和字母现在会得到一条共同的提示，可它没有告诉您该改哪一个输入框。下一篇咱们在[输入为空或有误时指出具体位置](/gui/00-gui-bootstrap/17-input-errors)。咱们还会在输入变化时清除旧结果。

您可以在 Qt 6.9 系列的 [QLineEdit 文档](https://doc.qt.io/qt-6.9/qlineedit.html)里查输入与提示文字，也可以查 [QString 文档](https://doc.qt.io/qt-6.9/qstring.html#toInt)里的整数转换。
