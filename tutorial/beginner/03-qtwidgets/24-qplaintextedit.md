---
title: "QPlainTextEdit：追加日志、行数上限和行高亮"
description: "追加日志之后滚动条有时不动，行数上限在什么时候裁旧行、撤销为什么跟着被关了，当前行高亮为什么会被上一回的高亮盖住，行号侧栏靠哪三个入口联动。行为对照 Qt 6.9.1 源码。"
classes:
  - QPlainTextEdit
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPlainTextEdit：追加日志、行数上限和行高亮

QPlainTextEdit 管的是纯文本的多行编辑和显示，您做日志窗口、代码编辑区的时候，底下的控件就是它。要段落格式、表格和图文混排的，咱们去用手册里的 [QTextEdit](/beginner/03-qtwidgets/23-qtextedit) 一页，两个类共用的是同一份 QTextDocument 文档，排版上走的却不是同一条路。

您照下面的样子创建它，日志窗口的常用几样一次摆齐：

```cpp
auto *logView = new QPlainTextEdit(this);
logView->setReadOnly(true);
logView->setMaximumBlockCount(5000);   // 文档最多留 5000 个段落
logView->appendPlainText("[INFO] 服务启动完成");
connect(logView, &QPlainTextEdit::textChanged,
        this, &MainWindow::onLogChanged);
```

## 排版按段落算，大文档才扛得住

您拿日志一路追加，几十万行之后 QTextEdit 就开始卡了，QPlainTextEdit 倒是还滚得动。其实两个类拿的是同一份 QTextDocument，差别出在排版所用的布局类上。QPlainTextEdit 构造文档视图的时候，装的是 QPlainTextDocumentLayout（`qplaintextedit.cpp:744`），它的文档注释写得很直白，排版是按段落算的，支持的没有表格和嵌套的 frame（`qplaintextedit.cpp:87–93`）。文档的高度就是段落的总数，您追加一段，它就多排了一段，而不为整篇重算。

QTextEdit 装的是全套的 QTextDocumentLayout，每个字符格式、每个表格它都是要排的。所以您给日志窗口选控件的时候，只要您的文本不带格式，QPlainTextEdit 的开销是算得过来的，代价跟着段落的数量走，而不是跟着字符走。

## 追加日志之后，滚动条有时不动

您在日志窗口里调 `appendPlainText()` 追加，视图有时跟着滚到最新的一行，有时它停在原地，您的用户就得去拖一次滚动条。其实这不是随机的，条件是写在源码里的。

`appendPlainText()` 走的是一条私有的追加路径（`qplaintextedit.cpp:2982`），它进函数就记下了视口当时在不在底部，记的条件是窗口可见，并且最后一个段落的底边没有超出视口（`qplaintextedit.cpp:2994–2996`）。追加做完了之后，只有在底部它才把滚动条拉到最大的值（`qplaintextedit.cpp:3040–3045`）。所以窗口最小化或者被别的窗口挡住的时候，您追加的日志它是不滚的，等窗口再次显示的时候，视图停的还是老位置。

您想让日志窗口始终跟到底，`setMaximumBlockCount()` 加上可见时的自动跟随就够用了。窗口不可见期间落下的日志，咱们在窗口恢复显示的槽里补一句拉底就行，光标移到末尾再加 `ensureCursorVisible()` 也是一条能走的路。

## 行数上限裁的是文档头，撤销被顺手关了

日志窗口跑上了几天，内存就被一路追加的段落撑起来了。`setMaximumBlockCount()` 就是给这个场景准备的，您设了 5000，它就把文档里的段落压在 5000 个以内。裁的时候它从文档头删，超出了几段就删几段（`qtextdocument_p.cpp:1689–1708`），最新的段落一直在，最旧的退场。

裁的时机和您想的可能不一样。它不是等您追加完再让您自己删，`appendPlainText()` 的私有路径进函数就把上限临时摘成了 0（`qplaintextedit.cpp:2990–2992`），追加之后它自己用一枚光标从文档头把超出的段落选出来删掉，再把上限挂回去了（`qplaintextedit.cpp:3019–3032`）。所以网上流传的一种写法，追加完了再判断 `blockCount() > maximumBlockCount()` 自己删，条件是永远不成立的，函数返回之前 Qt 已经剪完了。您真想自己管淘汰，就把上限改成了 0，用光标选中文档的头再调 `removeSelectedText()`，Qt 内部做的也是同一件事。

另外一笔的代价出在撤销上。`setMaximumBlockCount()` 在设值的同时把文档的撤销功能关掉了（`qtextdocument.cpp:516–521`），而且只要上限大于 0，您再调 `setUndoRedoEnabled(true)` 它是不听的（`qtextdocument_p.cpp:1134–1136`）。日志窗口里 Ctrl+Z 是没反应的，这属于设计如此的安排，您别当故障去查。既想自己管淘汰又想留着撤销的话，就得让上限停在 0 的位置，淘汰的逻辑您自己写。

## 当前行高亮：ExtraSelection 是整体替换

