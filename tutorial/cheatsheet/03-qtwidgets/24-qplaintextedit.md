---
title: "QPlainTextEdit 速查"
description: "QPlainTextEdit 怎么创建、怎么追加日志、怎么限行数、怎么做行高亮和只读显示，笔者按用法逐个讲。"
classes:
  - QPlainTextEdit
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPlainTextEdit 速查

QPlainTextEdit 是多行纯文本的编辑和显示控件，您做日志窗口和代码编辑区的时候用的就是它。笔者在本页按用法把它的 API 讲一遍，开头的是创建和追加，往后是行数的上限、行高亮和只读的用法。它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同日志窗口的常用几样

您创建的时候把父对象传进去就行，日志窗口一般再加上只读和行数的上限：

```cpp
#include <QPlainTextEdit>

auto *logView = new QPlainTextEdit(this);
logView->setReadOnly(true);
logView->setMaximumBlockCount(5000);
logView->setLineWrapMode(QPlainTextEdit::WidgetWidth);
```

`setReadOnly(true)` 设上了之后，用户就只能看您给的内容，改不了其他的。`setLineWrapMode` 管的是超长的一行怎么折，默认的 `WidgetWidth` 按视口的宽度折，您换成 `NoWrap` 就出横向的滚动条。

## 追加一行日志：appendPlainText 和 appendHtml

`appendPlainText()` 在文档的末尾追加一个新的段落，您一行一行地喂它：

```cpp
logView->appendPlainText("[INFO] 服务启动完成");
logView->appendHtml("<span style=\"color:#D32F2F;\">[ERROR] 连接超时</span>");
```

`appendHtml()` 接的是一段 HTML，那一段按富文本的方式渲染，您用它就能给日志上色。窗口可见而且视口停在底部的时候，追加完了滚动条自动跟到底，不在底部它就不打扰咱们往上翻的历史。

## 行数上限：setMaximumBlockCount

日志不停地追加，您给文档设一个段落总数的天花板：

```cpp
logView->setMaximumBlockCount(5000);   // 只留最新的 5000 个段落
logView->maximumBlockCount();          // 读回上限，0 表示不限制
```

超出了上限的时候，Qt 从文档头把最旧的段落删掉，您不用自己去数行数。上限在 0 的时候撤销是开着的，一旦设了正数，撤销就被关掉而且打不开了。

## 当前行高亮：setExtraSelections

给光标所在的行垫一层背景色，您拼一枚 ExtraSelection 交上去：

```cpp
QTextEdit::ExtraSelection sel;
sel.format.setBackground(QColor("#E8F0FE"));
sel.format.setProperty(QTextCharFormat::FullWidthSelection, true);
sel.cursor = textCursor();
sel.cursor.clearSelection();
setExtraSelections({sel});
```

`FullWidthSelection` 让高亮铺满了整行，不然它只盖到文字结束的地方。每次调用交的是完整的列表，旧的列表整个被换掉，多个来源的高亮您要拼在同一份里。

## 跟着光标走：cursorPositionChanged

行高亮是跟着光标动的，您把信号连到拼列表的槽上：

```cpp
connect(logView, &QPlainTextEdit::cursorPositionChanged,
        this, &CodeEditor::highlightCurrentLine);
```

光标挪一次槽就跑了一回，行号栏的联动信号是 `blockCountChanged`（行数变了）和 `updateRequest`（该重绘了），用法是写在手册页里的。读光标的位置您用 `textCursor()`，您要显示的行号，是 `textCursor().blockNumber()` 加上一之后的值。

## 另见

- [手册：QPlainTextEdit](/beginner/03-qtwidgets/24-qplaintextedit)，追加之后滚动条有时不动、上限裁行的时机和撤销被关的来历。
- [文档：QPlainTextEdit（Qt 6）](https://doc.qt.io/qt-6/qplaintextedit.html)，[QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html)。
