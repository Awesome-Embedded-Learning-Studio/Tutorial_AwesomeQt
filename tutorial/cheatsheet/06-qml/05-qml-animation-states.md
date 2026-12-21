---
title: "QML 动画与状态机 速查"
description: "on 写法、Behavior on、State 加 Transition、串行并行动画的声明写法，笔者按用法逐个讲。"
classes:
  - PropertyAnimation
  - NumberAnimation
  - ColorAnimation
  - SequentialAnimation
  - ParallelAnimation
  - Behavior
  - State
  - Transition
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QML 动画与状态机 速查

动画类型的声明都在 QtQuick 导入里，您挑一个写出来，属性的变化就带上了过渡。笔者在本页按用法把常碰的几个讲了一遍，机制和源码的对应关系放在手册页里，本页您只看怎么写。

## 数值属性动画：NumberAnimation

常见的数值属性是 `x`、`y`、`width`、`opacity`、`scale`，您拿动画处理它们的时候用 `on` 语法把动画顶在属性的声明上，加载完了它就自己跑：

```qml
import QtQuick

Rectangle {
    NumberAnimation on x {
        from: 50
        to: 400
        duration: 800
        easing.type: Easing.OutCubic
    }
}
```

`duration` 您不写的话，默认的时长是 250 毫秒，`easing.type` 定的是加速曲线，`Easing.OutCubic` 是起步快而收尾慢的。`from` 不写的话从当前的值起步，`loops: Animation.Infinite` 让它循环地放，`alwaysRunToEnd: true` 让它停的时候放完了这一轮。

## 颜色属性动画：ColorAnimation

`color` 属性您换成 `ColorAnimation`，它是针对颜色的专门版本，声明的写法和数值的一样：

```qml
Rectangle {
    color: mouseArea.pressed ? "#e74c3c" : "#3498db"

    ColorAnimation on color {
        duration: 200
    }

    MouseArea { id: mouseArea; anchors.fill: parent }
}
```

`from` 和 `to` 都不写的话，起点和终点取的是属性变化前后的值。咱们看到的插值是在 RGB 三个通道上各算各的，您做邻近色之间的过渡，效果是自然的。

## 属性一变就自动过渡：Behavior on

您不想写触发逻辑，就给属性挂一个 `Behavior on` 的声明，之后绑定更新、赋值引起的变化都自动带上了动画：

```qml
Rectangle {
    radius: pressed ? 20 : 8

    Behavior on radius {
        NumberAnimation { duration: 150; easing.type: Easing.OutCubic }
    }

    MouseArea { id: mouseArea; property bool pressed: containsPress }
}
```

而一个属性身上只能挂一个 Behavior。组件加载时的初始赋值是不带动画的，您不用担心进场的时候齐齐动一遍。

## 状态和切换动画：State 加 Transition

界面的多种形态您写成具名状态，切换的时候改一句 `state = "expanded"`，过渡的动画交给 Transition 去放：

```qml
Rectangle {
    id: panel
    width: 300
    height: 60
    color: "#2c3e50"

    states: [
        State {
            name: "expanded"
            PropertyChanges { target: panel; height: 200 }
            PropertyChanges { target: content; opacity: 1.0 }
        }
    ]

    transitions: Transition {
        NumberAnimation { property: "height"; duration: 300 }
        NumberAnimation { property: "opacity"; duration: 300 }
    }

    Text { id: content; opacity: 0; text: "详情内容" }
}
```

`state` 设回空字符串就是回到了默认状态，`PropertyChanges` 提到的属性恢复了原值。上面的 Transition 没写 `from` 和 `to`，正向和反向的切换它都接，反着播是自动成立的。写了 `from`、`to` 或者用了 `SequentialAnimation` 的，反向要走同一条过渡就非补 `reversible: true` 不可了。`from` 和 `to` 还支持您用逗号写多个状态名，`"*"` 通配的是所有的状态。

## 串行和并行：SequentialAnimation 与 ParallelAnimation

多步的编排您用 `SequentialAnimation`，成员一个接一个地播。几个属性同时变的话您用 `ParallelAnimation`，成员是同时开跑的：

```qml
SequentialAnimation {
    NumberAnimation { target: box; property: "scale"; to: 1.3; duration: 150 }
    NumberAnimation { target: box; property: "scale"; to: 1.0; duration: 200 }
}
```

嵌套是自由的，串行里放并行也是合法的。而进了组合的成员动画不能单独启停，启停的调用只对着整个组合来用。写在 Transition 里的动画默认就是并行的，您不用再包一层。

## 常用类型速览

| 类型 | 用在哪 | 关键属性 |
| --- | --- | --- |
| `NumberAnimation` | 数值属性插值 | `from`、`to`、`duration`、`easing.type` |
| `ColorAnimation` | 颜色属性插值 | 同上 |
| `PropertyAnimation` | 通用属性动画 | 另有 `target`、`property`、`properties` |
| `Behavior` | 属性变化自动过渡 | `on 属性名` |
| `State` | 一批属性改动 | `name`、`PropertyChanges` |
| `Transition` | 状态切换动画 | `from`、`to`、`reversible` |
| `SequentialAnimation` | 串行组合 | 成员依次播放 |
| `ParallelAnimation` | 并行组合 | 成员同时播放 |

## 另见

- [手册：QML 动画与状态机](/beginner/06-qml/05-qml-animation-states)，on 写法、Behavior 的拦截入口和 Transition 的挑选机制。
- [文档：动画与状态主题页（Qt 6）](https://doc.qt.io/qt-6/qtquick-statesanimations-topic.html)，[PropertyAnimation](https://doc.qt.io/qt-6/qml-qtquick-propertyanimation.html)，[Behavior](https://doc.qt.io/qt-6/qml-qtquick-behavior.html)。
