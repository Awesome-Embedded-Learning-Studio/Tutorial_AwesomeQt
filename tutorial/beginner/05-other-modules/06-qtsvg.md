---
title: "QSvgRenderer 与 QSvgWidget：矢量图的加载、比例和动画"
description: "QSvgWidget 为什么把图拉满整个控件，加载成没成功从哪里问，怎么把 SVG 画到 QImage 上当图标，一张 SVG 里的一块怎么单独渲染，动画靠什么推进，解析选项为什么要在 load 以前设，QPainter 画的东西怎么写回 SVG 文件。行为对照 Qt 6.9.1 源码。"
classes:
  - QSvgRenderer
  - QSvgWidget
  - QSvgGenerator
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSvgRenderer 与 QSvgWidget：矢量图的加载、比例和动画

QtSvg 模块管的是 SVG 矢量图的解析和渲染，您在界面上显示一张 SVG，用的是 QSvgWidget，要把 SVG 画到 QImage、QPixmap 的画布上，用的是 QSvgRenderer，想把 QPainter 画出来的东西写成 SVG 文件，用的是 QSvgGenerator，三个类的分工是这样的。您在项目里用位图图标，高分屏上一放大就发糊了，换 SVG 的话一套文件就够，QIcon 挑尺寸的规律，教材的 [QImage、QPixmap、QIcon](/beginner/02-qtgui/03-image-pixmap) 一页讲过了。

显示一张 SVG 您只要一行，文件路径和父对象一起传进去就行了：

```cpp
#include <QSvgWidget>

auto *view = new QSvgWidget(":/icons/logo.svg", this);
view->renderer()->setAspectRatioMode(Qt::KeepAspectRatio);
```

## QSvgWidget 拿整块控件当画布，比例默认是不保的

您放一个 24×24 的图标进一个 200×100 的 QSvgWidget，看到的图形被横向拉宽了。控件的绘制只有一行，它把渲染器直接画在了整个控件上（`qsvgwidget.cpp:165–173`），没给您留白，也没替您居中。渲染器往目标上铺的时候走哪条路，`mapSourceToTarget` 里分了岔（`qsvgtinydocument.cpp:450–466`），比例没被要求保持的话，横竖两个方向就各自缩放了，图形拉变形了，比例被要求保持的话，缩放就按比例来了，塞进目标里再居中摆好了。

默认走的是拉满的路，`aspectRatioMode()` 读出来的默认值是 `Qt::IgnoreAspectRatio`（`qsvgrenderer.cpp:303–309`）。您想保住比例，`load()` 以前您就调 `renderer()->setAspectRatioMode(Qt::KeepAspectRatio)`（`qsvgrenderer.cpp:312–320`），宽高差出来的地方就留成空白了。您把控件交给布局来缩放的话，窗口一变它就跟着变了，配上保比例的设置就是常用的做法。

## load() 成没成功，控件不告诉您，得问渲染器

文件路径写错了，或者资源里根本没有该有的图标，QSvgWidget 的 `load()` 给您的返回值是 `void`（`qsvgwidget.cpp:178–184`），界面上留给您的就是一块空白，它不给您警告，也不给您弹窗。能问的地方在渲染器上，`QSvgRenderer::load()` 自己返回的是 `bool`（`qsvgrenderer.cpp:438–443`），解析失败的话它是 `false`，`isValid()` 查的是手里有没有解析成功的文档（`qsvgrenderer.cpp:175–179`）。所以路径加载您走渲染器上的重载：

```cpp
auto *view = new QSvgWidget(this);
const QString path = QStringLiteral(":/icons/logo.svg");
if (!view->renderer()->load(path))
    qWarning() << "SVG 解析失败" << path;
```

加载失败还有一处看得见的后果在尺寸上。`sizeHint()` 在文档有效的时候返回 `defaultSize()`，无效的时候返回的是固定的 128×64（`qsvgwidget.cpp:120–127`），您把它放进布局而不做检查，失败时它就按这个默认尺寸占一块地方了，您看到的只是一个空盒子。

