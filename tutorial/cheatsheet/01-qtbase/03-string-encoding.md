---
title: "QString 速查"
description: "QString 怎么创建、怎么和 QByteArray 分工、怎么转编码、怎么用 QStringView 和 QStringLiteral，笔者按用法逐个讲。"
classes:
  - QString
  - QByteArray
  - QStringView
  - QStringDecoder
  - QStringEncoder
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QString 速查

QString 是 Qt 里装文字的容器，内部存的是 UTF-16。笔者在本页按用法把它的 API 讲一遍，开头讲的是创建和最常用的操作。往后的依次是三块。头一块是和 QByteArray 的分工，后面跟着的是编码转换，最后讲的是字符串视图和字面量宏。它的表现为什么会这样、哪一步会出岔子，笔者都放在手册页里，本页您只看怎么用。

## 创建和最常用的几个操作

创建您直接给一句字面量，分割、查找、替换和拼接都是一行的事：

```cpp
#include <QString>
#include <QStringList>

QString text = QString::fromUtf8("Hello,Qt,World");
QStringList parts = text.split(',');     // ["Hello", "Qt", "World"]
bool has = text.contains("Qt");
qsizetype pos = text.indexOf("Qt");      // 7
text.replace("Qt", "C++");               // "Hello,C++,World"
QString msg = QString("用户 %1 登录成功").arg("张三");
```

`split` 给您 QStringList，`arg` 帮您把占位符按顺序填进去，`indexOf` 返回的也是 UTF-16 编码单元的下标。多数时候您直接当字符串用就够了。

## 文本归 QString，字节归 QByteArray

要给人看的文字您装进 QString，网络和文件里读出来的原始字节您装进 QByteArray，C 接口要 `const char *` 的时候用 `data()` 或 `constData()` 递过去：

```cpp
QByteArray rawData = socket->readAll();   // 网络来的字节
QString text = QString::fromUtf8(rawData);

QByteArray bytes = text.toUtf8();         // 写出去的字节
file->write(bytes);
```

分不清的时候您问一句手里的内容给谁看，给人看的就是 QString，给机器吃的就是 QByteArray。

## 编码转换：fromUtf8、toUtf8 和 QStringConverter

UTF-8 是您最常用的通道，进和出各备了一个函数：

```cpp
QString text = QString::fromUtf8(utf8Bytes);
QByteArray utf8Bytes = text.toUtf8();
```

其他编码您用 QStringDecoder 和 QStringEncoder，它们都是按名字构造的：

```cpp
#include <QStringDecoder>
#include <QStringEncoder>

QStringDecoder decoder("GBK");
QByteArray gbk = "\xd6\xd0\xce\xc4";
QString text = decoder.isValid() ? decoder(gbk) : QString();

QStringEncoder encoder("GBK");
QByteArray out = encoder(text);
```

`isValid()` 帮您查名字找没找到对应的转换器，您查过了再转，转换就不至于给您空串。

## 只读视图：QStringView

您传参的时候收 QStringView，别人拿 QString、字面量或 char16_t 数组都能喂给您，中间连一份复制都不用您做：

```cpp
#include <QStringView>

qsizetype countSpaces(QStringView sv) { return sv.count(' '); }

QString text = u"Hello, Qt 6!";
qsizetype n = countSpaces(text);        // 2
n = countSpaces(u"String literal");     // 1
```

视图拥有的不是数据，您别把指向临时 QString 的视图传出函数，函数返回值给 QString 值类型就稳了。

## 字面量宏：QStringLiteral

代码里写死的字符串，您套上 QStringLiteral，UTF-16 的数据在编译期就定好了，运行时就省了转换这一步：

```cpp
QString title = QStringLiteral("设置");
```

它收的只有字面量，您塞个变量进去是编不过的。偶尔用一次的开销您察觉不到，热路径上反复构造的时候才值得套。

## 数字转文字：QString::number 和 toDouble

```cpp
QString s = QString::number(3.14, 'f', 2);            // "3.14"
QString pi = QString::number(3.1415926535, 'f', 10);  // "3.1415926535"
double v = s.toDouble();                              // 3.14
```

浮点数的默认精度是 6 位，您要几位就显式写几位。反向转换您用 `toInt()` 和 `toDouble()`，转换失败它们给您 0 或 false。

## 另见

- [手册：QString：字面量编码、字符串视图和编码转换](/beginner/01-qtbase/03-string-encoding)，UTF-16 存储和编码转换会出岔子的几处地方。
- [文档：QString（Qt 6）](https://doc.qt.io/qt-6/qstring.html)，[QByteArray](https://doc.qt.io/qt-6/qbytearray.html)，[QStringView](https://doc.qt.io/qt-6/qstringview.html)，[QStringDecoder](https://doc.qt.io/qt-6/qstringdecoder.html)。
