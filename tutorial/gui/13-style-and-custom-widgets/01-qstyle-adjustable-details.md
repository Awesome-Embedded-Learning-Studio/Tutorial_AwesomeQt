---
title: "保留系统外观时，QStyle 还允许我们调整哪些细节"
description: "咱们打印几组像素度量、样式提示和子控件矩形，再用 QProxyStyle 改一个度量，看系统外观的哪些旋钮可以单独拧。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 保留系统外观时，QStyle 还允许我们调整哪些细节

您已经会用 CMake 建窗口、把控件摆进布局，也在第六卷里挑过一次现成的控件。这一篇咱们讨论的问题在不少应用里都出现过：整体外观交给系统的样式，而您想挪的只有一处细节，比如滑块厚一点、复选框的框大一点。您学完这一篇，就能说出像素度量和样式提示各管什么，能用 `subElementRect` 和 `subControlRect` 问出子元素的实际矩形，还能用 `QProxyStyle` 只改一个度量而不重写整套外观。涉及 Qt 行为的断言，笔者都按 Qt 6.9.1 的源码核对过，出处写在各自的位置，代码由笔者在 Qt 6.12.0（Linux）上编译运行，咱们选的运行平台是 offscreen。

## 像素度量是样式替控件定下的尺寸

`QStyle` 的 `pixelMetric` 返回整数像素值，布局的高度、图标的边距、焦点的留白都从这些值来。您把应用交给了系统样式，并不等于尺寸就全归控件自己决定了，样式的 `PM_` 一类度量，才是真正在幕后出数的角色。咱们写了一个探针程序，把几个常见的度量打印出来：

```cpp
const QStyle* style = QApplication::style();
std::printf("style name = %s\n", style->objectName().toUtf8().constData());
std::printf("PM_SliderThickness = %d\n", style->pixelMetric(QStyle::PM_SliderThickness));
std::printf("PM_SliderLength = %d\n", style->pixelMetric(QStyle::PM_SliderLength));
std::printf("PM_IndicatorWidth = %d\n", style->pixelMetric(QStyle::PM_IndicatorWidth));
std::printf("PM_IndicatorHeight = %d\n", style->pixelMetric(QStyle::PM_IndicatorHeight));
std::printf("PM_FocusFrameHMargin = %d\n", style->pixelMetric(QStyle::PM_FocusFrameHMargin));
std::printf("PM_ButtonMargin = %d\n", style->pixelMetric(QStyle::PM_ButtonMargin));
std::printf("PM_DefaultFrameWidth = %d\n", style->pixelMetric(QStyle::PM_DefaultFrameWidth));
```

```text
style name = fusion
PM_SliderThickness = 15
PM_SliderLength = 15
PM_IndicatorWidth = 14
PM_IndicatorHeight = 14
PM_FocusFrameHMargin = 2
PM_ButtonMargin = 6
PM_DefaultFrameWidth = 1
```

这是笔者机器上 fusion 样式给出的答案，您那边换了样式，数字多半就不一样了，下面凡是像素值都随机器而异。有意思的地方在于它们能被问到：布局在算建议尺寸的时候问的就是这些函数，您能问，就能在自己的样式里给出自己的答案。

## 样式提示连鼠标按键的行为都归它管

样式管的还有一类不是像素的约定。`QStyle::styleHint` 返回的是整数，咱们多数时候把它当成开关或者枚举来使用。咱们挑了一条特别能说明问题的：`SH_Slider_AbsoluteSetButtons`，它回答的是哪一个鼠标键按下去会让滑块直接跳到落点，而不是翻一页。探针把它打了出来：

```text
SH_Slider_AbsoluteSetButtons = 4
SH_Slider_SnapToValue = 1
SH_MessageBox_UseBorderForButtonSpacing = 0
```

4 正是 `Qt::MiddleButton` 的值。您按中键点在滑块上，滑块就跳到落点了，左键负责的才是翻页。这个约定可不是谁拍脑袋定的，笔者翻过 Qt 6.9.1 的源码，`qslider.cpp` 第 336 行的 `mousePressEvent` 里，控件拿样式提示去比对按下的键，比对上了就跳到落点，比对不上就改走翻页的路。fusion 挂在 SH_Slider_AbsoluteSetButtons 上的答案写在 `qcommonstyle.cpp` 第 5075 行，返回的确实是中键。您在这一篇看到的是一条双向的路：控件问样式，样式给出自己的回答，回答的内容您可以用自己的样式改写。

