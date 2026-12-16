---
title: "在 QWidget 窗口里给 QOpenGLWidget 划出一块绘图区"
description: "把 QOpenGLWidget 放进布局，让它与 QPainter 画的控件同窗共处：三个虚函数各管哪一段，OpenGL 资源为什么只能在其中两段里建，offscreen 沙盒起不来时咱们怎样如实记录并把验证交给桌面。"
current_status:
  title: 教材已成稿
  detail: 第 24 章 · 第 1 节
  variant: published
---

# 在 QWidget 窗口里给 QOpenGLWidget 划出一块绘图区

工具箱想加一块能用 OpenGL 画的预览区，旁边还摆着咱们要用的状态栏和几枚按钮，这样的混合界面咱们在[研读 Qt Creator 定位器](/gui/15-reading-desktop-software/02-qt-creator-locator) 时见过。这一篇写给已经写过 [绘制事件与 QPainter](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)、搭过带布局主窗口的您，咱们一起把 `QOpenGLWidget` 放进 `QVBoxLayout`，让它跟一枚普通的按钮同窗共处，再跟您分清 `initializeGL`、`resizeGL`、`paintGL` 三个虚函数各管哪一段。模块和授权咱们照着交代清楚，本机的 Qt 6.12.0（Linux）装好了 `Qt6OpenGLWidgets` 模块，CMake 里找得到它的配置文件。doc.qt.io 的模块类列表页只列了 `QOpenGLWidget` 一个类，授权情况笔者没核到，您装包后按包里附的许可文件核对吧。代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4 上编译通过，画面的验证步骤放在文末，请您在桌面上走一遍。

## 绘图区也是一块普通控件

`QOpenGLWidget` 是从 `QWidget` 继承下来的，这件事决定了它跟窗口里其他控件的相处方式。咱们把它 `new` 出来塞进布局，它就占一块由布局分给它的地盘，旁边的按钮用 `QPainter` 画自己的样子，底下的状态栏显示自己的文字，咱们互不打扰。QOpenGLWidget 的文档写明了如下的保证，`initializeGL()` 和 `paintGL()` 被调用的时刻，控件关联的 OpenGL 上下文一定是当前的上下文，咱们在这两段函数里调用 `glClear`、`glDrawArrays` 这类原生函数，落点就是自己的画面。

文档反过来还有一句给咱们的叮嘱：上下文就绪之前，不要急着去创建 OpenGL 的资源。构造函数执行的时候，上下文还轮不到咱们头上，您在构造函数里编译着色器、建顶点缓冲的操作，Qt 就会当场拒绝这样的请求，失败的信息咱们是能看到的。所以资源创建只认 `initializeGL()` 一个家，咱们把它当成时序的起点记下来就好。

## 三个虚函数各管一段

笔者给这一卷建了一个共用的实验工程 `gl-lab`，`GlLabWindow` 用咱们熟悉的 `QMainWindow` 当骨架，中间放的是一块 `TriangleGLWidget` 绘图区，旁边配的两枚按钮和一个日志面板，读像素的这一枚您等会儿就能见到用法，另一枚是下一篇宽高比实验的主角。绘图区这个类声明出来是这样的：

```cpp
class TriangleGLWidget : public QOpenGLWidget, protected QOpenGLFunctions
{
    Q_OBJECT

protected:
    void initializeGL() override;  // 上下文就绪后建资源
    void resizeGL(int w, int h) override;  // 视口随窗口尺寸变
    void paintGL() override;  // 每次重画都完整交一遍画面

private:
    QOpenGLShaderProgram* program_ = nullptr;  // 着色器程序，上下文专用
    GLuint vbo_ = 0;  // 顶点缓冲对象
    QMatrix4x4 projection_;  // 投影矩阵，resizeGL 里重算
};
```

多继承 `QOpenGLFunctions` 是 Qt 文档推荐的做法，这样一来咱们在这个类的成员函数里就能直接写 `glGenBuffers` 了，函数对象咱们也就不用再拿了。三个覆写的分工，咱们按上下文的生命周期来记。`initializeGL` 在上下文就绪后的时刻到来，管一次性资源的创建，咱们在里面编译着色器程序，把咱们准备好的三角形顶点装进顶点缓冲：

```cpp
void TriangleGLWidget::initializeGL()
{
    initializeOpenGLFunctions();
    program_ = new QOpenGLShaderProgram(this);
    program_->addShaderFromSourceCode(QOpenGLShader::Vertex, R"(
        #version 330
        in vec3 position;
        in vec3 color;
        uniform mat4 mvp;
        out vec3 v_color;
        void main() {
            gl_Position = mvp * vec4(position, 1.0);
            v_color = color;
        })");
    program_->addShaderFromSourceCode(QOpenGLShader::Fragment, R"(
        #version 330
        in vec3 v_color;
        out vec4 frag_color;
        void main() {
            frag_color = vec4(v_color, 1.0);
        })");
    program_->link();

    glGenBuffers(1, &vbo_);
    glBindBuffer(GL_ARRAY_BUFFER, vbo_);
    glBufferData(GL_ARRAY_BUFFER, sizeof(kVertices), kVertices, GL_STATIC_DRAW);
}
```

常量 `kVertices` 的定义没有贴全，它就是三个顶点各六个浮点数的位置加颜色，完整的定义咱们放在示例工程里了。咱们准备的顶点数据是三个顶点，每个顶点都带了自己的颜色，画出来的就是一枚三色三角形。`paintGL` 在每次需要重画的时候到来，管的是把整个画面重新交出去，咱们在里面把投影矩阵乘上往后挪三米的模型视图矩阵交给着色器，再把这个三角形画给咱们自己看：

