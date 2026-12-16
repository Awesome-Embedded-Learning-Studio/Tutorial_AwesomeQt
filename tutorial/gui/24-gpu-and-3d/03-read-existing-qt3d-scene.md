---
title: "接手已有的 Qt 3D 场景，从相机、光源和实体认路"
description: "同事留下的 Qt 3D 工程没有地图，咱们用一段递归打印把实体树和组件类型摊开：三样东西先找齐，场景就认得路了，附一份本机 offscreen 的如实记录。"
current_status:
  title: 示例有试跑记录
  detail: 第 24 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 接手已有的 Qt 3D 场景，从相机、光源和实体认路

同事休假了，留下一个能转的三维演示工程，文档一行都没给咱们留，您打开一看，几十个 `QEntity` 在咱们眼前互相挂着，咱们的眼睛一时不知道往哪看。这一篇写给碰到类似场面的您：咱们给您一套认路的顺序，学完您能把任何一个现成场景的实体树打印出来，还能顺着相机、光源、网格三样东西把画面的来龙去脉读明白。模块和授权咱们照例交代，本机的 Qt 6.12.0（Linux）装好了 Qt 3D 全套 CMake 配置，doc.qt.io 的 Qt 3D 模块页笔者打开核对过，授权是商业许可与 LGPL-3.0、GPL-2.0 并列的组合。实体树的打印笔者在 Qt 6.12.0（Linux）上编译运行得到，输出咱们原样贴在下面。

## 实体挂组件，场景是一棵树

Qt 3D 的组织方式咱们可以拿第二卷的对象树来对照，[窗口关了，控件归谁管](/gui/02-object-collaboration/01-who-owns-the-widgets) 讲过 QObject 父子关系的管法，Qt 3D 在上面加了一层自己的分工。`Qt3DCore::QEntity` 是咱们看到的节点，它自己可是不画任何东西的，画面上的能力全靠挂上去的组件，咱们说的网格、材质、变换、灯光，每一种组件都是 `Qt3DCore::QComponent` 的子类。一个实体挂上 `QCuboidMesh` 就有了立方体的形状，再挂一个 `QPhongMaterial` 就有了受光的表面，挂上 `QTransform` 就有了位置和姿态。咱们读陌生代码的时候，看的就是每个实体挂了什么组件，组件定的是角色，实体搭的是结构。

渲染这一侧站着的是 `Qt3DExtras::Qt3DWindow`，它给咱们备好了默认的渲染管线，场景的根实体交给它的 `setRootEntity`，画面就有了着落。相机不用咱们新建，`Qt3DWindow` 里自带了一架，`view.camera()` 取出来就能给咱们摆位置。

## 认路的顺序：相机、光源、网格

咱们看一个场景，其实是回答三个问题。咱们的观众站在哪里，由相机的位置和朝向来答，`QCamera` 的 `position` 和 `viewCenter` 说了算。是谁在照亮咱们的场景，答案在挂了 `QPointLight` 或 `QDirectionalLight` 的实体身上，它们决定画面里的明暗。什么东西被咱们看见了，答案是挂了网格组件的实体，不管是 `QCuboidMesh` 还是咱们从文件加载的 `QMesh`，画面的主角都在它们身上。这三样咱们找齐了，剩下的实体多半是变换、材质和辅助逻辑，咱们顺着树往下读就行。

场景本身咱们按输出里的三样搭起来，挂组件的 `addComponent` 是这里的要紧动作，只把父对象传给组件的构造函数是不够的，那样挂上的只是对象树的父子关系，组件挂上实体靠的是这一下：

```cpp
auto* mesh_entity_ = new Qt3DCore::QEntity(scene_);
auto* cuboid = new Qt3DExtras::QCuboidMesh(mesh_entity_);
mesh_entity_->addComponent(cuboid);
auto* material = new Qt3DExtras::QPhongMaterial(mesh_entity_);
mesh_entity_->addComponent(material);
auto* light = new Qt3DRender::QPointLight(light_entity_);
light_entity_->addComponent(light);
```

找的时候咱们不动手猜，咱们写一段递归打印，把树和组件的类型摊开在日志里：

