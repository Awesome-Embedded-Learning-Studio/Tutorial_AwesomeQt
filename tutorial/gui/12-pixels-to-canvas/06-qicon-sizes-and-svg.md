---
title: "给 QIcon 准备不同尺寸和状态的图像，比较位图与 Qt SVG"
description: "用 addFile 与 addPixmap 给一枚图标配齐多个尺寸，看 QIcon 怎样挑图、怎样生成禁用态，再拿像素值比较位图放大与 SVG 渲染的差别。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 给 QIcon 准备不同尺寸和状态的图像，比较位图与 Qt SVG

工具栏按钮刚做完时图标是清晰的，窗口缩放之后边角就糊了，咱们多半见过这样的现象。根子在图标只有一张固定尺寸的位图，界面要的尺寸跟它对不上。您已经会拿 `QPainter` 往 `QImage` 上画图了（[第十二卷第 5 篇](/gui/12-pixels-to-canvas/05-qimage-pixels-to-qpixmap)的底子就够），您学完这一篇之后，能给一枚图标准备好几个尺寸和禁用状态的图像，也能拿像素值判断您的图标该交位图还是该交 SVG。行为笔者按 Qt 6.9.1 的源码与 doc.qt.io 当前的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 一枚图标装下多个尺寸

咱们不再只给 `QIcon` 塞一张图，而是把同一形状的圆点画成 16、32、64 三种尺寸的位图，再逐一地交给 `addPixmap` 登记。程序笔者是这么写的：

```cpp
QIcon bitmapIcon;
bitmapIcon.addPixmap(QPixmap::fromImage(makeCircleImage(16)));
bitmapIcon.addPixmap(QPixmap::fromImage(makeCircleImage(32)));
bitmapIcon.addPixmap(QPixmap::fromImage(makeCircleImage(64)));

printf("bitmapIcon availableSizes (Normal/Off):");
for (const QSize& s : bitmapIcon.availableSizes())
    printf(" %dx%d", s.width(), s.height());
printf("\n");
```

`makeCircleImage` 画的是一枚红底圆点，圆的直径恒为边长的八成，三个尺寸画的是同一个形状。跑出来的登记结果是咱们要的第一份证据：

```text
bitmapIcon availableSizes (Normal/Off): 16x16 32x32 64x64
```

`availableSizes` 按模式与状态列出登记过的尺寸，参数的默认值是 `QIcon::Normal` 和 `QIcon::Off`，咱们没有传别的，列出来的就是普通状态下的三张。换成文件也是一样的路数，`addFile` 的第二个参数就是文件对应的尺寸，您磁盘上一套 16 和 32 的 png 照样能登记进同一枚图标。

## 要 48 的时候，Qt 挑谁

界面要一个 48 像素的图标，咱们没登记过这个尺寸，`pixmap(QSize(48, 48))` 返回的是：

```text
pixmap(48) actual size = 48x48
```

返回值的大小是对的，出处是登记过的 64。Qt 文档在 `QIcon` 页写明了这类挑选的路数：默认的位图引擎在需要时现生成位图，而它缩是缩了，放大的事从来不干，48 就是从 64 缩出来的。笔者查过 Qt 6.9.1 的 qicon.cpp，第 674 行附近的注释写的就是这一句。缩出来比拉大是清楚些的，不过缩毕竟经过了插值，要是 48 这个尺寸您天天用，登记一张 48 的图进去更稳当。

## Disabled 状态是引擎画的

`QIcon::Mode` 里咱们能用的模式有 `Normal`、`Disabled`、`Active` 和 `Selected`，`QIcon::State` 里剩下的只有 `On` 和 `Off` 两个。按钮禁用时的灰色图标，文档写明了多半是引擎从现成的位图加工出来的。咱们把两个模式各要一份 64 像素的图，逐像素地比一遍：

```text
Disabled differs at 2156 / 4096 pixels
center Normal=#D6442E Disabled=#A6A6A6
```

圆心的那一点上，普通态是 `#D6442E` 的红，禁用态变成了 `#A6A6A6` 的灰，全图四成的像素被改过。灰色不是笔者画上去的，它是引擎按当前风格算出来的，笔者跑在 offscreen 平台上，当时用的是 fusion 风格，换到别的平台风格时，灰的具体数值可能不同。咱们自己写带图标的状态控件时，`QIcon` 文档页的示例就是这么调的：`paint` 的最后两个参数接 `isEnabled() ? QIcon::Normal : QIcon::Disabled` 和 `isChecked() ? QIcon::On : QIcon::Off`，禁用态交给引擎算好了，可勾选控件的两种状态再由 `On` 与 `Off` 各配一张图。

