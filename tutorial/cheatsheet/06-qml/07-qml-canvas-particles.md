---
title: "Canvas 与粒子系统 速查"
description: "Canvas 怎么声明、怎么触发重绘、动画循环怎么搭，粒子系统三件套和发射器参数的用法，笔者按用法逐个讲。"
classes:
  - Canvas
  - ParticleSystem
  - Emitter
  - ImageParticle
  - AngleDirection
  - Gravity
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
---

# Canvas 与粒子系统 速查

`Canvas` 是 QML 里的画布，您把绘图命令写进 `onPaint`，接口和网页 Canvas 的 2D API 是同一套。`ParticleSystem` 管大量小点的运动，`Emitter` 的活儿是生成，`ImageParticle` 的活儿是外观。表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建画布，写第一个 onPaint

`Canvas` 和别的元素一样占一块矩形区域，画的事您交给 `onPaint` 处理器，`getContext('2d')` 返回的上下文就是网页的同款接口：

```qml
import QtQuick

Canvas {
    width: 400
    height: 300

    onPaint: {
        var ctx = getContext('2d')
        ctx.fillStyle = '#3498db'
        ctx.fillRect(0, 0, width, height)
    }
}
```

`fillRect`、`arc`、`beginPath`、`moveTo`、`lineTo` 这些方法您都能用到，颜色样式走 `fillStyle` 和 `strokeStyle` 就定了。首次显示、区域变化或者有人请求重绘的时候，您的 `onPaint` 就会被调到。

## requestPaint 和 markDirty：请求重绘

画面要更新的时候您主动说一声，`requestPaint()` 给您刷整块可见区域，`markDirty(x, y, w, h)` 只刷您给的那块：

```qml
canvas.markDirty(0, 0, 40, 40)   // 只重画左上角
canvas.requestPaint()             // 整块重画
```

请求不会立刻生效的，引擎把它们记成了脏矩形，在下一次绘制的时机里一起处理。改动小的场合您用 `markDirty`，省下来的是大片的绘制。

## requestAnimationFrame：动画循环

持续动画用 Canvas 自带的 `requestAnimationFrame(callback)`，回调收到的参数是当前的毫秒数，您拿它算这一帧的画面：

```qml
Canvas {
    property real time: 0

    function step(ms) {
        time = ms / 1000
        requestPaint()
        if (visible) requestAnimationFrame(step)
    }

    onAvailableChanged: if (available) requestAnimationFrame(step)
}
```

回调跟着场景的合成节奏走，比 Timer 定的节拍更贴帧。低频刷新您用 16 毫秒的 `Timer` 加 `requestPaint()` 也就够了，效果是近似的。

## renderTarget 和 renderStrategy：渲染去哪做

绘制默认是在 UI 线程上做的，绘制逻辑重了界面就卡，您可以把负担挪走：

```qml
Canvas {
    renderTarget: Canvas.FramebufferObject   // 绘制落到 GPU 帧缓冲
    renderStrategy: Canvas.Threaded          // 命令挪到私有线程
}
```

两个属性您都要写在画布的声明里，上下文建立以后就改不动了。`Image` 是出厂的渲染目标，小画布您用默认的就够了。

## 粒子系统三件套

您拿一个 `ParticleSystem` 加一个 `Emitter` 加一个 `ImageParticle`，就是最小的粒子系统了，发射速度和外观的声明是分开的：

```qml
import QtQuick
import QtQuick.Particles

Item {
    ParticleSystem { id: sys }

    Emitter {
        system: sys
        anchors.centerIn: parent
        emitRate: 100
        lifeSpan: 3000
        size: 16
        velocity: AngleDirection {
            angle: 0
            angleVariation: 360
            magnitude: 60
        }
    }

    ImageParticle {
        system: sys
        source: "qrc:///particleresources/glowdot.png"
        color: "#3498db"
        colorVariation: 0.3
    }
}
```

`angle` 的单位是度，您顺时针量、从正右方向起，360 的 `angleVariation` 就是全向扩散。粒子贴图用 Qt 自带的几张也行，指到您自己的图片也行。

## Emitter 常用参数

| 参数 | 出厂值 | 干什么 |
| --- | --- | --- |
| `emitRate` | 10 | 每秒发射多少个 |
| `lifeSpan` | 1000 | 粒子寿命，毫秒，600000 以上当无限寿命 |
| `size` / `sizeVariation` | 0 | 粒子尺寸和随机偏差 |
| `burst(count)` | — | 不走速率，一次性放一批 |

一次性的爆发您用 `burst()`，持续飘的场合调 `emitRate` 和 `lifeSpan` 也就够了。

## 影响器：给粒子加力

`Gravity` 给粒子加了恒定的加速度，`Attractor` 的活儿是把粒子往一个点里吸，而 `Turbulence` 用噪声搅出湍流，您叠着用也行：

```qml
Gravity {
    system: sys
    magnitude: 30
    angle: 90          // 向下拉
}
```

`groups` 属性让您只对某组粒子生效，火焰不受风、烟雾受风的分层就是它做的。CMake 里您要记得链 `Qt6::QuickParticles`，它的包和 `QtQuick` 不是一份。

## 另见

- [手册：Canvas 与粒子系统](/beginner/06-qml/07-qml-canvas-particles)，`onPaint` 的时机、动画循环和粒子模拟顺序。
- [文档：Canvas（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick-canvas.html)，[ParticleSystem](https://doc.qt.io/qt-6/qml-qtquick-particles-particlesystem.html)，[Emitter](https://doc.qt.io/qt-6/qml-qtquick-particles-emitter.html)。
