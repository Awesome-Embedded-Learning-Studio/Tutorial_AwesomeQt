---
title: "QImage、QPixmap、QIcon：像素、显示和图标的分工"
description: "QPixmap 和 QImage 的像素到底存在哪里，加载失败为什么不响一声，scaled 的三种比例模式各缩成什么样，QIcon 凭什么自己挑图，逐像素的处理为什么交给 QImage。行为对照 Qt 6.9.1 源码。"
classes:
  - QImage
  - QPixmap
  - QIcon
  - QImageReader
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QImage、QPixmap、QIcon：像素、显示和图标的分工

QImage 管的是原始像素，您能一个一个地读、一个一个地改。QPixmap 管的是画到屏幕上的位图，界面里显示图片走的都是它。QIcon 管的是控件用的图标，它装的是一组图，用的时候自己挑。从文件加载的入口是一样的，您给一个路径就进来了：

```cpp
QImage photo("images/photo.png");
if (photo.isNull()) { /* 加载失败，构造函数不报错 */ }

QPixmap show = QPixmap::fromImage(photo);   // 要上屏，转成 QPixmap
QIcon icon(":/images/logo.png");            // 图标走资源路径
```

## QPixmap 的像素其实也住在 QImage 里

您可能听过这样的说法，QPixmap 存的是显卡里的数据，QImage 存的是内存里的数组。在 Qt 6 默认的栅格后端上，前一半的说法是不成立的，QPixmap 的像素就存在一个 QImage 成员里（`qpixmap_raster_p.h:54`），`fromImage` 收到图以后把像素复制了一份装进去（`qpixmap_raster.cpp:104–110`）。两个类真正分家的地方在接口上，QImage 给您 `pixel()`、`setPixel()`、`scanLine()` 这些逐字节的入口，QPixmap 那边是一个都不给您的。

想在 QPixmap 上做像素操作的话，您走 `toImage()` 取出一份 QImage（`qpixmap.cpp:406–412`），改完以后您再用 `QPixmap::fromImage()` 转回来。改的是副本，屏幕上显示的原图不会跟着动，您改完不转回去的话，界面上的图就停在原来的样子。

## 加载失败不响一声，isNull 是唯一的信号

路径写错了、文件坏了、插件没编进来，`QPixmap` 和 `QImage` 的文件构造函数都不吭声，只是给您一个空的对象。`QImage::load()` 的内容就是交给 QImageReader 读一遍，然后就把 `!isNull()` 返回给您（`qimage.cpp:3796–3800`），失败的提示是一个字都没有的。`QPixmap::load()` 失败的分支更干脆，把手里的数据丢了就返回 false（`qpixmap.cpp:726–733`）。

所以每次加载完，`isNull()` 这一句您是不能省的，示例里给出的“加载失败”的提示框，弹出来之前查的就是它。空对象上的操作还有更迷惑的，您对一个空的 QImage 调 `pixel()`，它给您返回 12345，这个数在源码里就是坐标越界时的返回值（`qimage.cpp:2497–2500`），拿它接着算颜色的话，错就一路错下去了。

## 同一个文件，QPixmap 第二次加载走的是缓存

您在界面刷新的时候反复调 `QPixmap p("logo.png")`，磁盘其实只被读了一次。`QPixmap::load()` 用文件的绝对路径、修改时间和大小拼出一个键，加载之前就查了 QPixmapCache，命中了就直接返回，加载成功之后又把它存了回去（`qpixmap.cpp:704–724`）。

这个缓存对您是透明的，您改了图片文件的话，修改时间变了，键也就变了，重新加载拿到的还是新的图。QImage 是没有这一层缓存的，每次构造它都老老实实地重读一遍文件，在反复重建 QImage 的轮播场景里，开销是您自己扛的。

## QPixmap 只肯待在主线程

QPixmap 的构造函数一进门就做了两件事（`qpixmap.cpp:49–62`），没有 QGuiApplication 的时候它直接终止了程序，在非主线程上构造的时候，平台不支持线程化像素的话它就发一条警告，然后返回了失败，您拿到的是空的 pixmap。QImage 是没有这些关卡的，后台线程里的解码、缩放、逐像素处理，您都拿它来做，做完了回到主线程再转成 QPixmap 显示。

转的那一步也是有前提的，`QPixmap::fromImage()` 在没有 QGuiApplication 的时候只发一条警告，返回的是空对象（`qpixmap.cpp:1438–1446`）。所以子线程的收尾就是把处理完的 QImage 交出去，转换这一步您交给主线程的槽来做。

## scaled 的三种比例模式，缩出来的形状不一样

您调 `QPixmap::scaled()` 和 `QImage::scaled()` 的时候，比例的逻辑都在 QSize 里（`qsize.cpp:189–212`），三种模式缩出来的形状是这样的：

- `Qt::IgnoreAspectRatio`，您给多大的目标它就缩多大，图是会变形的。
- `Qt::KeepAspectRatio`，它缩出的是能装进目标框的最大尺寸，不变形，可能留白。
- `Qt::KeepAspectRatioByExpanding`，它缩到刚好盖满您的目标框，不变形，超出框的部分在绘制时被裁掉。

缩放完返回的是一张新的图，您的原图不动。目标尺寸和原图一样的时候，它直接把自身返回给您，不做任何的计算（`qpixmap.cpp:1029–1041`）。平滑这一档的开关是 `Qt::SmoothTransformation`，不加的话走的是快速采样，放大之后您会看到锯齿，静态图上加上这一档的代价是可以忽略的。

