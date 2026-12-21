---
title: "QOpenGLWidget：三个 GL 函数和一块帧缓冲"
description: "initializeGL、resizeGL、paintGL 各在什么时机被调，画面画进的是哪块缓冲，上下文什么时候才建出来，资源在哪个阶段建、析构时怎么删。行为对照 Qt 6.9.1 源码。"
classes:
  - QOpenGLWidget
  - QOpenGLFunctions
  - QOpenGLShaderProgram
  - QSurfaceFormat
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QOpenGLWidget：三个 GL 函数和一块帧缓冲

QOpenGLWidget 在 QWidget 界面里管一块用 OpenGL 画的区域，您重写它以 GL 结尾的三个函数，把渲染命令填进去就得了。画 2D 图形走 QPainter 的是另一条路，等您要动用 GPU 画 3D 模型或大批图形的时候，才轮到本类的出场。

创建它的写法是同时继承 QOpenGLWidget 和 QOpenGLFunctions，您在三个函数里各填一段步骤：

```cpp
#include <QOpenGLWidget>
#include <QOpenGLFunctions>

class TriangleGLWidget : public QOpenGLWidget, protected QOpenGLFunctions {
    Q_OBJECT
protected:
    void initializeGL() override;        // 建着色器、VAO、VBO
    void resizeGL(int w, int h) override; // 设视口
    void paintGL() override;             // 每帧的绘制命令
};
```

## 三个以 GL 结尾的函数，各管一段

您把窗口拖大半截，画面糊掉或错位的毛病没有跟着来，靠的就是三处机制在合适的时机被补调了。它们的调用时机，咱们对着源码看一遍。

`initializeGL()` 的调用整个生命周期只有一回，调它以前上下文已经就绪了。`QOpenGLWidgetPrivate::initialize()` 里做了这几件事，把上下文切成了 current（`qopenglwidget.cpp:874`），把 `initialized` 标志置成了真（`qopenglwidget.cpp:900`），随后调的就是您的 `initializeGL()`（`qopenglwidget.cpp:902`）。上下文是懒建的，`paintEvent`（`qopenglwidget.cpp:1532`）和 `resizeEvent`（`qopenglwidget.cpp:1504`）里各有一次 `d->initialize()` 的调用，所以窗口显示以前的构造函数执行时，上下文还轮不到您头上。

`resizeGL(int w, int h)` 在控件尺寸变化的时候被调。`resizeEvent` 的处理顺序您顺着看，帧缓冲重建了一遍（`qopenglwidget.cpp:1508`），随后轮到的是 `makeCurrent`，您的 `resizeGL` 在第 1512 行被调（`qopenglwidget.cpp:1512`），紧接着发生的是一次 paint 事件（`qopenglwidget.cpp:1513`）。它管的就是设视口和投影矩阵，Qt 已经替咱们把上下文切好了。

`paintGL()` 是每帧都来一次的那段。`paintEvent` 接到的事件最后进了 `QOpenGLWidgetPrivate::render()`（`qopenglwidget.cpp:922`），render 里框架替您设了视口（`qopenglwidget.cpp:964`），`paintGL()` 的调用排在最后（`qopenglwidget.cpp:977`）。您想主动触发重绘，调的是 `update()`，它和普通控件一样是异步的。paintGL 的默认实现里做了一次 `glClear`（`qopenglwidget.cpp:1478–1483`），子类重写之后就清不清、怎么清都归您自己管了。

## 画进的是帧缓冲，不走窗口

QOpenGLWidget 的每一帧画进的是一个帧缓冲对象，Qt 再把它当普通控件的样子合成进窗口。您看 `makeCurrent()` 的实现就知道，它切完上下文还把该帧缓冲绑了上去（`qopenglwidget.cpp:1301–1311`）。render() 里设置的 `defaultFboRedirect`（`qopenglwidget.cpp:971`）也是引它上身的。

这层间接带来两个您用得上的结果。同窗混排这件事对您不再难，因为 OpenGL 区域到最后只是一张纹理的样子，旁边 QPainter 画的控件和它按普通控件的规则叠放。状态跨帧的保留也没有保证，paintGL 的文档写明了有些平台会挪用该上下文，所以 `glEnable` 这类状态设置您每帧自己设，别指望 initializeGL 里的设置一直有效。

## 构造函数里建不了资源

您在构造函数里写了 `glGenBuffers`，程序多半当场就崩了，因为上下文得等到显示的那一刻才建，而 `makeCurrent()` 在没初始化的时候直接返回了，什么都做不了（`qopenglwidget.cpp:1304–1305`）。函数指针的着落也还没有，您一调就是空指针崩溃。

资源创建只认 `initializeGL()` 一个地方。被调到的时候上下文已经 current，`QOpenGLFunctions` 的函数表也已经装好了，您在这一段里建着色器、VAO、VBO 都是安全的。您想运行中途重建资源，包在 `makeCurrent()` 和 `doneCurrent()` 的中间做。

