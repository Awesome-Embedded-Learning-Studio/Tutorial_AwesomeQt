---
title: "用 Qt Test 模拟键盘和鼠标，用 QSignalSpy 观察通知次数"
description: "咱们让测试替您敲键盘、点按钮，再拿 QSignalSpy 把 valueChanged 的通知次数数出来，三份断言跑给您看。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt Test 模拟键盘和鼠标，用 QSignalSpy 观察通知次数

前面的卷里，字号输入框和增大按钮您都用手点过无数回了。手点的毛病您也见识过：它慢得磨人，它还说不准您究竟点了多少下，代码改完了再验一遍，您的手又得跟着来一遍。这一篇咱们让测试替您点，键盘的敲击交给 QTest::keyClick，鼠标的点击交给 QTest::mouseClick，至于您的改动有没有按时送到预览那边，咱们不再靠眼睛盯文字的变化，拿 QSignalSpy 把 valueChanged 的通知次数数出来，它连一次数错都会给您记下来。您带着第十一卷[《用模型测试检查空表、越界索引和连续删除》](/gui/11-views-of-one-dataset/14-model-tests)里那点 Qt Test 的底子就够了，测试工程的搭建、用例的写法和命令的跑法，那一篇咱们都走过一遍，这里就不再重复了。您读完之后，reader-window 里凡是靠输入驱动的行为，您都能装进 `tst_readerwindow` 这个测试目标里，改动一落笔就有机器替您回归。

## 让测试敲键盘

测试工程里放的是咱们一路用下来的阅读器窗口，`ReaderWindow` 还是咱们熟悉的那个构造：中央的预览文字，旁边的字号输入框和增大按钮。示例窗口把输入框的范围设成了 `setRange(6, 32)`，咱们把上限收在 32 上，是为了给“到顶不动”的用例一个确定的顶，第一卷基线的 8 到 48 在示例里收窄成了 6 到 32，为的只是片段的自足，您拼自己的窗口时照第一卷的 8 到 48 来就行，上限用例里的 32 也就换成了 48。测试要碰的控件，咱们给窗口开了 `font_size_spin()` 和 `increase_button()` 两个只读的取值函数，咱们不让测试代码去控件堆里翻找，这是第十一卷第 1 篇谈过的边界，测试也得守着它的边界。

测试文件的头几行是 include 的清单，窗口头文件里的控件只有前向声明，QTest::mouseClick 收的又得是类型完整的控件指针，缺了其中任何一行，读者拼起来就编不过：

```cpp
#include <QPushButton>
#include <QSignalSpy>
#include <QSpinBox>
#include <QtTest>
#include "reader_window.h"
```

您要让输入框收到按键，就得留意焦点落在谁的身上。QTest::keyClick 把按键事件发给咱们指定的控件，控件有了焦点，事件才按用户敲键盘的路径走到 valueChanged：

```cpp
// 键盘：焦点在输入框上，连按三次向上键。
void ReaderWindowTest::keyClickStepsSpinBox()
{
    ReaderWindow window;
    QSpinBox* spin = spinOf(window);
    spin->setValue(12);
    QSignalSpy spy(spin, &QSpinBox::valueChanged);
    QVERIFY(spy.isValid());
    spin->setFocus();
    QTest::keyClick(spin, Qt::Key_Up);
    QTest::keyClick(spin, Qt::Key_Up);
    QTest::keyClick(spin, Qt::Key_Up);
    QCOMPARE(spin->value(), 15);
    QCOMPARE(spy.count(), 3);
    QCOMPARE(spy.last().at(0).toInt(), 15);
}
```

`QTest::keyClick(spin, Qt::Key_Up)` 发出的是一次完整的按下加抬起，跟您手敲一下向上键是同一件事，QSpinBox 收到了就把值往上一格，valueChanged 也就发了一次。咱们发了三次，值就成了 15，通知也就成了三次，两头咱们都写了断言。`spy.isValid()` 这一句咱们建议您留着，QSignalSpy 的构造函数在信号名写错时不会让编译失败，您只会看到一句警告，isValid 答了假，测试当场就把监听错了对象的事指出来。

文字输入也有现成的帮手，咱们用 QTest::keyClicks 能按顺序发出一串字符，`QTest::keyClicks(spin, "20")` 相当于您敲了 2 和 0 两个键，下一篇的回归测试里咱们就用它。

还有一个 offscreen 环境的便利值得交代给您。咱们的用例从头到尾都没有调过 show，控件的画面从出生到断言也一直没有上过屏，QTest 的事件照发不误，QSpinBox 的响应也照旧不误，因为按键走的是 Qt 自己的事件管道，窗口系统画没画出来并不影响它的走向。您在桌面上调试同一条用例时要是被窗口遮挡、焦点抢夺这类事搅过，offscreen 加 Qt Test 的组合能把这层干扰整个摘掉。

## 数通知次数的是 QSignalSpy

除了整批跑，您还能指定只跑一个用例。测试的可执行文件把用例名当参数收下，`./build/tst_readerwindow keyClickStepsSpinBox` 跑的就只有键盘的用例，您改坏了哪条行为，对应的用例就单独跑一遍，几毫秒就有结果了。全部跑一遍也就十几毫秒的事，所以笔者自己的习惯是提交前整批跑，排查的时候单跑一条。

