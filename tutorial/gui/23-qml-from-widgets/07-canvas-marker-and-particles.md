---
title: "用 Canvas 画一枚指示标记，再看粒子效果的使用场合"
description: "Canvas 加一段绘制脚本画状态标记，数一数 onPaint 被调了几次，再判断粒子效果什么时候值得用。"
current_status:
  title: 示例有试跑记录
  detail: 第 23 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 用 Canvas 画一枚指示标记，再看粒子效果的使用场合

设备监视屏的状态条上，咱们要一枚会变色的指示标记，画它的活儿在 QML 里归 `Canvas` 管。画标记的活儿咱们在 Widgets 里用的是 `QPainter`，绘制事件只认每次交出的完整画面，讲过它的那篇是[窗口被遮住再露出来，画面怎样重建：绘制事件与 QPainter](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)的这篇，咱们在里面量过重绘合并的事。下面咱们用 `Canvas` 画一枚设备状态标记，绘制调用咱们数一数，粒子效果在哪些场合是值得用的，咱们也顺手判断一下。学完您能把“自由绘制”这件事也在 QML 里接过来的，对装饰性的特效也就有了取舍的尺度。

## Canvas 是 QML 里的画布

`Canvas` 的用法和 2D 绘图的脚本接口绑在一起，咱们声明一块画布，画的事交给 `onPaint` 处理器里的绘图上下文，请求重画走的是 `requestPaint()`。设备状态的标记咱们写成 `MarkerCanvas.qml` 的，在线的时候是绿色圆点，告警的时候就换红色了，画布挂在一条深色的状态条上：

```qml
import QtQuick

Item {
    id: pageRoot

    width: 320
    height: 180

    property string markerState: "normal" // normal / alarm

    Rectangle {
        id: statusBar

        width: 200
        height: 40
        color: "#10141c"
        anchors.top: parent.top
        anchors.left: parent.left
        anchors.margins: 10

        Canvas {
            id: marker

            objectName: "marker"
            width: 32
            height: 32
            anchors.verticalCenter: parent.verticalCenter
            anchors.left: parent.left
            anchors.margins: 4

            property int paintCount: 0

            onPaint: {
                ++paintCount
                var ctx = getContext("2d")
                ctx.clearRect(0, 0, width, height)
                ctx.fillStyle = pageRoot.markerState === "alarm" ? "#e5484d" : "#3fb27f"
                ctx.beginPath()
                ctx.arc(width / 2, height / 2, 12, 0, Math.PI * 2)
                ctx.fill()
            }
        }

        Text {
            text: "设备在线"
            color: "#e8e4da"
            anchors.verticalCenter: parent.verticalCenter
            anchors.left: parent.left
            anchors.leftMargin: 44
        }
    }

    onMarkerStateChanged: marker.requestPaint()
}
```

脚本里的画法您拿 `QPainter` 的动作对就能懂的，`clearRect` 对应的是清掉一块区域的动作，`arc` 加 `fill` 对应的则是画一个填充的圆。分工上有一条咱们得记牢：圆点的颜色咱们读的是 `markerState`，可改了状态是不会自动触发重画的，咱们要在 `onMarkerStateChanged` 里亲手调 `requestPaint()`。`Canvas` 不是属性驱动的控件，画没画完、什么时候算画完，这些事都交给咱们自己的脚本了，这一点和 Widgets 的绘制事件是同一种脾气的。

## 数一数绘制调用

绘制请求和实际绘制的关系，咱们拿计数器来验。实验里咱们连按了两次 `requestPaint()`，另用一只计时器在半路替咱们再请求一次，末尾咱们读 `paintCount`：

```qml
    Timer {
        id: repaintTimer

        interval: 120
        repeat: true
        running: false
        property int ticks: 0

        onTriggered: {
            ++ticks
            if (ticks === 3) {
                marker.requestPaint()
                console.log("额外 requestPaint 一次")
            }
            if (ticks >= 8) {
                console.log("paintCount =", marker.paintCount)
                repaintTimer.stop()
            }
        }
    }

    Component.onCompleted: {
        console.log("初始 paintCount =", marker.paintCount)
        marker.requestPaint()
        marker.requestPaint()
        repaintTimer.start()
    }
```

示例程序笔者在 Qt 6.12.0（Linux）上编译运行过，环境是离屏加软件渲染的组合，行为基线按 Qt 6.9.1 的文档核对，输出咱们原样贴：

```text
初始 paintCount = 0
额外 requestPaint 一次
paintCount = 2
```

三次请求只换来了两次 `onPaint`。开头连着的两次请求被合成了一次绘制的，画布是等下一帧渲染时一起交活的，半路那一次就落在了另一帧里，计数这才多出了一。这个合并和 Widgets 里多次 `update()` 合成一次重绘是同一个思路的，[局部刷新和缓存的代价，用重绘区域图查证](/gui/12-pixels-to-canvas/10-partial-repaint-cost)那篇量过的道理在这里也成立。所以咱们在数据高频变化的场合里，不用担心请求发多了，要操心的反而是每次 `onPaint` 里画了多少东西。

## 粒子效果什么时候值得用

Qt Quick 还带了一套粒子系统的，咱们写上 `import QtQuick.Particles` 这一行，`ParticleSystem`、`Emitter` 这些类型咱们就都能用上了。模块咱们在本机核过了，一个最小场景加载是成功的，QML 那边就打印了一行“Particles 模块导入成功”。它的用法和 `Canvas` 是两个方向的，粒子系统管的是大量小元素随时间运动的，烟、火花、落叶这一类的，引擎替咱们算每颗粒子的位置和寿命。

咱们要判断一个效果值不值得用，拿三条事实来量就够了。粒子的开销是随数量走的，几百颗和几千颗不是一个量级的，低端设备上咱们要实际量。粒子是持续运动的，界面上本来就有真实运动的东西，比如正在进行的下载或者鼓风机的扇叶，有了这些它才贴得住。粒子承载的信息有限，用户从中读到的是“这里在发生什么”的氛围，而具体的状态要靠文字和标记来交代。设备监视屏上的告警，咱们用一枚 `Canvas` 圆点加一行文字就交代清楚了，撒一把红色粒子反而把用户的注意力从数字上拉走了。界面庆祝用的彩带、音乐播放的律动，这一类才是粒子合适的舞台。

## 第二十三卷收束

这一卷到这里就走完了。咱们拿 Widgets 做过的界面问题当地图，把 QML 的地界认了一遍：对象和属性的写法换成了声明，绑定的联动替咱们省掉了信号槽的胶水，表单有 `GridLayout` 给 `QFormLayout` 补位的，C++ 的偏好能过桥交给 QML 但所有权得想清楚，动效有了 `State` 加 `Transition` 的声明式写法，列表靠委托给咱们复用外观，自由绘制还有 `Canvas` 给咱们兜底。您之后在 QML 里碰到拿不准的东西，就回到 Widgets 里想想同一个问题是怎么解的，两边咱们对一对，多数的答案您就自己得出来了。

## 官方文档参考

- [Qt 文档 · Canvas](https://doc.qt.io/qt-6/qml-qtquick-canvas.html)：`Canvas` 与绘制上下文的说明。
- [Qt 文档 · Qt Quick Particles](https://doc.qt.io/qt-6/qtquick-particles-qmlmodule.html)：粒子系统的类型目录。
