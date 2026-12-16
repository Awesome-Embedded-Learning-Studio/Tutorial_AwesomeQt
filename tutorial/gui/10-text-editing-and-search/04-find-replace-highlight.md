---
title: "查找、替换和高亮：给 QRegularExpression 准备一组反例"
description: "咱们拿空匹配、重叠和贪婪三组反例试 QRegularExpression 的全局匹配，把年月日替换成日月年，再用 ExtraSelections 把每一处匹配描上底色。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 查找、替换和高亮：给 QRegularExpression 准备一组反例

[第六卷的校验器](/gui/06-choosing-controls/09-lineedit-validators-and-regex)里，咱们用正则判断过整个输入合不合格，用的办法是一整段文字只问一次。而查找和替换是另一个方向，咱们要在一大段文档里找出一处处的匹配，把数目数了出来，再给它们做替换或者描上颜色的处理。咱们现在围着 `QRegularExpression` 把这几件事做一遍，还给读者朋友备了一组反例，空匹配、重叠匹配和贪婪量词都配了真实的输出。篇尾留给您的是三组现成的反例输入，查找框哪天改了正则的话，咱们拿它们跑一遍就能对上号。

## 匹配、捕获和替换的基本动作

正则的基本动作是“一个模式配一段文字”。咱们拿日期练手，模式里的三个捕获组各管一段，咱们再把年-月-日的写法换位成日/月/年的写法：

```cpp
const QRegularExpression date(QStringLiteral("(\\d{4})-(\\d{2})-(\\d{2})"));
const QString replaced = QStringLiteral("发布日 2026-03-15，截止日 2026-04-01")
                             .replace(date, QStringLiteral("\\3/\\2/\\1"));
std::fprintf(stderr, "replace: %s\n", replaced.toUtf8().constData());
```

输出是笔者在 Qt 6.12.0（Linux）上编译跑出来的，行为的说法对的是 doc.qt.io 上的 Qt 6 文档：

```text
replace: 发布日 15/03/2026，截止日 01/04/2026
```

捕获组按左括号的顺序编号，替换串里的 `\3`、`\2`、`\1` 就是按编号取回对应的那段。咱们拿着一个正则去调 `QString::replace()` 也能干活，文档里能配上的每一处都换掉了，而两处日期一处都没漏。

## 三组反例，替测试把关

模式是好写的，可正则的行为容易跟人的直觉错开，咱们给三组反例各跑一遍全局匹配，把每一处的位置都打印出来：

```cpp
void showGlobal(const QRegularExpression& re, const QString& subject)
{
    std::fprintf(stderr, "pattern \"%s\" on \"%s\":\n",
                 re.pattern().toUtf8().constData(), subject.toUtf8().constData());
    QRegularExpressionMatchIterator it = re.globalMatch(subject);
    int index = 0;
    while (it.hasNext()) {
        QRegularExpressionMatch match = it.next();
        std::fprintf(stderr, "  match %d: [%d, %d) captured(0) = \"%s\"\n",
                     index++, match.capturedStart(0), match.capturedEnd(0),
                     match.captured(0).toUtf8().constData());
    }
}
```

咱们看反例一，是能匹配空串的模式。`\d*` 的意思是零个或多个数字，零个也算数的，于是它连不含数字的串都能配上：

```text
pattern "\d*" on "abc":
  match 0: [0, 0) captured(0) = ""
  match 1: [1, 1) captured(0) = ""
  match 2: [2, 2) captured(0) = ""
  match 3: [3, 3) captured(0) = ""
```

三个字母的串上冒出了四个空匹配，每个字符的前面都有一个，末尾也剩了一个。咱们要是拿它的匹配数去统计有几个数字，得到的 4 就全是空壳，拿去高亮的话还会把整个文档染上一遍颜色。反例二是重叠的匹配。`\d\d` 要的是两个数字一组，而全局匹配是从上一个匹配结束的地方继续走的，于是输出的结果您看：

```text
pattern "\d\d" on "12345":
  match 0: [0, 2) captured(0) = "12"
  match 1: [2, 4) captured(0) = "34"
```

可 23 和 45 都被跳过了，它们和前面的匹配重叠了，而全局匹配是主动跳过重叠的。咱们想要重叠的匹配，就得咱们自己挪位置重新匹配一遍。反例三说的是贪婪的量词。`.*` 是吃得越多越好的，`.*?` 是懒一点的，够一个匹配它就停下来了：

```text
pattern "<.*>" on "<a><b>":
  match 0: [0, 6) captured(0) = "<a><b>"
pattern "<.*?>" on "<a><b>":
  match 0: [0, 3) captured(0) = "<a>"
  match 1: [3, 6) captured(0) = "<b>"
```

同一段的文字，贪婪版把两个标签吃成了一整段，而懒量词版才逐个分开了它们。替换功能的测试要是只拿理想的输入跑，这三类偏差咱们一个都碰不上，可用户贴进来的文字里它们天天出现，所以反例要进测试表，模式一改咱们就重跑一遍。

## 用 ExtraSelections 做高亮

查找框旁边常见的“把每一处都描黄”，Qt 给的做法是 `QTextEdit` 的 `setExtraSelections()`。附加选区不改文档的内容，咱们只在上面画一层格式，拿它给文档里所有的文本描色。样例文字咱们写在下面，一共给了三行：

```cpp
const char16_t* kText = u"把文本读进编辑器之后，查找就发生在文档上。\n"
                        "选中的文本能改样式，不必改文档内容。\n"
                        "第三行没有这个词，用来核对计数。\n";

QTextEdit::ExtraSelection highlight;
highlight.format.setBackground(Qt::yellow);

QList<QTextEdit::ExtraSelection> selections;
QRegularExpressionMatchIterator it = pattern_.globalMatch(editor_->toPlainText());
while (it.hasNext()) {
    const QRegularExpressionMatch match = it.next();
    highlight.cursor = editor_->textCursor();
    highlight.cursor.setPosition(match.capturedStart(0));
    highlight.cursor.setPosition(match.capturedEnd(0), QTextCursor::KeepAnchor);
    selections.append(highlight);
}
editor_->setExtraSelections(selections);
count_label_->setText(QStringLiteral("找到 %1 处").arg(selections.size()));
```

上面的样例是三行文字，头两行各带了一处“文本”，笔者跑出来的输出是：

```text
extra selections = 2
```

每一处匹配咱们给它搭一个附加选区，光标到了起点之后，再让它带着锚点推到终点的位置，上一篇讲过的锚点用法正好派上了用场。格式挂在了选区上，底色就描出来了，而文档的内容一个字没动，用户继续编辑的时候也不受它影响。

> 配图待制作：咱们把“文本”两处描黄之后的编辑器窗口截图（对照：高亮打开前后的同一窗口）

## 官方文档参考

行为的说法对的是 doc.qt.io 上的 Qt 6 文档，工程是笔者在 Qt 6.12.0（Linux）上编译运行的。

- [Qt 文档 · QRegularExpression](https://doc.qt.io/qt-6/qregularexpression.html)：模式、全局匹配与替换。
- [Qt 文档 · QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)：`setExtraSelections()` 与附加选区的格式。
