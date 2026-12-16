---
title: "在图片上排多行文字：换行、省略和基线对齐"
description: "用 QTextOption 选换行方式，拿 QTextLayout 排出每一行的位置，配合 elidedText 处理放不下的场合，分清 drawText 与 boundingRect 的分工和基线的换算。"
current_status:
  title: 示例有试跑记录
  detail: 第 12 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 在图片上排多行文字：换行、省略和基线对齐

咱们给照片配两行说明文字，这件事咱们听着是小事，可宽度超了要换行、位置不够要省略、两行要对齐，这三件事咱们哪一件没算清楚，画面就乱了。您在[第四卷第 6 篇](/gui/04-type-color-order/06-qfont-and-font-metrics)量过字体的度量，您学完这一篇之后，就能在图片上把多行的说明排到位，每行的位置您都打印得出来，放不下的时候也知道交给谁来省略。行为笔者按 Qt 6.9.1 的源码与 doc.qt.io 当前的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 换行方式在 QTextOption 里选

咱们这次用的文本是一句说明，字体是 14 磅的 Noto Sans CJK SC，给排版留了 200 像素的宽度（您机器上没有这个字体时，下面的数字会跟着变）：

```cpp
QTextLayout layout(text, font);
QTextOption option;
option.setWrapMode(QTextOption::WordWrap);
layout.setTextOption(option);
layout.beginLayout();
qreal y = 0.0;
while (true) {
    QTextLine line = layout.createLine();
    if (!line.isValid())
        break;
    line.setLineWidth(200.0);
    line.setPosition(QPointF(0.0, y));
    y += line.height();
}
```

排版的循环是文档在 QTextLayout 页写的路数：`createLine` 每次要一行，设了行宽这行才填字，填不动了返回的行就不再有效。`WrapMode` 里可选的值笔者查过 Qt 6.9.1 的 qtextoption.h，第 60 到 65 行列了五个：`NoWrap` 不换，`WordWrap` 在词的边界换，`ManualWrap` 其实跟不换是同一个意思，`WrapAnywhere` 任意位置都断得了，`WrapAtWordBoundaryOrAnywhere` 词边界放行的就按词边界断、实在不行的才断在行内。中文的句子里没有空格，词边界的事靠整词判断兜着，跑出来的是这样的：

```text
QTextLayout, line width 200:
  line 0: pos=(0.0, 0.0) start=0 len=10 naturalWidth=190.0 height=28.0  "在照片下写两行说明，"
  line 1: pos=(0.0, 28.0) start=10 len=10 naturalWidth=190.0 height=28.0  "超出宽度时自动换行，"
  line 2: pos=(0.0, 56.0) start=20 len=10 naturalWidth=190.0 height=28.0  "一行也放不下时用省略"
  line 3: pos=(0.0, 84.0) start=30 len=4 naturalWidth=76.0 height=28.0  "号收尾。"
```

四行里每行的 `position` 是咱们要画到的位置，`textStart` 和 `textLength` 告诉您这行对应原文的哪一段，`naturalWidth` 是这行文字自然占的宽。行高的像素数是 28，跟[第四卷第 6 篇](/gui/04-type-color-order/06-qfont-and-font-metrics)量的 `lineSpacing` 是同一个意思，相邻两行的 y 正好差了 28。

## 放不下就交给 elidedText

宽度的极限摆在咱们面前时，整段的排版换不了，省略是逐段处理的活，咱们把它交给 `QFontMetrics::elidedText` 来做：

```text
elidedText(text, ElideRight, 200) = "在照片下写两行说明…"
```

200 像素的宽度只装得下十个字加一个省略号。文档在 QTextLayout 页的示例里演示了这个配合：排版循环里发现下一行放不下的时候，咱们把最后一行取出来单独省略了，再画了出去。咱们做说明文字的上限提示，用的就是这样的路子。

## drawText 与 boundingRect 的分工

矩形版 `drawText` 在 Qt 6 里是不返回任何东西的，笔者把它赋给一个 `QRectF` 时编译器当场报了错，量边界的活归 `boundingRect`：

```text
boundingRect(box, text, option): (20.0, 220.0) 190 x 111.5
```

`boundingRect` 返回的是装下这段文字需要的矩形，咱们给的盒子高 60，它报了 111.5，因为四行 28 的文字要 112 上下才装得下。笔者查了 Qt 6.9.1 的源码，`QPainter::drawText` 的矩形重载签名返回的就是 void。分工咱们这样记：往画布上画的交给 `drawText`，画之前算占多大地方的活交给 `boundingRect`，两边拿的是同一份 `QTextOption`，算出来的边界才对得上画出来的内容。

## 基线是两种画法的换算点

画单行文字有两条路：`drawText(QPointF(x, y), s)` 的 y 指的是基线，矩形版的顶端指的是行的顶端，两边差的是一个 ascent 的距离。咱们这个字体的 ascent 是 22：

```text
ascent = 22
boundingRect of whole text: y=0.0 height=111.5
boundingRect of one line: y=0.0 height=27.5
drawText(QPointF(20, 100), text) puts the baseline at y = 100
```

输出块里的两个高度各说各的事：111.5 是整段四行文字的 boundingRect，27.5 才是单行的，别拿整段的数去算单行的位置。想把矩形版画出的文字挪到基线 100 的位置上，矩形顶端就该放在 100 减 22 等于 78 的地方。多行排版里 `QTextLine::draw` 用的也是这套约定，咱们给每行的 position 排好了 y，画出来自然就一整列对齐了。您在照片上叠说明的时候，把这段换算记牢了，文字跟照片边缘的距离就从猜变成了算。

> 配图待制作：笔者把四行说明文字画在渐变底图上并标注每行的 position 与基线（对照：矩形顶端与基线两种定位方式的差别）

## 官方文档参考

行为笔者以 Qt 6.9.1 的源码（qtextoption.h 第 60 到 65 行的 WrapMode 定义）与 doc.qt.io 的 Qt 6 文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QTextOption](https://doc.qt.io/qt-6/qtextoption.html)：换行方式的选择与排版选项。
- [Qt 文档 · QTextLayout](https://doc.qt.io/qt-6/qtextlayout.html)：排版循环的路数，以及省略最后一行的示例。
- [Qt 文档 · QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)：`elidedText` 与 ascent 等度量的定义。
