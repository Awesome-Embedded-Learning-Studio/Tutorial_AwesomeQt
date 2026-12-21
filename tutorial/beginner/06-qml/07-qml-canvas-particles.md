---
title: "QML Canvas 与粒子系统：逐帧绘制、重绘节奏和粒子模拟"
description: "onPaint 在什么时机被调、重绘的是哪一块，动画循环走自带的 requestAnimationFrame 还是 Timer，绘制默认在哪个线程上跑，粒子每一帧按什么顺序模拟、发射器怎么数数。行为对照 Qt 6.9.1 源码。"
classes:
  - Canvas
  - ParticleSystem
  - Emitter
  - ImageParticle
  - AngleDirection
  - Gravity
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QML Canvas 与粒子系统：逐帧绘制、重绘节奏和粒子模拟

QML 里的 `Canvas` 管逐像素的自定义绘制，网页 Canvas 的 2D 接口它几乎原样接了过来，咱们声明一块画布，绘图命令的落点在 `onPaint` 处理器里。`Rectangle`、`Text` 是现成的元素，它们拼不出来的图形才轮到 `Canvas`。大量的同类小点做运动的特效归 `ParticleSystem`，它替咱们算每个粒子的位置。

创建的写法您看下面这一小段，绘图命令的落脚点在 `onPaint` 处理器，需要画面的时候引擎就来调它：

```qml
import QtQuick

Canvas {
    id: board
    width: 400
    height: 300

    onPaint: {
        var ctx = getContext('2d')
        ctx.fillStyle = '#3498db'
        ctx.fillRect(0, 0, width, height)
    }
}
```

## onPaint 在什么时机被调，重绘的是哪一块

您调了 `requestPaint()` 之后画面并不马上重画，它做的只是把整个可见区域记进脏矩形，然后把它交到 `polish()` 的手里（`qquickcanvasitem.cpp:908–911`）。`markDirty(rect)` 的路数是一样的，区别在于脏矩形换成您指定的那块（`qquickcanvasitem.cpp:922–931`）。polish 排进去的活儿在 `updatePolish()` 里结，脏矩形有效的时候它才发出 `paint` 信号，带出去的参数就是待画的区域（`qquickcanvasitem.cpp:666–695`）。

所以 `onPaint` 不是每帧必跑的，脏矩形空着的时候咱们就看不见它动。您改了一小块就想重画那一小块，`markDirty()` 传区域是更省的做法，`requestPaint()` 刷的是整块画布。反过来窗口被遮住又露出来、尺寸变了，引擎自己就会请求重绘了，您不用管。

## 动画循环：Canvas 自带 requestAnimationFrame

做动画要的是每一帧都画一次，您也许习惯了用 `Timer` 加 `requestPaint()`，间隔设 16 毫秒左右就近似了 60 FPS 的节拍。`Canvas` 自带一个更贴帧的入口：`requestAnimationFrame(callback)` 把回调排进队列，画布可见的时候它安排一次 polish（`qquickcanvasitem.cpp:857–876`）。`updatePolish()` 里的顺序是动画回调在重绘前面跑，回调收到的参数是当前的毫秒数（`qquickcanvasitem.cpp:673–691`）。

```qml
Canvas {
    id: anim
    property real time: 0

    onPaint: {
        var ctx = getContext('2d')
        ctx.clearRect(0, 0, width, height)
        // 用 anim.time 算这一帧的画面
    }

    onAvailableChanged: if (available) requestAnimationFrame(step)
}
```

两条路的差别在于节拍归谁定。`requestAnimationFrame` 跟着场景的合成节奏走，回调在画面合成以前就执行了。`Timer` 是您自己定的节拍，它和渲染节奏对不齐的时候动画会带一点抖动。持续跑的动画您交给 `requestAnimationFrame`，回头您在回调里再请求下一帧，Timer 的写法留给低频的刷新就够了。

## 绘制默认发生在 UI 线程上

`renderStrategy` 的出厂值是 `Immediate`（`qquickcanvasitem.cpp:158–159`），文档写明它的含义是绘图命令立刻在主 UI 线程上执行（`qquickcanvasitem.cpp:482–496`）。所以 `onPaint` 里的 JavaScript 和您的界面逻辑挤在同一个线程里，绘制重了界面就卡。`renderTarget` 的出厂值是 `Image`，您把它改成 `FramebufferObject` 就能让绘制落到 GPU 的帧缓冲上，不过它需要一个有效的图形上下文，条件不满足的时候画布就会推迟创建（`qquickcanvasitem.cpp:655–660`）。

您想减轻 UI 线程的负担，`renderStrategy` 您就设成 `Threaded` 或者 `Cooperative`，文档同时提醒过咱们，Cooperative 并不保证离开了 GUI 线程（`qquickcanvasitem.cpp:493–494`）。还有一个时机上的限制，上下文建立以后两个属性都改不动了，改了只会收到一条警告（`qquickcanvasitem.cpp:506–514`），所以它们要写在画布的声明里。

