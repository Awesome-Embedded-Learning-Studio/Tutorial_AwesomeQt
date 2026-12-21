---
title: "QML 动画与状态机：插值动画、Behavior 和状态切换"
description: "on 写法的动画为什么自己会跑，NumberAnimation 和 ColorAnimation 的差别在哪一层，Behavior 在属性写值的路上拦了什么，状态怎么撤销改动，Transition 按什么挑、reversible 的默认值。行为对照 Qt 6.9.1 源码。"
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
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QML 动画与状态机：插值动画、Behavior 和状态切换

QML 的动画类型都住在 QtQuick 导入里，您声明一个动画对象，它就按时间把一个属性从起点值一路挪到终点值的。Behavior 管的是属性一变就自动过渡，State 和 Transition 管的是成批的界面变化怎么动起来，所以本页把它们放在一起讲。和 QtWidgets 里用 `QPropertyAnimation` 配定时器的写法相比，咱们这里的动画和属性绑定长在一起的，绑定的旁边就能挂一个。

最常用的写法是 `on` 语法，动画直接顶在属性的声明上，十行以内您就能摆出一个来回减速的动画：

```qml
import QtQuick

Rectangle {
    width: 80
    height: 80
    color: "#3498db"

    NumberAnimation on x {
        from: 50
        to: 400
        duration: 800
        easing.type: Easing.OutCubic
    }
}
```

## on 写法不用您喊开始，目标定了它自己就跑

显式的写法是给动画填上 `target` 和 `property`，您把 `running` 设成真了它才动。`on` 写法走的是另一条路：动画被引擎当成了属性值源，引擎把目标属性交给它的时候，它自己就调用了 `setRunning(true)`（`qquickanimation.cpp:590–596`）。所以上面的矩形加载完就开始动，您一行启动代码都不用写的。

`duration` 您不写 duration 的话，默认的时长是 250 毫秒（`qquickanimation.cpp:2045`）。`easing` 属性的背后就是一个 QEasingCurve（`qquickanimation_p.h:238`），`Easing.Linear` 是匀速的，`Easing.OutCubic` 是起步快而收尾慢。同一段距离同样的时长，曲线不同您的手感差很多，所以咱们建议您把曲线当成参数来调。

## NumberAnimation 和 ColorAnimation 只是换了插值器

`PropertyAnimation` 是它们共同的基类，`from`、`to`、`duration`、`easing`、`target`、`property` 这些属性全在它的身上（`qquickanimation_p.h:235–243`）。`NumberAnimation` 做的事情只有一件，构造的时候把插值器换成了 qreal 的（`qquickanimation.cpp:1359`），而 `ColorAnimation` 换的是 QColor 的（`qquickanimation.cpp:774–780`）。插值器决定的是中间值怎么算，`x` 这类数值属性您用 `NumberAnimation`，`color` 属性您用 `ColorAnimation`，`font.pixelSize` 和 `scale` 也归数值的一管。

## 颜色的过渡走的是 RGB 三个通道

您让红色变绿色，中途看到的颜色是发暗发灰的，这是插值算法决定的。Qt 注册的颜色插值函数对红、绿、蓝、透明度四个分量各按进度算中间值（`qguivariantanimation.cpp:15–21`），注册的入口在程序启动时就执行了（`qguivariantanimation.cpp:28–30`）。红是 255、0、0 而绿是 0、255、0，进度过半的时候两个通道都在 127 左右，出来的就是暗灰的颜色。

想要过渡沿着色相环走鲜艳的颜色，您要自己在 JavaScript 里按 HSL 插值的，引擎没有给现成的。不过界面控件的反馈色渐变都在邻近色之间，RGB 插值出来的效果咱们看着是够用的。

## Behavior on 在属性写值的路上拦一道

`Behavior on color` 的意思您可以这样理解：color 这个属性的每次写值，都要过 Behavior 的 `write()` 一道（`qquickbehavior.cpp:360–414`）。它比对了旧值和新值，不同就构造一段新的过渡动画启动起来，真正的值要等动画放完才落到属性上。绑定更新、JavaScript 赋值、用户点按引起的变化，走的都是同一个入口，所以过渡是自动的。

