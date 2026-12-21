---
title: "QtQuick3D Physics 速查"
description: "PhysicsWorld、刚体、碰撞形状和 PhysicsMaterial 怎么写，笔者按用法逐个讲。"
classes:
  - PhysicsWorld
  - StaticRigidBody
  - DynamicRigidBody
  - PhysicsMaterial
  - BoxShape
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QtQuick3D Physics 速查

QtQuick3D Physics 让您在 QML 里给 3D 场景加上重力和碰撞，类型都住在 `QtQuick3D.Physics` 模块里的，CMake 里找到的组件是 Quick3DPhysics。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样的道理，都放在手册页里的。

## 创建物理世界和刚体

您建场景的时候，物理世界的根是 `PhysicsWorld`，放在 `View3D` 里面的，刚体是挂在 `Model` 下面的：

```qml
import QtQuick3D
import QtQuick3D.Physics

View3D {
    PhysicsWorld { running: true }
    Model {
        source: "#Cube"
        DynamicRigidBody {
            collisionShapes: BoxShape { extents: Qt.vector3d(100, 100, 100) }
        }
    }
}
```

`DynamicRigidBody` 受重力是会掉下去的，`StaticRigidBody` 是不受力的，地面和墙用它。您把 `running` 设成 false 的时候物体就停住了，您再打开就接着走了。

## 重力和单位

重力 `gravity` 是 `PhysicsWorld` 的属性，默认的 `(0, -981, 0)` 对应的是厘米的重力，您想按米来算就自己设：

```qml
PhysicsWorld {
    gravity: Qt.vector3d(0, -981, 0)  // 厘米单位下的地球重力
}
```

地面和物体的尺度都按厘米摆的时候，掉下去的速度看着才对。步长您用 `minimumTimestep` 和 `maximumTimestep` 来调，默认的值是 16.667 和 33.333 毫秒。

## 弹性和摩擦，PhysicsMaterial

弹性和摩擦写在 `PhysicsMaterial` 上的，您用刚体的 `physicsMaterial` 属性挂它，地面和物体各挂各的：

```qml
DynamicRigidBody {
    physicsMaterial: PhysicsMaterial {
        restitution: 0.6   // 弹性，0 到 1
        staticFriction: 0.5
        dynamicFriction: 0.5
    }
    collisionShapes: SphereShape {}
}
```

三个系数的默认都是 0.5，`restitution` 超过 1 的会被夹到 1。您想让它弹得高就把 `restitution` 给大，想让它停得快的话就把摩擦给大。

## 质量与推一把的调用

`DynamicRigidBody` 的质量默认是 1 千克，您用 `mass` 改它，想按体积算的话就用 `density`：

```qml
DynamicRigidBody {
    id: ball
    mass: 0.5
}
// 别处调用
ball.applyImpulse(Qt.vector3d(0, 30, 0))
```

推物体的调用有四个，`applyImpulse` 一次就改掉物体的速度，`applyForce` 是持续的力，`applyTorque` 和 `applyTorqueImpulse` 管的是转动。冲量给多大的问题，您拿质量乘想要的速度变化就得出答案了。

## 碰撞形状三种常用的

您给刚体配碰撞形状的时候，盒子、球、胶囊是三种常用的，都写在刚体的 `collisionShapes` 里：

```qml
DynamicRigidBody {
    collisionShapes: CapsuleShape {
        diameter: 100
        height: 200
    }
}
```

您常用的形状里，`BoxShape` 的尺寸写在 `extents` 里的，`SphereShape` 的写 `diameter`，`CapsuleShape` 写的是 `diameter` 加 `height`。形状的几何还会叠上节点自己的缩放，您把 `Model` 放大了，形状也跟着大的。

## 另见

- [手册：QtQuick3D Physics](/beginner/05-other-modules/16-qtquick3d-physics)，单位、材料参数的归属、缩放和步长这些机制。
- [文档：QtQuick3D Physics（Qt 6）](https://doc.qt.io/qt-6/qtquick3dphysics-index.html)，[PhysicsMaterial](https://doc.qt.io/qt-6/qml-qtquick3d-physics-physicsmaterial.html)。
