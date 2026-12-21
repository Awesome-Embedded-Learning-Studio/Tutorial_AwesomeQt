---
title: "Qt5Compat：QRegExp、QTextCodec 和旧链表的迁移"
description: "Qt 6 从 Core 里删掉的 QRegExp、QTextCodec、QLinkedList 住在 Core5Compat 里，这一页讲每个类迁移的去处、新旧 API 怎么对应，以及 GBK 之类的编码在 QStringConverter 上为什么查不到。"
classes:
  - QRegExp
  - QRegularExpression
  - QTextCodec
  - QStringConverter
  - QStringEncoder
  - QStringDecoder
  - QLinkedList
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# Qt5Compat：QRegExp、QTextCodec 和旧链表的迁移

QRegExp、QTextCodec 和 QLinkedList 是 Qt 5 时代常用的类，Qt 6 把它们从 Core 模块里删掉了。Qt 又把它们原样收进了 Core5Compat 这个兼容模块，您在 CMake 里链接它，旧代码就能在 Qt 6 下编译通过了。不过兼容只是过渡，正则的去处是 QRegularExpression，编码的去处是 QStringConverter，链表的去处是 std::list。

接入是两行的事，您在 `find_package` 里加上模块名，而链接列表里加上 `Qt6::Core5Compat`：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core Core5Compat)
target_link_libraries(myapp PRIVATE Qt6::Core Qt6::Core5Compat)
```

旧的头文件写法一个字都不用改，您照写 `#include <QRegExp>` 和 `#include <QTextCodec>`，它们都是 Core5Compat 里的头文件：

```cpp
#include <QRegExp>             // 来自 Core5Compat
#include <QTextCodec>          // 来自 Core5Compat
#include <QRegularExpression>  // Qt 6 原生
#include <QStringConverter>    // Qt 6 原生
```

## QRegExp 换 QRegularExpression，cap 变 captured

您手上还留着调 `indexIn()` 和 `cap()` 的 Qt 5 正则代码。这些函数在 Core5Compat 里是原样保留的（`qregexp.h:63`、`qregexp.h:65`、`qregexp.h:70`），所以旧代码能编过，它的写法是搜索返回位置，返回 -1 的时候就是没匹配上：

```cpp
QRegExp re("(\\d+)\\.(\\d+)");
if (re.indexIn("version 3.14") != -1) {
    QString major = re.cap(1);   // "3"
    QString minor = re.cap(2);   // "14"
}
```

新的去处 QRegularExpression 走的是 PCRE2 引擎，编译正则的那一行调的就是 `pcre2_compile_16`（`qregularexpression.cpp:899`，头文件是在 `qregularexpression.cpp:25` 引入的）。它的匹配分两步，您调 `match()` 拿到一个结果对象，再问它的 `hasMatch()`（`qregularexpression.h:213`），您的捕获组用 `captured()` 取出来（`qregularexpression.h:228`）：

```cpp
QRegularExpression re("(\\d+)\\.(\\d+)");
QRegularExpressionMatch m = re.match("version 3.14");
if (m.hasMatch()) {
    QString major = m.captured(1);   // "3"
    QString minor = m.captured(2);   // "14"
    auto start = m.capturedStart(0); // 位置在这里要
}
```

对应关系您记一组就够，您的 `cap(n)` 对上了 `captured(n)`，编号的含义两边一样，0 指的是整个匹配。要匹配位置的话，您用 `capturedStart()`（`qregularexpression.h:243`），而 QRegExp 给的是 `indexIn()` 的返回值。正则表达式本身的用法，手册的 [QRegularExpression](/beginner/01-qtbase/15-regex) 一页讲全了。

## 全局匹配从 offset 偏移换成 globalMatch

您要在一段文字里找所有匹配，QRegExp 的写法是循环里带着 `offset` 调 `indexIn()`，再用 `matchedLength()` 把位置推进了（`qregexp.h:63`、`qregexp.h:65`）：

```cpp
QRegExp re("\\b\\w+\\b");
int pos = 0;
while ((pos = re.indexIn(text, pos)) != -1) {
    words << re.cap(0);
    pos += re.matchedLength();
}
```

新的写法是 `globalMatch()`，它返回的是一个迭代器，您一路 `next()` 到 `hasNext()` 为假为止（`qregularexpression.h:110`）：

```cpp
QRegularExpression re("\\b\\w+\\b");
auto it = re.globalMatch(text);
while (it.hasNext())
    words << it.next().captured(0);
```

推进位置的事交给迭代器了，您不用再算 `pos` 加多少，空匹配把位置卡死的毛病也就跟着没了。

## QTextCodec 换 QStringEncoder 和 QStringDecoder

您读一份 GBK 或者 ISO-8859-1 编码的旧文件，Qt 5 的路子是 `codecForName()` 拿一个 QTextCodec，再调它的 `toUnicode()` 和 `fromUnicode()`（`qtextcodec.h:30`、`qtextcodec.h:52–55`）。这个类在 Core5Compat 里还是完整的，上面的调用链都编得过。Qt 6 原生的替代是 QStringConverter 和它的两个子类，编码的活归 QStringEncoder，解码的活归 QStringDecoder，职责是分开的：

