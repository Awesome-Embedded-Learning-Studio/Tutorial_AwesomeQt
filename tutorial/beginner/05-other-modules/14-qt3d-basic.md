---
title: "Qt3DWindow：从空窗口到一个有光照的 3D 场景"
description: "Qt3DWindow 为什么进不了布局，组件挂上去之后归谁管，平面默认躺在哪，窗口自带的相机谁在改它的宽高比，轨道控制器的左右键各干什么，方向光不设方向时照向哪。行为对照 Qt 6.9.1 源码。"
classes:
  - Qt3DWindow
  - QEntity
  - QComponent
  - QTransform
  - QPhongMaterial
  - QDirectionalLight
  - QOrbitCameraController
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# Qt3DWindow：从空窗口到一个有光照的 3D 场景

Qt3DWindow 是 Qt 3D 给您备好的 3D 渲染窗口，您把一棵实体树交给它，画面就是它画的。QtQuick3D 是 Qt 里做 3D 的另一条路，它走的是 QML，咱们本页走的是 C++ 的 Qt 3D，场景里的每个对象是一个 QEntity，外观和行为由挂在它身上的 QComponent 决定。

创建窗口、摆一个根实体（场景树的最顶端，后面的所有实体都是它的子孙），您十来行就有了个壳：

```cpp
#include <Qt3DExtras/Qt3DWindow>
#include <Qt3DCore/QEntity>

auto *view = new Qt3DExtras::Qt3DWindow();
auto *root = new Qt3DCore::QEntity();
view->setRootEntity(root);
view->show();
```

光有壳是没有画面的，画面要靠您往根实体的下面挂组件。本页把几处值得讲的机制顺着走一遍，走完了您再看页尾的另见。

## Qt3DWindow 是 QWindow，进不了 QWidget 的布局

您想在现有的窗口程序里塞一块 3D 视图，把 Qt3DWindow 直接塞给 QVBoxLayout 的话，编译器是会拦住您的。Qt3DWindow 继承的是 QWindow，布局收的是 QWidget，两边是接不上的（`qt3dwindow.h:43`）。

要嵌进 QWidget 的界面，咱们用 `QWidget::createWindowContainer()` 包一层，它返回的容器能进布局（`qwidget.h:655`）：

```cpp
auto *container = QWidget::createWindowContainer(view, this);
layout->addWidget(container);
```

界面上只有一块 3D 视图的时候，您直接拿 Qt3DWindow 当顶层窗口是最省事的写法，入口用 QGuiApplication 就够了，不用换成 QApplication 的。

## 组件挂上去，实体顺手接管了它的生命周期

一个看得见的 3D 物体，您要给它三样组件：Mesh 管的是形状，Material 管的是外观，Transform 管的是位置。组件是 `addComponent()` 挂上去的，挂完之后实体和组件的关系在源码里落了两层，组件列表里记了一份，父子关系里也记了一份（`qentity.cpp:174–193`）：

```cpp
auto *ball = new Qt3DCore::QEntity(root);

auto *mesh = new Qt3DExtras::QSphereMesh();
mesh->setRadius(1.5f);

auto *material = new Qt3DExtras::QPhongMaterial();
material->setDiffuse(QColor(70, 130, 230));

auto *transform = new Qt3DCore::QTransform();
transform->setTranslation(QVector3D(-4, 1.5f, 0));

ball->addComponent(mesh);
ball->addComponent(material);
ball->addComponent(transform);
```

您可能见过“创建组件时要把实体传进构造函数，否则 addComponent 不会接管所有权”的说法，6.9.1 的源码和它是对不上的。`addComponent()` 的注释写得很清楚：组件没有父对象的时候，实体把它设成了自己的孩子，所有权就归了实体（`qentity.cpp:168–181`）。所以上面的代码里 mesh、material、transform 都没有写父对象，ball 销毁的时候它们跟着一起释放了，您不用补一句。

想把父对象写得更直白的话，创建时给上实体也是可以的，两种写法的效果是一样的。挂载的顺序您随意，组件的添加顺序不影响渲染的结果，后端收到的只是关系变化的通知。

## 平面默认躺在地上，法线朝上，地面就用它

您拿 QPlaneMesh 做地面的时候，窗口一开它就是平躺着的，不用您转。顶点的生成代码里，每个顶点写的是 `(x, 0, z)`，法线写的是 `(0, 1, 0)`，平面落在了 XZ 平面上，脸朝着 Y 轴的正方向（`qplanegeometry.cpp:36–67`）。

```cpp
auto *ground = new Qt3DExtras::QPlaneMesh();
ground->setWidth(30.0f);
ground->setHeight(30.0f);
```

