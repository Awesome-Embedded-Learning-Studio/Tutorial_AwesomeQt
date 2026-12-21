---
title: "容器 速查"
description: "QList、QMap、QHash、QSet 怎么创建、怎么增删改查、怎么去重和做集合运算，笔者按用法逐个讲。"
classes:
  - QList
  - QStringList
  - QMap
  - QHash
  - QSet
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 容器 速查

Qt 的容器是 QList、QMap、QHash、QSet 这几个类，QStringList 也是其中的一员，它就是 QList 的字符串版本（`qstringlist.h:65`）。笔者在本页按用法把常用的 API 讲一遍，而它们的表现为什么会这样、复制和迭代器要注意什么，本页不展开的，其余的都在手册页里。

## 创建和增删改查，QList

要一串按位置存放的数据，您就选 QList，末尾追加、头部插入、按位置读写都是现成的：

```cpp
#include <QList>

QList<int> numbers = {1, 2, 3};
numbers.append(4);              // 末尾追加
numbers.prepend(0);             // 头部插入
numbers.insert(2, 99);          // 位置 2 插入，后面的元素顺次后移
int v = numbers.at(3);          // 读，越界时报错
int w = numbers[3];             // 读，越界是未定义行为
numbers.removeIf([](int x) { return x % 2 == 0; });   // 按条件删
```

`at()` 和 `operator[]` 的区别在越界的处理上，`at()` 越界的时候会终止程序并报出位置的（`qlist.h:477–481`），而 `operator[]` 留给您的只有一句断言（`qlist.h:482–487`）。要拿底层指针的话，`data()` 是写派头的，只读的场景您用 `constData()`。

## 查键值，value() 和 operator[]

要按键找值的话，查询您走 `value()`，键不在的时候它返回您给的那个默认值，而表里是什么也不插的（`qhash.h:1088–1102`）：

```cpp
#include <QHash>

QHash<QString, int> scores = {{"Alice", 95}};
int a = scores.value("Alice", 0);     // 95
int b = scores.value("Bob", -1);      // -1，不插入
bool ok = scores.contains("Bob");     // false
int c = scores["Bob"];                // 插入默认值 0，contains 变成 true
```

`operator[]` 的效果就是最后一行那样了，确定要写入的时候您再用它。`contains()`、`value()`、`operator[]` 在 QMap 上是一样的用法，而 QMap 还多出 `lowerBound()` 和 `upperBound()` 这一对给您，范围查询靠的就是它们。

## 有序映射还是快速映射

键值对的两个容器，您按需求挑：

```cpp
#include <QMap>
#include <QHash>

QMap<QString, int> sorted = {{"Charlie", 88}, {"Alice", 95}};
for (auto it = sorted.cbegin(); it != sorted.cend(); ++it) {
    qDebug() << it.key() << it.value();   // 按键的升序输出
}

QHash<QString, int> fast = {{"Charlie", 88}, {"Alice", 95}};
fast.insert("Bob", 87);
```

QMap 迭代的时候按键的升序，查找的代价是 O(log n)，而范围查询也要靠它。QHash 的查询是均摊 O(1) 的，迭代顺序是没保证的。两个容器互转的话，`QHash<QString, int>(map.begin(), map.end())` 和 QMap 的同款构造您都能用。

## 去重和集合运算，QSet

要去重或者做集合运算的话，您选 QSet，从一段范围构造的话，进去就自动去重了：

```cpp
#include <QSet>

QList<int> numbers = {1, 2, 2, 3};
QSet<int> unique(numbers.cbegin(), numbers.cend());   // {1, 2, 3}
unique.unite(QSet<int>{4, 5});      // 并入，原地改
unique.intersect(QSet<int>{2, 4});  // 取交，原地改
unique.subtract(QSet<int>{4});      // 做差，原地改
QList<int> back = unique.values();  // 转回 QList，顺序没有保证
```

三个运算方法都是原地改的，要保留原来的集合的话，您提前存一份副本。

## 只读遍历，包一层 std::as_const

只读的遍历，您给容器包一层 `std::as_const()`，容器被共享着的话能省一整份数据的复制：

```cpp
#include <QList>

QList<QString> names = {"a", "b"};
for (const auto &name : std::as_const(names)) {
    qDebug() << name;
}
```

您不包的话，range-based for 调的是非 const 的 `begin()`，它会触发一次 detach 的，代价的细节在手册页的对应一节里。

## 按值传递容器

容器传参和挂信号槽的时候，您直接按值写就行，复制是隐式共享的，便宜的：

```cpp
void summarize(QList<int> values);            // 按值传，复制便宜
connect(worker, &Worker::resultReady,
        this, &Window::handle(QList<int>));   // 信号参数里放容器没问题
```

复制只把一个数据指针搬过去的，而元素的复制发生在写的时候，咱们把整层机制放在手册页里讲了。

| 用法 | API | 效果 |
| --- | --- | --- |
| 末尾追加 | `append(t)` | 元素进尾部，均摊 O(1) |
| 头部插入 | `prepend(t)` | 元素进头部，其余元素后移 |
| 安全读 | `at(i)` | 越界时终止程序并报位置 |
| 键值查询 | `value(key, def)` | 键不在时返回 def，不插入 |
| 键值读写 | `operator[](key)` | 键不在时插入默认值 |
| 有序映射 | QMap | 迭代按键升序，查找 O(log n) |
| 快速映射 | QHash | 查询均摊 O(1)，迭代乱序 |
| 去重构造 | `QSet(first, last)` | 自动去重，迭代乱序 |
| 集合运算 | `unite`、`intersect`、`subtract` | 原地修改调用者 |
| 只读遍历 | `std::as_const(c)` | 遍历不触发 detach |

## 另见

- [手册：容器](/beginner/01-qtbase/04-container)，复制与隐式共享、迭代器的寿命、operator[] 顺手插入的行为。
- [文档：QList（Qt 6）](https://doc.qt.io/qt-6/qlist.html)，[QHash](https://doc.qt.io/qt-6/qhash.html)，[QMap](https://doc.qt.io/qt-6/qmap.html)，[QSet](https://doc.qt.io/qt-6/qset.html)。