## 析构时删资源，时机有两个讲究

基类的析构函数（`qopenglwidget.cpp:1157–1162`）会走 `reset()`，里面在上下文还在的时候替您 `makeCurrent`、删帧缓冲和上下文（`qopenglwidget.cpp:685–698`）。不过它的注释里写着一句要紧的提醒（`qopenglwidget.cpp:1147–1151`），C++ 的析构顺序是成员对象走在基类析构以前，您的 `QOpenGLShaderProgram` 这类包着 OpenGL 资源的成员，等基类替您切好上下文时它们已经没了。

所以删自己建的资源，您要写在子类自己的析构函数里：

```cpp
TriangleGLWidget::~TriangleGLWidget() {
    makeCurrent();
    glDeleteVertexArrays(1, &m_vao);
    glDeleteBuffers(1, &m_vbo);
    doneCurrent();
}
```

`glDeleteBuffers` 这类删除函数要求当前线程有一个活跃的上下文，您拿 `makeCurrent()` 和 `doneCurrent()` 一头一尾包住就稳了。

## 函数指针由 initializeOpenGLFunctions 装上

OpenGL 的函数地址是运行时从驱动里取的，Windows、Linux 各有各的加载机制，您不必自己去碰。`QOpenGLFunctions::initializeOpenGLFunctions()` 做的就是把当前上下文的函数表赋给这个对象（`qopenglfunctions.cpp:554–557`），此后的 `glClear`、`glGenBuffers` 就有了着落。

它要写在 `initializeGL()` 的头一行，您的类同时继承了 `QOpenGLFunctions` 的话就必然得调。您想用桌面 OpenGL 3.3 的完整函数集，您可以改继承 `QOpenGLFunctions_3_3_Core`，版本对不上的时候编译器直接告诉您，编译期的报错比运行时的崩溃好排查得多。

## 跑一跑配套的工程

入门示例是一块转着的彩色三角形，顶点带了红、绿、蓝三种颜色，GPU 替您在它们之间做插值连成渐变，窗口底下的三枚按钮管暂停、继续和重置角度：

```bash
cmake -S src/examples/beginner/02-qtgui/05-opengl-widget-beginner -B build/05-opengl-widget-beginner
cmake --build build/05-opengl-widget-beginner
./build/05-opengl-widget-beginner/05-opengl-widget-beginner
```

启动时终端里出的是三行环境信息，版本和渲染器在您机器上打出来是几就是几，咱们实跑时是下面这样：

```text
OpenGL 版本: 4.6 (Core Profile) Mesa 26.3.2-arch1.1
GLSL 版本: 4.60
渲染器: llvmpipe (LLVM 23.1.5, 256 bits)
```

窗口里是一块深蓝底色的区域，红绿蓝的三角形在里面转，顶点之间的颜色连成了渐变。您点“暂停旋转”，三角形就停在了原地。您再点“继续旋转”，转动的状态就接上了。您点“重置角度”，角度就回到了最初。

进阶示例是同一块画三角形的区域，底色换成了深灰，三角形是不转的，它的看点咱们放在代码里，着色器走的是 `QOpenGLShaderProgram`，函数指针改由 `QOpenGLExtraFunctions` 提供的：

```bash
cmake -S src/examples/advanced/02-qtgui/05-opengl-advanced -B build/05-opengl-advanced
cmake --build build/05-opengl-advanced
./build/05-opengl-advanced/05-opengl-advanced
```

它在终端里什么都不打印，您看窗口里的三角形就够了。

## 另见

- [速查：QOpenGLWidget](/cheatsheet/02-qtgui/05-opengl-widget)，创建、三个函数、动画和清理的速查卡。
- [手册：QPainter：paintEvent、画笔画刷和重绘时机](/beginner/02-qtgui/01-qpainter-basic)，2D 绘制的另一条路。
- [教程：在 QWidget 窗口里给 QOpenGLWidget 划出一块绘图区](/gui/24-gpu-and-3d/01-qopenglwidget-in-qwidget)，三个虚函数各管哪一段。
- [教程：改变视口尺寸，检查投影比例和图形资源的寿命](/gui/24-gpu-and-3d/02-viewport-size-projection-resources)，resizeGL 与资源释放的实验。
- [源码分析：QPainter 后端架构——引擎归属、分发双轨与 widget 绘制链](/expert/02-qtgui/01-qpainter-backend-expert)，widget 绘制链的底层走法。
- [文档：QOpenGLWidget（Qt 6）](https://doc.qt.io/qt-6/qopenglwidget.html)，[QOpenGLFunctions](https://doc.qt.io/qt-6/qopenglfunctions.html)，[QOpenGLShaderProgram](https://doc.qt.io/qt-6/qopenglshaderprogram.html)，[QSurfaceFormat](https://doc.qt.io/qt-6/qsurfaceformat.html)。
