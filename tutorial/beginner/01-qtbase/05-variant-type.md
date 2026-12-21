---
title: "QVariant：装值、取值和转换失败时拿到什么"
description: "字符串转数失败时 toInt 悄悄给 0，canConvert 说能转不代表转得成，value<T>() 拿到的是默认构造的值，自定义类型在 Qt 6 里还要不要 Q_DECLARE_METATYPE，枚举和字面量的几条编译不过的写法，值装在 24 字节里还是堆上。行为对照 Qt 6.9.1 源码。"
classes:
  - QVariant
  - QMetaType
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QVariant：装值、取值和转换失败时拿到什么

QVariant 是一个带着类型标签的值容器，您往里面装 int、QString 或者自定义类型，它都是装得下的，而取的时候要按类型取。JSON 解析的结果、属性系统里的值、模型的 `data()` 返回值，咱们常用的这些通道走的都是它。它和 QMetaType 的分工是这样的，QMetaType 描述的是类型本身，而 QVariant 拿着一份 QMetaType 加一块内存装值。

存值您只要一个赋值就了事，取值就要调对应的转换函数，或者走 `value<T>()` 的路子：

```cpp
#include <QVariant>

QVariant v1 = 42;                    // int
QVariant v2 = QString("Hello Qt");   // QString
QVariant v3 = QColor(255, 0, 0);     // QColor

int i = v1.toInt();                  // 42
QString s = v2.toString();           // "Hello Qt"
QColor c = v3.value<QColor>();       // QColor(255, 0, 0)
```

存进去是容易的，麻烦都在取值上：类型对不上的时候转换并不报错，它给您的是一个默认值，或者一个转换出来的近似值。笔者在本页把取值的各条路顺着走一遍，您看完就知道哪一步会拿到意外的结果。

## 字符串转数失败时，toInt 悄悄给 0

您从 JSON 或者用户输入里拿到一个 QString 类型的 QVariant，拿过来直接就调了 `toInt()`，里面存的是 `"123"` 就得到 123，存的是 `"hello"` 就得到 0，两种情况的返回值都是 int，程序也就照常往下跑了。`toInt()` 内部走的是 `qNumVariantToHelper`（`qvariant.cpp:1867–1879`）：类型正好匹配就直接取，不匹配就调了 `QMetaType::convert` 去转，转成了就返回转换的结果，转不成了就返回 0。

不传参数的话，您是区分不出 0 是真值还是失败值的。`toInt()` 还带了一个 `bool *ok` 参数，转成了置 true，转不成了置 false（`qvariant.cpp:1900–1902`），咱们实测的结果是这样的：

```text
QVariant("123").toInt(&ok)   → 123，ok = true
QVariant("hello").toInt(&ok) → 0，ok = false
```

所以外面进来的 QVariant 要转数的话，您就把 `ok` 带上，转不成了走您自己的默认值分支。字符串的转换是拿 `QString::toLongLong` 做的（`qmetatype.cpp:1082–1090`），所以失败的判法和 `QString::toInt` 是一致的。

## canConvert 说能转，不代表转得成

您可能想到，转数以前拿 `canConvert<int>()` 问一句能不能转的。咱们的实测是，`QVariant("hello").canConvert<int>()` 返回的是 true，可转出来的还是 0。

`canConvert` 查的是类型之间装没装转换函数，它并不看具体的内容（`qmetatype.cpp:2611–2626`）。QString 到 int 的转换函数是注册过的（`qmetatype.cpp:1141`），所以任何字符串问它都是 true，至于 `"hello"` 转不转得成的结果，它就答不了了。`canConvert` 的正当用法是问类型之间通不通，比如您问 `QVariant(42).canConvert<QString>()`，而内容合不合法，要靠带 `ok` 的转换来判。

## toBool 对字符串的判法比想象的宽

`toBool()` 是没有带 `ok` 的重载的，字符串进来的判法是源码里写死的：转成小写以后，空串给的是 false，“0” 给的也是 false，“false” 给的也是 false，其余的非空串就一律给 true（`qmetatype.cpp:978–984`）。咱们实测的结果是这样的：

