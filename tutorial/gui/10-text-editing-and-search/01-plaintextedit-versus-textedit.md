---
title: "便笺、日志和富文本编辑器：QPlainTextEdit 与 QTextEdit"
description: "咱们把同一段文字和同一份 HTML 分别交给两个编辑控件，数块数、数字符、量日志耗时，给便笺、日志和正文各配一个合适的控件。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 便笺、日志和富文本编辑器：QPlainTextEdit 与 QTextEdit

阅读器的正文区从[第八卷](/gui/08-window-commands-dialogs/01-qmainwindow-areas)起就交给一个 `QTextEdit`，咱们一直用它，也没出过什么岔子。而 Qt 的工具箱里还有另一个编辑控件 `QPlainTextEdit`，它的名字里带着“纯文本”，咱们要给阅读器加便笺面板、日志面板的时候，就绕不开它和 `QTextEdit` 之间的选择。咱们把同一段文字和同一份 HTML 分别交给两个控件，数一数块数和字符数的多少，看看格式在谁的手里留得下来，再量一遍五万行日志的耗时。您读完之后，手里会有一套自己量出来的判断依据，您给下一个窗口选编辑控件的时候，心里就有数了。行为的说法笔者对着本仓 `qt_src` 里的 Qt 6.9.1 源码与 doc.qt.io 上的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 同一份文字，两个控件数出同一个结果

两个控件的名字不同，可肚子里装的都是同一个 `QTextDocument`，咱们拿同一段三段落的文字分别喂给它们，咱们再把块数和字符数从文档上读出来：

```cpp
const char16_t* kNote = u"第一段：便笺的开头。\n"
                        "第二段：日志的一行。\n"
                        "第三段：结尾。\n";

QPlainTextEdit plain;
plain.setPlainText(QString::fromUtf16(kNote));
QTextEdit rich;
rich.setPlainText(QString::fromUtf16(kNote));
printCounts("plain", plain.document());
printCounts("rich ", rich.document());
```

`printCounts` 是咱们自己写的小函数，它读文档的 `blockCount()` 和 `characterCount()`：

```cpp
void printCounts(const char* name, QTextDocument* doc)
{
    std::fprintf(stderr, "%s: blockCount = %d, characterCount = %d\n",
                 name, doc->blockCount(), doc->characterCount());
}
```

笔者在 offscreen 平台跑出来的输出是这样的：

```text
plain: blockCount = 4, characterCount = 31
rich : blockCount = 4, characterCount = 31
```

两个控件数出的结果一字不差。块数的 4 咱们可以这么数：文字里的三个换行把三段隔开了，而末尾那个换行又带出了一个空的块，加起来正好凑出了 4。字符数的 31 也对得上：文字本身有 27 个，加上 3 个换行就成了 30，多出的一个字符是文档在末尾自动补上的段分隔符。咱们把末尾的换行删掉再跑一遍，输出就变成了 `blockCount = 3` 和 `characterCount = 30`，正好少了一个块、一个分隔符。您后面做查找、做光标操作的时候，末尾多出的这段还会回来找您，值得您留意一下。

## 格式跟谁进来

纯文本和富文本的分界，咱们拿一小段 HTML 试出来。HTML 咱们只给两段，一段带上了粗体，另一段带上了红色：

```cpp
const char16_t* kHtml = u"<p>第<b>一</b>段带粗体。</p>"
                        "<p style=\"color:#cc0000\">第二段带红色。</p>";

rich.setHtml(QString::fromUtf16(kHtml));
plain.document()->setHtml(QString::fromUtf16(kHtml));
std::fprintf(stderr, "rich  toPlainText().size() = %d, toHtml().size() = %d\n",
             rich.toPlainText().size(), rich.toHtml().size());
std::fprintf(stderr, "plain text after setHtml = \"%s\"\n",
             plain.toPlainText().toUtf8().constData());
```

笔者跑出来的输出是：

```text
rich  toPlainText().size() = 15, toHtml().size() = 809
plain text after setHtml = "第一段带粗体。
第二段带红色。"
```

