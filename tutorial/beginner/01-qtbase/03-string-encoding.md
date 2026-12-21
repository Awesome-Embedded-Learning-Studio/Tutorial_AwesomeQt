---
title: "QString：字面量编码、字符串视图和编码转换"
description: "QString 为什么数得清字符数，Qt 6 的字面量按什么编码进字符串，QStringView 借数据不存数据，编码转换器找不到名字时会发生什么，QString::number 的默认精度有多少。行为对照 Qt 6.9.1 源码。"
classes:
  - QString
  - QByteArray
  - QStringView
  - QStringDecoder
  - QStringEncoder
  - QStringConverter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QString：字面量编码、字符串视图和编码转换

QString 是您在 Qt 里装文字的容器，它知道自己存的是什么编码，而 std::string 只知道自己有几个字节。原始字节您交给 QByteArray，网络和文件里读出来的数据归它管，要给人看的文字才转成 QString。本页顺着几处容易出岔子的地方，把三个类和编码转换的关系走了一遍。

创建和几个最常用的操作，您几行就写出来了：

```cpp
#include <QString>
#include <QByteArray>

QString text = QString::fromUtf8("你好世界");
QStringList parts = text.split(' ');
bool has = text.contains("世界");
QByteArray bytes = text.toUtf8();   // 写文件、走网络用这个
```

## std::string 数的是字节，QString 数的是 QChar

您在 C++ 里写 `std::string s = "你好"`，它的 `length()` 返回 6，因为 UTF-8 里的汉字要占 3 个字节，std::string 数的只是字节，它不知道 6 个字节其实是两个字符。QString 内部存的是 UTF-16，您问它 `size()`，它数的是 QChar 的个数（`qstring.h:236`），“你好”给您 2。它的存储单元是 `char16_t`，QStringView 的头文件里把这一点写得最直白（`qstringview.h:79`）。

咱们跑配套的工程，开头一段的输出是这样的：

```text
QString length: 4
UTF-8 bytes length: 12
UTF-8 bytes: "e4 bd a0 e5 a5 bd e4 b8 96 e7 95 8c"
```

咱们看输出，您念同一句“你好世界”，QString 给的是 4，`toUtf8()` 出来的是 12 个字节，两边数的不是同一个东西。常用的汉字一个 QChar 就装下了，emoji 的字符要占两个 QChar，它的 `length()` 数出来也是 2。您要按人眼看到的字符个数计数，得再走代理对的处理，入门阶段您知道 length() 数的是 UTF-16 编码单元就够了。

## Qt 6 里字面量和 QByteArray 都按 UTF-8 进 QString

老资料里您常读到“QString(bytes) 会按 Latin-1 解析”，那是 Qt 5 的说法。咱们打开 6.9.1 的头文件，看到 `QString(const char *ch)` 和 `QString(const QByteArray &a)` 都直接委托给了 `fromUtf8`（`qstring.h:924–927`），您拿 UTF-8 的 QByteArray 直接塞给 QString，在 Qt 6 里是成立的。配套工程里有一对故意写出来的对照：

```text
Wrong way (Latin1): "你好"
Right way (UTF-8): "你好"
```

咱们看工程的注释，“错误：当作 Latin1”那句是按 Qt 5 写的，咱们在 6.12 上跑出来的两行是同一个结果，所以它在新版本里已经不算错误了。您手里真有一份 Latin-1 的字节时，所以 Latin-1 的字节就得显式调 `QString::fromLatin1()`（`qstring.h:725–730`），别指望构造函数替您猜。

还有一处您要知道：字节不是合法 UTF-8 的时候，`fromUtf8` 不会失败给您看，它把坏掉的位置换成了 U+FFFD 这个替换字符（`qstringconverter.cpp:1474–1475`）。文件要是 GBK 编码的，您拿 `fromUtf8` 去解，中文就变成了一个又一个的替换符，程序不会给您报错，乱码直接进了界面。

## QStringView 只借数据，不管数据活多久

您想把一段文字传给函数而不复制它，QStringView 干的就是这个活。它身上只装了两个成员，装的是一对指针和长度（`qstringview.h:132–136`），咱们复制它，复制的只是指针和长度，数据还在原来的 QString 里。您从 QString、从字面量都能构造它（`qstringview.h:149–153`），`size()` 返回的还是 UTF-16 编码单元的个数（`qstringview.h:183`）。

因为数据不是它的，数据的生命周期就归了别人。您写一个返回 QStringView 的函数，返回的却是指向临时 QString 的视图，函数一退出临时对象就没了，视图就成了悬空的，读到的就是垃圾。返回值您给 QString 值类型，参数您用 QStringView 收，两头的风险就都避开了。写文件、走网络、读编码的函数参数列表里，Qt 6 的 API 大量用它，图的正是零拷贝的好处。

## 编码转换器按名字找，找不到就只剩报错的本事

