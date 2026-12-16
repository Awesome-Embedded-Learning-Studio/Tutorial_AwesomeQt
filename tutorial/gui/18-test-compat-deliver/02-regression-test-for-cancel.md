---
title: "应用 16 磅，试过 20 磅再取消：给阅读器写一条回归测试"
description: "咱们把应用、试 20、取消这条实验线写成回归测试，断言取消之后回到 16，测试输出原样贴给您。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 应用 16 磅，试过 20 磅再取消：给阅读器写一条回归测试

全书开篇的那道题，您在第八卷已经用日志答过一回：应用了 12，试了 20，点了取消，回来的还是 12。日志是人跑出来的，跑的人一累，实验就可能漏掉了一步，改了设置窗口的代码，您没法保证每回都把日志从头对到尾。所以开篇的实验线到了这一卷就交给了测试，应用 16 磅的路子，配上试过 20 磅再取消的顺序，断言取消之后回到了 16，机器替您把每一步盯下来。您带着第八卷[《给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox》](/gui/08-window-commands-dialogs/08-apply-ok-cancel-dialog)和[《临时预览和已应用的字号分别存在哪里》](/gui/08-window-commands-dialogs/09-preview-versus-applied-state)里的设置窗口，再带上上一篇的模拟输入，就够了。您读完之后，手里多了 `cancelRevertsToAppliedSize` 这样的回归测试，设置窗口谁改坏了取消的行为，它都会拦在交付的前面。

## 基线为什么是 16，不是前面的 12

题里的 16 是咱们这篇自己设的起点，前面的卷里用的是 12，咱们说 16 和 12 并不冲突，因为它们各有各的差事。12 是初次安装时的出厂值，它还受第九卷[《用 QSettings 保存已经应用的字号，重新打开窗口核对》](/gui/09-documents-and-files/01-persist-applied-font-size)的影响，您机器的设置文件里存的是几，新窗口的起步就是几。回归测试要的基线，得是咱们自己当场立起来的已知值，不能依赖任何机器上设置文件里存了什么，所以测试开头就调用 `applyFontSize(16)`，让起点被应用成了 16，后面的实验线就在这个已知的家底上走。您读到别的测试时也可以留心这一点，好的测试基线都是自己立起来的，而不是向环境借的。隔离的道理也一样，咱们示例里的窗口没有接 QSettings，测试不用清任何环境的状态，您手里真实的窗口要是读了设置文件，测试开头就得把相关的键清掉或者注入已知的值，不然咱们这边的绿测试，到了别的机器上就红了。

## 回归测试的写法

测试的骨架还是上一篇的路子，模拟的输入走键盘和鼠标的路子，通知和结果咱们都交给断言。片段的头几行是 include 的清单，控件在窗口头文件里只有前向声明的份，`box->button(...)` 返回的指针要交给 QPushButton 用，缺了其中任何一行，读者拼起来就编不过：

```cpp
#include <QPushButton>
#include <QDialogButtonBox>
#include <QSignalSpy>
#include <QSpinBox>
#include <QtTest>
#include "settings_window.h"
```

正文窗口里的 `font_size_spin_`，咱们给它的 objectName 有着落，全书的约定是 objectName 写成变量名本身，成员的尾下划线也进了名字，所以咱们把名字写成了 font_size_spin_，出处是咱们第一卷第 9 篇的[《在调试器里辨认窗口、子控件和布局对象》](/gui/01-first-window/09-objects-in-debugger)，findChild 按名字找控件的路子从那里来：

```cpp
// 回归测试：应用 16，改到 20，取消，回到 16。
void ReaderWindowTest::cancelRevertsToAppliedSize()
{
    SettingsWindow window;
    QSpinBox* spin = window.findChild<QSpinBox*>("font_size_spin_");
    QDialogButtonBox* box = window.findChild<QDialogButtonBox*>();
    QPushButton* cancel = box->button(QDialogButtonBox::Cancel);
    QVERIFY(spin != nullptr);
    QVERIFY(cancel != nullptr);
    window.applyFontSize(16);
    QCOMPARE(window.appliedSize(), 16);
    spin->selectAll();
    QTest::keyClicks(spin, "20");
    QCOMPARE(spin->value(), 20);
    QCOMPARE(window.appliedSize(), 16);
    QSignalSpy valueSpy(spin, &QSpinBox::valueChanged);
    QSignalSpy finishedSpy(&window, &QDialog::finished);
    QVERIFY(valueSpy.isValid());
    QVERIFY(finishedSpy.isValid());
    QTest::mouseClick(cancel, Qt::LeftButton);
    QCOMPARE(spin->value(), 16);
    QCOMPARE(window.appliedSize(), 16);
    QCOMPARE(valueSpy.count(), 1);              // 取消只触发一次退回
    QCOMPARE(finishedSpy.count(), 1);
    QCOMPARE(finishedSpy.first().at(0).toInt(), 0); // Rejected
}
```

