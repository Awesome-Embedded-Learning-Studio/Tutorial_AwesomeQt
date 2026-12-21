---
title: "QLineEdit：回显、校验器和三个文本信号"
description: "密码框的圆点底下 text() 给的是什么，超过 maxLength 的内容去了哪，校验器拦字符和拦提交是两件事，textEdited 为什么只认人手敲的字。行为对照 Qt 6.9.1 源码。"
classes:
  - QLineEdit
  - QValidator
  - QIntValidator
  - QRegularExpressionValidator
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QLineEdit：回显、校验器和三个文本信号

QLineEdit 管的是单行的文本输入，您在登录框和搜索栏里敲的字都从它走。多行的文字归 QTextEdit 和 QPlainTextEdit 管的，带上下箭头的数值输入归 QSpinBox，您按内容挑就行。

创建它只要几行的，提示文字、长度上限和清除按钮是您最常配的三样：

```cpp
#include <QLineEdit>

auto *search = new QLineEdit(this);
search->setPlaceholderText("搜索...");
search->setMaxLength(20);
search->setClearButtonEnabled(true);
```

它的常用手段不多，每一处却都有让您愣一下的细节，笔者在本页把这几处顺着走一遍，走完您再看页尾配套的工程。

## 空框里的灰字只是画上去的

您给输入框设了提示文字，框里空着的时候灰字就出现了，您也许担心它算不算内容。笔者替您看过，它是画上去的，`text()` 读出来的内容里从来没有它。绘制入口处的一道检查管着它，文本为空、输入法的前编辑区也为空的时候它才肯画（`qlineedit_p.h:164–167`），画的时候用的是调色板里的占位文字颜色（`qlineedit.cpp:2016–2028`）。

所以占位文字您拿来当提示用就好了，它当不了默认值的，程序读值的时候读到的仍是空串，提交之前您要自己判断框是不是空的。

## 密码框的圆点只管显示，text() 给的仍是明文

`setEchoMode(QLineEdit::Password)` 把您敲的每个字符画成圆点，看着像是字符被改掉了。其实字符一个都没动，改的只是显示。`displayText()` 在密码模式下返回一串平台相关的掩码字符，文档里的说法是，它返回的可能是一串星号（`qlineedit.cpp:330–340`），而 `text()` 始终返回用户敲进去的原文。您把密码写进日志的时候用错了函数，圆点是救不了您的，明文就照样泄漏了。

`PasswordEchoOnEdit` 是手机密码框的行为，字符敲下去的一瞬显示明文，过一会儿它就换成了圆点。换的时间不是写死的，Qt 从平台主题里读 `PasswordMaskDelay` 的值（`qwidgetlinecontrol.cpp:336`），您敲键的时候定时器按它启动（`qwidgetlinecontrol.cpp:806–815`），定时器到点就重绘了一次，圆点就出来了（`qwidgetlinecontrol.cpp:1540–1544`）。焦点离开的时候回显的状态也被复位（`qlineedit.cpp:1942–1945`）。

回显模式改的不只是画面，`setEchoMode()` 顺手给输入法挂了一组提示，隐藏文本和禁预测的开关都随模式走（`qlineedit.cpp:547–557`）。密钥类的输入您就选 `NoEcho`，它连圆点都不画的，旁观者是数不出长度的。

## 超过 maxLength 的内容被悄悄截断

您给输入框设了 `setMaxLength(20)`，用户敲键敲到 20 个字符之后就进不去字了，这个您好理解。出事的是程序的一侧，`setText()` 塞进来的文本超长了，超出的一段是被直接切掉的，它不报错也不发信号的。收文本的代码里写的是取前 `maxLength` 个字符（`qwidgetlinecontrol.cpp:744–745`），粘贴走的也是同一条口子，您的输入框装得下几个字符就插进去几个（`qwidgetlinecontrol.cpp:840–848`）。

不设的时候上限是 32767 个字符（`qlineedit.cpp:366`），单行的输入里您一般碰不到它。真正要当心的是上面的行为，程序里从剪贴板或者配置文件读来的长字符串，塞进设了上限的输入框之前，您要自己检查长度，指望它报错是等不来的。

## 校验器判 Invalid 的字符进不了框

`setValidator()` 您挂上校验器之后，每次文本变动收尾的代码都要拿当前文本去问一遍 `validate()`（`qwidgetlinecontrol.cpp:683–686`），答案是 Invalid 的话它就当场发出 `inputRejected`（`qwidgetlinecontrol.cpp:694`），后面紧跟的分支把文本退回改动之前的样子（`qwidgetlinecontrol.cpp:697–701`）。所以非法的字符根本落不进框，您连拒绝的提示都来不及看到，字符就没了。

`QIntValidator` 的判断有一条对您要紧，它做的是整串的解析，范围之外的输入多数时候给的仍是 Intermediate，字符就留在了框里。拿范围 1 到 150 的年龄框来说，您敲一个 0，它比上限的位数短，又可能是 10 的开头，验证器就放它进来了（`qvalidator.cpp:387–418`）。0 就这样停在了框里，看着像合法的值。

