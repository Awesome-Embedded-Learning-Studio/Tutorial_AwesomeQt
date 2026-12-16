---
title: "一万个采样点，八百像素宽的曲线"
description: "咱们把一万条采样画到 800×200 的画布上，对比全量、固定步长抽稀和 min-max 聚合三种画法的尖峰保真与耗时，再接上局部刷新的路子。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 一万个采样点，八百像素宽的曲线

监视屏上的实时曲线来得又急又密，一万个数据涌进来的时候，画布却只有八百个像素的宽度，十几个采样挤在了同一个像素列里。逐条画还是聚合了画，丢什么、省多少，咱们这篇用数字说话。您已经写过第十二卷的[路径与填充](/gui/12-pixels-to-canvas/03-paths-and-fills)和[局部刷新的代价](/gui/12-pixels-to-canvas/10-partial-repaint-cost)，您把这一篇学完之后，您就能给自己的曲线选一种不丢要紧特征的画法，也能把建路径和渲染的耗时分开量出来。代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译运行过，Qt 行为按 6.9.1 的源码与文档核对。

## 一处尖峰，三种画法见高低

咱们拿一万条采样做实验数据，第 i 条的值是 100 + 30×sin(i×0.01) + 8×sin(i×0.13)，缓波纹的中间藏着一条只有三条采样宽的尖峰，咱们把 i 为 5000、5001、5002 的三条改成了 200，其余数据最高的一条是 138.0（两条正弦在 i=3927 附近同相的那一点）。三种画法都把采样映射到 800×200 的画布上。全量的画法是一条采样配一个 `lineTo()`，是最直观的写法。固定步长的抽稀每 12 条留 1 条，剩下了 834 个点。min-max 聚合是按像素列分组的，每列留下最小与最大的两个值，列内画一段竖直的连线：

```cpp
case Mode::MinMax: {
    const int columns = width_;                       // 八百个像素列
    const double per = samples / columns;             // 每列十几个采样
    path_.moveTo(0, map_y(samples_.first()));
    for (int col = 0; col < columns; ++col) {
        const int begin = static_cast<int>(col * per);
        const int end = qMin(static_cast<int>((col + 1) * per), samples_.size());
        qreal lo = samples_[begin];
        qreal hi = lo;
        for (int i = begin + 1; i < end; ++i) {
            lo = qMin(lo, samples_[i]);
            hi = qMax(hi, samples_[i]);
        }
        const qreal x = col + 0.5;
        path_.lineTo(x, map_y(hi));                   // 列的最大值
        path_.lineTo(x, map_y(lo));                   // 列的最小值
    }
    break;
}
```

咱们跑出来的对照是这样的：

```text
samples=10000 canvas=800x200 spike value=200, other max=138.0
  mode=all    path elements=10000  build= 444.2 us  200 paints= 76.00 ms  spike y= 181.8 px
  mode=thin   path elements=  834  build=  25.9 us  200 paints= 17.00 ms  spike y=  88.8 px
  mode=minmax path elements= 1601  build= 137.3 us  200 paints= 31.00 ms  spike y= 181.8 px
```

表里的 spike y 一列是尖峰所在的 399 到 401 像素列里路径顶点的最高位置（px），不是值域读数：画布的高度是 200 像素，咱们按 220 的值域折算，200 的采样落在了 181.8 的像素位置上。paints 一栏记的是画 200 次的总和，除回去才是单次的开销。表里的故事咱们一眼就读出来了，全量与 min-max 都把尖峰保住了，抽稀留在尖峰两侧的最近采样只有 97.7 与 91.6，折算的位置最高只到 88.8 px，尖峰丢了。原因咱们在折算里也能看清，尖峰占的采样 i 是 5000 到 5002，落在像素列 400 里靠前的位置，步长 12 的抽稀留下的采样是 4992 和 5004，尖峰恰好从它们的中间溜了过去。监视数据里一个短暂的超限，恰恰是您最想让用户看见的东西，所以抽稀省下的那点开销，代价可能是您出不起的。

> 配图待制作：笔者把三种画法的曲线局部放大到尖峰附近画成对照图（对照：全量与 min-max 保住尖峰、抽稀把尖峰跨丢了）

## 建路径与画路径，两段计时分开量

两种开销混在一个数里的话，优化就没处下手了。咱们用 `QElapsedTimer` 把它们分开计时，建路径记的是往 `QPainterPath` 里添元素的耗时，渲染记的是把整条路径画进 800×200 的 `QImage` 里、取 200 次的平均：

```text
  mode=all    build= 444.2 us   200 paints= 76.00 ms   (380 us per paint)
  mode=thin   build=  25.9 us   200 paints= 17.00 ms   (85 us per paint)
  mode=minmax build= 137.3 us   200 paints= 31.00 ms   (155 us per paint)
```

下面这串数字出自笔者的机器，您机器上的倍数会不一样，方向倒是不会变的。

能带走的话有三条。全量画法的元素数是 min-max 的六倍，渲染也就贵到了两倍多，一万个 `lineTo()` 不是白给的。min-max 用 1601 个元素保住了全量的峰谷信息，开销只有全量的四成，多数实时曲线的场景该选的就是它。抽稀是最快的，可是尖峰是保不住的，只适合数据本来就平滑、或者您愿意放弃极值的场合。文档在 `QPainterPath` 的页面上还写过一条能省事的做法，复杂的形状只需要创建一次，之后咱们用 `drawPath()` 反复地画，咱们把路径存成成员、只在数据变化的时候重建，用的就是文档说的便宜。

## 数据没变，路径就别重建

计时表还藏着咱们容易漏看的提醒，`build` 只在数据到来的时候发生一次，`paint` 却要跟着每一回的重绘来上一遍，两栏的付费方式是不同的。所以真正的开销要这么算，数据每秒来一批的时候，`build` 的开销每秒就付一次，窗口被遮住又露出来、被拖动、被缩放的时候，`paint` 的开销就要付上很多次，咱们把 `paint` 的负担减下来，这件事就更划算了。

减负的路子第十二卷已经铺好了。画布只需重绘脏区的时候，`update(rect)` 把请求的范围交给 Qt，几处小的请求还会合并成一次绘制，这些都是[局部刷新那篇](/gui/12-pixels-to-canvas/10-partial-repaint-cost)量过的行为。咱们这一篇补的是另一半，路径本身已经是聚合过的，画一次的面积再小，每个像素的开销也比全量画法低，缓存与聚合两层叠在一起了，咱们的曲线窗口才能在慢机器上稳住帧率。您动手的时候可以做一个实验，给画布接上 `QTimer` 每秒推一批新的采样，再拖动窗口看看哪些区域被重绘了，您把两份打印放在一起，优化的入手点就清楚了。

## 参考与延伸

- [Qt 文档 · QPainterPath](https://doc.qt.io/qt-6/QPainterPath.html)：路径的组成方式、`elementCount()` 与“创建一次、反复绘制”的说明。
