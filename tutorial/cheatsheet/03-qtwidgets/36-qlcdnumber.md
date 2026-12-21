---
title: "QLCDNumber 速查"
description: "QLCDNumber 怎么创建、怎么喂数、怎么切进制、怎么控位数和小数点、怎么探溢出，笔者按用法逐个讲。"
classes:
  - QLCDNumber
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QLCDNumber 速查

QLCDNumber 把数字画成七段数码管的样式，您在仪表盘和计时器上见得最多。笔者在本页按用法把它的 API 讲了一遍，开头讲的是创建和喂数，往后依次讲的是进制、位数、小数点和段样式的用法。它放不下数值时为什么不动画面、字符串路径为什么静默截断，笔者把这些机制都放在了手册页里，本页您只看怎么用。

## 创建，位数在构造里给

构造函数带了一个位数，您不给的话默认就是五位，显示就归父对象管了：

```cpp
#include <QLCDNumber>

auto *lcd = new QLCDNumber(6, this);   // 六个字符位
lcd->display(0);
```

位数您随时可以用 `setDigitCount()` 改，`digitCount()` 读回当前的值。它的范围是 0 到 99，超了会被压回边界，并给您一条警告。

## display() 喂数，三种重载

整数、浮点数和字符串各有一个对应的重载，您喂什么它就显示什么：

```cpp
lcd->display(42);          // 显示 42
lcd->display(12.34);       // 显示 12.34，受 digitCount 影响精度
lcd->display(QString("HELLO"));  // 显示字面字符
```

浮点数重载放不下的时候会降精度，字符串重载是原样显示的，但长度要您自己把关。显示大数以前您拿 `checkOverflow()` 探一下路，放不下的时候它就返回真，画面就不动了：

```cpp
if (!lcd->checkOverflow(value))
    lcd->display(value);
```

您用 `value()` 和 `intValue()` 读回的是最近一次喂进来的数值，`intValue()` 是四舍五入后的整数。

## setMode 切进制

四种进制有对应的枚举值，也各有便捷函数给您用：

```cpp
lcd->setMode(QLCDNumber::Hex);   // 255 显示成 FF
lcd->setBinMode();               // 等价于 setMode(Bin)
```

进制只改显示的格式，内部存的值不变，所以您切完再读 `value()` 还是原数。二进制是最费位数的，quint16 的二进制要十六位，您切过去以前记得把 `digitCount` 一起放大。

## setSmallDecimalPoint 小数点省一位

小数点默认占一个独立的字符位，您开了它之后，点号画进数字的缝隙里，字符位就给您省出一位：

```cpp
lcd->setDigitCount(5);
lcd->setSmallDecimalPoint(true);
lcd->display(12.34);       // 四个数字加一个缝里的点，放得下
```

代价是数字间距变宽了，单个数字画出来也小了一点。它救的是字符串路径和显示布局，浮点重载的溢出判定您别指望它。

## setSegmentStyle 改外观

三档样式各有对应的枚举值，您按深浅的风格挑：

```cpp
lcd->setSegmentStyle(QLCDNumber::Filled);   // 填充加明暗描边，默认
lcd->setSegmentStyle(QLCDNumber::Outline);  // 只描边不填充
lcd->setSegmentStyle(QLCDNumber::Flat);     // 只填充
```

样式表的 `color` 能改填充色，Outline 的描边色要您动调色板的 light 与 dark。默认的样式是 Filled。

## 常用函数速览

| 函数 | 作用 |
| --- | --- |
| `display(int/double/QString)` | 喂值显示，三种重载 |
| `setDigitCount(int)` | 设字符位数，0 到 99 |
| `checkOverflow(int/double)` | 预演一遍放不放得下 |
| `setMode(Mode)` | 切 Hex、Dec、Oct、Bin |
| `setSmallDecimalPoint(bool)` | 点号省位，间距变宽 |
| `setSegmentStyle(SegmentStyle)` | Outline、Filled、Flat |
| `value()` / `intValue()` | 读回内部值和四舍五入值 |
| `overflow()` 信号 | 数值路径放不下时发出，字符串路径不发 |

## 另见

- [手册：QLCDNumber](/beginner/03-qtwidgets/36-qlcdnumber)，溢出时画面停在旧内容、digitCount 反过来压精度、七段字形表的边界。
- [文档：QLCDNumber（Qt 6）](https://doc.qt.io/qt-6/qlcdnumber.html)。
