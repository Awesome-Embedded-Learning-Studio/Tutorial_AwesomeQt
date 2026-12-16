---
title: "同一个日期、一笔金额在不同地区的写法与解析"
description: "咱们用 QLocale 把同一个日期和一笔金额按地区打印成三种样子，再让同一份文本交到不同地区的解析器手里，看哪些解析得动、哪些当场失败。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 同一个日期、一笔金额在不同地区的写法与解析

您手上的设置窗口已经会把已应用的字号存进 `QSettings` 了，不过字号是个纯数字，它不挑地区，日期和金额可不一样了，它们跟着用户的地区走。咱们把日历翻到 3 月 8 日那天，看到的写法已经有两副面孔了，中文的界面写它作“2026年3月8日”，德语的界面写它作“8. März 2026”，这是短一点的日常写法，下面实测的长格式还会多出星期几来。再看同一笔 1234567.89 的钱，德语用户每天看见的写法里点号做分组、逗号做小数点，跟咱们习惯的正相反。咱们现在就拿 `QLocale` 把它们逐一打印出来，把同一份文本交到不同地区的解析器手里，看看它们哪些解析得动、哪些当场失败了，随后咱们再立一条存数据的判据。您读完之后，界面上的日期和金额能按用户的地区显示，解析用户输入时您也知道失败长什么样。

## 一个地区对象管一套写法

咱们从创建地区对象看起。`QLocale` 是 Qt 里的地区类，一个对象对应一套语言加地区的习惯，咱们构造它时给个名字就行，比如 `QLocale(QLocale::Chinese, QLocale::China)` 这样的写法，或者咱们直接给 `QLocale("de_DE")`。不带参数的构造函数拿到的是默认地区，文档写明了默认地区在程序启动时取自系统的地区设置，咱们也可以用 `QLocale::setDefault()` 把它改掉。咱们写个小程序，把同一个日期和同一笔金额交给三个地区打印：

```cpp
const QDate day(2026, 3, 8);
const QStringList locales = {QStringLiteral("zh_CN"), QStringLiteral("de_DE"), QStringLiteral("en_US")};

for (const QString& name : locales) {
    QLocale loc(name);
    out << name << " long: " << loc.toString(day, QLocale::LongFormat)
        << " | number: " << loc.toString(1234567.89, 'f', 2)
        << " | currency: " << loc.toCurrencyString(1234567.89) << "\n";
}
```

笔者在 Qt 6.12.0（Linux）上编译运行过本篇的全部片段，打印出来的三行笔者原样贴在下面：

```text
zh_CN long: 2026年3月8日星期日 | number: 1,234,567.89 | currency: ¥1,234,567.89
de_DE long: Sonntag, 8. März 2026 | number: 1.234.567,89 | currency: 1.234.567,89 €
en_US long: Sunday, March 8, 2026 | number: 1,234,567.89 | currency: $1,234,567.89
```

咱们把三行对在一起看，能对上的东西不少。日期的长格式各自带着星期和月份的名字，这是译文替不了的，您要是靠自己手拼“星期日”这样的字眼，就得把星期的名字再翻一遍译文。数字的分组符和小数点恰好分成两派，中文和英文的写法用逗号分组、点号做小数点，德语的写法正好反过来，咱们在 `1.234.567,89` 里看见的那些点号可不做小数点，做的是千位分组。`toCurrencyString` 再把货币符号连同它的位置习惯一起带上，人民币符号站在数的前面，欧元符号站在数的后面。Qt 的地区数据取自 Unicode 组织的 CLDR（Common Locale Data Repository，通用地区数据仓库），文档写明了它跟随各地常见的书写习惯，官方标准的细节它没有跟，咱们照着打印结果用就好。分组的细节随 Qt 带的数据版本走，您跑出来的分隔符样式可能跟笔者这里的略有出入，不过三个地区各有自己一套写法这一点是稳的。笔者顺带交代一个字符的事，咱们输出里 € 前面那个空格是不换行空格，它的码点是 U+00A0，笔者实跑时拿 QChar::unicode() 打过它（UTF-8 里编成 C2 A0 两个字节），程序实际打出来的就是它，笔者按原样贴在这里了。

## 同一份文本，交到不同地区手里

显示只是问题的一半，另一半落在了解析上。用户会在输入框里敲数的，敲出来的文本咱们得换回数字，所以咱们就把一份德语习惯的 `1.234,5` 交给德语和中文两个解析器：

