---
title: "超出一屏的设置项：QScrollArea 与 QScrollBar 的分工"
description: "设置项多到一屏放不下时，把内容装进 QScrollArea 并让 widgetResizable 接管伸缩，弄清滚动条何时自动出现，也想清楚什么时候该回头重新组织页面。"
current_status:
  title: 示例有试跑记录
  detail: 第 5 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 超出一屏的设置项：QScrollArea 与 QScrollBar 的分工

您跟着前面几篇算过建议尺寸和伸缩系数，窗口里的每个控件该多大，咱们都有办法让布局自己算。而设置项一多，窗口的高度就不够用了，布局能算的只是每一行该多大，算不了这一屏装不装得下。等您学完，您能判断该把内容装进 `QScrollArea` 让用户滚着看，还是按第三卷的路子重新组织页面，连滚动条什么时候露面也归您管。行为笔者按 Qt 6.9.1 的文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 设置项多到一屏放不下

咱们给 `SettingsWindow` 加到十二项设置，窗口的大小定成 320 像素宽、300 像素高。`QVBoxLayout` 会老老实实地把每一行排出来，只是最底下的几行被窗口边框裁掉了。这样的窗口交出去，藏在底下的几项就丢了，用户甚至不会觉得少了东西，他只会以为自己看完了全部。

这个问题有两个方向的解法。一个是让窗口里的内容可以滚，`QScrollArea` 干的就是这个活。而另一个解法是回头问一句，十二项设置平铺在一页里的做法本来就值得怀疑，第三卷讲过两条重新组织的路，按任务和数据组织页面的思路写在[按任务还是按数据组织一屏](/gui/03-task-and-structure/09-organize-by-task-or-by-data)，拆成标签页、侧栏还是向导的取舍写在[标签页、侧栏还是向导](/gui/03-task-and-structure/10-tabs-sidebar-or-wizard)。滚动是把找东西的成本转移给用户，重组页面是把成本留给咱们自己，读者的窗口要长期用的话，咱们把重组做在前面往往更划算。不过解法得一项一项落地，这一篇咱们把滚动的路子走完。

## 把内容交给 QScrollArea

`QScrollArea` 是一个带滚动条的框，您把内容控件交给它，超出的部分用户拿滚轮就能看回来：

```cpp
content_ = new QWidget;
auto* form = new QFormLayout(content_);
for (int i = 1; i <= 12; ++i) {
    auto* spin = new QSpinBox;
    spin->setRange(0, 100);
    spin->setValue(i);
    form->addRow(QStringLiteral("设置项 %1").arg(i), spin);
}

scroll_ = new QScrollArea(this);
scroll_->setWidget(content_);
scroll_->setWidgetResizable(true);
```

有一个顺序上的讲究咱们得记着，Qt 文档在 `setWidget` 那一页写明了：内容的布局要装好之后再调 `setWidget`，晚装的话内容不显示。content_ 创建的时候没传 this，它的新父亲由 `setWidget` 安排，滚动区销毁的时候会一并销毁它。`widgetResizable` 这一行的作用下一节看，笔者把窗口跑起来，打印内容、视口和滚动条的状态：

```text
content size: QSize(304, 396) viewport size: QSize(304, 298)
h policy: 0 v policy: 0
vbar min/max/value: 0 98 0
hbar min/max/value: 0 0 0
```

内容的高是 396 像素，视口的高只有 298，差出来的 98 像素就是竖向滚动条的滚动范围。policy 打印出来的值是 0，对应的枚举是 `Qt::ScrollBarAsNeeded`，这是 Qt 文档写明的默认策略，滚动范围非零的时候滚动条出现，范围归零的时候它自己藏起来。咱们把窗口拉高到 600 像素再打印一遍：

```text
content size: QSize(318, 598) viewport size: QSize(318, 598)
vbar min/max/value: 0 0 0
```

内容的宽高变成 318 和 598，滚动范围归了零，竖向滚动条就不见了。您拖动窗口高度的时候能看到它说隐就隐、说现就现，这些都是 AsNeeded 自带的行为，咱们一行控制代码都没有写。