## 粒子每一帧的模拟顺序

`ParticleSystem` 在组件装配完成的时候挂一个 `QQuickParticleSystemAnimation`（`qquickparticlesystem.cpp:619`），它是 QAbstractAnimation 的子类，每一拍把当前时间交给系统的 `updateCurrentTime()`（`qquickparticlesystem_p.h:438–453`）。您看 `updateCurrentTime()` 里的顺序：回收到期粒子归组、逐个发射器 `emitWindow()`、逐个影响器 `affectSystem()`（`qquickparticlesystem.cpp:948–986`）。模拟是 CPU 上的浮点计算，粒子多了占的是处理器的时间。

结算走的是时间差 `dt`，程序忙过一阵而且间隔拉长也不怕，到了就一次结清，发射器还会跳过已经死透的粒子（`qquickparticleemitter.cpp:346–349`）。所以程序卡了几百毫秒再回来，画面里的粒子是直接跳到了该在的位置，咱们不会看到一大团补发的粒子。

## 发射节奏、寿命和角度

`emitRate` 的出厂值是每秒 10 个（`qquickparticleemitter.cpp:187`），`lifeSpan` 的出厂值是 1000 毫秒（`qquickparticleemitter.cpp:78–81`）。寿命您设到 600000 毫秒也就是十分钟以上，源码把它当成无限的寿命，粒子就不再到期回收了，在场的粒子数只涨不掉了，内存跟着涨了。做一次性的爆发您用 `burst(count)`，它不走每秒的速率，一次放出去的就是 count 个（`qquickparticleemitter.cpp:273–278`）。

方向的描述归 `AngleDirection`，`angle` 的单位是度，量的时候顺时针走，您从正右方向起量，0 度指的是右边（`qquickangledirection.cpp:22–27`）。所以 `angle: 270` 是正上方，`angle: 90` 指的就是正下方，配 `Emitter` 的 `acceleration` 就能写出火焰升起来又被压下去的效果。`angleVariation` 和 `magnitudeVariation` 给方向和速度加了随机的偏差，全向扩散您就把 `angleVariation` 设成 360。

## 粒子外观、内置贴图和独立的模块

`ImageParticle` 的 `source` 可以指到 Qt 自带的贴图，`qrc:///particleresources/glowdot.png` 之类的路径在文档里列着（`qquickimageparticle.cpp:514`），文件就放在源码树的 `qtdeclarative/src/particles/particleresources/` 下面，装的是 glowdot、fuzzydot、star、noise 四张，咱们常用的光点就是 glowdot。`color` 的作用是给贴图染色，`colorVariation` 是逐通道的偏差，红绿蓝各自最多偏出您给的那个幅度（`qquickimageparticle.cpp:565–571`），想要一串深浅不一的光点就把它调到 0.3 上下。

粒子类型的住处在 `QtQuick.Particles` 里，而这个模块在源码里是独立装配的（`qtdeclarative/src/particles/CMakeLists.txt:9–13`），和 `QtQuick` 的本体不是一包。import 是运行时解析的，CMake 里忘了链 `Qt6::QuickParticles` 编译照样过，跑起来才报模块没装的错。所以工程的写法您要配成套：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Quick QuickParticles)
target_link_libraries(app PRIVATE Qt6::Quick Qt6::QuickParticles)
```

遇到真实的力就用影响器，`Gravity` 给全体加了恒定的加速度，而 `Attractor` 把粒子往一个点里吸，而 `Turbulence` 用噪声图搅出湍流（`qquickgravity.cpp:48–62`）。影响器您叠着用也行，`groups` 属性让您只对某组粒子生效，火焰不受风、烟雾受风的分层就是它做的。

## 另见

- [速查：Canvas 与粒子系统](/cheatsheet/06-qml/07-qml-canvas-particles)，绘图调用、动画循环和粒子三件套的速查卡。
- [手册：QML 动画与状态机](/beginner/06-qml/05-qml-animation-states)，属性动画、Behavior 和状态切换。
- [手册：QML Quick Controls 控件](/beginner/06-qml/03-qtquick-controls)，现成控件和画布的分工。
- [教程：用 Canvas 画一枚指示标记，再看粒子效果的使用场合](/gui/23-qml-from-widgets/07-canvas-marker-and-particles)，`onPaint` 的调用计数和粒子效果的取舍。
- [文档：Canvas（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-canvas.html)，[ParticleSystem](https://doc.qt.io/qt-6/qml-qtquick-particles-particlesystem.html)，[Emitter](https://doc.qt.io/qt-6/qml-qtquick-particles-emitter.html)，[ImageParticle](https://doc.qt.io/qt-6/qml-qtquick-particles-imageparticle.html)，[Gravity](https://doc.qt.io/qt-6/qml-qtquick-particles-gravity.html)。
