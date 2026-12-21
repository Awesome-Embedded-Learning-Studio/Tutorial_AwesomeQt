---
title: "QLCDNumber：溢出、位数和七段字形"
description: "溢出时画面为什么停在旧内容上，字符串路径为什么不来 overflow 信号，digitCount 怎么反过来压浮点精度，七段字形表里有哪些字符，段样式的默认值以哪边为准。行为对照 Qt 6.9.1 源码。"
classes:
  - QLCDNumber
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QLCDNumber：溢出、位数和七段字形

您在仪表盘、计时器和调试面板上见过的七段数码管样式，QLCDNumber 画的就是它。纯文本的读数归 QLabel 管，连续变化的进度归 QProgressBar 管，它管的是定长的数字位。

创建它您给一个位数和父对象，默认就是五位的十进制显示：

```cpp
#include <QLCDNumber>

auto *lcd = new QLCDNumber(6, this);   // 六个字符位
lcd->display(42);
connect(lcd, &QLCDNumber::overflow, this, &Panel::reportOverflow);
```

它的 API 不多，咱们用一个 `display()` 槽配 `setDigitCount` 和 `setMode` 就能撑起大半用法。放不下的时候它的反应和您预期的多半不一样，咱们下面几节顺着说。

## 溢出时画面停在旧内容上，value() 已经换了新值

您把一个位数装不下的值喂给 `display()`，屏幕不动了，程序也没有给您任何报错，来的只有 `overflow` 信号。原因在 `display(double)` 的实现顺序里，它把内部值排在溢出判断的前面（`qlcdnumber.cpp:502–512`）：

```cpp
d->val = num;                       // 内部值已经换成新值
QString s = double2string(d->val, d->base, d->ndigits, &of);
if (of)
    emit overflow();                // 溢出只发信号
else
    d->internalSetString(s);        // 放得下才更新画面
```

溢出的那一次 `internalSetString` 没被调，所以画面上挂的还是最近一次成功显示的内容，而 `value()` 读到的已经是塞不进去的新值了。`display(int)` 也是同款的结构（`qlcdnumber.cpp:539–549`）。您要是拿 `value()` 做联动，读到的数和屏幕上的数在溢出后就岔开了。

调位数的动作本身不会误报，文档写明了 `setDigitCount()` 从不触发这个信号（`qlcdnumber.cpp:108`）。您想在喂大数以前知道放不放得下，您用 `checkOverflow()` 探路就行，它把转换在内部预演了一遍，您只看返回的真假就行，画面是不会动的（`qlcdnumber.cpp:427–433`、`443–449`）：

```cpp
if (lcd->checkOverflow(newValue))
    qWarning() << "位数不够，要扩 digitCount";
else
    lcd->display(newValue);
```

## 字符串路径不查溢出，超长的字符被静默截断

`display(QString)` 这个重载从头到尾是不发 `overflow` 的，您喂超长的字符串进去也等不来任何信号。它转得动数字就把值存下了，转不动的就存 0（`qlcdnumber.cpp:565–574`），字符串本身交给内部的 `internalSetString` 处理。小数点模式关着的时候，超长的字符串被取了右端 `ndigits` 位补空格，头几位直接丢了（`qlcdnumber.cpp:685–689`）。开着的时候点号从字符流里剥出来记进了位图，数字槽装满了就停（`qlcdnumber.cpp:690–712`）。数值路径和字符串路径都是没有信号的，警告也是没有的，所以长度得您自己把关。

这里还有一处文档与实现的对不上：文档说这个重载无视 `mode()` 和 `smallDecimalPoint()`（`qlcdnumber.cpp:555–556`），咱们对下来，实际无视的只有 `mode()`，布局照样受小数点模式的影响，点号也照旧剥进了位图。

## digitCount 反过来决定浮点精度

`display(double)` 的字符串出自 `double2string`，格式化用的是 `%g`，精度参数是从 `ndigits` 起步的，字符串超长了就减一位重试（`qlcdnumber.cpp:180–190`）。所以 `digitCount` 不只管放得下几个字符，还决定了浮点数留几位有效数字。您拿 `display(12.34)` 配四位，五个字符是压不进去的，精度降到 `12.3` 才放得下来了，屏幕上就是 `12.3` 而不是报溢出。

四舍五入也把事情推得更远了。`-99.9` 配了四位会降成 `-100`，`%g` 随即改走了科学计数法，替换出来还是放不下的，判了溢。您看到数字看着放得下、实际却溢出的怪现象，多半出自这个降精度的循环。

小数点模式救不了浮点路径。它的省位只发生在 `internalSetString` 的字符串布局里，而溢出判定在 `double2string`，那边不知道小数点模式的存在，算的还是含小数点的总长（`qlcdnumber.cpp:169–193`）。您开了 `setSmallDecimalPoint(true)`，`display(12.34)` 需要的位数一位都没省下来。

负数的整数路径又是另一套嵌位的办法，咱们也看一下。`int2string` 取了绝对值再格式化，负号嵌进了右对齐的前导空格里（`qlcdnumber.cpp:112–165`），空格不够的话就把总长顶超了，最后照样是判溢的。所以负号要多占一位，机制是借的前导空格，跟格子的算术不相干。

## 七段字形表里有什么，认不出的字符去了哪