> 配图待制作：读者看到的同一设置窗口在 300 像素高与 600 像素高下的对照截图（对照：滚动条出现与消失两种状态）

## widgetResizable：内容跟着视口变宽

`setWidgetResizable` 的默认值是 false，Qt 文档写明了它，false 的意思是滚动区尊重内容控件自己的尺寸，true 的意思是滚动区主动调整内容的大小，能不滚的时候就不滚，多出来的空间也让内容拿走。咱们把 true 去掉再跑一遍：

```text
content size: QSize(125, 396) viewport size: QSize(304, 298)
hbar min/max/value: 0 0 0
```

内容的宽度停在 125 像素，这是表单自己报出来的建议宽度，视口的右侧多出一片空白。false 用在内容尺寸本身就带含义的场合，比如看一张照片的时候，放大缩小是用户的意思，滚动区替他决定就错了。设置表单这样的场合，内容的宽度没有独立的含义，跟着窗口走反而对，所以咱们把它设成 true。笔者认为表单类的窗口默认照 true 写，出了特例再改。

## 内容自己会变的时候

咱们这一篇的内容是固定的十二行，还有一类窗口的内容会动态增减，表单里的行数跟着数据走。内容变了，滚动区的建议尺寸跟着变不变，Qt 文档在 `QScrollArea` 页的 Size Hints and Layouts 一节写了要点，咱们装进滚动区的是普通 `QWidget` 的话，必要时咱们得给它 `setMinimumSize`，内容才能周全地显示出来。文档还给了另一条路，把内容布局的 `sizeConstraint` 设成 `QLayout::SetMinAndMaxSize`，布局的最小最大尺寸就会反过来约束内容控件，内容一有了变化，滚动区的大小也跟着一起更新。两条路都是文档写明的做法，笔者在自己的实验里用的是固定行数，动态增减的版本留给您拿真实的数据试。内容会长的窗口还有一层风险，新增的行把滚动范围撑大之后，用户正在看的区域会被顶走，这样的窗口咱们要考虑定期调滚动值，把用户停留的位置稳住。

## QScrollBar 什么时候自己上

滚动条的策略由 `Qt::ScrollBarPolicy` 这组枚举管，AsNeeded 之外的常驻和常关两个值，咱们要设的话一行就够：

```cpp
scroll_->setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOn);
```

常驻适合滚动条消失时布局会跳动的场合，滚动范围归零的时候视口也不变宽。多数窗口用默认的 AsNeeded 就够了，这一点咱们在打印里也看到了。至于 `QScrollBar` 单独出场的机会，其实比想象里少：凡是“一块内容控件加两条滚动条”的活，`QScrollArea` 已经全部替您承担了，您自己继承 `QAbstractScrollArea` 画整块画布的时候，内部用的还是这一对滚动条，Qt 文档在 `QAbstractScrollArea` 页写了继承它要做的事，管范围、管取值、按滚动条的值画内容。至于音量、进度这样的调节场景，内容控件的概念根本不存在，调节的活归 `QSlider` 管。

所以笔者的看法是明确的，成块的表单内容超长，咱们用 `QScrollArea` 加 `widgetResizable(true)`，整块自绘的内容超长，才轮到咱们继承 `QAbstractScrollArea`，至于把 `QScrollBar` 单独拿来当调节器用的情况，语义是对不上的，笔者不建议这么写。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html) 与 [Qt 文档 · QAbstractScrollArea](https://doc.qt.io/qt-6/qabstractscrollarea.html) 核对（两页笔者都打开过），代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html)：`setWidget` 的顺序讲究与 `widgetResizable` 的语义。
- [Qt 文档 · QAbstractScrollArea](https://doc.qt.io/qt-6/qabstractscrollarea.html)：视口的概念、滚动条策略的默认值与继承自绘的路线。

滚动范围是内容的尺寸减视口的尺寸，视口这个词下一篇咱们单独讲，把内容坐标和可见范围的换算弄明白。