```cpp
void TriangleGLWidget::paintGL()
{
    glClearColor(0.08f, 0.09f, 0.11f, 1.0f);
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
    glEnable(GL_DEPTH_TEST);

    QMatrix4x4 modelview;
    modelview.translate(0.0f, 0.0f, -3.0f);
    const QMatrix4x4 mvp = projection_ * modelview;

    program_->bind();
    program_->setUniformValue("mvp", mvp);
    glBindBuffer(GL_ARRAY_BUFFER, vbo_);
    // 位置和颜色交错存放，步长是六个 float
    glVertexAttribPointer(pos_loc, 3, GL_FLOAT, GL_FALSE,
                          kFloatsPerVertex * sizeof(float), nullptr);
    glVertexAttribPointer(col_loc, 3, GL_FLOAT, GL_FALSE,
                          kFloatsPerVertex * sizeof(float),
                          reinterpret_cast<const void*>(3 * sizeof(float)));
    glEnableVertexAttribArray(pos_loc);
    glEnableVertexAttribArray(col_loc);
    glDrawArrays(GL_TRIANGLES, 0, kVertexCount);
}
```

`resizeGL` 咱们留到下一篇细讲，您只要知道它管的是视口和投影就够了。窗口这一侧没什么新鲜的，咱们把 `gl_widget_` 放进 `QVBoxLayout` 让它占主要空间，按钮和日志面板排在它的下面。咱们这样放之后，混合界面就成立了，因为绘图区对布局系统来说就是一块普通的控件，尺寸协商和伸缩走的都是同一套规则。

> 配图待制作：gl-lab 窗口的布局示意，绘图区、按钮和日志面板各占哪一块（对照：咱们第十二卷里单一 `paintEvent` 画布的窗口结构）

## 本机实验：offscreen 平台起不来

这个实验本该带您读回画面正中央的像素值当证据，程序里也写好了这一步，`paintGL` 画完咱们的三角形之后，用 `glReadPixels` 把窗口正中心一个像素的 RGB 读回来打进日志。可笔者这一轮没能走到那里，现象咱们如实记在这里。编译这一关是过的，咱们的工程建在 `/tmp/gui-snippets-batch11/gl-lab/`，`find_package` 加了 `OpenGLWidgets` 组件，构建一次就通过了。运行关在无显示器的沙盒里走 `QT_QPA_PLATFORM=offscreen`，命令加了 `QT_FORCE_STDERR_LOGGING=1` 刚敲下去就出了这两行，不加的话默认的日志规则会把它们滤掉，您裸跑看到的就是一次安静的失败：

```text
QOpenGLWidget is not supported on this platform.
This plugin does not support propagateSizeHints()
```

笔者记录到的现象是进程一直挂着不出声，咱们是用 `timeout` 才把它收掉的，咱们也没等到更多的日志。走查的同事在同版本上复现到的却是当即退出，两种表现各在谁的环境里出现，咱们给不出条件，能确认的只有一件事：offscreen 平台给不了 `QOpenGLWidget` 需要的上下文，画面是拿不到的。咱们又加了 `LIBGL_ALWAYS_SOFTWARE=1` 想走 Mesa 的软件渲染，再试了 `QT_FORCE_STDERR_LOGGING=1`，同样的两行警告又来了一遍，咱们看到的结果没有变化。结果咱们也就看清了，本机的 offscreen 平台插件给不了 `QOpenGLWidget` 需要的上下文。这个现象跟咱们在[Qt WebEngine 那一篇](/gui/19-network-and-web/09-webengine-external-content-limits) 遇到的属于同类，沙盒里跑不了的，咱们不假装跑过。

## 桌面上验证的步骤

您在带显示器的桌面上可以按下面的顺序验证，路径换成您自己的工程目录：

```bash
cmake -B build -S .
cmake --build build -j4
QT_QPA_PLATFORM=offscreen ./build/gl-lab pixels
./build/gl-lab pixels
```

命令里的 `pixels` 是 `main.cpp` 里的模式参数，`pixels` 模式让程序自己点一次读像素的按钮再退出，不带参数走的也是这个模式，另一个参数留给下一篇的投影实验。自动的这一次运行和您手点按钮走的是同一个槽，读到的也是同一处像素。带平台变量的那次运行是为了让您看到和笔者同样的现象。这一轮验证在您手里走完之后，咱们的状态栏该在哪个时刻换成哪行字，您心里就有数了。在桌面上咱们去掉它，程序应当弹出 800×600 的窗口，里面是咱们那枚三色三角形压在深色的底上。您点一下读像素的按钮，日志面板就会多出一行中心像素的 RGB 值，三个分量都落在三角形三种颜色的区间里，这就是画上去了的像素证据。顺带您还能看一眼布局的手感，您拖动窗口的边框，绘图区也就跟着伸缩了，三角形的中心始终居中，按钮和日志面板的位置纹丝不动。

## 官方文档参考

三个虚函数的时序和资源创建的边界，笔者以 Qt 6.12 的 `QOpenGLWidget` 文档核对过，编译是在 Qt 6.12.0（Linux）上完成的。

- [Qt 文档 · QOpenGLWidget](https://doc.qt.io/qt-6/qopenglwidget.html)：上下文与三个虚函数的时序保证，资源创建和清理的时机。
- [Qt 文档 · Qt OpenGL Widgets 模块类列表](https://doc.qt.io/qt-6/qtopenglwidgets-module.html)：该模块只有 `QOpenGLWidget` 一个类。
