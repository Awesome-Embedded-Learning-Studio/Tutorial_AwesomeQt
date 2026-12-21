---
title: "C++ 与 QML 互操作：属性、类型注册和对象注入"
description: "Q_PROPERTY 怎么把 C++ 属性接进 QML 的绑定，QML_ELEMENT 的注册走的是哪一步，setContextProperty 注入的对象归谁管，QML 调 C++ 方法走哪条路，C++ 的列表模型怎么喂给 ListView。行为对照 Qt 6.9.1 源码。"
classes:
  - QQmlContext
  - QAbstractListModel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# C++ 与 QML 互操作：属性、类型注册和对象注入

界面您写在 QML 里，数据和业务逻辑咱们扛在 C++ 上，互操作搭的就是两边的通道。带行为的界面组件咱们用 `QML_ELEMENT` 注册成 QML 类型，全局唯一的数据源咱们用 `QQmlContext::setContextProperty()` 注入，属性同步靠 `Q_PROPERTY` 的 NOTIFY 信号，跨语言的调用靠 `Q_INVOKABLE` 和信号。

下面的代码把四样都摆了出来，咱们注册了一个计数器类型，属性带上了通知，方法也留给了 QML 调：

```cpp
#include <QObject>
#include <QtQml>

class Counter : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    Q_PROPERTY(int value READ value WRITE setValue NOTIFY valueChanged)

public:
    Q_INVOKABLE void bump() { ++m_value; emit valueChanged(); }
    int value() const { return m_value; }
    void setValue(int v) { if (v == m_value) return; m_value = v; emit valueChanged(); }

signals:
    void valueChanged();

private:
    int m_value = 0;
};
```

## 属性变了 QML 跟着刷新，靠的是 NOTIFY 信号

您在 C++ 里改了属性，界面上绑着它的 Text 却没有动，回头您检查 setter，一个字也没有写错的。绑定能不能跟着走的问题，秘密就藏在 QML 引擎读属性的动作里。引擎求值绑定表达式的时候读到了 C++ 对象的属性，就会顺手把依赖记了下来，记的正是属性的 NOTIFY 信号（`qv4qobjectwrapper.cpp:371–380`）。捕获的动作落在 `QQmlPropertyCapture::captureProperty()` 上，它给表达式挂了一个守卫，守卫也就连上了通知信号（`qqmljavascriptexpression.cpp:304–334`）。信号一发射了出来，守卫就把表达式拉了起来重算，您的界面就跟着变了。

所以 setter 里您要老老实实发 NOTIFY 信号，值没变的话您就别发，发了绑定就白算一遍。它还是属性暴露给 QML 的必要项，逐条的官方说明，您到文末的文档链接里查。

## QML_ELEMENT 展开是一个 Q_CLASSINFO

您给类加了 `QML_ELEMENT`，QML 里就能像内置类型一样写 `Counter { }` 了。该宏咱们展开来看，就只有两行了（`qqmlintegration.h:45–46`），它给类挂的只是类信息：

```cpp
#define QML_ELEMENT \
    Q_CLASSINFO("QML.Element", "auto")
```

构建期的注册工具读的就是这几样键（`qqmltyperegistrarconstants_p.h:157–171`）。`QML_UNCREATABLE` 挂的是 Creatable 键，理由字符串您写进 UncreatableReason 键里了（`qqmlintegration.h:63–76`），`QML_SINGLETON` 挂的则是 Singleton 键，位置咱们在同一个头文件里也能找到（`qqmlintegration.h:86–99`）。您只想给 QML 一组枚举、不让它实例化的话，`QML_ELEMENT` 加 `QML_UNCREATABLE` 就够了。加载的时候组件就报了错（`qqmlcomponent.cpp:1493–1497`），内容写的是 `Could not load X, as the type is uncreatable`，您写进 `QML_UNCREATABLE` 的理由没有出现在报错里。您把单例当成实例来写，看到的报错就是 `X is a singleton, and cannot be loaded`，两句报错咱们对的都是该段代码。

## setContextProperty 注入的是名字和引用

您手上有一个全局唯一的对象，但不想为它写 QML 类型的声明，就把它挂到上下文的名字上：

```cpp
QQmlApplicationEngine engine;
Counter counter;
engine.rootContext()->setContextProperty("counter", &counter);
```

