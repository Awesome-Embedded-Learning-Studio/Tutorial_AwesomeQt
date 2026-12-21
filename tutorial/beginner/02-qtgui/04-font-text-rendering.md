---
title: "QFont：字体、度量与把文字画准"
description: "您设的字体和真正用上的字体差在哪，y 坐标为什么是基线，行距怎么算出来，富文本交给谁。行为对照 Qt 6.9.1 源码。"
classes:
  - QFont
  - QFontMetrics
  - QPainter
  - QTextDocument
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QFont：字体、度量与把文字画准

QFont 描述的是您想用一套什么样的字体，族名、字号、粗细和斜体都记在它的身上，它自己是不装文字的。量文字的尺寸归 QFontMetrics，把文字画出来归 QPainter 的 `drawText()`，带格式混排的富文本归 QTextDocument，咱们一层一层把它们过完。

创建 QFont 您只要给它族名和字号，画的时候您把字体交给画笔就行了：

```cpp
#include <QFont>
#include <QPainter>

QFont font("Sans", 14);   // 族名 + 点字号
font.setBold(true);       // 加粗
painter.setFont(font);
painter.drawText(rect(), Qt::AlignCenter, "您好");
```

## y 是基线，文字的顶不在那儿

您写下 `drawText(10, 20, "标题")`，心里想的是文字贴着 y 等于 20 的位置，跑出来文字却比您想的低了一截，把 y 填成 0 的话，字就剩不下几个能看见的了。原因是 x 和 y 的版本把 y 当成了基线，也就是字母底边对齐的线（`qpainter.cpp:5455`），基线以下的下伸部分还得再占几个像素，您给 0 它就没地方待了。这个版本的函数也不处理换行符，字符串里的 `\n` 它当普通字符画不出来（`qpainter.cpp:5447–5449`）。

所以您给 y 的值要留出上升高度，常用写法是 y 加上度量里的 ascent：

```cpp
QFontMetrics fm(painter.font());
painter.drawText(10, y + fm.ascent(), "顶部对齐的一行");
```

多行和精确对齐的需求，交给下面的矩形版本，您就不用自己算基线了。

## 矩形里画字，对齐和换行交给标志

矩形版本的 `drawText(rect, flags, text)` 把定位这件事接了过去，您给一个矩形和一组对齐标志，文字落在哪里它替您算好了，加上了 `Qt::TextWordWrap` 之后，超出宽度的文字它自动折行（`qpainter.cpp:7167`）：

```cpp
painter.drawText(rect(), Qt::AlignCenter, "居中的一行");
painter.drawText(QRect(10, 40, 200, 60),
                 Qt::TextWordWrap | Qt::AlignTop, longText);
```

老代码里常见从返回值拿实际占用的矩形，Qt 6 里这么写是编译不过的，函数返回的是 void，您要的矩形得从参数里要。签名里的 `br` 参数您传一个 `QRect` 指针进去，它把文字实际围住的矩形填回来（`qpainter.h:367–370`、`qpainter.cpp:5701–5704`）：

```cpp
QRect used;
painter.drawText(QRect(10, 40, 200, 60),
                 Qt::TextWordWrap | Qt::AlignTop, longText, &used);
int nextY = used.bottom() + 10;   // 拿实际占用的底边接着排
```

矩形的空间装不下全部文字的时候，被折掉或者截掉的部分它不吭声，您要知道渲染完到底占了多高，就得靠 `used` 这样的回传值，或者下一节的度量函数。

## 行距是 leading 拼出来的，排版走 lineSpacing

您要自己一行一行排文字的话，度量就都在 QFontMetrics 里了，构造的时候给一个 QFont 就行了（`qfontmetrics.cpp:130`）。它的 `height()` 返回的是上升加下降的和（`qfontmetrics.cpp:294–298`），`lineSpacing()` 在这个和上又加了 leading，也就是两行之间推荐留出的一条缝（`qfontmetrics.cpp:322–327`）。逐行排版的时候 y 每次递增 `lineSpacing()` 就行，递增 `height()` 的话，行和行就贴得太近了：

```cpp
QFontMetrics fm(painter.font());
int y = 20;
for (const QString &line : lines) {
    painter.drawText(10, y + fm.ascent(), line);
    y += fm.lineSpacing();
}
```

单串文字的宽度您问 `horizontalAdvance()`（`qfontmetrics.cpp:502`），要的是围住文字的紧凑矩形就用 `boundingRect()`（`qfontmetrics.cpp:621–630`），前者是排版占的宽度，后者连标点悬挂的细节都算得比它细。Qt 5 老代码里的 `fm.width()` 在 Qt 6 里已经删掉了，`qfontmetrics.h` 里已经翻不到它了，都换成了 `horizontalAdvance()`。

## 字号用点还是用像素

QFont 的字号有两个设法，`setPointSize()` 给的是点，`setPixelSize()` 给的是像素。您设了其中一个，它就把另一个清成负的（`qfont.cpp:983–999`、`qfont.cpp:1047–1062`），在一个 QFont 上作数的只有后设的那个。Qt 自己的文档也说了，点字号有设备无关的效果（`qfont.cpp:482–484`），同样 14 点的字，普通屏和高分屏上物理大小是一样的。

