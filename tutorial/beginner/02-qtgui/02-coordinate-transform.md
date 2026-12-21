---
title: "QPainter 坐标变换：平移、旋转、缩放与 window/viewport"
description: "为什么变换会累加、调用的次序和作用的次序为什么是反的、绕图形中心旋转要怎么写、scale 连画笔一起放大怎么办、window 和 viewport 怎么把逻辑坐标换算成像素、鼠标的位置怎么反算回图形坐标。行为对照 Qt 6.9.1 源码。"
classes:
  - QPainter
  - QTransform
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPainter 坐标变换：平移、旋转、缩放与 window/viewport

QPainter 画图的时候，您给的坐标要经过一层变换矩阵（QTransform）才落到设备上，平移、旋转、缩放的调用改的都是它。画线画矩形的活归 [QPainter 绘图](/beginner/02-qtgui/01-qpainter-basic) 一页管，成百上千个图元的场景归 QGraphicsView 管，本页管的是单块画布上的坐标系怎么动。

创建之后您就能挪坐标系了，原点挪到窗口的中央，您再把坐标系转一个角度，画出来的东西就跟着走了：

```cpp
void ClockWidget::paintEvent(QPaintEvent *)
{
    QPainter painter(this);
    painter.setRenderHint(QPainter::Antialiasing);
    painter.translate(width() / 2.0, height() / 2.0);  // 原点挪到窗口中央
    painter.rotate(30);                                // 坐标系转 30 度
    painter.drawRect(-40, -25, 80, 50);                // 矩形跟着坐标系转
}
```

## 变换会累加，调用的次序和作用的次序是反的

您连着写了 `translate` 和 `rotate`，第二句的参考系是第一句转完的坐标系，两次的变换叠在同一条矩阵上，谁也不会把谁清掉的。`QPainter::translate()` 做的事是把偏移累进当前的世界矩阵（`qpainter.cpp:2966–2985`），`QTransform::translate()` 在矩阵的第三行上累加平移量，矩阵带了缩放的时候还会乘上缩放的系数（`qtransform.cpp:348–381`），所以累加是带着方向的，它记着前面的变换。

次序是要紧的。咱们拿两个点实测，同样的两个调用换了次序，结果差得很远：

```text
t.translate(100, 0) 在前，t.rotate(90) 在后：点 (10, 0) 映射到 (100, 10)
t.rotate(90) 在前，t.translate(100, 0) 在后：点 (10, 0) 映射到 (0, 110)
```

矩阵的乘法没有交换律，QTransform 的文档把这件事写在了明处，右边的矩阵直接作用在点上，左边的矩阵作用在算完的结果上（`qtransform.cpp:186–191`）。落到您的写法上，后写的变换作用得反倒早，想让图形绕自己的中心转，您就照平移到中心、旋转、平移回来的次序来写，咱们从里往外读才读得通。

## 矩形绕着原点转，就转出了窗口

您写了 `rotate(45)` 再画矩形，矩形的中心没有动过，转的轴心是坐标的原点，常见的结果是图形划了一道弧，跑到了窗口的外面。`QTransform::rotate()` 收到角度以后算出它的正弦余弦，填进矩阵的左上两行（`qtransform.cpp:549–570`），矩阵里没有旋转中心的参数，绕的就是当前的原点。角度的单位是度，到了源码里才换成弧度（`qtransform.cpp:569`），正角度在屏幕上是顺时针的，因为 y 轴朝下的缘故，咱们实测过，`rotate(90)` 把点 `(1, 0)` 转到了 `(0, 1)`，正好落在屏幕的下方。

绕图形自身的中心转，您要写三步：

```cpp
// 矩形 100x60，中心在 (200, 150)，要转 45 度
painter.translate(200, 150);   // 1. 原点挪到中心
painter.rotate(45);            // 2. 绕新原点转
painter.translate(-50, -30);   // 3. 挪回半个宽高，矩形就居中了
painter.drawRect(0, 0, 100, 60);
```

道理就是上面的次序，旋转作用在矩形上的时候，前面两次的平移已经把原点送到了它的中心，第三步写在 `rotate` 的后面，它的作用比旋转还早一步，恰恰是它把矩形的中心送回了原点上，咱们照上面的次序核一遍就明白了。

## scale 连画笔宽度和字号一起放大

您写了 `scale(2, 2)` 再画线宽为 1 的线，屏幕上的线就有两像素粗了。`QPainter::scale()` 把缩放乘进您的世界矩阵（`qpainter.cpp:2895–2909`），线宽是跟着矩阵走的几何量，字形也是跟着放大的。咱们在 QImage 上量过，`scale(2, 2)` 加宽度 1 的普通画笔，线落在了两个设备像素行上，换成一个物理像素的 cosmetic 画笔，线就落在一行上了：

