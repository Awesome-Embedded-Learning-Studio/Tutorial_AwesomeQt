---
title: "C++ 与 QML 互操作 速查"
description: "QML_ELEMENT 注册类型、Q_PROPERTY 暴露属性、setContextProperty 注入对象、Q_INVOKABLE 跨语言调用、列表模型交给 ListView，笔者按用法逐个讲。"
classes:
  - QQmlContext
  - QAbstractListModel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# C++ 与 QML 互操作 速查

C++ 与 QML 的通道就四样东西，咱们把它按注册类型、暴露属性、注入对象和调用方法的次序过一遍，列表模型的暴露也收在后面了。机制层面的解释笔者都放在手册页里了，本页您只看怎么写。

## 把 C++ 类型注册给 QML：QML_ELEMENT

您想让 QML 里能写 `Counter { }`，就在类声明里加上了 `QML_ELEMENT`，CMake 那边您用 `qt_add_qml_module` 把源文件收进模块，构建时注册就自动完成了：

```cpp
#include <QObject>
#include <QtQml>

class Counter : public QObject
{
    Q_OBJECT
    QML_ELEMENT
    // ...
};
```

```cmake
qt_add_qml_module(myapp
    URI MyApp
    VERSION 1.0
    SOURCES counter.h counter.cpp
    QML_FILES Main.qml
)
```

注册之后您在 QML 里 `import MyApp` 一下，该类型就随您声明了。只想给 QML 一组枚举不让实例化的话，`QML_ELEMENT` 您再配一句 `QML_UNCREATABLE("仅枚举容器")`。

## 把属性暴露给绑定：Q_PROPERTY 三件套

您把属性写成 READ、WRITE、NOTIFY 三件套，QML 里它就能被您读、被您赋值、被您绑定了：

```cpp
Q_PROPERTY(int value READ value WRITE setValue NOTIFY valueChanged)

int value() const { return m_value; }
void setValue(int v) {
    if (v == m_value) return;
    m_value = v;
    emit valueChanged();
}
```

QML 里 `text: counter.value` 读的是 `value()`，赋值走的是 `setValue()`，值变了 NOTIFY 信号一出，绑着它的属性就重算了。setter 里值没变的话您就不发信号，省掉多余的重算。

## 注入现成的对象：setContextProperty

全局唯一的对象您不用注册类型，直接挂一个名字到根上下文上就行了：

```cpp
#include <QQmlApplicationEngine>
#include <QQmlContext>

QQmlApplicationEngine engine;
Counter counter;
engine.rootContext()->setContextProperty("counter", &counter);
```

QML 里咱们不用 import，您写 `counter.value` 就能用了。注入的只是名字和引用，对象的生命周期还归您的代码管，比引擎活得久的要求，您要自己保证。

## 让 QML 调 C++ 方法：Q_INVOKABLE

成员函数您加上 `Q_INVOKABLE`，QML 里就把它当普通函数调了：

```cpp
Q_INVOKABLE void bump() { ++m_value; emit valueChanged(); }
Q_INVOKABLE QString greeting(const QString &name) const;
```

```qml
Button {
    text: "加一"
    onClicked: counter.bump()
}
```

带返回值的方法 QML 直接拿返回值用，参数和返回类型引擎会自动转换的，您不用手写转换代码。耗时的活您别写在 `Q_INVOKABLE` 里，挪去了工作线程，完了发信号回来。

## C++ 发信号，QML 接：Connections

C++ 里 `signals:` 下声明的信号 QML 都能接，`Connections` 的处理器名您按 on 加信号名首字母大写来写：

```cpp
signals:
    void dataReady(const QString &result);
```

```qml
Connections {
    target: counter
    function onDataReady(result) {
        statusLabel.text = result
    }
}
```

工作线程算完了 `emit dataReady(...)`，界面这边咱们的处理器就收到了，跨线程的连接自动排队，不加锁咱们也是安全的。

## 一列数据交给 ListView：QAbstractListModel

C++ 侧您继承 `QAbstractListModel`，把三个函数都填好了，QML 的 ListView 拿它当 model：

```cpp
class TaskModel : public QAbstractListModel
{
    Q_OBJECT
    QML_ELEMENT

public:
    enum Role { TitleRole = Qt::UserRole + 1, DoneRole };
    Q_ENUM(Role)

    int rowCount(const QModelIndex & = {}) const override { return m_tasks.size(); }
    QVariant data(const QModelIndex &idx, int role) const override;
    QHash<int, QByteArray> roleNames() const override {
        return { {TitleRole, "title"}, {DoneRole, "done"} };
    }
};
```

```qml
ListView {
    model: TaskModel { }
    delegate: Row {
        Text { text: model.title }
        CheckBox { checked: model.done }
    }
}
```

`roleNames()` 返回的名字就是 delegate 里 `model.title` 用的名字，自定义角色您从 `Qt::UserRole + 1` 起编。增删行的时候您把 `beginInsertRows()`、`endInsertRows()` 这类通知函数成对调用，视图才知道该刷新了。

## 另见

- [手册：C++ 与 QML 互操作](/beginner/06-qml/04-cpp-qml-interop)，NOTIFY 怎么驱动绑定、注入对象的生命周期、metacall 调用链。
- [手册：属性绑定](/beginner/06-qml/02-property-binding)，QML 侧绑定怎么建立、怎么断、怎么救。
- [文档：QQmlContext（Qt 6）](https://doc.qt.io/qt-6/qqmlcontext.html)，[QML_ELEMENT 等宏（Qt 6）](https://doc.qt.io/qt-6/qqmlintegration-h.html)，[QAbstractListModel（Qt 6）](https://doc.qt.io/qt-6/qabstractlistmodel.html)。