```text
QVariant("0").toBool()     → false
QVariant("false").toBool() → false
QVariant("true").toBool()  → true
QVariant("yes").toBool()   → true
QVariant("hello").toBool() → true
```

用户往布尔配置项里填了 `"yes"`，或者随手填了别的什么词，程序就都当成开了。开关类的字符串配置，您要严格一点的话，就得自己动手做字符串的比对，比对通过了才认，别把它交给 `toBool()` 了事。整数那边倒是干脆的，非 0 的值给 true，而 true 给的是 1。

## value<T>() 拿到的是默认构造的值，不是报错

类型对不上的时候，`value<T>()` 也不报错的。`qvariant_cast` 的写法是这样的（`qvariant.h:752–768`）：类型正好匹配就直接取出里面存的值，不匹配就构造一个默认的 T，再走一遍转换的路，转换没有对应的函数，返回的就是那个默认构造的值。咱们拿装着 42 的 QVariant 去调 `value<QColor>()`，拿到的是一个 `isValid()` 为 false 的无效 QColor，程序是不会炸的，可颜色就什么都不显示了。

所以 `value<T>()` 取出来的东西，您在用以前要查一下有效性，QColor 您就查 `isValid()`，指针您就查空，自定义类型给它留一个能看出来的默认状态。类型在编译期就定死了的代码不需要查，而运行期才拿到 QVariant 的地方（JSON、模型的 `data()`、属性系统），才是您要查的位置。

## 自定义类型在 Qt 6 里还要不要 Q_DECLARE_METATYPE

您拿 `QVariant::fromValue(p)` 存自定义类型，取回来用的是 `v.value<Person>()`。Qt 5 的老代码里这以前要配一个 `Q_DECLARE_METATYPE(Person)`，少了它，存进去的就是一个无效的 QVariant。Qt 6 的 `fromValue` 内部调了 `QMetaType::fromType` 之后又自己调了 `registerType()`（`qvariant.h:553–554`），类型在头一次存值的时候就注册进了元类型系统，宏不写也是能存能取的。

```cpp
struct Person {
    QString name;
    int age;
};
// Qt 6 里不写 Q_DECLARE_METATYPE(Person) 也能装

Person p{"Alice", 30};
QVariant v = QVariant::fromValue(p);
Person p2 = v.value<Person>();
```

老工程里留着宏也没有害处的，跨动态库边界传类型、按名字查类型的场合，您写上它是稳妥的。示例工程里的两个类型就都留着宏，咱们不为省一行而去改它。

## 从枚举直接装值，有的写法编译不过

`QVariant v = Qt::red;` 这一句在 Qt 6 里是编译不过的。枚举的构造函数被显式删掉了（`qvariant.h:698–702`），源码的注释里写了原因：枚举会掉进 `QVariant(int)` 里，存进去的是一个整数，您取的时候是拿不到颜色的。您想装颜色，写的就该是 `QVariant v = QColor(Qt::red);`，让装进去的是 QColor。同样被删的还有 `void *` 的构造（`qvariant.h:678–679`），挡的是指针悄悄转成 bool 存进去。

字符串字面量是另一番情形了。`QVariant(const char *)` 只在定义了 `QT_NO_CAST_FROM_ASCII` 的时候才被删（`qvariant.h:704–706`），默认的配置下，字面量是经由 QString 的隐式转换装成字符串的，咱们实测 `QList<QVariant> list = {1, "two", 3.0};` 编译得过，第二项的类型是 QString。项目里定义了 `QT_NO_CAST_FROM_ASCII` 的话，您就要写成 `QString("two")` 了。

## 查类型用 typeId()，type() 已经废弃

老代码里常见的 `v.type() == QVariant::Int` 还是能编译的，只是带着废弃的警告：`type()` 从 Qt 6.0 起就标了废弃（`qvariant.h:431–436`），头文件让您改用 `typeId()` 或者 `metaType()`。`typeId()` 返回的是 `QMetaType` 的编号（`qvariant.h:339`），判断咱们是这么写的：

