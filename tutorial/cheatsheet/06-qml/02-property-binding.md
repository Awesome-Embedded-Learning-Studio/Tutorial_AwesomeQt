---
title: "属性绑定 速查"
description: "声明式绑定怎么写、绑定被赋值打断后怎么救、Qt.binding() 和 Binding 元素各用在哪，笔者按用法逐个讲。"
classes:
  - QQmlBind
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 属性绑定 速查

属性绑定是 QML 里数据驱动界面的机制，您让冒号右侧出现表达式，绑定就成立了。笔者在本页按用法把建立、保护和修复绑定的写法过一遍，绑定为什么会断、引擎内部怎么处理，笔者的解释都在手册页里，本页您只看怎么写。

## 声明式绑定，冒号右侧写表达式

您在属性声明里写下一个表达式，引擎就把它读到的属性都记下来了，源头变了，您这边的属性就跟着重算：

```qml
import QtQuick

Rectangle {
    id: panel
    property real ratio: 0.5

    width: parent.width * ratio
    color: ratio > 0.8 ? "steelblue" : "lightgray"
}
```

`property real ratio: 0.5` 是您自己声明的属性，您不写初始值的话，数值类型默认给了 0，bool 默认给了 false，string 默认给了空串。表达式右侧您能写运算、三元条件和全局函数，`Math.max(100, parent.width * 0.5)` 这样的写法也是合法的绑定。

## 改有绑定的属性，改它的依赖源

绑定的属性上直接做 JS 赋值，绑定当场就断了，之后源头再变它也不动了。您把会变的量抽成自定义属性，绑定的架子不动，动的只有输入：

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

您点击之后宽度就按 0.3 倍重算了，`width` 的绑定始终活着，父项再变您的界面都跟着走。

## 在 JS 里重建绑定，Qt.binding()

您要在命令式代码里换一条绑定的话，就把您的函数交给 `Qt.binding()`，再把返回的对象赋给属性：

```qml
rect.width = Qt.binding(function() {
    return rect.parent.width * 0.3
})
```

属性得到的是一条新绑定，`parent.width` 变了它照常重算。参数您必须传一个函数，传了别的进去引擎就直接给您抛错。

## 条件性覆盖，Binding 元素

您用 `Binding` 元素的 `when` 做开关，为真时它把 `value` 装到 `target` 的 `property` 上，为假时它把原来的绑定或值还原回去：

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

效果是您把 `compact` 切真宽度就收窄了，切假之后原来的绑定接着工作，JS 里您只需要拨开关。

## 自定义属性的变化处理器，on<属性名>Changed

处理器名字的拼法是固定的，您把属性名加上 `Changed`，前面又补了 `on`，头一个字母换成大写就是它的名字：

```qml
Item {
    property int score: 0

    onScoreChanged: console.log("score:", score)
}
```

写错了它不报错，处理器就是不被调用的，所以您要对一眼大小写。值相同的赋值不触发处理器，旧值在处理器里是拿不到的，您要旧值的话就自己留一个属性存。

| 写法 | 用在哪 | 效果 |
| --- | --- | --- |
| `width: expr` | 值要跟着别的属性走 | 源头一变就重算 |
| 改依赖源属性 | 点击、交互要改绑定的值 | 绑定活着，只换输入 |
| `Qt.binding(fn)` | JS 里要换绑定表达式 | 属性上装上一条新绑定 |
| `Binding` + `when` | 条件成立时覆盖，撤了还原 | 声明式的条件接管 |
| `onXxxChanged` | 属性变了要执行动作 | 值真变了才触发 |

## 另见

- [手册：属性绑定](/beginner/06-qml/02-property-binding)，赋值怎么打断绑定、when 撤了怎么还原、绑定循环怎么报。
- [文档：Binding QML 类型（Qt 6）](https://doc.qt.io/qt-6/qml-qtqml-binding.html)
- [文档：QML 对象属性（Qt 6）](https://doc.qt.io/qt-6/qtqml-syntax-objectattributes.html)
