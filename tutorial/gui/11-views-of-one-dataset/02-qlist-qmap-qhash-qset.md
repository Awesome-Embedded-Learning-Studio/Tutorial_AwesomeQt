---
title: "从 QList 到 QMap、QHash 和 QSet：按顺序找，还是按标识找"
description: "咱们拿两千条照片记录在 QList、QMap、QHash 和 QSet 里各查一轮，数出每种容器要挪动多少次，也把 QHash 和 QSet 对键的要求对着源码交代清楚。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 从 QList 到 QMap、QHash 和 QSet：按顺序找，还是按标识找

您跟着上一篇把照片记录装进了 `PhotoModel`，模型手里的 `photos_` 是一个按顺序排的清单，想找某一张照片的话，就只得从头翻到尾了。这一篇咱们把四种容器请到同一道题的面前，两千条的记录，按文件名一条一条地找一遍，看看 `QList`、`QMap`、`QHash` 和 `QSet` 各自是怎么接的，各要挪动多少次的路程，键又得满足什么条件。读完了这一篇，按顺序存还是按标识存的问题，您就有自己的路数了，不再凭感觉来定了。

## 顺序清单找一条，要挪过前面的所有条目

`QList` 是咱们最常用的容器，记录一条挨着一条地排着，文件名也跟着记录一起住在了结构里。想按文件名找记录的话，就只有从头翻起的一条笨路，从第 0 条起一个一个地比过去，咱们把每一次的比较都数了下来：

```cpp
// QList：线性扫描，把每一条都挪一遍才知道在不在
long long steps = 0;
for (int i = 0; i < kCount; ++i) {
    const QString key = QStringLiteral("IMG_%1.jpg").arg(i, 4, 10, QLatin1Char('0'));
    for (int j = 0; j < ordered.size(); ++j) {
        ++steps;
        if (ordered.at(j).file_name == key)
            break;
    }
}
```

两千条的记录、每一条都找一遍，咱们程序里数出来的比较次数是 2001000 次。这批样例是咱们程序造出来的，文件名是从 IMG_0000.jpg 起往后排的，标题就取第 N 张照片的说法，字节数从一百万起每条加了一，您造同构的样例就能对上同样的数。头一条一次就中了，末一条要挪过全部的两千条，平均下来每条一千次出头的样子。这个次数是咱们从循环里数出来的，它是不跟着机器走的，挪动花掉的时间则随机器而异，咱们机器上那一段扫描总共花了约 56 毫秒。

## 按标识找：QMap 排好序，QHash 算了散列

文件名本身就是记录的标识，标识到记录的对应关系交给关联容器，查找就不再靠翻了。`QMap` 内部是一棵按键排好序的红黑树，找一条只要从根往下走几步就到了，[`qmap.h`](https://doc.qt.io/qt-6/qmap.html) 里能看到它套着标准库的 `std::map` 干活，咱们核对的是 Qt 6.9.1 源码里 `qtbase/src/corelib/tools/qmap.h` 第 190 行的 `using Map = std::map<Key, T>`。`QHash` 的路子更直接，它把键算成了一个散列值，按下标就直达了：

```cpp
QMap<QString, Photo> by_name_sorted;
QHash<QString, Photo> by_name_hash;
QSet<QString> names;
// 建索引的循环里各 insert 一遍，键都是 photo.file_name

const Photo found = by_name_hash.value(QStringLiteral("IMG_1999.jpg"));
```

咱们拿同一批的键在三个容器里各查了两千次，耗时的输出是这样的，数值随机器而异，容器之间的相对差距才是看点。示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，输出是这样的：

```text
QList  : 2001000 次比较, 55773 us
QMap   : 2000 次 value(), 1521 us
QHash  : 2000 次 value(), 467 us
QSet   : 2000 次 contains(), 327 us, 命中 2000
hash 查到: 第 1999 张照片 (1001999 bytes)
```

`QSet` 和 `QHash` 是一家子的，它只存键而不存值，答的问题也只有一个，就是这个标识咱们见没见过。查重的活儿归它，想要记录本身的话还是找 `QHash`。

差距为什么是这么个形状，[Qt 文档 · QHash](https://doc.qt.io/qt-6/qhash.html) 的算法复杂度一节里有说法，`QHash` 的查找是摊还常数次的，线性扫描是线性次的，条目越多的话，这个差距就被咱们拉得越宽，咱们这两千条的样本已经把差距拉开了。`QMap` 还有一样 `QHash` 给不了的本事，迭代它的时候条目是按键排好序的，要按文件名的字典序过一遍清单的话，咱们找的就是它了。散列的种子在每次启动的时候是随机生成的，这是 Qt 用来防哈希碰撞攻击的手段，同一个键的散列值在两次运行里是对不上的，把 `QT_HASH_SEED` 环境变量设成 0 的话，就能拿到确定的行为，调回归的时候用得上。

## 键的门槛：QMap 要 operator<，QHash 要 qHash 和 operator==

键不是白当的。`QMap` 要在键之间比出个大小来的，所以键的类型得提供 `operator<` 的，`QString` 是天生就有的。`QHash` 要的就是两样，头一样是 `operator==` 的相等判断，另一样是全局的散列函数 `qHash()`，这组要求在 [Qt 文档 · QHash](https://doc.qt.io/qt-6/qhash.html) 里写得明明白白的，咱们对照 Qt 6.9.1 的源码，`qhash.h` 第 66 行能看到那句编译期的检查。不信的话，咱们拿一个只写了 `operator==` 的自定义键试过一遍，编译器把话撂在了明处（这行的错误出自本机 Qt 6.12 的头文件，同一句检查在 6.9.1 的源码里位于第 66 行）：

```text
qhash.h:74:34: error: static assertion failed: The key type must have a qHash overload or a std::hash specialization
```

自己写的类型想当 `QHash` 的键，咱们补一个 `size_t qHash(const K& key, size_t seed)` 就行了，组合字段可以用文档里给的 `qHashMulti()`。散列函数只要求的是同键同值，并不保证跨 Qt 版本的一致，文档也特意叮嘱过别依赖具体的散列值。

## 怎么选，落在问题上

咱们把选择收到三个问句上。要按键的大小顺序遍历的话，就交给 `QMap` 好了，它随时给您一条排好的路。要按标识快取记录的话，就交给 `QHash` 好了，两千次查找不到一毫秒的差距就是它挣来的。只是要答一句见过没见过的话，就交给 `QSet` 好了，它少存一份值的开销，内存和查找都轻了一点。至于按顺序排的 `QList`，它伺候的是显示顺序本身就是数据的场景，照片清单往模型里送的时候排的就是它，查找交给索引的容器去办，两边也就并不冲突了。

## 官方文档参考

- [Qt 文档 · QHash](https://doc.qt.io/qt-6/qhash.html)：键类型要求、`qHash()` 的两种提供方式与 `qHashMulti()` 的示例，笔者核对的是 Qt 6 文档当前版本。
