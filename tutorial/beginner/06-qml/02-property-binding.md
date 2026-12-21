---
title: "属性绑定：绑定怎么建立、怎么断、怎么救"
description: "声明式绑定和命令式赋值的分界，一条 JS 赋值怎么打断绑定，Qt.binding() 和 Binding 元素怎么救，变化通知和绑定循环。行为对照 Qt 6.9.1 源码。"
classes:
  - QQmlBind
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 属性绑定：绑定怎么建立、怎么断、怎么救

属性绑定是 QML 里数据驱动界面的那层机制。您在冒号右侧写下一个表达式，引擎就记下了它读到的属性，源头的值一变，您这边的属性就重新求值了。和它分工的是信号处理器，`on<属性名>Changed` 管的是属性变了之后您要执行的动作，绑定管的是属性的值始终等于表达式。

绑定不需要额外的代码去建立，您在属性声明里让冒号右侧出现表达式，绑定就成立了：

```qml
import QtQuick

Rectangle {
    id: panel
    property real ratio: 0.5

    width: parent.width * ratio
    color: ratio > 0.8 ? "steelblue" : "lightgray"
}
```

## 一条 JS 赋值就把绑定断掉

您在声明里写了 `width: parent.width * 0.5`，又在某个 JS 函数里写了 `rect.width = 150`，赋值那一下绑定就没了。后面父项的宽度再怎么变，您的 `width` 都停在了 150 上，引擎不会给您报错，也不给您提示。

源头在 JS 属性赋值的路径里。引擎见到对 QML 对象属性的赋值，咱们看到它头一件事就是把旧绑定从属性上摘下来（`qv4qobjectwrapper.cpp:714`），摘的动作最终落在 `QQmlPropertyPrivate::removeBinding` 上（`qqmlproperty.cpp:833–865`）。走 `QQmlPropertyPrivate::writeValueProperty` 的属性写入也是同一个待遇，写值以前旧绑定就已经删掉了（`qqmlproperty.cpp:1254–1263`、`1303`）。绑定表达式本身是没有存档的，摘了就找不回来，所以您只能靠自己的写法去保住它。

## 救法是改依赖源，目标属性一行不动

给一个绑定了 `parent.width * 0.5` 的矩形做点击变窄，您直接写 `rect.width = 150`，绑定就断在上一节说的路径里。咱们换个写法，把表达式的输入抽成一个自定义属性，绑定的架子不动，动的只有输入：

```qml
Rectangle {
    id: rect
    property real widthFactor: 0.5

    width: parent.width * widthFactor

    MouseArea {
        anchors.fill: parent
        onClicked: rect.widthFactor = 0.3
    }
}
```

`widthFactor` 是您自己声明的新属性，您给它赋值的时候没有绑定可断，所以 `width` 的绑定始终活着，值跟着重算了。您以后写带绑定的属性时，会变的量您就抽成属性，您的 JS 代码就只碰这些输入属性。

## 要在代码里换绑定，用 Qt.binding()

有时候您确实要在命令式代码里换一条绑定，比如按模式切换宽度的算法。`Qt.binding(function)` 返回的是一个代表绑定的对象（`qqmlbuiltinfunctions.cpp:1659–1662`），创建它的时候参数若不是函数，它就直接给您抛错（`qqmlbuiltinfunctions.cpp:1699–1713`）。您把这个对象赋给属性，咱们顺着赋值路径看，它见到的是绑定函数，就会为您创建一条新绑定装上去（`qv4qobjectwrapper.cpp:679–684`）：

```qml
Rectangle {
    id: rect

    function setCompact(compact) {
        if (compact)
            rect.width = Qt.binding(function() {
                return rect.parent.width * 0.3
            })
        else
            rect.width = Qt.binding(function() {
                return rect.parent.width * 0.5
            })
    }
}
```

咱们比较一下两种赋值就分得清了，普通数字过去了绑定就没了，绑定对象过去情况就不一样了，属性对咱们来说还是活的，`parent.width` 变了照样重算。

## Binding 元素管条件覆盖，when 撤了还能还原

您想让一个属性被条件性地接管，`Binding` 元素就是干这个的。它的 `when` 是开关（`qqmlbind.cpp:448–465`），为真时它把 `value` 装到 `target` 的 `property` 上，为假时它把之前的东西还回去。默认的还原规则是 `RestoreBindingOrValue`，原来的属性上挂着绑定就还原绑定，您挂的是普通值它就还原值（`qqmlbind.cpp:693–708`），`Binding` 元素自身销毁的时候也走了一次还原（`qqmlbind.cpp:433–434`）：

