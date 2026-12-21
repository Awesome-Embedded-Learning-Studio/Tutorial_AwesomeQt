---
title: "QRegularExpression 速查"
description: "QRegularExpression 怎么创建、怎么检查有效性、怎么单次和全局匹配、怎么取捕获组、怎么配模式选项，笔者按用法逐个讲。"
classes:
  - QRegularExpression
  - QRegularExpressionMatch
  - QRegularExpressionMatchIterator
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QRegularExpression 速查

QRegularExpression 管的是正则匹配，您给它模式和文本，它回来告诉您命中了没有、命中在哪。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同有效性的检查

创建的时候把模式传给构造函数，模式里的反斜杠您用原始字符串包起来就不用翻倍了：

```cpp
#include <QRegularExpression>

QRegularExpression re(R"(\d+)");
if (!re.isValid())
    qWarning() << re.errorString();  // 模式写坏了，错误文本从这里拿
```

构造函数不挑模式的毛病，括号少了它也照单全收，所以模式来自用户输入的时候，`isValid()` 您构造完就要查一次，坏了的话 `errorString()` 给的是 PCRE2 的错误文本，`patternErrorOffset()` 给的是错在模式里的第几个字符。

## 单次匹配：match

要在一串文本里找模式的命中，您用 `match()`，回来的是 `QRegularExpressionMatch`：

```cpp
QRegularExpressionMatch m = re.match("价格：123元");
if (m.hasMatch())
    qDebug() << m.captured(0);           // "123"
    qDebug() << m.capturedStart(0);      // 起始位置
    qDebug() << m.capturedLength(0);     // 命中的长度
```

`match()` 默认是找到任何位置的命中就算数，您传偏移量作第二个参数就能从中间开始找。您要验证整段文本都合格的话，您就在模式里写上 `^` 和 `$`，两头也就都锚住了。

## 全局匹配：globalMatch

一串文本里有多个命中、您想全拿的话，用的就是 `globalMatch()`，回来的是迭代器：

```cpp
QRegularExpressionMatchIterator it = re.globalMatch("abc123def456");
while (it.hasNext())
    qDebug() << it.next().captured(0);   // "123" 然后 "456"
```

`hasNext()` 告诉您还有没有下一个，`next()` 给您的是下一个 `QRegularExpressionMatch`，迭代器还支持您写成 range-based for，日志里提取时间戳、IP 地址这类多个命中的活都用它。

## 捕获组：按编号取，也按名字取

模式里用圆括号圈起来的部分，您在结果里可以用 `captured(编号)` 取回来，编号 0 装的是整个命中：

```cpp
QRegularExpression dateRe(R"((\d{4})-(\d{2})-(\d{2}))");
QRegularExpressionMatch m = dateRe.match("今天是 2025-03-17");
qDebug() << m.captured(1);               // "2025"
```

组多了记编号麻烦，您就给组起名字，模式写成 `(?<名字>模式)` 的样子，取的时候用名字：

```cpp
QRegularExpression dateRe(R"((?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2}))");
qDebug() << m.captured("year");          // "2025"
```

`hasCaptured("名字")` 告诉您该组有没有参与命中，`captureCount()` 返回组的总数，`namedCaptureGroups()` 返回名字的清单。

## 常用的模式选项

构造函数的第二个参数配的是选项，您常用的有三种，忽略大小写的、点号跨行的、让 `^` 和 `$` 按行算的：

```cpp
QRegularExpression re("hello", QRegularExpression::CaseInsensitiveOption);
qDebug() << re.match("HELLO").hasMatch();  // true
```

几个选项您可以按位或起来一起传。`\w` 要连汉字一起认的话，配的是 `UseUnicodePropertiesOption`，而正则要写注释、忽略空白的话，配的是 `ExtendedPatternSyntaxOption`。

## 另见

- [手册：QRegularExpression](/beginner/01-qtbase/15-regex)，写错的正则为什么不报错、match 找的是包含还是全等、回溯有多贵。
- [文档：QRegularExpression（Qt 6）](https://doc.qt.io/qt-6/qregularexpression.html)，[QRegularExpressionMatch](https://doc.qt.io/qt-6/qregularexpressionmatch.html)，[QRegularExpressionMatchIterator](https://doc.qt.io/qt-6/qregularexpressionmatchiterator.html)。
