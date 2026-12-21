---
title: "Qt3DWindow 速查"
description: "Qt3DWindow 怎么创建窗口和根实体、怎么挂组件、怎么摆几何体、怎么配相机和光源，笔者按用法逐个讲。"
classes:
  - Qt3DWindow
  - QEntity
  - QTransform
  - QPhongMaterial
  - QDirectionalLight
  - QOrbitCameraController
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# Qt3DWindow 速查

Qt3DWindow 是 Qt 3D 的 3D 渲染窗口，您交一棵实体树给它，画面就是它画的。笔者在本页按用法把窗口、实体、几何体、相机和光源的 API 讲一遍。机制和容易出事的点归手册页管，本页您只看怎么用。

## 创建窗口和根实体

Qt3DWindow 继承的是 QWindow，所以程序的入口您用 QGuiApplication 就够了：

```cpp
#include <QGuiApplication>
#include <Qt3DExtras/Qt3DWindow>
#include <Qt3DCore/QEntity>

auto *view = new Qt3DExtras::Qt3DWindow();
auto *root = new Qt3DCore::QEntity();
view->setRootEntity(root);
view->setTitle("我的场景");
view->resize(900, 650);
view->show();
```

根实体是场景树的最顶端，后面的实体都建在它的下面，您销毁它的时候整棵树是一起没的。要嵌进 QWidget 的界面的话，您用 `QWidget::createWindowContainer(view, this)` 包一层，返回的容器是可以直接 `addWidget()` 的。

## 挂组件，一个可见物体三件套

QEntity 本身是没有样子的，看得见的物体您要挂 Mesh（形状）、Material（外观）、Transform（位置）三种组件：

```cpp
#include <Qt3DExtras/QSphereMesh>
#include <Qt3DExtras/QPhongMaterial>
#include <Qt3DCore/QTransform>

auto *ball = new Qt3DCore::QEntity(root);

auto *mesh = new Qt3DExtras::QSphereMesh(ball);
mesh->setRadius(1.5f);

auto *material = new Qt3DExtras::QPhongMaterial(ball);
material->setDiffuse(QColor(70, 130, 230));

auto *transform = new Qt3DCore::QTransform(ball);
transform->setTranslation(QVector3D(-4, 1.5f, 0));

ball->addComponent(mesh);
ball->addComponent(material);
ball->addComponent(transform);
```

父对象在创建的时候给上，组件的释放就跟着实体走了。`addComponent()` 对没有父对象的组件也会把实体设成它的父，所以父对象忘了写也是不漏内存的。组件您挂多少个都不限量，同一个实体是可以同时挂网格和光源的。

## 预置几何体，不用准备模型文件

Qt3DExtras 给了几种常用的几何体，您搭原型场景的时候拿它们就够了：

```cpp
auto *sphere = new Qt3DExtras::QSphereMesh();
sphere->setRadius(1.5f);
sphere->setSlices(32);   // 经向细分数，越大越光滑
sphere->setRings(32);    // 纬向细分数

auto *cube = new Qt3DExtras::QCuboidMesh();
cube->setXExtent(2.0f);  // 三个轴的尺寸
cube->setYExtent(2.0f);
cube->setZExtent(2.0f);

auto *ground = new Qt3DExtras::QPlaneMesh();
ground->setWidth(30.0f);
ground->setHeight(30.0f);
```

QPlaneMesh 默认是平躺在 XZ 平面上的，法线朝的是上边，您直接拿它当地面用就行了。您把细分数调大，球面就更光滑了，顶点的数量也跟着多了起来，32 对一般的场景是够用的。圆环的话您用 QTorusMesh，`setRadius` 管的是环的半径，`setMinorRadius` 管的是管道的粗细。

## 相机，窗口自带一个

`camera()` 返回的是窗口自带的相机，位置、看向的点、视场角，您都在它的上面设：

```cpp
auto *camera = view->camera();
camera->setPosition(QVector3D(0, 8, 20));   // 相机在哪
camera->setViewCenter(QVector3D(0, 0, 0));  // 看向哪个点
camera->setFieldOfView(45.0f);              // 垂直视场角，单位度
camera->setNearPlane(0.1f);                 // 近处裁剪面
camera->setFarPlane(100.0f);                // 远处裁剪面
```

宽高比是不用您设的，窗口的大小变了它自己会跟着重算。比近裁剪面近、或者比远裁剪面远的物体，画面里是没有的，场景大的时候您要把远裁剪面调大。

## 鼠标拖拽和缩放，挂个轨道控制器

```cpp
#include <Qt3DExtras/QOrbitCameraController>

auto *orbit = new Qt3DExtras::QOrbitCameraController(root);
orbit->setCamera(view->camera());
orbit->setLinearSpeed(50.0f);  // 平移和缩放的速度
orbit->setLookSpeed(180.0f);   // 旋转的速度
```

您挂上控制器之后，左键的拖拽干的是平移，右键的拖拽才是绕着看点的旋转，滚轮管的是缩放。控制器要挂在实体树的下面才生效，参数里的 root 就是干这个用的。

## 光源和材质

方向光模拟的是平行光，照得也是均匀的，大场景里您常用它：

```cpp
#include <Qt3DRender/QDirectionalLight>

auto *lightEntity = new Qt3DCore::QEntity(root);
auto *light = new Qt3DRender::QDirectionalLight();
light->setWorldDirection(QVector3D(-1, -1, -1).normalized());
light->setColor(QColor(255, 255, 255));
light->setIntensity(0.8f);
lightEntity->addComponent(light);
```

方向不设的话它是竖直往下照的，`setWorldDirection` 接的是光行进的方向，您传之前归一化一下就行。点光源的话您用 QPointLight，它的亮度是随距离衰减的，位置挂在它的 Transform 上。

您调 Phong 材质的时候，四个分量是各管一段的，`setAmbient` 管的是无光照时的底色，`setDiffuse` 管的是主色调，`setSpecular` 管的是高光的颜色，`setShininess` 管的是高光的锐度，您调的值越大，高光的亮点就越小：

```cpp
material->setAmbient(QColor(20, 20, 20));
material->setDiffuse(QColor(70, 130, 230));
material->setSpecular(QColor(255, 255, 255));
material->setShininess(80.0f);
```

| 想做的事 | 用的 API |
| --- | --- |
| 创建窗口和根实体 | `Qt3DWindow`、`setRootEntity()` |
| 嵌进 QWidget 布局 | `QWidget::createWindowContainer()` |
| 给实体挂形状、外观、位置 | `addComponent()`，配 QSphereMesh、QPhongMaterial、QTransform |
| 拿相机调视角 | `camera()`，配 `setPosition()`、`setViewCenter()` |
| 鼠标交互 | QOrbitCameraController，配 `setCamera()` |
| 打光 | QDirectionalLight，配 `setWorldDirection()` |

## 另见

- [手册：Qt3DWindow](/beginner/05-other-modules/14-qt3d-basic)，组件的生命周期归谁管、窗口自带的相机谁在改宽高比、方向光默认照向哪。
- [文档：Qt 3D 模块总览（Qt 6）](https://doc.qt.io/qt-6/qt3d-index.html)，[QEntity（Qt 6）](https://doc.qt.io/qt-6/qt3dcore-qentity.html)。