咱们逐段说说用例在防什么。`QTest::keyClicks(spin, "20")` 之前咱们调了一句 `spin->selectAll()`，它模拟的是用户全选再输入的动作，选中的内容会被敲进去的头一个数字替换掉，输入框里留下的就是干净的 20。没有这一句的话，旧值和新值就搅在一起了，断言的起点也跟着歪了。`applyFontSize(16)` 立起了已知的基线，紧跟的 `QCOMPARE(window.appliedSize(), 16)` 确认基线立住了。`QTest::keyClicks(spin, "20")` 模拟的是您把 20 敲进输入框的动作，此时的预览态是 20，`applied_size_` 还守着它的 16，两句 `QCOMPARE` 把两种状态都查了。您点下取消之后，断言就有了三层：输入框回到了 16，已应用的值还是 16，退回的动作恰好触发了一次 valueChanged， finished 恰好发了一次、结果码是 Rejected。中间任何一层断了，您都能从输出的行号知道取消的哪一步出了问题。取按钮用的 `box->button(QDialogButtonBox::Cancel)` 是第八卷第 8 篇标准按钮的取法，拿那篇的窗口直接就能跑。要是哪一篇的按钮条换成了 addButton 加的自定义文字按钮，这个取法取回来的就是空了，咱们就得改用 buttons() 配按钮的文字来找，这个差别咱们在这儿交代清楚了。

## 再加一条：取消之后窗口还得能干活

回归测试常见的盲区，是只验出错的那路分支，修完之后正常的路反而没人看着了。咱们补上一条用例，您在取消之后再应用一次，窗口的行为得跟没取消过的一样：

```cpp
// 取消之后再应用，窗口还得正常干活。
void ReaderWindowTest::applyAfterCancelKeepsWorking()
{
    SettingsWindow window;
    QSpinBox* spin = window.findChild<QSpinBox*>("font_size_spin_");
    QDialogButtonBox* box = window.findChild<QDialogButtonBox*>();
    QPushButton* cancel = box->button(QDialogButtonBox::Cancel);
    QPushButton* apply = box->button(QDialogButtonBox::Apply);
    window.applyFontSize(16);
    spin->selectAll();
    QTest::keyClicks(spin, "20");
    QTest::mouseClick(cancel, Qt::LeftButton);
    QCOMPARE(spin->value(), 16);
    spin->selectAll();
    QTest::keyClicks(spin, "18");
    QTest::mouseClick(apply, Qt::LeftButton);
    QCOMPARE(window.appliedSize(), 18);
    QCOMPARE(spin->value(), 18);
}
```

取消把输入框退回了 16，接着您改到 18 点下应用，已应用的值就成了 18。要是有人为了修取消的问题，在取消的分支里多动了什么，把应用的入口也带坏了，咱们的用例会替您把它揪出来。

## 跑一遍

```text
********* Start testing of ReaderWindowTest *********
Config: Using QtTest library 6.12.0, Qt 6.12.0 (x86_64-little_endian-lp64 shared (dynamic) release build; by GCC 16.2.1 20260810), arch unknown
PASS   : ReaderWindowTest::initTestCase()
QDEBUG : ReaderWindowTest::cancelRevertsToAppliedSize() applied: 12
QDEBUG : ReaderWindowTest::cancelRevertsToAppliedSize() applied: 16
PASS   : ReaderWindowTest::cancelRevertsToAppliedSize()
QDEBUG : ReaderWindowTest::applyAfterCancelKeepsWorking() applied: 12
QDEBUG : ReaderWindowTest::applyAfterCancelKeepsWorking() applied: 16
QDEBUG : ReaderWindowTest::applyAfterCancelKeepsWorking() applied: 18
PASS   : ReaderWindowTest::applyAfterCancelKeepsWorking()
PASS   : ReaderWindowTest::cleanupTestCase()
Totals: 4 passed, 0 failed, 0 skipped, 0 blacklisted, 12ms
********* Finished testing of ReaderWindowTest *********
```

下面的输出出自笔者在 Qt 6.12.0（Linux，offscreen 平台插件）上编译运行的工程。输出里的 QDEBUG 行是 `applyFontSize` 里那句日志，第八卷第 9 篇里的实验线靠它核对结果。每个用例开头的 applied: 12 是窗口构造函数里的初始提交，跟着的 applied: 16 是咱们立基线的那一次，基线的每一步都报在了纸上，机器跑的实验，日志和断言都留着了。finished 的结果码、valueChanged 的触发时机，笔者照着 Qt 6.9.1 的官方文档核对过，跟第八卷当时的口径是一致的。

您从这一篇起，改设置窗口的任何一行，都让咱们的测试跟着跑一遍，取消的行为就不怕再被谁带坏了。用例的名字咱们也起得直白，`cancelRevertsToAppliedSize` 读出来就是它验的行为，将来输出里哪条红了，您不用翻代码就知道坏的定是什么。咱们的测试还能跟着构建走，机器替人跑的活儿，总比人记着跑的做法要可靠。第十二卷的收尾篇还会让您换一台电脑把开篇的实验线用键盘重新做一遍，那时您手里已经有机器守着，人只管把屏幕上的现象对一遍。

## 官方文档参考

- [Qt 文档 · QTest](https://doc.qt.io/qt-6/qtest.html)：keyClicks 的字符输入行为，笔者打开核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QSignalSpy](https://doc.qt.io/qt-6/qsignalspy.html)：通知计数与参数的取法。
