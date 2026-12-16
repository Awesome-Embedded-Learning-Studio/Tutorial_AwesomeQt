---
title: "编辑一份副本时量一量内存：容器、字符串与隐式共享"
description: "咱们拷贝一份二十万条的照片清单改一条记录，用 RSS 和计时器量出拷贝与写入各自的代价，看清隐式共享在哪一刻真的复制。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 编辑一份副本时量一量内存：容器、字符串与隐式共享

您手上的 `PhotoModel` 已经管着一串照片了，哪天要把手里的清单复制一份出来改一条的话，比如要做一次另存为的操作，或者一回批量改名的活儿，心里多半会打个鼓的，二十万条的记录复制一遍得占多少内存呢。这一篇咱们就把这个鼓点量出来，拷贝一份装了二十万条 `Photo` 的 `QVector`，改其中的一条，用进程的实际内存和计时器把拷贝与写入的时刻分开量，Qt 把真正的复制推迟到了哪一刻，您读完就清楚了。

## 拷贝那一刻，数据没有动

量法咱们交代在头里。内存读的是 `/proc/self/status` 里的 `VmRSS`，也就是进程实际占住的物理内存，计时用的是 `QElapsedTimer`。清单里每条记录的标题都有一定的长度，好让字符串的分量在总量里看得见。程序的核心就这么几行：

```cpp
QElapsedTimer timer;
timer.start();
QVector<Photo> copy = photos;
const long long copy_ns = timer.nsecsElapsed();
std::printf("copy took %lld ns, detached=%d/%d\n", copy_ns,
            photos.isDetached() ? 1 : 0, copy.isDetached() ? 1 : 0);
```

一句赋值的事，咱们就把二十万条的记录拷完了，耗时和内存的输出是这样的。示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过：

```text
rss after build: 61872 kB
rss after copy : 61892 kB
copy took 982 ns, detached=0/0
```

982 纳秒就完了，内存几乎是一动不动的，两个容器都还不是脱离的状态，它们共享的是同一块数据。这个共享就是 Qt 文档里说的隐式共享，[《Implicit Sharing》](https://doc.qt.io/qt-6/implicit-sharing.html)一页把底交代了，赋值传的只是指针加引用计数，真正的复制留给写入的那一刻，它的名字叫写时复制。`isDetached()` 在 Qt 6.9.1 的源码里是 `qlist.h` 第 458 行的一个内联函数，返回的正是“这块数据是不是只有我自己在用”。

## 写入那一刻，才分家

真正的代价藏在写入里。咱们接着改副本的第 0 条标题：

```cpp
timer.restart();
copy[0].title = QStringLiteral("改过的标题");
const long long write_ns = timer.nsecsElapsed();
```

咱们看输出里的对比，一眼就见分晓了，数值随机器而异，两个时刻的悬殊比例才是看点：

```text
write took 12227750 ns, detached=1/1
rss after write: 74408 kB
```

写一条标题花了一万两千多微秒，是拷贝整个容器的一万多倍，内存也涨了一万两千多 kB。写的那一下，副本发现自己的数据还有人在共享，就把二十万条全数复制了一遍，自己挑了一份新的，两个容器的脱离状态都变成了 1，从此就各管各的了。您要是把 `kCount` 改成两千再跑，写入的差距会明显缩小（这一档咱们没有单独实测），这个实验的分量全在数据量上。

## 字符串也一样，constData 不拆共享

容器是这样的，容器里装着的一条条 `QString` 也是隐式共享的，改一条标题才触发的复制，分家时搬的就是那些共享着的字符串。字符串这边咱们单独量了一小段：

```cpp
const QString shared_title = photos.at(0).title;
QString reader = shared_title;
reader.constData();
std::printf("after constData: detached=%d\n", reader.isDetached() ? 1 : 0);
QString writer = shared_title;
writer[0] = QLatin1Char('C');
std::printf("after write    : detached=%d\n", writer.isDetached() ? 1 : 0);
```

```text
after constData: detached=0
after write    : detached=1
```

咱们复制出来的 `reader` 跟着原串共享了数据，拿 `constData()` 读了一遍也没有分家，只读的操作是不会触发复制的。换了 `writer` 去写一个字符，共享就立刻结束了。

咱们 `Photo` 结构里的成员，其实是个个都隐式共享着的，两个 `QString` 不用说了，`QDateTime` 也在文档的共享类清单里，所以单独复制一条 `Photo` 传给函数的话，传的也是共享着的引用计数，而不是什么四个字段的深拷贝，这笔开销您大可放心。共享是有好处的，不过文档里也留了一句警告，容器在被共享复制了之后，STL 风格的迭代器是会出问题的，边迭代边拷贝容器的写法咱们要避开，官方的《Implicit Sharing》一页里专门标出来的，就是这桩隐患的影响。`constData()` 在 `qlist.h` 的第 464 行，`QString` 的 `isDetached()` 在 6.9.1 源码的 `qstring.h` 第 272 行，咱们都对过。

## 绕开无谓复制的几个习惯

量完了，习惯也就顺出来了。遍历一份别人的清单，咱们用 `const` 引用加 `at()`，咱们别随手 `auto copy = photos` 复制一份出来又只读一遍。要读字符串的内容就用 `constData()`，拿到非 const 的指针，就有触一发复制的能力了。模型给视图递数据走的是 `data()` 的返回值，返回的副本不假，可它是共享着的副本，只要没人写它的话，代价就是一次引用计数的工夫。真正要大面积改数据的时候，把改动攒起来一次做完的话，比一次一改省的是成倍的复制。

## 官方文档参考

- [Implicit Sharing](https://doc.qt.io/qt-6/implicit-sharing.html)：写时复制的机制、浅拷贝与深拷贝的差别以及共享类的清单，笔者核对的是 Qt 6 文档当前版本。
