---
title: "QML Model/Delegate：数据怎么长成界面，条目怎么被复用"
description: "ListModel 的增删改查落到引擎里的哪几行，delegate 里的 model.name 从哪来，改了 C++ 数据视图为什么没刷新，滚出视野的条目是被销毁了还是进了回收池。行为对照 Qt 6.9.1 源码。"
classes:
  - ListModel
  - ListView
  - GridView
  - Repeater
  - QAbstractListModel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QML Model/Delegate：数据怎么长成界面，条目怎么被复用

咱们把 QML 里画列表的机制一个个看，模型这一段管的是给数据，delegate 那一段管的是画一条数据，视图管了排列、滚动和回收。您的数据留在纯 QML 里的时候，模型用 `ListModel` 就够了，而数据搬到了 C++ 端，咱们就换 `QAbstractListModel` 来当。视图这边的话，单列的列表您交给 `ListView`，网格您交给 `GridView`，不滚动的小批量就归 `Repeater`。

咱们摆一个能跑的最小组合，也就是您写一个 `ListModel`，再配上了 `ListView` 的外衣：

```qml
import QtQuick

ListModel {
    id: fruitModel
    ListElement { name: "Apple"; color: "#e74c3c"; price: 5.5 }
    ListElement { name: "Banana"; color: "#f39c12"; price: 3.2 }
}

ListView {
    width: 300
    height: 200
    model: fruitModel
    delegate: Text { text: model.name }
}
```

## ListModel 的增删改查在引擎里怎么走

您在 QML 里写下的 `append()`、`set()`、`remove()`、`clear()`、`get()`，它们都是 `QQmlListModel` 的方法，它们的入口在 `qqmllistmodel.cpp` 里，咱们都能给您对上行号，`clear()` 在 `2404` 行了，`remove()` 在了 `2416` 行，`append()` 在了 `2620` 行，`get()` 在了 `2701` 行，`set()` 在了 `2743` 行。真正的数据操作落在 `ListModel::append(QV4::Object *)`（`qqmllistmodel.cpp:769`）和 `ListModel::set(int, QV4::Object *, QVector<int> *)`（`qqmllistmodel.cpp:571`）里，而每次改动都会带出一个角色列表，视图靠了它才知道该更新哪几条。

咱们要提醒您留意角色表定下的时机，它是在建首条数据的时候定下来的。引擎拿 `ListElement` 的属性名当角色名，`roleNames()` 把名字和编号对了起来（`qqmllistmodel.cpp:2324`）。您要是想让运行时也能改字段名的话，您就得显式调一下 `setDynamicRoles(true)`，不过这么一开，每条数据都要查一遍名字来找编号的，长列表上它是会慢下来的，官方文档在 ListModel 的说明里也这么提醒过。所以字段名定了以后咱们建议别再改。

## delegate 里的 model.name 从哪来

模型交回来的其实是一串编号加数据，而您在 delegate 里写的却是 `model.name`，中间那一步的翻译，是 `ListView` 包上去的 `QQmlDelegateModel` 替您做的。它创建每条 delegate 的时候，会把模型项的属性逐个和 delegate 声明的 `required property` 对号，对上了就装一条属性到属性的绑定（`qqmldelegatemodel.cpp:941–988`）：

```cpp
if (wasInRequired) {
    QQmlAnyBinding binding;
    binding = new QQmlPropertyToPropertyBinding(
            engine, itemOrProxy, QQmlPropertyIndex(i),
            targetProp.object(), targetProp.index());
    binding.installOn(targetProp);
}
```

所以您只要在 delegate 里写 `required property string name`，名字和模型的字段一致，数据就自动流进来了。而对不上的时候，有个明确的报错等着您，引擎把它写成了 `Required property %1 was not initialized`（`qqmlcomponent.cpp:1846`），意思是模型里找不到您的角色，而属性一直空着。您碰到它的时候，就把它和 `roleNames()` 返回的名字逐一比对，多半是拼写差了一截。

您不写 `required property` 也能用 `model.name`，走的是上下文对象的老路，不过 required 的写法多了一层静态检查，工具能替您查出名字对没对上，新代码咱们建议照 required 走。

## 改了 C++ 的数据，视图没刷新

数据搬进 `QAbstractListModel` 之后了，您改的是自己手里的容器，而视图并不知道，除非您发了信号告诉它。配对的函数是 `beginInsertRows()` 和 `endInsertRows()`，前者把您的改动压进栈里，接着就发出了 `rowsAboutToBeInserted`（`qabstractitemmodel.cpp:2893–2900`），后者弹了栈并发出 `rowsInserted`（`qabstractitemmodel.cpp:2912–2916`），delegate 的创建和销毁就挂在了它们上面。删除您要用 `beginRemoveRows()` 和 `endRemoveRows()`（`qabstractitemmodel.cpp:2948`），整体重置还有 `beginResetModel()` 一对等着您。

```cpp
void FruitModel::addFruit(const QString &name, double price)
{
    beginInsertRows(QModelIndex(), m_fruits.size(), m_fruits.size());
    m_fruits.append({name, price});
    endInsertRows();
}
```

顺序咱们要单独说，begin 那句要在您改动容器以前调，而 end 那句就跟着改动走，它们把改了哪些行包成一个完整的区间。您要是只动了容器、忘了这对函数，视图就收不到任何的信号，界面停在了旧数据上，您去查“改了没反应”的现象，十有八九漏的是它。

