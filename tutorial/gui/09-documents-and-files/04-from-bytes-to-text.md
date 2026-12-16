---
title: "从磁盘字节到窗口文字：QByteArray、QString 与编码选择"
description: "咱们拿同一句中文做出 UTF-8、带 BOM 的 UTF-8、Latin-1 和 GBK 四份文件，用 QStringDecoder 逐个解码，把乱码的两种长相和 hasError 的脾气看个明白。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 从磁盘字节到窗口文字：QByteArray、QString 与编码选择

您多半见过这样的场面，文件读进了正文区，窗口上却是您看不懂的问号和怪字，这就是编码对错了之后的样子。咱们这一篇把磁盘上的字节和窗口上的文字分开来看，磁盘上的字节住在 `QByteArray` 这样的字节容器里，按字节存的数据就是它，窗口上的文字住在 `QString` 这样的字符串类里，咱们知道它在内存里存的是 UTF-16 编码的字符，所以从字节到文字要走一次解码。咱们拿同一句中文做出四份文件，编码分别是 UTF-8、带 BOM 的 UTF-8、Latin-1 和 GBK，逐个解码给您看，乱码的两种长相、`hasError` 什么时候报警什么时候装哑巴，您都能在日志里见到。您带着上一篇的 [从 QFileDialog 选取文件到读取内容](/gui/09-documents-and-files/02-open-file-with-qfiledialog) 的 `QFile` 读法过来就够了，这一篇主角是 Qt 6 才有的 `QStringConverter` 和 `QStringDecoder`，Qt 5 的文档里没有它们。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 字节和文字，两份家当分开记

`QByteArray` 存的是字节，在它的眼里一个字节就是一个字节，任何的语言它都不懂。`QString` 存的是字符，咱们见到的每个字符在内存里是 UTF-16 编码的一个单元。咱们那句样例文字是“天光云影共徘徊”，七个汉字在 `QString` 里只算 7 个字符的量，可它们写成 UTF-8 文件占了 21 个字节，写进 GBK 文件占了 14 个字节，字节跟字符的数目从来就对不上。日志里 `chars=7` 和文件大小 `21 bytes` 的对照，家当的分界就在这儿：

```text
utf8.txt: 21 bytes
utf8: decoder name = UTF-8, hasError = 0, chars = 7
utf8: codepoints = 5929 5149 4e91 5f71 5171 5f98 5f8a
```

码点串咱们多贴了一份，它是这句文字在 `QString` 里的真身，`5929` 对着的字就是“天”。咱们把这句文字写进了四份文件，写文件用的是编码器 `QStringEncoder`，读文件用的是解码器 `QStringDecoder`，两个类的基类都是 `QStringConverter`。枚举 `QStringConverter::Encoding` 里固定列着的几样是 `Utf8`、`Utf16`、`Latin1`、`System`，GBK 这样的编码不在枚举里，咱们要用名字去建解码器，后头您会见到它的写法。

## 同样的字节，解码器不对就变脸

实验程序把四份文件挨个读成了字节，再分别解码了一遍，日志笔者原样贴在下面：

```text
GBK encoder valid: 1
utf8.txt: 21 bytes
utf8: decoder name = UTF-8, hasError = 0, chars = 7
utf8: codepoints = 5929 5149 4e91 5f71 5171 5f98 5f8a
utf8bom.txt: 24 bytes
utf8bom: decoder name = UTF-8, hasError = 0, startsWithBom = 0, text = 天光云影共徘徊
latin1.txt: 4 bytes
latin1 as UTF-8: decoder name = UTF-8, hasError = 0, chars = 3
latin1 as UTF-8: codepoints = 0063 0061 0066
latin1 as ISO-8859-1: decoder name = ISO-8859-1, hasError = 0, chars = 4
latin1 as ISO-8859-1: codepoints = 0063 0061 0066 00e9
gbk.txt: 14 bytes
gbk as UTF-8: decoder name = UTF-8, hasError = 1, chars = 12
gbk as UTF-8: codepoints = fffd fffd fffd fffd fffd fffd 04f0 fffd fffd fffd 01fb fffd
GBK decoder valid: 1
gbk as GBK: decoder name = GBK, hasError = 0, chars = 7
gbk as GBK: codepoints = 5929 5149 4e91 5f71 5171 5f98 5f8a
```

