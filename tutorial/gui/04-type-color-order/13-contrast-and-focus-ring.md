---
title: "浅色和深色背景下的文字对比度与焦点轮廓"
description: "用程序算浅色和深色两套主题里的文字对比度，再按 WCAG 的 3:1 检查焦点轮廓，看看深色主题里哪些颜色要整套换掉。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 13 节 · Qt 6.12.0
  variant: verified
---

# 浅色和深色背景下的文字对比度与焦点轮廓

深色主题不是把颜色翻转一遍就完事的。笔者见过不止一个这样的界面：白天的时候看着清清楚楚，一切到深色的主题，次要的文字就糊掉了，键盘的焦点落在按钮上，轮廓也找不着了。本篇咱们把这些颜色代进程序里算一遍，浅色和深色两套主题咱们各算一组文字对比度，再把焦点轮廓放进 3:1 的判线里检查。您学完的时候，手里有一组带真实数值的深浅两主题颜色样例，还有一套检查焦点轮廓的具体做法。

## 文字对比度，两套主题各算一组

门槛咱们在上一篇提过一嘴，这里把数定清楚：WCAG 2.2 的 1.4.3 条款要求正文文字的对比度至少 4.5:1，大号的文字放宽到 3:1，指的是十八磅以上，或者十四磅以上的粗体，出处见文末的 W3C 条款页。算法就是前两篇用的那套相对亮度公式，咱们直接复用。程序还是咱们熟悉的控制台工程，`CMakeLists.txt` 里只要 Qt6::Gui 就够了，`main.cpp` 咱们完整给出：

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

static void pair(const char* fg, const char* bg, const QColor& f, const QColor& b)
{
    std::printf("contrast(%-11s on %-7s) = %.2f:1\n", fg, bg, contrast(f, b));
}

int main()
{
    pair("#1A1A1A", "#FFFFFF", QColor("#1A1A1A"), QColor("#FFFFFF"));
    pair("#555555", "#FFFFFF", QColor("#555555"), QColor("#FFFFFF"));
    pair("#9E9E9E", "#FFFFFF", QColor("#9E9E9E"), QColor("#FFFFFF"));
    pair("#E8E8E8", "#121212", QColor("#E8E8E8"), QColor("#121212"));
    pair("#6E6E6E", "#121212", QColor("#6E6E6E"), QColor("#121212"));
    pair("#1565C0", "#FFFFFF", QColor("#1565C0"), QColor("#FFFFFF"));
    pair("#FFD54F", "#121212", QColor("#FFD54F"), QColor("#121212"));
    pair("#FFD54F", "#FFFFFF", QColor("#FFD54F"), QColor("#FFFFFF"));
    return 0;
}
```

前五组是咱们为两套主题挑的示例文字色，后三组是焦点轮廓的候选色。笔者在 Qt 6.12.0 上编译运行了这个程序，咱们把输出贴在下面：

```text
contrast(#1A1A1A     on #FFFFFF) = 17.40:1
contrast(#555555     on #FFFFFF) = 7.46:1
contrast(#9E9E9E     on #FFFFFF) = 2.68:1
contrast(#E8E8E8     on #121212) = 15.29:1
contrast(#6E6E6E     on #121212) = 3.67:1
contrast(#1565C0     on #FFFFFF) = 5.75:1
contrast(#FFD54F     on #121212) = 13.28:1
contrast(#FFD54F     on #FFFFFF) = 1.41:1
```

## 数值告诉咱们深色主题要换什么

浅色的一组里，`#1A1A1A` 的正文有 17.40:1，`#555555` 的次要文字有 7.46:1，两笔都是过线过得很宽裕的。`#9E9E9E` 的浅灰次要文字就只有 2.68:1 了，连大号文字的 3:1 都不够，正文的位置更是不达标的，咱们上一篇提过浅底上的浅灰次要文字是重灾区，这里算是给了它一个实测的数。

深色一组里有意思的是 `#6E6E6E`：它在浅色主题里是够用不上场的颜色，放到 `#121212` 的深底上反而有 3.67:1，过了大号文字的线，正文的线还差着一截。所以深色主题的次要文字咱们从浅灰往上提到 `#E8E8E8` 这一档（15.29:1），中灰留作大号文字或者图形的用色，这是数值替咱们排出来的分工。

后三组是焦点轮廓的戏。黄色 `#FFD54F` 在深底上的对比度有 13.28:1，是深色主题里很好的轮廓色，同一支黄放到白底上的时候就只剩 1.41:1，轮廓直接隐身了。反过来浅色主题里咱们用蓝色 `#1565C0`，它对白底的对比度有 5.75:1，是立得住的。一支轮廓色往往只服务一种主题的，两套主题咱们各配一支，这样才是稳的。

## 焦点轮廓的检查办法

焦点轮廓不归文字的条款管，咱们要查的是 1.4.11 非文字对比度：图形和界面组件要表达的状态信息，与相邻颜色的对比度至少 3:1，焦点指示就是这一类里的。W3C 在条款的说明里把相邻颜色讲得很具体：轮廓画在控件外面的话，要对比的是控件外面的背景色，画在控件里面的话，要对比的是控件自己的底色，跨在内外两边的话，任意的一侧达标就可以。

咱们把这个检查落成三步。您把轮廓色和它外侧的背景色代进上面这个程序，比值不到 3:1 的就换色或者加粗。您再把焦点实际落在控件上截一张图，确认轮廓真的出现了，因为有些样式默认的焦点框在深色底上是接近隐形的。您最后用键盘把每个能聚焦的控件走一遍，只看鼠标点击是不够的，焦点轮廓服务的正是键盘用户。

第 14 篇的 `QPalette` 会给咱们一个现成的地方放这些颜色：文字的归文字的角色，高亮的归高亮的角色，主题切换的时候整体换一套就行。

还有两条边界咱们记下来。条款把未激活的界面组件排除在要求之外，置灰控件上的低对比文字不算违规，这一点查界面的时候能省掉不少误报。logo 里的文字也有豁免，可豁免的只是 logo 本身，界面里自己挑的低对比文字不在豁免之列。条款还提到特别细的字重会渲染得更淡，名义上达标的搭配实际会更差，所以同等对比度之下，咱们挑笔画粗一点的字体是占便宜的。

## 官方文档参考

门槛条款与相邻颜色的说明笔者都取自 W3C 条款原文，程序则是笔者在 Qt 6.12.0（Linux）上实测过的。

- [WCAG 2.2 · 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)：文字对比度 4.5:1 与大号文字 3:1 的门槛。
- [WCAG 2.2 · 1.4.11 Non-Text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)：图形与焦点指示的 3:1 要求，相邻颜色的判定。
- [Qt 文档 · QColor](https://doc.qt.io/qt-6/qcolor.html)：`QColor` 的分量取值。
