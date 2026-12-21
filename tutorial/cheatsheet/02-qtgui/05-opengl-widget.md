---
title: "QOpenGLWidget 速查"
description: "QOpenGLWidget 怎么创建、三个 GL 函数怎么填、怎么驱动动画、怎么编着色器、怎么读回画面和清理资源，笔者按用法逐个讲。"
classes:
  - QOpenGLWidget
  - QOpenGLFunctions
  - QOpenGLShaderProgram
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QOpenGLWidget 速查

QOpenGLWidget 给 QWidget 界面添一块用 OpenGL 画的区域，您重写三个以 GL 结尾的函数，把渲染步骤填了进去就能用。笔者在本页按用法把它的 API 讲一遍，行为和机制的缘由都放在手册页里，本页您只看怎么写。

## 创建，连同三个函数的骨架

创建的办法是让您的类同时继承 QOpenGLWidget 和 QOpenGLFunctions，您在三个函数里各填一段步骤：

```cpp
#include <QOpenGLWidget>
#include <QOpenGLFunctions>

class TriangleGLWidget : public QOpenGLWidget, protected QOpenGLFunctions {
    Q_OBJECT
protected:
    void initializeGL() override;         // 建资源，只调一回
    void resizeGL(int w, int h) override; // 设视口
    void paintGL() override;              // 每帧的绘制命令
};
```

`initializeGL` 的头一行要写 `initializeOpenGLFunctions()`，函数表装好了，后面的 `glClearColor`、`glGenBuffers` 才有的用。视口您在 `resizeGL` 里用 `glViewport(0, 0, w, h)` 设，绘制命令您全写在 `paintGL` 里，每帧轮到的就是它。

## 请求重绘：update 与 QTimer

画面要动起来的话，您改完数据就调 `update()`，Qt 会在下一帧调您的 `paintGL`。动画常见的搭法是一个 QTimer，几十毫秒一跳的节奏，每跳一次您就把角度加了一点，随后调的是一次 `update()`：

```cpp
m_timer = new QTimer(this);
connect(m_timer, &QTimer::timeout, this, [this]() {
    m_rotation += 1.0f;
    update();
});
m_timer->start(16); // 约 60fps
```

`update()` 是异步的，您连续调几次，合成的一次重绘也只有一个，您不必担心它堆调用。

## 编着色器：QOpenGLShaderProgram

着色器源码是运行时才编译的，编错了画面就空了，所以您用 `QOpenGLShaderProgram`，编译和链接都由它代劳了，出错时 `log()` 里给出驱动给的信息：

```cpp
#include <QOpenGLShaderProgram>

m_program = new QOpenGLShaderProgram(this);
if (!m_program->addShaderFromSourceCode(QOpenGLShader::Vertex, vertexSrc)) {
    qDebug() << m_program->log(); // 编不过时这里能读到原因
}
m_program->link();
m_rotationLoc = m_program->uniformLocation("rotation");
```

绘制的时候 `m_program->bind()` 启用程序，位置拿到了，您用 `setUniformValue` 每帧喂新值，喂的东西比如旋转矩阵。

## 读回画面：grabFramebuffer

您要把 OpenGL 画面存成图片或拿去测试，`grabFramebuffer()` 渲染了一次并返回 QImage：

```cpp
QImage shot = m_glWidget->grabFramebuffer();
shot.save("frame.png");
```

它内部走的是 `glReadPixels`，速度是慢的（`qopenglwidget.cpp:1546–1548`），您拿它调试就好，别放进每帧的路径里。

## 清理资源：makeCurrent 与 doneCurrent

自己建的 VAO、VBO 要在析构里删，删除函数要求上下文是 current 的，您拿 `makeCurrent()` 和 `doneCurrent()` 一头一尾包住：

```cpp
TriangleGLWidget::~TriangleGLWidget() {
    makeCurrent();
    glDeleteVertexArrays(1, &m_vao);
    glDeleteBuffers(1, &m_vbo);
    doneCurrent();
}
```

这段代码您要写在子类的析构函数里，写晚了就赶不上成员对象消失以前了。

## 函数速览

| 函数 | 何时用 | 效果 |
| --- | --- | --- |
| `initializeGL()` | 重写 | 上下文就绪后被调一次，资源全建在这里 |
| `resizeGL(w, h)` | 重写 | 尺寸变化时被调，设视口和投影矩阵 |
| `paintGL()` | 重写 | 每帧被调，发绘制命令 |
| `update()` | 主动调 | 异步请求一次重绘 |
| `grabFramebuffer()` | 主动调 | 渲染并返回 QImage，读像素用 |
| `makeCurrent()` / `doneCurrent()` | 主动调 | 手动切换上下文，删资源时用 |

## 另见

- [手册：QOpenGLWidget：三个 GL 函数和一块帧缓冲](/beginner/02-qtgui/05-opengl-widget)，调用时机、帧缓冲和资源寿命的机制。
- [文档：QOpenGLWidget（Qt 6）](https://doc.qt.io/qt-6/qopenglwidget.html)，[QOpenGLFunctions](https://doc.qt.io/qt-6/qopenglfunctions.html)，[QOpenGLShaderProgram](https://doc.qt.io/qt-6/qopenglshaderprogram.html)。