```cpp
QStringEncoder encoder(QStringConverter::Utf8);
QByteArray bytes = encoder.encode(text);

QStringDecoder decoder(QStringConverter::Utf8);
QString back = decoder.decode(bytes);
```

构造函数给一个枚举就行了。这里有一个边界您要知道，内置的编码枚举里，UTF-8、UTF-16、UTF-32 加上各自的字节序变体，Latin1 和 System 也是里面的，一共就八个值了（`qstringconverter_base.h:101–115`），GBK 是不在里面的。内置的名字表也只有对应的几项，UTF-8 对应的表项在 `qstringconverter.cpp:2088`，Latin1 的在 `qstringconverter.cpp:2097`。所以 GBK 之类的编码，QStringConverter 的原生枚举路径是覆盖不了的，您要么留在 QTextCodec，要么看下面一节的 ICU 路径。

## encodingForName 查不到 GBK，传名字给构造函数却可能可以

您按名字查编码的时候，想到的就是 `QStringConverter::encodingForName("GBK")`。它在 Qt 6.9.1 里返回的是空，因为这个函数的实现只在内置表和 latin1 里循环查找（`qstringconverter.cpp:2485–2494`），GBK 不在它的查找范围里，ICU 编译选项也帮不上它的忙。

咱们把同一个名字直接传给构造函数，结果就是另一回事了。QStringConverter 接名字的构造函数在内置表里查不到的时候，会转手把转换的活交给 ICU（`qstringconverter.cpp:2414–2419`），您的 Qt 构建带 ICU 的话，GBK 就能这样转换了。所以两种写法各有用场，您查枚举就用 `encodingForName()`，它只认内置的几个，而直接转换写 `QStringDecoder decoder("GBK")`，能不能行看您的 Qt 带没带 ICU。

咱们建议您把两种写法分开用在两件事上。UTF 家族和 Latin1 走的是枚举，编译期就确定了，写错了编译器会喊。GBK、Shift-JIS 等遗留编码走的是名字加判空，ICU 不在的话转换器是空的，您要在转换以前查一下 `isValid()`。

## QLinkedList 还是链表本身，没有换成 std::list 的别名

咱们接着看 `QLinkedList<T>`，它在 Core5Compat 下保留了完整的 Qt 5 实现，结点和双向链的数据结构都在（`qlinkedlist.h:23–37`），遍历和迭代器跟 Qt 5 是一致的，只是换了个模块住。所以您的旧代码不改编得过，而这个类也没有归到 std::list 名下。

迁移的话它对应 std::list，两头都是双向的链表，接口却是两套的，`QLinkedListIterator` 和 Java 风格的遍历，您换成 `begin()`、`end()` 加范围 for。改动是机械的，您把一个文件里的容器名和遍历写法一起换，行为是不会出意外的。

## 分三步把 Core5Compat 退掉

工程大的时候，您一口气把所有的 QRegExp 和 QTextCodec 换掉，改动量和回归测试的压力都会压过来，所以迁移值得分三步走。

您第一步接上 Core5Compat，把工程在 Qt 6 下编译通过了。业务代码是一行不动的，您只修兼容模块管不到的错误，比如枚举作用域的变化。第一步的成果是程序能跑，风险就被隔在了旧 API 之外。

第二步是逐文件地替换。您一次挑一个源文件，正则换成 QRegularExpression 了，编码换成 QStringConverter 了，编过了，跑了测试再提交。出了问题，版本控制会把范围圈到出问题的提交里。

第三步要做的就是把模块撤掉了。您在全工程搜不到 Core5Compat 的头文件了，就把 CMake 里 `Qt6::Core5Compat` 的两处引用删掉，代码从此只依赖 Qt 6 原生的 API。

## 另见

- [速查：Core5Compat](/cheatsheet/05-other-modules/25-qt5compat-migration)，模块接入和三组新旧 API 的速查卡。
- [手册：QRegularExpression](/beginner/01-qtbase/15-regex)，匹配、捕获和回溯的完整用法。
- [手册：QString](/beginner/01-qtbase/03-string-encoding)，字面量编码和编码转换。
- [教程：从 Qt 5 迁到 Qt 6：给 Qt5Compat 的临时用法找替代方案](/gui/18-test-compat-deliver/08-qt5-to-qt6-migration)，逐个旧 API 的替代方案。
- [教程：从磁盘字节到窗口文字：QByteArray、QString 与编码选择](/gui/09-documents-and-files/04-from-bytes-to-text)，编码在文件读取一层的处理。
- [源码分析：QRegularExpression 封装 PCRE2 源码拆解](/expert/01-qtbase/15-regex-pcre-expert)，PCRE2 的封装层。
- [文档：QRegExp（Qt 6）](https://doc.qt.io/qt-6/qregexp.html)，[QTextCodec（Qt 6）](https://doc.qt.io/qt-6/qtextcodec.html)，[QRegularExpression（Qt 6）](https://doc.qt.io/qt-6/qregularexpression.html)，[QStringConverter（Qt 6）](https://doc.qt.io/qt-6/qstringconverter.html)，[QStringEncoder（Qt 6）](https://doc.qt.io/qt-6/qstringencoder.html)，[QStringDecoder（Qt 6）](https://doc.qt.io/qt-6/qstringdecoder.html)。