```text
scale(2,2)，普通画笔宽度 1：39、40 两行都有像素，两像素粗
scale(2,2)，cosmetic 画笔宽度 1：只有 40 一行有像素，一像素粗
scale(2,2)，普通画笔宽度 0.5：只有 40 一行有像素，一像素粗
```

只想要图形放大、线保持一像素的您，可走的路有两条，一条路是补偿的办法，缩放以前把线宽除以您的缩放比：

```cpp
double s = 2.0;
painter.scale(s, s);
painter.setPen(QPen(Qt::black, 1.0 / s));  // 缩放完还是一像素
```

另一条的路是 `pen.setCosmetic(true)`，装饰画笔的意思是线宽不参与变换的运算，写一次就不用再管了。字号没有对应的开关，文本也要缩放的场合，您把字号照同样的办法除回去就行了。

## save 和 restore 管的是画笔的整份状态

变换是累加的，试完了想退回来，靠的是 `save()` 和 `restore()`。`save()` 把当前的状态整份复制一份，压进内部的栈里，画笔、画刷、变换矩阵、裁剪的设置都在里面（`qpainter.cpp:1546–1574`），`restore()` 弹出栈顶做了还原（`qpainter.cpp:1580–1603`）。栈的层数没有写死的上限，配平要您自己管，栈空的时候调 `restore()`，Qt 只发一条 Unbalanced 的警告（`qpainter.cpp:1588`），不做任何的还原。

画循环里的一批图形，您每次迭代写一对 save 和 restore，是最稳的写法：

```cpp
for (int i = 0; i < 12; ++i) {
    painter.save();
    painter.rotate(30);
    painter.drawRect(50, -10, 80, 20);
    painter.restore();  // 转过的 30 度在这里退掉
}
```

您漏了 `restore()` 也不报错，偏移和角度在循环里悄悄地累加，几轮之后画到了哪里，咱们只能看屏幕了。嵌套的时候进和出要对上，层次深了就该换一种组织的方式，下面的变换链一节单说。

## window 和 viewport 把逻辑坐标换算成像素

画函数图像、画地图的时候，您手头的坐标是数学坐标，屏幕要的是像素，`setWindow()` 声明逻辑坐标的范围，`setViewport()` 声明它对应控件上的哪块矩形，换算的活 QPainter 替您做了。`setWindow()` 把四个数原样地存进状态里（`qpainter.cpp:6994–7011`），换算的公式在 `viewTransform()` 里，x 方向的比例就是视口的宽除以窗口的宽（`qpainter.cpp:207–215`），合成的次序在 `updateMatrix()` 里，点的世界变换算完了，再乘上视口的缩放（`qpainter.cpp:626–632`）。

参数的后两个是宽和高，出错的大多数栽在这里。您要坐标范围从 -50 到 50，写的就是 `setWindow(-50, -50, 100, 100)`，这里的宽是 100。写成了 `setWindow(-50, -50, 50, 50)` 的话，范围就只剩 -50 到 0 了，比例出自源码里的除法，宽给小了一半，画出来的图形就占不满，位置也就压不对了。

```cpp
QPainter painter(this);
painter.setViewport(0, 0, width(), height());
painter.setWindow(-100, -100, 200, 200);  // 逻辑范围 [-100, 100]，原点在中央

painter.drawLine(-100, 0, 100, 0);  // x 轴
painter.drawLine(0, -100, 0, 100);  // y 轴，依旧朝下
```

换算完的坐标系里 y 轴还是朝下的，画 sin 曲线您要自己把 y 取负，viewport 不设的话默认就是整个控件，多数的场合您只写 `setWindow()` 一句就够了。

## 鼠标的位置要反算回去，用的是逆变换

您画了一个旋转过的矩形，用户点了一下，`event->position()` 给的是控件的坐标，它在不在矩形的里面，要把点反算回矩形的局部坐标再判。`worldTransform()` 读出当前的变换矩阵（`qpainter.cpp:8010`），`inverted()` 求它的逆（`qtransform.cpp:299–339`），逆矩阵映射鼠标的位置，得到的就是局部的坐标：

```cpp
void CanvasWidget::mousePressEvent(QMouseEvent *event)
{
    const QPointF local = transform_.inverted().map(event->position());
    if (shape_.containsPoint(local, Qt::OddEvenFill))
        qDebug() << "点中了" << local;
}
```

