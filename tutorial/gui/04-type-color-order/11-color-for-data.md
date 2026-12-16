---
title: "数据图的配色：类别、数值高低和偏离基准的方向"
description: "区分类别色、顺序色和发散色三种用途，亲手算一组顺序色阶和几对类别色的对比度，看看为什么现成方案比自己随手挑可靠。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 数据图的配色：类别、数值高低和偏离基准的方向

您在车间面板上画一张图的时候，颜色立刻就要回答三个不同的问题。这几条曲线分别是哪台设备的，这是类别的问题。哪个区域的温度高、哪个区域的温度低了，这是数值高低的问题。当前的读数比基准偏了多少，这是方向的问题。本篇咱们把三类问题对应的三种配色分开讲，亲手算一组顺序色阶和几对类别色的对比度，让您带着数值来判断自己手里的图配得行不行。

## 三种用途，三种配法

类别色（qualitative）用在数据彼此平级、没有大小关系的场合，比如四台设备的四条曲线，颜色之间的任务是互相分得开，咱们上一篇算过这类任务靠亮度差最可靠。顺序色（sequential）用在数据有高低之分的场合，低值的一端浅、高值的一端深（或者反过来调），颜色之间的任务是能读出大小。发散色（diverging）用在数据有基准、要读偏离方向的场合，基准附近用很浅的中性色，往两边的颜色则各用一种色相加深，它们的任务是方向和距离都读得出来。

用途混用是数据图常见的毛病：给有高低关系的数据配了一组五颜六色的类别色，读者就会去猜哪种颜色更大，而这个大小是咱们没打算表达的。用途要排在颜色的前头，这是本篇想让您带走的一句话。

## 亲手算一组顺序色阶

顺序色阶咱们用上一篇的 HSL 来造：色相和饱和度都不动，咱们只把亮度从很浅压到很深。程序还是上一篇那样的控制台工程，`CMakeLists.txt` 里只要 Qt6::Gui 就够了，`main.cpp` 咱们完整给出：

```cpp
#include <QColor>
#include <cstdio>
#include <cmath>
#include <algorithm>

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

int main()
{
    std::printf("sequential ramp (H=145, S=140, L=240..15 of 255):\n");
    int prevL = -1;
    QColor prev, first, last;
    for (int l : {240, 195, 150, 105, 60, 15}) {
        QColor c = QColor::fromHsl(145, 140, l);
        std::printf("  L=%3d  %-8s", l, qUtf8Printable(c.name()));
        if (prevL >= 0)
            std::printf("  vs L=%3d  %.2f:1\n", prevL, contrast(c, prev));
        else
            std::printf("\n");
        if (l == 240) first = c;
        last = c;
        prevL = l;
        prev = c;
    }
    std::printf("ends: %.2f:1\n", contrast(first, last));

    std::printf("categorical pairs:\n");
    QColor red("#E15759"), blue("#4E79A7"), green("#59A14F"), orange("#F28E2B");
    std::printf("  %-7s %-7s %.2f:1\n", "red",   "blue",   contrast(red, blue));
    std::printf("  %-7s %-7s %.2f:1\n", "red",   "green",  contrast(red, green));
    std::printf("  %-7s %-7s %.2f:1\n", "green", "orange", contrast(green, orange));
    std::printf("  %-7s %-7s %.2f:1\n", "blue",  "orange", contrast(blue, orange));

    std::printf("diverging (blue-gray-red on white):\n");
    QColor neg("#4E79A7"), zero("#E8E8E8"), pos("#E15759"), white("#FFFFFF");
    std::printf("  neg-zero  %.2f:1  zero-white %.2f:1  pos-zero %.2f:1\n",
                contrast(neg, zero), contrast(zero, white), contrast(pos, zero));
    return 0;
}
```

类别色的四个色值（红 `#E15759`、蓝 `#4E79A7`、绿 `#59A14F`、橙 `#F28E2B`）是咱们挑的一组示例配色，发散色的蓝灰红也是咱们随手搭的示例，两处都只当演算材料用的。笔者在 Qt 6.12.0 上编译运行了这个程序，咱们把输出贴在下面：

```text
sequential ramp (H=145, S=140, L=240..15 of 255):
  L=240  #e8f8ef 
  L=195  #a2e4be   vs L=240  1.33:1
  L=150  #5cd08c   vs L=195  1.32:1
  L=105  #2fa35f   vs L=150  1.66:1
  L= 60  #1b5d37   vs L=105  2.45:1
  L= 15  #07170e   vs L= 60  2.34:1
ends: 16.79:1
categorical pairs:
  red     blue    1.24:1
  red     green   1.16:1
  green   orange  1.31:1
  blue    orange  1.88:1
diverging (blue-gray-red on white):
  neg-zero  3.71:1  zero-white 1.23:1  pos-zero 3.00:1
```

## 咱们从这些数里读出什么

顺序色阶的相邻两级只有 1.3:1 上下，两端的差距却拉开到了 16.79:1。这个形状对读图的人来说是合适的：级与级之间本来就不要求过对比度门槛，门槛管的是文字和界面图形，读者判断一块色斑属于深的一头还是浅的一头，靠的是它在整条色带里的位置。咱们要警惕的是把级数加得太多，六级还是能读出大小顺序的，十五级挤在一起的话相邻两级就糊成一片了。几级合适要看您的数据和屏幕，咱们在这里把它写成观察，不当成定论来用的。

类别色的数字就难看得多了。红对绿的只有 1.16:1，红对蓝的也只有 1.24:1，四支颜色的亮度几乎挤在一起。这样的组合放在图上，靠的主要是色相在撑，而上一篇咱们引过 W3C 的判断：色觉缺陷的人群各色各样，只靠色相的区分是靠不住的。WCAG 1.4.1 条款还补了另一层要求，颜色不能是唯一的信息载体，所以类别色的旁边咱们还得配上图例、线型或者标注这些不依赖色觉的线索，下一篇咱们就把一张告警图推到灰度里看还剩下什么。

发散色的输出里，基准灰对白底的只有 1.23:1，这样的浅是咱们故意的：基准附近不该有存在感，偏离出去了颜色才登场。两翼与基准的对比度在 3:1 上下，方向感就立得住了。

## 现成方案什么时候用

自己造色阶适合咱们理解原理，正式出图的时候，笔者建议您用现成的色觉无障碍方案打底。Cynthia Brewer 做的 ColorBrewer 是制图领域流传很广的一套公开配色库，它的页面按顺序、发散、类别三种用途组织，还带着色盲友好的筛选开关，选好的方案能导出成 ASE、GIMP 调色板、CSS 或者 JS 数组，链接也放在文末了。方案是别人核对过的，不代表咱们可以不做数值检查，把选好的色值代进上一篇的程序里再算一遍的话，费不了几分钟，图和数值就都对得上了。

## 官方文档参考

本篇的三种配色用途与示例数值笔者在 Qt 6.12.0（Linux）上实测，配色方法的出处如下。

- [ColorBrewer](https://colorbrewer2.org/)：按用途组织的公开配色库，带色盲友好筛选。
- [WCAG 2.2 · 1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)：颜色不能是唯一信息载体的条款。
- [维基百科 · Color blindness](https://en.wikipedia.org/wiki/Color_blindness)：色觉缺陷的类型与混淆色对的背景知识。