## 位图放大和 SVG 渲染，像素差在哪

同一枚圆点有两条放大到 64 的路：一条是把 16 像素的位图插值放大，另一条是让 SVG 直接按 64 渲染的路。SVG 文件笔者只写了一个圆：

```xml
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <circle cx="32" cy="32" r="25.6" fill="#d6442e"/>
</svg>
```

渲染的活交给 `QSvgRenderer` 来干，它住的是 `Qt SVG` 模块，咱们在 `find_package` 里加上 `Svg` 组件就能用了。位图放大的那一路，咱们在 painter 上开的是平滑变换（SmoothTransformation）的档，不开的话过渡带会是直上直下的另一种样子。沿穿过圆心的水平线，咱们取五个点来看看边缘：

```text
upscaled 16 -> 64:
  (  6, 32) = #D5432C alpha=110
  ( 19, 32) = #D6442E alpha=255
  ( 32, 32) = #D6442E alpha=255
  ( 44, 32) = #D6442E alpha=255
  ( 57, 32) = #D6432C alpha=111

svg rendered at 64:
  (  6, 32) = #D7442D alpha=146
  ( 19, 32) = #D6442E alpha=255
  ( 32, 32) = #D6442E alpha=255
  ( 44, 32) = #D6442E alpha=255
  ( 57, 32) = #D7442D alpha=146
```

圆心以内的地方，两边都是纯正的 `#D6442E`，差别在圆的边缘上：位图放大的过渡带 alpha 只有 110 和 111，SVG 渲染的过渡带 alpha 到了 146。取样值里的 alpha 末位随实现略有出入（笔者两次运行里边缘两点是 110 和 111 换过位置的），差在 1/255 的舍入里，对照是不受影响的。边缘的过渡带就是咱们肉眼看到的糊与锐，圆周在 64 像素下落在非整数的坐标上，SVG 按几何把抗锯齿重新算了一遍，位图放大只能拿 16 像素下算过一次的边缘凑合。图标小的时候这个差别还藏得住，图标放到 48、64 甚至更大的时候，矢量稿的优势就压不住了。

SVG 交给 `QIcon` 的写法也简单，一句 `QIcon svgIcon(svgPath)` 就完了。有个顺序您要注意，文档写了：同一枚图标里既有 SVG 又有位图时，加的时候 SVG 放在前面，因为引擎是按第一份材料选类型的。另外 SVG 引擎是不登记尺寸的，咱们打印它的 `availableSizes` 得到的是空表，要 16 像素它就现渲染一份 16 的：

```text
svgIcon pixmap(16) actual size = 16x16
svgIcon availableSizes count = 0
```

## 笔者的选择

工具栏和菜单里的标准小图标，一套多尺寸的位图就够用了，咱们手头现成的一套小图配上就行。会产生大尺寸展示的场合，比如属性面板的预览、欢迎页的大按钮，还有用户能缩放界面的应用，笔者选 SVG：一份矢量稿从 16 到 64 都是按目标尺寸现算的边缘，咱们不用为每个档位出图。中间态（也就是界面尺寸会变但变化范围不大的场合）可以两者并用，SVG 还是放在前面登记好了，小档位再补几张位图兜底就是了。

> 配图待制作：笔者把同一圆点在 16 位图放大与 SVG 直渲染两条路径下的 64 像素边缘并排放好（对照：过渡带的 alpha 数值差异）

## 官方文档参考

行为笔者以 Qt 6.9.1 的源码（qicon.cpp 第 595 行附近的文档注释，加上第 674 行附近的实现说明）与 doc.qt.io 的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QIcon](https://doc.qt.io/qt-6/qicon.html)：多尺寸多状态的登记与挑选、引擎的生成行为、SVG 放在前面的顺序提醒。
- [Qt 文档 · QSvgRenderer](https://doc.qt.io/qt-6/qsvgrenderer.html)：矢量文件加载与按目标矩形渲染。

咱们做选择的时候要把这笔代价算进去：矢量稿一份就够所有的尺寸用，代价是每次变换尺寸时都要重算的，而这个重算放到整张照片上，就是下一篇的坐标变换要管的事了。
