---
title: "数值、单位和小数点在监视面板上的排列"
description: "量出比例字体和等宽字体里数值的真实宽度，看右对齐和小数位数怎样决定一列数能不能竖着对齐，单位又该放在哪里。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 数值、单位和小数点在监视面板上的排列

监视面板上最常见的一列东西是数字，您天天要看的电压、温度和转速都在这列里，一秒钟就刷新一次了。您有没有见过一刷新就整列乱跳的面板？这一篇咱们把数字的排法弄清楚：数值靠什么对齐，小数点为什么老是错位，您又该把单位放在哪里。咱们学完之后，您能用 QLabel 搭一块小面板，让一列数值刷新起来稳稳当当了。宽度数据笔者用一个量宽的小程序量了出来，代码笔者在 Qt 6.12.0（Linux）上编译运行过，数字是笔者机器上的真实输出。

## 一列数为什么对不齐

毛病咱们从量宽开始看。比例字体里的数字宽窄不一，咱们量一组数给您看：

```cpp
QFont proportional(QStringLiteral("Noto Sans"));
QFontMetrics pm(proportional);
printf("font = Noto Sans (proportional)\n");
for (const char* text : {"12.50", "9.25", "100.00"})
    printf("  horizontalAdvance(\"%s\") = %d\n", text, pm.horizontalAdvance(QLatin1String(text)));
printf("  advance of '1' = %d, advance of '.' = %d\n",
       pm.horizontalAdvance(QLatin1Char('1')), pm.horizontalAdvance(QLatin1Char('.')));
```

笔者量出来的输出是这样的：

```text
font = Noto Sans (proportional)
  horizontalAdvance("12.50") = 41
  horizontalAdvance("9.25") = 32
  horizontalAdvance("100.00") = 50
  advance of '1' = 9, advance of '.' = 4
```

咱们把数读了：字符 1 占了 9 像素，小数点只占了 4 像素，字符的宽窄就不一了。同样两位小数的两行，宽度却差了 9 像素，正好差出一个字符的宽度。左对齐的时候，这两行的小数点起点对得上。右对齐的时候，末位对上了，小数点却错开了一位。您把这组数竖着排进面板，刷新时每一位都在跳了，读起来费劲的就是它。

## 等宽字体怎样治它

治的办法咱们往两个方向走。头一个方向咱们换字体，选一套等宽的字体，或者用 QFont 的样式提示请字体匹配器往等宽的方向找：

```cpp
QFont mono(QStringLiteral("Monospace"));
mono.setStyleHint(QFont::Monospace);
QFontMetrics mm(mono);
printf("font = Monospace (QFont::Monospace hint)\n");
for (const char* text : {"12.50", "9.25", "100.00"})
    printf("  horizontalAdvance(\"%s\") = %d\n", text, mm.horizontalAdvance(QLatin1String(text)));
printf("  advance of '1' = %d, advance of '.' = %d\n",
       mm.horizontalAdvance(QLatin1Char('1')), mm.horizontalAdvance(QLatin1Char('.')));
```

笔者量出来的输出是这样的：

```text
font = Monospace (QFont::Monospace hint)
  horizontalAdvance("12.50") = 48
  horizontalAdvance("9.25") = 38
  horizontalAdvance("100.00") = 58
  advance of '1' = 10, advance of '.' = 10
```

第二组数咱们量出来是这样的：字符 1 和小数点都占了 10 像素，每个字符是一样宽的，同样两位小数的两行宽度就差了 10 像素，恰好就是一个整字符了。等宽之下您再右对齐，末位对齐了就等于每一位都对齐，小数点站成了一条竖线。要提醒您的是 setStyleHint 是个偏好，文档写明了 Monospace 对应的是 CSS 的通用等宽族，实际落到哪套字体就由系统挑了，它的间距观感跟您的主字体也可能不搭。

另一个方向留在原地换特性：不少正文字体本身带等宽数字的 OpenType 特性，开了之后数字各自等宽，字体还是原来的那套。QFont::setFeature 是 Qt 文档标了 since 6.7 的接口，它就能打开 OpenType 特性了，字体带不带这个特性得您自己查。两个方向您按界面的气质挑，监视面板咱们走等宽，正文报表用等宽数字的特性，多数场合就够用了。

## 右对齐与单位的位置

字体定了之后，排法上要您动手的是对齐和单位两件事。数值列咱们要右对齐，QLabel 一句话就够了：

```cpp
value_label->setAlignment(Qt::AlignRight | Qt::AlignVCenter);
```

右对齐的意思是个位站在同一条线上，数值增减时只有前面的位数在长，末尾是纹丝不动的，眼睛比大小就快了。小数位数咱们把它固定下来，统一留两位就一路统一到底了，别让少一位小数的数混进同一列，混了的话等宽字体也救不回小数点的对齐。

单位咱们不该让它跟着数值走。一列全是伏的话，单位写在表头或者列名里一次就够了，每个数值后面都缀上伏的话，列宽翻了一倍，跳动的字符还多出一串。道理跟第 3 篇去表格线是相通的，重复的信息散在每一行，读的负担就摊到每一行。第三卷《客厅里的相册和车间里的监视屏》给监视屏定过任务，第 16 篇还会清点一屏的信息量，数值怎么排是它们的地基。

> 配图待制作：读者看到的监视面板数值列的截图（对照：比例字体左对齐的跳动列与等宽字体右对齐的稳定列）

## 官方文档参考

行为笔者以 Qt 文档（[QFont](https://doc.qt.io/qt-6/qfont.html) 的 StyleHint 说明与 [QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html) 的 advance 说明）核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QFont](https://doc.qt.io/qt-6/qfont.html)：StyleHint 各取值的含义，setFeature 的版本与用法。
- [Qt 文档 · QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)：horizontalAdvance 的定义与量宽方法。

数值站稳了，本卷的文字部分就到了头，下一篇咱们开始碰颜色，咱们从色相、明度和彩度配起。
