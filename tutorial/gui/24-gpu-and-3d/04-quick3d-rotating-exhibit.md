---
title: "选读 QML 基础后，用 Qt Quick 3D 摆放一件可旋转的展品"
description: "三段 QML 摆出一件自转的木质展品，相机、灯光和轨道控制器各司其职，附一份 offscreen 沙盒里 View3D 拒绝渲染的如实记录和桌面验证的步骤。"
current_status:
  title: 教材已成稿
  detail: 第 24 章 · 第 4 节
  variant: published
---

# 选读 QML 基础后，用 Qt Quick 3D 摆放一件可旋转的展品

Widgets 那套窗口您已经写熟了，QML 的对象、属性和作用域咱们在第二十三卷的 [用 QML 重新描述字号预览窗，辨认对象、属性和作用域](/gui/23-qml-from-widgets/01-qml-redescribe-font-preview) 里一起辨认过了，这一篇咱们就借着那点底子，用 Qt Quick 3D 摆一件会自转的展品。学完您手里会有一对能编译运行的 QML 文件，`Exhibit.qml` 管的是展品自己，`main.qml` 管的是舞台，您还能用鼠标转着看、拖着拉近拉远。模块和授权咱们照例交代，本机的 Qt 6.12.0（Linux）装好了 `Qt6Quick3D` 模块，doc.qt.io 的 Qt Quick 3D 模块页笔者打开核对过，授权写的是商业许可或 GPLv3 的组合。代码笔者在 Qt 6.12.0（Linux）上编译，offscreen 的现象是本机实录，咱们原样贴在下面。

## 展品自己管自己

咱们把展品写成一个独立的 QML 组件，底座、立柱、顶饰的 `Model` 在咱们手里摞在一起，自转的动画也长在它身上：

```qml
import QtQuick
import QtQuick3D

Node {
    id: exhibit

    // 一件木质展品：立方体做底座，圆柱做立柱，球做顶饰
    Model {
        id: base
        source: "#Cube"
        scale: Qt.vector3d(1.2, 0.2, 1.2)
        position: Qt.vector3d(0, -80, 0)
        materials: [
            DefaultMaterial {
                diffuseColor: "#5a4232"
            }
        ]
    }
    Model {
        id: pillar
        source: "#Cylinder"
        scale: Qt.vector3d(0.4, 1.4, 0.4)
        position: Qt.vector3d(0, 0, 0)
        materials: [
            DefaultMaterial {
                diffuseColor: "#8a5a2b"
            }
        ]
    }
    Model {
        id: gem
        source: "#Sphere"
        scale: Qt.vector3d(0.6, 0.6, 0.6)
        position: Qt.vector3d(0, 90, 0)
        materials: [
            DefaultMaterial {
                diffuseColor: "#3a7bd5"
                specularAmount: 0.6
                specularRoughness: 0.2
            }
        ]
    }

    RotationAnimation on eulerRotation.y {
        from: 0
        to: 360
        duration: 8000
        loops: Animation.Infinite
    }
}
```

展品的根是 `Node`，它管的是位置和层级，自己也不占咱们的屏幕，跟咱们 Widgets 里那些看不见的布局容器是一个思路。三个 `Model` 分别用内置的 `#Cube`、`#Cylinder`、`#Sphere` 做形状，`scale` 和 `position` 把它们摞成一件展品的样子，材质咱们用 `DefaultMaterial` 给出颜色和高光。`RotationAnimation` 挂在展品的 `eulerRotation.y` 上，八秒转一圈的节奏，展品就这样自己转起来了。

## 舞台上的相机、灯光和控制器

舞台是 `main.qml` 里的一棵 `Node`，相机和灯光由咱们挂上去，展品也在咱们搭的这个舞台上站着：

```qml
import QtQuick
import QtQuick3D
import QtQuick3D.Helpers

View3D {
    width: 800
    height: 600

    Node {
        id: scene

        PerspectiveCamera {
            id: camera
            position: Qt.vector3d(0, 300, 700)
            eulerRotation.x: -22
            fieldOfView: 45
        }
        DirectionalLight {
            eulerRotation.x: -45
            eulerRotation.y: 30
            brightness: 1.2
        }
        Exhibit {
            id: exhibit
            scale: Qt.vector3d(2, 2, 2)
        }
    }

    OrbitCameraController {
        camera: camera
        origin: scene
        mouseEnabled: true
    }
}
```

`PerspectiveCamera` 替咱们站在高处往下看，`eulerRotation.x` 给了它一个俯角，`DirectionalLight` 从斜上方给咱们摆好的展品打光，`brightness` 负责调的是亮度。`OrbitCameraController` 是咱们从 `QtQuick3D.Helpers` 导入的现成控制器，`camera`、`origin` 两个属性咱们一接上，您按住左键拖动，就是围着舞台转的，滚轮让您一滚，就是拉近拉远的，旋转和缩放的操作咱们一行代码都不用写。控制器围着转的原点交给 `origin` 管，咱们把它接到舞台的 `Node` 上，转动的圆心就是展品的中心，这个接法跟您把相机挂到哪个节点上是两回事，咱们值得分开记。

