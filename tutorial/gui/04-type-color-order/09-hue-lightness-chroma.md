---
title: "从色相、明度和彩度配出一组能分辨的颜色"
description: "用 QColor::fromHsl 给列表行配出普通、悬停、选中三个状态色，再亲手算出它们之间的对比度，看看只靠色相差靠不靠得住。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 从色相、明度和彩度配出一组能分辨的颜色

您到这一篇为止已经会搭一个 Widgets 工程了，也知道任何颜色在程序里都是一个 `QColor` 对象的。本篇咱们不引入新的控件，专门把一件事做扎实：给列表行配出普通、悬停、选中三种状态的颜色，配完之后咱们亲手算一算，看看它们在屏幕上真的能被分开吗。学完的时候，您手里会有一个算对比度的小工具工程，还有一组带着真实数值的状态色，也就明白为什么换了颜色，不等于真的看得出来。

## HSL 是一组说话方便的坐标

`QColor` 平时咱们用十六进制来写，比如咱们写 `#d9e6f3` 这样的值，它说的其实是红绿蓝三个分量各有多少。直接在 RGB 上配一套状态色是很别扭的，因为像亮一点、灰一点这样的话，在 RGB 的三个数字上找不到直观的对应。HSL 就是为这类话准备的另一组坐标。色相（hue）回答的是这是哪种颜色，它在色环上是一个零到三百六十度的角度，咱们记三个锚点就够了：零度附近是红的，一百二十度附近是绿的，二百一十度附近是蓝的。饱和度（saturation）说的是颜色纯不纯：零就是灰的，调高了颜色也就浓了。亮度（lightness）回答的是亮还是暗，它的两头分别是纯白和纯黑。

`fromHsl` 和 `fromHslF` 就是按 HSL 建颜色的两个入口。这里有个细节笔者头一回用的时候确实没留意：`fromHsl` 的色相参数是零到三百五十九的整数，饱和度跟亮度是零到二百五十五的整数。想按零到一来想事的话，咱们改用 `fromHslF`，它的三个参数全是浮点数。读的方向也有对应的一组，`getHslF` 能把一个颜色的 HSL 坐标取出来。这些接口笔者都对照过 Qt 6.9.1 的文档，本篇的代码在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 上编译并运行过，输出也是照实贴在正文里的。

## 配一组状态色，然后咱们亲手算

咱们给一个照片列表的三种行背景配色。目标是蓝色系的：普通状态要很浅，悬停的那一档深一点，选中的那一档深到能放白字。程序很小的话，一个控制台工程就够了，`CMakeLists.txt` 里咱们用 `find_package(Qt6 REQUIRED COMPONENTS Gui)` 拿到 Qt6::Gui，`main.cpp` 咱们完整给出：

```cpp
#include <QColor>
#include <cstdio>
#include <cmath>
#include <algorithm>

// WCAG 的相对亮度：把每个通道转成线性值，再加权求和
static double channel(int c)
{
    double s = c / 255.0;
    return s <= 0.04045 ? s / 12.92 : std::pow((s + 0.055) / 1.055, 2.4);
}
static double luminance(const QColor& c)
{
    return 0.2126 * channel(c.red()) + 0.7152 * channel(c.green())
         + 0.0722 * channel(c.blue());
}
static double contrast(const QColor& a, const QColor& b)
{
    double l1 = luminance(a), l2 = luminance(b);
    if (l1 < l2) std::swap(l1, l2);
    return (l1 + 0.05) / (l2 + 0.05);
}
static void dump(const char* tag, const QColor& c)
{
    float h = 0, s = 0, l = 0, a = 0;
    c.getHslF(&h, &s, &l, &a);
    std::printf("%-9s %-8s HSL(%6.1f, %.2f, %.2f)\n", tag, qUtf8Printable(c.name()),
                static_cast<double>(h) * 360, static_cast<double>(s), static_cast<double>(l));
}

int main()
{
    QColor normal   = QColor::fromHsl(210, 128, 230);
    QColor hover    = QColor::fromHsl(210, 128, 205);
    QColor hueShift = QColor::fromHsl(150, 128, 230);
    QColor selected = QColor::fromHsl(210, 160, 120);

    dump("normal", normal);
    dump("hover", hover);
    dump("hueShift", hueShift);
    dump("selected", selected);

    std::printf("contrast(normal, hover)     = %.2f:1\n", contrast(normal, hover));
    std::printf("contrast(normal, hueShift)  = %.2f:1\n", contrast(normal, hueShift));
    std::printf("contrast(normal, selected)  = %.2f:1\n", contrast(normal, selected));
    std::printf("contrast(hover, selected)   = %.2f:1\n", contrast(hover, selected));
    std::printf("contrast(white, selected)   = %.2f:1\n", contrast(QColor(Qt::white), selected));
    return 0;
}
```

