---
title: "QPainter：paintEvent、画笔画刷和重绘时机"
description: "画笔为什么只能在 paintEvent 里拿得起来，构造和析构怎么替您管 begin 和 end，update 怎么把多次请求合并成一次重绘，矩形和椭圆的参数各指哪里，drawText 的 y 落在基线上。行为对照 Qt 6.9.1 源码。"
classes:
  - QPainter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPainter：paintEvent、画笔画刷和重绘时机

QPainter 是 Qt 里管画图的类，咱们要画的直线、矩形、文字、渐变，走的都是它的一串 draw 函数。画布也是它来接的，QImage 和 QPixmap 同样是它能接的画布，不过本页常用的画布是控件。画面什么时候刷新是它不管的事，刷新的时机归 `paintEvent` 和 `update()`，本页把两边的机制都讲了。

您要在一个控件上画东西，入口就是您覆写的 `paintEvent`，画笔在它的函数体开头拿，画布传的就是当前控件：

```cpp
class Canvas : public QWidget {
protected:
    void paintEvent(QPaintEvent *) override {
        QPainter painter(this);   // 画布就是当前这个控件
        painter.setRenderHint(QPainter::Antialiasing);
        QPen pen(Qt::blue, 2);    // 蓝色 2 像素的边框
        painter.setPen(pen);
        painter.setBrush(QColor(173, 216, 230));  // 内部的填充色
        painter.drawRect(20, 20, 150, 80);
    }
};
```

## 画笔只在 paintEvent 里拿得起来

您在按钮的槽函数里写了一句 `QPainter painter(this)`，想的是当场画一个矩形，编译是能过的，运行起来屏幕上却什么都没有了，调试输出里还刷出了一排警告。画笔构造函数做的事就是把画布交给 `begin()`（`qpainter.cpp:1458–1463`），而 `begin()` 要向设备要一个绘制引擎，控件在绘制事件之外是给不出引擎的，所以 `begin()` 就失败了（`qpainter.cpp:1715–1718`），失败的源头在 `QWidget::paintEngine()`，它的默认实现只会发警告、不会交引擎（`qwidget.cpp:12657–12659`）。画笔没起来的时候，您写的每一次 `setPen` 和 `drawLine` 都只落下一句“Painter not active”，画出来的内容是不存在的（`qpainter.cpp:3650–3656`）。咱们在 6.12 上实测的输出是这样的：

```text
QWidget::paintEngine: Should no longer be called
QPainter::begin: Paint device returned engine == 0, type: 1
after begin outside paintEvent: isActive = false
QPainter::setPen: Painter not active
QPainter::end: Painter not active, aborted
```

6.9.1 的源码走的是同一套链路，两边的表现是对得上的。您想让按钮一点画面就变，做法是把要画的事记成成员变量，随后在槽里调了 `update()`，`paintEvent` 里读到的变量决定画什么：

```cpp
void Canvas::setHighlighted(bool on) {
    m_highlight = on;
    update();   // 安排一次重绘，画笔留给 paintEvent 去拿
}
```

## 构造和析构替您管 begin 和 end

画笔其实还有一个手动档，写法是 `begin()` 开工、`end()` 收工的，功能是一样的，问题就出在收工要靠您记。析构函数会自动调 `end()`（`qpainter.cpp:1435–1456` 的说明里写明了这一点），所以构造函数传画布的写法等于把开关交给了对象的生命周期，函数返回时画笔自然就收好了，您也没有忘写 `end()` 的机会了。早期的绘制如果失败了，构造函数也给不出反馈的，对着打印机那样的外部设备画的时候，Qt 的文档建议的还是手动 `begin()` 加上检查。

而一台设备同时只容得下一个画笔在画，`begin()` 见到设备上已经有了画笔，就直接失败的（`qpainter.cpp:1677–1680`）。画布换成 QImage 或者 QPixmap 的时候，画笔是不挑时机的，绘制事件之外您随时可以开一个来画，进阶示例就是趁着 `resizeEvent` 对着一块 QPixmap 攒画面的，攒好了之后 `paintEvent` 只做一次搬运。

## update 合并请求，repaint 不排队

您在一个函数里改了三处状态，顺手调了三次 `update()`，画面却只重绘了一次，这是 `update()` 的本职。它把区域记进脏区列表就返回了（`qwidget.cpp:11308–11328`），重绘管理器见到脏区里已经有了待画的请求，就把新的区域并进去，不发新的事件的（`qwidgetrepaintmanager.cpp:233–243`），等事件循环空下来了才发一次 `paintEvent`。咱们实测过：程序启动时 `show()` 引来了第 1 次 `paintEvent`，200 毫秒后连调了三次 `update()`，接着的 500 毫秒里 `paintEvent` 只来了第 2 次：

```text
paintEvent # 1
paintEvent # 2
```

`repaint()` 走的是另一条路，它的性子是当场就要画，交给重绘管理器的标记是 `UpdateNow`（`qwidget.cpp:11243–11257`），不等事件循环的。您在 `paintEvent` 自己的执行过程中调 `update()`，Qt 把它转成了一件推迟到绘制完成之后的事（`qwidget.cpp:11320–11323`），所以绘制中间请下一轮重绘也是安全的。平时怎么选咱们一句话说完，重绘的事就交给 `update()` 排队，`repaint()` 留给确实要立即出画的场合。

## 默认的画笔和画刷，还有抗锯齿

新造的画笔带着一套默认值，画笔是 1 像素的黑色实线，画刷是空的，也就是只描边、不填充的状态（`qpainter.cpp:7444–7466`）。所以您只调 `drawRect` 画出来的就是一个空心的黑框，您以为是设的颜色没生效，其实是画刷压根没人设过的。画笔和画刷其实是两条独立的设置，边框的设置走 `setPen`，内部的填充走 `setBrush`，两个都设了才有带边框的填充矩形。