矩阵不可逆的时候 `inverted()` 返回单位矩阵，`ok` 参数带回的是 false（`qtransform.cpp:336–338`），咱们实测了 `scale(0, 0)` 的矩阵，`ok` 拿到的是 false，拿回来的逆是单位矩阵。缩放比写成 0 的事情不会发生，不过负的缩放是镜像，镜像的逆是存在的，链路里混了负的缩放的话，正反的算都走得通，只是方向反了，排查的时候您把它记在心上。

## 复杂的变换链写成一个 QTransform，一次设进去

变换的层级一多，层层嵌套的 save 和 restore 读起来费劲，您把整条链在一个 QTransform 对象上搭好，一句 `setTransform()` 就交给了画笔（`qpainter.cpp:7904–7918`）：

```cpp
QTransform t;
t.translate(cx, cy);       // 作用在最后
t.rotate(angle);           // 中间
t.translate(-cx, -cy);     // 最先作用在点上
painter.setTransform(t);
```

QTransform 的内部是 3x3 的矩阵，仿射的部分是左上的两行，第三列的前两个元素一有了值，变换就从仿射（保持平行线的变换）切到了投影（带透视效果的变换），类型的判别在 `isAffine()` 里，判断的条件是类型低于 `TxProject`（`qtransform.h:28`、`qtransform.h:166–168`）。多数的二维场合碰不到投影，咱们知道有该开关就行了。

## 跑一跑配套的工程

您启动入门示例，看到的是两个窗口。一个窗口的标题是“坐标变换演示”，左上一排的五个矩形靠平移的累加排开，中央十二片色相渐变的花瓣，每一片走的是一次 rotate 加一对 save 和 restore，右下一组的同心矩形走的是渐进的 scale。另一个窗口画的是模拟时钟，表盘的 60 个刻度用 `rotate(i * 6.0)` 逐个转出来，指针的画面每秒重画一次，走的还是同一套变换。

```bash
cmake -S src/examples/beginner/02-qtgui/02-coordinate-transform-beginner -B build/02-coordinate-transform-beginner
cmake --build build/02-coordinate-transform-beginner
./build/02-coordinate-transform-beginner/02-coordinate-transform-beginner
```

进阶示例是一个 2x2 的面板，四个格子分别画原始的图形、平移、旋转 30 度、按 1.5 和 0.7 缩放，每个格子的左下角把该格变换的 3x3 矩阵数值写在画面上，单位矩阵、平移矩阵的第三行、旋转矩阵里的正弦余弦，您对着格子里图形的位置看就有感觉了。

```bash
cmake -S src/examples/advanced/02-qtgui/02-coordinate-transform-advanced -B build/02-coordinate-transform-advanced
cmake --build build/02-coordinate-transform-advanced
./build/02-coordinate-transform-advanced/02-coordinate-transform-advanced
```

## 另见

- [速查：QPainter 坐标变换](/cheatsheet/02-qtgui/02-coordinate-transform)，translate、rotate、scale 和 window/viewport 的速查卡。
- [手册：QPainter 绘图](/beginner/02-qtgui/01-qpainter-basic)，画笔、画刷和基本的绘制调用。
- [手册：自定义绘制 Widget](/beginner/03-qtwidgets/05-custom-widget-paint)，paintEvent 的完整写法。
- [教程：围绕鼠标位置缩放照片：QTransform 和坐标逆变换](/gui/12-pixels-to-canvas/07-zoom-around-mouse-qtransform)，缩放时按住一个点不动的写法。
- [教程：旋转后再拖动，分清图像、视口和屏幕坐标](/gui/12-pixels-to-canvas/08-rotate-then-drag-coordinates)，三层坐标的反算。
- [教程：从 QAbstractScrollArea 的视口理解内容坐标和可见范围](/gui/05-stretchable-window/09-viewport-coordinates)，viewport 的另一层含义。
- [教程：线宽、半像素与抗锯齿，把细线画清楚](/gui/12-pixels-to-canvas/02-line-width-half-pixel-antialiasing)，线宽和像素网格的关系。
- [源码分析：QPainter 后端架构](/expert/02-qtgui/01-qpainter-backend-expert)，变换矩阵在管线里的去向。
- [文档：QPainter（Qt 6）](https://doc.qt.io/qt-6/qpainter.html)，[QTransform（Qt 6）](https://doc.qt.io/qt-6/qtransform.html)，[Coordinate System（Qt 6）](https://doc.qt.io/qt-6/coordsys.html)，[Analog Clock Example（Qt 6）](https://doc.qt.io/qt-6/qtwidgets-widgets-analogclock-example.html)。