## 画到 QImage 和 QPixmap 上的活归渲染器

QSvgWidget 只能画自己控件上的一块，您要把 SVG 画成位图，比如给一枚图标准备几个尺寸的 pixmap 的话，用的就是 QSvgRenderer 了。`render()` 您能用的重载有三个（`qsvgrenderer.cpp:473–482`、`494–504`、`510–518`），不带边界的画满整个设备，带 QRectF 的把输出缩放进传入的矩形里去：

```cpp
QSvgRenderer renderer(":/icons/close.svg");
QImage image(64, 64, QImage::Format_ARGB32);
image.fill(Qt::transparent);
QPainter painter(&image);
renderer.render(&painter);
painter.end();
```

带矩形参数的重载有个要留意的点，文档写明了矩形非空的时候输出会缩放去填满它，SVG 自带的宽高比是被忽略的（`qsvgrenderer.cpp:505–516`）。您想保住比例的话，矩形就自己按比例算好了再传进去。渲染出来的位图交给 `QIcon::addPixmap()` 登记进图标，您几个尺寸各渲染一遍，高 DPI 屏上要哪个尺寸的话，QIcon 自己就替您挑了，做法和教材里对位图的做法是同一路。

## 一张 SVG 里取一块来渲染，用 elementId

SVG 文件里的元素可以带上 `id`，您把一套图标塞进同一个文件，每个图标用一个带 `id` 的 `<g>` 分组，就能用渲染器的按元素接口单独取了。`elementExists()` 查的是元素的 id 存不存在，文档注释里写明了它只认能渲染的元素，渐变定义也有自己的 id，不过它不参与渲染，查是查不到的（`qsvgrenderer.cpp:556–573`）。`boundsOnElement()` 给您元素的边界矩形（`qsvgrenderer.cpp:544–551`），`render()` 带 elementId 的重载只画该元素，边界您不传的话元素会被铺满整个设备（`qsvgtinydocument.cpp:274–291`）：

```cpp
QSvgRenderer renderer(":/icons/sprite.svg");
if (renderer.elementExists("icon-home")) {
    QRectF bounds = renderer.boundsOnElement("icon-home");
    renderer.render(&painter, "icon-home",
                    QRectF(QPointF(0, 0), bounds.size()));
}
```

id 写错了会怎样，渲染器不给您发警告，也不给您返回失败，它走的是一条调试日志，打印 `Couldn't find node` 就直接回来了（`qsvgtinydocument.cpp:276–278`），所以按元素渲染以前，您用 `elementExists()` 问一遍才是稳的。您把一套图标收进一个文件，省下来的是加载和解析的次数，SVG 全文只解析一遍就够了，每个图标各取各的，您的界面要图标很多的话，省下来的开销就看得见了。

## 动画是定时器推着 repaintNeeded 走的

SVG 文件里的 SMIL 动画，QtSvg 是支持的，推进的机制咱们值得看一眼。渲染器的内部有一个定时器，文档带动画、动画开关是打开的、帧率大于零，三个条件都成立它就启动了，间隔算的是 `1000 / fps`，超时发的是 `repaintNeeded()`（`qsvgrenderer.cpp:87–100`），出厂的帧率是 30（`qsvgrenderer.cpp:75`）。QSvgWidget 在构造的时候把这个信号连到了自己的 `update()`（`qsvgwidget.cpp:80–87`），每一帧到了就重绘一次控件，驱动代码您一行都不用写。

开关的归属有两层。渲染器上的 `animationEnabled` 属性，出厂默认是打开的（`qsvgrenderer.cpp:119`）。控件的层面另有一个事件过滤器，显示的时候打开动画，隐藏的时候关掉了，不给看不见的动画烧定时器（`qsvgwidget.cpp:60–67`）。还有一处容易让您困惑，`load()` 发现控件当时不可见的话，它顺手把动画关了（`qsvgwidget.cpp:178–184`），等控件显示时事件过滤器再替您打开。静态的 SVG 文件用不上它们，文件里真有动画而它不动了，您就一层一层地查。