QML 里您写 `counter.value`，就能拿到它了。QObject 版本的实现只有一行，转手交给了 QVariant 版本（`qqmlcontext.cpp:261–263`）。引擎不接手对象的生命周期，源码注释里写明它不接管 value 的所有权（`qqmlcontext.cpp:256–259`），所以注入的对象您得保证活得比引擎久，对象析构得早了，QML 里剩下的就是悬空指针。引擎自己留了一条 `destroyed` 连接，对象销毁了它就把名字和值摘掉（`qqmlcontext.cpp:247–252`），摘掉防的是崩溃，救不回您的界面。

## 换一次名字，表达式整片重算

您在程序运行中再调一次同名 `setContextProperty()`，走的就不是注册的分支了。新名字您登记的时候，它才进了上下文，并且把表达式整片地刷新（`qqmlcontext.cpp:241–248`），已有的名字只替换值、发一个信号，表达式也就不重算了。名字您要是换着用，每次都会触发整片的刷新，频繁变化的数据走这样的路子就亏了，它把精细的通知换成了全量重算。高频的值您交给 `Q_PROPERTY` 加 NOTIFY，引擎只在属性真变的时候重算绑定。一次要注入多个名字的话，`setContextProperties()` 把表达式摘下来挂了回去，免去了逐个刷新（`qqmlcontext.cpp:273–290`）。

## QML 调 C++ 方法，走的是元对象的 metacall

QML 里您写 `counter.bump()`，引擎就把调用折到了元对象系统上，`QMetaObject::metacall` 以 InvokeMetaMethod 的调用类型进去（`qv4qobjectwrapper.cpp:3072`）。返回值或者参数的类型引擎认不得的话，报错就地抛了出来，内容写的是 `Unknown method return type`（`qv4qobjectwrapper.cpp:2019–2022`）。调用是同步进行的，发生在发起调用的线程上，您在 `Q_INVOKABLE` 方法里做耗时活，界面就卡在原地了。重活您挪去了工作线程，做完了再用信号把结果送回来的，QML 那边咱们用 `Connections` 接。

## C++ 的一列数据交给 ListView

您要在 QML 里显示一批 C++ 数据，就得去写一个 `QAbstractListModel` 的子类，把三个函数一个一个填好了。`rowCount()` 告诉了视图有多少行，`data()` 按角色号返回格子的值，`roleNames()` 把角色号映射成 delegate 里写 `model.name` 用的名字。基类默认的 `roleNames()` 返回的是 DisplayRole 一类内置角色的名字（`qabstractitemmodel.cpp:2656–2662`），自定义角色您得自己覆写它。`data()` 开头您查一下 `index.isValid()`，无效索引您直接访问容器，读出来的就是越界的值。数据行会增删的模型，改容器以前您要用 `beginInsertRows()` 一类的通知函数包起来，`insertRows()` 的约定就是在改动以前调用它（`qabstractitemmodel.cpp:1479`），跳过了它视图不知道行数变了，取出来的数据全是错位的。

## 另见

- [速查：C++ 与 QML 互操作](/cheatsheet/06-qml/04-cpp-qml-interop)，注册、注入、调用和模型暴露的写法速查卡。
- [手册：属性绑定](/beginner/06-qml/02-property-binding)，QML 侧绑定怎么建立、怎么断、怎么救。
- [教程：把 C++ 阅读偏好交给 QML，明确谁拥有对象](/gui/23-qml-from-widgets/04-hand-preferences-to-qml)，带通知的桥和两种所有权的归属。
- [教程：列表怎样复用一套条目外观：模型与委托](/gui/23-qml-from-widgets/06-list-model-and-delegate)，`ListModel` 加 delegate 的用法。
- [源码分析：QObject 元对象系统源码拆解](/expert/01-qtbase/01-qobject-meta-system-expert)，`Q_OBJECT` 背后 moc 生成的元数据。
- [文档：QQmlContext（Qt 6）](https://doc.qt.io/qt-6/qqmlcontext.html)，[qt_add_qml_module（Qt 6）](https://doc.qt.io/qt-6/qt-add-qml-module.html)，[QML_ELEMENT 等宏（Qt 6）](https://doc.qt.io/qt-6/qqmlintegration-h.html)，[暴露 C++ 属性给 QML（Qt 6）](https://doc.qt.io/qt-6/qtqml-cppintegration-exposecppattributes.html)，[QAbstractListModel（Qt 6）](https://doc.qt.io/qt-6/qabstractlistmodel.html)。
