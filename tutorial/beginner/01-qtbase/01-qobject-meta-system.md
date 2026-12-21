---
title: "QObject：对象树、Q_OBJECT 宏和属性系统"
description: "父对象销毁的时候，子对象怎么跟着走，析构里那句 delete 为什么多余，Q_OBJECT 宏展开出什么、不加会怎样，qobject_cast 和 dynamic_cast 的路数差在哪，setProperty 碰到没登记的名字怎么处理。行为对照 Qt 6.9.1 源码。"
classes:
  - QObject
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QObject：对象树、Q_OBJECT 宏和属性系统

QObject 是 Qt 里几乎所有类的基类，您挂 parent、声明属性、转类型的时候，背后干活的就是它和它的元对象。跟它挨得近的分工是这样的，对象之间传消息的 connect 归信号槽，咱们在手册的 [信号与槽](/beginner/01-qtbase/02-signal-slot) 一页里讲它，智能指针和内存的安排又归 [内存管理](/beginner/01-qtbase/06-memory-management) 一页管。本页咱们把 QObject 自己管的三件事走完，走完了您就同时拿到对象树、Q_OBJECT 宏和属性系统的用法。

创建一个带元对象能力的类，您要写出的是下面的样子，`Q_OBJECT` 宏您一个字都不能漏：

```cpp
#include <QObject>

class SimpleObject : public QObject
{
    Q_OBJECT
    Q_PROPERTY(QString name READ name WRITE setName NOTIFY nameChanged)

public:
    explicit SimpleObject(const QString &name, QObject *parent = nullptr);

signals:
    void nameChanged();
};
```

## 您给对象指定 parent，它的生死就交给了父对象

您在栈上放了一个父对象，再把两个子对象 new 出来挂到它的名下，`children()` 列出的就是它们两个。构造函数里的 `parent` 参数干的就是这件事（`qobject.h:113`），挂上去的子对象从 `children()` 里读得到（`qobject.h:203`）。咱们跑配套工程看到的输出是这样的：

```text
父对象有 2 个子对象
父对象即将离开作用域，子对象会被自动删除...
销毁 SimpleObject: "子对象1"
销毁 SimpleObject: "子对象2"
```

父对象析构的时候，Qt 替您把它的子对象全部删掉。析构函数 `~QObject` 的开头写在 `qobject.cpp:1008`，它走到中段看见 `children` 列表不空了，就替您调了 `deleteChildren()`（`qobject.cpp:1139–1140`）。删除的次序是照列表从头到尾走的，而子对象又是按您创建的次序进列表的，所以输出里“子对象1”排在了前面。作者写删除的时候没有用 `qDeleteAll`，留了注释说子对象的析构可能删掉它的兄弟（`qobject.cpp:2213–2227`），咱们照手写的循环一个个来删的。

对象树替您省了 delete，代价是寿命的约束，您得让父对象活得比子对象长。您把父对象放在短的作用域里，又把子对象的指针存到了外面，等作用域结束了，子对象就跟着没了，您手里的指针成了野的，您下一次访问，程序就当场崩掉了。咱们建议的写法是让 parent 住在更长的作用域里，两头的释放都交给同一个对象树管。您想深挖的话，对象树的源码拆解在 [对象树与所有权源码拆解](/expert/01-qtbase/21-object-tree-ownership-expert) 一页。

## 析构里那句 delete 子对象，写了也是白写

您写了一个类，构造里挂了 `m_child = new QObject(this)`，析构里又补了一句 `delete m_child`，您想着不删会漏。这段代码跑起来是不崩的，不过那句 delete 是多余的，因为它删掉的对象马上要被对象树再删一次，只是对象树把重复的删除绕开了。

咱们顺着源码看，您 `delete m_child` 的时候，跑的是子对象自己的 `~QObject`，它末尾会把自己从父对象的 `children` 列表里摘出去，用的就是 `setParent_helper(nullptr)`（`qobject.cpp:1147–1148`）。等到父对象析构了，`deleteChildren()` 再走剩下的列表，那个位置已经空了，`setParent_helper` 的注释也说了，见到空位置就什么都不做了（`qobject.cpp:2256–2258`）。所以 double free 没有发生，真正的删除只有一次，您那句 delete 只是让读代码的人误以为对象树没生效。咱们建议析构里什么都不写，子对象的寿命交给 parent 参数。