咱们一段一段对着读。UTF-8 那一段走的是正路，decoder name 打出来的名字就是 UTF-8，咱们拿 21 个字节解出了 7 个字符，码点 `5929` 对着的字就是“天”，一个字都不差的。带 BOM 的文件多了 3 个字节，也就是 `EF BB BF` 的三个标记字节，可解出来的文字里没有 BOM，`startsWithBom=0` 告诉咱们解码器把它剥掉了，这一步 Qt 替咱们干完了。

Latin-1 的文件里藏着本篇头一个教训。“café” 的 é 在 Latin-1 里是单独一个字节 `E9`，拿 UTF-8 的眼光看，`E9` 是三字节序列的开头，后头的续字节还没来，解码器就把它当成了“还没传完”存住的，结果咱们这边 4 个字节进去，出来的只有 3 个字符，读到的 `hasError` 还是 0。错误一个都没报的，字悄悄少了一个，您要是只看错误标志就会信了文件读对了。所以判断读没读对的时候，除了 `hasError`，您还得留意字符数和字节数对不对得上。

GBK 的文件是头一个教训的反面，它报了错，可它报出来的东西也不老实。咱们把 14 个 GBK 字节按 UTF-8 硬解，解出了 12 个字符，一串 `fffd` 是 Unicode 的替换字符，也就是您在窗口上看见的问号和黑方块，中间还夹着两个奇怪的码点 `4f0` 和 `1fb` 在里头，那是碰巧凑成了合法 UTF-8 序列的字节对，被拼成了两个谁也不认识的怪字母。乱码就是这么来的，您看见的是替换字符和凑巧合法的怪字混在一起的样子。

## 一次转换和流式解码，各有各的活

上一篇咱们在 `loadDocument` 里用过 `QString::fromUtf8(file.readAll())`，那是把整个文件的字节一口气转成文字的写法，整份字节都在手里的时候它最省事，本篇实验里一次解码走的也是等价的写法。您要读的是超大文件、或者数据从网络上一段一段到的话，就得请您回 `QStringDecoder` 出场，它是有记性的，上一次没解完的字节序列它记在状态里，下一段来了接着拼。Latin-1 的文件解出的 3 个字符就是它记性的直接证据，末尾那个没头的 `E9` 被它留在了状态里等着，所以整份转和分段转的分工您这么记，整份在手的用一次性转换，分段到货的用带状态的解码器来接。

## 编码怎么选，别赌运气

正确的路咱们也走完了，最后两行是拿 GBK 名字建的解码器干的活，7 个字符一个字都不差地回来了。建它的写法是把编码名当成字符串传进去：

```cpp
QStringDecoder gbkDecoder(QStringLiteral("GBK"));
if (gbkDecoder.isValid()) {
    const QString text = gbkDecoder.decode(bytes);
}
```

枚举里没有的编码都得靠按名字建的写法，`isValid()` 您得查一下，这类解码器靠的是 Qt 编译时带的 ICU 库，笔者的机器上 `GBK decoder valid: 1`，要是哪个发行版编译 Qt 的时候没带 ICU，咱们拿名字建的解码器就废了，文档在 `QStringConverter` 的类说明里写明了它。`Encoding` 枚举里的那几样不受它影响，`Utf8`、`Latin1` 都是内置的。

那编码该怎么选呢？笔者的答案分三层给您。咱们自己写的文件一律 UTF-8，它是今天事实上的通用编码，您在哪个平台读回来都不挑。读别人的文件的话，文件头有 BOM 的按 BOM 认，没有 BOM 的，您去找文件自带的元数据或者让用户选，GBK 这样的老编码天生没有 BOM，程序猜出来的结果谁也不能担保。其实文字进窗口之前，咱们就要把 `hasError` 和字符数都查一遍，错了就提示用户换编码重读，咱们总好过硬塞一屏乱码给用户。

## 官方文档参考

“拿名字建的解码器依赖 ICU”出自 Qt 6.12 在线文档里 `QStringConverter` 类说明的 converters 名单一节，笔者打开核对过。Latin-1 截断序列静默等待的行为是笔者实测的。下列文档笔者都打开看过：

- [Qt 文档 · QStringConverter](https://doc.qt.io/qt-6/qstringconverter.html)：Encoding 枚举、内置编码与按名字建转换器的说明。
- [Qt 文档 · QStringDecoder](https://doc.qt.io/qt-6/qstringdecoder.html)：decode 的用法与 hasError、resetState。
- [Qt 文档 · QString](https://doc.qt.io/qt-6/qstring.html)：内存里的 UTF-16 表述，fromUtf8 等转换入口。
- [Qt 文档 · QByteArray](https://doc.qt.io/qt-6/qbytearray.html)：字节容器的定位。
