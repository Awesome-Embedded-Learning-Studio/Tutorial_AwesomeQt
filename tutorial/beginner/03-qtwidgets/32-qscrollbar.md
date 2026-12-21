---
title: "QScrollBar：手柄长度、滚轮步数和被收起的空范围"
description: "滚动条的手柄多长是公式算的，窗口变宽之后 value 为什么悄悄变了，滚轮一格走多远，点槽翻页怎么连发，空范围时谁把滚动条收起来，样式表换了皮之后公式还在不在。行为对照 Qt 6.9.1 源码。"
classes:
  - QScrollBar
  - QAbstractSlider
  - QScrollArea
  - QAbstractScrollArea
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QScrollBar：手柄长度、滚轮步数和被收起的空范围

QScrollBar 就是您在窗口边上看到的那根滚动条，您拖一下，内容的可见部分就跟着挪了。QScrollArea 的内部装的就是一对它，大多数场合咱们把内容交给 QScrollArea 就够了，要自己绘制内容、自己决定偏移的时候，您才把它单独拿出来。它和 QSlider 是同一个基类 QAbstractSlider 底下的兄弟，`setRange`、`setValue`、`valueChanged` 都是您在基类里见过的那一套，分工在语义上是不一样的，滑条是让用户调一个值的，滚动条让用户控制内容滚到了哪里。

您创建它只要几行，把方向、范围和两个步长配好了，您再把 `valueChanged` 接上了，它就能驱动您的控件了：

```cpp
#include <QScrollBar>

auto *bar = new QScrollBar(Qt::Horizontal, this);
bar->setRange(0, contentWidth - viewportWidth); // max 是内容多出来的部分
bar->setPageStep(viewportWidth);                // 点槽翻一屏
bar->setSingleStep(30);                         // 滚轮一格走的量
connect(bar, &QScrollBar::valueChanged, canvas,
        &TimelineCanvas::setOffset);
```

您不给方向的话，构造出来的是竖的（qscrollbar.cpp:316），默认的范围是 0 到 99，出厂的 pageStep 和 singleStep 分别是 10 和 1，tracking 也是开着的（`qabstractslider.cpp:179–181`）。它的焦点策略出厂是 `NoFocus`（qscrollbar.cpp:357），您想拿键盘翻页，就得自己动手调 `setFocusPolicy()` 了。

## 手柄多长是公式算的，您设不了像素

您大概注意过，同一份文档在窗口缩窄了之后，手柄是跟着变长的。它的长度每个 style 都按同一个公式算，分子是可用长度乘上 pageStep 的积，分母是 range 加 pageStep 的和（`qcommonstyle.cpp:4112–4114`）。您把分子分母摆在一起看就明白了，手柄占槽的比例，等于一屏占整份文档的比例，一百行的文档一屏显示二十行，手柄就占整条槽的五分之一。

Qt 文档把这层关系写成了一个等式，document length 是 maximum 减去 minimum 的差，再加 pageStep 的和（`qscrollbar.cpp:110–112`），文档还配了例子，一百行的文档配二十行的视口，您把 max 设成 80，文档正好被切成了五页（`qscrollbar.cpp:100–103`）。所以您想让 range 表达内容多出来的部分，就把 max 设成内容尺寸减去视口尺寸的结果。文档同时提醒了您，范围超过了十万上下，现在的屏幕就拖不住手柄了（`qscrollbar.cpp:117–121`）。

咱们算出来的长度要过两道闸。头一道闸的下限叫 `PM_ScrollBarSliderMin`，算出来的长度比它小就抬到它（`qcommonstyle.cpp:4116–4118`），具体的数值各 style 自己定，通用样式给的是 `dpiScaled(9)`（`qcommonstyle.cpp:4536–4538`），Fusion 给的是 26（`qfusionstyle.cpp:2759–2761`）。同一个 if 里还有个并列的条件，range 超过了 INT_MAX 的一半也直接抬到下限，那是防乘法溢出的保险。上限是不能超过可用的长度，maximum 和 minimum 相等的情况下根本不进公式，手柄撑满了整条槽（`qcommonstyle.cpp:4121–4122`），空范围的滚动条画出来是实心的。

