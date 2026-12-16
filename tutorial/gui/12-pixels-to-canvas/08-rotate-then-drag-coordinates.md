---
title: "旋转后再拖动，分清图像、视口和屏幕坐标"
description: "从 mapFromGlobal 的屏幕坐标走进视口坐标，再用逆变换落到图像坐标，写出旋转之后拖动依然跟手的平移写法。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 旋转后再拖动，分清图像、视口和屏幕坐标

照片没转的时候，拖动的方向跟手是显然的，可咱们把照片转个 30 度再拖，画面就斜着跑了，这样的错只要手写过一次绘图控件就碰得上。错的根源是三层坐标没有分清，拖动本身反而是对的。您已经读过[第五卷第 9 篇](/gui/05-stretchable-window/09-viewport-coordinates)里视口坐标的内容了，也写过上一篇围绕鼠标的缩放（那篇结尾的画布，咱们这回把 `scale_` 拨回 1.0、把 `offset_` 摆到横 100、纵 80 的地方再开始算），您学完这一篇之后，能把屏幕坐标、视口坐标和图像坐标这三层的换算写清楚，还能写出旋转之后依然跟手的拖动。行为笔者按 Qt 6.9.1 的源码与 doc.qt.io 当前的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 三层坐标各管一段

咱们这回的画布在上一篇的底子上加了 `rotation_`，正变换也多了一步：

```cpp
QTransform PaintCanvas::image_to_view() const
{
    QTransform transform;
    transform.translate(offset_.x(), offset_.y());
    transform.rotate(rotation_);
    transform.scale(scale_, scale_);
    return transform;
}
```

次序依然是右边的操作作用在点上，所以一个图像点走的是缩放、旋转、平移三程的路。三层坐标咱们一层一层认：屏幕坐标是整个屏幕的统一坐标，视口坐标的原点在控件的左上角，[上一篇第五卷第 9 篇](/gui/05-stretchable-window/09-viewport-coordinates)讲过视口的本分，咱们这里就不重讲了，图像坐标的原点则在底图的左上角。从屏幕走进控件用的是 `mapFromGlobal`，笔者查过 Qt 6.9.1 的 qwidget.cpp，第 12762 行起的文档写的就是“把全局屏幕坐标换算成控件坐标”，实现里做的正是逆变换的应用。咱们拿一个屏幕上的点跑一遍换算，起点是 `scale_` 等于 1.0、`offset_` 在横 100、纵 80 的地方，控件摆在屏幕横 100、纵 100 的地方：

```text
rotation 0                     screen=(400,300) viewport=(300,200) image=(200.0, 120.0)
```

咱们把控件摆在屏幕横 100、纵 100 的位置上，视口坐标因此是屏幕坐标减去了偏移的部分，图像坐标的答案呢，咱们拿逆变换从视口坐标换过来，三层的数字一路都对得上。

## 旋转改变的是回程的答案

咱们把 `rotation_` 设成 30 度再换算同一个屏幕点：

```text
rotation 30                    screen=(400,300) viewport=(300,200) image=(233.2, 3.9)
```

屏幕坐标和视口坐标的数字一动没动，因为这两层跟图像怎么转没有关系。变的是图像坐标的答案，因为回程的矩阵里多了旋转这一步。方向上还有个容易别扭的地方，文档在 QTransform 页写了：屏幕坐标系的 y 轴朝下，所以正的角度在控件上是顺时针转的，跟数学课上的逆时针正好相反。您要判断某个点转到了哪，拿逆变换算一遍的答案，比在脑子里的图形要靠谱得多。

## 拖动跟手的写法

咱们写的拖动数据结构很简单：按下时记下视口位置和当时的 `offset_`，移动时把视口里的位移加上去：

```cpp
void PaintCanvas::begin_drag(const QPointF& view_pos)
{
    dragging_ = true;
    press_pos_ = view_pos;
    press_offset_ = offset_;
}

void PaintCanvas::drag_to(const QPointF& view_pos)
{
    // 差值是视口坐标，直接加给视口里的平移量，转了角度也不影响跟手
    offset_ = press_offset_ + (view_pos - press_pos_);
    update();
}
```

跟手的理由就藏在这两行里，咱们一层一层地看：`offset_` 在正变换里是最后一程的平移，而且它住的是视口坐标系，跟旋转没有任何的关系，所以光标走多少，图像在屏幕上的落点就走多少。咱们在转了 30 度的画布上，您从刚才那个屏幕点按下，向右拖了 40、向上拖了 20。拖完之后光标跟着位移走到了新位置，输出的取值点就是拖动后的新光标位置：

```text
press image=(233.2, 3.9)  offset after drag=(140.0, 60.0)
image under cursor after drag=(233.2, 3.9)
```

咱们看这一轮的结果：`offset_` 原样吃进了横 40、纵负 20 的位移，光标下的图像点拖动前后都停在横 233.2、纵 3.9 的地方，它的位置一动没动，这就是跟手的含义。

## 转错了方向就不跟手

错的做法是把手上的位移当成图像坐标系里的量，把它转了角度再加回去。写法是这样的：按下时记下的 `press_offset_` 在横 100、纵 80 的地方，把横 40、纵负 20 的位移用负 30 度转一遍，得到了横 24.6、纵负 37.3 的新位移，咱们把它直接加给 `offset_`：

```cpp
const QPointF rotated = QTransform().rotate(-30.0).map(QPointF(40.0, -20.0));
canvas.set_offset(press_offset + rotated);   // (124.6, 42.7)
```

同一个光标位置上咱们算出来的图像点就成了：

```text
wrong-way image under cursor=(255.2, 11.2)
```

咱们再看光标下的点：它从横 233.2、纵 3.9 的地方挪到了横 255.2、纵 11.2 的地方，画面在屏幕上斜着跳了一格。判断该在哪层坐标里做加法的时候，咱们问一个问题就够了：这个量是用户在屏幕上比划出来的，还是图像自己的属性？拖动的位移是前者，所以它就该留在视口坐标里加。

> 配图待制作：笔者把旋转 30 度后的画布、一次拖动的起点与终点、两层坐标的差向量画在一张截图上（对照：视口坐标平移与转进图像坐标平移两种结果的差别）

## 官方文档参考

行为笔者以 Qt 6.9.1 的源码核对过，出处是 qwidget.cpp 第 12762 行起对 `mapFromGlobal` 的说明，文档层面笔者对照的是 doc.qt.io 的 Qt 6 页面，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QTransform](https://doc.qt.io/qt-6/qtransform.html)：rotate 的合成次序，以及 y 轴朝下带来的顺时针方向说明。
- [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)：`mapFromGlobal` 与 `mapToGlobal` 的接口。
