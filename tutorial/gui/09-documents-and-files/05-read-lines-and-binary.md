---
title: "大文本按行读，二进制按格式读：QFile 与两种数据流"
description: "咱们拿 QTextStream 按行读两百行的文本，把空行和文件末尾分开认出来，再用 QDataStream 写读一份带版本号的二进制进度记录，看看字节序失配时它的沉默。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 大文本按行读，二进制按格式读：QFile 与两种数据流

您要读的文件分两类，日志和文本一类的按行来就行，进度记录和配置二进制的按格式来才稳。咱们这一篇把两条路各走一遍，按行读的路子用 `QTextStream`，它是 Qt 给文本文件包的一层流，管编码、管换行、管一行一行地喂给您。按格式读的路子用 `QDataStream`，它把 C++ 的类型按固定格式搬进文件再搬出来。您带着上一篇的 [从磁盘字节到窗口文字](/gui/09-documents-and-files/04-from-bytes-to-text) 的 `QFile` 手艺过来就够了。您读完之后，手里有一个能读完两百行文本、又能写读一份二进制进度记录的程序，空行和文件末尾怎么分、字节序错了为什么不报警，日志里您都看得到。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 按行读两百行，空行和末尾要分得清

样例文本咱们让程序自己生成，咱们在 `book.txt` 里写上了两百行，每行的样子是“第 N 行：阅读器按行读的样例。”这样的句子。读的循环咱们用 `atEnd` 加 `readLine` 的老搭档：

```cpp
QTextStream in(&f);
int count = 0;
QString last;
while (!in.atEnd()) {
    const QString line = in.readLine();
    last = line;
    ++count;
}
```

跑完的日志笔者原样贴在下面：

```text
first: 第 1 行：阅读器按行读的样例。
lines: 200, last: 第 200 行：阅读器按行读的样例。
eof probe: isNull=1, isEmpty=1
```

两百行一行不少地回来了，头一行和末一行都还在的。日志末行是咱们特意补的一问，文件读完了再调一次 `readLine`，它返回的是空串，可它跟您见到的空行不一样，`isNull=1` 说明它是个没有内容的 null 串，这是 `readLine` 在给您说“文件已经没有了”。区分的办法咱们再做一个小实验，咱们在文件里写上三行，中间夹一个空行的，末行不带换行符的样子，逐行读四次的日志是这样的：

```text
blank line 0: isNull=0, text=第一行
blank line 1: isNull=0, text=
blank line 2: isNull=0, text=第三行
blank line 3: isNull=1, text=
```

您对着看就分清了，空行返回的是 `isNull=0` 的空串，文件末尾返回的是 `isNull=1` 的 null 串，末行不带换行符也照读不误的。处理日志的时候拿 `isNull` 当停止条件，比您去数行数靠得住。

写文件的那一端用的还是同一个类，咱们生成两百行样例的时候走的就是它，咱们拿 `QTextStream out(&f)` 接上 `<<`，`arg` 拼好的句子就能一行一行地写进文件了，跟读的用法是一对。您写大文本的时候不必把整份内容攒在内存里再一次性倒出去，攒一行写一行的路子 `QTextStream` 完全接得住，咱们手里的始终只有眼前的一行。

编码这件事 `QTextStream` 也替咱们管了，咱们没有调任何设置函数，它读写的默认就是 UTF-8，这一点笔者核对的是 Qt 6.9.1 的源码，qtextstream.cpp 里类文档写明了默认编码是 UTF-8，碰到带 BOM 的文件它还能自动认出 UTF-16 和 UTF-32。您想换编码的话，Qt 6 里走的是 `setEncoding(QStringConverter::Utf8)` 这样的写法，参数就是上一篇讲过的那个枚举。

## 二进制按格式写读，魔数和版本号当门牌

二进制文件咱们拿进度记录当例子，格式咱们自己定，四样东西按顺序进了文件，一个 `quint32` 的魔数，一个 `quint16` 的版本号，一个 `QString` 的书名，一个 `double` 的进度：

```cpp
QDataStream out(&f);
out.setVersion(QDataStream::Qt_6_9);
out << kMagic << quint16(1)
    << QStringLiteral("三体 II") << 0.618;
```

`kMagic` 是咱们定的 `0x51464F52`，正好是字母 QFOR 的 ASCII。`setVersion` 定的是序列化格式的版本，也就是 `QDataStream` 往文件里搬每个类型时用的格式代数，写成 `Qt_6_9` 的意思是按 Qt 6.9 那代的格式搬，读的时候也得设成同一代才对得上。读回来就是咱们倒着走一遍的路子：

```cpp
QDataStream in(&f);
in.setVersion(QDataStream::Qt_6_9);
quint32 magic = 0;
quint16 version = 0;
QString title;
double progress = 0.0;
in >> magic >> version >> title >> progress;
```

程序跑完的日志是这样的，咱们一起对一遍：

```text
big-endian head: 51 46 4f 52
read back: magic=51464f52, version=1, title=三体 II, progress=0.618, status=0
```

文件的头四个字节是 `51 46 4f 52`，咱们按顺序念出来正好是 QFOR，这说明 `QDataStream` 默认按大端的字节序写，高位字节都排在前面了。读回来的四样东西全对上了，`status=0` 是 `QDataStream::Status` 里的 `Ok`，一次成功的读写以它为准。魔数和版本号就是文件的门牌，程序下次读到一份来路不明的文件，头一件事就是核对它俩的值，对不上就把文件拒了，别往下解它的内容。

## 字节序错了，它一声也不吭

字节序失配的下场咱们实测给您看了，同样的魔数改用小端写一遍，头四个字节就反过来了：

```text
little-endian head: 52 4f 46 51
read le file as be: magic=524f4651, status=0
```

咱们按大端去读小端的文件，魔数变成了 `524f4651`，完全不对了，可您看 `status` 还是 0，`QDataStream` 没觉得出任何的问题。这就是二进制格式比文本凶的地方，文本读错了顶多乱码，二进制读错了是静悄悄地错，每个字节都被解成了合法的值。所以咱们上一节定的检查在这儿就显出用处了，魔数对不上的时候，程序当场就把它拒收了，这一道检查只有您自己写，`QDataStream` 不会替您把这一关。版本号也是同一类的问题，不同代的格式搬同一个类型时字节排布可能不一样，咱们把版本号作为 `quint16` 写进了文件里，读取方把它核对完了再决定怎么解，跨了 Qt 大版本的记录就有地方可查了。

读文本您走 `QTextStream` 的按行路子，读二进制您守住了魔数、版本号和字节序的话，记录跨年读回来也还是原来的样子。

## 官方文档参考

`QTextStream` 默认编码是 UTF-8、能自动认出 BOM 的说法，笔者对照的是 Qt 6.9.1 源码里 qtextstream.cpp 的类文档。`QDataStream` 默认是大端、字节序失配了不报错的事实，是笔者实测的。下列文档笔者都打开看过：

- [Qt 文档 · QTextStream](https://doc.qt.io/qt-6/qtextstream.html)：readLine、atEnd 与默认编码的说明。
- [Qt 文档 · QDataStream](https://doc.qt.io/qt-6/qdatastream.html)：setVersion 的版本表、setByteOrder 与 Status 枚举。
- [Qt 文档 · QStringConverter](https://doc.qt.io/qt-6/qstringconverter.html)：setEncoding 用的 Encoding 枚举。