```cpp
static void print_entity_tree(Qt3DCore::QEntity* entity, int depth)
{
    QString components;
    const auto comps = entity->components();
    for (Qt3DCore::QComponent* comp : comps)
        components += QStringLiteral(" %1").arg(comp->metaObject()->className());
    std::fprintf(stderr, "%*s%s (%s)%s\n", depth * 2, "",
                 entity->objectName().toUtf8().constData(),
                 entity->metaObject()->className(), components.toUtf8().constData());
    for (QObject* child : entity->children()) {
        if (auto* childEntity = qobject_cast<Qt3DCore::QEntity*>(child))
            print_entity_tree(childEntity, depth + 1);
    }
}
```

咱们的打印函数从根实体出发，把层级按缩进给咱们排出来，每个实体后面跟着它挂的全部组件的类名。咱们给它配的场景很小，一根挂了网格和材质的柱子，一盏点亮的点光源，一架就位的相机，跑出来的树是这样的（笔者的工程建在 `/tmp/gui-snippets-batch11/qt3d-lab/`，跑在 offscreen 的平台上，输出咱们原样贴）：

```text
scene (Qt3DCore::QEntity)
  mesh_entity (Qt3DCore::QEntity) Qt3DExtras::QCuboidMesh Qt3DExtras::QPhongMaterial Qt3DCore::QTransform
  light_entity (Qt3DCore::QEntity) Qt3DRender::QPointLight Qt3DCore::QTransform
  camera (Qt3DRender::QCamera) Qt3DRender::QCameraLens Qt3DCore::QTransform
```

您把输出拿回来对一遍，认路的三个问题就都有答案了。`mesh_entity` 挂着的是立方体网格和 phong 材质，它是画面的主角，`light_entity` 挂的是点光源，明暗的事归它管，`camera` 这个名字是咱们自己起的 `objectName`，它身上还带着镜头和变换的组件。咱们再往打印输出里多看一层。`camera` 身上挂的 `Qt3DRender::QCameraLens` 管的是透视投影的参数，您调近远裁剪和视场角都得从它下手，`light_entity` 上的 `QTransform` 决定的就是灯往哪儿放，挪它的平移分量，画面里的明暗分布跟着挪。组件的类名既然都打在日志里，您照着类名翻文档，比咱们在代码里凭印象翻找快得多。

这棵树在咱们眼里虽小，咱们的读法却是跟同事那个大工程一样的，树在咱们手里打印出来之后，主角和灯光就会自己浮上咱们眼前。

> 配图待制作：咱们把实体树和窗口画面的对应关系画成一张示意图，树的每个节点对着画面里的什么（对照：咱们的打印输出与渲染结果的对应）

## 本机实验：窗口建得出来，渲染起不来

打印树的这一步不需要窗口，咱们上面的输出就是这么拿到的。真正的 `Qt3DWindow` 渲染在本机也是试过的，`view.show()` 之后进程不动了，一行日志都没给咱们出，笔者用 `timeout` 才把它收掉。挂住是笔者环境里的记录，走查的同事在同版本上看到过当场退出，两种表现咱们归不到一个条件上，能确认的是 offscreen 平台给不了三维渲染要的上下文，这个现象跟前面 `QOpenGLWidget` 的遭遇是同一类。也就是说树咱们的机器能打印，画面得请您在桌面上看。

桌面上验证您这样走，您把场景和 `Qt3DWindow` 组装起来，根实体咱们用 `setRootEntity` 交给窗口，尺寸咱们 `resize` 到 800×600 之后再 `show()`。程序应当给咱们弹出一个三维窗口，深色的背景上立着受光的立方体，您改一改 `camera_->setPosition` 里的坐标，窗口里的立方体会换一个角度看着您，再挪一挪 `light_entity_` 的位置，立方体表面的明暗也跟着变了。两个动作都灵了，场景在咱们手里就算认完了路。

## 官方文档参考

实体与组件的分工，笔者以 Qt 6.9.1 源码里的 qt3d 模块和 doc.qt.io 的 Qt 3D 模块页核对过，授权信息咱们取自模块页。

- [Qt 文档 · Qt 3D 模块](https://doc.qt.io/qt-6/qt3d-index.html)：模块构成、CMake 接入写法、平台支持与授权说明。