全部字形排在 `getSegments` 的表里，咱们数下来一共三十项（`qlcdnumber.cpp:197–281`）。表里列了数字和 A 到 F，也列了 h、H、L、o、P、r、u、U、Y 这些字母，还收了度数符号（字符串里写成单引号）、冒号和空格。表外的字符落到的是空表，画出来就是一个空的格子，W 和中文字符都是表外的。您想做 `HELLO` 这类字样的显示没问题，想做别的词就得对着表里的字形核对。

咱们再看小数点的画法。它对应的是段 7，模式开着时它画在两格之间的下方，关着时画在本格的底部中央（`qlcdnumber.cpp:946–950`）。开着的代价是整排格距变宽了，每格步进公式里的空隙从一格变两格（`qlcdnumber.cpp:745–750`），段长的上限跟着变小。所以它省下的是字符位，屏幕占的地方反倒更宽了。

## setMode 换制重显存值，intValue 和屏幕各算各的

`setMode` 的实现一共两行，换掉了进制，拿存的值重显一遍（`qlcdnumber.cpp:470–475`）。内部值是没有动的，所以您切到 Hex 再读 `value()`，报的还是原来的 255.0。进制切换是纯显示的事，跟内部值互不干扰的。

非十进制下的浮点数要过一道 int 域检查，检查过了就强转截断（`qlcdnumber.cpp:171–180`）。而 `intValue()` 的取整方式不同，它返回的是四舍五入（`qlcdnumber.cpp:527–531`）。您在 Hex 模式下喂 255.99，屏幕显示的是 `FF`，截断成了 255，`intValue()` 却报了 256，两处各算各的，联动代码里您别混用。

字符串喂进来的值走的又是另一套语义。您喂 `display(QString("0xFF"))`，转不动的时候就存 0，之后您一调 `setMode`，重显出来的就是 0，原来的字面画面被顶掉了。带前缀的十六进制想显示，得您自己拼好字符串再喂。

## 段样式两行赋值，默认值以代码为准

`setSegmentStyle` 的实现只有两行赋值，咱们直接看（`qlcdnumber.cpp:1142–1148`）：

```cpp
d->fill   = (s == Flat || s == Filled);
d->shadow = (s == Outline || s == Filled);
```

三档样式落成了两个位的组合，Outline 是只描边的，Filled 是填充加描边的，Flat 是只填充的。绘制时填充拿的是 foregroundRole 的颜色，描边拿的是调色板的 light 与 dark（`qlcdnumber.cpp:846–856`、`999`）。样式表的 `color` 改的就是 foregroundRole，所以深背景上想看清 Outline 的轮廓，您动的是调色板而不是样式表。

默认值有个文档与实现不一致的地方。无参构造委托了 `QLCDNumber(5, parent)`（`qlcdnumber.cpp:295–298`），`init()` 里设的是 Filled（`qlcdnumber.cpp:329`），文档却写的是 Outline（`qlcdnumber.cpp:288`）。6.9.1 里您 `new QLCDNumber` 出来的就是 Filled，咱们以代码为准。

尺寸方面 `sizeHint()` 给的是粗估的数，宽是按每格九像素乘位数再加十来算的，高是固定的二十三（`qlcdnumber.cpp:1164–1167`）。您要精确排版就得自己写一句 `setMinimumSize()`。

## 跑一跑配套的工程

入门示例给的是一扇综合演示的窗口，顶上一块 Flat 样式的八位 LCD。下面的分组框有三个，管整数滑块的进制切换，管浮点数的小数点开关，也管 QTimer 的计时器。您触发溢出的时候，窗口底部的标签会变红。

```bash
cmake -S src/examples/beginner/03-qtwidgets/36-qlcdnumber-beginner -B build/qlcdnumber-beginner
cmake --build build/qlcdnumber-beginner
./build/qlcdnumber-beginner/36-qlcdnumber-beginner
```

程序是窗口式的，终端里不会有输出给您看，您在窗口里操作就行。您把浮点数调大，或者把位数压小了再喂大数，底部标签就变红了，画面就停在了旧内容上，正好对着本页第一节的机制看。计时器启动了以后 LCD 就每秒走一格，冒号画成了上下两点。

进阶示例把三只 LCD 并排喂了同一个数值，您一眼就能看出 Outline、Filled、Flat 的外观差别。溢出区里位数和数值都做成了旋钮，进制区里切模式时下方的标签实时报内部值，切完模式值不变这件事您在那儿也能看到。

```bash
cmake -S src/examples/advanced/03-qtwidgets/36-qlcdnumber-advanced -B build/qlcdnumber-advanced
cmake --build build/qlcdnumber-advanced
./build/qlcdnumber-advanced/36-qlcdnumber-advanced
```

## 另见

- [速查：QLCDNumber](/cheatsheet/03-qtwidgets/36-qlcdnumber)，display、位数、进制和段样式的速查卡。
- [手册：QLabel](/beginner/03-qtwidgets/34-qlabel)，纯文本读数的显示。
- [手册：QFrame 基类](/beginner/03-qtwidgets/13-qframe-base)，QLCDNumber 的父类，边框外观归它管。
- [教程：读数失效时，QLCDNumber 和普通文本怎样提醒用户](/gui/06-choosing-controls/12-lcdnumber-versus-text)，位数不够时的降精度和失效提醒。
- [文档：QLCDNumber（Qt 6）](https://doc.qt.io/qt-6/qlcdnumber.html)，[QTimer](https://doc.qt.io/qt-6/qtimer.html)，[QFrame](https://doc.qt.io/qt-6/qframe.html)。