## 把模型递给 QML 的两种姿势

引擎要认得您的模型，您就得把对象递进去。常见的路是 `QQmlContext::setContextProperty()`（`qqmlcontext.cpp:213`、`qqmlcontext.cpp:261`），咱们在 `main.cpp` 里写上一行，QML 里就能直接写 `model: fruitModel` 了：

```cpp
FruitModel fruitModel;
engine.rootContext()->setContextProperty("fruitModel", &fruitModel);
```

其实它用起来省事，可名字查找是有隐患的，您给的名字挂在根上下文里，全局都是能看见的，重名了您排查起来就费劲。所以官方在头文件说明里改过口风，`qqmlcontext.cpp:273–275` 那句注释建议您用单例或者常规的对象属性来注入。已经写好的 `setContextProperty` 咱们不劝您急着翻掉，新工程挑单例就是了。

## Repeater 全量实例化，视图才管回收

您把同一个模型分别交给 `Repeater` 和 `ListView`，数据一多了，内存的表现就差得很远，咱们一起看。`Repeater` 的 `componentComplete()` 里面直接调了 `regenerate()`（`qquickrepeater.cpp:365–372`），把模型里的每一条都实例化出来，它没有可见区域的概念，几十条以内它是最省事的，上千条就把界面拖沉了。

而 `ListView` 和 `GridView` 只造您看得见的那些条目，四周留了一条缓冲带，缓冲带的宽度由 `cacheBuffer` 控制，出厂值是 320 像素的（`qquickitemview.cpp:16–18`）。条目滚出了可见区域，视图就调了 `releaseItem()` 把它交还给模型（`qquickitemview.cpp:2529`），至于它是被销毁还是进了池，咱们下面一节看。

## 滚出视野的条目，销毁还是进池

条目滚出了可见区域之后，视图的回收函数 `releaseItem()` 把它交给了模型层，模型层的 `release()` 会查一个标志（`qqmldelegatemodel.cpp:588–606`）：您的视图开着 `reuseItems`，对象就不销毁了，塞进了回收池并发 `itemPooled`，返回了 `Pooled`。标志没开的话走 `destroyCacheItem()`，对象当场拆掉了，返回的是 `Destroyed`。进了池的条目只是被藏了起来（`qquickitemview.cpp:2554–2556`，咱们看到它调的是 `setVisible(false)`），对象和里面的数据都还在。

```cpp
if (reusableFlag == QQmlInstanceModel::Reusable) {
    removeCacheItem(cacheItem);
    m_reusableItemsPool.insertItem(cacheItem);
    emit q_func()->itemPooled(cacheItem->index, cacheItem->object);
    return QQmlInstanceModel::Pooled;
}
```

其实 `reuseItems` 是个开关，出厂的时候它是关着的，而它其实改的就是回收的走法，您调 `setReuseItems(true)` 打开它，改的正是那个标志（`qquickitemview.cpp:708–727`）。长列表上您把它打开，滚动的创建开销能省下一大截，咱们觉得这一句是值得写的。

省出来的开销背后，有一个您容易写错的地方。池里的条目对象还活着，被复用的时候只是换了数据，所以 delegate 里的 `Component.onCompleted` 和 `Component.onDestruction` 数的是条目实例的生灭，跟数据是对不上号的。您要做的初始化如果得跟着数据走，就把它写在字段的变化信号里，或者靠 required property 的绑定带进来。模型析构的时候池会整个排空（`qqmldelegatemodel.cpp:188`），到了那一步，`onDestruction` 才对得上数据的终点。

## delegate 写多重，滚动就多沉

回收池替您省的是创建次数，而单次创建的代价还压在 delegate 自己身上。您在 delegate 里套的层数越深，绑定表达式越多的话，每滚进一条新数据要算的东西就越多，掉帧就从这里开始了。高度要是能固定的，您就把它固定下来，视图排布时不必等每条的度量回来，缓冲带里预创建的那几条也能更快就位。滚动发卡的时候，咱们建议您从减层和固定高度两处入手，见效是最快的。

## 另见

- [速查：QML Model/Delegate](/cheatsheet/06-qml/06-qml-model-delegate)，ListModel、ListView、GridView、Repeater 和 C++ 模型的用法速查。
- [手册：C++ 与 QML 互操作](/beginner/06-qml/04-cpp-qml-interop)，属性、类型注册和对象注入。
- [手册：Qt Quick Controls](/beginner/06-qml/03-qtquick-controls)，窗口骨架、点击链路和样式选择。
- [教程：列表怎样复用一套条目外观：模型与委托](/gui/23-qml-from-widgets/06-list-model-and-delegate)，滚动时条目怎样入池和复用。
- [教程：同一份通讯录，用 QListWidget 还是独立数据模型](/gui/11-views-of-one-dataset/01-qlistwidget-or-own-model)，该不该自己写模型。
- [文档：ListView（Qt 6）](https://doc.qt.io/qt-6/qlistview.html)，[GridView（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-gridview.html)，[Repeater（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-repeater.html)，[QAbstractListModel（Qt 6）](https://doc.qt.io/qt-6/qabstractlistmodel.html)，[QAbstractItemModel（Qt 6）](https://doc.qt.io/qt-6/qabstractitemmodel.html)，[QQmlContext（Qt 6）](https://doc.qt.io/qt-6/qqmlcontext.html)。
