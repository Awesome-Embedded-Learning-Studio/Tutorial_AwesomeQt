---
title: "QPainter 坐标变换 速查"
description: "translate、rotate、scale 怎么写，save 和 restore 怎么配平，window/viewport 怎么设，逆变换怎么反算鼠标位置，笔者按用法逐个讲。"
classes:
  - QPainter
  - QTransform
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPainter 坐标变换 速查

QPainter 的坐标系可以平移、旋转、缩放，逻辑坐标和像素之间还有一层 window/viewport 的映射，笔者在本页按用法把常用的写法过一遍。表现背后的机制和源码的依据，笔者都放在了手册页里，本页只管怎么用。

## 创建，接着挪动坐标系

paintEvent 里建好了 QPainter 您就能动了，三个函数改的分别是位置、角度和比例，效果是累加的：

```cpp
#include <QPainter>

void ClockWidget::paintEvent(QPaintEvent *)
{
    QPainter painter(this);
    painter.translate(width() / 2.0, height() / 2.0);  // 原点挪到窗口中央
    painter.rotate(30);                                // 绕新原点转 30 度，单位是度
    painter.scale(1.5, 1.5);                           // x、y 各放大 1.5 倍
    painter.drawRect(-40, -25, 80, 50);
}
```

`translate` 挪的是原点，`rotate` 顺时针地转，y 轴是朝下的，所以正角度转出来就是顺时针，`scale` 缩放的是坐标的轴，负值产生的是镜像。您把三个调用都写在 `painter` 上的话，变换对后面的每一次绘制都生效。

## 绕图形中心旋转的三步写法

rotate 绕的是当前的原点，您要矩形绕自己的中心转，就写平移、旋转、平移回的三步：

```cpp
painter.save();
painter.translate(cx, cy);    // 原点挪到矩形中心
painter.rotate(angle);        // 转
painter.translate(-w / 2.0, -h / 2.0);  // 挪回半个宽高
painter.drawRect(0, 0, w, h);
painter.restore();
```

三步的次序是不能换的，换了矩形就绕着别的地方转了。画完了您调一句 `restore()` 把状态退掉，下一轮的绘制就从干净的状态起步了。

## save 和 restore 配平状态

您试完了一个变换想退回来，就写一对配套的 save 和 restore：

```cpp
painter.save();          // 状态整份压栈
painter.rotate(45);
painter.drawRect(0, 0, 60, 60);
painter.restore();       // 回到 save 时的状态
```

`save()` 是可以嵌套的，配平靠您自己数。循环里画一批的图形，您每次迭代写一对，偏移就不会悄悄地累加了。

## setWindow 和 setViewport，用逻辑坐标画图

拿数学坐标画函数曲线的时候，您设好了窗口和视口，换算的活 QPainter 就替您做了：

```cpp
painter.setViewport(0, 0, width(), height());
painter.setWindow(-100, -100, 200, 200);  // 逻辑范围 [-100, 100]
painter.drawPolyline(curve);              // curve 里放逻辑坐标
```

`setWindow` 的后两个参数是宽和高，范围是 -50 到 50 的话就写 100。y 轴换算完依旧是朝下的，数学曲线的 y 您要取负。viewport 不设的话就是整个控件，多数的场合您只写 `setWindow` 一句就够了。

## 逆变换，把鼠标位置反算回局部坐标

您用 `worldTransform()` 读出的是当前的矩阵，`inverted()` 求的是它的逆，映射回去就是局部的坐标：

```cpp
bool ok = false;
const QTransform inv = painter.worldTransform().inverted(&ok);
if (ok)
    const QPointF local = inv.map(event->position());
```

矩阵不可逆的时候 `ok` 是 false，返回的是单位矩阵，正常的绘制里您碰不到它。

## 复杂变换链用 QTransform 一次设进去

层层嵌套的 save 和 restore 读着累，您把整条的链搭在一个 QTransform 上就好办了：

```cpp
#include <QTransform>

QTransform t;
t.translate(cx, cy);
t.rotate(angle);
t.translate(-cx, -cy);
painter.setTransform(t);   // 一句交给画笔
painter.resetTransform();  // 一句清空全部变换
```

`resetTransform()` 清掉的是世界变换和 window/viewport 的设置，您调完了画笔就回到了出厂的状态。

## 速览

| 需求 | 写法 | 效果 |
| --- | --- | --- |
| 挪原点 | `painter.translate(dx, dy)` | 后续绘制整体偏移 |
| 旋转 | `painter.rotate(degrees)` | 绕当前原点顺时针转 |
| 缩放 | `painter.scale(sx, sy)` | 图形、线宽、字号一起缩放 |
| 线宽不随缩放 | `pen.setCosmetic(true)` | 线宽按物理像素走 |
| 保存与还原 | `painter.save()` / `restore()` | 整份状态进栈出栈 |
| 逻辑坐标范围 | `painter.setWindow(x, y, w, h)` | 逻辑坐标映射到视口 |
| 视口矩形 | `painter.setViewport(x, y, w, h)` | 指定映射的目标矩形 |
| 读当前矩阵 | `painter.worldTransform()` | 返回世界变换矩阵 |
| 反算坐标 | `t.inverted(&ok).map(p)` | 点从设备坐标回到局部坐标 |
| 整链设置 | `painter.setTransform(t)` | 替换整个世界变换 |
| 清空变换 | `painter.resetTransform()` | 回到无变换状态 |

## 另见

- [手册：QPainter 坐标变换](/beginner/02-qtgui/02-coordinate-transform)，变换累加的次序、绕中心旋转、scale 对线宽的影响和逆变换的机制。
- [文档：QPainter（Qt 6）](https://doc.qt.io/qt-6/qpainter.html)，[QTransform（Qt 6）](https://doc.qt.io/qt-6/qtransform.html)。
