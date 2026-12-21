---
title: "QGraphicsView：场景、图元和三套坐标"
description: "一次鼠标按下走完视图、场景、图元三层要经过什么，ItemIsMovable 的拖拽是谁替您写的，空点怎么变成橡皮筋选区，重叠图元谁在上命中，悬停事件为什么默认收不到。行为对照 Qt 6.9.1 源码。"
classes:
  - QGraphicsView
  - QGraphicsScene
  - QGraphicsItem
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QGraphicsView：场景、图元和三套坐标

QGraphicsView 是图形视图框架的入口，您要管理几十上百个能各自响应鼠标的图元，用的就是它。框架分了三层，QGraphicsScene 管您的图元数据和事件分发，QGraphicsItem 是每个图元自己的那部分，QGraphicsView 负责把场景画到屏幕上并接住用户的缩放和平移。只是画几个静态矩形的话，QPainter 加 `paintEvent` 就够您用了，不必动这套更重的框架了。

三层的创建加起来不超过十行，您把场景建好，让视图把它抱住了，最后把图元放进了场景里：

```cpp
auto *scene = new QGraphicsScene(0, 0, 800, 600, this);
auto *view = new QGraphicsView(scene, this);
view->setRenderHint(QPainter::Antialiasing);
view->setDragMode(QGraphicsView::RubberBandDrag);

auto *rect = scene->addRect(50, 50, 200, 100,
    QPen(Qt::blue, 2), QBrush(QColor("#D6EAF8")));
rect->setFlags(QGraphicsItem::ItemIsMovable
             | QGraphicsItem::ItemIsSelectable);
```

## 一次鼠标按下，要走完视图、场景、图元三层

您在视图上点了一下图元，自己的 `mousePressEvent` 是怎么被调到的，链路其实是固定的。视图头一个见到您的点击，它把窗口坐标换成了场景坐标，装进一个新的 `QGraphicsSceneMouseEvent` 对象里再发给场景（`qgraphicsview.cpp:3192–3232`）。场景的 `mousePressEvent` 交给内部的分发函数（`qgraphicsscene.cpp:3947–3958`），分发函数找到该收事件的图元，把 `scenePos()` 用图元的变换映射回图元自己的坐标，写进事件的 `pos()` 里再送出去（`qgraphicsscene.cpp:1279–1304`）。所以您在图元的 `mousePressEvent` 里读到的 `event->pos()`，已经是图元坐标了。

图元收到按下之后做什么，它的默认实现里写着（`qgraphicsitem.cpp:7022–7038`），咱们把关键的两条摘出来：

```cpp
    if (event->button() == Qt::LeftButton && (flags() & ItemIsSelectable)) {
        // 单击不带 Ctrl 时清掉别人的选中，选自己
    } else if (!(flags() & ItemIsMovable)) {
        event->ignore();
    }
```

既不能选又不能动的图元，默认实现直接把它的按下标成 ignore，事件到不了别处，咱们也就不用指望框架替它做点什么了。

您继承 QGraphicsScene 重写了 `mousePressEvent` 之后，末尾那句基类调用是不能省的。上面的分发全在基类的实现里，您不调它的话，图元就一次按下都收不到了，`ItemIsMovable` 的拖拽也跟着失灵了。

## ItemIsMovable 一设，拖拽的代码就是框架替您写的

图元设了 `ItemIsMovable` 之后，用户按住它一拖了，图元就跟着鼠标走了，选中的图元还会一起动。移动的实现咱们在 `QGraphicsItem::mouseMoveEvent` 里看得到，左键按着并且标志在的话，它就把场景里选中的图元连同自己一起算位置差（`qgraphicsitem.cpp:7076–7115`），一个 `moveBy` 都不用您写。

位置改了之后您想收到通知，条件就是您给图元设上的 `ItemSendsGeometryChanges` 标志。`setPos` 的实现把这个开关摆得很清楚（`qgraphicsitem.cpp:3848–3876`），标志不在的话，它直接改完位置就返回了，`itemChange()` 一次都不会进到您的代码里：

```cpp
    if (!(d_ptr->flags & (ItemSendsGeometryChanges | ItemSendsScenePositionChanges))) {
        d_ptr->setPosHelper(pos);   // 不发任何通知，直接改
        return;
    }
    // 标志在：问 itemChange(ItemPositionChange, ...)，改完再发 HasChanged
```

`ItemPositionChange` 在位置落地之前来，您把修正后的坐标 `return` 出去就能改它的去处，拖出场景边界的图元用这一招夹回去。`ItemPositionHasChanged` 在您的位置改完之后才来，您只能响应它，改不了值了。想在 `ItemPositionChange` 里调 `setPos()` 是不行的，因为您的回调会把同一个通知再次触发出来，回调自己调自己的话，您的栈就这么满了。

## 空白处一按一拖，怎么就成了橡皮筋选区