代码编辑区里给光标所在的行垫一层背景色，咱们靠的是 `setExtraSelections()`。ExtraSelection 是一枚光标加一个字符格式的组合，您把 `QTextCharFormat::FullWidthSelection` 属性设上，高亮就铺满了整行，不然它只盖到文字结束的地方（`qtextformat.h:253`）。绘制的时候 Qt 检查的就是这个属性（`qplaintextedit.cpp:1959`）：

```cpp
QTextEdit::ExtraSelection sel;
sel.format.setBackground(QColor("#E8F0FE"));
sel.format.setProperty(QTextCharFormat::FullWidthSelection, true);
sel.cursor = textCursor();
sel.cursor.clearSelection();      // 只要位置，不要选区
setExtraSelections({sel});
```

它有一个容易忘的性质，`setExtraSelections()` 存的是整张列表，新的列表把旧的列表整个换掉（`qwidgettextcontrol.cpp:2542–2546`）。您把行高亮写成光标一动的槽，再另写一个搜索高亮各调各的，那么光标一动，搜索的高亮就没了。多个来源的高亮，您要在同一个列表里拼好，一口气地交上去。

光标一动的信号是 `cursorPositionChanged`，您把它连到拼列表的槽上就行。只在行高亮单独的用途下，每次重建一枚选区是没有开销问题的，追加搜索高亮走的也是同一场重绘。

## 行号侧栏跟着三个入口走

行号侧栏不是 Qt 给的现成控件，官方的 Code Editor Example，也是自己拿 QWidget 画的。咱们画的侧栏准不准，靠的是 QPlainTextEdit 给的三个入口，您把它们接上了，侧栏就能跟着编辑和滚动走了。

咱们要接的头一个入口是 `blockCountChanged`，行数一变它就发了，两位数长成三位数、侧栏要加宽的时候靠的就是它。这个信号是文档那边发出来的，控件转给了您（`qplaintextedit.cpp:756–757`）。接着的入口是 `updateRequest`，滚动和重绘的时候它带着矩形和纵向的位移发出来（`qplaintextedit.cpp:656`），侧栏照着重画自己的部分。末尾的入口是 `resizeEvent`，窗口变了宽窄，侧栏的位置就得您自己摆回去。

画行号要用的三样全是 protected 成员，`firstVisibleBlock()` 给视口里头一个可见的段落，`blockBoundingRect()` 给段落的矩形，`contentOffset()` 给滚动的偏移。所以侧栏要么做成编辑器的子类，要么像示例里那样声明成友元类，外部的普通类是摸不到它们的。官方的 Code Editor Example 给的是完整的写法，咱们仓库的进阶示例也是同一条路数，您跟着哪一份做都可以。

## 跑一跑配套的工程

您打开入门示例，看到的是一个“模拟日志终端”，上面一排是开始、停止和清空的按钮，旁边一个下拉框切换行数的上限，中间是只读的日志区，底下标着当前的行数和上限。

```bash
cmake -S src/examples/beginner/03-qtwidgets/24-qplaintextedit-beginner -B build/24-qplaintextedit-beginner
cmake --build build/24-qplaintextedit-beginner
./build/24-qplaintextedit-beginner/24-qplaintextedit-beginner
```

您点“开始日志”，它按固定的间隔往日志区追加带级别和时间戳的行，视图就跟着滚到了底。您把上限切成 100 行再让日志一直跑，行数就停在了 100 不再涨，往上翻看得到最旧的行被裁掉了。日志区里点任意的一行，那行的底色变成浅蓝，这就是 ExtraSelection 的行高亮。

您打开进阶示例，它是一个带行号侧栏的编辑器，字体配的是等宽的：

```bash
cmake -S src/examples/advanced/03-qtwidgets/24-qplaintextedit-advanced -B build/24-qplaintextedit-advanced
cmake --build build/24-qplaintextedit-advanced
./build/24-qplaintextedit-advanced/24-qplaintextedit-advanced
```

您打开进阶示例，窗口里就有预填的几行 C++ 代码，左边的一列是行号。您一路敲回车把行数顶过 99，侧栏就自己加宽了，三位数放得下了。您在文本区拖动选择，行号还是好好地画在那里，侧栏把鼠标的事件让给了下面的编辑器。

## 另见

- [速查：QPlainTextEdit](/cheatsheet/03-qtwidgets/24-qplaintextedit)，创建、追加和上限设置的速查卡。
- [手册：QTextEdit](/beginner/03-qtwidgets/23-qtextedit)，富文本那一路的排版和用法。
- [手册：QTextBrowser](/beginner/03-qtwidgets/25-qtextbrowser)，只读显示里要能点链接的场合。
- [教程：便笺、日志和富文本编辑器：QPlainTextEdit 与 QTextEdit](/gui/10-text-editing-and-search/01-plaintextedit-versus-textedit)，两个编辑控件怎么选。
- [教程：复制一段带格式的文字，粘贴时保留哪些内容](/gui/10-text-editing-and-search/07-copy-paste-formats)，纯文本和富文本在剪贴板上的差别。
- [文档：QPlainTextEdit（Qt 6）](https://doc.qt.io/qt-6/qplaintextedit.html)，[QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)，[QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html)。
