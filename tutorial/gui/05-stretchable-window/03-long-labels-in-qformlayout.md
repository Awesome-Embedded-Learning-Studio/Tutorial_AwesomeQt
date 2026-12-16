---
title: "表单里的长标签：QFormLayout 的换行与对齐"
description: "把一句长中文标签塞进 `QFormLayout`，您会看见字段列被推远、窗口被撑宽，咱们用 rowWrapPolicy 和 fieldGrowthPolicy 三种取值的真实几何，把长标签和长译文的去处安排明白。"
current_status:
  title: 示例有试跑记录
  detail: 第 5 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 表单里的长标签：QFormLayout 的换行与对齐

阅读器设置窗口的字号一行是咱们亲手摆的，咱们挑的标签只有两个字符，摆起来也就顺了。可是表单这东西一旦接上了翻译，标签就不再由咱们做主了，德语的标签能是中文两倍长的，一行里摆不下的时候谁让谁，这个问题 `QFormLayout` 有一套现成的答案。咱们这一篇把它翻出来：您会看见长标签把字段列推到多远、窗口的最小宽被撑到多少，会调 `rowWrapPolicy` 让放不下的行折下去，也会用 `fieldGrowthPolicy` 决定字段往右变宽的时候谁有资格。本篇的片段笔者在 Qt 6.12.0（Linux）上编译运行过，几何是 `QT_QPA_PLATFORM=offscreen` 下的原始打印，默认值的说法笔者按 Qt 6.9.1 的源码核对过。

## 长标签挤进来的时候

`QFormLayout` 是表单专用的布局，它一行放一个标签和一个字段的，您 `addRow(标签, 字段)` 就完事了。咱们给它出一道难题，在三行设置里塞进一句很长的中文标签：

```cpp
auto* form = new QFormLayout(this);
form->setContentsMargins(24, 16, 24, 16);
form->addRow(QStringLiteral("字号"), new QSpinBox(this));
form->addRow(QStringLiteral("正文字体在窄窗口下的换行表现与阅读舒适度"), new QLineEdit(this));
form->addRow(QStringLiteral("页边距"), new QLineEdit(this));
```

什么都默认的时候，咱们把窗口压到窄处再打印：

```text
== DontWrapRows ==
-- 窗口宽 335 --
row 0: label  24x 26 at ( 24, 16) | field  41x 26 at (270, 16)
row 1: label 240x 25 at ( 24, 48) | field  41x 25 at (270, 48)
row 2: label  36x 25 at ( 24, 79) | field  41x 25 at (270, 79)
```

您看那句长标签，240 像素的宽度原样站着，它没有折行的意思。字段全被推到了 x=270，窗口的最小宽也跟着涨到了 335，咱们想压到 300 都压不进去。`QFormLayout` 默认的 `rowWrapPolicy` 是 `DontWrapRows`，标签与字段永远是并排的，行放不下的时候它不改行，它抬的是窗口的下限。翻译接进来之后标签只会更长的，这个下限就跟着翻译一路涨了，别的行被迫跟着一个 240 像素的标签列站着，短的“字号”右边空出了一大片，表单看着就散了。

## 让放不下的行折下去

咱们要改的政策叫 `rowWrapPolicy`，`WrapLongRows` 的意思是一行实在放不下的时候，字段折到标签的下一行去：

```cpp
form->setRowWrapPolicy(QFormLayout::WrapLongRows);
```

咱们把同样的窗口压到 300 宽：

```text
== WrapLongRows ==
-- 窗口宽 300 --
row 0: label  24x 26 at ( 24, 16) | field 210x 26 at ( 66, 16)
row 1: label 240x 18 at ( 24, 48) | field 210x 25 at ( 66, 72)
row 2: label  36x 25 at ( 24,103) | field 210x 25 at ( 66,103)
```

长标签的那一行折了，标签在 y=48 的位置占着一行，字段就落到了 y=72 的下一行。短的两行还并排站着，窗口的最小宽也回到了 300，翻译再长也只长它自己那一行了。哪一行该折是布局算出来的，咱们读了 Qt 6.9.1 的 `qformlayout.cpp`，折行的判定写在 `splitSideBySide` 的条件里：一个行对（标签加字段的最小宽）比可用宽度宽的时候，或者长标签本身就比公共的标签列还宽的时候，它就折下去了。折行是按行逐个判断的，所以短行保得住并排，长行就自己弯下去了，两种形态在一张表单里是可以共存的。

