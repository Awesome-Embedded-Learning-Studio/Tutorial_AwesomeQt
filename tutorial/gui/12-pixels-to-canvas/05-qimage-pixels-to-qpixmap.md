---
title: "从 QImage 的像素处理到 QPixmap 的窗口显示"
description: "打开一张渐变图的字节结构，用 pixelColor 和 scanLine 改一片像素，验证隐式共享的写时分离，再把改好的图经 QPixmap 送上窗口，全程拿像素值当证据。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 从 QImage 的像素处理到 QPixmap 的窗口显示

前面的几篇咱们一直在拿 `QImage` 当画板，这一篇把它打开看看：像素在它的内存里是怎么排的，怎么读、怎么改，改完之后怎么交到屏幕上。学完您能读出一张图的格式和每行字节数，能用 `pixelColor` 和 `scanLine` 把像素改了，还能把 `QImage` 和 `QPixmap` 的分工说清楚，把改好的图亲手送到窗口上显示。接口的行为笔者以 Qt 文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 像素在 QImage 里是怎么排的

咱们用一张代码生成的 400×300 渐变图当标本，格式选的是 `Format_RGB32`，每个像素占的是四个字节：

```cpp
QImage img = make_gradient();
printf("format=%d bytesPerLine=%lld sizeInBytes=%lld\n",
       int(img.format()),
       static_cast<long long>(img.bytesPerLine()),
       static_cast<long long>(img.sizeInBytes()));
```

```text
format=4 bytesPerLine=1600 sizeInBytes=480000
```

数字是能对上的，咱们一条一条算：format 等于 4，这正是 `Format_RGB32` 在枚举里的编号。400 乘 4 得到了 1600，`bytesPerLine` 报的就是每行的字节数。1600 乘 300 得到了 480000，`sizeInBytes` 报的是整张图的字节数。读像素的活交给 `pixelColor`，它按坐标把颜色读了出来。`scanLine(i)` 返回的是第 i 行起点处的指针，想按字节走一遍的时候咱们用它。`bits()` 等价的是 `scanLine(0)`。文档还提醒了两件事：贴图和像素处理选 RGB32 或者 `ARGB32_Premultiplied` 是最快的，`Indexed8` 和 `CMYK8888` 是不支持拿画笔来画的。

## 改一片像素，验证隐式共享

写像素的活交给 `setPixelColor`，它按坐标把颜色写了进去。咱们在副本上把一块 20×20 的方块涂红，顺便验证一遍隐式共享的写时分离：

```cpp
QImage copy_assign = img;               // 隐式共享的浅拷贝
for (int y = 50; y < 70; ++y)
    for (int x = 50; x < 70; ++x)
        copy_assign.setPixelColor(x, y, Qt::red);
```

```text
pixelColor(0,0)=#1e3c78 before
after tint: copy(55,55)=#ff0000 original(55,55)=#3c568b
```

副本的方块是红的，原图同一个位置的像素却还是渐变里的颜色，这就是 `QImage` 的隐式共享在起作用：赋值那一步只共享了数据，真正的复制发生在写副本的时候。这个行为咱们在第十一卷量内存的那一篇里已经用实验称过了一次，称法写在[容器、字符串与隐式共享](/gui/11-views-of-one-dataset/03-copy-cost-and-implicit-sharing)的实验里，画图程序里把图层传来传去而不拖慢速度，靠的就是它。

## 从 QImage 到 QPixmap 的分工

Qt 给图像准备了两套容器，`QImage` 管像素的处理和文件的读写，`QPixmap` 管屏幕上的显示，文档在两个类的页面上都写了这层分工。咱们转换的接口是现成的，`QPixmap::fromImage` 把图像包成可以贴上屏的位图，`toImage` 再把它换了回来：

```cpp
QPixmap pixmap = QPixmap::fromImage(copy_assign);
QImage roundtrip = pixmap.toImage();
```

```text
pixmap 400x300 depth=32 roundtrip(55,55)=#ff0000
```

图转了过去又转了回来，涂红的像素还是红的，尺寸和深度都是对得上的。咱们平时操作的顺序照着分工来：像素级的活留在 `QImage` 里干，干完了转成 `QPixmap` 交显示。不需要回来改像素的话，转回去这一步就省了。

还有两个接口在高分屏的场合用得上。`setDevicePixelRatio` 给图像标上的是缩放比，标了 2.0 的 800×600 图，画到窗口上按的是 400×300 的逻辑尺寸，细节却是双倍的，高分屏上图片发虚的补救靠的就是它。`cacheKey()` 报的是标识图像内容的编号，笔者打印过改前改后的两个值，内容一改编号就换了，拿它来判断重贴图的时机比手动记版本号的办法可靠。深度的问题也顺带交代了：`depth()` 报出的是每个像素占的位数，`Format_RGB32` 的图是 32，跟咱们打印出来的 400x300 depth=32 是对得上的。

## 改像素的活可以搬出主线程

Qt 文档在 `QImage` 的页面上写了这样一句：拿着 `QPainter` 对着 `QImage` 作画的活，是可以放到 GUI 线程之外去做的。这样的待遇控件是没有的，`QWidget` 的绘制只能发生在主线程的 `paintEvent` 里。画笔在 `paintEvent` 之外起不来的实验，咱们在这一卷的开头一篇里做过了，验证的经过看[绘制事件与 QPainter](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)。分工的用法是顺理成章的：大图的滤镜、缩放、逐像素的统计，咱们放到工作线程里去算，算完了把结果存进成员，重画的活回到主线程再交给 `update()`。改完的图想留成文件的话，`save()` 接口把 `QImage` 直接写成了 PNG 之类的文件格式，这一步是不需要绕道 `QPixmap` 的。[事件循环与耗时操作](/gui/02-object-collaboration/04-event-loop-and-long-task)里铺过的底子，搬到线程上的活记得照着清单检查一遍。

## 上屏的最后一交

改好的图怎样到窗口上，咱们把画布类摆出来看，`paintEvent` 里画的还是成员 `image_`，涂红的动作发生在显示之前，然后照常调了一遍 `update()`，把重画排进了队列：

```cpp
class PixelCanvas : public QWidget
{
public:
    PixelCanvas()
    {
        image_ = make_gradient();
        setFixedSize(400, 300);
    }
    void tint_square()
    {
        for (int y = 50; y < 70; ++y)
            for (int x = 50; x < 70; ++x)
                image_.setPixelColor(x, y, Qt::red);
        update();
    }
    void paintEvent(QPaintEvent*) override
    {
        QPainter painter(this);
        painter.drawImage(0, 0, image_);
    }
private:
    QImage image_;
};
```

offscreen 平台的画面是看不见的，证据咱们用 `grab()` 来取，它把控件当前的样子拍成一张图：

```text
grabbed(55,55)=#ff0000 grabbed(300,200)=#a7b7d2
```

涂红的方块位置取出来是红的，远离方块的 (300, 200) 取出来是渐变里的蓝白色，像素级的修改就这样完整地走到了窗口的显示里。这样的链路是您亲手走通的：改像素、转 `QPixmap` 或者直接交给控件，剩下的截图和缩放是后面的篇目要谈的事。

## 官方文档参考

接口的行为笔者以 Qt 文档核对过，像素值是笔者实测的，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QImage](https://doc.qt.io/qt-6/qimage.html)：格式的清单、像素操作的接口，以及渲染对 RGB32 与 `ARGB32_Premultiplied` 的优化提示。
- [Qt 文档 · QPixmap](https://doc.qt.io/qt-6/qpixmap.html)：屏幕显示用的位图，`fromImage` 与 `toImage` 的转换接口。
