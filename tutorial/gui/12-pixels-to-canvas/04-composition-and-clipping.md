---
title: "透明叠加、裁剪和图层合成"
description: "把半透明的红压在纯蓝上，打印三种合成模式的像素结果：默认的加权混色、越乘越暗的乘法、做差出反差的差值，再看裁剪怎样圈住绘制。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 透明叠加、裁剪和图层合成

咱们上一篇把轮廓和填充凑齐了，这一篇回答叠在一起的问题：一块半透明的颜色压在另一块上，结果的颜色按什么方式算，想只在画布的一部分里落笔又该怎么办。学完您能说出默认合成模式 `SourceOver` 的加权算式，能亲手打印出 `Multiply` 和 `Difference` 的结果，还能用 `setClipRect` 和 `setClipPath` 把绘制圈进指定的区域。模式的行为笔者以 Qt 文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 默认的叠加是按透明度加权

`QPainter` 默认的合成模式是 `CompositionMode_SourceOver`，它做的事情跟水彩叠色是同一个路数：结果里源颜色占 α 的份额，底色占剩下的 1 减 α。咱们写一个小实验来数数，在一块纯蓝的 `QImage` 上压一条半透明的红，格式选的是 `Format_ARGB32_Premultiplied`，Qt 文档给的建议就是渲染到它最快：

```cpp
static QImage blend_case(QPainter::CompositionMode mode)
{
    QImage img(9, 1, QImage::Format_ARGB32_Premultiplied);
    img.fill(QColor(0, 0, 255));
    QPainter p(&img);
    p.setCompositionMode(mode);
    p.fillRect(0, 0, 9, 1, QColor(255, 0, 0, 128));
    return img;
}
```

```text
SourceOver  blended pixel: #80007F alpha=255
Multiply    blended pixel: #00007F alpha=255
Difference  blended pixel: #8000FF alpha=255
```

`SourceOver` 这一行的数字咱们是可以手算出来的。源的红通道是 255、α 是 128，占的份额约是 0.502，所以结果里的红通道落在 255 乘 0.502 约等于 128 的位置。蓝通道里底色的份额是 1 减 0.502，255 乘出来就是约等于 127 的那个 7F。绿色的两个来源都是零，所以结果也是零。

## 乘法和差值是另外两种算法

`CompositionMode_Multiply` 做的是对应通道相乘之后再除以 255 的乘法，乘法的性质决定了颜色只会越变越暗，因为白色乘任何的颜色都不变，非白的只会变小。咱们拿没有红通道的纯蓝当底色，红通道乘出来的结果是零，所以结果 `#00007F` 里的 127 是蓝通道里按 1 减 α 保留的底色份额。做暗色滤镜、模拟颜料叠色的时候，咱们觉得它比默认模式更合用。

`CompositionMode_Difference` 玩的是相减的把戏，通道值取差的绝对效果，重叠的颜色越多反差就越大。结果 `#8000FF` 里红色的 128 全部来自源颜色带进来的份额，蓝通道的 255 原样留了下来。做高亮闪屏、对两幅图找不同之类的效果时，人们用的就是它。Qt 在 `CompositionMode` 枚举里备了很多种模式，咱们把常用的三种过了手，其余的换算思路是同一套，您要用了再照文档核对。

咱们再把差值的算式往前推一步：底色是纯黑的时候，源里的颜色减零还是它自己，所以差值会把源颜色原样放出来。这个性质在找不同的工具里正好用得上，咱们拿一幅图垫底，另一幅用差值压了上去，没变的地方全成了黑，变了的地方自己亮了出来。至于透明的遮罩和选区高亮的效果，用的还是 `SourceOver` 的加权，把颜色的 α 调小了，底下的内容就透出来了，咱们把这一手跟裁剪配在一起，给画布的一角垫了半透明的一层底色，就是常见的做法。

## 裁剪把绘制圈进一块区域

合成管的是颜色怎么掺，裁剪管的是笔能落在哪。`setClipRect` 画了一个圈，圈外的地方是画笔碰不到的。咱们在一块 20×10 的白图上把裁剪设成了左半边，接着把整张图填了红：

```cpp
QImage clipped(20, 10, QImage::Format_RGB32);
clipped.fill(Qt::white);
QPainter p1(&clipped);
p1.setClipRect(0, 0, 10, 10);
p1.fillRect(clipped.rect(), Qt::red);
```

```text
clip rect  left(4,4):#ff0000 right(15,4):#ffffff
```

填的是整张图的矩形，右半边却还是白的，裁剪把落笔的范围圈在了左半边里。圈子的形状不限于矩形，`setClipPath` 接受的是一条路径，咱们[上一篇学过的 `QPainterPath`](/gui/12-pixels-to-canvas/03-paths-and-fills) 在这里正好派上了用场，咱们在这里拿一个圆来当裁剪：

```cpp
QImage clip_path(41, 41, QImage::Format_RGB32);
clip_path.fill(Qt::white);
QPainter p2(&clip_path);
QPainterPath circle;
circle.addEllipse(3, 3, 35, 35);
p2.setClipPath(circle);
p2.fillRect(clip_path.rect(), Qt::red);
```

```text
clip path  center(20,20):#ff0000 corner(2,2):#ffffff rim(38,20):#ffffff
```

圆心填上了红，圆外的角是白的，连圆的边界线上探针 (38, 20) 也落在了白区里。裁剪走的是几何边界，圆的右缘压着的位置是 x 等于 38 的几何线，探针的像素中心在 38.5，已经越过了几何边界落在了圈外，所以边界是干脆的。给照片加圆形头像框、给仪表盘画局部刻度的时候，咱们用的都是这一手。

> 配图待制作：读者看到的圆形裁剪填充结果（对照：矩形裁剪的左红右白与圆形裁剪的圆内红圆外白）

裁剪和合成的另一个共同点是：它们约束的是画笔的每一次落笔，不限咱们画的是哪一种。笔者换成 `drawImage` 又试了一遍，往整张图铺了一块纯黑的图，结果是左半边黑、右半边白，圈外的地方一样是落不进去的，合成模式也照常把颜色掺了进去。所以做选区高亮、局部蒙版这类效果时，顺序通常是自由的，您可以改好像素再贴，或者把裁剪当成了最后一道的圈，两条路的取舍在您手里。

## 官方文档参考

合成模式的行为笔者以 Qt 文档核对过，像素值是笔者实测的，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QPainter::CompositionMode](https://doc.qt.io/qt-6/qpainter.html#CompositionMode-enum)：全部合成模式的枚举与说明。
- [Qt 文档 · QPainter::setClipPath](https://doc.qt.io/qt-6/qpainter.html#setClipPath)：用路径设置裁剪区域的接口。

窗口里看得见的颜色咱们都会算了，把三种模式各自打出来的像素记成三行对照，您下一次叠色的时候，手里就有现成的对照表了。