```qml
Item {
    id: root
    property bool compact: false

    Rectangle {
        id: rect
        width: parent.width * 0.5

        Binding {
            target: rect
            property: "width"
            value: parent.width * 0.3
            when: root.compact
        }
    }
}
```

您把 `compact` 切到真，您的 `width` 就收窄了，您切回假，原来的 `parent.width * 0.5` 绑定就被还原回去接着工作了。您在声明里就能把整套覆盖逻辑读完，JS 代码里就只剩一个 `compact` 开关了。

## 属性变了想执行动作，用 on<属性名>Changed

每个属性都自带了一条变化信号，处理器的名字有固定的拼法。属性名追加 `Changed` 之后就变成了信号名，您在前面再补上 `on`，头一个字母换成大写就是处理器的名字了，咱们要找的两个转换写在 `propertyNameToChangedSignalName` 和 `propertyNameToChangedHandlerName` 里（`qqmlsignalnames.cpp:91–103`）。您声明了 `property int score`，对应的处理器就得写成 `onScoreChanged`，写错了它不报错，只是您的处理器永远不被调用：

```qml
Item {
    property int score: 0

    onScoreChanged: console.log("score:", score)
}
```

赋一个和当前值相同的值，处理器是不会来的。自定义属性的写入路径把常见类型逐个比较了新旧值，int、bool、real、string 咱们看到的都是比完再写入（`qqmlvmemetaobject.cpp:947–961`），结果相同的话它就不激活信号（`qqmlvmemetaobject.cpp:1042–1043`）。旧值在处理器里是拿不到的，您要旧值的话就自己留一个影子属性，收尾的时候您把新值存进去。

## 表达式绕回自身，引擎报绑定循环

绑定的求值带一个正在求值标志，表达式求值期间同一绑定又被触发了，引擎就不再求值了，改报给您一条 `Binding loop detected for property`（`qqmlbinding.cpp:142–151`），消息把属性名和表达式的定义位置都念出来（`qqmlbinding.cpp:171–175`）。循环内的求值被丢掉了，您的属性就停在旧值上。您写绑定的时候别让表达式反过来碰到目标属性，两头要互相影响的场景，您就用两个单向通道加条件去搭，两条方向您别都塞进一条表达式里。

## 绑定被覆盖时，引擎能提前喊给您听

日志类别 `qt.qml.binding.removal` 在两个地方注册了（`qqmlbind.cpp:34`、`qv4qobjectwrapper.cpp:52`），warning 级别是默认开的，info 是关的，所以覆盖绑定的消息您平时一条也看不到。您把 info 打开，JS 赋值覆盖绑定的时候引擎就会发一条，写明您在哪个文件哪一行覆盖了哪个属性的哪条绑定，消息里连原来绑定的出处都带着（`qv4qobjectwrapper.cpp:690–708`）。联调期您在 C++ 入口放一句过滤器规则，把您的主要交互路径跑一遍，报出来的每一条都对照看看，是您有意覆盖的，还是手滑写进去的：

```cpp
QLoggingCategory::setFilterRules(
    QStringLiteral("qt.qml.binding.removal.info=true"));
```

## 另见

- [速查：属性绑定](/cheatsheet/06-qml/02-property-binding)，写绑定、改绑定和 Binding 元素的速查卡。
- [手册：QML 语法与类型系统](/beginner/06-qml/01-qml-syntax-basics)，对象声明和属性的类型从哪来。
- [教程：属性绑定和信号处理各适合表达哪一种变化](/gui/23-qml-from-widgets/02-binding-versus-signal)，字号预览窗里两类变化怎么分工。
- [教程：用 QML 重新描述字号预览窗，辨认对象、属性和作用域](/gui/23-qml-from-widgets/01-qml-redescribe-font-preview)，QML 对象树的读法。
- [源码分析：QML 信号桥——notifyList 快通道与 V4 调用链](/expert/code-index/qtdeclarative/qml-signal-bridge)，onXxxChanged 处理器被调用的链路。
- [文档：Binding QML 类型（Qt 6）](https://doc.qt.io/qt-6/qml-qtqml-binding.html)
- [文档：QML 对象属性（Qt 6）](https://doc.qt.io/qt-6/qtqml-syntax-objectattributes.html)