默认的渲染质量也不高，渲染提示是空的，图形的边缘走的是不带抗锯齿的硬边（`qpainter.cpp:7444–7466` 里的 `renderHints = { }`），斜线和圆弧的边缘看得到锯齿。开头代码里那句 `setRenderHint(QPainter::Antialiasing)` 就是咱们补这个用的。文字倒是个例外，咱们不用管它，它出厂就带着抗锯齿了（`qpainter.cpp:5823–5825`）。

另有一个不管画笔设置的快捷函数，您用 `fillRect` 把矩形填满，它拿的是颜色或者画刷，全程不碰画笔的（`qpainter.cpp:6751–6768`），画背景色块的时候用它是最省事的。

## 矩形和椭圆的参数是左上角加宽高

`drawRect(x, y, w, h)` 的四个数里，前两个是左上角的坐标，后两个是给您的宽和高（`qpainter.cpp:3244–3249`），右下角是不在参数里的。您把宽高当成第二个点的坐标去传，画出来的矩形就小了一截、还偏向了左上。`drawEllipse` 用的是同一套参数（`qpainter.cpp:4073–4078`），给的是外接矩形的左上角和宽高，想以 `(cx, cy)` 为圆心画半径 `r` 的圆，咱们就写 `drawEllipse(cx - r, cy - r, 2 * r, 2 * r)`。

参数之外还有一个值得您看一眼的差别。文档写明了填充矩形的尺寸就是给出的矩形，描边矩形的尺寸还要加上画笔的宽度（`qpainter.cpp:3224–3232`），所以 3 像素宽的边框，线的一半落在了矩形外面，描边后的形状比填充时大一圈的。细线要怎么画才画得准的问题，教材的《线宽、半像素与抗锯齿，把细线画清楚》接着给咱们讲的。

## drawText 的 y 是基线，不是顶部

`drawText(x, y, text)` 里的 y 指的是文字的基线（`qpainter.cpp:5816–5826`），也就是字母坐着的底线。您把它当文字顶部去传 0，字的大半截就跑到了控件上方被裁掉了，看上去就像什么都没画过似的。您想让文字稳稳落在一个区域里，改用 QRect 加对齐标志的版本，区域和位置都交给它来算的（`qpainter.cpp:5684–5705`）：

```cpp
painter.drawText(rect(), Qt::AlignTop | Qt::AlignHCenter, "标题在这");
```

配套示例里的文字用的都是这个版本，您在它的源码里看到 `drawText(QRect(...), Qt::AlignCenter, ...)` 就是这么来的。

## 跑一跑配套的工程

咱们入门示例跑起来开的是两个窗口。头一个窗口的标题是“QPainter 基本图形展示”，里面从上往下画了一条红色对角线、蓝框浅蓝底色的矩形、绿框半透明的椭圆、橙色渐变的圆角矩形、一枚紫色的五角星、一条灰色虚线和居中的黑色标题，底下还有一块浅蓝底色撒着蓝色圆点的区域。另一个窗口的标题是“简易柱状图”，画了 7 根带渐变的圆角柱子，顶部标了数值 85、60、95、40、75、88、55，底部标着的是 A 到 G 的字母。

```bash
cmake -S src/examples/beginner/02-qtgui/01-qpainter-basic-beginner -B build/qpainter-basic-beginner
cmake --build build/qpainter-basic-beginner
./build/qpainter-basic-beginner/01-qpainter-basic-beginner
```

进阶示例跑起来给咱们开的是一个大窗口，上面排了三块内容：左边是两个圆的无抗锯齿与带抗锯齿对比，中间是红蓝两圆的叠色，用的是 SourceOver、Multiply、Screen 三种合成模式，底下是线性渐变、径向渐变和一个 QPainterPath 配渐变的形状。窗口怎么拉大缩小画面都不糊的，因为画的内容都在 `resizeEvent` 里对着离屏画布重画了。

```bash
cmake -S src/examples/advanced/02-qtgui/01-qpainter-advanced -B build/qpainter-advanced
cmake --build build/qpainter-advanced
./build/qpainter-advanced/01-qpainter-advanced
```

## 另见

- [速查：QPainter](/cheatsheet/02-qtgui/01-qpainter-basic)，常用画图函数的速查卡。
- [手册：坐标系与 QTransform 变换](/beginner/02-qtgui/02-coordinate-transform)，平移、旋转、缩放是怎么落在画笔上的。
- [手册：QImage、QPixmap、QIcon 图像处理](/beginner/02-qtgui/03-image-pixmap)，离屏画布的用法。
- [教程：窗口被遮住再露出来，画面怎样重建：绘制事件与 QPainter](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)，update 与 repaint 差在哪一步的实测。
- [教程：线宽、半像素与抗锯齿，把细线画清楚](/gui/12-pixels-to-canvas/02-line-width-half-pixel-antialiasing)，描边矩形比填充大一圈的来历。
- [教程：用路径描述轮廓，给封闭图形选择填充方式](/gui/12-pixels-to-canvas/03-paths-and-fills)，QPainterPath 的画法。
- [源码分析：QPainter 后端架构——引擎归属、分发双轨与 widget 绘制链](/expert/02-qtgui/01-qpainter-backend-expert)，绘制引擎在底层是怎么接活的。
- [文档：QPainter（Qt 6）](https://doc.qt.io/qt-6/qpainter.html)，[QPen](https://doc.qt.io/qt-6/qpen.html)，[QBrush](https://doc.qt.io/qt-6/qbrush.html)，[QColor](https://doc.qt.io/qt-6/qcolor.html)，[Paint System Overview](https://doc.qt.io/qt-6/paintsystem.html)。
