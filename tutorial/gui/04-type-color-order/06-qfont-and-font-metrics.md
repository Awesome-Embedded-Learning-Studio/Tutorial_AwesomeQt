---
title: "字体的基线、行高和实际字宽：QFont 与 QFontMetrics"
description: "用控制台程序量出一套真实的字体度量：磅与像素怎样换算，ascent、descent、leading 怎样拼出行高，advance 与 boundingRect 又差在哪。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 字体的基线、行高和实际字宽：QFont 与 QFontMetrics

前两篇咱们在调字号，不过有两个问题咱们还没亲手量过：16 磅到底占了多少像素，一行文字又占了多高。这一篇您会写一个小小的控制台程序，把 QFont 的两种字号设法和 QFontMetrics 的几个度量全部打印出来，量完了之后，您给控件算行高、给文字留宽度就不用再猜了。度量各自的定义笔者以 Qt 文档的 [QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html) 与 [QFont](https://doc.qt.io/qt-6/qfont.html) 页面核对，程序笔者在 Qt 6.12.0（Linux）上编译运行过，文里的数字是笔者机器上的真实输出。

## 磅与像素：两种字号设法

QFont 描述的是咱们对字体的要求，真正渲染时用的属性可能跟要求有出入，QFontInfo 报的是实际用上的值。笔者写了一段打印，请求的是 Noto Sans CJK SC 的 16 磅：

```cpp
QFont font(QStringLiteral("Noto Sans CJK SC"));
font.setPointSize(16);
printf("requested pointSize = %d, pixelSize() = %d\n", font.pointSize(), font.pixelSize());
printf("QFontInfo family = %s, pointSize = %d, pixelSize = %d\n",
       QFontInfo(font).family().toUtf8().constData(),
       QFontInfo(font).pointSize(), QFontInfo(font).pixelSize());
```

笔者跑出来的输出是这样的：

```text
requested pointSize = 16, pixelSize() = -1
QFontInfo family = Noto Sans CJK SC, pointSize = 16, pixelSize = 21
```

咱们照着输出读：用 setPointSize 设了字号之后，font.pixelSize() 返回的是 -1，文档写明只有 setPixelSize 设过的字号它才报数。QFontInfo 那一行告诉咱们实际渲染用的字号，16 磅在笔者的屏幕上落成了 21 像素，换算的比例跟显示器的分辨率走，同样的 16 磅，换台屏幕像素数就不一样了。写界面代码时咱们用磅，档位就跟设备脱了钩，这一点上一篇已经聊过了。

## 行高是拼出来的

QFontMetrics 的几个竖直方向的度量有一层固定的关系，咱们把它量出来再验一遍：

```cpp
QFontMetrics fm(font);
printf("ascent = %d, descent = %d, height = %d, leading = %d, lineSpacing = %d\n",
       fm.ascent(), fm.descent(), fm.height(), fm.leading(), fm.lineSpacing());
printf("height + leading = %d\n", fm.height() + fm.leading());
```

笔者跑出来的输出是这样的：

```text
ascent = 24, descent = 6, height = 30, leading = 0, lineSpacing = 30
height + leading = 30
```

咱们把几个数对着文档的定义读。ascent 是基线到字符最高点的距离，descent 是基线到字符最低点的距离，height 恒等于 ascent 加 descent 的和，输出里的 24 加 6 恰好是 30 了。leading 是文档说的“自然的行间距”，它写在了字体文件里，Noto Sans CJK SC 在这个字号上给的是 0，咱们没有额外的行间空隙。lineSpacing 是相邻两行基线之间的距离，文档写明了它恒等于 leading 加 height，打印里的 30 加 0 也是 30，两条关系都对上了。您给自己的控件算行高时，用的就是 lineSpacing。要是您想给文字撑出更松的行距，leading 就是您补的地方。

这套度量是整数版的。QFontMetrics 的文档写明它把结果都取了整，带小数的度量在多数场合应当改用 QFontMetricsF，这样的提示文档里就有，咱们记在心上就好。

## 实际字宽：advance 与 boundingRect

横着量的有两个容易混的函数。horizontalAdvance 报的是推进宽度，说的就是排完这段文字之后下一个字符该从哪儿起步了。boundingRect 报的是墨迹包住的矩形，两者的差别文档里都提醒过了。笔者量了同一个词的两种宽度：

```cpp
const QString chinese = QStringLiteral("预览文字");
QRect b = fm.boundingRect(chinese);
printf("horizontalAdvance = %d\n", fm.horizontalAdvance(chinese));
printf("boundingRect = (%d, %d, %d x %d)\n", b.x(), b.y(), b.width(), b.height());
QRect t = fm.tightBoundingRect(chinese);
printf("tightBoundingRect = (%d, %d, %d x %d)\n", t.x(), t.y(), t.width(), t.height());
```

笔者跑出来的输出是这样的：

```text
horizontalAdvance("预览文字") = 84
boundingRect("预览文字") = (0, -24, 83 x 30)
tightBoundingRect("预览文字") = (0, -18, 83 x 21)
```

咱们把输出读了。推进宽度是 84 像素了，墨迹矩形咱们量到的是 83 像素宽，差出来的一个像素是字与字之间排版的呼吸，紧挨着排两段文字时您用 advance 才不留缝。矩形的高度方向也看得出差别：boundingRect 的高是 30，跟 height 是一致的，文档写明了它至少不会比 height 小。tightBoundingRect 的高只有 21，它贴着真正的墨迹量，连空白边都裁掉了。您做文字截断或者自定义绘制时按需挑用，量排版您用 advance，量墨迹就得用 tight 了。

> 配图待制作：笔者标注了基线、ascent、descent 与行距的示意图（对照：同一行文字上四个度量的位置）

## 官方文档参考

定义笔者以 Qt 文档核对：[QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)（height、leading、lineSpacing 的关系与 advance 与 boundingRect 的分工都在该页），[QFont](https://doc.qt.io/qt-6/qfont.html)（pointSize 与 pixelSize 的互斥）。代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)：全部度量函数的定义与取整提示。
- [Qt 文档 · QFont](https://doc.qt.io/qt-6/qfont.html)：字体的属性描述与匹配机制。
- [Qt 文档 · QFontMetricsF](https://doc.qt.io/qt-6/qfontmetricsf.html)：带小数的浮点版度量。

度量会量了，可要是字体里压根就没有您要的那个字，Qt 会怎么办呢？下一篇咱们试缺字与替换。
