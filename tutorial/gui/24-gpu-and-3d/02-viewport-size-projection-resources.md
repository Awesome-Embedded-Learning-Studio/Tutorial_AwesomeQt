---
title: "改变视口尺寸，检查投影比例和图形资源的寿命"
description: "窗口拉宽之后三角形跟着变胖，问题出在投影矩阵的宽高比参数上：咱们打印矩阵的元素做对照，再理清顶点缓冲和纹理的寿命为什么比窗口长、比上下文短。"
current_status:
  title: 教材已成稿
  detail: 第 24 章 · 第 2 节
  variant: published
---

# 改变视口尺寸，检查投影比例和图形资源的寿命

窗口被咱们拉宽之后，画面里的三角形跟着横向变胖了，圆变成了椭圆，可咱们从没改过三角形的顶点数据。这一篇接着上一篇的 `gl-lab` 工程往下走，写给已经建好着色器和顶点缓冲的您：学完它能说清视口和投影各归谁管，会打印投影矩阵的元素来对照宽高比，还能给 OpenGL 的资源安排好寿命，让它们在窗口换地方住的时候不丢失。这一篇的行为笔者按 Qt 6.9.1 的 qmatrix4x4.cpp 源码和 Qt 6.12 的 `QOpenGLWidget` 文档核对过，代码是笔者在 Qt 6.12.0（Linux）上编译的。`Qt6OpenGLWidgets` 模块的安装情况上一篇交代过了，本机是装好的。

## 视口归 resizeGL 管，投影跟着窗口变

咱们上一篇说过，`resizeGL` 会在控件尺寸变化的时候到来。它接住的是两件事，第一件是把 `glViewport` 调到新的尺寸，告诉 OpenGL 可绘图区域的范围。第二件是咱们重算投影矩阵，让画面的比例跟得上窗口：

```cpp
void TriangleGLWidget::resizeGL(int w, int h)
{
    glViewport(0, 0, w, h);
    projection_.setToIdentity();
    // 宽高比补偿开关决定第二个参数：窗口真实比例，还是写死的 1.0
    const float aspect = aspect_corrected_ ? float(w) / float(h) : 1.0f;
    projection_.perspective(60.0f, aspect, 0.1f, 10.0f);
    qDebug() << "resizeGL:" << w << "x" << h << ", aspect used =" << aspect;
}
```

`perspective` 的第二个参数就是宽高比。咱们拿 Qt 6.9.1 的源码核对过它的算法，qmatrix4x4.cpp 第 1468 行起的实现把矩阵的两个对角元素分别写成 cotan 除以宽高比和 cotan 本身，60 度视场角算出来的 cotan 约是 1.732。宽高比给 1.0 的时候，两个元素的值都是 1.732。宽高比给 4 比 3 的时候，横向的那个缩到约 1.299，纵向的仍是 1.732。咱们的窗口是 800×600 的，真实的宽高比正好是 4 比 3，补偿开着的时候，画面比例就是对的了。

## 不补偿会怎样，打印出来看

咱们把补偿关掉，`aspect` 就写死成了 1.0，投影按正方形的视野来算，这个正方形的画面被拉伸着填进了 800×600 的长方形视口，横向的内容就胖了一圈。三角形看起来变宽了，圆看起来变扁了，病根其实就在咱们写死的宽高比参数上。

工程里的“切换宽高比补偿”按钮连着这样的槽，开关翻转之后把两份投影矩阵的元素打出来给咱们对照：

```cpp
void TriangleGLWidget::toggle_aspect_correction()
{
    aspect_corrected_ = !aspect_corrected_;
    update();
}

QString TriangleGLWidget::projection_text() const
{
    QStringList rows;
    for (int row = 0; row < 4; ++row) {
        QStringList cells;
        for (int col = 0; col < 4; ++col)
            cells << QString::number(projection_(row, col), 'f', 3);
        rows << cells.join(QStringLiteral("  "));
    }
    return rows.join(QStringLiteral("\n"));
}
```