缩放的层级咱们也留一句给您。`main.qml` 里给 `Exhibit` 整体乘了一个 `scale: Qt.vector3d(2, 2, 2)`，展品内部的三个 `Model` 还各管各的尺寸，两层尺寸相乘才是屏幕上的大小。这样的分层有个好处，调展品的比例只动外面那一层，展品内部三个部件的相对关系一动没动，跟咱们在 Widgets 里给整个容器套一个缩放是一个思路。

装载这一段咱们把能跑的写法整个交给您。咱们的 CMake 里，`qt_add_executable` 和 `qt_add_qml_module` 是写在同一个 target 上的，分开写的话两个目标会重名撞车：

```cmake
qt_add_executable(quick3d-lab main.cpp)
qt_add_qml_module(quick3d-lab
    URI quick3dlab
    VERSION 1.0
    QML_FILES Exhibit.qml main.qml
)
target_link_libraries(quick3d-lab PRIVATE Qt6::Gui Qt6::Qml Qt6::Quick Qt6::Quick3D)
```

`find_package` 那一行要给咱们带上 `Quick3D` 组件。装载的路径咱们没有走 qrc，`qt_add_qml_module` 的资源前缀受 QTP0001 策略的影响，各版本登记的位置不一样，咱们把两份 QML 直接拷到可执行文件的旁边，当成磁盘上的文件来读它们：

```cpp
#include <QQmlEngine>

QQuickView view;
view.engine()->addImportPath(QCoreApplication::applicationDirPath());
view.setSource(QUrl::fromLocalFile(QCoreApplication::applicationDirPath()
                                   + QStringLiteral("/main.qml")));
```

咱们的 `addImportPath` 指到了可执行目录，`Exhibit.qml` 就住在 `main.qml` 的旁边，QML 引擎在同一目录找组件不用咱们登记。要是您想给组件安一个正式的模块名，`qt_add_qml_module` 的 `URI` 参数就是干这个的，qrc 的装载写法您按所装 Qt 版本的策略文档对好前缀再用。

> 配图待制作：咱们把展品窗口的截图放进对照图，标出相机、灯光、展品各自的方位（对照：咱们的 QML 节点树与画面里三样东西的对应）

## 本机实验：QML 装载成功，画面拒绝渲染

编译这一关是过的，笔者的工程建在 `/tmp/gui-snippets-batch11/quick3d-lab/` 里，`qt_add_qml_module` 把 QML 收编进了资源。跑是能跑的，`QQuickView` 没有给咱们报装载错误，咱们在 `setSource` 之后马上打印状态码，拿到的是 1，对应的是 `QQuickView::Status` 枚举里的 `Ready`（四个值依次是 `Null`、`Ready`、`Loading`、`Error`），也就是说咱们的 QML 在这一步已经装载完成了，枚举的次序笔者按 Qt 6.9.1 的 qquickview.h 核对过，窗口也弹得出来给咱们看，但 stderr 里给了咱们这样两行警告（笔者加了 `QT_FORCE_STDERR_LOGGING=1`，输出咱们原样贴）：

```text
Unexpected condition met: "QSGRendererInterface::isApiRhiBased(rif->graphicsApi())" in file /usr/src/debug/qt6-quick3d/qtquick3d/src/quick3d/qquick3dviewport.cpp, line 561
The Qt Quick scene is using a rendering method that is not based on QRhi and a 3D graphics API. Qt Quick 3D is not functional in such an environment. The View3D item is not going to display anything.
```

咱们又试了 `QT_QUICK_BACKEND=software` 想走软件渲染，同样的警告又来了一遍。也就是说 QML 这一层在 offscreen 下是通的，卡住的是渲染这一层，Qt Quick 3D 的 `View3D` 明确说了这样的环境里它不显示任何东西。这个行为笔者也对上了出处，出处在 Qt Quick 3D 的源码里，文件是咱们看到的 qquick3dviewport.cpp，桌面上的验证留给您：

```bash
cmake -B build -S .
cmake --build build -j4
./build/quick3d-lab
```

带显示器的桌面上运行起来，您应当看到一个 800×600 的窗口，木质展品缓缓地自转，蓝球顶饰上会有一道高光从您眼前划过。您按住左键拖动，相机就围着展品转起来了，滚轮一滚就前后推近拉远了，这两样手感都是 `OrbitCameraController` 给的。想改展品的转速，您把 `Exhibit.qml` 里 `duration` 的 8000 改小，转得就快了。想换转轴的话，动画挂的 `eulerRotation.y` 改成 `x`，展品就换成前后翻滚的转法，您把两处改完，QML 里属性和动画的关系也就顺手过了一遍。

## 官方文档参考

模块的构成与授权，笔者以 doc.qt.io 的 Qt Quick 3D 模块页核对过，offscreen 的拒绝行为以本机 Qt 6.12.0 的运行记录为准。

- [Qt 文档 · Qt Quick 3D 模块](https://doc.qt.io/qt-6/qtquick3d-index.html)：模块介绍、QML 导入名、CMake 接入写法与授权说明。
