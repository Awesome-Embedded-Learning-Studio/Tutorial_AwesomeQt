---
title: "QJsonDocument 与 QXmlStreamReader 速查"
description: "JSON 怎么解析、怎么带错误检查、怎么安全取值，XML 怎么流式读、怎么流式写，笔者按用法逐个讲。"
classes:
  - QJsonDocument
  - QJsonObject
  - QJsonArray
  - QJsonValue
  - QXmlStreamReader
  - QXmlStreamWriter
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QJsonDocument 与 QXmlStreamReader 速查

JSON 的解析和生成走 `QJsonDocument`，XML 的读写走 `QXmlStreamReader` 和 `QXmlStreamWriter`，咱们在本页按用法把常用的 API 过一遍。背后的机制和容易出事的地方归手册页管，本页您只看怎么用。

## 解析 JSON，连同错误检查

`fromJson` 吃的是 UTF-8 编码的 QByteArray，您手里是 QString 的话，拿 `toUtf8()` 转成了再递：

```cpp
#include <QJsonDocument>
#include <QJsonParseError>
#include <QJsonObject>

QJsonParseError err;
QJsonDocument doc = QJsonDocument::fromJson(jsonBytes.toUtf8(), &err);
if (err.error != QJsonParseError::NoError) {
    qWarning() << err.errorString() << "at byte" << err.offset;
    return;
}
QJsonObject root = doc.object();
```

错误检查您别省，解析失败的时候文档是 null 的，`object()` 给您的就是空对象，而您全程收不到一句报错。`err.offset` 是出错的字节位置，带中文的文本里您按它定位时要按字节算。

## 构建和序列化

构建就是您把 `QJsonObject` 和 `QJsonArray` 一层层拼起来的过程，装进文档了再转成字节：

```cpp
QJsonObject app;
app["name"] = "MyApp";
QJsonArray features;
features.append("network");
features.append("database");
app["features"] = features;

QJsonDocument doc(app);
file.write(doc.toJson(QJsonDocument::Compact));
```

`Indented` 是带缩进换行的，您给人看和存配置就用它。`Compact` 去掉了空白，您走网络和打日志就用它。输出的键序是排过序的，和您插入的顺序未必一样，靠顺序取值的代码要改成按键名取。

## 带默认值的安全取值

读可能没有的键，您用 `value()` 带上默认值：

```cpp
QString name = root.value("name").toString("未命名");
int port = root.value("port").toInt(5432);
qint64 big = root.value("big").toInteger();  // Qt 6.0 起有
if (root.contains("debug") && root.value("debug").isBool())
    qDebug() << root.value("debug").toBool();
```

缺的键在 `value()` 那里返回的是 Undefined，`toString()` 给您的会是空串，而您收不到任何报错。64 位范围内的整数 `toInteger()` 取出来是准的。判断存在您用 `contains()`，别拿非 const 的 `operator[]` 去摸没有的键，因为读取的动作本身就会把键插进对象里。

## 遍历数组和对象

数组您拿范围 for 走，对象您拿键值对走：

```cpp
for (const QJsonValue &v : root["users"].toArray()) {
    QJsonObject u = v.toObject();
    qDebug() << u.value("name").toString();
}

for (auto it = root.begin(); it != root.end(); ++it)
    qDebug() << it.key() << it.value();
```

## 用 QXmlStreamReader 读 XML

`readNext()` 您每调一次它就推进一步，您看到 `StartElement` 了就处理，属性在 `attributes()` 的返回值里：

```cpp
#include <QXmlStreamReader>
#include <QFile>

QFile file("catalog.xml");
file.open(QIODevice::ReadOnly);
QXmlStreamReader reader(&file);  // 递 QString 也行

while (!reader.atEnd() && !reader.hasError()) {
    if (reader.readNext() == QXmlStreamReader::StartElement
        && reader.name() == QLatin1String("book"))
        qDebug() << reader.attributes().value("id");
}
if (reader.hasError())
    qWarning() << reader.errorString() << "line" << reader.lineNumber();
```

元素的文本您拿 `readElementText()` 取，元素里混着子元素的时候给它换 `IncludeChildElements`。排版过的 XML 会送来一堆空白的 Characters，空白的部分 `isWhitespace()` 能滤掉。`name()` 给的是剥掉前缀的本地名，带命名空间的时候您拿 `namespaceUri()` 组合着判。

## 用 QXmlStreamWriter 写 XML

您按结构的顺序调 `writeStartElement`、`writeAttribute`、`writeTextElement`、`writeEndElement`：

```cpp
QXmlStreamWriter writer(&file);
writer.setAutoFormatting(true);
writer.writeStartDocument();
writer.writeStartElement("catalog");
writer.writeAttribute("version", "1.0");
writer.writeTextElement("title", "Qt 入门");
writer.writeEndElement();
writer.writeEndDocument();
```

`<`、`&`、引号它替您转义，您只管递原文。`autoFormatting` 默认是关的，开了缩进默认是 4 空格，改宽度的事归 `setAutoFormattingIndent()` 管。

## 常用 API 速览

| 需求 | API |
| --- | --- |
| 从字节解析 JSON | `QJsonDocument::fromJson(data, &err)` |
| 取根对象或根数组 | `doc.object()` / `doc.array()` |
| 带默认值取字段 | `obj.value(key).toString(def)` |
| 取 64 位整数 | `value.toInteger()` |
| 转成字节 | `doc.toJson(QJsonDocument::Compact)` |
| XML 推进一步 | `reader.readNext()` |
| 读元素文本 | `reader.readElementText()` |
| XML 报错详情 | `reader.errorString()`、`reader.lineNumber()` |
| 写元素和属性 | `writer.writeTextElement(name, text)` |
| 开缩进 | `writer.setAutoFormatting(true)` |

## 另见

- [手册：QJsonDocument 与 QXmlStreamReader](/beginner/01-qtbase/16-json-xml)，解析失败、缺键、键序和转义的机制。
- [文档：QJsonDocument（Qt 6）](https://doc.qt.io/qt-6/qjsondocument.html)，[QJsonObject](https://doc.qt.io/qt-6/qjsonobject.html)，[QXmlStreamReader](https://doc.qt.io/qt-6/qxmlstreamreader.html)，[QXmlStreamWriter](https://doc.qt.io/qt-6/qxmlstreamwriter.html)。