用户在空白处按下并拖动了，视图就画出了一个虚线框，框里的图元全被选中，这也是框架替您内置的。顺序您值得留意，视图的 `mousePressEvent` 把事件发给了场景，只有事件没人接受的时候，它才走到自己的橡皮筋分支（`qgraphicsview.cpp:3246`），点在图元上时橡皮筋是不出的。框定了范围之后，场景的 `setSelectionArea` 就把框内每个带 `ItemIsSelectable` 标志的图元设成选中（`qgraphicsscene.cpp:2214–2219`），没带标志的图元，框罩住了也不选。按住 Ctrl 拖是往现有选区里加的，不按的话它清空了再选，两个分支都在视图的橡皮筋代码里。

选区变了您能通过场景的 `selectionChanged` 信号听到，您要在状态栏显示选中的数量，用它就对了。

## 三套坐标，谁替您换算

您的框架里同时活着三套坐标，您的代码在三层之间穿梭的时候，换算函数是跟着您所在的层走的：

```cpp
// 在 QGraphicsView 里
QPointF sp = view->mapToScene(event->pos());   // 视图坐标 → 场景坐标
// 在 QGraphicsItem 里
QPointF ip = item->mapFromScene(sp);           // 场景坐标 → 图元坐标
```

`mapToScene` 的实现顺着图元的变换矩阵一路乘上去（`qgraphicsitem.cpp:5834`），从视图到图元没有直达的函数，您经过场景坐标中转一次。咱们上面说过，送到图元手里的事件，`pos()` 已经是图元坐标了，您在图元自己的事件处理函数里就不用再换。拿不准的时候把 `event->scenePos()` 和 `event->pos()` 都打出来对一眼，差在哪里一目了然。

## 重叠的图元，谁在上谁被命中

两个图元叠在一起的时候，您点一下，收到事件的就是上面的那个。图元的 Z 值出厂都是 0（`qgraphicsitem.cpp:846`），Z 值相同的时候按加入场景的次序排，后进的在上。排序的比较器在 `qgraphicsitem_p.h:560`，兄弟之间直接比它的 Z 值，隔着父图元的顺着父链找到共同的上级再比。`setZValue()` 改一个图元的层，Z 值大的在上（`qgraphicsitem.cpp:4565`）。

`scene->itemAt()` 查的是您点的位置上最上层的图元，它的实现把该点的图元按从上到下排好了，取的是头一个（`qgraphicsscene.cpp:2099–2104`）。您要的是该点压着的所有图元的话，您就换成 `items()`，它带 `Qt::IntersectsItemShape` 这样的模式参数，替您把范围收窄。

## 悬停事件默认是关的

您给图元重写了 `hoverEnterEvent`，鼠标从它上面扫过去了，它却一点动静都没有了。图元的悬停开关出厂是关的（`qgraphicsitem.cpp:866`），这么设是为了省开销，悬停要视图开起了鼠标跟踪，鼠标每动一格它都要算一遍落在了哪个图元上。您要悬停就得逐个打开：

```cpp
rect->setAcceptHoverEvents(true);   // 打开之后 hoverEnter/leave/move 才会来
```

开关打开时它顺手把场景侧的总开关也摘掉了，让视图跟着把鼠标的跟踪开起来（`qgraphicsitem.cpp:3153–3162`）。咱们只给需要的图元开，别整个场景无差别地开。

## 跑一跑配套的工程

咱们跑的入门示例是一个图形画板，场景里预设了两个矩形、两个椭圆和两段文字，工具栏能添加随机的矩形和椭圆、删除选中的图元、重置视图，状态栏实时显示鼠标的场景坐标和选中的数量。

```bash
cmake -S src/examples/beginner/03-qtwidgets/08-graphics-view-beginner -B build/08-graphics-view-beginner
cmake --build build/08-graphics-view-beginner
./build/08-graphics-view-beginner/08-graphics-view-beginner
```

您启动之后会看到：拖一个图元，它跟着您的鼠标走。空白处拖上一圈的工夫，虚线框里的图元就全被选中了。滚轮以鼠标所在的位置为锚缩放。终端里能看到场景层拦截事件的输出，在图元上点击时打的是它把场景坐标换算到图元坐标的那一行，空白处点击打的是场景坐标，这正是场景层 `mousePressEvent` 里基类调用之前的那段代码在说话。您把 `interactivescene.cpp` 里 `mousePressEvent` 末尾的 `QGraphicsScene::mousePressEvent(event)` 注释掉再编译，拖拽和框选当场就失灵了，前面讲的分发链路您亲手掐断一次就明白了。

## 另见

- [速查：QGraphicsView](/cheatsheet/03-qtwidgets/08-graphics-view)，创建、标志、坐标换算和常用查询的速查卡。
- [手册：QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet)，视图和图元的外观交给样式表的写法。
- [教程：从单张画布走向图形场景：QGraphicsView 的图元、选取与缩放](/gui/13-style-and-custom-widgets/10-from-canvas-to-graphics-view)，五千个标记点的选取与缩放实战。
- [文档：QGraphicsView（Qt 6）](https://doc.qt.io/qt-6/qgraphicsview.html)，[QGraphicsScene](https://doc.qt.io/qt-6/qgraphicsscene.html)，[QGraphicsItem](https://doc.qt.io/qt-6/qgraphicsitem.html)，[Graphics View Framework](https://doc.qt.io/qt-6/graphicsview.html)。
