---
title: "QtQuick3D：用 QML 摆出一个 3D 场景"
description: "View3D 视口的渲染方式、内置几何体的写法、PrincipledMaterial 的两个材质参数、阴影的开关方向和 2D 控件的叠加，行为对照 Qt 6.9.1 源码。"
classes:
  - View3D
  - Model
  - PrincipledMaterial
  - PerspectiveCamera
  - DirectionalLight
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QtQuick3D：用 QML 摆出一个 3D 场景

QtQuick3D 是 Qt 的 QML 3D 模块，您用几个 QML 类型就能摆出 3D 场景，视口的工作归 View3D 管。要是您的界面本来就是 QML 的，3D 的部分用它写比 Qt 3D 的 C++ 实体组件省事，手册的 [Qt3D 基础](/beginner/05-other-modules/14-qt3d-basic) 一页讲的是 Qt 3D。

摆一个最小的场景，您要的类型都在 View3D 里：

```qml
import QtQuick
import QtQuick3D

View3D {
    anchors.fill: parent
    PerspectiveCamera { position: Qt.vector3d(0, 10, 25); eulerRotation.x: -20 }
    DirectionalLight { eulerRotation: Qt.vector3d(-60, 45, 0) }
    Model {
        source: "#Sphere"
        materials: PrincipledMaterial { baseColor: "#4080ff" }
    }
}
```

## View3D 本体是一个 Item，场景渲染进一块纹理

您在 QML 里把 View3D 当 Rectangle 摆，anchors 和 width 您都照用，因为它的实现类直接继承自 QQuickItem（`qquick3dviewport_p.h:48`）。相机、环境和场景根是它的三个属性（`qquick3dviewport_p.h:52–54`），您平时要写的也就是它们。

渲染方式它备了四种，您最常用到的就是默认的 Offscreen 把场景画进一块离屏缓冲，再和 Qt Quick 的其余内容合成（`qquick3dviewport.cpp:446–478`），成员初始化写的也是它（`qquick3dviewport_p.h:231`）：

```text
renderMode: Offscreen（默认） | Underlay | Overlay | Inline
```

Underlay 直接画在窗口上、其余内容的下面，而 Overlay 画在最上面，您的 2D 内容永远盖住 3D。Inline 则把 3D 的场景图嵌进 2D 的场景图，文档注明它容易出细微的毛病，没有特别的需要咱们不建议您用。您能把 2D 控件盖在 3D 上，靠的就是默认的模式把 3D 出成一块纹理，合成的时候按 Item 的层级来。

四种模式里只有默认的 Offscreen 保证画质无损，其余的各有视觉上的限制，换了模式您要自己确认效果（`qquick3dviewport.cpp:476–479`）。有的硬件上离屏缓冲会慢，您碰到了才值得换别的模式试。

## 内置几何体靠 # 开头的名字

Model 的 `source` 属性指定几何体从哪来（`qquick3dmodel.cpp:122`）。内置的几何体不用文件，`source` 里您写 `#` 开头的预定义名字，源码的列表里备了五个（`qquick3dmodel.cpp:129–133`）：

```text
#Rectangle  #Sphere  #Cube  #Cone  #Cylinder
```

它们都是单位尺寸的，大小您用 `scale` 拉，位置您给 `position`，角度您转 `eulerRotation`：

```qml
Model {
    source: "#Cube"
    position: Qt.vector3d(4, 1, 0)
    scale: Qt.vector3d(2, 2, 2)
    materials: PrincipledMaterial { baseColor: "#e68a30" }
}
```

要加载外部的模型文件，`source` 您直接写路径，`.mesh` 是 Qt 自有的格式，`.gltf` 一类的可以走导入工具转成它。模型导入的话题有独立的文档管，本页咱们不展开。

## metalness 和 roughness 两个数定材质

PrincipledMaterial 是 QtQuick3D 的 PBR 材质，外观您主要调 metalness 和 roughness 两个数。metalness 为 0 的时候材质是电介质（非金属），为 1 的时候是金属，中间的值是两种模型的混合，取值在 0 到 1 的范围里，文档给的默认值是 0（`qquick3dprincipledmaterial.cpp:171–183`），私有头里的成员初始化写的同样是 0（`qquick3dprincipledmaterial_p.h:472`）。

