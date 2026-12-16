---
title: "中英文混排、缺字与字体替换"
description: "做一个打印 inFont 的小实验，看字体合并怎样把缺字悄悄补上，NoFontMerging 怎样让缺字现形，再用 QFontDatabase 查一套字体支持哪些文字系统。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 中英文混排、缺字与字体替换

中文的界面里夹一行英文、夹一个希腊字母，是每天都在发生的事。您把字体设成了某个英文字体，中文字符它是没有的，屏幕上却照样显示出来了，这里头是 Qt 在替咱们换字体呢。这一篇您会做一个能打印 `inFont` 结果的小实验，亲眼看到缺字是怎样被悄悄补上的，也学会用 QFontDatabase 查字体支持哪些文字系统了。本篇的行为笔者以 [QFontDatabase](https://doc.qt.io/qt-6/qfontdatabase.html) 与 [QFont](https://doc.qt.io/qt-6/qfont.html) 的文档核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过，输出是笔者机器上的真实打印。

## 让缺字现形

笔者写了这样一个实验：咱们请求 Liberation Sans，问它这几个字符在不在它的字体里：

```cpp
QFont font(QStringLiteral("Liberation Sans"));
QFontMetrics fm(font);
printf("Liberation Sans, default merging:\n");
printf("  inFont('e') = %s, inFont(深) = %s\n",
       fm.inFont(QLatin1Char('e')) ? "true" : "false",
       fm.inFont(QChar(0x6DF1)) ? "true" : "false");

font.setStyleStrategy(QFont::NoFontMerging);
QFontMetrics no_merge(font);
printf("Liberation Sans, NoFontMerging:\n");
printf("  inFont('e') = %s, inFont(深) = %s\n",
       no_merge.inFont(QLatin1Char('e')) ? "true" : "false",
       no_merge.inFont(QChar(0x6DF1)) ? "true" : "false");
```

笔者跑出来的输出是这样的：

```text
Liberation Sans, default merging:
  inFont('e') = true, inFont(深) = true
Liberation Sans, NoFontMerging:
  inFont('e') = true, inFont(深) = false
```

输出里值得咱们停一停的，是深字的两个答案了。Liberation Sans 这套字体压根就没有汉字的字形，可默认情形下 `inFont` 却答了 true。原因出在 Qt 的字体合并里了：文档里写明，选中的字体缺某些字符时，Qt 会自动去找包含这些字符的回退字体，找来的字形跟主字体拼在一起渲染，查询度量时看到的就是拼完的结果，答案自然是真的。`QFont::NoFontMerging` 这个样式策略把合并关掉了，同一个深字立刻就答了 false，缺字这才现了形。

咱们从这里得到两条实用的判断。第一条：想知道某个字符显示出来靠的是哪套字体，`inFont` 在默认模式下给不了答案，您得关掉合并再问一次了。第二条：您在屏幕上见到的缺字通常不是空白，渲染时画出来的是一个空心的方框，文档里给它起的名字是“缺字方块”，您在客户的截图里见到方框，头一个反应就该是字体里缺字了。

## 查字体支持哪些文字系统

咱们要判断一套字体能不能扛下整个界面，QFontDatabase 给了正门。它按文字系统把字体整理好了，`writingSystems()` 报出全系统支持的语言清单，`families(QFontDatabase::SimplifiedChinese)` 只列出支持简体中文的字体家族。笔者加了两行打印：

```cpp
const int simplified = QFontDatabase::families(QFontDatabase::SimplifiedChinese).size();
printf("families(SimplifiedChinese) count = %d\n", simplified);
```

笔者跑这一段时打印的是：

```text
families(SimplifiedChinese) count = 16
```

16 个家族是支持简体中文的，笔者开发机上的中文字体并不算少了。您写安装文档或者做设备镜像的时候，这样一条查询就是现成的体检：部署目标上一查，支持目标语言的字体有几个，缺不缺一目了然。文档还在 QFontDatabase 页给 `addApplicationFallbackFontFamily` 标了 since 6.8 的版本号。您可以把应用自带的字体登记成某个文字的指定回退，跨平台想保持同一种替换结果时它就派上用场了。

> 配图待制作：笔者截取的缺字方框的截图（对照：默认合并下正常显示的“深”与关闭合并后的方框）

## 混排时咱们留心什么

混排本身不用咱们写代码，Qt 替您把每个字符派给了合适的字体。值得留意的是两头的观感。一头是字号的错觉，中文方块字跟西文小写字母同字号的时候，看起来高度是差不多的，可基线位置和字重各是各的，混在一行里排出来的时候，视觉上偶尔就有一高一低的感觉。差异是字体设计本身带来的，跟程序没有关系了。另一头是替换的不可控，回退字体是按文字系统和系统语言挑的，同一份程序在不同机器上替换到的字体可能不一样，字重和宽度都跟着变了。您在乎的话，就用上一段说的指定回退把替换定死，不在乎的话，交给默认的行为就好。

> 配图待制作：笔者截取的中英混排一行的截图（对照：默认替换的渲染与指定回退后的渲染）

## 官方文档参考

行为笔者以 [Qt 文档 · QFontDatabase](https://doc.qt.io/qt-6/qfontdatabase.html)（families 按文字系统过滤的说明）与 [Qt 文档 · QFont](https://doc.qt.io/qt-6/qfont.html)（字体合并与 NoFontMerging 的说明）核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QFontDatabase](https://doc.qt.io/qt-6/qfontdatabase.html)：families、writingSystems 与应用级回退字体。
- [Qt 文档 · QFont](https://doc.qt.io/qt-6/qfont.html)：字体匹配、缺字回退与 NoFontMerging。
- [Qt 文档 · QFontMetrics::inFont](https://doc.qt.io/qt-6/qfontmetrics.html#inFont)：查询字符是否在字体里。

缺字替换说完了，下一篇咱们回到数字：监视面板上的数值、单位和小数点该怎样排。