粗体和颜色都保存在 `QTextEdit` 的文档里了，咱们用 `toHtml()` 取出来的是一份完整的 HTML，字符数从 15 涨到了 809。`QPlainTextEdit` 那边就有意思了：它的文档同样收下了这段 HTML，标签被解析掉了，文字倒是原样进来了，可粗体和红色都丢掉了，控件里能拿到的只有纯文字。官方的文档写得很直白，它不支持表格和浮动框的复杂富文本渲染，留给咱们的是基于段落的有限格式，够日志查看器用的一种。咱们往日志里追加内容用的 `appendHtml()` 也受同一条界线管，它能保住的格式同样有限。

> 配图待制作：咱们把同一份 HTML 分别装进两个控件后的窗口对照截图（对照：一边是显示出粗体和红色的 QTextEdit，另一边只有纯文字的 QPlainTextEdit）

## 五万行日志量出来的数字

为什么日志查看器爱用 `QPlainTextEdit`？文档在“Differences to QTextEdit”一节交代了根上的原因：它给文档换了一个简化版的排版器，表格和嵌入的框都不支持，把逐像素的高度计算换成了逐段滚动的办法，所以它装得下明显更大的文档，行自动换行开着的时候也能实时调整窗口大小。听起来像是为日志量身定做的，可咱们不想照着文档点头了事，所以量了一遍再说。咱们让两个控件各追加五万行日志，笔者掐了表：

```cpp
QElapsedTimer timer;
const int kLines = 50000;
QPlainTextEdit logPlain;
timer.start();
for (int i = 0; i < kLines; ++i)
    logPlain.appendPlainText(QStringLiteral("日志第 %1 行").arg(i));
const qint64 plainMs = timer.elapsed();

QTextEdit logRich;
timer.restart();
for (int i = 0; i < kLines; ++i)
    logRich.append(QStringLiteral("日志第 %1 行").arg(i));
const qint64 richMs = timer.elapsed();
```

笔者跑了三轮，输出是这样的：

```text
round 0: QPlainTextEdit 783 ms, QTextEdit 123 ms
round 1: QPlainTextEdit 669 ms, QTextEdit 122 ms
round 2: QPlainTextEdit 654 ms, QTextEdit 114 ms
```

结果和官方文档给人的印象正好相反，像这样追加五万行的批量写入，`QPlainTextEdit` 在笔者的机器上反而慢了五六倍。随机器而异，可在这个环境下方向是稳的。文档承诺的“响应快、能装大文档”说的是另一件事：编辑一份已经很大的文档的时候，它的排版器不用把整份文档重新排一遍。咱们把五万行的文档建好，咱们在开头插一个字符再掐表，两个控件都在 1 毫秒以内跑完了。这一步咱们量不出差别，因为窗口还没到要显示的时候，排版工作被延后了，它要等到真正要画的时候才发生。批量写入和编辑大文档是两种不同的负载，您给自己的日志面板选控件的时候，量自己的负载才有意义。您真要做日志查看器，文档还点了一对配方：`setMaximumBlockCount()` 限制块数，到了上限就从头上丢弃最老的段，配上 `appendPlainText()` 就是它推荐的日志写法，而 `centerOnScroll()` 能让滚动再省一点。

## 给便笺、日志和正文各配一个控件

把这一篇量出来的东西摆在一起，笔者的选法是这样的：便笺和日志面板用 `QPlainTextEdit`，它的写法简单，块数上限是现成的，而格式在这样的面板里帮不上忙。阅读器的正文保留 `QTextEdit`，读者会往正文里贴带格式的内容，将来要做图片和表格的时候也轮得到它。咱们在[第九卷读过的按行读文件](/gui/09-documents-and-files/05-read-lines-and-binary)，出来的就是 `QPlainTextEdit` 吃的纯文字，两者正好接得上了。拿不准的时候，就回到这一篇的两个小实验，把您手头的文字灌进两个控件各跑一遍，数字会替您拿主意。

## 官方文档参考

行为的说法笔者以本仓 `qt_src` 里的 Qt 6.9.1 源码（qplaintextedit.cpp、qtextdocument.cpp）与下列文档核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QPlainTextEdit](https://doc.qt.io/qt-6/qplaintextedit.html)：纯文本编辑控件，块数上限与“Differences to QTextEdit”一节。
- [Qt 文档 · QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)：富文本编辑控件与 `toHtml()`。
- [Qt 文档 · QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)：两个控件共用的文档类，块结构与字符计数。