跟着窗口大小缩图的时候，您把缩放放在 `resizeEvent` 里做一次，结果存成成员，`paintEvent` 里只画缓存好的图。两个事件的重绘频率差得很远，重量级的活儿放在 paintEvent 里的话，窗口拖一下它就要算好几遍了。

## QIcon 自己会挑图，也会自己缩放

您用 `addFile()` 给一枚图标登记多个尺寸（`qicon.cpp:1165–1196`），控件要画多大的图标，QIcon 就挑最接近的一份给您。它挑图的顺序是从您请求的尺寸和状态出发的，逐级退而求其次（`qicon.cpp:247–278`），实在没有尺寸正好的，它就拿最接近的一份按 `SmoothTransformation` 缩到要的尺寸（`qicon.cpp:370–373`）。

自己缩的这一档能看，但是不清楚，您给的是 16×16 的图，它要画 64×64 的话，放大出来的边角就是糊的。常用在工具栏上的图标，您至少备上 16 和 32 两个尺寸，文件名写成 `logo.png` 加 `logo@2x.png` 的话，`addFile()` 会顺手把高分屏的版本也登记上（`qicon.cpp:1187–1200`）。

从 QPixmap 现画一枚图标也是合法的，`addPixmap()` 把您手里的图登记成默认尺寸的一份（`qicon.cpp:1112`）。图是代码生成的时候您这么画是最省事的，示例里那枚黄色的文件夹图标就是这么画出来的。

## 逐像素的活儿，QImage 给您三个入口

`pixel(x, y)` 读的是一个像素，`setPixel(x, y, color)` 写的是一个，`scanLine(y)` 给您某一行的原始指针，批量处理走它是最快的（`qimage.cpp:1634`）。写像素的时候会触发写时分离，真正的写入发生在 `scanLine()` 里调用的 detach 上（`qimage.cpp:2593–2596`），您手里的两份图共享同一份数据的话，改动其中一份的那一刻它们才真正分开。

灰度转换这一类的活儿，示例里的写法就是这三件套连着用，您逐像素读出来，`qGray()` 算完了再写回去。坐标越界的时候 `setPixel()` 发一条警告就返回了，数据是不动的（`qimage.cpp:2592–2596`），您的循环边界写错了的话，看到的就是图没变化加一串警告。

处理流程您照示例的顺序摆就好，加载或者生成您用 QImage，像素加工您也在 QImage 上做，最后 `QPixmap::fromImage()` 一转就交给界面了。加工是逐像素的循环，这个循环您别写进 `paintEvent`，它和缩放一样属于每帧都嫌重的活儿。

## 跑一跑配套的工程

您启动示例之后，桌面上开出了两个窗口。头一个窗口的标题是“QImage 像素操作演示”，窗口里横排三张 150×150 的图，左边是彩色的渐变原图，中间是同一张图的灰度版，右边的图把红色分量高的像素换成了青色，图下方有一行文字标着这三块分别是什么。第二个窗口是咱们要看的“简易图片查看器”，上方摆的是打开文件、适应窗口、原始尺寸的按钮，打开文件按钮上的黄色文件夹图标就是用 QPixmap 现画的，中间默认显示的是一张叠了渐变的棋盘格图片。

```bash
cmake -S src/examples/beginner/02-qtgui/03-image-pixmap-beginner -B build/03-image-pixmap-beginner
cmake --build build/03-image-pixmap-beginner
./build/03-image-pixmap-beginner/03-image-pixmap-beginner
```

您点“打开文件”选好了要看的图，图片就会按比例地缩进窗口，居中给您显示出来，右上角的标签变成文件名、宽高和“适应模式”连起来的一行。右边的“原始尺寸”按钮您点下去，图片就按它本来的大小居中摆，比窗口大的部分伸到边界外面去了。您选了一个坏文件或者非图片文件的话，弹出来的是一个“加载失败”的提示框，画面保持的是原样，终端上什么也不打印。

## 另见

- [速查：QImage、QPixmap、QIcon](/cheatsheet/02-qtgui/03-image-pixmap)，加载、缩放、像素读写和图标配图的速查卡。
- [手册：QPainter 绘图](/beginner/02-qtgui/01-qpainter-basic)，把 pixmap 和 image 画到控件上的入口。
- [教程：从 QImage 的像素处理到 QPixmap 的窗口显示](/gui/12-pixels-to-canvas/05-qimage-pixels-to-qpixmap)，像素的内存布局和写时分离拿数值查证。
- [教程：给 QIcon 准备不同尺寸和状态的图像，比较位图与 Qt SVG](/gui/12-pixels-to-canvas/06-qicon-sizes-and-svg)，挑图规则和位图放大发糊的实测。
- [教程：把图标编入 Qt 资源，决定哪些文件随程序单独分发](/gui/18-test-compat-deliver/09-qt-resources-vs-files)，图标该走资源还是留在外部文件。
- [源码分析：QPainter 后端架构——引擎归属、分发双轨与 widget 绘制链](/expert/02-qtgui/01-qpainter-backend-expert)，绘制请求落到哪个后端。
- [文档：QImage（Qt 6）](https://doc.qt.io/qt-6/qimage.html)，[QPixmap](https://doc.qt.io/qt-6/qpixmap.html)，[QIcon](https://doc.qt.io/qt-6/qicon.html)，[Qt 资源系统](https://doc.qt.io/qt-6/resources.html)。
