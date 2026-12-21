---
title: "QTextEdit 速查"
description: "QTextEdit 怎么创建、三种格式怎么读写、光标和格式怎么操作、修改状态怎么追踪，咱们按用法逐个讲。"
classes:
  - QTextEdit
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTextEdit 速查

QTextEdit 是带格式的多行编辑器，您往里放 HTML、Markdown 或纯文本都行。本页按用法把它的 API 讲一遍，表现为什么会这样、哪一步会出事，都在手册页里了，您只看怎么用就翻本页。

## 创建，连同内容的读写

创建的时候您把父对象传进去，内容您用 set 系列装，读回来的话您用 to 系列：

```cpp
#include <QTextEdit>

auto *editor = new QTextEdit(this);
editor->setPlainText("纯文本");
editor->setHtml("<b>富文本</b>");
editor->setMarkdown("# 标题");
qDebug() << editor->toPlainText() << editor->toHtml() << editor->toMarkdown();
```

set 系列的三个函数做的都是整篇替换，谁后调了谁生效，往现有内容里追加的活您走光标。读的时候 `toPlainText()` 剥掉全部的格式，`toHtml()` 给出带完整文档结构的 HTML，`toMarkdown()` 给出简洁的 Markdown。

## 收不收富文本输入：setAcceptRichText

您不希望用户在编辑区里玩格式，一句开关就够用了：

```cpp
editor->setAcceptRichText(false);   // 粘贴和拖入的内容按纯文本收
```

它管的是粘贴和拖放的路子，开关关着的时候，带格式的剪贴板内容落进来就只剩文字了。您程序里写的 `setHtml()` 不归它管，该有的格式照样渲染出来。

## 光标操作：textCursor 和 setTextCursor

插入、选区、格式化这样的活，咱们都交给 QTextCursor 干。您拿了光标、改了位置、再写回去，三步就走完了：

```cpp
QTextCursor cursor = editor->textCursor();
cursor.movePosition(QTextCursor::End);          // 移动到文档末尾
cursor.insertText("追加的文字");
editor->setTextCursor(cursor);                  // 移动和选区要写回才生效
```

您要设选区，`movePosition()` 您配 `QTextCursor::KeepAnchor` 用，懒一点的场合 `select()` 整篇、`WordUnderCursor` 整词也够用了。改内容的 `insertText()` 您不用写回，它是直接落在文档上的。

## 给文字上格式：QTextCharFormat 和 mergeCharFormat

您选中几个字要加格式，光标配一个字符格式就成了：

```cpp
QTextCursor cursor = editor->textCursor();
QTextCharFormat fmt;
fmt.setFontWeight(QFont::Bold);
fmt.setForeground(QColor("#1976D2"));
cursor.mergeCharFormat(fmt);        // 只改 fmt 里指定的属性
editor->mergeCurrentCharFormat(fmt);
```

段落级别的对齐和缩进，您换 QTextBlockFormat，走的还是 `cursor.mergeBlockFormat()`，路数是一样的。

## 追踪修改状态：document 的 modified 标记

您要在窗口标题挂星号、关窗前问一句保存没有，靠的都是文档的 modified 标记：

```cpp
editor->document()->setModified(false);            // 装完初始内容清一次
connect(editor->document(), &QTextDocument::modificationChanged,
        this, &MainWindow::onModified);
if (editor->document()->isModified()) { /* 问保存 */ }
```

`modificationChanged` 只在状态翻面的时候发，`textChanged` 是内容动了就发一次，数字符数的活您接后者。

## 只读和高亮：readOnly 与 setExtraSelections

展示型的界面上您把编辑器设成只读，用户选中文字复制是不受影响的，但是改不了：

```cpp
editor->setReadOnly(true);
editor->setExtraSelections(highlights);   // QList<QTextEdit::ExtraSelection>
```

`setExtraSelections()` 收的是一组带格式的光标，画的高亮不进撤销栈，文档的内容也不改，您做查找高亮就用它了。

## 另见

- [手册：QTextEdit](/beginner/03-qtwidgets/23-qtextedit)，粘贴的格式走到哪条路、modified 标记由谁改、ExtraSelection 高亮。
- [文档：QTextEdit（Qt 6）](https://doc.qt.io/qt-6/qtextedit.html)，[QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html)，[QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)。
