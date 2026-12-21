---
title: "内存管理 速查"
description: "对象树怎么用、deleteLater 和 QPointer 怎么写、QSharedPointer 与 QWeakPointer 怎么配对，笔者按用法逐个讲。"
classes:
  - QObject
  - QPointer
  - QSharedPointer
  - QWeakPointer
  - QScopedPointer
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 内存管理 速查

QObject 的对象树是 Qt 内存管理的默认方案，智能指针补的是它管不了的场景。笔者在本页按用法把这几个工具讲一遍，至于它们的表现和容易出事的地方，笔者都放在手册页里，本页您只看怎么用。

## 创建，父对象接管子对象

创建的时候把父对象传进构造函数，控件就挂进了对象树，父对象析构的时候它跟着被删，您不用写 delete：

```cpp
#include <QWidget>
#include <QPushButton>

QWidget window;                                  // 父对象放在栈上
auto *button = new QPushButton("保存", &window);
```

children() 列出父对象名下的全部子对象，而 setParent() 改的是事后的归属。父对象您尽量放栈上，退出作用域的时候整棵树一起析构。

## deleteLater：等当前调用栈走完再删

您在槽里要删掉某个 QObject，尤其要删的是发信号的对象自己，用的就是 deleteLater()：

```cpp
worker->deleteLater();
```

对象被标成了待删，当前调用栈走完、事件循环轮到它的时候才真正 delete。您在信号处理的中途直接 delete 发送者会崩，用它是安全的。

## QPointer：观察可能被删的对象

QPointer 持有的是一个弱引用，对象在别处被删了，它自己就成了空指针。生命周期不归您管的指针，您拿它接住：

```cpp
#include <QPointer>

QPointer<QNetworkReply> reply = mgr->get(request);
if (reply) {          // 对象还在才操作
    reply->abort();
}
```

您能用的读法是 data() 和 get()，它们读出的是裸指针，isNull() 做的是判空，直接写 if (reply) 的话效果是相同的。它能包的只有 QObject 派生类。

## QSharedPointer 和 QWeakPointer：共享所有权

多个地方要共享同一个对象、又没有自然父对象的时候，您用的就是 QSharedPointer，最后一个引用消失的时候对象就被删了：

```cpp
#include <QSharedPointer>
#include <QWeakPointer>

QSharedPointer<Config> config = QSharedPointer<Config>::create();
QWeakPointer<Config> observer = config;   // 回指的地方用它，不增加强引用

if (auto locked = observer.lock()) {
    locked->reload();                     // 临时提升，用完即弃
}
```

提升的时候用的是 toStrongRef() 或 lock()，对象已经删了的话返回的是空。同一个 QObject 您别同时交给 QSharedPointer 和对象树，两套里您挑一套。

## std::unique_ptr 顶替 QScopedPointer

非 QObject 的独占对象，您直接用标准库的智能指针：

```cpp
auto parser = std::make_unique<Parser>();
parser->parse(data);
```

QScopedPointer 从 Qt 6.2 起标了废弃，老代码里的 data() 换成了 get()，take() 换成了 release()，新代码您一律写 std::make_unique。

## 速览

| 工具 | 管什么 | 一句话用法 |
| --- | --- | --- |
| 对象树 | QObject 控件的父子归属 | 构造时传 parent，父死子亡 |
| 栈对象 | 生命周期跟着作用域走 | 直接声明，最省心 |
| `deleteLater()` | 槽里删 QObject | 调用后等事件循环删 |
| QPointer | 弱观察 QObject | 判空后再用，删了自动变空 |
| QSharedPointer | 共享所有权 | 最后一个引用消失时删 |
| QWeakPointer | 打破循环引用 | `lock()` 临时提升 |
| std::unique_ptr | 非 QObject 的独占 | `std::make_unique` |

## 另见

- [手册：内存管理：对象树、QPointer 和智能指针](/beginner/01-qtbase/06-memory-management)，手动 delete 子对象的后果、deleteLater 的时机和两套机制打架的问题。
- [文档：QObject（Qt 6）](https://doc.qt.io/qt-6/qobject.html)，[QPointer](https://doc.qt.io/qt-6/qpointer.html)，[QSharedPointer](https://doc.qt.io/qt-6/qsharedpointer.html)。