有两处边界咱们要说清。组件初始化的那一次赋值不走动画，`write()` 见到组件还没装配完就直接放行了（`qquickbehavior.cpp:369`），所以您不用担心页面加载时，所有带 Behavior 的属性齐齐演一遍进场动画。而一个属性身上只能挂一个 Behavior。同一个属性的变化还匹配到了 Transition 的话，Transition 赢了，Behavior 就让了位（`qquickbehavior.cpp:181–184`）。

## 状态是一批可以撤销的属性改动

`State` 定义的是从默认配置出发的一批改动（`qquickstate.cpp:84–106`），每条 `PropertyChanges` 记下了哪个对象的哪个属性要变成什么。切换状态的时候这些改动落下去，同时原来的值被引擎记进了撤销清单（`qquickstate.cpp:417`、`qquickstate.cpp:459`）。您把 `state` 设回空字符串就回到了默认状态，`PropertyChanges` 提到的属性恢复原值，没提到的属性从来就没动过。

空字符串就是默认状态的名字，源码的文档里写明了这一点（`qquickstate.cpp:106`），清空状态列表的时候引擎走的也是同一个入口（`qquickstategroup.cpp:166`）。咱们建议您把默认界面全写在属性的声明处，State 里只放差别的地方，这样撤销清单才是干净的，来回切换的时候不会留下残值。

## Transition 怎么挑，reversible 的默认值和您想的不一样

您写了好几个 Transition，一次状态切换的时候到底用哪个，是引擎打分打出来的。咱们拿起始状态和目标状态去逐个比对 `from` 和 `to`（`qquickstategroup.cpp:391–455`），精确对上的一侧记 2 分，通配符 `*` 对上的记 1 分，两边都精确匹配总分 4 就当场定下来了。`from` 和 `to` 还支持您用逗号写多个状态名。反向切换的时候能不能用同一条过渡，代码里是有条件的：通配符通吃的过渡直接参与双向匹配，写了具体状态名的要 `reversible: true` 才参与（`qquickstategroup.cpp:400–402`）。反着播靠的是引擎把过渡标记成反向再启动（`qquickstategroup.cpp:453–454`、`qquicktransition.cpp:239`）。

所以 `reversible` 的默认行为是这样的：纯并行动画、`from` 和 `to` 都没写的过渡，反向切换的时候自动反着播，您什么都不用加。用了 `SequentialAnimation` 的，或者写了 `from`、`to` 的，反向要走同一条过渡就非补 `reversible: true` 不可了，不然反向切换它就不参与了（`qquicktransition.cpp:303–322`）。展开收起参数对称的效果，咱们建议您从纯并行、不写 from 的过渡起步，确实要串行的编排了再补 reversible。

## 组合动画：Transition 里默认并行，成员不能单开单停

`SequentialAnimation` 的成员一个播完下一个才开始，总时长是各段相加的。`ParallelAnimation` 的成员同时开跑，总时长等于最长的一段。引擎的文档里还有两句注释您要留意：写在 Transition 里的动画默认是并行跑的，想要串行您要拿 `SequentialAnimation` 明确包起来的（`qquickanimation.cpp:1829–1830`）。而进了组合的成员动画不能再单独启停，启停只对着整个组合来做的（`qquickanimation.cpp:1838–1841`、`qquickanimation.cpp:1929–1932`）。

嵌套是自由的，串行里放并行、并行里放串行都是合法的。展开面板的编排要的是长高而淡入内容，您拿 `SequentialAnimation` 包两段就好，各段自己再并行别的属性。

## 另见

- [速查：QML 动画与状态机](/cheatsheet/06-qml/05-qml-animation-states)，动画类型、Behavior 和状态切换的写法速查卡。
- [手册：属性绑定](/beginner/06-qml/02-property-binding)，绑定怎么建立、怎么断、怎么救。
- [教程：用状态与过渡表现预览区的展开和收起](/gui/23-qml-from-widgets/05-states-and-transitions-expand)，State 加 Transition 的实际用法。
- [教程：用户连续输入时，怎样区分操作响应慢和过渡动画长](/gui/14-design-system-and-motion/12-slow-response-or-long-transition)，过渡时长怎么定。
- [文档：PropertyAnimation（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-propertyanimation.html)，[Behavior](https://doc.qt.io/qt-6/qml-qtquick-behavior.html)，[State](https://doc.qt.io/qt-6/qml-qtquick-state.html)，[Transition](https://doc.qt.io/qt-6/qml-qtquick-transition.html)，[动画与状态主题页](https://doc.qt.io/qt-6/qtquick-statesanimations-topic.html)。