## 解析选项要在 load 以前设

您用 `setOptions()` 能给解析和渲染加限制，能选的项数得过来，它们的定义在 `QtSvg::Option` 枚举里（`qtsvgglobal.h:13–27`），`Tiny12FeaturesOnly` 只收 SVG Tiny 1.2 的一小套特性，`AssumeTrustedSource` 的意思是您信任手里的文件，`DisableSMILAnimations` 和 `DisableCSSAnimations` 管的就是两类动画的开关。关键的地方在时机，控件的文档写明了选项必须在 `load()` 以前设好才有作用（`qsvgwidget.cpp:145–160`），因为渲染树是在解析的时候建起来的，文件加载完了再改选项，对已经建好的树是不生效的。

全局的默认值也有一个口子，环境变量 `QT_SVG_DEFAULT_OPTIONS` 能在运行时改掉出厂的默认选项（`qsvgrenderer.cpp:108–112`），您不想改代码、只想给某个部署环境关掉动画的话，用它就合适了。您的 SVG 都是自己出的静态文件的话，选项您可以整个跳过去，要渲染来路不明的文件，`AssumeTrustedSource` 就别加了，动画的开关看您的场景来定。

## QSvgGenerator 把 QPainter 画出来的东西写成 SVG 文件

方向反过来走也是通的。QSvgGenerator 是 QPaintDevice 的子类（`qsvggenerator.h:22–24`），您拿 QPainter 往它上面画，画出来的每一条指令被写成了 SVG 文本，落进您指定的文件。标题、描述、文件名、输出设备、分辨率都是它的属性（`qsvggenerator.h:27–33`），格式您在 `SvgTiny12` 和 `Svg11` 两档里选（`qsvggenerator.h:35–38`），分辨率出厂值定的是 72（`qsvggenerator.cpp:61`）：

```cpp
QSvgGenerator generator;
generator.setFileName("scene.svg");
generator.setSize(QSize(200, 200));
generator.setViewBox(QRect(0, 0, 200, 200));
QPainter painter;
painter.begin(&generator);
painter.drawEllipse(50, 50, 100, 100);
painter.end();   // end 之后文件里才有完整的内容
```

它的用处是您画了一版矢量场景，想要一份能交付的 SVG 文件，或者把 QPainter 的绘制过程转存成矢量格式，交给别的工具接着用。文件要到 `painter.end()` 跑完才是完整的，中途您去读它，读到的就不是完整的 SVG 了。

## 另见

- [速查：QSvgRenderer 与 QSvgWidget](/cheatsheet/05-other-modules/06-qtsvg)，创建、加载、比例和逐元素渲染的速查卡。
- [手册：QPainter：paintEvent、画笔画刷和重绘时机](/beginner/02-qtgui/01-qpainter-basic)，画笔的获取和重绘的时机。
- [手册：QImage、QPixmap、QIcon：像素、显示和图标的分工](/beginner/02-qtgui/03-image-pixmap)，渲染出来的位图往哪里放。
- [教程：给 QIcon 准备不同尺寸和状态的图像，比较位图与 Qt SVG](/gui/12-pixels-to-canvas/06-qicon-sizes-and-svg)，位图放大与 SVG 渲染的像素对照。
- [教程：把图标编入 Qt 资源，决定哪些文件随程序单独分发](/gui/18-test-compat-deliver/09-qt-resources-vs-files)，SVG 路径和资源系统的搭配。
- [文档：QSvgRenderer（Qt 6）](https://doc.qt.io/qt-6/qsvgrenderer.html)，[QSvgWidget](https://doc.qt.io/qt-6/qsvgwidget.html)，[QSvgGenerator](https://doc.qt.io/qt-6/qsvggenerator.html)，[Qt SVG 模块](https://doc.qt.io/qt-6/qtsvg-index.html)。
