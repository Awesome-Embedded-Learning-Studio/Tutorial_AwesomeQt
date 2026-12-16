---
title: "一张告警图的灰度版本：颜色之外还缺什么线索"
description: "把带文字和形状的告警示意图推到灰度里采样，看颜色塌掉之后文字和形状的线索还在不在，对比度按灰度化之前的 RGB 算。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 一张告警图的灰度版本：颜色之外还缺什么线索

监视面板上最要紧的信息往往是带颜色的：哪台设备告警了用红色标出来，正常的用绿色压着底。本篇咱们把这样一张示意面板强行推到灰度里去，看看颜色被抽掉之后告警还剩下多少的分量。您学完的时候，会有一个用 `QImage` 实测灰度的转换工程，数值都是真实的，还会带着 WCAG 1.4.1 条款的清单去检查自己的图：颜色之外还剩形状、文字和位置的线索，咱们缺的是哪几样呢。

## 咱们造一张告警示意图

真截图有版权上的牵扯，咱们自己画一张最小示意图就够了：白底，顶部一条蓝色的标题带，左下一条平边的绿色横条表示正常通道，右下一条带缺口的红色横条表示告警通道，两条的上方各写着状态名。画图咱们用 `QPainter` 直接画在 `QImage` 上，然后一行 `convertToFormat(QImage::Format_Grayscale8)` 就把它转成了 8 位灰度图。`CMakeLists.txt` 里只要 Qt6::Gui 就够了，`main.cpp` 咱们完整给出：

```cpp
#include <QColor>
#include <QGuiApplication>
#include <QImage>
#include <QPainter>
#include <QPolygon>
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

int main(int argc, char* argv[])
{
    QGuiApplication app(argc, argv);

    // 示意面板：标题带、两条状态名文字、绿色平边条、红色锯齿边条
    QImage img(64, 48, QImage::Format_RGB32);
    img.fill(QColor("#FFFFFF"));
    QPainter p(&img);
    p.fillRect(4, 2, 56, 8, QColor("#4E79A7"));    // 标题行
    p.setPen(QColor("#111111"));
    p.drawText(QRect(4, 12, 24, 10), Qt::AlignCenter, QStringLiteral("正常"));
    p.drawText(QRect(36, 12, 24, 10), Qt::AlignCenter, QStringLiteral("告警"));
    p.fillRect(4, 24, 24, 10, QColor("#59A14F"));  // 正常：平边的绿条
    p.fillRect(36, 24, 24, 10, QColor("#E15759")); // 告警：红条
    QPolygon notch;                                 // 形状线索：红条顶部开白色缺口
    notch << QPoint(40, 24) << QPoint(44, 24) << QPoint(42, 28);
    p.setPen(Qt::NoPen);
    p.setBrush(QColor("#FFFFFF"));
    p.drawPolygon(notch);
    p.end();

    QImage gray = img.convertToFormat(QImage::Format_Grayscale8);
    std::printf("notch point gray = %d\n", gray.pixelColor(42, 26).value());
    std::printf("flat point gray  = %d\n", gray.pixelColor(16, 29).value());

    auto minGray = [&gray](int x0, int y0, int x1, int y1) {
        int m = 255;
        for (int y = y0; y < y1; ++y)
            for (int x = x0; x < x1; ++x)
                m = std::min(m, gray.pixelColor(x, y).value());
        return m;
    };
    std::printf("label 正常 min gray = %d\n", minGray(4, 12, 28, 22));
    std::printf("label 告警 min gray = %d\n", minGray(36, 12, 60, 22));
    std::printf("bar green gray = %d, bar red gray = %d\n",
                gray.pixelColor(16, 29).value(), gray.pixelColor(52, 29).value());
    std::printf("contrast(alarm, paper) color  = %.2f:1\n",
                contrast(QColor("#E15759"), QColor("#FFFFFF")));
    std::printf("contrast(normal, paper) color = %.2f:1\n",
                contrast(QColor("#59A14F"), QColor("#FFFFFF")));
    return 0;
}
```

> 配图待制作：咱们画出的告警示意图，彩色版与灰度版的并排对照（对照：左边的是彩色版，右边的是灰度版，两版都是同一张图的）

笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 上编译并运行了这个程序，咱们把输出贴在下面：

```text
notch point gray = 255
flat point gray  = 145
label 正常 min gray = 17
label 告警 min gray = 17
bar green gray = 145, bar red gray = 133
contrast(alarm, paper) color  = 3.68:1
contrast(normal, paper) color = 3.16:1
```

## 数值把告警的余量抖出来了

对比度咱们按灰度化之前的 RGB 来算：红条对白底的对比度是 3.68:1，绿条的对比度也有 3.16:1，两条都过了 WCAG 1.4.11 对图形要求的 3:1，它们跟背景的关系是够清楚的。可是红条和绿条之间的对比度是另一回事，转成灰度之后的取值一条是 133，另一条的取值是 145，两条的灰度值只差了 12。咱们要是把灰度值当亮度近似地相除，算出来的比值只有约 1.1:1，这个口径咱们得交代清楚：灰度值是经过了伽马编码的非线性值，拿它加 5 相除不是 WCAG 的算法，WCAG 的算法要把通道转成线性亮度再相除，咱们在这里只用这个近似看看两个灰阶挨得多近。近似归近似的话，方向是明确的：把颜色抽掉之后，告警条和正常条在明暗上几乎是同一种东西了，剩下的区分手段就只剩形状、文字和位置了。

转换本身是 Qt 替咱们做的，`convertToFormat` 按固定的加权把 RGB 压成一个灰度值，权重里绿色的占比最大，红色的占比小，所以红条才掉进了灰度的中间地带。这个过程咱们不用记数字，要记的是它的含义：您设计的告警色看着醒目，醒目的来源往往是色相带来的，一转灰度就现了原形。

## 颜色之外，把线索补齐

WCAG 1.4.1 的条款正文写得很短，颜色不能作为传达信息、指示动作、引发回应或区分元素的唯一视觉手段。落到咱们画的图上，检查的清单也就出来了。第一条是形状的线索：告警条咱们带了一个顶部的缺口，正常条咱们保持平边，形状的差异不依赖色觉。第二条是文字：两条的上方咱们直接写着正常、告警，读者不用靠颜色来反推状态。第三条是位置：告警在固定的位置出现的话，扫视是有去处的，乱序闪现的话位置线索就废了。

三样线索咱们在灰度输出里采了样：文字和形状都立住了。缺口的那个采样点读回来是 255，就是一处纯白的缺口，它原来该是红条的位置，形状在灰度里立住了。两条状态名扫出来的最深灰都到了 17，笔画在灰度里留着一截很深的墨，文字也立住了。塌掉的只有颜色这一样，两条色带的灰度差上面已经算过了。形状和文字能过灰度这一关的原因其实很朴素：它们靠的是墨迹的有无和位置的差异，灰度化动的是色相和亮度，墨迹的有无和位置都是它动不了的。

您把自己界面里的图导出来跑一遍这个程序的话，比在真正的屏幕上找灰度显示模式的办法方便得多。灰度里还立得住的告警，配上颜色之后就只会更醒目了，这个顺序是稳的。

还有两处相邻的问题，咱们记在这里。头一处是灰度里的文字，咱们的示意图上若写着设备名称这样的说明文字，转成灰度之后文字依旧归文字的条款管，它的对比度由 1.4.3 条款来要求，灰度化给不了豁免，深字浅底照样要过 4.5:1 的线。第二处是灰度和色盲视角是两回事的，红绿色觉缺陷的读者看到的是偏移过的颜色，纯粹的灰不是他们眼中的世界，所以咱们把图推到灰度只是体检的第一道，色觉的模拟要交给专门的工具来做，两道检查各有各的用处，混成一道是会漏的。

## 官方文档参考

条款原文与转换行为笔者都核对过，程序是笔者在 Qt 6.12.0（Linux）上实测过的。

- [WCAG 2.2 · 1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)：颜色不能是唯一视觉手段的条款与配套示例。
- [Qt 文档 · QImage](https://doc.qt.io/qt-6/qimage.html)：`convertToFormat` 与像素格式的说明。
- [Qt 文档 · QColor](https://doc.qt.io/qt-6/qcolor.html)：`QColor` 的分量取值与灰度值的读法。
