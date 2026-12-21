---
title: "QJsonDocument 与 QXmlStreamReader：解析失败、缺键和写入的几处细节"
description: "解析失败后读到的是空数据，读一次不存在的键会把它插进对象，整数在 Qt 6 里按 qint64 存，XML 的缩进会以 Characters 到达，转义和格式化是写入器的事。行为对照 Qt 6.9.1 源码。"
classes:
  - QJsonDocument
  - QJsonObject
  - QJsonArray
  - QJsonValue
  - QJsonParseError
  - QXmlStreamReader
  - QXmlStreamWriter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QJsonDocument 与 QXmlStreamReader：解析失败、缺键和写入的几处细节

JSON 一侧的事归 `QJsonDocument` 管，它把整份文本解析成 `QJsonObject` 和 `QJsonArray` 拼起来的一棵树，您改完了再让它序列化回去。XML 一侧的活儿是 `QXmlStreamReader` 和 `QXmlStreamWriter`，两边都是流着走的，内存不随文件的大小涨。咱们在本页把解析失败、缺键、数字、键序和转义的来龙去脉顺着走一遍，每处都对着 Qt 6.9.1 的源码说清它为什么是这样。

JSON 的入口是 `fromJson()`，XML 的入口是 `readNext()`，两段骨架您摆在眼前就够了：

```cpp
#include <QJsonDocument>
#include <QJsonParseError>
#include <QJsonObject>
#include <QXmlStreamReader>

QJsonParseError jsonErr;
QJsonDocument doc = QJsonDocument::fromJson(jsonBytes, &jsonErr);
if (jsonErr.error != QJsonParseError::NoError)
    qWarning() << jsonErr.errorString() << "at byte" << jsonErr.offset;

QXmlStreamReader reader(xmlText);
while (!reader.atEnd() && !reader.hasError())
    if (reader.readNext() == QXmlStreamReader::StartElement)
        qDebug() << reader.name();
```

## 解析失败之后，读到的全是空数据

服务端返回了被截断的 JSON，您没查错误就往下取值，程序是不崩的，可是您拿到的数据全空了。解析失败的时候 `fromJson()` 返回的是 null 文档（`qjsondocument.cpp:266–280`），您接着调的 `object()` 拿到空对象，`toString()` 给您的也一律是空字符串，错误就一路静音到了底。所以每次解析您都把 `QJsonParseError` 的指针带上，报错文本和出错的字节位置它都给：

```text
错误: "unterminated object"
位置: 15
问题 JSON: "{\"name\": \"test\""
```

这是配套工程真跑出来的一段。`offset` 记的是出错处离开头的字节数，它是按 UTF-8 数的（`qjsondocument.h:87–89`），文本里有中文的时候它不是字符位置，您按字节去定位才对得上。

## 读一次不存在的键，它就住进了对象里

您拿 `obj["missing"]` 去读一个没有的键，拿回的是 `QJsonValue::Undefined`（`qjsonobject.cpp:312–322`），`toString()` 给您的会是空串。真正的麻烦在另一头：只要您的 `obj` 不是 const，`operator[]` 在读的同时把键插了进去，插进去的值是 undefined（`qjsonobject.cpp:393–406`）。入门工程里有一段正好让这个连锁现了形：

```text
直接访问不存在的键: ""
键存在
```

咱们没有谁给 missing 赋过值，`contains("missing")` 却返回了真，因为读取的动作本身就已经把它插了进去。判断有没有您用 `contains()`，取值您用带默认值的 `value(key, default)`，您要拿引用写值的时候才轮到 `operator[]`。插错的键您可以用 `remove()` 收拾掉。

## 整数不再半路折成 double

有一种流传很广的说法，说 JSON 的数字都按 double 存，超过 2 的 53 次方的整数会丢精度。Qt 6 的解析器不是这么干的：装得进 qlonglong 的整数字面量它直接按整数存（`qjsonparser.cpp:686–691`），放不下的时候它才退回 double（`qjsonparser.cpp:695–705`），所以 64 位范围内的整数取出来是准的。取值您用 `toInteger()`，它返回的是 qint64（`qjsonvalue.cpp:719–738`）。

