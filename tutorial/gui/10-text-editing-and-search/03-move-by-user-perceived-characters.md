---
title: "按用户看到的字符移动光标，处理组合字符和表情"
description: "咱们拿组合字符、代理对和零宽连接符把 QString::size() 与字素簇的计数摆在一起对比，再看 QTextBoundaryFinder 和编辑器的光标怎样按用户看到的字符走。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 按用户看到的字符移动光标，处理组合字符和表情

咱们给阅读器做“本段剩余字数”这一类功能的时候，拿着 `QString::size()` 数出来的数，和用户心里数的字符数常常对不上。差在哪？差在 QString 数的是 UTF-16 码元，也就是编码里 16 位的最小存储单位，而用户看到的一个“字”，在 Unicode 里可能是由好几个码元拼起来的。咱们拿三类麻烦的文字做实验，一类是带组合字符的字，一类是表情符号的代理对，还有一类是零宽连接符串起来的一家四口。咱们把码元数和用户看到的字符数并排放在一起，再看 Qt 给咱们准备的 `QTextBoundaryFinder` 怎么数边界，光标又是怎么走的。篇尾您手里会有按边界数的写法，也该知道 `size()` 该在什么时候退场了。

## QString 数的是码元，不是字符

四段样例文字咱们都写在代码里了，一段带组合字符的，一段用预组合的 é，一段是单个表情的，还有一段是一家四口的表情序列：

```cpp
// “café”带拼合字符的写法：e 加一个组合尖音符（U+0301）
const char16_t* kCombining = u"cafe\u0301";
// 预组合的 é（U+00E9）
const char16_t* kPrecomposed = u"caf\u00e9";
// 竖大拇指，是一个代理对
const char16_t* kThumbsUp = u"\U0001F44D";
// 一家四口，四个表情符号加三个零宽连接符
const char16_t* kFamily = u"\U0001F468\u200D\U0001F469\u200D\U0001F467\u200D\U0001F466";

std::fprintf(stderr, "%s: QString::size() = %d\n", "cafe + U+0301",
             QString::fromUtf16(kCombining).size());
std::fprintf(stderr, "%s: QString::size() = %d\n", "cafe + U+00E9",
             QString::fromUtf16(kPrecomposed).size());
std::fprintf(stderr, "%s: QString::size() = %d\n", "thumbs up",
             QString::fromUtf16(kThumbsUp).size());
std::fprintf(stderr, "%s: QString::size() = %d\n", "family",
             QString::fromUtf16(kFamily).size());
```

笔者跑出来的输出是这样的：

```text
cafe + U+0301: QString::size() = 5
cafe + U+00E9: QString::size() = 4
thumbs up: QString::size() = 2
family: QString::size() = 11
```

咱们把数一个一个对着看。第一行和第二行是同一个词的两种写法，e 后面跟着的 U+0301 是组合尖音符，它自己不占一个字的位置，要叠在前一个字符的头顶上，而预组合的 é 是一个字符占一个码元，所以同样的视觉效果，码元数差了 1。竖大拇指的码位超过了 UTF-16 一个码元能装下的范围，于是 UTF-16 用一个代理对表示了它，也就是两个 16 位码元凑成的一个码位，`size()` 给出的 2 对应的却是用户看到的 1 个字。一家四口的例子更夸张，四个表情符号由三个零宽连接符 U+200D（缩写 ZWJ）串成了一个整体，`size()` 给出的是 11，可您在屏幕上看到的还是 1 个字。用户眼里数的是 Unicode 说的“用户感知字符”，而程序要复现它，用的是字素簇，也就是一串连在一起、不可分的码元序列，这些概念的定义笔者核对的是 Unicode 官方的文本分段标准。

## QTextBoundaryFinder 按边界数

数用户看到的字符，Qt 给咱们准备的工具是 `QTextBoundaryFinder`，咱们让它按字素边界走一遍：

```cpp
int countGraphemes(const QString& text)
{
    int count = 0;
    QTextBoundaryFinder finder(QTextBoundaryFinder::Grapheme, text);
    while (finder.toNextBoundary() != -1)
        ++count;
    return count;
}
```

咱们把四个样例都灌进去，笔者在 Qt 6.12.0（Linux）上编译跑出来的输出是这样的：

```text
cafe + U+0301: QString::size() = 5, graphemes = 4
cafe + U+00E9: QString::size() = 4, graphemes = 4
thumbs up: QString::size() = 2, graphemes = 1
family: QString::size() = 11, graphemes = 1
```

您看第一行和第二行：两种写法的码元数不同，而字素数却都是 4，这正是 Unicode 把它们当作同一内容处理的用意。后两行的数更直接，代理对数成了 1，一家四口也数成了 1。行为的依据笔者核对过，源码住在 corelib/text 的目录里，咱们看的文件是 Qt 6.9.1 的 qtextboundaryfinder.cpp，它在 `Grapheme` 一类的说明里直接引用了 Unicode 附件 UAX #29 的字素簇边界规则，实现走的也是它的属性表。咱们自己写的数法要留意一点：起点的位置 0 本身就是一个边界，数的时候要从第一个边界之后开始数，不然咱们会多数一次，笔者的第一版就数错了。

## 光标自己就知道

数边界的事情咱们不用从零做起，编辑控件其实已经替用户做好了。咱们把带组合字符的文字放进 `QTextEdit`，咱们按右方向键一步步走，把每一步的落点记录下来：

```cpp
QTextEdit editor;
editor.setPlainText(QString::fromUtf16(kCombining));
QTextCursor cursor(editor.document());
int steps = 0;
while (!cursor.atEnd()) {
    const int before = cursor.position();
    cursor.movePosition(QTextCursor::Right);
    if (cursor.position() == before)
        break;
    ++steps;
    std::fprintf(stderr, "step %d lands on position %d\n", steps, cursor.position());
}
```

笔者跑出来的输出是：

```text
step 1 lands on position 1
step 2 lands on position 2
step 3 lands on position 3
step 4 lands on position 5
```

5 个码元的文档，光标四步就走到了头。第 3 步落在的位置是 3，也就是 e 的前面，而第 4 步直接跳过了位置 4，那是组合尖音符住的地方。e 和它头顶的尖音符在光标眼里是一个不可分的整体，右方向键从词根的头走到了整个簇的尾。UAX #29 在讲字素簇用途的时候，举的正是方向键的例子，它写的是从基础字符的开头跳到最后一个附着符号的末尾。咱们给用户写字数限制、做逐字符的动画和替换的时候，拿 `QTextBoundaryFinder` 的边界当步长，就能和编辑器的行为对上了。直接拿 `size()` 做循环变量的话，切出来的半截文字交给用户看，就会出现半个表情或掉了音调的字。

## 官方文档参考

行为出处是 Qt 6.9.1 的 qtextboundaryfinder.cpp，它住在 corelib/text 的目录里（本仓 `qt_src` 下也有同一个文件），对照的公开资料如下，工程是笔者在 Qt 6.12.0（Linux）上编译运行的。

- [Qt 文档 · QString](https://doc.qt.io/qt-6/qstring.html)：QString 以 16 位的 UTF-16 码元存储的说明。
- [Qt 文档 · QTextBoundaryFinder](https://doc.qt.io/qt-6/qtextboundaryfinder.html)：四种边界类型与 `toNextBoundary()`。
- [Unicode 标准附件 UAX #29：Unicode Text Segmentation](https://www.unicode.org/reports/tr29/)：用户感知字符、字素簇边界规则与方向键的例子。
