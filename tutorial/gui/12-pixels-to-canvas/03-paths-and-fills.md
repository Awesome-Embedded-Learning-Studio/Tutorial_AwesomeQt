---
title: "用路径描述轮廓，给封闭图形选择填充方式"
description: "用 QPainterPath 描述带直线和圆弧的轮廓，拿一颗自交的五角星打印两种填充规则的像素差别，笔刷的三种填法各看一眼。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 用路径描述轮廓，给封闭图形选择填充方式

这一篇咱们从直线走到封闭图形。您已经会用 `QPainter` 画线和贴图了，可是要画的东西一变成五角星、饼图、带圆角的轮廓，逐条调 `drawLine` 就不够用了，轮廓和填充得分开说了。学完您能用 `QPainterPath` 把轮廓描述出来，能说出两种填充规则的差别在哪里，还能拿一颗自交的五角星亲手打印像素，把规则的名字变成看得见的差别。代码笔者在 Qt 6.12.0（Linux）上编译运行过，接口的说明以 Qt 文档核对。

## 轮廓用路径来描述

`QPainterPath` 是一支不带颜色的笔，咱们用它记录轮廓走过的路线。`moveTo` 的意思是落笔，把笔提到起点而不留下痕迹。`lineTo` 负责的是直线，从当前位置连一条到新位置的线。`arcTo` 走的是圆弧，圆弧由一个外接矩形加上起始角和扫过的角度确定。`closeSubpath` 的活是闭合轮廓，把终点连回了起点，轮廓闭合了，填充实心图形才有了依据。咱们拿一颗五角星当例子，五个顶点按交替的顺序连线，路径是自交的，这正好是检验填充规则的题目：

```cpp
static QPointF star_point(double cx, double cy, double r, int k)
{
    double angle = -M_PI / 2.0 + k * 2.0 * M_PI / 5.0;
    return QPointF(cx + r * std::cos(angle), cy + r * std::sin(angle));
}

static QPainterPath pentagram()
{
    QPainterPath path;
    path.moveTo(star_point(50, 50, 45, 0));
    path.lineTo(star_point(50, 50, 45, 2));
    path.lineTo(star_point(50, 50, 45, 4));
    path.lineTo(star_point(50, 50, 45, 1));
    path.lineTo(star_point(50, 50, 45, 3));
    path.closeSubpath();
    return path;
}
```

圆弧的用法咱们配一块扇形来看。下面的路径从圆心落笔，`arcTo` 沿着一个外接矩形确定的圆走，矩形取的是 x 等于 10、y 等于 10、宽和高都是 80 的一个方块，从 90 度起扫过了 90 度，`closeSubpath` 再把弧线的终点连回圆心：

```cpp
QPainterPath pie;
pie.moveTo(50, 50);
pie.arcTo(10, 10, 80, 80, 90, 90);
pie.closeSubpath();
```

角度的扫向笔者实测过：从 90 度起扫 90 度的填法，填出来的是左上角的四分之一块。探针落在 x 等于 38、y 等于 38 的位置是黄色，落在镜像位置 x 等于 62、y 等于 38 的探针是白色的。从哪个方向起笔的答案，您照这样打印两个像素就能核出来，比记文档里的角度约定省心。

路径在咱们手里是数据，画法是分开的。同一个 `QPainterPath` 对象咱们可以画好几遍，填充规则换了、笔刷换了，路径本身就不用重算了，`boundingRect()` 能报出轮廓的外接矩形，`elementCount()` 能数出路径里存了几个元素，做命中判断和局部刷新的时候都用得上。`drawPath` 的另一层行为是描边和填充一起来，咱们实验里把 `setPen(Qt::NoPen)` 设成了不描边，默认的画笔会把轮廓线也描出来，想要纯填充的时候记得把它关掉。

## 两种填充规则的像素对照

咱们拿同一条五角星路径来试，`QPainterPath` 给了两种填充规则，切换靠的是 `setFillRule`。`Qt::OddEvenFill` 的判法是从待判的点引一条射线，数它穿越轮廓边界的次数，次数是奇数的就在图形里，偶数的就在图形外。`Qt::WindingFill` 数的是绕着点转圈的方向，转出来的净圈数不是零的就算在图形里。咱们把两种规则各画了一遍，在五角星的中心和小角尖各放一个探针：

```cpp
QPainterPath path = pentagram();

QImage odd(101, 101, QImage::Format_RGB32);
odd.fill(Qt::white);
QPainter p1(&odd);
p1.setPen(Qt::NoPen);
p1.setBrush(Qt::red);
path.setFillRule(Qt::OddEvenFill);
p1.drawPath(path);
```

```text
OddEven    center(50,50):#ffffff arm(50,16):#ff0000
Winding    center(50,50):#ff0000 arm(50,16):#ff0000
```

差别的位置一眼就能对上号。五角星的中心是一个小五边形，交替连线的走法让轮廓在这个小五边形周围绕了两圈。奇偶规则数出的是两次，偶数就落在了图形外，所以中心留成了白色。非零环绕规则数出的是两圈的净绕行，圈数是零的才落在图形外，两圈就归在图形里了，所以中心填成了红色。角尖只被绕了一圈，两种规则都把它填成了红色。哪一种是对的没有标准答案，要看您想给读者看的是哪种形状，空心的和实心的五角星都各有用处。

> 配图待制作：两种填充规则的五角星对照图（对照：读者看到的中心留白 OddEven 版与中心实红 Winding 版）

## 笔刷决定填什么颜色

轮廓说完了，往里面填的东西由 `QBrush` 决定，咱们看了三种填法。实心色是最简单的，`setBrush` 传一个颜色进去就是纯色的填充。渐变填法传的是一个 `QLinearGradient`，起点和终点各配上自己的颜色，中间的颜色由 Qt 来插值，咱们在 101×101 的图上从左到右铺了一条从深蓝到浅白的渐变，探针打印出来的两端是真实的输出：

```text
gradient  left(5,50):#28457f right(95,50):#d3deef
```

纹理填法是 `QBrush` 的 `setTextureImage`，把一张小图当成瓦片铺进了图形里，适合的是点阵图案和重复纹理，文档里有完整的说明，咱们就不在这里铺开实验了。三种填法换来换去的是笔刷，路径和填充规则是不动的，这个分工让您可以把轮廓调对之后，剩下的事就是慢慢挑填法了。

## 官方文档参考

填充规则的说明笔者以 Qt 文档核对，角度扫向是笔者实测的，代码笔者在 Qt 6.12.0（Linux）上编译运行过，文中像素值是笔者机器上的真实输出。

- [Qt 文档 · QPainterPath](https://doc.qt.io/qt-6/qpainterpath.html)：`moveTo`、`lineTo`、`arcTo` 的定义，两种填充规则的说明。
- [Qt 文档 · QBrush](https://doc.qt.io/qt-6/qbrush.html)：实心、渐变与纹理三种笔刷的填法。

轮廓和填充的工具咱们都凑齐了，图形跟图形叠在一起的时候，掺出来的颜色按什么方式算的问题，就交给接下来的合成与裁剪了。
