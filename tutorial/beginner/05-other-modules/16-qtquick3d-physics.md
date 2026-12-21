---
title: "QtQuick3D Physics：刚体、碰撞形状和材料参数"
description: "物理世界怎么建，单位为什么是厘米，弹性和摩擦写在哪里，碰撞形状怎么跟着缩放走。行为对照 Qt 6.9.1 源码。"
classes:
  - PhysicsWorld
  - StaticRigidBody
  - DynamicRigidBody
  - PhysicsMaterial
  - BoxShape
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QtQuick3D Physics：刚体、碰撞形状和材料参数

QtQuick3D Physics 是给 Qt Quick 3D 场景补上物理模拟的模块，您给 `Model` 挂上刚体，它就受重力的作用，也会和别的刚体碰在一起，底层用的是 PhysX。渲染的活归 QtQuick3D 管，受力的活归本模块管，两边靠同一个节点的位置对齐。它的类型都住在 `QtQuick3D.Physics` 这个 QML 模块里，CMake 里要找到的组件是 Quick3DPhysics。

摆出一个会掉下去的方块，您要的东西其实只有三样，就是您摆在场景里的物理世界、刚体和碰撞形状：

```qml
import QtQuick3D.Physics

View3D {
    PhysicsWorld { running: true }
    Model {
        source: "#Cube"
        DynamicRigidBody {
            collisionShapes: BoxShape { extents: Qt.vector3d(50, 50, 50) }
        }
    }
}
```

本页把几处容易让您愣一下的地方顺着走一遍，就是单位、材料参数的归属、形状和缩放的关系，还有这个模块里没有的那些 API。

## 重力设成 -9.81，物体悬着不下去

您照着现实里的重力加速度把重力写成 -9.81，物体却悬在空中不动弹的，像是没有受到重力似的。差的是单位，模块内部的长度单位是厘米，重力的默认值就是 `(0, -981, 0)`（`qphysicsworld_p.h:233`），文档里同样写了它，您按米来算的话要自己设成 `Qt.vector3d(0, -9.81, 0)`（`qphysicsworld.cpp:48–51`）。厘米这个尺度是模块自己定的，`typicalLength` 的默认值在注释里就写着 100 cm（`qphysicsworld_p.h:234`）。

所以重力您要么写成 -981，要么把场景按厘米摆，两者配好了，物体掉下去的速度看着才对。质量的理解您也一起对上：刚体的质量默认是 1 千克（`qdynamicrigidbody_p.h:186`），密度按质量模式的默认值走（`qdynamicrigidbody_p.h:199`）。

## 弹性和摩擦不写在刚体上，写在 PhysicsMaterial 上

您给 `DynamicRigidBody` 写了 `restitution: 0.6`，QML 引擎报出来的错误就是说没有这个属性。6.9.1 的 `DynamicRigidBody` 属性清单里确实没有它（`qdynamicrigidbody_p.h:49–91`），弹性和摩擦其实是另一种类型的活，它们的类型叫 `PhysicsMaterial`（`qphysicsmaterial.cpp:16–31`），刚体上挂它的属性叫 `physicsMaterial`（`qabstractphysicsbody_p.h:27`）：

```qml
DynamicRigidBody {
    mass: 1.0
    physicsMaterial: PhysicsMaterial {
        restitution: 0.6
        staticFriction: 0.5
        dynamicFriction: 0.5
    }
    collisionShapes: SphereShape {}
}
```

三个系数的默认值都是 0.5（`qphysicsmaterial_p.h:44–46`），写超了会被夹回来的，`restitution` 的上限是 1（`qphysicsmaterial.cpp:105–107`），摩擦系数倒是没上限的（`qphysicsmaterial.cpp:77–92`）。`StaticRigidBody` 上挂的也是同一个属性，所以地面想弹一点或者涩一点，您写的地方是一样的。

两个物体的系数怎么合成一个，这个规则笔者在模块源码里没有查到，您要较真的话就去翻 PhysX 的材质文档。

## 碰撞形状的尺寸跟着节点的缩放走

