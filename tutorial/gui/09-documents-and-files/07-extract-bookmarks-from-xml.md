---
title: "从一份很长的 XML 目录里逐项提取书签"
description: "咱们用 QXmlStreamReader 沿着文件流往前读，书签一条条落进口袋，遇到没闭合的标签和非法字符也能把位置报出来。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 从一份很长的 XML 目录里逐项提取书签

上一篇的进度文件是咱们自己写自己读的，格式长什么样由咱们说了算。这一篇要读的文件不是咱们写的：不少电子书把目录存成 XML，书签散在几百上千个 `<bookmark>` 标签的缝隙里，文件的体积可能有几十 MB。咱们要解决的问题有两个，一个是内存上的，整份文档用 `QDomDocument` 一口气载进内存再慢慢找的做法，对一本目录书来说太奢侈了，咱们要用 `QXmlStreamReader` 沿着文件流往前走，读到一枚书签就把它的内容收进口袋。另一个是出错上的，目录文件是别人给的，没闭合的标签、混进来的非法字符都会遇到，咱们得能把错在第几行第几列报出来。您带着本卷第 5 篇按行读大文本的经验过来就够了，`QXmlStreamReader` 接的也是同一个 `QIODevice`。您读完之后，手里就有了咱们写好的小程序，它把一份完好的目录读得干干净净，遇到坏文件的时候咱们就停下来报错，行号和列号都在输出里等您核对。

## 解析器怎么用

`QXmlStreamReader` 的用法，是您不停调 `readNext()`，它在文件流上往前爬了一小步，每一步返回的是一枚令牌（token），告诉您刚遇到的是什么，开始标签、结束标签、文字和注释里的每一种，都有各自的令牌类型等着您认。咱们关心的只有两个令牌，`StartElement` 是一枚书签的开头，`EndElement` 是它的收尾，别的路过就行。演示工程咱们叫它 extract-bookmarks-xml，解析函数咱们是这样写的：

```cpp
void parseBookmarks(const QString& path)
{
    const QString name = path.section(QLatin1Char('/'), -1);
    QFile file(path);
    if (!file.open(QIODevice::ReadOnly | QIODevice::Text)) {
        std::fprintf(stderr, "%s: 打不开，%s\n", qPrintable(name),
                     qPrintable(file.errorString()));
        return;
    }
    QXmlStreamReader reader(&file);
    int count = 0;
    while (!reader.atEnd() && !reader.hasError()) {
        const QXmlStreamReader::TokenType type = reader.readNext();
        if (type == QXmlStreamReader::StartElement
            && reader.name() == QStringLiteral("bookmark")) {
            ++count;
            const QString page = reader.attributes()
                                     .value(QStringLiteral("page"))
                                     .toString();
            if (!page.isEmpty()) {
                std::fprintf(stderr, "书签 %d：第 %s 页\n", count, qPrintable(page));
            }
        } else if (type == QXmlStreamReader::StartElement
                   && reader.name() == QStringLiteral("title")) {
            const QString title = reader.readElementText();
            std::fprintf(stderr, "书签 %d：%s\n", count, qPrintable(title));
        }
    }
    if (reader.hasError()) {
        std::fprintf(stderr, "%s: 解析停在第 %lld 行第 %lld 列，%s\n",
                     qPrintable(name),
                     static_cast<long long>(reader.lineNumber()),
                     static_cast<long long>(reader.columnNumber()),
                     qPrintable(reader.errorString()));
    } else {
        std::fprintf(stderr, "%s: %d 个书签全部读完\n", qPrintable(name), count);
    }
}
```

内存上省的就是这个结构，`reader` 拿着的是文件的引用，咱们走到哪儿它就读到哪儿，整份文档从来不会同时待在咱们的内存里。几百 MB 的目录文件，咱们的内存开销是读到的缓冲区加上已经收下的书签，不随文件的体积涨，这正是逐项读法换来的。`readElementText()` 值得您多看一眼，它把 `<title>` 到 `</title>` 之间的文字一次取走，遇到嵌套的标签它还会报错，所以它只能用在咱们知道里头是纯文字的地方。