## 问出子控件和子元素的矩形

复杂控件不是一整块的木头，滑块里有自己的轨道和手柄，复选框里也是框和文字的搭配。样式把各部分的矩形交给两个函数，`subControlRect` 管复杂控件内部的子控件，`subElementRect` 管简单控件的子元素。您想知道“这一下点到的是不是手柄”，问的就是它们。咱们在探针里把两类矩形的答案都摆了出来：

```cpp
QStyleOptionSlider opt;
opt.initFrom(&slider);
opt.subControls = QStyle::SC_SliderGroove | QStyle::SC_SliderHandle;
opt.minimum = slider.minimum();
opt.maximum = slider.maximum();
opt.sliderPosition = slider.sliderPosition();
opt.sliderValue = slider.value();
opt.orientation = Qt::Horizontal;
const QRect groove = slider.style()->subControlRect(QStyle::CC_Slider, &opt,
                                                    QStyle::SC_SliderGroove, &slider);
const QRect handle = slider.style()->subControlRect(QStyle::CC_Slider, &opt,
                                                    QStyle::SC_SliderHandle, &slider);
```

```text
slider rect = 0, 0, 200 x 15
SC_SliderGroove = 0, 4, 200 x 7
SC_SliderHandle = 56, 0, 15 x 15
SE_CheckBoxIndicator = 0, 3, 14 x 14
SE_CheckBoxContents = 19, 0, 160 x 20
```

咱们把这组数读一遍：滑块的本体是 15 像素高，轨道 7 像素放在了中间，手柄是 15 像素见方的一小块，位置跟着当前的值走。复选框的数字也是同样的读法：指示框是 14 像素见方的正方形，文字从 19 像素的位置开始。这些矩形和 `PM_SliderThickness` 一类度量说的是同一件事的两面：度量给出尺寸，矩形函数把定好的尺寸放进坐标里。第三篇咱们会回到手柄这个矩形，那里它和可点击范围的关系要紧起来。

## QProxyStyle 改一个度量，别的都留下

要改的只有一处细节，用不着重写一整套的样式。`QProxyStyle` 包住现有的样式，覆写您关心的函数，其余的询问原样转给被包住的样式。咱们让它给 `PM_SliderThickness` 加 8 像素：

```cpp
class ThickerSliderStyle : public QProxyStyle
{
public:
    int pixelMetric(PixelMetric metric, const QStyleOption* option,
                    const QWidget* widget) const override
    {
        if (metric == PM_SliderThickness)
            return QProxyStyle::pixelMetric(metric, option, widget) + 8;
        return QProxyStyle::pixelMetric(metric, option, widget);
    }
};
```

```text
PM_SliderThickness plain = 15, proxy = 23
slider rect = 0, 0, 200 x 23
SC_SliderGroove = 0, 8, 200 x 7
SC_SliderHandle = 0, 0, 15 x 23
```

咱们把这次的输出和上一段对照着看。滑块的建议高度从 15 变成了 23，咱们把它按新的建议尺寸重新布局了一遍，控件的矩形才跟着变高，手柄也跟着长到了 23 像素，一个度量就这样牵动了整条链。轨道还是原来的 7 像素，这是 fusion 在自己手里另定的一个数，没有跟着改动的度量走。咱们把这一点原样记下来，您在别的样式上做同样的实验，轨道走不走度量要靠自己的打印确认。官方文档把代理样式称作生产应用里调整平台样式的推荐做法，文档里还有一条细节值得您记着：代理想只装在某一个控件上，别把它设成应用级的样式，按文档给出的写法给控件单独建一份再 `setStyle` 上去。

## 参考

- [Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html)：像素度量、样式提示和两套矩形函数的清单，枚举各自说明管什么。
- [Qt 文档 · QProxyStyle](https://doc.qt.io/qt-6/qproxystyle.html)：代理样式的推荐用法，以及按控件单独安装的写法。
- [Qt 文档 · Qt Style Sheets](https://doc.qt.io/qt-6/stylesheet.html)：样式表路线的入口，下一篇咱们从它接着走。
