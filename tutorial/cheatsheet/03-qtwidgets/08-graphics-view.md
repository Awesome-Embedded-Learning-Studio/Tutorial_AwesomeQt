---
title: "QGraphicsView 速查"
description: "QGraphicsView 怎么创建、怎么设拖拽模式、三套坐标怎么换算、怎么查鼠标点到了哪个图元，笔者按用法逐个讲。"
classes:
  - QGraphicsView
  - QGraphicsScene
  - QGraphicsItem
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QGraphicsView 速查

QGraphicsView 是图形视图框架的视图层，您要摆一组能各自响应鼠标的图元，从它进门就对了。笔者在本页按用法把创建、拖拽模式、坐标换算和常用查询讲一遍，行为为什么会这样，笔者都放在手册页里了，本页您只看怎么用。

## 创建，场景、视图、图元三步

场景是您的图元的家，视图抱住了它，把它画了出来，`addRect` 这类便捷方法创建图元的同时把它放进了场景，返回的指针留给您继续调：

```cpp
#include <QGraphicsView>
#include <QGraphicsScene>

auto *scene = new QGraphicsScene(0, 0, 800, 600, this);
auto *view = new QGraphicsView(scene, this);
view->setRenderHint(QPainter::Antialiasing);
view->setDragMode(QGraphicsView::RubberBandDrag);

auto *rect = scene->addRect(50, 50, 200, 100,
    QPen(Qt::blue, 2), QBrush(QColor("#D6EAF8")));
rect->setFlags(QGraphicsItem::ItemIsMovable
             | QGraphicsItem::ItemIsSelectable);
```

`QGraphicsScene(0, 0, 800, 600, this)` 的四个数是场景的逻辑范围，视图的滚动范围就跟着它走。椭圆您用 `addEllipse` 来加，文字用 `addText` 来加了，图片用 `addPixmap` 来加了，都是您熟悉的那一套路。自己 new 出来的图元，您用 `scene->addItem()` 一样能放进去。

## 图元的标志和视图的拖拽模式

图元那边的标志您用 `setFlags` 设，拖拽用 `ItemIsMovable` 的标志，选中用 `ItemIsSelectable` 的标志，想收 `itemChange()` 的位置通知就加上 `ItemSendsGeometryChanges`。视图这边 `setDragMode` 给的是空白处的行为：

```cpp
view->setDragMode(QGraphicsView::RubberBandDrag);  // 空白处拖出选框
view->setDragMode(QGraphicsView::ScrollHandDrag);  // 空白处拖动平移
view->setDragMode(QGraphicsView::NoDrag);          // 空白处不动
```

橡皮筋框选只框带 `ItemIsSelectable` 标志的图元，您点在图元上的时候选框是不出的。

## 三套坐标的换算

视图、场景、图元各有了自己的一套坐标，您要在它们之间换算，视图和场景之间用视图自己的 `mapToScene`、`mapFromScene`，场景和图元之间用图元自己的 `mapFromScene`、`mapToScene`：

```cpp
QPointF scenePos = view->mapToScene(event->pos());   // 视图 → 场景
QPointF itemPos = item->mapFromScene(scenePos);      // 场景 → 图元
```

从视图直达图元的函数是没有的，您经过场景坐标中转一次就到了。图元自己的鼠标事件里，`event->pos()` 已经是图元坐标了，您就不用再换。

## 查点击落在哪个图元

您在场景里问一个点压着谁，`itemAt` 给的是最上层的那个，`items` 给的是压着的全部：

```cpp
QGraphicsItem *hit = scene->itemAt(scenePos, view->transform());
QList<QGraphicsItem *> all = scene->items(scenePos);
```

第二个参数您传视图的 `transform()`，缩放过的视图不带它结果就偏了。重叠的图元里 `itemAt` 只回顶上那个，Z 值大的在上，相同的时候后加入的在上。

## 滚轮缩放和视图的锚点

`scale()` 让您的视图整体缩放，您配上 `setTransformationAnchor(AnchorUnderMouse)`，缩放就以鼠标所在的位置为中心了，地图类界面的手感靠的就是这两句：

```cpp
view->setTransformationAnchor(QGraphicsView::AnchorUnderMouse);
view->scale(1.15, 1.15);   // 放大，缩小传倒数
view->resetTransform();    // 回到初始比例
```

`resetTransform` 连平移一起给您归位，做重置视图的按钮用它就够了。

## 另见

- [手册：QGraphicsView](/beginner/03-qtwidgets/08-graphics-view)，事件三层链路、ItemIsMovable 的拖拽、橡皮筋选区和重叠命中的机制。
- [文档：QGraphicsView（Qt 6）](https://doc.qt.io/qt-6/qgraphicsview.html)，[QGraphicsScene](https://doc.qt.io/qt-6/qgraphicsscene.html)，[QGraphicsItem](https://doc.qt.io/qt-6/qgraphicsitem.html)。