咱们还有一档更彻底的 `WrapAllRows`，每一行的字段都无条件落到标签下面：

```text
== WrapAllRows ==
-- 窗口宽 300 --
row 0: label  24x 18 at ( 24, 16) | field 252x 26 at ( 24, 40)
row 1: label 240x 18 at ( 24, 72) | field 252x 25 at ( 24, 96)
row 2: label  36x 18 at ( 24,127) | field 252x 25 at ( 24,151)
```

三行全成了两段式的，字段一行横贯了整个表单的宽度（252 像素）。您在标签长短悬殊、又想让每个字段都占满宽度的表单里用它，整张表单的形态是齐整的。这三档政策的取舍就一句话，咱们替您归纳了：`DontWrapRows` 守并排，`WrapLongRows` 只折放不下的行，`WrapAllRows` 是全折的。多语言的界面咱们建议您从 `WrapLongRows` 试起，中文短译文下它跟不折的样子没有区别，长译文来了它也不至于把窗口撑爆。

## 字段往右长的时候谁有资格

折行管的是竖着的安排，字段横着怎么变宽归 `fieldGrowthPolicy` 管。这个政策是三个取值的，打印里会出现它们的枚举数值，`ExpandingFieldsGrow` 的枚举值是 1，`AllNonFixedFieldsGrow` 的枚举值是 2。咱们把窗口拉到 500 宽，字号框跟正文字体输入框咱们让它们各占一行来做对照：

```text
== ExpandingFieldsGrow ==
-- policy=1, 窗口宽 500 --
row 0: field  41 x  26 at x= 78
row 1: field 398 x  25 at x= 78
== AllNonFixedFieldsGrow ==
-- policy=2, 窗口宽 500 --
row 0: field 398 x  26 at x= 78
row 1: field 398 x  25 at x= 78
```

两个政策的差别全在字号框身上。`ExpandingFieldsGrow` 只放行横向政策是可扩张的字段，`QSpinBox` 的横向政策不是可扩张的，它就守住了自己的 41 像素，多出来的空间全给了输入框。`AllNonFixedFieldsGrow` 放宽到一切允许变宽的字段，字号框也涨到了 398。您要问哪一个算默认值，这个答案跟着风格走的：文档写明默认值取决于界面风格，`fieldGrowthPolicy()` 在没有显式设置的时候去向风格的样式提示。咱们读了 `qformlayout.cpp` 里 `fieldGrowthPolicy()` 的实现，它查询的是 `SH_FormLayoutFieldGrowthPolicy`，本机风格下的实际默认值咱们打印出来是 2，对应的就是 `AllNonFixedFieldsGrow`，`qcommonstyle.cpp` 的 5332 行也是这么回答的。

对齐还有一件小事值得您顺手定掉。标签列默认是左对齐的，短标签右边留了白，字段列的起点由最长的标签定。您想改成右对齐的话，也就是让短标签贴着字段站了，一句 `setLabelAlignment(Qt::AlignRight | Qt::AlignVCenter)` 的事。两种排法没有对错的，右对齐是传统桌面表单的习惯，左对齐扫读起来是更省眼的，您照着整个应用的既有表单挑一致的做法就好。

## 官方文档参考

本篇对默认值与折行判定的断言，笔者核对的源码有两处，一处是本机 `qt_src/qt6.9.1/qtbase/src/widgets/kernel/qformlayout.cpp` 的 `fieldGrowthPolicy()`、`rowWrapPolicy()` 与 `splitSideBySide`，另一处是 `styles/qcommonstyle.cpp` 的 5329 到 5339 行。下列文档笔者都打开核对过：

- [Qt 文档 · `QFormLayout`](https://doc.qt.io/qt-6/qformlayout.html)：`rowWrapPolicy`、`fieldGrowthPolicy` 三个取值的官方说明，默认值随风格的原文也在这里。
- [Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html)：`QFormLayout` 在布局体系里的位置。

字段被推远了、被折行了，背后都是尺寸建议和政策在出力的。建议尺寸、最小尺寸和 `QSizePolicy` 这三样东西怎么一起决定一个控件能缩到多小，下一篇咱们把它们摆在一张桌上算清楚。
