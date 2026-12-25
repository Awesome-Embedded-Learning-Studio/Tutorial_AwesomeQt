---
title: "如果用户什么都没有输入呢"
description: "给加法窗口指出错误输入的位置，在修改输入时清除旧结果，并练习修正后重新计算。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 17 节
  variant: published
---

# 如果用户什么都没有输入呢

您已经在[加法窗口](/gui/00-gui-bootstrap/16-addition)里给两个数限定了范围，也见过输入改了、旧结果还留着的现象。这一篇咱们继续改同一份 HelloQt 副本，让窗口指出错误的输入。您修改文字时会清除结果。您再按按钮就能重新计算。笔者按 Qt 6.9 系列文档核对了代码，也在 Linux 的 Qt 6.12.1 上编译并离屏运行过。

## 让提示指向具体的输入框

请您打开副本里的 `main.cpp`，找到按钮的 `QObject::connect`。保留读取 `leftOk`、`rightOk`、`left` 和 `right` 的四行。把共同的 `if` 判断开始到显示加法结果的 `resultLabel.setText(...)` 行结束的整段代码，替换成下面的片段。结果行本身也在替换范围里，连接末尾的 `});` 则保留：

```cpp
if (!leftOk || left < -999 || left > 999) {
    resultLabel.setText("第一个数请输入 -999 到 999 的整数");
    leftEdit.setFocus();
    return;
}
if (!rightOk || right < -999 || right > 999) {
    resultLabel.setText("第二个数请输入 -999 到 999 的整数");
    rightEdit.setFocus();
    return;
}
resultLabel.setText(QString::number(add(left, right)));
```

`toInt(&leftOk)` 的 `leftOk` 告诉咱们转换是否成功。空文字、字母、超出 `int` 能表示的范围都会让转换失败。即使转换成功了，数值超出 -999 到 999 的范围时也不会计算。只看 `toInt()` 的返回值不够，因为合法的 `0` 和转换失败都可能得到零。遇到错误时咱们用 `return` 退出本次按钮处理函数，所以下面的 `add` 只会收到范围内的两个整数。

咱们从左到右检查。如果您填的两个数都有问题，就会看到第一个数的提示。`setFocus()` 把键盘输入焦点交给相应的输入框，您可以直接改它，另一个输入框原有的文字不会丢。您改完再点按钮。您会在右侧输入仍有错误时看到第二个数的提示。

Rachel Krause 的文章讨论了表单出错后怎样帮助用户修改，建议让用户容易找到出错的字段，并且看懂提示里的修正方法。咱们把字段名称和允许的范围写进结果标签，再把焦点交给出错的输入框。提示位于两个输入框下方的共用标签，字段更多时可以考虑把提示放得离对应的输入框更近。文章的完整信息和链接放在文末。

## 输入一变，旧结果就消失

请您把下面两条连接放在按钮连接之后、`window.show()` 之前：

```cpp
QObject::connect(&leftEdit, &QLineEdit::textChanged, &window, [&] {
    resultLabel.clear();
});
QObject::connect(&rightEdit, &QLineEdit::textChanged, &window, [&] {
    resultLabel.clear();
});
```

`textChanged` 是输入框文字变化时发出的信号，咱们用 `clear()` 清空结果标签。无论您改哪边，只要输入框的文字实际变化，结果和错误提示都会清除。您再次点击计算按钮时窗口会重新检查两个数。程序用 `setText()` 把输入框改成不同的文字时，也会发出 `textChanged` 的信号。设置的文字与原文字相同时，输入框的文字没有变化，所以不能指望它发出这个信号。`textEdited` 则针对用户的编辑。您可以在 Qt 6.9 系列的 [QLineEdit 文档](https://doc.qt.io/qt-6.9/qlineedit.html#textChanged)里查两者的区别。

## 改错以后再试一次

请您重新构建并运行副本。两个输入框都留空的时候按下计算按钮，会看到第一个数的提示。左边填了 `3` 再点计算，会看到第二个数的提示。右边填了 `5` 再点计算，结果是 `8`。如果连续点击两次计算按钮的话，结果仍是 `8`，程序不会把上一次的结果再次相加。

咱们再把左边改成 `7`，结果标签会清空。您点按钮后就会看到 `12`。您把左边改成 `abc`、空文字或 `1000` 后点击计算，窗口都会提示第一个数需要 -999 到 999 的整数。您把它改为 `-999`、右边改为 `999` 后点击，结果为 `0`。您把两个输入都改为 `999` 再计算会得到 `1998`，而都改为 `-999` 再计算则得到 `-1998`。

现在咱们拉大窗口，控件还留在手工指定的位置。[让布局安排计算器](/gui/00-gui-bootstrap/18-first-layout)会保留这里的检查，改由布局处理控件的位置和大小。

## 参考资料

- Rachel Krause，[10 Design Guidelines for Reporting Errors in Forms](https://www.nngroup.com/articles/errors-forms-design-guidelines/)：文章介绍表单错误的定位、提示与修正，咱们用它检查本例的提示是否说明了位置和允许的输入。
