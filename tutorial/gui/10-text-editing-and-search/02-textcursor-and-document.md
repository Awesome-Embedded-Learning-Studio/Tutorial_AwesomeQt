---
title: "从插入点到跨段选区：QTextCursor 和文档结构"
description: "咱们用 QTextCursor 把阅读器文档的块、插入点和选区翻出来看，打印位置、锚点和选中文本，弄清跨段选区里藏着的段分隔符。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 从插入点到跨段选区：QTextCursor 和文档结构

您在阅读器里用鼠标划过一段文字的时候，Qt 帮咱们管着两个东西：`QTextDocument` 装的是内容，而 `QTextCursor` 记着插入点在哪儿，选区从哪儿到哪儿也是它记的。咱们程序里要替用户跳转、选中、改文字，走的都是 `QTextCursor`。咱们把动作和数字并排摆出来：拿一段三段落的文字建一份文档，咱们去遍历它的块、挪它的光标，选区也由咱们亲手做出来，每个动作之后的位置都打印出来。跟到篇尾的时候，定位文档里任何位置的代码、把用户选中的文字拿出来用的代码，您手里就都有了。

## 文档是一串块

`QTextDocument` 给咱们的文档结构很简单：整个文档是一串块，一个段落对应的就是一个块，块与块之间隔着的是段分隔符。咱们把下面的三段落小文字喂给一个 `QTextEdit`，咱们再从文档开头走到结尾，把每个块的编号、起点和长度都打印出来：

```cpp
const char16_t* kSample = u"阅读器打开了一本书。\n"
                          "第二段只有一行。\n"
                          "第三段较长，用来观察跨段选区。\n";

QTextEdit editor;
editor.setPlainText(QString::fromUtf16(kSample));
QTextDocument* doc = editor.document();
std::fprintf(stderr, "blockCount = %d, characterCount = %d\n",
             doc->blockCount(), doc->characterCount());
for (QTextBlock it = doc->begin(); it.isValid(); it = it.next()) {
    std::fprintf(stderr, "block %d: position = %d, length = %d, text() = \"%s\"\n",
                 it.blockNumber(), it.position(), it.length(),
                 it.text().toUtf8().constData());
}
```

输出是笔者在 Qt 6.12.0（Linux）上编译跑出来的，行为的说法对的是 Qt 6.9.1 的源码：

```text
blockCount = 4, characterCount = 37
block 0: position = 0, length = 11, text() = "阅读器打开了一本书。"
block 1: position = 11, length = 9, text() = "第二段只有一行。"
block 2: position = 20, length = 16, text() = "第三段较长，用来观察跨段选区。"
block 3: position = 36, length = 1, text() = ""
```

您对着输出能看出几件事。第一块的文字有 10 个字，可 `length()` 报的是 11，多出来的一个字符是块尾的段分隔符，而 `text()` 不把它算进来，所以两个函数各管各的口径。每个块的 `position()` 紧接着上一块的末尾，文档就是靠这些位置把光标坐标编出来的。末尾剩下的一个空块，上一篇咱们算过，它来自文字末尾的那个换行。

## position 和 anchor：选区的两个端点

`QTextCursor` 的位置由两个数决定，`position()` 就是插入点的坐标，而 `anchor()` 是选区的另一个端点。两个数相等的时候光标没有选中任何内容，咱们拿 `setPosition(5)` 就能看到：

```cpp
QTextCursor cursor(doc);
cursor.setPosition(5);
std::fprintf(stderr, "setPosition(5): position = %d, anchor = %d\n",
             cursor.position(), cursor.anchor());
cursor.movePosition(QTextCursor::StartOfWord);
cursor.movePosition(QTextCursor::EndOfWord, QTextCursor::KeepAnchor);
std::fprintf(stderr, "select word: anchor = %d, position = %d, selectedText() = \"%s\"\n",
             cursor.anchor(), cursor.position(),
             cursor.selectedText().toUtf8().constData());
```

笔者跑出来的输出是：

```text
setPosition(5): position = 5, anchor = 5
select word: anchor = 0, position = 10, selectedText() = "阅读器打开了一本书。"
```

`setPosition` 把位置挪到了 5，锚点也跟着到了 5，所以此刻没有选区。而“选词”的两个动作给了咱们一个有意思的结果：位置 5 的前后没有空格，中文的整段文字在 Qt 眼里是一整个词，于是 `StartOfWord` 退到了段首，`EndOfWord` 带着锚点推到了段尾，`KeepAnchor` 让锚点留在原地不动，位置就独自前进了，选区也就这么立起来了。锚点和位置谁前谁后都是可以的，选区是不在乎方向的，用户从右往左划和从左往右划是等价的。

## 跨段的选区带着段分隔符

您按住 Shift 键再按向下键的时候，选区就跨过了段落。咱们用代码做同样的事，把选中的内容打印出来：

```cpp
cursor.setPosition(0);
cursor.movePosition(QTextCursor::Down, QTextCursor::KeepAnchor);
std::fprintf(stderr, "anchor = %d, position = %d, size = %d\n",
             cursor.anchor(), cursor.position(), cursor.selectedText().size());
```

选中的文字是 11 个“字符”，可第一段的文字只有 10 个字。多出来的一个字符藏在 `selectedText()` 里，咱们把每个字符都转义出来看：

```text
anchor = 0, position = 11, size = 11
selectedText escaped = "<U+9605><U+8bfb>…<U+3002><U+2029>"
```

转义序列的末尾是 U+2029，它是段分隔符的编码。跨段的 `selectedText()` 不给您换行符，它把块与块之间的分界都换成了 U+2029。行为的出处笔者核对过，Qt 6.9.1 的 qtextcursor.cpp 在 `QTextCursor::selectedText()` 的说明里写明了这一点。您要是把 `selectedText()` 的结果拿去和 `QString` 里存着的段落比相等，多半会因为多出来的字符对不上，所以拿出来用之前咱们要做一次替换：

```cpp
const QString text = cursor.selectedText()
                         .replace(QChar(0x2029), QLatin1Char('\n'));
```

咱们替换过之后再拿它去用，它就和文档里 `text()` 的口径一致了，写文件、做比较都顺了。

## 官方文档参考

这一篇的行为出处是本仓 `qt_src` 里 Qt 6.9.1 的 qtextcursor.cpp 与下列文档，工程是笔者在 Qt 6.12.0（Linux）上编译运行的。

- [Qt 文档 · QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html)：插入点、锚点、`movePosition()` 与 `selectedText()`。
- [Qt 文档 · QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)：块结构、`blockCount()` 与 `characterCount()`。
- [Qt 文档 · QTextBlock](https://doc.qt.io/qt-6/qtextblock.html)：单个块的起点、长度与文字。