您嫌手柄太细想加宽的话，直接设像素是没有入口的。可行的路是把 pageStep 调大了，手柄就按比例变长了，代价是点槽翻页的步长跟着变大了，或者您用 QProxyStyle 重写 `pixelMetric()` 把下限抬高，只动下限而不动比例。

## 窗口一变宽，value 就被悄悄改了

您只调 `setRange()` 不管 value 的话，值就被悄悄改写了。`setValue()` 一进门就把传入值夹进了范围（`qabstractslider.cpp:496–501`），`setRange()` 改完了范围之后，它拿旧 value 重跑了一遍 `setValue()`，注释写的就是 re-bound（qabstractslider.cpp:217）。窗口变宽把 max 从 2000 压到了 1500，停在 1800 的值自己落到了 1500，valueChanged 跟着再发了一轮。内容缩到不超过视口时 max 归了零，值也跟着归了零，画面跳回了顶部。

您想让窗口变化之后看到的内容大体不挪，就把比例存了下来再恢复：

```cpp
double ratio = double(bar->value()) / qMax(1, bar->maximum());
bar->setRange(0, qMax(0, contentHeight - viewportHeight));
bar->setValue(int(ratio * bar->maximum()));
```

步长这边也有个值得您记的细节，`setSteps()` 对两个步长都取了绝对值再存（`qabstractslider.cpp:225–226`），负数是存不进去的，它不报错也不告警的，只是变正了。

## 滚轮一格走多远，三个数相乘再封顶

您在滚动条上滚一格滚轮，事件最后汇进了 `scrollByDelta()`（qabstractslider.cpp:669）。普通滚动的步数是三个数相乘的结果，拿 `QApplication::wheelScrollLines()` 乘上 delta 除以 120 的比例，再乘上 singleStep 的值（`qabstractslider.cpp:686–690`）。wheelScrollLines 的默认值是 3（`qplatformtheme.cpp:626–627`），singleStep 是 30 的滚动条，一格实际走了 90，一格并不等于一个 singleStep 的量，您配步长的时候要拿这个数去算。

除不尽的零头也不丢，它们攒在了 `offset_accumulated` 里等下一个事件（`qabstractslider.cpp:695–697`），触控板的轻拂能攒出一次滚动。单次滚动是有封顶的，步数夹在了正负 pageStep 之间（qabstractslider.cpp:698），一格滚不出一页多的量。您按住 Ctrl 或 Shift 再滚，步数就按整页算了（`qabstractslider.cpp:677–681`）。

咱们再看方向，有两处取反的地方，水平滚动条的 delta 进来就被翻了一次（qscrollbar.cpp:489），基类在水平方向也做了同样的事（`qabstractslider.cpp:674–675`）。还有个小的便利，垂直方向的滚轮也能滚水平的那根滚动条，前提是当时没有同时的水平滚动分量（`qscrollbar.cpp:479–483`），那是给触控板留的。

## 点槽翻一页按住连发，点哪跳哪要样式点头

您点中手柄两侧的空白，它就翻了一页，您按住不放它还连发。`mousePressEvent()` 一进门过了三道检查，那就是空范围、事件发生时还按着别的键、按下的不是左键的三种情况（`qscrollbar.cpp:537–542`），过了才问 style 点中了哪个子控件（qscrollbar.cpp:544）。空白区被翻译成了翻页的动作，走 pageStep 的加减（`qabstractslider.cpp:591–595`），首延给了 500 毫秒，之后的间隔是每 50 毫秒一发（`qscrollbar.cpp:569–582`）。

“点哪跳哪”的绝对跳转不是默认的行为。您在 `mousePressEvent()` 里确实能找到这个分支（`qscrollbar.cpp:558–568`），不过它要样式放行，左键要的是 `SH_ScrollBar_LeftClickAbsolutePosition`，中键要的是 `SH_ScrollBar_MiddleClickAbsolutePosition`，它们俩在通用样式里落进了返回 false 的那一组（`qcommonstyle.cpp:5424–5458`）。但是 Fusion 是个例外，它对中键这个 hint 返回了 1（`qfusionstyle.cpp:3389–3398`），在 Fusion 的桌面上中键点空白就是直接跳。

