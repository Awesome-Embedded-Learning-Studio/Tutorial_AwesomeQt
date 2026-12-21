---
title: "QVariant 速查"
description: "QVariant 怎么存值、怎么按类型取值、怎么判断能不能转换，笔者按用法逐个讲。"
classes:
  - QVariant
  - QMetaType
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QVariant 速查

QVariant 是一个带着类型标签的值容器，您把 int、QString、颜色或者自定义类型装进去，取的时候按类型取。笔者在本页按用法把它的 API 讲一遍，至于表现为什么会这样、哪一步会拿到意外的结果，笔者都放在了手册页里，本页您只看怎么用。

## 存值与取基本类型的值

存值您一个赋值就行，取值就要调对应的转换函数，转数的时候您把 `ok` 带上，转不成了它是 false：

```cpp
#include <QVariant>

QVariant v1 = 42;
QVariant v2 = 3.14;
QVariant v3 = QString("Hello");
QVariant v4 = true;

int i = v1.toInt();
double d = v2.toDouble(&ok);   // ok 为 false 时 d 是 0.0
QString s = v3.toString();
bool b = v4.toBool();
```

这几个取值的函数都认得常见的类型，您拿字符串进来的 `"123"` 能转出 123，而 `"hello"` 转出来的就是 0。

## 装自定义类型：fromValue 和 value<T>

自定义类型您拿 `QVariant::fromValue(p)` 装，而 `value<T>()` 是用来取值的，Qt 6 里您不写 `Q_DECLARE_METATYPE` 也是能存能取的：

```cpp
struct Person {
    QString name;
    int age;
};

Person p{"Alice", 30};
QVariant v = QVariant::fromValue(p);
Person p2 = v.value<Person>();
```

颜色这类 GUI 类型您走的也是同样的路数，`QVariant v = QColor(Qt::red);` 是能装的，取回来用的是 `v.value<QColor>()`。

## 判断能不能转换：canConvert

转值以前您可以问一句类型之间通不通：

```cpp
QVariant v = 42;
if (v.canConvert<QString>()) {
    QString s = v.toString();
}
```

`canConvert` 查的是类型之间有没有转换函数，它并不检查具体的内容，所以字符串问它能不能转 int，您得到的答案就永远是 true。内容合不合法的判断，您要用带 `ok` 参数的转换来做。

## 查类型与空值

判断装的是什么类型您用 `typeId()`，空构造的 QVariant 就用 `isValid()` 来判：

```cpp
if (v.typeId() == QMetaType::Int) {
    int i = v.toInt();
}

QVariant empty;
if (!empty.isValid()) {
    // 里面没有类型
}
```

老代码里的 `v.type() == QVariant::Int` 是已经废弃了的，您写成 `typeId()` 加 `QMetaType` 的比较就行。

## 装列表和映射

`QVariantList` 和 `QVariantMap` 是 `QList<QVariant>`、`QMap<QString, QVariant>` 的别名，异构的值您直接往里放：

```cpp
QVariantList list = {1, "two", 3.0};
QVariantMap map;
map["name"] = "Qt";
map["version"] = 6.5;

QVariant wrapper = QVariant::fromValue(map);
auto m = wrapper.value<QVariantMap>();
```

JSON 读出来的对象和 `QVariantMap` 是近亲，您调 `toVariantMap()` 一转，就能按键取值了。

## 另见

- [手册：QVariant](/beginner/01-qtbase/05-variant-type)，转换失败时各条路拿到什么、自定义类型的注册和值的存放位置。
- [文档：QVariant（Qt 6）](https://doc.qt.io/qt-6/qvariant.html)，[QMetaType（Qt 6）](https://doc.qt.io/qt-6/qmetatype.html)。
