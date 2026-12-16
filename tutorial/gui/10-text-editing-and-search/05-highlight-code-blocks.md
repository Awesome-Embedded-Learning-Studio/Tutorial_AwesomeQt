---
title: "逐段标注代码，保留跨行注释的状态"
description: "咱们写一个自己的 QSyntaxHighlighter，用块状态把跨行的块注释接起来，再把每一块结束时的状态打印出来对着看。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 逐段标注代码，保留跨行注释的状态

给代码着色的活有一个躲不开的特点：`QSyntaxHighlighter` 是一段一段请去干活的，可它要标的东西不认段落，一条块注释想跨几段就可以跨几段的，咱们是拦不住它的。一段一段地工作，跨段的信息就得有人替它记着，Qt 给的这个位置就是块状态。咱们现在给自己的文档挂一个高亮器，把块注释的状态一段一段接起来，再把每一块结束时的状态打印出来对着看。篇尾您会看见每一块交出去的状态数，块状态的存和取都在打印出来的表里，往里加字符串高亮也就有了路。

## 高亮器是一段一段请去干活的

`QSyntaxHighlighter` 要挂在咱们的一份 `QTextDocument` 上，文档里的每一段进入视野的时候，Qt 就调一回它的 `highlightBlock()`，把那一段的文字递给它。咱们在里面调 `setFormat()` 给文字上颜色，别的什么都不用管，重绘、增删段落都是它自己的事。咱们的高亮器长这样，每块结束时的状态咱们也顺手记在了一个表里，等下笔者要用到它：

```cpp
class CodeHighlighter : public QSyntaxHighlighter
{
    Q_OBJECT

public:
    explicit CodeHighlighter(QTextDocument* document);

    /// @brief 供窗口打印每块结束时的状态，调试用。
    int recordedState(int blockNumber) const;

protected:
    void highlightBlock(const QString& text) override;

private:
    // 块号到 highlightBlock 结束时状态的记录
    QHash<int, int> states_;
};
```

咱们让它挂在文档上之后调一次 `rehighlight()`，已有的内容就全部着色了一遍：

```cpp
QTextDocument document;
document.setPlainText(QString::fromUtf16(kCode));
CodeHighlighter highlighter(&document);
highlighter.rehighlight();
```

## 跨行的注释靠状态接起来

块注释的状态咱们只用两个数，0 表示咱们在注释外，1 表示的是在注释里。`highlightBlock()` 一进来就读上一块留下的状态，干完活再把新的状态交回去，交接的两端是 `previousBlockState()` 和 `setCurrentBlockState()`：

```cpp
void CodeHighlighter::highlightBlock(const QString& text)
{
    // 从上一块带过来的状态：0 在注释外，1 在块注释里面
    int state = previousBlockState() == 1 ? 1 : 0;
    QTextCharFormat commentFormat;
    commentFormat.setForeground(QColor(0, 128, 0));
    QTextCharFormat literalFormat;
    literalFormat.setForeground(QColor(170, 60, 0));

    int pos = 0;
    while (pos < text.size()) {
        if (state == 1) {
            // 上块留下的注释还没关，本块从当前位置找 */；找不到整块都是注释
            const int end = text.indexOf(QStringLiteral("*/"), pos);
            if (end == -1) {
                setFormat(pos, text.size() - pos, commentFormat);
                break;
            }
            setFormat(pos, end - pos + 2, commentFormat);
            pos = end + 2;
            state = 0;
            continue;
        }
        const int commentStart = text.indexOf(QStringLiteral("/*"), pos);
        const int lineStart = text.indexOf(QStringLiteral("//"), pos);
        int quoteStart = pos;
        while (quoteStart < text.size() && text[quoteStart] != u'\"')
            ++quoteStart;

        if (commentStart != -1 && (quoteStart >= text.size() || commentStart < quoteStart)
            && (lineStart == -1 || commentStart < lineStart)) {
            const int end = text.indexOf(QStringLiteral("*/"), commentStart + 2);
            if (end == -1) {
                setFormat(commentStart, text.size() - commentStart, commentFormat);
                state = 1;
                break;
            }
            setFormat(commentStart, end - commentStart + 2, commentFormat);
            pos = end + 2;
        } else if (quoteStart < text.size()
                   && (lineStart == -1 || quoteStart < lineStart)) {
            // 字符串从引号到下一个未转义的引号
            int quoteEnd = quoteStart + 1;
            while (quoteEnd < text.size()) {
                if (text[quoteEnd] == u'\\')
                    quoteEnd += 2;
                else if (text[quoteEnd] == u'\"') {
                    ++quoteEnd;
                    break;
                } else {
                    ++quoteEnd;
                }
            }
            setFormat(quoteStart, quoteEnd - quoteStart, literalFormat);
            pos = quoteEnd;
        } else if (lineStart != -1) {
            setFormat(lineStart, text.size() - lineStart, commentFormat);
            break;
        } else {
            break;
        }
    }

    setCurrentBlockState(state);
    states_[currentBlock().blockNumber()] = state;
}
```