## Q_OBJECT 宏展开出什么，不加宏会怎样

您每天抄的那个 `Q_OBJECT`，它的本体在 `qtmetamacros.h:133–146`，咱们把关键的几行贴给您看：

```cpp
#define Q_OBJECT \
public: \
    QT_WARNING_PUSH \
    Q_OBJECT_NO_OVERRIDE_WARNING \
    static const QMetaObject staticMetaObject; \
    virtual const QMetaObject *metaObject() const; \
    virtual void *qt_metacast(const char *); \
    virtual int qt_metacall(QMetaObject::Call, int, void **); \
```

展开出来的是一张静态元对象表和三个虚函数，moc 扫到了这个宏，就替您的类把 `metaObject()`、`qt_metacast` 和 `qt_metacall` 的实现都生成出来。咱们在 QObject 自己的定义里也能看到这个宏（`qobject.h:104`），它的 `objectName` 就是一条登记在元对象里的属性（`qobject.h:105–106`）。您想知道 MOC 编译器怎么把头文件变成这些代码，源码级的走法在 [MOC 编译器原理——元对象代码生成](/expert/01-qtbase/17-moc-compiler-expert) 一页。

您忘了写这个宏也不一定马上出事，编译器是不报错的，麻烦藏在后面了。这几个声明少了，moc 就不出手了，您只要没用到元对象的特性，编译就照常过了，一旦调了 `metaObject()` 或者做了元对象相关的连接，链接错误或者运行时的异常才冒出来。咱们给您的建议是，凡是继承了 QObject 的类，`Q_OBJECT` 要写在类体的第一行，信号槽和属性都是从它那里来的。

## QObject 把拷贝和赋值关掉了

您把一个 QObject 放进了 `std::vector`，或者写了 `QObject obj2 = obj1;`，编译器马上就把它拦下来了。QObject 在类体里写了一句 `Q_DISABLE_COPY(QObject)`（`qobject.h:392`），拷贝构造和赋值运算符都被它删掉了。删除的理由咱们也说得清，因为一个对象身上的 parent 只有一个，拷贝出来的对象归谁管说不清，信号槽的连接又都记在对象身份上，身份一旦复制了，连接就全乱了。所以容器和函数参数里放的都是指针，对象的释放靠上面说的对象树。

## qobject_cast 走的是元对象表，不走 RTTI

您手里有了一个 `QObject *`，想知道的是它实际是不是某个子类，写的就是 `qobject_cast<T *>(obj)`。它的本体在 `qobject.h:420–428`，咱们贴出来：

```cpp
    static_assert(QtPrivate::HasQ_OBJECT_Macro<ObjType>::Value,
                    "qobject_cast requires the type to have a Q_OBJECT macro");
    return static_cast<T>(ObjType::staticMetaObject.cast(object));
```

判断的路数是拿目标类型的 `staticMetaObject` 对着对象的元对象往上爬继承链，爬得到的返回指针，爬不到的返回 `nullptr`，`dynamic_cast` 靠的 RTTI 它一步也没走。配套工程里咱们把 `SimpleObject` 的指针转成了 `TaskItem *`，跑出来的就是 `nullptr` 那一行：

```text
qobject_cast 转换成功: "转换测试"
qobject_cast 转换失败（类型不兼容），返回 nullptr
```

上面的 `static_assert` 还告诉了您一条编译期的检查，目标类型没带 `Q_OBJECT` 的话，编译是过不去的，连返回 `nullptr` 的机会都没有。所以 `qobject_cast` 的边界是 QObject 的子类和 QObject 自己，您拿它转普通类的指针，编译期就被拦住了。少了 RTTI 的开销，它的转换比 `dynamic_cast` 快，代价是只认带宏的类。

## setProperty 碰到没登记的名字，就存成动态属性

您调 `obj->setProperty("name", "新值")` 的时候，`"name"` 是登记过的属性，写入走的是元对象给的写函数，换了个没登记的名字（比如 `"assignee"`），走的就完全是另一条路了。实现写在了 `doSetProperty` 里（`qobject.cpp:4295–4348`），它在元对象里找了一遍属性，找不到就把名字追加进一块额外的存储（`qobject.cpp:4314–4321`），然后给对象自己送了一个 `QDynamicPropertyChangeEvent`（`qobject.cpp:4332–4334`），末尾返回的是 `false`。