## 三份样例文件和它们的下场

实验的样例咱们直接在正文里给出，您照着建三个文件。完好的 catalog.xml 长这样：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<catalog>
  <outline name="第一回">
    <bookmark page="1"><title>宴桃园豪杰三结义</title></bookmark>
    <bookmark page="128"><title>定三分隆中决策</title></bookmark>
  </outline>
  <outline name="附录">
    <bookmark page="940"><title>三国大事年表</title></bookmark>
  </outline>
</catalog>
```

坏的两份咱们也备好了。一份咱们叫它 unclosed.xml，写到一半程序崩了，末尾的闭合标签没有写上去：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<catalog>
  <outline name="第一回">
    <bookmark page="1"><title>宴桃园豪杰三结义</title></bookmark>
```

另一份咱们叫它 bad-char.xml，它跟上面的完好文件只有一处差别，结尾的 `</catalog>` 前混进了一个值为 0x01 的控制字节。控制字符在书上是印不出来的，代码块里您也看不见它，所以坏文件的生成咱们不用编辑器慢慢改，一条 `printf` 命令就直接生成了：

```bash
printf '<?xml version="1.0" encoding="UTF-8"?>\n<catalog><bookmark page="1"><title>宴桃园豪杰三结义</title></bookmark>\x01</catalog>\n' > bad-char.xml
```

`printf` 把格式串里的 `\x01` 换成了真正的 0x01 字节。您拿 `xxd bad-char.xml` 看一眼，就能在 `</bookmark>` 的后头找到那个字节，这样建出来的文件跟笔者机器上跑的是同一份了。

咱们把三份文件逐个交给 `parseBookmarks`，机器上的输出是这样：

```text
书签 1：第 1 页
书签 1：宴桃园豪杰三结义
书签 2：第 128 页
书签 2：定三分隆中决策
书签 3：第 940 页
书签 3：三国大事年表
catalog.xml: 3 个书签全部读完
书签 1：第 1 页
书签 1：宴桃园豪杰三结义
unclosed.xml: 解析停在第 5 行第 0 列，Premature end of document.
书签 1：第 1 页
书签 1：宴桃园豪杰三结义
bad-char.xml: 解析停在第 2 行第 63 列，Unexpected ''.
```

咱们带您读出三条门道。完好的一份一路读到头，三枚书签都收进了口袋。没闭合的一份呢，解析器把能读的书签读完才停，`Premature end of document.` 说的就是文件在它还需要更多内容的时候结束了，行号 5 指向的正是文件结尾。非法字符的一份呢，报错文字里的引号中间是空的，因为 \x01 在终端上是显示不出来的，列号 63 把出错的位置指给了咱们。您在自己的程序里拿到这样的错误信息，做法跟上一篇的 JSON 是一样的，咱们把 `errorString()` 和行号列号原样报给用户，能导入的书签照收不误，坏掉的部分如实说，别拿一份坏掉的内容堵死整个用户。`lineNumber()` 和 `columnNumber()` 是解析器随走的计数，出错的那一刻解析器停在了哪里，它们报的就是哪里，您拿别的坏文件试出来的数会跟咱们的不一样。

## 官方文档参考

行为笔者按 Qt 6.9.1 的文档与源码核对过，代码笔者在 Qt 6.12.0（Linux）上编译并运行过。下列文档笔者都打开看过：

- [Qt 文档 · QXmlStreamReader](https://doc.qt.io/qt-6/qxmlstreamreader.html)：令牌驱动的读法、`readElementText` 的嵌套报错与错误报告函数。
- [Qt 文档 · QDomDocument](https://doc.qt.io/qt-6/qdomdocument.html)：整份载入的树式解析，跟咱们这篇的流式读法互为对照。