所以您的界面要在不同密度的屏幕之间走，字号就交给 `setPointSize()` 好了。按像素对齐才有需求的时候，比如文字要和固定高度的图片凑在一格，您才用 `setPixelSize()`。

## 要的字体没有，替换是悄悄做的

您写了 `QFont("Helvetica", 14)`，机器上没有这个字体的话，画面上照样是有字的，字的样子却不是您要的那个。缺的族名 Qt 不报错，它沿着替代字体的链子找一个能用的顶上（`qfontdatabase.cpp:669–706`）。要知道真正用上的是哪一款，您就问 QFontInfo，它报的是实际生效的属性：

```cpp
QFont font("Helvetica", 14);
qDebug() << "请求的" << font.family()
         << "实际用的" << QFontInfo(font).family();
```

您的界面要跨平台长得一样的话，族名就用 Qt 的通用名，Sans、Serif 和 Monospace 交给各平台自己映射就行了，这比您指定一款商业字体要稳。

## 富文本交给 QTextDocument

纯文本 `drawText()` 一笔就画完了，一段里您要加粗、变色、混着不同字号的话，就归 QTextDocument 了。它认的是一个 HTML 子集，p、font、h1 一类的标签它都认（`qtexthtmlparser.cpp:373–391`），画出去用的是 `drawContents()`（`qtextdocument.cpp:697`）：

```cpp
QTextDocument doc;
doc.setHtml("<h2>标题</h2><p>正文，<b>加粗</b>的一段。</p>");
doc.setTextWidth(300);            // 定宽，超了它自己折行
painter.translate(10, 10);
doc.drawContents(&painter);
```

您要知道文档渲染完有多高，就问 `size()` 好了，它把答案交给底层的布局去算（`qtextdocument.cpp:876–879`），气泡和卡片的高度照着它来定就行了。它默认还带 4 像素的外边距（`qtextdocument_p.cpp:180`、`qtextdocument.cpp:765`），边距想自己控制的话，您写一句 `setDocumentMargin(0)` 就归零了。

您把内容不变的文档存成成员变量，别在 `paintEvent()` 里反复建了，内容变了才调 `setHtml()`，画的事件里只做 `drawContents()`，重绘密的时候这个差别是能看出来的。

## 跑一跑配套的工程

咱们跑入门示例，它一起开出了三个窗口，各有各的演示。您看到的头一个窗口叫“QFont 与 drawText 演示”，从上往下是一行加粗的标题，普通、加粗、斜体、带下划线的四行对比文字，三个虚线框里的同一句话分别靠左上、居中和右下，最下面是一个浅蓝底的框，里面放了一段自动折行的长句。您看到的第二个窗口叫“QFontMetrics 精确布局演示”，排的是一张文章卡片，大标题下画了一条和标题文字一样宽的蓝线，正文是按宽度逐行折出来的两段，窗口的底部还有一行灰字，标着几个度量函数的返回值，您机器上的字体不同，打出来的数字就不一样。您看到的第三个窗口叫“QTextDocument 富文本卡片”，是一张带阴影的白色圆角卡片，里面的标题、彩色文字和右下角的灰色小字都是 HTML 画出来的。

```bash
cmake -S src/examples/beginner/02-qtgui/04-font-text-rendering-beginner -B build/font-text-rendering-beginner
cmake --build build/font-text-rendering-beginner
./build/font-text-rendering-beginner/04-font-text-rendering-beginner
```

进阶示例开出的是“QTextDocument 富文本演示”的窗口，上面您看到的是编辑区和一排格式按钮，您选中一段文字，按 Bold、Italic 换它的粗细，按了颜色按钮给它换颜色，下面的状态栏实时报着当前的块数和字符数，数字跟着您敲进去的内容走。

```bash
cmake -S src/examples/advanced/02-qtgui/04-font-text-advanced -B build/font-text-advanced
cmake --build build/font-text-advanced
./build/font-text-advanced/04-font-text-advanced
```

## 另见

- [速查：QFont](/cheatsheet/02-qtgui/04-font-text-rendering)，属性设置、度量函数和富文本渲染的速查卡。
- [手册：QPainter](/beginner/02-qtgui/01-qpainter-basic)，paintEvent、画笔画刷和重绘时机。
- [教程：字体的基线、行高和实际字宽：QFont 与 QFontMetrics](/gui/04-type-color-order/06-qfont-and-font-metrics)，用控制台程序把度量一个个量出来。
- [教程：中英文混排、缺字与字体替换](/gui/04-type-color-order/07-mixed-scripts-and-fallback)，缺字怎样被悄悄补上。
- [教程：在图片上排多行文字：换行、省略和基线对齐](/gui/12-pixels-to-canvas/09-text-on-image-layout)，换行、省略和基线的换算。
- [教程：从插入点到跨段选区：QTextCursor 和文档结构](/gui/10-text-editing-and-search/02-textcursor-and-document)，富文本文档的编辑。
- [源码分析：QPainter 后端架构——引擎归属、分发双轨与 widget 绘制链](/expert/02-qtgui/01-qpainter-backend-expert)，绘制指令落到后端引擎的路径。
- [文档：QFont（Qt 6）](https://doc.qt.io/qt-6/qfont.html)，[QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)，[QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)，[QPainter](https://doc.qt.io/qt-6/qpainter.html)。
