---
title: "QLineEdit 速查"
description: "QLineEdit 怎么创建、怎么配提示文字和长度上限、怎么切回显模式、怎么挂掩码和校验器，笔者按用法逐个讲。"
classes:
  - QLineEdit
  - QValidator
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QLineEdit 速查

QLineEdit 管的是单行的文本输入，您在登录框和搜索栏里敲的字都从它走。笔者在本页按用法把它的 API 讲一遍，开头是创建和几个您最常改的属性，往后依次是回显模式、输入掩码、校验器和信号的用法。它的表现为什么会这样、哪一步会出事，笔者都放在了手册页里，本页您只看怎么用。

## 创建，连同最常改的几个属性

创建的时候您把父对象传进去就行，释放跟着父对象走了，您不用管：

```cpp
#include <QLineEdit>

auto *search = new QLineEdit(this);
search->setPlaceholderText("搜索...");
search->setMaxLength(20);
search->setClearButtonEnabled(true);
```

`setPlaceholderText` 配的是空框里的灰字提示，它是不算在内容里的，`text()` 里没有它的。`setMaxLength` 限的是字符数，中文和英文您都按一个算，程序 `setText()` 塞进来的超长文本会被悄悄截断，塞之前您要自己查长度。`setClearButtonEnabled` 在框的右侧画一枚清除按钮，搜索框上您建议常开。`setReadOnly(true)` 切成只读的，用户改不了字，但是选中和复制还在，只读和 `setEnabled(false)` 的差别就在这里。

## 回显模式：setEchoMode

`setEchoMode()` 决定字符怎么画，四个值里您常用的有三个：

```cpp
auto *name = new QLineEdit(this);                      // Normal，默认
auto *pass = new QLineEdit(this);
pass->setEchoMode(QLineEdit::Password);                // 圆点
pass->setEchoMode(QLineEdit::PasswordEchoOnEdit);      // 敲入时明文，稍后变圆点
pass->setEchoMode(QLineEdit::NoEcho);                  // 什么都不画
```

圆点只改的是显示，`text()` 给的仍是明文，密码进日志之前您要自己加密。掩码样子的显示您读 `displayText()`。

## 输入掩码：setInputMask

掩码是笔者眼里的一张逐位填空模板，格式字符摆好了位置，用户只管往空位里填就行了：

```cpp
auto *phone = new QLineEdit(this);
phone->setInputMask("(999) 999-9999");
auto *ip = new QLineEdit(this);
ip->setInputMask("000.000.000.000;_");   // 空位显示成下划线
```

`9` 是必填的数字，`0` 是可留空的数字，`A` 是必填的字母，小写的 `a` 可留空，`>` 让后续的字母转大写。读值您用 `text()`，它把空位和占位符都剥掉了，字面的分隔符原样留下，掩码没填满的时候读回来的是半成品，提交之前您要用 `hasAcceptableInput()` 查一道。

## 校验器：setValidator

校验器在输入的途中就拦下不合法的内容，Qt 内置了三个给您挑：

```cpp
#include <QIntValidator>
#include <QRegularExpressionValidator>

auto *age = new QLineEdit(this);
age->setValidator(new QIntValidator(1, 150, age));

auto *name = new QLineEdit(this);
name->setValidator(new QRegularExpressionValidator(
    QRegularExpression(R"(^[a-zA-Z0-9_]+$)"), name));
```

`QIntValidator` 限的是整数范围，`QDoubleValidator` 限的是浮点数，`QRegularExpressionValidator` 拿正则替您把关。正则您要写得宽松，只排除明显非法的字符，完整的格式校验放在提交时做，写得严格的正则会把用户拦在半路，一个字都补不进去的。

## 信号：三个文本信号加两个提示信号

| 信号 | 何时发出 |
| --- | --- |
| `textChanged` | 内容一变就发，程序 `setText()` 也算 |
| `textEdited` | 只有人手敲键和粘贴才发，`setText()` 不算 |
| `editingFinished` | 按回车或者失焦，输入须过校验器的 Acceptable 这关 |
| `returnPressed` | 按了回车 |
| `inputRejected` | 校验器判了 Invalid，字符被顶回去的时候 |

接用户的实时输入您用 `textEdited`，做实时的预览和计数您用 `textChanged`，提交逻辑您挂在 `editingFinished`，别忘了它有校验的前提，稳妥的做法是提交按钮里您自己再查一遍值。

## 另见

- [手册：QLineEdit](/beginner/03-qtwidgets/22-qlineedit)，圆点底下的明文、超长的截断和 editingFinished 的校验前提。
- [文档：QLineEdit（Qt 6）](https://doc.qt.io/qt-6/qlineedit.html)，[QValidator](https://doc.qt.io/qt-6/qvalidator.html)。
