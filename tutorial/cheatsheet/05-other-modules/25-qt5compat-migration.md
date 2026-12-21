---
title: "Core5Compat 速查"
description: "Core5Compat 模块怎么接入工程，QRegExp、QTextCodec、QLinkedList 各换到哪个新类、新写法长什么样，笔者按用法逐个讲。"
classes:
  - QRegExp
  - QRegularExpression
  - QTextCodec
  - QStringEncoder
  - QStringDecoder
  - QLinkedList
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# Core5Compat 速查

Core5Compat 是装着 Qt 5 旧类的兼容模块，您链接它，自己的旧代码就能在 Qt 6 下编译。笔者在本页按用法把接入和迁移的新写法讲一遍，行为和机制是归手册页讲的，本页您只看怎么写。

## 接入模块，正则换 QRegularExpression

接入只要 CMake 里的两行，您加一处 `find_package`，而链接列表里链上 Core5Compat：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core Core5Compat)
target_link_libraries(myapp PRIVATE Qt6::Core Qt6::Core5Compat)
```

您写正则的新代码，用的是 `match()` 加 `hasMatch()`，捕获组是从 `captured()` 里取出来的：

```cpp
#include <QRegularExpression>

QRegularExpression re("(\\d+)\\.(\\d+)");
QRegularExpressionMatch m = re.match("version 3.14");
if (m.hasMatch())
    QString version = m.captured(0);   // "3.14"
```

这里的 `captured(0)` 是整个匹配，从 `captured(1)` 起是各个捕获组的，编号和旧 `cap()` 是一样的。要匹配位置的话，您再加一句 `m.capturedStart(0)`。

## 找出全部匹配，用 globalMatch

您要一段文字里的所有匹配，`globalMatch()` 返回的是一个迭代器，您 `next()` 一路取到 `hasNext()` 为假：

```cpp
QRegularExpression re("\\b\\w+\\b");
QStringList words;
auto it = re.globalMatch(text);
while (it.hasNext())
    words << it.next().captured(0);
```

推进位置、防死循环的事，迭代器都替您做了。

## 编码转换，QStringEncoder 和 QStringDecoder

QString 到 QByteArray 的转换用 QStringEncoder，反方向用的是 QStringDecoder，您构造的时候给编码：

```cpp
#include <QStringConverter>

QStringEncoder encoder(QStringConverter::Utf8);
QByteArray bytes = encoder.encode(text);

QStringDecoder decoder(QStringConverter::Utf8);
QString back = decoder.decode(bytes);
```

内置的编码枚举只有 UTF-8、UTF-16、UTF-32 各字节序，Latin1 和 System 也在它的里面。GBK 之类的编码不走枚举，您把名字直接传给构造函数，`QStringDecoder decoder("GBK")`，构建带 ICU 的 Qt 才有效，您用以前查一下 `isValid()`。

## 旧链表换 std::list

`QLinkedList<T>` 您继续用，代码是不用改的，迁移的话对应 std::list，两头都是双向的链表：

```cpp
#include <list>

std::list<int> values;
values.push_back(1);
for (int v : values)
    qDebug() << v;
```

遍历写法换成了范围 for，`QLinkedListIterator` 您就不用了。

## 另见

- [手册：Qt5Compat](/beginner/05-other-modules/25-qt5compat-migration)，旧 API 为什么能编过、GBK 在 QStringConverter 上为什么查不到、分三步退掉模块。
- [文档：QRegExp（Qt 6）](https://doc.qt.io/qt-6/qregexp.html)，[QRegularExpression（Qt 6）](https://doc.qt.io/qt-6/qregularexpression.html)，[QStringConverter（Qt 6）](https://doc.qt.io/qt-6/qstringconverter.html)。