Windows 的老接口和旧文件常是 GBK 编码，Qt 6 里您用 QStringDecoder 和 QStringEncoder 来转，不用再去翻 Qt 5 的 QTextCodec：

```cpp
QStringDecoder decoder("GBK");
QByteArray gbk = "\xd6\xd0\xce\xc4";   // “中文”的 GBK 字节
QString text = decoder.isValid() ? decoder(gbk) : QString();
```

转换器是按名字去找的： Qt 内置的只有 UTF-8、UTF-16、UTF-32、ISO-8859-1 和 Locale 这几种（`qstringconverter.cpp:2086–2098`），别的名字要靠 ICU 出面（`qstringconverter.cpp:2417–2418`）。两头都找不到的时候，内部的接口指针就留在了空值上（`qstringconverter.cpp:2411–2419`），`isValid()` 读到的就是 false（`qstringconverter_base.h:151`）。您拿无效的转换器去转，程序不会崩给您看，给您的返回值是空串，出错的状态它也顺手记了下来（`qstringconverter.h:134–139`）。

所以 GBK 能不能用，取决于您编译的 Qt 带没带 ICU，咱们不能替您的环境打包票。转换之前您查一遍 `isValid()`，查过了再转，空串的哑巴亏就吃不着。编出来的字节合不合法您还能问 `hasError()`，坏字节在解码时已经被换成 U+FFFD 了（`qstringconverter.cpp:1474–1475`）。

## QString::number 默认只给 6 位精度

您把 3.1415926535 交给 `QString::number()`，拿回来的是 “3.14159”，后面几位就这么没了。默认参数咱们能在头文件里查到，您看到的是格式 'g'、精度 6（`qstring.h:848`），工程里的对照跑出来是这样的：

```text
Default precision: "3.14159"
High precision: "3.1415926535"
```

您要几位就显式写几位，`QString::number(pi, 'f', 10)` 这样的调用把精度交代清楚，数字转成文字之后再把该有的位数找回来，是很麻烦的事。

## QStringLiteral 在编译期把字面量变成 UTF-16

您在代码里写死的字符串，走 `QString("Hello")` 时它要在运行时把 UTF-8 字面量转成了 UTF-16，走 `QStringLiteral("Hello")` 就省了这一步。宏直接把 `u"Hello"` 这个 UTF-16 字面量的指针和长度包进了 QString（`qstringliteral.h:36–38`），数据在编译期就定好了。它收的只有字面量，您塞一个 QString 变量进去是编不过的。

热路径上反复构造同一个字符串的时候，它才显出它的本事来，偶尔写一句的场合，`QString("Hello")` 的开销您察觉不到，怎么顺手怎么写。

## 跑一跑配套的工程

入门示例咱们叫它 StringEncodingDemo，它把本页讲到的每一处各打印一段：

```bash
cmake -S src/examples/beginner/01-qtbase/03-string-encoding-beginner -B build/03-string-encoding-beginner
cmake --build build/03-string-encoding-beginner
./build/03-string-encoding-beginner/StringEncodingDemo
```

您一运行它，终端上打出的就是六段输出，本页引过的几行都在里面。数长度那段给您 4 对 12。编码转换那段的 GBK 行，取决于您编译的 Qt 带没带 ICU，咱们跑的机器上打出了支持的字样，解出来的中文也是对的。精度那段给您 3.14159 和 3.1415926535 的对照。

## 另见

- [速查：QString 速查](/cheatsheet/01-qtbase/03-string-encoding)，创建、转换和常用操作的速查卡。
- [手册：文件与IO](/beginner/01-qtbase/08-file-io)，QFile 读进来的字节怎么交给 QString。
- [手册：国际化](/beginner/01-qtbase/13-i18n)，翻译文本和编码之外的多语言问题。
- [教程：从磁盘字节到窗口文字：QByteArray、QString 与编码选择](/gui/09-documents-and-files/04-from-bytes-to-text)，四种编码的文件逐个解码，乱码的两种长相。
- [教程：从 Qt 5 迁到 Qt 6：给 Qt5Compat 的临时用法找替代方案](/gui/18-test-compat-deliver/08-qt5-to-qt6-migration)，QTextCodec 换成 QStringConverter 的路数。
- [源码分析：QString 内存模型源码拆解](/expert/01-qtbase/03-qstring-memory-expert)，QString 在内存里长什么样，QStringLiteral 凭什么不分配内存。
- [文档：QString（Qt 6）](https://doc.qt.io/qt-6/qstring.html)，[QByteArray](https://doc.qt.io/qt-6/qbytearray.html)，[QStringView](https://doc.qt.io/qt-6/qstringview.html)，[QStringDecoder](https://doc.qt.io/qt-6/qstringdecoder.html)，[QStringEncoder](https://doc.qt.io/qt-6/qstringencoder.html)。
