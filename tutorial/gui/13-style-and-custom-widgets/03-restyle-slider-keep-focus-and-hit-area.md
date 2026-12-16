---
title: "给滑块换外观，别丢了焦点提示和可点击范围"
description: "咱们给 QSlider 的轨道和手柄换上 QSS，用像素差核对焦点提示的去向，用 hitTest 核对可点击范围画到了哪里。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 给滑块换外观，别丢了焦点提示和可点击范围

您给滑块换外观的动机多半和咱们一样：系统的手柄不够显眼，或者咱们的配色压不住底图。动手之前有两样东西容易被样式表顺手冲掉的，一样是键盘用户靠的焦点提示，另一样是鼠标用户靠的可点击范围。您已经读过上一篇的选择器和伪类，也在[想点搜索却点了旁边的清除按钮那篇](/gui/07-input-and-accessibility/08-icon-size-versus-hit-area)里见过命中范围和画出来的图能差多远。您读完这一篇，就能给 `QSlider` 的轨道和手柄换上自己的样子，同时说清焦点提示该补在哪一条规则里、可点击范围画到了哪里、没画到哪里。涉及样式行为的断言都以像素差和命中判定的输出为证，源码断言笔者查的是 Qt 6.9.1，代码由笔者在 Qt 6.12.0（Linux）上编译运行，平台用的是 offscreen。

## 换外观的规则本身不难写

给滑块定样子靠的是两条子控件规则，咱们用的是下面的两行：

```css
QSlider::groove:horizontal { height: 8px; background: #909090; }
QSlider::handle:horizontal { width: 18px; background: #ffffff; margin: -6px 0; }
```

轨道被压成了 8 像素的灰条，手柄是 18 像素宽的白块，`margin` 的负值让它上下各探出 6 像素。咱们沿控件的中线横向扫描截图，白色的范围是 100 到 117，加起来正好是咱们声明的 18 个像素，别的数一个都没有。到这里为止都是上一篇讲过的内容，真正的问题从焦点开始。

## fusion 的滑块原本就没有焦点提示

咱们拿同一根滑块做了失焦和聚焦的两次截图，逐像素地对比。结果是 0 个像素有差别，不带样式表的滑块也是同样的 0。您没有看错，咱们在 Qt 6.9.1 的源码里翻了样式这边：fusion 自己覆写了滑块的绘制段（`qfusionstyle.cpp` 第 2531 行附近的 `CC_Slider` 分支），里面没有画焦点矩形的路子，只有 `qwindowsstyle.cpp` 的第 1869 行附近写了实现。所以焦点提示在 fusion 的滑块上一直就没有出现过，样式表也没有把它弄丢了，它等着咱们自己补。同一段里还有一处要交代的：键盘聚焦时有一个换轨道轮廓色的分支（第 2542 行附近），只是默认调色板下咱们看不出差别来，您要是换了高亮调色板去复现，聚焦前后可能量出非零的像素差，那不是文章错了。

```text
plain slider focus diff pixels = 0
qss slider focus diff pixels = 0
```

补的办法是用伪类，可它的写法里有容易误判的地方。咱们试了四种写法，用的都是同一根滑块、同样的 Tab 置焦，逐像素对比聚焦前后的截图：

```css
/* 写法 A：查无此效 */
QSlider:focus::handle:horizontal { background: #d68f2f; }
/* 写法 B：生效，360 个像素变了颜色 */
QSlider::handle:horizontal:focus { background: #d68f2f; }
/* 写法 C：同样生效 */
QSlider::handle:focus { background: #d68f2f; }
/* 写法 D：整根滑块的底色都变，3272 个像素有差别，数随控件尺寸走 */
QSlider:focus { background: #202020; }
```

```text
rule A (QSlider:focus::handle)  diff = 0
rule B (QSlider::handle:focus)  diff = 360
rule C (::handle:focus, no orient) diff = 360
rule D (widget:focus)           diff = 3272
```

360 正是手柄 18 乘 20 的面积，把 `:focus` 写在 `::handle` 的后面，规则才落到了手柄的身上。差值的绝对数随滑块的尺寸走，咱们读的是有没有差别和差在哪个部件上。写在前面的时候，匹配引擎没有把手柄和焦点关联起来的话，规则就静默失效了，输出里连一条警告都没有给咱们。咱们建议您把焦点规则照写法 B 抄在子控件规则的旁边，聚焦的滑块换一档颜色，键盘用户的目光就有着落了。

## 键盘的路没有被样式表动过

外观换了，操作还在原来的地方。咱们给带焦点规则的滑块派了真实的按键事件：

```text
value before keys = 50
value after Left = 49
value after Right = 50
```

`QSlider` 的键盘接口归控件自己管，样式表碰不到它的骨架，方向键的单步移动和滚轮都照旧。这也正是滑块适合拿来讲外观替换的原因，您换皮换不到它的骨骼。屏幕阅读器的读数同样来自控件的值和范围，而不是来自像素。

## 画出来的手柄比点得中的手柄宽

可点击范围的核查要回到[第一篇里打印过的 `subControlRect`](/gui/13-style-and-custom-widgets/01-qstyle-adjustable-details)。咱们把换了样式的滑块的两个矩形摆在一起看：

```text
SC_SliderHandle = 102, 4, 15 x 15
white run on mid line = 100 .. 117
hitTest (99, 12) = other
hitTest (100, 12) = other
hitTest (102, 12) = handle
hitTest (117, 12) = other
```

眼睛看到的手柄是 100 到 117 的 18 个像素，命中判定认的还是 102 到 116 的基础矩形，两边各多出来的 2 像素点了不算在手柄的范围里。`QSlider::mousePressEvent` 拿命中判定的结果分派行为，落在手柄矩形之外的点击归了轨道，左键落在轨道上翻的就是一页，这个分工写在 Qt 6.9.1 的 `qslider.cpp` 的鼠标按下处理里，`SH_Slider_PageSetButtons` 挂的是左键。咱们从[清除按钮的那篇](/gui/07-input-and-accessibility/08-icon-size-versus-hit-area)带过来的经验在这里原样用上了：画出来的和点得中的是两套尺寸，`margin` 的负值只改画出来的那套。您想让命中范围跟着长大，就给手柄留出真正的空间，别只靠着负 margin 探出去的做法。

## 参考

- [Qt 文档 · QSlider](https://doc.qt.io/qt-6/qslider.html)：键盘接口的清单，Tab 接受焦点、方向键单步、滚轮的动作都在这一页。
- [Qt 文档 · Qt Style Sheets Reference](https://doc.qt.io/qt-6/stylesheet-reference.html)：QSlider 条目列出了 `::groove`、`::handle`、`::sub-page` 与 `::add-page` 各自的摆法。
