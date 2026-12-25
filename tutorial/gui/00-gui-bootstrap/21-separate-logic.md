---
title: "哪些代码应该放进窗口类里"
description: "把加法和范围规则搬进不依赖界面的普通 C++ 文件，用一条不带 Qt 的编译命令验证它们，lambda 里的判断换成对它们的调用，窗口类该收容什么从此有了判断标准。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 21 节
  variant: published
---

# 哪些代码应该放进窗口类里

这一篇需要您手里有 [数据和显示的一节](/gui/00-gui-bootstrap/20-data-and-display) 结束时的工程。眼下的窗口还是 main.cpp 里一个局部的 `QWidget window`，咱们在它上面摆了两个 `QLineEdit`（leftEdit 和 rightEdit）、一个 `QPushButton calculateButton` 和一个 `QLabel resultLabel`，排版是 [前面重排布局的一节](/gui/00-gui-bootstrap/18-first-layout) 改出来的输入行加竖排布局，按钮的 lambda 里写着范围判断、两条具体报错、`setFocus`，两个输入框的 `textChanged` 还连着清空旧结果。本篇的 Qt 行为笔者按 Qt 6.9.1 的官方文档核对过，代码笔者在 Qt 6.12.1、CMake 4.5.1、GCC 16.2.1（Linux）上编译并运行过。这一篇结束的时候，加法和范围规则住进两个不带任何 Qt 的文件，您不打开窗口也能验证它们，窗口里两条报错和清空旧结果的行为保持原样。

## 想验证一段计算，得打开窗口吗

眼下的处境是这样。您想确认加法对不对，就得把编译、运行窗口、输入数字、点按钮、看标签的动作亲手做完，来回的步骤不少。您想确认范围规则管得住越界的输入，又得再来一轮了。规则在代码里就占一行的位置，验证它的时间却全花在界面的操作上，您每次都在给界面当测试员。