想做立在墙上的板子的话，给它挂一个 QTransform 就够了，转个九十度就行了。默认的尺寸在属性里看：宽度、高度两个属性都在 `qplanemesh.h:18–19`，不设的话是单位尺寸，所以地面一定要设得大一点，否则您在原点看到的是指甲盖大的一片。

## camera() 给的是窗口自带的相机，宽高比它自己也在改

Qt3DWindow 里自带了一个 QCamera，您用 `camera()` 把它拿到手（`qt3dwindow.cpp:150–154`）。相机的位置、看向的点、视场角，都是您自己设的：

```cpp
auto *camera = view->camera();
camera->setPosition(QVector3D(0, 8, 20));
camera->setViewCenter(QVector3D(0, 0, 0));
camera->setFieldOfView(45.0f);
camera->setNearPlane(0.1f);
camera->setFarPlane(100.0f);
```

有一个属性您不用自己管，那说的就是宽高比。窗口的大小变了的时候，Qt3DWindow 自己把相机的宽高比重算了一遍（`qt3dwindow.cpp:187`），所以您在代码里找不到 `setAspectRatio` 也不出事，画面是不会被拉伸的。

## 轨道控制器的左右键，干的不是同一种活

您想要鼠标拖拽转视角、滚轮缩放的效果，QOrbitCameraController 一挂就有了：

```cpp
auto *orbit = new Qt3DExtras::QOrbitCameraController(root);
orbit->setCamera(view->camera());
```

您想查按键的话，源码里列的表是很全的（`qorbitcameracontroller.cpp:32–69`），咱们捡常用的说。左键的拖拽干的是平移，相机就整个挪了位置。右键的拖拽才是绕着看点的旋转。滚轮管的是不动看点的推近和拉远。方向键的活是移动相机，Page Up 和 Page Down 干的是前进后退。

有一处容易让您愣一下：左键一按，平移就吃鼠标的位移了（`qorbitcameracontroller.cpp:255–258`）。您只想要右键的旋转、不要左键的平移的话，把 `setLinearSpeed` 调小就行了，平移的幅度跟着这个速度走的。

## 方向光不设方向时是竖直向下照的

场景里没有光的时候，Phong 材质的物体是黑的。最常用的方向光（模拟的是太阳的平行光），您不给方向的话，它的默认方向是 `(0, -1, 0)`，竖直地往下照（`qdirectionallight.cpp:30–33`）：

```cpp
auto *lightEntity = new Qt3DCore::QEntity(root);
auto *light = new Qt3DRender::QDirectionalLight();
light->setWorldDirection(QVector3D(-1, -1, -1).normalized());
light->setColor(QColor(255, 255, 255));
lightEntity->addComponent(light);
```

竖直往下照的光，场景里只摆一个球的时候是够用的，物体朝上的一面亮、侧面暗。摆了几个高低不同的物体、想要斜上方来的光的话，您就把 `setWorldDirection` 写上，参数是光行进的方向，咱们归一化了再传进去。方向光的好处是它不随距离衰减，您摆多大的场景都照得是均匀的。

## Phong 材质的四个分量，调的就是它们

QPhongMaterial 的属性就四个，都列在它的头文件里（`qphongmaterial.h:20–23`），您调效果调的就是它们。ambient 是没有直接光照时的底色，您平时给很暗的值就行。diffuse 管的是主色调，改颜色改的就是它。specular 管的是高光的颜色。shininess 管的是高光的锐度，值越大高光的亮点就越集中。

```cpp
auto *material = new Qt3DExtras::QPhongMaterial();
material->setAmbient(QColor(20, 20, 20));
material->setDiffuse(QColor(70, 130, 230));
material->setSpecular(QColor(255, 255, 255));
material->setShininess(80.0f);
```

想要更接近物理的观感的话，Qt 3D 还有基于金属度粗糙度的 QMetalRoughMaterial，它的参数和 Phong 不一样，咱们本页不展开。

## 另见

- [速查：Qt3DWindow](/cheatsheet/05-other-modules/14-qt3d-basic)，窗口、实体、几何体、相机和光源的速查卡。
- [手册：QQuick3D 场景搭建](/beginner/05-other-modules/15-qtquick3d)，QML 那条路怎么做同样的场景。
- [文档：Qt 3D 模块总览（Qt 6）](https://doc.qt.io/qt-6/qt3d-index.html)
- [文档：QEntity（Qt 6）](https://doc.qt.io/qt-6/qt3dcore-qentity.html)，[QPhongMaterial（Qt 6）](https://doc.qt.io/qt-6/qt3dextras-qphongmaterial.html)，[QOrbitCameraController（Qt 6）](https://doc.qt.io/qt-6/qt3dextras-qorbitcameracontroller.html)