roughness 控制高光的大小和反射的清晰程度，您把它调大，高光就变柔了，反射也跟着变糊了，取值同样在 0 到 1 的范围里，文档给的默认值也是 0（`qquick3dprincipledmaterial.cpp:330–337`），头里的成员初始化也是 0（`qquick3dprincipledmaterial_p.h:469`）。

您照材质的类别记参数就好，塑料和木头的 metalness 给 0，金属给接近 1 的值，粗糙的表面 roughness 往大调，抛光的往小调。默认的光滑电介质没有环境贴图衬着，反射没什么可反的，所以地面一类的材质您一般要把 roughness 抬上去。

## 阴影要灯投、模型收，两边的默认值方向相反

阴影的开关分在两类对象上。灯身上的 `castsShadow` 出厂是关着的（`qquick3dabstractlight_p.h:31`、`qquick3dabstractlight_p.h:148`），您不写它，场景里就没有影子了。Model 的 `castsShadows` 和 `receivesShadows` 默认都是 `true`（`qquick3dmodel.cpp:243–250`、`qquick3dmodel.cpp:258–267`），头里的成员初始化也写的 `true`（`qquick3dmodel_p.h:229`），模型这边您什么都不用做。

所以想让立方体在地上留影子，您要写的是灯身上的一行：

```qml
DirectionalLight {
    eulerRotation: Qt.vector3d(-60, 45, 0)
    castsShadow: true
}
```

影子的深浅您调灯上的 `shadowFactor`，出厂的值是 75（`qquick3dabstractlight_p.h:149–150`）。影子边缘出了条纹伪影，您调 `shadowBias`，出厂的值是 10。这些也都是灯的属性，改模型是找不到它们的。

## 相机跟着键盘走，控制器在 Helpers 模块里

您在 View3D 里放一个 `WasdController`，相机就归它管了，`controlledObject` 指向您要控制的节点，`speed` 是移动的速度（`WasdController.qml:9–11`）。它的源码在 Helpers 模块下，import 的时候您要多写一行：

```qml
import QtQuick3D.Helpers

WasdController {
    controlledObject: camera
    speed: 0.1
}
```

它是键盘 WASD 加鼠标转向的第一人称走法，绕着物体转的轨道视角它给不了，要做轨道旋转您得自己拿 MouseArea 改相机的 `eulerRotation`，教材的 [可旋转的展品](/gui/24-gpu-and-3d/04-quick3d-rotating-exhibit) 一篇就是这么搭的。

## C++ 侧只剩加载 QML

场景全部写在 QML 里的话，main.cpp 您只要创建 QQmlApplicationEngine 加载主 QML 文件，配套的入门示例就是这么写的：

```cpp
QQmlApplicationEngine engine;
engine.load(QUrl(QStringLiteral("qrc:/qt/qml/Quick3DScene/Main.qml")));
```

QML 文件得过 `qt_add_qml_module` 的注册，示例的模块 URI 是 Quick3DScene（`src/examples/beginner/05-other-modules/15-qtquick3d-beginner/CMakeLists.txt:37`），注册完了文件就住在 qrc 的对应路径下面。CMake 的链接里，您要写上 Qt6::Quick 和 Qt6::Quick3D 两个模块。

## 另见

- [速查：QtQuick3D](/cheatsheet/05-other-modules/15-qtquick3d)，View3D、Model、材质和灯光的速查卡。
- [手册：Qt3D 基础](/beginner/05-other-modules/14-qt3d-basic)，用 C++ 实体组件做 3D 的另一条路。
- [手册：QtQuick3D Physics](/beginner/05-other-modules/16-qtquick3d-physics)，给 3D 场景加物理模拟的模块。
- [教程：选读 QML 基础后，用 Qt Quick 3D 摆放一件可旋转的展品](/gui/24-gpu-and-3d/04-quick3d-rotating-exhibit)，轨道相机和自转动画的搭法。
- [教程：在 Qt Quick 3D Physics 中比较物体的可见轮廓与碰撞形状](/gui/24-gpu-and-3d/05-quick3d-physics-shapes)，看得见的形状和碰得着的形状。
- [文档：View3D（Qt 6）](https://doc.qt.io/qt-6/qml-qtquick3d-view3d.html)，[Model](https://doc.qt.io/qt-6/qml-qtquick3d-model.html)，[PrincipledMaterial](https://doc.qt.io/qt-6/qml-qtquick3d-principledmaterial.html)，[Qt Quick 3D 模块](https://doc.qt.io/qt-6/qtquick3d-index.html)。