咱们看看四个颜色的安排：`normal` 和 `hover` 用了同一个色相同一个饱和度，亮度从二百三十降到了二百零五，模拟的是鼠标悬上去比底色深一点的样子。`hueShift` 是咱们请来的反面教员，它的色相从二百一十度挪到了一百五十度，也就是从蓝换到了青绿，亮度和饱和度是原样没动的，模拟的是换个颜色表示状态的做法。`selected` 把亮度压到了一百二十，饱和度略提了一点，模拟的是选中行的样子。对比度公式咱们沿用 W3C 的算法，咱们把每个通道转成线性值后加权求和，得到的就是相对亮度，再拿大的加零点零五除以小的加零点零五，它的来历咱们下一篇还要回来细讲。咱们编译运行之后，看到的输出是这样的：

```text
normal    #d9e6f3  HSL( 210.0, 0.50, 0.90)
hover     #b4cde6  HSL( 210.0, 0.50, 0.80)
hueShift  #d9f3e6  HSL( 150.0, 0.50, 0.90)
selected  #2d78c3  HSL( 210.0, 0.63, 0.47)
contrast(normal, hover)     = 1.29:1
contrast(normal, hueShift)  = 1.08:1
contrast(normal, selected)  = 3.61:1
contrast(hover, selected)   = 2.79:1
contrast(white, selected)   = 4.58:1
```

## 数值替咱们下了判断

最扎眼的是 `hueShift` 的结果。它的色相挪了六十度，人眼看着颜色确实换了，不过对比度只有 1.08:1，两个亮度几乎一样的颜色换了色相也拉不开明暗。悬停和普通之间 1.29:1 的差距也是同一个道理，亮度差的二十级换算成明暗差并不大，在屏幕上看着就是若有若无的。真正拉开距离的是 `selected`，它的亮度压到了一半以下，与普通状态的对比度就到了 3.61:1，白字放在它上面的话也有 4.58:1，恰好过了正文文字 4.5:1 的门槛（门槛的出处和含义，咱们下一篇细讲）。

所以咱们写到这里可以落下一句话了：状态要分得开的话，可靠的办法是拉开亮度，色相差咱们只拿它来辅助分辨。这也不是笔者一个人的口味问题。W3C 在对比度条款的说明里写得很明白，色觉缺陷的人群是各色各样的，靠色相去规定哪些颜色搭配起来稳妥是做不到的，所以对比度的算法刻意把色相排除在外，只看明暗（出处见文末的 WCAG 2.2 条款）。第 5 篇的[《标题、正文和次要信息要相差多大》](/gui/04-type-color-order/05-type-scale)说过层级要看得见，这样的要求落到颜色上，让层级看得见的手段就是亮度差。

## 把这些数值交回给界面

回头咱们把工程里的状态色整理一下：普通用 `#d9e6f3`，悬停的那档换成 `#b4cde6`，同时咱们在行的左侧加粗一道边框，用形状变化补上明暗差的不足，选中的底色就用 `#2d78c3` 配白字。您在下一篇会看到另一个有趣的现象，同一块灰色的色块放在不同的背景上，眼睛报出来的明暗和这里算出来的数值还会打架。按用途组织颜色的这套做法怎么落到 Qt 的控件体系里，等到第 14 篇的 `QPalette` 就有现成的容器了。

## 官方文档参考

本篇的颜色接口与程序行为笔者都对照过 Qt 6.9.1 文档，代码则是在 Qt 6.12.0（Linux）上编译并运行过的。

- [Qt 文档 · QColor](https://doc.qt.io/qt-6/qcolor.html)：`fromHsl`、`fromHslF` 与 `getHslF` 的参数范围和含义。
- [WCAG 2.2 · 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)：对比度算法与色觉缺陷多样、对比度不看色相的依据。