您把 `Model` 的 `scale` 放大了一倍，可是碰撞形状没有跟着变大的，物体就穿过了墙。形状是挂在刚体下面的独立节点，它的几何在换算的时候要乘上自己的全局缩放，盒子形状算半边长的那一行就是 `extents` 乘上 `sceneScale()`（`qboxshape.cpp:66–71`）。所以 `extents` 的默认值 `(100, 100, 100)`（`qboxshape_p.h:54`）是形状节点自己的尺寸，再叠上缩放才是最终的物理边界。

想清楚了这一层之后，写法您有两种，选一种就够用的。要么 `extents` 和 `scale` 都保持默认，物理和视觉正好都是 1 米见方的。要么视觉交给 `Model` 的 `scale`，`extents` 您自己算好，比如您的场景按厘米走，1 米的盒子您写 `extents: Qt.vector3d(100, 100, 100)`。球形和胶囊的默认直径也都是 100（`qsphereshape_p.h:50`、`qcapsuleshape_p.h:54–55`），胶囊还多了一个 `height`。

## running 关掉是暂停，时间步长有两个

您想给场景加一个暂停的功能，把 `PhysicsWorld` 的 `running` 关掉就行了，它的默认值是 true（`qphysicsworld_p.h:240`）。暂停期间刚体停在原来的位置，您再打开就接着走了。

它没有名字叫 `timeStep` 的属性，控制步长的是 `minimumTimestep` 和 `maximumTimestep` 两个属性，默认的值是 16.667 毫秒和 33.333 毫秒（`qphysicsworld_p.h:237–238`），也就是 60 帧和 30 帧的下限。模拟每走完一步会发一个带着步长的 `frameDone` 信号（`qphysicsworld_p.h:158`），您想把游戏逻辑挂在物理的节奏上，连它就够了。

## 想推物体一把，applyForce 和 applyImpulse

您做一个发射或者爆炸的效果，代码里给刚体一个初速度就够了，`DynamicRigidBody` 提供的调用有四个（`qdynamicrigidbody_p.h:120–124`）：

```qml
DynamicRigidBody {
    id: projectile
    mass: 0.5
    function launch(dir) {
        projectile.applyImpulse(Qt.vector3d(dir.x * 5, dir.y * 5, dir.z * 5))
    }
}
```

`applyImpulse` 一次就改掉物体的速度，方向和大小都写在向量里的。`applyForce` 是持续的力，您每帧调它才持续起作用，`applyTorque` 和 `applyTorqueImpulse` 管的是转动。两个方法的第二个参数是作用点，您不传它就作用在质心上。

冲量的大小您按质量换算，想要 1 千克的物体获得 10 的速度变化，冲量您就给 10。方向向量没有归一化的时候，实际的冲量是向量长度乘上去的结果，这个换算靠您自己做。

## 关节和射线检测，这个模块里没有

您照着别的资料写了 `HingeJoint`，或者调了 `PhysicsWorld.rayCast`，类型是根本找不到的。6.9.1 的模块源码里没有任何关节类型，`PhysicsWorld` 的属性和信号清单里也没有射线检测（`qphysicsworld_p.h:62–85`），它给您的全局控制就是重力、暂停、步长、线程数和几组碰撞报告的开关。

想在屏幕上点中一个物体的话，您用的是 QtQuick3D 自己的拾取，`View3D` 的 `pick` 系列方法管这个事，物理模块在这里是帮不上忙的。约束运动的需求，kinematic 系列的属性（`qdynamicrigidbody_p.h:71–79`）能给您一个由代码定位置的刚体，别的物体还能和它碰。

## 另见

- [速查：QtQuick3D Physics](/cheatsheet/05-other-modules/16-qtquick3d-physics)，PhysicsWorld、刚体和碰撞形状的速查卡。
- [教程：在 Qt Quick 3D Physics 中比较物体的可见轮廓与碰撞形状](/gui/24-gpu-and-3d/05-quick3d-physics-shapes)，看得见的网格和碰撞形状为什么是两套东西。
- [文档：QtQuick3D Physics（Qt 6）](https://doc.qt.io/qt-6/qtquick3dphysics-index.html)，模块总览。
- [文档：PhysicsWorld（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick3d-physics-physicsworld.html)
- [文档：DynamicRigidBody（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick3d-physics-dynamicrigidbody.html)