```cpp
if (v.typeId() == QMetaType::Int) {
    // 是 int
}
```

空构造的 QVariant 里是没有类型的，`isValid()` 给的是 false（`qvariant.h:713–715`）。JSON 里读出来的 null 值和缺字段是两种情况，您拿 `isValid()` 加 `isNull()` 分开判，缺的字段就不会和合法的空值混在一起了。

## 值装在哪：24 字节以内内联，再大进堆

QVariant 自己的内存布局在头文件的 `Private` 结构里：一块 `3 * sizeof(void *)` 大小的联合体（`qvariant.h:101–102`），您在 64 位平台上数出来就是 24 字节。类型是可重定位的、大小和对齐也都装得下这个联合体的，值就直接内联在里面了（`qvariant.h:103–105`），所以 int、double、QColor 这类小类型是不产生堆分配的。装不下的大类型就进了堆上的共享块，QVariant 里留的就是一个指针。从 Qt 5 升上来还有几处行为的变化，isNull 和 equals 的改法在源码分析篇里拆过了，咱们这里就不展开了。

## 跑一跑配套的工程

入门示例把基础存取、类型检查、容器、自定义类型、配置系统和转换的意外结果排成了六段演示，您运行它，一路看到的是 `qDebug` 打出来的输出。

```bash
cmake -S src/examples/beginner/01-qtbase/05-variant-type-beginner -B build/05-variant-type-beginner
cmake --build build/05-variant-type-beginner
./build/05-variant-type-beginner/05-variant-type-beginner
```

- 演示 1 和 4：您能看到 int、double、QString、QColor 的存取输出，还有一个 `isValid()` 为 false 的空 QVariant，以及装进了 QVariant 又取回来的 Person。
- 演示 2 和 6：`"hello"` 转出 0，`"abc"` 带 `ok` 的转换报失败。3.99 转成 int 打出来的是 4，示例注释里写的 3 是老行为，而 Qt 6 的转换走的是四舍五入（`qmetatype.cpp:1078–1080`），您以终端打出来的数为准。整数 2 转成 bool 是 true，true 转回 int 就是 1。
- 演示 3 和 5：`QVariantList`、`QVariantMap` 的异构存储，还有一份用 `QMap<QString, QVariant>` 搭起来的小配置系统。

进阶示例演示的是自定义类型的注册与存取、带 `ok` 的转换检查、QMetaType 按名字构造类型的反射能力和容器存储，咱们逐段说：

```bash
cmake -S src/examples/advanced/01-qtbase/05-qvariant-metatype-advanced -B build/05-qvariant-metatype-advanced
cmake --build build/05-qvariant-metatype-advanced
./build/05-qvariant-metatype-advanced/05-qvariant-metatype-advanced
```

您跑起来，终端里就按演示编号分了五段打出来，头一段是 `Q_DECLARE_METATYPE` 写法的注册输出，第三段是转换检查的正反两例，您对着本页的小节看就行。

## 另见

- [速查：QVariant](/cheatsheet/01-qtbase/05-variant-type)，存值、取值和转换判断的速查卡。
- [源码分析：QVariant 源码拆解](/expert/01-qtbase/05-qvariant-expert)，packedType 位域、内联存储和转换查找链的完整拆解。
- [手册：容器](/beginner/01-qtbase/04-container)，QList 和 QMap 的用法，QVariantList、QVariantMap 是它们的别名。
- [教程：一条记录怎样提供文字、图标和排序值：数据角色与 QVariant](/gui/11-views-of-one-dataset/04-roles-and-qvariant)，模型 data() 里装的都是什么。
- [教程：用 JSON 保存阅读进度，遇到旧字段和坏数据时怎样恢复](/gui/09-documents-and-files/06-save-progress-as-json)，JSON 读出来的 QVariant 怎么判空和兜底。
- [文档：QVariant（Qt 6）](https://doc.qt.io/qt-6/qvariant.html)，[QMetaType（Qt 6）](https://doc.qt.io/qt-6/qmetatype.html)。
