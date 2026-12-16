---
title: "围绕鼠标位置缩放照片：QTransform 和坐标逆变换"
description: "用 QTransform 的 translate 与 scale 搭出图像到视口的变换，拿 inverted 做逆变换，让滚轮缩放前后鼠标指着的图像点不动。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 围绕鼠标位置缩放照片：QTransform 和坐标逆变换

同一张照片在两种滚轮缩放下的表现摆在一起，鼠标指着的细节一个溜走了一个原地没动，分界就在补偿的一行代码上。咱们这一篇就把这行代码的来历说清，它靠的是一张矩阵和它的逆变换。您已经写过第十二卷第 5 篇的 `paintEvent` 绘制了，您学完这一篇之后，能把 `scale_`、`offset_` 和 `QTransform` 连起来的写法跑通，写出围绕鼠标位置的缩放了，还能用坐标逆变换亲手验证您的锚点没动。行为笔者按 Qt 6.9.1 的源码与 doc.qt.io 当前的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 图像坐标和视口坐标由一个矩阵连着

咱们来看画布 `PaintCanvas`，它持有的是一张 400×300 的渐变底图 `image_`，图像自己活在图像坐标的世界里，而用户看到的落点在视口坐标里，两边靠一个正变换连了起来。画布的起点跟上一篇的结尾接上了：`scale_` 是 1.0，`offset_` 在原点的位置上，这组起点就是下面所有输出的前提：

```cpp
QTransform PaintCanvas::image_to_view() const
{
    QTransform transform;
    transform.translate(offset_.x(), offset_.y());
    transform.scale(scale_, scale_);
    return transform;
}
```

矩阵函数的次序是有讲究的，文档在 QTransform 页的合并示例里写了合成的路数：作用在点上的操作从右往左数，所以点是缩放过了才被平移的。图像上的点 p 到视口走的路是 `offset_ + scale_ * p`，平移是最后一程的路。绘制时咱们把这个矩阵交给 `QPainter::setTransform`，之后的 `drawImage(0, 0, image_)` 就自动落到了放大后的位置上。

## 只乘缩放，点会溜

要是咱们偷懒，滚轮来了就给 `scale_` 乘一个系数，其余的什么都不动。笔者写了一个 `apply_scale` 当对照版，跑给您看（鼠标停在视口横 200、纵 150 的地方）：

```text
canvas 600x400, mouse at view (200,150)
start                              scale=1.00 image under mouse=(200.0, 150.0)
naive apply_scale(1.25)            scale=1.25 image under mouse=(160.0, 120.0)
```

鼠标指着的图像点溜到了横 160、纵 120 的地方。原因咱们不难算：`scale_` 变成了 1.25，而 `offset_` 还是原点，原来盖在光标下的图像点被拉到了更远处，光标底下换成了别的点。看图的人感觉到的“游走”，就是没补偿出来的位移。

## 把锚点下的点送回来

咱们补偿的思路是把缩放当作绕着锚点转的：缩放之前记下锚点指的是哪个图像点，缩放之后再问这个点如今落在了哪，把差值补进了 `offset_`，点就被送回了光标底下：

```cpp
void PaintCanvas::zoom_at(const QPointF& anchor, qreal factor)
{
    // 缩放之前记下锚点指的是图像上的哪个点
    const QPointF before = view_to_image(anchor);
    scale_ = qBound(kMinScale, scale_ * factor, kMaxScale);
    // 缩放之后锚点指的点挪了位置，差值补给 offset_，点就回到了锚点底下
    const QPointF moved = image_to_view().map(before);
    offset_ += anchor - moved;
    update();
}
```

滚轮事件里咱们把 `event->position()` 当锚点传进来，滚轮向上就放大到 1.25 倍的档，向下就缩到 0.8 的档。咱们连着缩放几轮，打印出来的是这样的：

```text
zoom_at(mouse, 1.25)               scale=1.25 image under mouse=(200.0, 150.0)
zoom_at(mouse, 1.25) again         scale=1.56 image under mouse=(200.0, 150.0)
zoom_at(mouse, 0.8)                scale=1.25 image under mouse=(200.0, 150.0)
zoom_at(corner, 1.25)              scale=1.56 image under mouse=(40.0, 30.0)
```

咱们把锚点换成窗口左上角的原点时，结果也是一样的：那一轮里光标下的图像点是横 40、纵 30 的地方，缩放之后它的位置没动。`scale_` 外面套的 `qBound` 是护栏，把倍数关在 0.1 到 8.0 的区间里，免得连滚几轮之后图像缩没了或者大到离谱。

## 滚轮事件怎么接进来

`zoom_at` 的锚点在真实界面里来自滚轮事件，咱们把 `wheelEvent` 覆写掉，接法是这样的：

```cpp
void PaintCanvas::wheelEvent(QWheelEvent* event)
{
    const QPointF anchor = event->position();
    const qreal factor = event->angleDelta().y() > 0 ? 1.25 : 0.8;
    zoom_at(anchor, factor);
}
```

`event->position()` 给的就是视口坐标里的光标位置，咱们正好拿它当锚点用。`angleDelta` 的 y 分量在滚轮向上时是正的，文档写的常见档位是 120 一个格，咱们把它折算成放大 1.25 倍或缩小到 0.8 的系数，一格滚轮对咱们就是一档缩放。想把缩放的手感调得更细腻，把 1.25 换成靠近 1 的数就行，锚点的补偿逻辑一个字都不用动。

## 锚点选在哪，手感差在哪

锚点的选择是自由的，可手感的差别您一试就能比出来：锚点放在光标底下的时候，咱们看哪里就放大哪里，照片就像贴着您的手指动。锚点换成窗口中心的话，缩放就绕着中心转了，用户指的细节照样会溜。咱们做看图工具的时候，光标当锚点几乎是唯一说得通的选择了，咱们把窗口中心留给“适配窗口”一类的整体操作更合适。锚点信息本身就是一次性的，`zoom_at` 里用完就丢了，咱们不需要给它留成员，`offset_` 和 `scale_` 才是画布长期持有的状态。

## inverted 是回程的桥

咱们来看 `zoom_at` 的第一步，它问的是“锚点指的是哪个图像点”，这一步走的是回程，用的就是逆变换：

```cpp
QPointF PaintCanvas::view_to_image(const QPointF& view_pos) const
{
    return image_to_view().inverted().map(view_pos);
}
```

文档在 QTransform 页写了 `inverted` 的行为：矩阵可逆的时候返回逆矩阵，矩阵奇异的时候返回的是单位矩阵，可逆与否的答案，您可以通过 `isInvertible` 来问。咱们的矩阵只有平移和缩放，倍数又被 `qBound` 关在非零的区间里，可逆是有保障的。回程通了之后，正反两程就能互相验收了：您把光标下的图像点用正变换映射回去，落点应当还是光标的位置，程序里打印的最后一行就是正反两程的对答案：

```text
image (168.0,126.0) maps back to view (200.0, 150.0)
```

> 配图待制作：笔者把缩放前后光标与图像点的对应关系画在一张窗口截图上（对照：朴素缩放与围绕鼠标缩放两种行为的差别）

## 官方文档参考

行为笔者以 Qt 6.9.1 的源码与 doc.qt.io 的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QTransform](https://doc.qt.io/qt-6/qtransform.html)：translate、scale 的合成次序，`inverted` 与 `isInvertible` 的行为。
