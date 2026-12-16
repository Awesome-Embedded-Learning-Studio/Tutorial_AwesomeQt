---
title: "在 Qt Quick 3D Physics 中比较物体的可见轮廓与碰撞形状"
description: "看得见的网格和撞得着的形状是两回事：咱们按官方文档对照预定义形状与自定义形状的取舍，给一颗滚落的球配上简单碰撞形状，附本机未装模块的说明与桌面验证的步骤。"
current_status:
  title: 教材已成稿
  detail: 第 24 章 · 第 5 节
  variant: published
---

# 在 Qt Quick 3D Physics 中比较物体的可见轮廓与碰撞形状

一颗高脚杯落了地，屏幕上碎成渣的假象大家都见过，可物理引擎真正参与计算的，从来不是屏幕上那圈细细的杯沿。这一篇是这一卷的末篇，写给读完了 QML 基础、也看过上一篇 Quick 3D 展品的您：学完您能说清可见轮廓和碰撞形状为什么是两套东西，会照着官方文档给一个滚动的球挑合适的碰撞形状，还能在桌面上把您的落体实验跑起来。这一篇的模块情况咱们照实交代，本机的 Qt 6.12.0（Linux）没有装 Qt Quick 3D Physics，CMake 的模块目录里找不到它的配置文件，下面的代码是笔者按 doc.qt.io 的模块页和形状指南写的，咱们没有编译过，您当未验证的模板来读。

## 看得见的归 Model，撞得着的归 CollisionShape

物理引擎看的形状和您眼睛看的形状，官方文档在形状指南里写得分开了。碰撞形状定义的是物体在物理模拟里的形状和范围，它通常比物体的视觉外观简单。预定义的形状有四种，咱们从文档里记下了 `BoxShape`、`SphereShape`、`CapsuleShape` 和 `PlaneShape`，文档说明它们的处理是被优化过的，您用它们做模拟，咱们的场景一般能跑得更快。自定义的三种，名字是咱们查文档记下的 `ConvexMeshShape`、`HeightFieldShape` 和 `TriangleMeshShape`，灵活性换来的是性能上的代价。

形状得挂在物体身上才起得了作用，物体在文档里分成了两种。`StaticRigidBody` 是咱们脚下不动的地面、斜坡和墙，`DynamicRigidBody` 是会动的那一类物体，受力和碰撞都发生在它的身上。咱们可以让一个物体挂上多个碰撞形状，有效的形状是这些形状的并集，形状之间的相对位置是固定的，因为物体在咱们的模拟里是刚体。

## 给一颗滚落的球挑形状

咱们拿一个最小的场景比较两种轮廓。视觉给的是一颗球和一个方盒地面，碰撞的形状给球配 `SphereShape`，给地面配 `BoxShape`，咱们把模板按文档写成下面这样（未编译）：

```qml
import QtQuick
import QtQuick3D
import QtQuick3D.Physics

View3D {
    width: 800
    height: 600

    Node {
        id: scene

        PerspectiveCamera {
            id: camera
            position: Qt.vector3d(0, 400, 900)
            eulerRotation.x: -20
        }
        DirectionalLight {
            eulerRotation.x: -45
            brightness: 1.2
        }

        // 地面：看得见的是一个薄盒，撞得着的是整块 BoxShape
        StaticRigidBody {
            position: Qt.vector3d(0, 0, 0)
            collisionShapes: [
                BoxShape {
                    extents: Qt.vector3d(800, 20, 800)
                }
            ]
            Model {
                source: "#Cube"
                scale: Qt.vector3d(8, 0.2, 8)
                materials: [
                    DefaultMaterial {
                        diffuseColor: "#6b4f3a"
                    }
                ]
            }
        }

        // 球：视觉是一颗 Sphere，碰撞也是 SphereShape，大小对得上
        DynamicRigidBody {
            id: ball
            position: Qt.vector3d(0, 400, 0)
            collisionShapes: [
                SphereShape {
                    diameter: 60
                }
            ]
            Model {
                source: "#Sphere"
                scale: Qt.vector3d(0.6, 0.6, 0.6)
                materials: [
                    DefaultMaterial {
                        diffuseColor: "#3a7bd5"
                    }
                ]
            }
        }
    }
}
```

形状指南里还有一句提醒值得您记着，静态的物体按设计是不动的，您硬去挪它，模拟的表现就不听使唤了，停在它身上的动态物体也不会被叫醒，环境要动的话，文档让您换动态物体来做。您读这段模板的时候，值得您把两套轮廓分开对一遍。地面看得见的部分是 `scale` 压扁了的 `#Cube`，撞得着的部分是 `extents` 给出的盒子，这个属性填的是盒子的全长而不是一半，两边的尺寸是咱们各自给的，对齐的责任在写代码的人身上。球这一边对咱们比较省心，视觉和碰撞给的都是球形，半径对齐了，滚动的表现就不会骗人。要是咱们给一颗多面体的宝石，视觉的轮廓棱棱角角，碰撞按文档的取舍就给 `SphereShape` 或 `ConvexMeshShape`，咱们宁可碰得粗一点，也别让咱们的模拟卡下来。

> 配图待制作：咱们把同一件物体的可见轮廓和碰撞形状画在一张对照图上，碰撞形状用线框叠在网格外面（对照：咱们的视觉网格与碰撞形状的分离）

## 本机的情况与桌面上验证的步骤

笔者的机器上没有这个模块，编译这一关咱们走不了，`find_package` 里写了 `Quick3DPhysics` 组件的话，CMake 就会报找不到包的错，这个现象是您装模块之前就会看到的。桌面上验证您这样走，装好 Qt Quick 3D Physics 之后咱们构建运行，窗口里那颗球应当从 400 的高度落到木色的地面上，弹一下再停稳给您看。您把球的 `diameter` 和 `Model` 的 `scale` 改得对不上，落地的贴合程度马上就露馅了，这一步做完了，可见轮廓和碰撞形状的分工您就亲手摸过一遍了。

## 这条选修线到这里走完

咱们从网络会话的请求出发，走过设备现场的数据，翻过数据库与打印的卷，听过音视频与语音的一卷，也在从 Widgets 看 QML 的那卷里换过一套界面语言，最后爬到这一卷的图形加速和三维场景，第七部的选修专题到这里走完了。回头咱们再看一遍当初的约定，选修的专题按应用的需要选读，动手之前核对 Qt 版本提供的模块、授权条件、系统依赖和硬件支持，跑不了的环境咱们如实记录，把验证的步骤交还给桌面。这套办法在您手里不挑专题，您下次碰到 Qt Quick 3D Physics 之外的陌生模块，用的还是同一个核对的路数。想接着往下走的读者，回到目录里标了 ★ 的主线，您从第十八卷的收尾篇起步，就是您做过的那篇 [换台电脑从源码构建设置窗口，用键盘复做应用、取消和重开实验](/gui/18-test-compat-deliver/12-rebuild-on-another-machine) 的键盘实验，咱们主线再见。

## 官方文档参考

形状与物体的分工，笔者以 doc.qt.io 的 Qt Quick 3D Physics 模块页和形状指南核对过，本机模块缺失的情况是笔者在自己机器上确认的。

- [Qt 文档 · Qt Quick 3D Physics 模块](https://doc.qt.io/qt-6/qtquick3dphysics-index.html)：模块介绍、QML 导入名与授权说明。
- [Qt 文档 · Shapes, Bodies and Joints](https://doc.qt.io/qt-6/qtquick3dphysics-shapes-bodies.html)：预定义形状与自定义形状的取舍，静态与动态物体的分工。
