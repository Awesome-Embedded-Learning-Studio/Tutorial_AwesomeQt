---
title: "QCommandLinkButton 速查"
description: "QCommandLinkButton 怎么创建、怎么写描述文字、怎么换图标、尺寸怎么算，笔者按用法逐个讲。"
classes:
  - QCommandLinkButton
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QCommandLinkButton 速查

QCommandLinkButton 是带描述文字和箭头的按钮，向导页里要让用户从几个选项里挑一条路的时候，您就用它。笔者在本页按用法把它的 API 讲一遍，它为什么会变色、为什么不画面板的行为问题，都归手册页讲了。

## 创建，连同描述文字

您创建的时候把标题、描述和父对象一起传进去，按钮就交给了父对象管：

```cpp
#include <QCommandLinkButton>

auto *install = new QCommandLinkButton(
    "安装", "将程序安装到本地硬盘，适合大多数情况", this);
```

标题就是按钮的文字，走的是从 QPushButton 继承来的 `setText()`。描述是它自己添的 `description` 属性（`qcommandlinkbutton.h:21`），咱们写它用的是 `setDescription()`，读回描述的函数是 `description()`。两个构造其实都可以只传一部分，描述您也可以等运行时再补。它的按下、`clicked` 和快捷键跟 QPushButton 用法一致，您照父类的写法连就行。

## 描述文字 setDescription

咱们写的描述显示在标题的下方，用的字号比标题小，内容超宽的时候会自动折行，行尾装不下的时候就以省略号收场（`qcommandlinkbutton.cpp:367`）：

```cpp
btn->setDescription("检测并修复当前安装中的问题，不会删除用户数据");
```

描述收在一到两行以内的做法最省事，行数是直接进按钮高度的算法的。您在运行时改描述，按钮的建议尺寸跟着变，布局也就重排了（`qcommandlinkbutton.cpp:373–379`）。

## 换图标 setIcon

按钮构造的时候就自带一枚箭头图标，您调 `setIcon()` 可以把它换成自己的（`qcommandlinkbutton.cpp:189–192` 是箭头的来路）：

```cpp
install->setIcon(style()->standardIcon(QStyle::SP_DirOpenIcon));
install->setIconSize(QSize(20, 20));
```

图标画的位置在文字的左边，图标有多宽的话，标题和描述的起点就跟着挪多远。您想只要文字不要箭头，一行 `setIcon(QIcon())` 就把它收掉了。图标的尺寸默认是 20×20，`setIconSize` 管的就是它。

## 尺寸与高度

`sizeHint()` 会把描述的行数算进去，没有描述的时候高度保底 41 像素，有描述的时候保底 60 像素，描述的行数越多按钮就越高（`qcommandlinkbutton.cpp:289–306`）。它还声明了 `heightForWidth`（`qcommandlinkbutton.h:34`），宽度变化的时候高度跟着重算，放进布局里不用您手动调：

```cpp
qDebug() << btn->sizeHint();          // 描述一长，高度就上来
btn->setFixedHeight(48);              // 要等高就固定，长描述折成省略号
```

同一行摆几个按钮又要等高的话，您要么把各家的描述收得长短相近，要么固定高度、接受行尾的省略号。

## 另见

- [手册：QCommandLinkButton](/beginner/03-qtwidgets/21-qcommandlinkbutton)，两带文字为什么分不开调、静息为什么不画面板、两套画法差在哪。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，父类的回车与默认按钮机制。
- [文档：QCommandLinkButton（Qt 6）](https://doc.qt.io/qt-6/qcommandlinkbutton.html)。
