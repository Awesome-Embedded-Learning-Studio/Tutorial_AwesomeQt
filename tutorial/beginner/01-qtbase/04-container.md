---
title: "容器：QList、QHash、QMap、QSet 和隐式共享"
description: "复制一个容器为什么这么便宜，只读的遍历什么时候会触发整份数据的复制，QHash 的 operator[] 什么时候顺手插入了数据，QMap 和 QSet 的底层各是什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QList
  - QStringList
  - QMap
  - QHash
  - QSet
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 容器：QList、QHash、QMap、QSet 和隐式共享

Qt 的容器管着一批常用的数据结构，QList 是其中的数组，QMap 和 QHash 是其中的键值对，而 QSet 是其中的集合。QString 与 QStringList 也住在这套体系里的（`qstringlist.h:65`），而 std::vector 和 std::map 是另一套。咱们按这样的分工来选：因为要跟 Qt API 打交道、要在信号槽里传数据，就用 Qt 的容器，而纯算法的内部数据，std 那边的一样能用。

创建它们您只要几行，四个头文件咱们一起列在这里：

```cpp
#include <QList>
#include <QHash>
#include <QMap>
#include <QSet>

QList<int> numbers = {1, 2, 3};
QMap<QString, int> sorted = {{"Alice", 95}};
QHash<QString, int> fast = {{"Alice", 95}};
QSet<int> unique = {1, 2, 2, 3};   // 重复的 2 只留一个
```

四种容器的复制都是便宜的，其中的原因和代价，咱们从头说起。

## 复制之后 data() 地址变了，是 data() 自己拷了一份

您跑配套工程的时候，隐式共享的那一段会打出两组地址，而复制之后和修改之后的地址都是不同的，看上去复制发生在了 `QList<int> list2 = list1;` 这一句里，其实不是的。您打地址用的 `list1.data()`，它进门的头一件事就是把自己 detach 一份（`qlist.h:462`），咱们看到的地址是新拷出来的数据块的地址，原来的共享块早就不在了。

想观察共享本身的话，您用 `isSharedWith()` 就够了（`qlist.h:460`）：

```cpp
QList<int> list1 = {1, 2, 3};
QList<int> list2 = list1;
qDebug() << list1.isSharedWith(list2);   // true，两份列表共享同一块数据
```

`data()` 和 `operator[]` 都是写派头的方法，而读数据您走 `at()`、`cbegin()` 或者 `constData()`，它们是不动引用计数的（`qlist.h:477–481`）。

## 复制很便宜，写才真正复制

您把一个 QList 按值传进函数、挂上信号槽，复制发生了很多次，而程序却没有变慢，因为 Qt 的容器是隐式共享的。复制容器的时候，内部做的只是把数据指针和引用计数各复制一份，真正的元素一个也没有动。引用计数大于 1 的时候，数据块就被标记为共享的（`qarraydata.h:69–72`）。

真正复制元素的时机是写。任何一个持有者要写数据的时候，`detach()` 会替咱们看一眼引用计数（`qlist.h:457`），计数大于 1 的话就新开一块自己的内存，把元素完整地拷进去，然后自己指向新的一份（`qarraydatapointer.h:142–146`）。写 detach 过了之后，两个持有者各管各的数据，而互不影响：

```cpp
QList<int> list1 = {1, 2, 3};
QList<int> list2 = list1;   // 共享，引用计数为 2
list2[0] = 99;              // 写触发 detach，list2 拷出一份自己的
// list1 还是 {1, 2, 3}，list2 是 {99, 2, 3}
```

所以传容器咱们直接按值传就行，函数签名里的 `const QList<T> &` 其实可以省，写时复制的代价是 Qt 替您算的。

## 只读的 range-based for，也会触发整份数据的复制

您写了这样的一段遍历，看着一个写操作也没有的：

```cpp
for (const auto &item : list) {
    qDebug() << item;
}
```

其实 range-based for 拿遍历范围的时候，调的是非 const 的 `begin()` 和 `end()`（`qlist.h:656–657`），它们进门的头一件事就是 `detach()`。容器正在被共享的话，遍历本身就把整份数据的复制做了一遍。您把变量声明成 `const auto &item` 是帮不上忙的，它管的是循环变量，而容器自己它是管不到的。

只读的遍历，您给容器包一层 `std::as_const()`：

```cpp
for (const auto &item : std::as_const(list)) {
    qDebug() << item;
}
```

您把 `std::as_const` 包在容器上，它返回的是 const 引用，走的是 const 版本的 `begin()`（`qlist.h:658–659`），它们是不 detach 的。大容器的误 detach 是一整块内存的复制，咱们把这一层包成习惯。

## 迭代器在复制和写之后指向哪

您拿到了一个迭代器，中间别人复制过容器、又写过一次的话，它指向的内存就不一定还是原来的了，咱们看一段典型的：

```cpp
QList<int> a = {1, 2, 3};
auto it = a.begin();
QList<int> b = a;     // a、b 共享
a[0] = 99;            // a detach，a 指向新数据，旧数据归了 b
b.clear();            // 旧数据的元素被析构
int v = *it;          // 读到的是已析构的元素，未定义行为
```

您手里的 `it` 是从共享块上拿的，`a[0] = 99` 之后 a 搬去了新家，而旧的数据块归了 b 独享。`clear()` 遇到独享的数据块，做的是把元素全部析构（`qlist.h:465–476`），而内存留着复用，所以指针不一定变成野的，可元素已经没了，解引用依旧是不安全的。遇到共享的数据块，`clear()` 反过来会给自己新开一块自己的，而把旧块让给别人（同在 `qlist.h:465–476` 的 if 分支里）。