咱们把两头都跑了一遍，配套工程的输出是这样的：

```text
修改后的名称: "修改后的名称"
动态属性 assignee: "张三"
```

读回来是 `property()` 的活，它查完了元对象，再去额外的存储里找（`qobject.cpp:4356–4373`），`dynamicPropertyNames()` 列出的就只有动态的那批（`qobject.cpp:4385–4390`）。咱们要提醒您动态属性的天花板，它的家在值列表里，改了也不发 NOTIFY 信号，属性绑定和动画系统都认不出它的。想在 QML 里被绑定、想在变更时发信号的属性，您要在类定义里用 `Q_PROPERTY` 声明，读写函数和信号您一样不能省。传一个无效的 `QVariant` 进 `setProperty` 能把动态属性删掉（`qobject.cpp:4307–4311`），文档里也是这么写的。

## propertyCount 把基类的属性一并数进来

您用 `metaObject()->propertyCount()` 数属性，数出来的比类里写的多。配套工程里 TaskItem 自己声明了 `title`、`priority`、`completed` 三条，打印出来的时候，最前面多了一条 `objectName`：

```text
objectName = QVariant(QString, "")
title = QVariant(QString, "学习 Qt 基础")
priority = QVariant(int, 1)
completed = QVariant(bool, true)
```

`propertyCount()` 的实现是一路往基类爬的，superdata 没空它就继续累加的（`qmetaobject.cpp:617–625`），按下标取属性的时候，越界的下标也转交给了基类（`qmetaobject.cpp:1222–1232`）。所以您数出来的是整条继承链的属性，QObject 的 `objectName` 每个对象都带着。您想只要自己声明的那些，从 `propertyOffset()` 开始数就是了。

## 跑一跑配套的工程

咱们给您准备的入门示例是一段控制台程序，六个演示依次走的是创建与类名、属性读写、对象树、`qobject_cast`、任务管理器和动态属性，上面各节的输出都出自它：

```bash
cmake -S src/examples/beginner/01-qtbase/01-qobject-meta-system-beginner -B build/01-qobject-meta-system-beginner
cmake --build build/01-qobject-meta-system-beginner
./build/01-qobject-meta-system-beginner/01-qobject-meta-system-beginner
```

末尾几行是观察析构次序的地方，`TaskManager` 销毁的时候，三个 TaskItem 就照创建的次序跟着走了，而且都发生在 `main` 的返回以前，您一个 delete 都没写。

## 另见

- [速查：QObject](/cheatsheet/01-qtbase/01-qobject-meta-system)，对象树、属性和类型转换的速查卡。
- [手册：信号与槽](/beginner/01-qtbase/02-signal-slot)，`connect` 的写法和几个容易出错的连接场景。
- [手册：内存管理](/beginner/01-qtbase/06-memory-management)，new 和 delete 的安排，对象树之外的智能指针。
- [手册：事件系统](/beginner/01-qtbase/07-event-system)，`QDynamicPropertyChangeEvent` 走的那条事件通道。
- [教程：窗口关了，控件归谁管：QObject 对象树和 C++ 对象寿命](/gui/02-object-collaboration/01-who-owns-the-widgets)，对象树和 C++ 对象寿命怎么对上。
- [教程：自定义一个带通知的属性：Q_OBJECT 与元对象编译器 moc](/gui/02-object-collaboration/05-property-with-notification)，`Q_PROPERTY` 从声明到信号的全过程。
- [教程：从对象名和属性表认识运行时类型，何时需要 qobject_cast](/gui/02-object-collaboration/09-runtime-type-and-qobject-cast)，运行时类型判断的实际用法。
- [源码分析：QObject 元对象系统源码拆解](/expert/01-qtbase/01-qobject-meta-system-expert)，d_ptr、静态元数据表和 metacall 分发的完整拆解。
- [源码分析：对象树与所有权源码拆解](/expert/01-qtbase/21-object-tree-ownership-expert)，setParent 三段式和析构顺序的细节。
- [文档：QObject（Qt 6）](https://doc.qt.io/qt-6/qobject.html)，[The Meta-Object System（Qt 6）](https://doc.qt.io/qt-6/metaobjects.html)，[Object Trees & Ownership（Qt 6）](https://doc.qt.io/qt-6/objecttrees.html)，[The Property System（Qt 6）](https://doc.qt.io/qt-6/properties.html)。
