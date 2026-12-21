---
title: "QtQuick3D 速查"
description: "View3D 的场景怎么摆、内置几何体怎么写、PrincipledMaterial 怎么调、阴影和相机控制怎么配，咱们按用法逐个讲。"
classes:
  - View3D
  - Model
  - PrincipledMaterial
  - PerspectiveCamera
  - DirectionalLight
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QtQuick3D 速查

QtQuick3D 让您用 QML 类型摆出 3D 场景，咱们在本页按用法过一遍常用的 API，机制的缘由都在手册页里，本页您只看怎么写。

## 摆一个最小的场景

CMake 的依赖里加上 Quick3D，`find_package` 和链接的写法您照下面的来：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Quick Quick3D)
target_link_libraries(myapp PRIVATE Qt6::Quick Qt6::Quick3D)
```

QML 里您 import 完，四个类型您写全，画面就出来了：

```qml
import QtQuick
import QtQuick3D

View3D {
    anchors.fill: parent
    environment: SceneEnvironment {
        backgroundMode: SceneEnvironment.Color
        clearColor: "#1a1a2e"
    }
    PerspectiveCamera { id: camera; position: Qt.vector3d(0, 10, 25); eulerRotation.x: -20 }
    DirectionalLight { eulerRotation: Qt.vector3d(-60, 45, 0) }
    Model { source: "#Sphere"; z: 0 }
}
```

View3D 的本体是一个 Item，anchors 您照用，场景的内容写在它的内部。背景颜色您给 `environment` 的 `clearColor`，相机您用 `camera` 属性指定，您不指定的话它取场景里现成的相机。

## 内置几何体：Model 加 # 名字

您不用准备模型文件，`source` 里写 `#` 开头的预定义名字就有几何体，源码里备了五个（`qquick3dmodel.cpp:129–133`）：

```text
#Rectangle  #Sphere  #Cube  #Cone  #Cylinder
```

它们都是单位尺寸的，大小您用 `scale` 拉，位置您给 `position`：

```qml
Model {
    source: "#Cylinder"
    position: Qt.vector3d(0, 2, 0)
    scale: Qt.vector3d(0.5, 1.5, 0.5)
    materials: PrincipledMaterial { baseColor: "#40c080" }
}
```

外部模型的文件路径写在 `source` 里就行。`#Rectangle` 的默认姿态躺在 XZ 平面上，做地面的时候您把 `eulerRotation.x` 转到 -90，它才立成您要的方向。

## PrincipledMaterial 的两个材质参数

材质的外观您主要调 `metalness` 和 `roughness`，两个的取值都在 0 到 1 里，出厂的时候都是 0（`qquick3dprincipledmaterial_p.h:469–472`）：

```qml
materials: PrincipledMaterial {
    baseColor: "#cc3333"
    metalness: 0.9   // 1 是金属，0 是非金属
    roughness: 0.2   // 调大发糊，调小成镜面
}
```

塑料和木头一类的 metalness 您给 0，金属给接近 1 的值。地面和哑光的表面您记得把 `roughness` 抬上去，默认的光滑电介质没有环境贴图衬着，反射没什么可反的，所以画面会发空。

## 灯光、阴影和相机控制

DirectionalLight 的 `eulerRotation` 定光的方向，亮度您调 `brightness`。影子的开关在灯身上，`castsShadow` 出厂是关着的，您写上 `true` 才有影子，模型的投和收默认都开着，不用您写：

```qml
DirectionalLight {
    eulerRotation: Qt.vector3d(-60, 45, 0)
    brightness: 1.0
    castsShadow: true
    shadowFactor: 75   // 影子的深浅，出厂 75
    shadowBias: 10     // 条纹伪影调它，出厂 10
}
```

相机想跟着键盘鼠标走的话，咱们加一个 Helpers 模块的 WasdController（`WasdController.qml:9–11`）：

```qml
import QtQuick3D.Helpers

WasdController {
    controlledObject: camera
    speed: 0.1
}
```

2D 控件您写在 View3D 外面、同一个 Window 里，anchors 把它们叠上去就行了，Button、Slider 改了材质属性，画面就跟着变了。

| 想做的事 | 写法 |
| --- | --- |
| 开一个 3D 视口 | `View3D` 里放相机、灯和 Model |
| 换背景色 | `environment: SceneEnvironment { backgroundMode: ...; clearColor: ... }` |
| 摆一个几何体 | `Model { source: "#Cube" }`，大小给 `scale` |
| 调材质 | `PrincipledMaterial` 的 `metalness` 和 `roughness` |
| 出影子 | 灯上 `castsShadow: true`，深浅调 `shadowFactor` |
| 相机可操控 | `WasdController { controlledObject: camera }` |

## 另见

- [手册：QtQuick3D](/beginner/05-other-modules/15-qtquick3d)，视口的渲染方式、阴影的开关方向和默认值的来历。
- [手册：Qt3D 基础](/beginner/05-other-modules/14-qt3d-basic)，用 C++ 实体组件做 3D 的另一条路。
- [文档：View3D（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick3d-view3d.html)，[Model](https://doc.qt.io/qt-6/qml-qtquick3d-model.html)，[PrincipledMaterial](https://doc.qt.io/qt-6/qml-qtquick3d-principledmaterial.html)。