`projection_text` 把 `QMatrix4x4` 里的元素逐行逐列转成文字，`projection_(row, col)` 取的是第 row 行第 col 列的元素。笔者另写了一个几行的控制台程序，构造同一组参数的 `QMatrix4x4` 把四个行逐元素打印出来，程序算出的矩阵是这样的（800×600 的窗口，宽高比 4 比 3 的情形）：

```text
  1.299    0.000    0.000    0.000
  0.000    1.732    0.000    0.000
  0.000    0.000   -1.020   -0.202
  0.000    0.000   -1.000    0.000
```

第三行和第四行是容易看错的地方，近远裁剪面把它们填成了 -1.020、-0.202、-1.000 和 0，末行末列是 0 而不是 1，咱们第一次手算时把这几个数写错了，程序一跑就改了口。开关翻转之后左上角的 1.299 会变成 1.732，其余的元素不动，两个对角元素相等了，画面也就回到了正方形的视野。您顺手还能观察画面本身：补偿关掉的那一次重画里，三角形的横向明显宽了一截，这就是矩阵里那个 1.299 缺了位的直接后果。

> 配图待制作：咱们把同一枚三角形在补偿开与关两种投影下的截图并排放进一张对照图，形状的差异一眼可见（对照：aspect 为 4 比 3 和 1.0 的两次绘制）

## 资源的寿命比窗口长，比上下文短

顶点缓冲和着色器程序是咱们在 `initializeGL` 里建的，它们的寿命跟着上下文走，不跟着窗口的某一次尺寸变化走。您拖动窗口的边框，来的是 `resizeGL` 和 `paintGL`，资源还在原来的地方，咱们不用重建。文档把例外的情形写得很清楚，控件被挪进另一个顶层窗口的时候，它关联的上下文会被销毁，新建的随后到来，`initializeGL()` 会再一次被调到咱们面前。结果咱们就知道了，绘图区换了顶层窗口，资源就得由咱们跟着上下文重建，咱们的 `initializeGL` 必须写得经得起反复调用。

清理的时机文档也给出了办法，连接 `QOpenGLContext` 的 `aboutToBeDestroyed` 信号，上下文释放之前咱们把资源删掉：

```cpp
connect(context(), &QOpenGLContext::aboutToBeDestroyed,
        this, &TriangleGLWidget::cleanup);

void TriangleGLWidget::cleanup()
{
    makeCurrent();
    delete program_;
    program_ = nullptr;
    glDeleteBuffers(1, &vbo_);
    vbo_ = 0;
    doneCurrent();
}
```

还有一层跟绘制有关的事实值得您记着，`QOpenGLWidget` 的默认行为是非保留模式，上一次 `paintGL` 画的内容不会自动留下来，每一次重画都要求咱们交出完整的画面。所以清屏和重画三角形的活儿都得放在 `paintGL` 里，只想画一次就完事的写法，在咱们的默认模式下是立不住的。

## 本机实验与桌面上验证的步骤

编译这一关咱们照旧通过，工程还是上一篇 `/tmp/gui-snippets-batch11/gl-lab/` 里的那套代码。offscreen 的现象上一篇已经完整记过，这一篇的实验跑不起来，原因同样是本机的 offscreen 平台插件给不了 `QOpenGLWidget` 需要的上下文，咱们不假装跑过。桌面上您这样走，构建之后咱们运行程序，您点一下切换宽高比补偿的按钮，日志面板就会把两份投影矩阵打给咱们看，形状就是上面示例的样子，左上角的元素从约 1.299 翻到 1.732，画面里三角形的宽度也随之收回来。您再把窗口从长方形拖到接近正方形，您再点一次按钮，两份矩阵左上角的数字会变得很接近，这个实验做完了，宽高比和投影的关系就在您手里了。

下一篇咱们换个身份，去接手别人写好的 Qt 3D 场景，咱们靠相机、光源和实体这三样认路。

## 官方文档参考

上下文重建与资源清理的时序，笔者以 Qt 6.12 的 `QOpenGLWidget` 文档核对过，投影矩阵的算法以 Qt 6.9.1 的 qmatrix4x4.cpp 源码核对过。

- [Qt 文档 · QOpenGLWidget](https://doc.qt.io/qt-6/qopenglwidget.html)：控件换顶层窗口时上下文销毁重建的说明，非保留模式与资源清理的写法。