分类型的时候有个容易看走眼的地方：`type()` 对整数和浮点报的都是 Double（`qjsonvalue.cpp:30–46`、`qjsonvalue.cpp:1022–1025`），`isDouble()` 分不出您手里是不是整数。入门工程把七种类型的值挨个过了一遍，`"number": 42` 报的类型就是 Double。写入端还有个看得见的现象，咱们赋的是 60.0，`toJson()` 打出来的却是 60，这个折叠发生在序列化的路上，咱们没有追到具体哪一行，所以只把现象放在这里给您。

## 键是排着序存进去的

您按 name、version、debug 的顺序往对象里塞，`toJson()` 打出来的顺序却是 debug、name、version。Qt 6 的 `QJsonObject` 底下是按键排序的容器，找插入点用的是二分（`qjsonobject.cpp:262–276`），新键落进排序后的位置（`qjsonobject.cpp:393–406`）。所以键序不保证和您写进去的一致，靠顺序取值的代码要改成按键名取。真需要顺序的话，您自己拿一个键名列表跟着数据走。

## 缩进和换行会以 Characters 的身份到达

XML 排了版，元素之间夹的全是换行和空格，它们到了 `QXmlStreamReader` 这里全是 Characters 事件，`text()` 原样带给您。过滤的办法有两个。头一个办法是 `readElementText()` 上的，它把一个元素的文本拼好交给您（`qxmlstream.cpp:2194–2227`）。剩下的空白您交给 `isWhitespace()` 去认，缩进和换行在它的眼里都是空白（`qxmlstream.cpp:2753–2756`）。

`readElementText()` 有个脾气您要知道，它的默认模式是 ErrorOnUnexpectedElement，元素里混进了子元素就报 `UnexpectedElementError`（`qxmlstream.cpp:2222`）。文本和子元素混排的 XML，您给它换 `IncludeChildElements`，子元素的文本会被并进来，标签本身就被丢掉了。

## name() 给的是剥掉前缀的本地名

文档带命名空间的时候，您拿 `reader.name() == "catalog"` 去匹配照样能中，因为 `name()` 返回的是本地名，前缀已经被剥掉了（`qxmlstream.cpp:2291–2295`）。带前缀的完整名字在 `qualifiedName()` 里（`qxmlstream.cpp:2320–2324`），命名空间的完整 URI 在 `namespaceUri()` 里（`qxmlstream.cpp:2302–2306`）。进阶工程的根元素带着 bk 前缀，解析日志里 name 和 URI 是分开给的：

```text
"" < "catalog [ns: http://example.com/books] version=\"1.0\" language=\"zh-CN\"" >
```

两个不同的命名空间都有同一个本地名时，光靠 `name()` 匹配就会认错了人，这时您拿 `namespaceUri()` 和 `name()` 组起来判。源码的类文档也提醒过，对符合命名空间规范的文档，`qualifiedName()` 是应该少用的，前缀改个名就断了（`qxmlstream.cpp:372–384`）。

## 转义是写入器替您做的

您往 `writeTextElement()` 里递一段含 `<`、`&`、引号的文本，写出去的文件里它们已经是 `&lt;`、`&amp;`、`&quot;`（`qxmlstream.cpp:2994–3070`），属性值里的制表符和换行也会折成字符引用（`qxmlstream.cpp:3408`）。进阶工程的 description 带了尖括号和 `&`，写出来是转义过的，读回来的又是原文：

```text
写入: "…包括 &lt;信号与槽&gt;、&amp;事件系统&amp; 等"
读回: "…包括 <信号与槽>、&事件系统& 等"
```

控制字符它不替您善后，您把 `\v` 和 `\f` 写进去的话，写入器会被标成错误的状态（`qxmlstream.cpp:3060–3061`），`hasError()` 会告诉您（`qxmlstream.cpp:3383–3386`）。

## 自动格式化默认是关的

