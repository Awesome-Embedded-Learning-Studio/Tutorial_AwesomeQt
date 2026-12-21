---
title: "QInputDialog：取消时回什么、范围与校验"
description: "用户点了取消，四个静态函数回的东西并不一样，数字模式的回车会把非法值顶回去，OK 键跟着合法性变灰。这些行为都对照 Qt 6.9.1 源码。"
classes:
  - QInputDialog
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QInputDialog：取消时回什么、范围与校验

QInputDialog 管的是“应用问用户要一个值”的对话框，您写一行静态函数，它就弹出带输入框的小窗口来。报消息给用户的活归 QMessageBox，它和本页的类是一对搭档，您分辨清楚就行，一个替咱们向用户输出信息，一个替咱们从用户收数据。

拿一段文本的创建只要十行上下，父窗口、标题、提示语和默认值您一起传进去，返回值里的 `ok` 告诉了您用户确认没有：

```cpp
#include <QInputDialog>

bool ok = false;
QString name = QInputDialog::getText(this, "重命名文件",
                                     "请输入新文件名:", QLineEdit::Normal,
                                     "untitled.txt", &ok);
if (ok && !name.isEmpty())
    renameFile(name);
```

## 用户点了 Cancel，四个函数回的东西并不一样

咱们把最容易想当然的事当场定下来，您点了 Cancel 之后函数回什么，答案是各回各的。getText 与 getMultiLineText 回的是空 QString（`qinputdialog.cpp:1155`），getInt 回了您传进去的初值（`qinputdialog.cpp:1248`），getDouble 也是回初值的（`qinputdialog.cpp:1297`），getItem 回的是打开时选中的条目（`qinputdialog.cpp:1350`）。

于是有一件事对四个函数都成立了，用户取消和用户原样确认了初值，回的东西一模一样，`ok` 指针是您唯一的凭据，判断的时候它不能省。getText 这边还有了另一层，用户什么都不填就点了 OK，`ok` 为 true 而文本是空的，您的业务不允许空输入的话，`isEmpty()` 也得您自己查。

## getInt 里范围在前、值在后，顺序反了初值就被夹掉

getInt 的实现里，`setIntRange` 排在 `setIntValue` 的前面（`qinputdialog.cpp:1238–1239`），咱们说这样的顺序是刻意的。QSpinBox 出生时的范围是 0 到 99（`qspinbox.cpp:165–173`），您手动构造对话框时把 `setIntValue(8080)` 写在 `setIntRange(1024, 65535)` 的前面，8080 就在那一步被夹成了 99，范围往后放宽了也回不来，面板上显示的是 99。

夹紧发生在赋值的那一句，`value = bound(val)` 是 `QAbstractSpinBoxPrivate::setValue` 的头一件活（`qabstractspinbox.cpp:1758`）。静态函数也是一样的，您传的初值越了界，它就被悄悄夹到了边界上，函数不给任何的提示。排代码的时候您把范围放在值前面，这件事就影响不到您了。

## 数字模式下按回车，非法值被顶回去，OK 键跟着变灰

您在整数输入框里手敲一个超出范围的数，接着按了回车，看到的数字就被顶回了上一个合法值，对话框也纹丝不动了。干活的代码在 QInputDialogSpinBox 的 `keyPressEvent` 里（`qinputdialog.cpp:86–94`），它是给 QSpinBox 补了校验的子类，回车到达时当前输入不合法的话，事件就不再往下传了，`setProperty("value", property("value"))` 把显示值拉了回去。

同一套子类还管着 OK 键的亮灰。内部的 `textChanged(bool)` 信号连到了按钮排 OK 的 `setEnabled` 槽上（`qinputdialog.cpp:316`），输入不合法的话 OK 当场变灰，合法了再亮回来。您要靠这套联动，就得走 `setInputMode(QInputDialog::IntInput)` 的实例化用法，`setIntRange()` 把合法范围给足了。

## 文本模式的 OK 一直亮着，校验得您自己来

OK 变灰的连接只接在整数和浮点两只 spinbox 上，lineEdit 是没有份的，所以文本模式的 OK 咱们看到的一直是亮的，空串也是能提交的。您的程序要做格式校验的话，静态 getText 的参数表里没有 validator 的位置，您得手动构造对话框，再把验证器设到内部的控件上。这段是实例化加校验的骨架：