咱们写代码的时候就守一句：迭代器活跃期间咱们不复制容器，而容器被复制过、被写过之后，迭代器就要重新拿了。

## QHash 的 operator[] 查询顺手插入了数据

您写了 `scores["Charlie"] > 80` 来做判断，以为这样的查询是只读的，而跑完之后哈希表里多了一个 “Charlie”。`QHash::operator[]` 走的是 `tryEmplace()`（`qhash.h:1104–1107`），键不在表里的时候，`findOrInsert()` 会给该键腾出一个空位、把默认值插了进去（`qhash.h:722–740`），值是默认构造的。配套工程里的实测输出是这样的：

```text
插入前 contains('David')? 否
访问 'David' 后 contains('David')? 是
自动插入的值: 0
```

查询走 `value()` 就干净了，键不在的时候它返回您给的默认值，而表里是什么也不插的（`qhash.h:1088–1102`）：

```cpp
if (scores.value("Charlie", 0) > 80) {   // 查询，不插入
    qDebug() << "Good score";
}
```

咱们把口径定成查询用 `value()`，而确定要写入的时候才用 `operator[]`。而 QMap 的 `operator[]` 也是同样的行为，同样的限制对它也生效。

## QMap 有序，QHash 快，底下的数据结构不一样

您要按键的顺序遍历，或者要按字母 A 开头去找键的话，选的就是 QMap。它底层包的就是一个 std::map（`qmap.h:41`、`qmap.h:190`），迭代顺序是键的升序，查找的代价是 O(log n)：

```cpp
QMap<QString, int> scores = {{"Charlie", 88}, {"Alice", 95}, {"Bob", 87}};
for (auto it = scores.cbegin(); it != scores.cend(); ++it) {
    qDebug() << it.key() << it.value();   // Alice、Bob、Charlie 按序输出
}
```

您只要按键找值、要的是最快的查询，选的就是 QHash，它走的是哈希桶，查询是均摊 O(1) 的。哈希表的迭代顺序是没保证的，同一个表填同样的键，顺序也可能和您上次看到的不一样，配套工程里的输出就是这样，Alice、Bob、Charlie 打出来是乱序的。查找为主的场景选 QHash，而要顺序或范围查询的场景选 QMap，咱们按需求挑。

## QSet 是一张只存键的哈希表

您要去重、要做集合运算，用的就是 QSet。它内部装的就是 `QHash<T, QHashDummyValue>` 的壳子（`qset.h:20`），只存键而不存值的，所以它继承了哈希表的性子：查询是快的，而迭代是乱序的。从一段范围构造的话，进去就自动去重了：

```cpp
QList<int> numbers = {1, 2, 2, 3, 3, 3};
QSet<int> unique(numbers.cbegin(), numbers.cend());   // {1, 2, 3}
```

集合运算的几个方法是原地改的，`unite()` 干的是并入的活，`intersect()` 干的是取交的活，而 `subtract()` 干的是做差的活。您在配套工程里，set1 `unite(set2)` 过了之后，set1 和并集打出来是同一份的，因为 set1 自己已经变了：

```cpp
QSet<int> set1 = {1, 2, 3};
QSet<int> set2 = {3, 4, 5};
set1.unite(set2);            // set1 自己变成 {1, 2, 3, 4, 5}
QSet<int> merged = set1;     // 要保留原来的 set1，您提前存一份
```

## 跑一跑配套的工程

入门示例是咱们为您准备的命令行程序，它把 QList、QMap、QHash、QSet 和隐式共享各演示了一遍，而 operator[] 的演示就是上面引用的实测输出。

```bash
cmake -S src/examples/beginner/01-qtbase/04-container-beginner -B build/04-container-beginner
cmake --build build/04-container-beginner
./build/04-container-beginner/04_container_beginner
```

您会看到五个演示段连着打出来。QList 段演示了 append、prepend、insert 和取值，QMap 段按键的升序打出三行成绩，而 QHash 段里的 “David”，被访问过一次之后 contains 就变成是了。QSet 段演示的是去重和集合运算，隐式共享段的地址在您的机器上每次运行都不一样，重要的是两个“相同?”都答的否，原因在讲 `data()` 的一节里说过了。

## 另见

- [速查：容器](/cheatsheet/01-qtbase/04-container)，QList、QMap、QHash、QSet 常用函数的速查卡。
- [手册：QString：字面量编码、字符串视图和编码转换](/beginner/01-qtbase/03-string-encoding)，QString 和隐式共享。
- [手册：信号与槽：连接的写法、线程和寿命](/beginner/01-qtbase/02-signal-slot)，按值传参的容器怎么走信号槽。
- [教程：编辑一份副本时量一量内存：容器、字符串与隐式共享](/gui/11-views-of-one-dataset/03-copy-cost-and-implicit-sharing)，复制前后内存到底变了多少。
- [教程：跨线程传一份自定义结果：QMetaType、复制成本与共享数据](/gui/16-interruptible-long-tasks/07-cross-thread-custom-result)，信号参数里的容器复制了几次。
- [源码分析：COW 在 Qt 容器中的实战](/expert/01-qtbase/04-cow-container-practice-expert)，写时复制在容器里的应用。
- [源码分析：隐式共享（COW）机制原理](/expert/01-qtbase/19-cow-implicit-sharing-expert)，引用计数和 detach 的底层。
- [文档：Container Classes（Qt 6）](https://doc.qt.io/qt-6/containers.html)，[QList](https://doc.qt.io/qt-6/qlist.html)，[QHash](https://doc.qt.io/qt-6/qhash.html)，[QMap](https://doc.qt.io/qt-6/qmap.html)，[QSet](https://doc.qt.io/qt-6/qset.html)。