拖手柄维持的是抓取点，您按在手柄边缘拖，边缘就跟手了，这是按下时记下按点相对手柄的偏移、移动时减掉它再换算的结果。

## 空范围它不自己躲，收起它的是 QAbstractScrollArea

范围空了之后，独立使用的 QScrollBar 是不消失的，它对鼠标是装死的（qscrollbar.cpp:537–542 的头一道检查），画出来是撑满的手柄（`qcommonstyle.cpp:4121–4122`），控件还在原来的地方。您在 QScrollArea 里看到滚动条自动不见的时候，动手的是滚动区域的布局，`ScrollBarAsNeeded` 下的条件是 minimum 小于 maximum（`qabstractscrollarea.cpp:302–311`），不满足它就把滚动条的容器 `setVisible(false)` 收掉了（`qabstractscrollarea.cpp:407–408`）。

所以“滚动条一消失布局抖一下”，来路在滚动区域的策略上，style 只是照常把皮画上了。您自己搭布局用独立的滚动条，它是不会自己消失的，您想按内容量控制显隐的话，就得听 `rangeChanged` 自己处理了。

## 样式表换了皮，公式还是那套

QScrollBar 自己是一笔都不画的，`paintEvent()` 装好 option 就交给 `drawComplexControl()` 了（`qscrollbar.cpp:504–519`），皮是归 style 管的。样式表接管之后骨架是没有换的，groove 矩形按 QSS 的规则算，手柄长度在这个 groove 上重新跑了同款的公式与钳位。您写的 min-height，落点在钳位的下限上，`PM_ScrollBarSliderMin` 在 QSS 路径下直接取 handle 规则的 minimumSize（`qstylesheetstyle.cpp:5168–5175`），所以 min-height 就是给下限赋值：

```css
QScrollBar:vertical { width: 12px; }
QScrollBar::handle:vertical { min-height: 30px; }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0px; }
```

您想动公式本身的话，QSS 是够不着的，就得用 QProxyStyle 重写 `subControlRect()` 或者改 `pixelMetric()` 了。

## 跑一跑配套的工程

```bash
cmake -S src/examples/beginner/03-qtwidgets/32-qscrollbar-beginner -B build/32-qscrollbar-beginner
cmake --build build/32-qscrollbar-beginner
./build/32-qscrollbar-beginner/32-qscrollbar-beginner
```

窗口打开之后您看到的是一块自绘的时间轴画布，底下的一条横向滚动条管内容的左右偏移，右侧的一条竖向滚动条管缩放，它带了自己的样式表，手柄比原生窄了一圈，两端按钮被压成了零的高度。您拖底部的滚动条，画布就跟着平移了，状态栏里的偏移和视口数值实时地变，咱们在画布上直接滚滚轮也行，横向滚动条就跟着动了。右侧滚动条的值映射的是缩放倍率，您拖它，卡片的高矮和间距跟着变了，缩放变了之后底部滚动条的范围会重算一遍。

## 另见

- [速查：QScrollBar](/cheatsheet/03-qtwidgets/32-qscrollbar)，创建、范围步长和常用信号的速查卡。
- [手册：QScrollArea](/beginner/03-qtwidgets/44-qscrollarea)，滚动区域容器的用法。
- [手册：QAbstractScrollArea](/beginner/03-qtwidgets/14-qabstractscrollarea-base)，视口、滚动条和内容滚动的回调。
- [手册：QSlider](/beginner/03-qtwidgets/31-qslider)，同一个基类下的滑条。
- [教程：超出一屏的设置项：QScrollArea 与 QScrollBar 的分工](/gui/05-stretchable-window/08-scrollarea-versus-scrollbar)，什么时候用哪个。
- [文档：QScrollBar（Qt 6）](https://doc.qt.io/qt-6/qscrollbar.html)，[QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)，[QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html)。
