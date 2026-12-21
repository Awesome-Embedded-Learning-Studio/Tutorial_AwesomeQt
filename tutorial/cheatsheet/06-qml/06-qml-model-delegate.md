---
title: "QML Model/Delegate 速查"
description: "ListModel 怎么建、怎么增删改查，ListView、GridView、Repeater 怎么接模型，C++ 的 QAbstractListModel 怎么递给 QML，咱们按用法逐个讲。"
classes:
  - ListModel
  - ListView
  - GridView
  - Repeater
  - QAbstractListModel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QML Model/Delegate 速查

数据驱动视图的分工，咱们拆成三段看，模型给的是数据，delegate 画一条的模样，视图管了排列和滚动。咱们在本卡里按用法把 API 走一遍，开头是纯 QML 的 `ListModel`，往后是三种视图的接法，最后是 C++ 模型怎么递给 QML。它的表现为什么会这样、哪一步会出事，笔者都写在了手册页里，本页您只看怎么用。

## ListModel：建表和增删改查

字段名您直接写在 `ListElement` 的属性里，值就用 `string`、`number`、`bool` 了：

```qml
import QtQuick

ListModel {
    id: fruitModel
    ListElement { name: "Apple"; color: "#e74c3c"; price: 5.5 }
    ListElement { name: "Banana"; color: "#f39c12"; price: 3.2 }
}
```

运行时的增删改查，五个方法您这样用：

```qml
fruitModel.append({ "name": "Orange", "color": "#f39c12", "price": 4.0 })
fruitModel.set(0, { "price": 6.0 })   // 改第一条
fruitModel.get(1)                     // 读第二条，返回 JS 对象
fruitModel.remove(1)                  // 删第二条
fruitModel.clear()                    // 清空
```

`append` 是加在末尾的，`set` 的头一个参数是行号，`get` 拿回来的是整条数据的对象。字段名咱们建议您在建首条数据时就定好，运行时要改字段名的话得开动态角色，长列表上是会慢的。

## ListView：单列列表

您给 `model` 配一个模型，给 `delegate` 配好了条目模板，滚动它自己就带了：

```qml
ListView {
    width: 300
    height: 200
    model: fruitModel
    spacing: 8
    clip: true

    delegate: Rectangle {
        required property string name
        required property color fruitColor
        width: ListView.view.width
        height: 60
        color: fruitColor
        Text { text: parent.name }
    }
}
```

delegate 里的 `required property` 名字和字段名一致，数据就自动接了进来，`model.name` 的写法也能用。`clip: true` 让超出的部分不画到外面，`spacing` 管条目之间的空隙。字段对不上的时候，控制台就把 `Required property ... was not initialized` 报了出来，您拿报错的名字和字段逐一比对就是了。

## GridView：网格

API 和 `ListView` 是几乎一样的，您多写两个属性定单元格的尺寸：

```qml
GridView {
    width: 300
    height: 200
    model: fruitModel
    cellWidth: width / 3
    cellHeight: 120

    delegate: Rectangle {
        width: GridView.view.cellWidth - 8
        height: GridView.view.cellHeight - 8
        required property string name
        Text { text: parent.name }
    }
}
```

`cellWidth` 和 `cellHeight` 定的是每个格子的大小，delegate 的尺寸您照它们减去留缝来写。数据量大了它也只造看得见的条目，您放心拿它接几百条。

## Repeater：不滚动的小批量

`Repeater` 您严格说起来不算它是视图，它其实是个重复生成器，您把它塞进 `GridLayout` 这类布局里，它就按数据量把条目全造了出来：

```qml
GridLayout {
    columns: 3

    Repeater {
        model: fruitModel

        Rectangle {
            required property string name
            Layout.fillWidth: true
            height: 60
            Text { text: parent.name }
        }
    }
}
```

所以它没有滚动，回收也没有了，几十条以内您用着是最顺手的，数据上千了您就该换 `ListView` 或者 `GridView` 了。

## QAbstractListModel：C++ 模型递给 QML

数据在 C++ 端的时候，您继承 `QAbstractListModel`，亲手实现好了三个虚函数，末了再拿一行上下文属性把它递进去：

```cpp
class FruitModel : public QAbstractListModel
{
    Q_OBJECT
public:
    enum Roles { NameRole = Qt::UserRole + 1, ColorRole };
    int rowCount(const QModelIndex &parent = {}) const override;
    QVariant data(const QModelIndex &index, int role) const override;
    QHash<int, QByteArray> roleNames() const override;
};
```

```cpp
FruitModel fruitModel;
engine.rootContext()->setContextProperty("fruitModel", &fruitModel);
```

`roleNames()` 返回的映射决定您在 QML 里写什么名字，`{NameRole, "name"}` 对出来的就是 `model.name`。改动容器的时候记得 `beginInsertRows()` 和 `endInsertRows()` 要成对写，begin 您在改动以前调，而 end 您就在改动以后调，视图的刷新靠的是它们发出的信号。

## 另见

- [手册：QML Model/Delegate](/beginner/06-qml/06-qml-model-delegate)，roleNames 怎么对上 model.name、条目怎么入池复用、改了数据视图为什么没刷新。
- [手册：C++ 与 QML 互操作](/beginner/06-qml/04-cpp-qml-interop)，属性、类型注册和对象注入。
- [文档：ListView（Qt 6）](https://doc.qt.io/qt-6/qlistview.html)，[GridView（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-gridview.html)，[Repeater（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-repeater.html)，[QAbstractListModel（Qt 6）](https://doc.qt.io/qt-6/qabstractlistmodel.html)。