交接的做法咱们在代码里能看全：`previousBlockState()` 给的是上一块交回来的数，第一块的上一块不存在，它给出的就是 -1，于是状态落回了注释外的 0。咱们干完活调 `setCurrentBlockState(state)` 把新的状态交了出去，下一块一进来就能拿到它了。注释里如果开了头没关上，状态就带着 1 进了下一块，那一块从开头就按注释的颜色涂了，涂完还找不到 `*/` 的话，状态就继续是 1 了。字符串和行注释都不跨段的，它们是不用进状态的，咱们在块内各自处理就行。

## 每一块的状态都打印出来看

样例代码咱们写在正文里，一条注释跨了三行，还有同一行开合同一条的注释：

```cpp
const char16_t* kCode = u"#include <cstdio>\n"
                        "\n"
                        "/* 这条注释\n"
                        "   跨了三行，\n"
                        "   到这里结束 */\n"
                        "int main() {\n"
                        "    const char* name = \"code\"; // 行注释\n"
                        "    std::printf(\"%s\\n\", name);\n"
                        "    /* 同一行的注释 */ return 0;\n"
                        "}\n";
```

高亮跑完了。工程是笔者在 Qt 6.12.0（Linux）上编译运行的，行为的说法对的是 Qt 6.9.1 的 qsyntaxhighlighter.cpp，咱们把记录表里的状态按块号打出来：

```text
block 0: state = 0, text = "#include <cstdio>"
block 1: state = 0, text = ""
block 2: state = 1, text = "/* 这条注释"
block 3: state = 1, text = "   跨了三行，"
block 4: state = 0, text = "   到这里结束 */"
block 5: state = 0, text = "int main() {"
block 6: state = 0, text = "    const char* name = "code"; // 行注释"
block 7: state = 0, text = "    std::printf("%s\n", name);"
block 8: state = 0, text = "    /* 同一行的注释 */ return 0;"
block 9: state = 0, text = "}"
block 10: state = 0, text = ""
```

您顺着状态读一遍，跨行的注释怎么接就一目了然了。块 2 开了 `/*` 没关，交出去的状态是 1。块 3 拿着 1 进了场，整段都按注释涂了色，交出去的还是 1。块 4 里找到了 `*/`，状态归了 0，后面的代码才恢复本色。块 8 是同一行开合同一条的注释，状态从头到尾都是留在 0 里的。末尾多出的空块 10，上一篇数块数的时候咱们见过它的来历。调试自己的高亮器时，您照着把状态打出来，颜色不对的段落立刻能定位到状态交接的哪一步出了错。

> 配图待制作：咱们给样例代码上色后的编辑器窗口截图（对照：跨行注释三个段落的颜色与状态的对应）

## 官方文档参考

行为出处是 Qt 6.9.1 的 qsyntaxhighlighter.cpp（本仓 `qt_src`）与下列文档，工程是笔者在 Qt 6.12.0（Linux）上编译运行的。

- [Qt 文档 · QSyntaxHighlighter](https://doc.qt.io/qt-6/qsyntaxhighlighter.html)：`highlightBlock()`、`previousBlockState()` 与 `setCurrentBlockState()`。
- [Qt 文档 · QTextBlock](https://doc.qt.io/qt-6/qtextblock.html)：块号、起点与文字，打印状态时用得到。
- [Qt 文档 · QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)：高亮器挂靠的文档与块结构。