## 半截输入放进了框，回车和失焦却等不来 editingFinished

用户在框里填完了按回车，或者点了别处让框失了焦，`editingFinished` 就该发了，您的提交逻辑多半挂在它上面。它有两个前提您要知道。回车的路上，`hasAcceptableInput()` 或者 `fixup()` 得有一个是过得去的，过不去的话事件被忽略，信号就是一声不响的（`qwidgetlinecontrol.cpp:1646–1655`）。失焦的路上过的是同一道检查（`qlineedit.cpp:1957–1963`）。

您把上一节和本节合起来看，那个 0 是 Intermediate 的值，它留在了框里，回车和失焦就都等不来提交了。表单看着是填完了，数据就是没进去的，用户那边是一点动静都没有的。处理的路子有几条，提交按钮里您自己做一遍完整的校验是最稳的，校验器的职责您只当它是输入途中的帮手。

## textEdited 只认人手敲的，setText 过的字不算

三个文本信号里您最容易混的是 `textChanged` 和 `textEdited`，它们的分工落在一个内部标志上。改动收尾的同一处代码里两条发射挨着写，标志为真的话它才发 `textEdited`，`textChanged` 则是不看来路的（`qwidgetlinecontrol.cpp:710–715`）。用户敲键和粘贴走的路径标志为真，程序调 `setText()` 走的路径标志为假。

自动补全选中词条走的恰好是程序的路径。您给输入框接上 QCompleter 的时候，补全器的 `activated` 被直连到 `QLineEdit::setText`（`qlineedit_p.cpp:79–81`），您从列表里选中的词是 `setText()` 塞进去的，`textEdited` 是不响的，发出来的只有 `textChanged`。实时搜索挂在 `textEdited` 上的时候，选中词条的举动就漏搜了，您要在 `activated` 里自己补一发。

所以要区分用户的操作和程序的赋值，您连 `textEdited`，“内容被改过”的标志位才不会被初始化的 `setText()` 误触。要做实时的预览，来路不挑的 `textChanged` 才是对的。

## 跑一跑配套的工程

入门示例是一个用户注册的表单，笔者给您摆了五个输入框，各自的手段都是配好了的，窗口下方的信号日志区实时打出三个信号的次序。

```bash
cmake -S src/examples/beginner/03-qtwidgets/22-qlineedit-beginner -B build/qlineedit-beginner
cmake --build build/qlineedit-beginner
./build/qlineedit-beginner/22-qlineedit-beginner
```

用户名一栏您敲中文或者横线，字符是进不去的，框里留着的只有字母、数字和下划线。确认密码和密码不一致的时候您点了别处，红色的提示就出来了。演示区的 setText 按钮您去按了，日志里就出一条 `textChanged` 了，`textEdited` 是不出现的，本页倒数第二节讲的就是这件事。它是一个界面程序的演示，日志画在窗口里给您看，终端上是没有输出的。

进阶示例把校验器、掩码和自动补全摆成了三个分区，笔者在这里逐个带您看。

```bash
cmake -S src/examples/advanced/03-qtwidgets/22-qlineedit-advanced -B build/qlineedit-advanced
cmake --build build/qlineedit-advanced
./build/qlineedit-advanced/22-qlineedit-advanced
```

第一分区的 IPv4 校验器是笔者自己写的，每一段限的是 0 到 255 的范围，前导零也算非法的，状态标签跟着您的输入在 Intermediate 和 Acceptable 之间挪，敲到第三段的 3 想凑 300 的时候字符就进不去了，框里是停在 30 的。第二分区是电话的掩码，括号和连字符是自动摆好的，掩码没填满的时候 `text()` 读回来的值带着分隔符。第三分区的搜索框配了 QCompleter，词藏在词腹里您也搜得出来，您从列表里选中词条的举动，日志里是只有 `textChanged` 接住它的。

## 另见

- [速查：QLineEdit](/cheatsheet/03-qtwidgets/22-qlineedit)，创建、回显、掩码、校验器和信号的速查卡。
- [手册：QTextEdit](/beginner/03-qtwidgets/23-qtextedit)，多行文本的编辑器。
- [手册：QDialog](/beginner/03-qtwidgets/06-dialog-system)，`editingFinished` 常和对话框的提交凑在一起。
- [教程：输入到一半的内容算不算错：QLineEdit、校验器和正则表达式](/gui/06-choosing-controls/09-lineedit-validators-and-regex)，三种校验状态往深处走。
- [教程：回车提交与 Esc 退出，和输入法选词冲突时怎么办](/gui/07-input-and-accessibility/03-enter-escape-versus-ime)，回车键和输入法的牵扯。
- [文档：QLineEdit（Qt 6）](https://doc.qt.io/qt-6/qlineedit.html)，[QValidator](https://doc.qt.io/qt-6/qvalidator.html)，[QIntValidator](https://doc.qt.io/qt-6/qintvalidator.html)，[QRegularExpressionValidator](https://doc.qt.io/qt-6/qregularexpressionvalidator.html)。