`QXmlStreamWriter` 出厂的时候是不缩进的，整份 XML 挤成了一行，`setAutoFormatting(true)` 您得自己写（`qxmlstream.cpp:3330–3335`）。缩进的宽度默认是 4 空格，您要改宽度就调 `setAutoFormattingIndent()`，传负数的时候它就用 Tab（`qxmlstream.cpp:3352–3365`）。`toJson()` 那边对应的是格式参数，Indented 是带着缩进的，您给人看就用它。Compact 去掉了空白，您走网络就用它（`qjsondocument.h:60–62`）。

## 出错之后，循环别再往下走

`readNext()` 遇到格式错误的时候返回的是 Invalid，详情在 `error()` 和 `errorString()` 的返回值里，行号和列号也是现成的（`qxmlstream.cpp:691–711`）。所以循环条件您写成 `!atEnd() && !hasError()`，错误一旦发生您就停下来报告，接着读下去拿到的就只会是垃圾。进阶工程喂了坏 XML，报错是这样的：

```text
错误 1: "Opening and ending tag mismatch." 位置: 行 1 列 28
错误 2: "Expected ''' or '\"', but got '[a-zA-Z]'."
错误 3: "Premature end of document."
```

## 跑一跑配套的工程

入门工程把 JSON 和 XML 的解析、构建、报错各演了一遍，本文贴的输出都出自它的运行，您跑一遍就能对上：

```bash
cmake -S src/examples/beginner/01-qtbase/16-json-xml-beginner -B build/16-json-xml-beginner
cmake --build build/16-json-xml-beginner
./build/16-json-xml-beginner/16_json_xml_beginner
```

它跑的时候会在当前目录写 config.json 和 catalog.xml，演示完了它自己删掉。终端里打出来的有九段演示，您把本文贴的输出对着找，从 JSON 解析一路排到了 JSON 转 XML。

进阶工程演的是格式对比和 CBOR，咱们也跑过一遍：

```bash
cmake -S src/examples/advanced/01-qtbase/16-json-xml-advanced -B build/16-json-xml-advanced
cmake --build build/16-json-xml-advanced
./build/16-json-xml-advanced/16-json-xml-advanced
```

同一份数据在咱们这次的运行里，Indented 的输出是 955 字节，Compact 的输出是 616 字节，换了 CBOR 二进制就只剩 513 字节。后面它拿 100 字节的原始二进制做了对比，CBOR 装原始的二进制不用转码，JSON 走 Base64 要多花三成的字节数。数据是编进工程里的，您机器上打出来的数应该和咱们的一样，数字变了就说明工程被改过了。

## 另见

- [速查：QJsonDocument 与 QXmlStreamReader](/cheatsheet/01-qtbase/16-json-xml)，解析、构建、安全取值和 XML 读写的速查卡。
- [手册：QVariant](/beginner/01-qtbase/05-variant-type)，`QJsonValue::toVariant()` 背后的转换规则。
- [手册：文件与 IO](/beginner/01-qtbase/08-file-io)，从文件读出字节再交给解析器。
- [教程：用 JSON 保存阅读进度，遇到旧字段和坏数据时怎样恢复](/gui/09-documents-and-files/06-save-progress-as-json)，JSON 存档的容错写法。
- [教程：从一份很长的 XML 目录里逐项提取书签](/gui/09-documents-and-files/07-extract-bookmarks-from-xml)，流式读 XML 的完整例子。
- [源码分析：JSON 解析与 CBOR 内核源码拆解](/expert/01-qtbase/16-json-parser-expert)，解析器和 CBOR 存储的内部实现。
- [文档：QJsonDocument（Qt 6）](https://doc.qt.io/qt-6/qjsondocument.html)，[QJsonObject](https://doc.qt.io/qt-6/qjsonobject.html)，[QJsonValue](https://doc.qt.io/qt-6/qjsonvalue.html)，[QJsonParseError](https://doc.qt.io/qt-6/qjsonparseerror.html)，[QXmlStreamReader](https://doc.qt.io/qt-6/qxmlstreamreader.html)，[QXmlStreamWriter](https://doc.qt.io/qt-6/qxmlstreamwriter.html)，[QCborValue](https://doc.qt.io/qt-6/qcborvalue.html)。
