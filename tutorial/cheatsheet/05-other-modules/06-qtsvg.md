---
title: "QSvgRenderer 与 QSvgWidget 速查"
description: "怎么显示一个 SVG 文件、怎么保住宽高比、怎么渲染成位图当图标、怎么按元素取一块、怎么写回 SVG 文件，笔者按用法逐个讲。"
classes:
  - QSvgRenderer
  - QSvgWidget
  - QSvgGenerator
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSvgRenderer 与 QSvgWidget 速查

显示 SVG 的活 QSvgWidget 一手包了，画到位图上的活归 QSvgRenderer，写回 SVG 文件的活归 QSvgGenerator。笔者在本页按用法把 API 讲一遍，行为背后的机制和会出的事，笔者都放在手册页里了，本页您只看怎么写。

## 显示一个 SVG 文件

CMake 里您链接 `Qt6::Svg` 和 `Qt6::SvgWidgets` 两个模块，控件就把加载和显示都办了：

```cpp
#include <QSvgWidget>

auto *view = new QSvgWidget(":/icons/logo.svg", this);
view->renderer()->setAspectRatioMode(Qt::KeepAspectRatio);
```

构造的时候把路径传进去，加载和显示就都完成了，您把控件放多大图形就铺多大，默认是不保宽高比的。您想让图形不被拉变形的话，调的就是 `setAspectRatioMode(Qt::KeepAspectRatio)`，该句要写在 `load()` 的前面。换文件的话您再调 `load()`，它接受的是路径或者 QByteArray。

## 加载成没成功，问渲染器

控件的 `load()` 返回的是 `void`，成败您从渲染器上问：

```cpp
auto *view = new QSvgWidget(this);
if (!view->renderer()->load(":/icons/logo.svg"))
    qWarning() << "SVG 解析失败";
```

`QSvgRenderer::load()` 返回的是 `bool`，`isValid()` 查的是手里有没有解析成功的文档。加载失败的时候控件的 `sizeHint()` 落到固定的 128×64，它就在布局里占一块空地方，您不做检查的话看到的只是一个空盒子。

## 渲染成位图当图标

`render()` 往任何 QPainter 能到的设备上画，您做图标的话就画进 QPixmap 或者 QImage：

```cpp
QSvgRenderer renderer(":/icons/close.svg");
QPixmap pixmap(64, 64);
pixmap.fill(Qt::transparent);
QPainter painter(&pixmap);
renderer.render(&painter);
painter.end();
icon.addPixmap(pixmap);
```

不带边界参数的画满整个设备，带 QRectF 的把输出缩放进传入的矩形里去。`QIcon::addPixmap()` 把各尺寸的位图登记进一枚图标，您几个尺寸各渲染一遍，高 DPI 屏上要哪个尺寸的话，QIcon 自己就替您挑了。

## 按 elementId 取一块

一套图标您可以放进同一个 SVG 文件，每个图标一个带 `id` 的 `<g>` 分组，按元素来取的时候您这样写：

```cpp
if (renderer.elementExists("icon-home")) {
    QRectF bounds = renderer.boundsOnElement("icon-home");
    renderer.render(&painter, "icon-home",
                    QRectF(QPointF(0, 0), bounds.size()));
}
```

`elementExists()` 查的是元素在不在，`boundsOnElement()` 给您元素的边界矩形，`render()` 带 elementId 的重载只画该元素，边界您不传的话元素会被铺满整个设备。id 写错了渲染是不给警告的，渲染以前您用 `elementExists()` 问一遍才是稳的。

## 动画的开关

带 SMIL 动画的文件，QSvgWidget 显示的时候自己就动起来了，驱动代码您不用写。想手动管的话：

```cpp
renderer.setAnimationEnabled(false);  // 关掉定时器驱动的动画
```

`animationEnabled` 出厂是打开的，控件显示的时候打开、隐藏的时候关闭。解析级的开关在选项里，`QtSvg::DisableSMILAnimations` 和 `QtSvg::DisableCSSAnimations` 要您在 `load()` 以前用 `setOptions()` 设好了才有作用。

## 写回 SVG 文件

QSvgGenerator 就是您要的画布，您拿 QPainter 往它上面画，落进文件的是 SVG 文本：

```cpp
QSvgGenerator generator;
generator.setFileName("scene.svg");
generator.setSize(QSize(200, 200));
generator.setViewBox(QRect(0, 0, 200, 200));
QPainter painter;
painter.begin(&generator);
painter.drawEllipse(50, 50, 100, 100);
painter.end();   // end 之后文件才是完整的
```

`setFileName()` 和 `setOutputDevice()` 您二选一，格式您在 `SvgTiny12` 和 `Svg11` 两档里选。文件要到 `painter.end()` 跑完才是完整的，中途您去读它，读到的就不是完整的 SVG 了。

## 另见

- [手册：QSvgRenderer 与 QSvgWidget](/beginner/05-other-modules/06-qtsvg)，比例为什么默认不保、加载失败从哪里看出来、动画靠什么推进。
- [文档：QSvgRenderer（Qt 6）](https://doc.qt.io/qt-6/qsvgrenderer.html)，[QSvgWidget](https://doc.qt.io/qt-6/qsvgwidget.html)，[QSvgGenerator](https://doc.qt.io/qt-6/qsvggenerator.html)。