```cpp
QInputDialog dialog(this);
dialog.setWindowTitle("服务器地址");
dialog.setLabelText("请输入 IP 地址:");
dialog.setTextValue("192.168.1.1");
dialog.findChild<QLineEdit *>()->setValidator(
    new QRegularExpressionValidator(ipRegex, &dialog));
```

属性函数里还藏着个不起眼的小动作，`setTextValue` 进门干的头一件事就是 `setInputMode(TextInput)`（`qinputdialog.cpp:657–671`），`setIntValue` 和 `setDoubleValue` 也各自切回了自己的模式。您上一句 `setIntValue(8080)`、下一句 `setTextValue` 设文本，模式就已经被切回了 TextInput，整数面板根本就没有上过场了。所以模式类的调用您放在最前面排。

## getItem 的下拉默认就能打字

getItem 的 `editable` 参数默认值是 `true`（`qinputdialog.h:135`），默认状态下用户是能打字的，既能从列表里选到想要的项，也能敲进不在列表里的自定义文本。您要的是只能从给定的选项里挑的场景，月份或者编码就属于这样的场景，`false` 就得您自己传。

列表选择没有独立的输入模式。私有实现里的判据只问一句，您的下拉框里有没有条目（`qinputdialog.cpp:169`），您调 `setComboBoxItems()` 塞进了条目，输入件就换成了下拉框，`inputMode()` 报回来的仍是 TextInput。

## getDouble 的 decimals 默认一位，step 排在参数表末尾

getDouble 的 `decimals` 默认值是 1（`qinputdialog.h:145`），您要收两位小数，比如想收 3.14 这样的缩放比例，decimals 就得被您显式传成 2。精度是显示和取值共用的，咱们设了 2 的话，拿回来的数就是四舍五入到两位的，没有显示两位、内部存全精度的说法。

`step` 这个参数排在 `flags` 的后面（`qinputdialog.h:146`），位置在参数表的末尾。您想给 getDouble 调步长，中间的 `ok` 与 `flags` 也得一齐写出来，这是历史演进留下的排法。

## 取消不发 Selected 信号，收尾连它最稳

对话框关闭的时候 `done()` 在干活（`qinputdialog.cpp:1086–1109`），带 Selected 后缀的三个信号，只在 result 非零的时候发，也就是您确认了才发，取消是不发的。textChanged 一类不带 Selected 的信号是变了就发的。您做非模态用法的时候，收尾的逻辑连到 Selected 这边，取消就不会误触了。`open(receiver, member)` 自动挑信号、关窗自动断连的活，也是在这个函数里收了尾的。

## 跑一跑配套的工程

```bash
cmake -S src/examples/beginner/03-qtwidgets/63-qinputdialog-beginner -B build/63-qinputdialog-beginner
cmake --build build/63-qinputdialog-beginner
./build/63-qinputdialog-beginner/63-qinputdialog-beginner
```

这是个带界面的 GUI 程序，您启动它，窗口的上方摆了五个按钮，下方是一个只读的结果区。您点“输入文件名”，弹出的文本框里默认是 untitled.txt，删空了再点 OK，结果区记下的是“用户未输入任何内容”，咱们说的 ok 为 true、文本为空就是它。“设置字号”的范围是 1 到 72，“缩放比例”保留的是两位小数，“选择编码”的下拉框打不进字，编辑被关掉了。您点“用户登录”，弹的是自定义 QDialog，用户名少于四个字符或者密码少于六个的时候，输入框边框变红而对话框不关闭，校验写在它重写的 `accept()` 里。

## 另见

- [速查：QInputDialog](/cheatsheet/03-qtwidgets/63-qinputdialog)，四个静态函数和实例化用法的速查卡。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，QDialog 的用法。
- [教程：在原处改、用 QInputDialog 询问，还是交给 QWizard 分步收集](/gui/08-window-commands-dialogs/10-inline-inputdialog-or-wizard)，问用户的几种办法各画一条适用线。
- [文档：QInputDialog（Qt 6）](https://doc.qt.io/qt-6/qinputdialog.html)
