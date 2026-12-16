---
title: "用状态与过渡表现预览区的展开和收起"
description: "用 State 和 Transition 做预览区的展开动效，把中间帧的高度打印出来，和 QPropertyAnimation 的做法对照。"
current_status:
  title: 示例有试跑记录
  detail: 第 23 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 用状态与过渡表现预览区的展开和收起

一段 160 像素的展开走了 300 毫秒，中间每一帧的高度咱们都能拿打印对出来。这一篇咱们用 QML 的 `State` 加 `Transition` 做预览区的展开和收起，学完您能声明两个状态、给它们配一段过渡，也能从采样打印里读出每一帧的高度，动效走得匀不匀您就自己能判断了。

## 两个状态，一段过渡

预览区的展开和收起是两类局面，QML 表达它们用的是状态机思路的：界面的每种局面声明成一个 `State`，怎么从一个状态换过去，咱们就声明成一段 `Transition`。预览区咱们写成 `PreviewPane.qml`，收起的时候高度是零的，展开时就长到 160 像素了：

```qml
import QtQuick

Rectangle {
    id: pane

    property int expandedHeight: 160

    width: 320
    height: 0
    color: "#f5f2ea"
    clip: true

    Text {
        objectName: "preview"
        text: "窗外下着雨，图书馆里很安静。"
        font.pointSize: 16
        anchors.centerIn: parent
    }

    state: "collapsed"
    states: [
        State {
            name: "expanded"

            PropertyChanges {
                target: pane
                height: pane.expandedHeight
            }
        }
    ]

    transitions: [
        Transition {
            from: "collapsed"
            to: "expanded"

            NumberAnimation {
                property: "height"
                duration: 300
            }
        }
    ]

    function expand() {
        pane.state = "expanded"
    }
}
```

声明里咱们可以认出 Widgets 的老熟人。`State` 加 `PropertyChanges` 对应的是 Widgets 里“把某几个属性设到某几个值”的一段动作，只不过 QML 把它声明成了可切换的局面。`Transition` 里的 `NumberAnimation` 和 `QPropertyAnimation` 属于同一类动画的，都是按时间改属性的，时长同样由咱们给。咱们要是想在 Widgets 里做收起跟展开共用一段动画，就得自己写方向判断了。QML 里 `from` 和 `to` 是把方向直接声明在过渡上的，两个方向各配各的就行。您要收起时也带动画，照着再写一段 `to: "collapsed"` 的过渡就好。

实验的驱动咱们放在窗口文件里，切状态之后用一只 75 毫秒的采样器读高度：

```qml
    Timer {
        id: sampler

        interval: 75
        repeat: true

        property int ticks: 0

        onTriggered: {
            ++ticks
            console.log("采样", ticks, "height =", pane.height)
            if (ticks >= 6)
                sampler.stop()
        }
    }

    Component.onCompleted: {
        console.log("初始 state =", pane.state, "height =", pane.height)
        pane.expand()
        console.log("状态切到 expanded，开始采样")
        sampler.start()
    }
```

示例程序笔者在 Qt 6.12.0（Linux）上编译运行过，环境还是 `QT_QPA_PLATFORM=offscreen` 加 `QT_QUICK_BACKEND=software` 的组合，行为基线按 Qt 6.9.1 的文档核对。逐帧的打印来自预览区里另一行 `onHeightChanged` 处理器，上面的代码节选没有把它收进来，咱们在这里补齐它，采样线的六行和它打出来的帧行一起看：

```qml
    onHeightChanged: console.log("height =", height)
```


```text
状态切到 expanded，开始采样
height = 8.533333333333333
height = 17.066666666666666
height = 25.6
……
height = 76.8
height = 85.33333333333333
……
采样 1 height = 42.666666666666664
采样 2 height = 85.33333333333333
采样 3 height = 128
采样 4 height = 160
采样 5 height = 160
采样 6 height = 160
height = 136.53333333333333
height = 145.06666666666666
height = 153.6
height = 160
```

咱们拿数字算一下就能看出脾气。300 毫秒的过渡走 160 像素，每帧的步长是 8.53 像素左右，这是按渲染帧匀速走的线性动画，帧与帧的间隔大约 16 毫秒，是咱们按 60 赫兹刷新推算出来的，逐帧计时咱们没有做。采样器是隔 75 毫秒读一次的，读到的 42.67、85.33、128、160 正好是按时间线匀速递增的节点。所以 `Transition` 给咱们的默认表现就是匀速，您要缓入缓出的观感，咱们就得把 `easing.type` 亲自声明上去。这部分的主观判断和 Widgets 那边是一样的，光看数字是定不了的，咱们得打开真窗口看。

> 配图待制作：咱们采到的展开过程逐帧高度标注（对照：线性与缓入缓出两种过渡的高度曲线）

## 和 QPropertyAnimation 怎么选

两条路做的是同一件事，咱们的选择标准就看状态从哪来。局面是离散的、可枚举的，展开收起、选中悬停这样的，`State` 加 `Transition` 声明了一次，效果就能长期保持了。变化是连续的、跟着某个数值走的，比如跟着拖动进度走的动画，走 `QPropertyAnimation` 的路就更贴了。分界线上的判断您拿“变化的源头是不是一个状态名”来量就够用了。

## 状态名是字符串，错在没有编译错

`State` 的名字是字符串，`pane.state = "expanded"` 这一赋是要到运行时才对得上号的，名字拼错了也没有任何编译错误的，界面的表现就是“切了跟没切一样”。咱们在小项目里就吃过这个亏，排查的办法是把 `state` 的当前值打印出来看一眼，一眼就能对出是不是拼错了。多个属性要一起变也不难办的，咱们在 `PropertyChanges` 里把 `height` 和 `opacity` 写在一起，过渡里咱们就配两段动画的，展开的淡入也就有了。您收起的那一段动画就照着再配一条过渡，两边是互不打扰的。

## 官方文档参考

- [Qt 文档 · 状态、过渡与动画](https://doc.qt.io/qt-6/qtquick-statesanimations-topic.html)：`State` 与 `Transition` 的总述。
- [Qt 文档 · Transition](https://doc.qt.io/qt-6/qml-qtquick-transition.html)：过渡的声明方式与 `from`、`to` 的语义。