Martin Fowler 在 [GUI Architectures](https://martinfowler.com/eaaDev/uiArchs.html)（2006）里帮咱们把这类窗口代码的职责归成两块，一块是讲布局的地方折腾过的屏幕排版，另一块是窗口自己的逻辑，跟着他的叫法写作 form logic。他还提醒读者，这些逻辑多半是应用特有的，塞在窗口的事件处理里省事，也就越积越多了，您往后写下去就会体会到。这是他原文里的观察。咱们这里往回收：属于计算和规则的代码搬出去，剩下的留在原来的地方。您跟着搬完一趟就分得清了，界面代码里哪些能单独验证、哪些离不开控件的界限，自然就在您的手里。

## 规则搬进 calculator

工程目录里咱们新建 calculator.h 和 calculator.cpp 两个文件，声明放进了头文件：

```cpp
#pragma once

// 计算规则，全部是普通 C++，不依赖任何界面。
namespace calc {

constexpr int kMin = -999;
constexpr int kMax = 999;

// value 落在允许的范围内返回 true。
bool inRange(int value);

// 两个数相加，调用前要先用 inRange 确认两个数都合法。
int add(int left, int right);

}
```

您看得见，新建的两个文件里没有出现任何 Qt 类型。`calc` 命名空间把规则收拢到了一起，比较里用的边界值只由 `kMin` 和 `kMax` 两个编译期常量承担，-999 和 999 的定义，从今往后只落在 calculator 里的一处地方。咱们让 `inRange` 判断一个值有没有越界，相加的事归 `add`。眼下 lambda 里 `left < -999 || left > 999` 这样的比较写了两遍，您数一数，数字在文件里出现了四处，界面提示文字和后面的验证也各有一份，改范围的时候要一并跟着改。

实现咱们放在 calculator.cpp 里：

```cpp
#include "calculator.h"

namespace calc {

bool inRange(int value)
{
    return value >= kMin && value <= kMax;
}

int add(int left, int right)
{
    return left + right;
}

}
```

您一眼能看完 add 和 inRange 两个函数，它们都是普通的标准 C++。咱们没让 `add` 查输入合法性，这是有意为之的：查输入归调用它的地方管，也就是界面侧的活儿。函数的前提只有简单的一条，写在头文件的注释里：两个数都在允许的范围内，读的人看得见。

## 不带 Qt，把规则验证一遍

这一步是整个搬家的回报。check.cpp 咱们放进工程目录，位置就在 calculator.cpp 和 calculator.h 的旁边，断言的内容如下：

```cpp
#include "calculator.h"

#include <cassert>
#include <cstdio>

int main()
{
    assert(calc::add(2, 3) == 5);
    assert(calc::add(-999, -999) == -1998);
    assert(calc::add(-1, 1) == 0);
    assert(calc::inRange(0));
    assert(calc::inRange(-999));
    assert(calc::inRange(999));
    assert(!calc::inRange(1000));
    assert(!calc::inRange(-1000));
    std::puts("all checks passed");
    return 0;
}
```

`assert` 是标准库里现成的断言，要守的条件咱们交给它，条件不成立的时候程序当场停下，把出事的行号报出来。编译它用不着 Qt 的任何部分，一条 g++ 命令就够了：

```bash
g++ -std=c++17 -Wall -Wextra check.cpp calculator.cpp -o check
./check
```

笔者写这一篇时跑过上面的两条命令，输出笔者原样贴在这里：

```text
all checks passed
```

窗口咱们没开过，规则就过了一轮。写下的八个断言全部跑通，正常相加、负数边界都收在了里面，恰好压在 -999 和 999 上的值，以及越界一格的两个值，也各有一条对应的断言。您以后要真把上限放宽到 9999，跟着改的地方有三处：第一处是 `kMax` 的值，check.cpp 里压边界和越界的断言要按新边界重写，窗口里两条提示文字各有的一处 999 也要改，下限的 -999 不动。断言替您守着计算，改完了就跑一遍上面的命令，没守住的断言会报出行号，您顺着行号去看就行。

## 把 lambda 接回 calculator

界面这边咱们不动结构，控件还是局部的，改的只有按钮 lambda 里的判断来源：

```cpp
QObject::connect(&calculateButton, &QPushButton::clicked, &window, [&] {
    bool leftOk = false;
    bool rightOk = false;
    const int left = leftEdit.text().toInt(&leftOk);
    const int right = rightEdit.text().toInt(&rightOk);

    if (!leftOk || !calc::inRange(left)) {
        resultLabel.setText("第一个数请输入 -999 到 999 的整数");
        leftEdit.setFocus();
        return;
    }
    if (!rightOk || !calc::inRange(right)) {
        resultLabel.setText("第二个数请输入 -999 到 999 的整数");
        rightEdit.setFocus();
        return;
    }
    resultLabel.setText(QString::number(calc::add(left, right)));
});
```

咱们对着改动看。`toInt(&ok)` 尝试把输入框的内容转成整数，转不动时 `ok` 就成了 false，空字符串、带字母的字符串都转不动，这是 Qt 文档写明的行为。越没越界的比较交给了 `calc::inRange`，两条报错文字、出错时的 `setFocus`、两个 `textChanged` 清空旧结果的连接都原样保留。lambda 里再没有计算规则的影子，它只做翻译：把输入的字符串翻译成整数，再把结果的数字翻译回文字摆上标签。

main.cpp 顶上咱们补一行头文件：

```cpp
#include "calculator.h"
```

旧的 add 函数定义咱们从 main.cpp 里移除，上一节 lambda 里要是有打印结果的 qDebug 行，里面的 add 您改成 calc::add，不然工程编译就过不了。CMakeLists.txt 里 add_executable 原来的文件清单，换成下面的样子：

```cmake
add_executable(HelloQt
    main.cpp
    calculator.h
    calculator.cpp
)
```

check.cpp 只留给上面的命令行用，GUI 目标里没有它的位置。您照旧构建，跑起来的窗口就是现成的验收台。您在左边输 2、右边输 3，计算按钮替您把 5 摆上了标签。您把右边的数改成 1000 再点一下按钮，标签就换成了第二条报错，焦点也回到了右边的框。之后您随手改动哪个输入框，旧的显示当场就被清掉了。现象和前面 [管住输入错误的一节](/gui/00-gui-bootstrap/17-input-errors) 结束时相同，计算与规则的住处却换了。

## 若把界面迁进窗口类，留什么

这一趟咱们搬下来，手里有了三条可查的问题，您见到一段代码就用它们过一遍。

- 这段代码离开控件还成立吗。加法和范围判断不需要任何控件在场，咱们把它们搬去了 calculator。
- 这段代码在翻译界面事件吗。取字符串、转整数、把结果摆上标签，这些动作的每一步都对着一个控件说话，咱们让它们留在 lambda 里。
- 这段代码在描述窗口的样子吗。控件的创建和排版是窗口门面的事，它们留在 main.cpp 里建控件的那几行。

三条判断是咱们自己套上去的。Fowler 的原文可以对照的地方是 Separated Presentation，他说领域对象应当自洽到不引用界面也能工作的程度。怎么落到代码上是咱们按工程的取舍，眼前的 lambda 只剩翻译，走的正是这个方向。

这一章咱们不动手建窗口类，不过哪天界面复杂到值得建类的时候，迁移要守住的东西，咱们现在就交代清楚。窗口类收下的是控件本身，局部变量变成带尾下划线的成员，排版代码和几处 `connect` 一起搬进了构造函数，刚才的三条判断在此照用：翻译界面事件的代码、描述窗口样子的代码，进了类。计算与规则留在 calculator 的两个文件里，两边能走的只有函数调用的路。CMakeLists.txt 里要登记新的头文件和源文件，AUTOMOC 会扫窗口类的头文件，宏的细节往后有专篇讲，此处就不展开了。方向记在这里就好了，眼下的章节不动手。

## 官方文档参考

- [Qt 文档 · QString::toInt](https://doc.qt.io/qt-6/qstring.html#toInt)：转换失败时 `ok` 为 false、返回 0 的行为说明，笔者按 Qt 6.9.1 基线核对，并以本机 Qt 6.12.1 运行实测过越界与非法输入两条路径。
- Martin Fowler, GUI Architectures（2006）：Separated Presentation 与本篇的取舍可对照原文。三条判断是咱们自己套上去的，原文并没有逐条列出这份清单。

规则与计算现在住在没有 Qt 的两个文件里，lambda 只管翻译的事。下一篇咱们回到窗口本身，把界面的各个角落亲手都试一遍，到时候咱们在 [试试界面本身](/gui/00-gui-bootstrap/22-try-the-interface) 里接着动手。