QSignalSpy 的本体是一张列表，信号的每一次发出都会往表里添上一项，添上的项里装着这次信号的参数。`spy.count()` 给的是通知次数，`spy.last()` 给的是最近一次的参数，值就放在了第 0 位。上面的键盘用例里，咱们断言了 count 是 3，也断言了最近一次的值是 15，输入框的改动有没有发生、到了几，类似的问题一句话里就有了凭据。列表里的每一项还是一份参数的清单，`spy.at(0).at(0)` 取的是第一次通知的值，`spy.last().at(0)` 取的是最近一次的值，参数是装在 QVariant 里的，咱们用 toInt() 取出来比就是了。信号带了几个参数，清单里就有几项的参数，咱们换一个信号来监听，取参数的路子也不用重新学。要是您只想知道信号来没来，等的是异步那头的回应，QSignalSpy 还备了 `wait()`，它等到信号来了或者超时了才返回，带 std::chrono 时长参数的重载是 Qt 6.6 起才有的，这一点笔者是在 Qt 的 QSignalSpy 文档上核对过的。咱们这篇用不到异步，您记下有这个入口就行。

## 让测试点鼠标

鼠标用例轮到了增大按钮。QTest::mouseClick 拿到咱们给的控件和按键，点击的位置默认落在控件的中央，正好是用户手指最常落的地方：

```cpp
// 鼠标：左键点在增大按钮上。
void ReaderWindowTest::mouseClickOnIncreaseButton()
{
    ReaderWindow window;
    QSpinBox* spin = spinOf(window);
    spin->setValue(12);
    QSignalSpy spy(spin, &QSpinBox::valueChanged);
    QVERIFY(spy.isValid());
    QTest::mouseClick(window.increase_button(), Qt::LeftButton);
    QCOMPARE(spin->value(), 13);
    QCOMPARE(spy.count(), 1);
    QCOMPARE(spy.last().at(0).toInt(), 13);
}
```

按钮的 clicked 触发了 stepUp，stepUp 把值加了一格，valueChanged 跟着发了一次。咱们故意让键盘和鼠标两条路走同一个输入框，为的就是下面的用例：到了上限，两条路都不该有一点儿的动静。

```cpp
// 到了上限再点，值不动，信号一次也不该发。
void ReaderWindowTest::buttonAtMaximumEmitsNothing()
{
    ReaderWindow window;
    QSpinBox* spin = spinOf(window);
    spin->setValue(32);
    QSignalSpy spy(spin, &QSpinBox::valueChanged);
    QVERIFY(spy.isValid());
    QTest::mouseClick(window.increase_button(), Qt::LeftButton);
    QCOMPARE(spin->value(), 32);
    QCOMPARE(spy.count(), 0);
}
```

输入框的值已经到 32 的上限，您再点一次它也纹丝不动，通知的次数是零。零通知的断言手测最难保证，您手点完谁也不会去数“预览恰好一次都没闪”，QSignalSpy 替咱们记着，count 写的是 0 就得是 0。

## 三个用例一起跑

```text
********* Start testing of ReaderWindowTest *********
Config: Using QtTest library 6.12.0, Qt 6.12.0 (x86_64-little_endian-lp64 shared (dynamic) release build; by GCC 16.2.1 20260810), arch unknown
PASS   : ReaderWindowTest::initTestCase()
PASS   : ReaderWindowTest::keyClickStepsSpinBox()
PASS   : ReaderWindowTest::mouseClickOnIncreaseButton()
PASS   : ReaderWindowTest::buttonAtMaximumEmitsNothing()
PASS   : ReaderWindowTest::cleanupTestCase()
Totals: 5 passed, 0 failed, 0 skipped, 0 blacklisted, 13ms
********* Finished testing of ReaderWindowTest *********
```

下面的输出出自笔者在 Qt 6.12.0（Linux，offscreen 平台插件）上编译运行的工程，配的是 CMake 4.4.4 和 GCC 16.2.1。按键和鼠标事件怎么送到控件，笔者对照的是 doc.qt.io 当前的 QTest 命名空间文档，Qt 6.9.1 的 testlib 源码里 qtestkeyboard.h 和 qtestmouse.h 是同一套实现，行为的基线咱们照全书的约定按 6.9.1 核对。模拟的点击落在控件中央、焦点决定按键的去向，这些都写在了文档里，咱们的测试也验证过。

测试在 offscreen 下跑得通了，说明咱们的模拟不需要真窗口。您在桌面上手动复核一遍第七卷[《只用键盘调字号，观察预览文字的变化》](/gui/07-input-and-accessibility/01-font-size-with-keyboard-only)里的体验，两边对上了，行为链就有人守着了。下一篇咱们把取消按钮的实验线也交给测试，取消的路线比今天的多一步分支，也更需要一个不会手抖的助手。

## 官方文档参考

- [Qt 文档 · QTest](https://doc.qt.io/qt-6/qtest.html)：keyClick、keyClicks、mouseClick 的参数与默认行为，笔者打开核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QSignalSpy](https://doc.qt.io/qt-6/qsignalspy.html)：计数、取参数与 `wait()` 的说明，chrono 版 `wait()` 的 since 标注在这一页核对过。