```cpp
const QString germanNumber = QStringLiteral("1.234,5");
bool ok1 = false;
const double deValue = QLocale(QLocale::German).toDouble(germanNumber, &ok1);
bool ok2 = false;
const double cnValue = QLocale(QLocale::Chinese, QLocale::China).toDouble(germanNumber, &ok2);
out << "parse " << germanNumber << " de: " << ok1 << " " << deValue
    << " zh_CN: " << ok2 << " " << cnValue << "\n";
```

咱们把输出接在下面：

```text
parse 1.234,5 de: 1 1234.5 zh_CN: 0 0
```

德语地区把它读成了 1234.5，中文地区解析失败了，布尔值给了 0，数值跟着也是 0 了。失败的样子咱们要记牢，`toDouble` 这样的函数既不抛异常，也不给咱们报错，它把 `ok` 指针指向的布尔值设成 false 就回来了，咱们不检查这个布尔值的话，拿到的就是一个看起来合法、实际是 0 的数。您想亲眼验证的话，拿自己界面的输入框敲一个带逗号的数进去，失败当场您就能看见。

日期这边还有一层值得咱们停下来看。咱们把 `08.03.2026` 配上显式的格式串 `dd.MM.yyyy` 交给两个地区：

```cpp
const QString shortDate = QStringLiteral("08.03.2026");
const QDate fromDe = QLocale(QLocale::German).toDate(shortDate, QStringLiteral("dd.MM.yyyy"));
const QDate fromCn = QLocale(QLocale::Chinese).toDate(shortDate, QStringLiteral("dd.MM.yyyy"));
out << "toDate " << shortDate << " de: " << fromDe.toString(Qt::ISODate)
    << " zh: " << (fromCn.isValid() ? fromCn.toString(Qt::ISODate) : QStringLiteral("invalid")) << "\n";
```

```text
toDate 08.03.2026 de: 2026-03-08 zh: 2026-03-08
```

两个地区都解析成功了，因为咱们给的格式串里全是数字占位符，而数字的读法在地区之间没有分歧。真正的分歧藏在各地区自己的默认格式里，`dateFormat(QLocale::ShortFormat)` 在德语地区给的是 `dd.MM.yyyy` 的样子，在别的地区可能给年在前月在内的另一种排法，咱们拿用户没见过的排法去显示，用户就读不懂了。所以日期解析咱们要么配上自己写死的显式格式串，要么用地区的 `dateFormat()` 取出来的格式，别把一处的默认格式拿到另一处去硬配。

## 存数据的判据

显示的事咱们已经办妥了，存储的事是另一回事，所以判据咱们现在立起来。凡是存进 `QSettings`、写进文件、发上网络的数值，咱们一律存数字本身，或者 ISO 8601 那样的标准文本（写成 `2026-03-08` 的样子），等显示的那一刻才用当前地区的 `QLocale` 换成用户习惯的写法。这样存的值不随用户的地区变，德国的同事和中国的同事各自打开咱们存的文件，读到的就是同一笔数。反过来想的话，咱们要是把 `toString` 的地区产物直接存了下来，换地区读回时咱们就得再配一个反向解析，咱们把德语产出的 `1.234.567,89` 交到中文解析器手里就失败了，这一来一往全是给自己添的负担。

日期类还有个容易出错的地方值得您留意，`QDate::toString` 和 `QLocale::toString` 是两个不同的函数，前者产出的是程序习惯的写法，星期和月份的名字跟着英文走，后者才走地区。咱们显示给用户看的日期用后者，日志和调试输出用前者反而更好认。存储这边还有个现成的便利，`QSettings` 存数字时本身就不带地区痕迹，咱们第九卷存进去的字号，今天咱们读回来还是那个数，所以存数据的判据对它天然就成立了。

## 官方文档参考

`QLocale` 的默认地区行为与 `toDouble`、`toDate` 的失败方式，笔者按 [Qt 文档 · QLocale](https://doc.qt.io/qt-6/qlocale.html) 核对过（该页笔者打开看过），行为基线是 Qt 6.9.1 的文档，本篇代码与输出笔者在 Qt 6.12.0（Linux）上完成。

- [Qt 文档 · QLocale](https://doc.qt.io/qt-6/qlocale.html)：默认地区、`toString` 与 `toDouble` 的地区行为。
- 地区数据的来源与取舍说明，出处是该文档页的 Appropriateness of the formats 一节。
