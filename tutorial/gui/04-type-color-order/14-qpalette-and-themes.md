---
title: "给颜色分配用途：窗口调色板 QPalette 和系统主题"
description: "认识 QPalette 的颜色角色，学着按用途给一套深色主题配色，看看控件为什么自己就跟上了。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 14 节 · Qt 6.12.0
  variant: verified
---

# 给颜色分配用途：窗口调色板 QPalette 和系统主题

前几篇咱们算出来的颜色都是散装的：状态色一组、文字色一组、轮廓色一支。本篇咱们给它们安一个家：`QPalette`。它是 Qt 替每个控件准备的调色板，颜色在它这里是按用途存档的，窗口背景是窗口背景的角色，输入框底色是底色的角色，选中高亮是高亮的角色。您学完的时候，会把自己界面的颜色从散装的硬编码改成一套按用途组织的调色板，还会做出一套整体切换的深色主题。

## 颜色角色：按用途立户口

`QPalette` 里的每个颜色都登记在一个角色（role）名下，咱们常用的有这几位。`Window` 是窗口的通用底色，`WindowText` 是它上面的通用文字色。`Base` 是输入类控件的底色，输入框和列表的底子用它，通常是白或者浅色的，`Text` 则是配着 `Base` 用的文字色。`AlternateBase` 管的是视图交替行色的底色，第 3 篇的[《去掉表格里的线：共同区域、连续性与行列误读》](/gui/04-type-color-order/03-remove-the-grid-lines)开出的交替行色用的就是它，主题换了它就跟着换。`Button` 与 `ButtonText` 管按钮的底和字。`Highlight` 与 `HighlightedText` 管选中态的，列表里选中的那行就是它们的舞台。`PlaceholderText` 管输入框里的占位文字，`Link` 管着超链接的颜色。Qt 6.6 起还多了一支 `Accent`，它代表用户在桌面环境里选的强调色，没显式设置的时候默认跟 `Highlight` 相同。

调色板还分三个组：`Active` 是有键盘焦点的窗口用的，`Inactive` 是其余窗口用的，`Disabled` 则是被禁用的控件用的。多数样式下 `Active` 和 `Inactive` 是长得一样的，`Disabled` 会把颜色给洗淡了，控件一禁用整套颜色就自动换过去了，咱们自己一行代码都不用写。

角色列表和每个角色的含义，笔者对照过 Qt 文档的 [QPalette](https://doc.qt.io/qt-6/qpalette.html) 页（页面标注 Qt 6.12），本篇的代码在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 上编译运行过。

## 咱们把默认调色板打开看看

咱们做个观察。程序建一个带标签和输入框的小面板，把 `panel.palette()` 里各角色的当前值打印出来，末尾再替深色主题的高亮色算几笔对比度：

```cpp
#include <QApplication>
#include <QLabel>
#include <QPalette>
#include <QSpinBox>
#include <QVBoxLayout>
#include <QWidget>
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

static void dumpRole(const QPalette& pal, const char* tag, QPalette::ColorRole role)
{
    const QColor c = pal.color(QPalette::Active, role);
    std::printf("%-14s %s\n", tag, qUtf8Printable(c.name()));
}

static void dumpPalette(const QPalette& pal, const char* title)
{
    std::printf("-- %s\n", title);
    dumpRole(pal, "Window", QPalette::Window);
    dumpRole(pal, "WindowText", QPalette::WindowText);
    dumpRole(pal, "Base", QPalette::Base);
    dumpRole(pal, "Text", QPalette::Text);
    dumpRole(pal, "Button", QPalette::Button);
    dumpRole(pal, "ButtonText", QPalette::ButtonText);
    dumpRole(pal, "Highlight", QPalette::Highlight);
    dumpRole(pal, "HighlightedText", QPalette::HighlightedText);
    dumpRole(pal, "PlaceholderText", QPalette::PlaceholderText);
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget panel;
    auto* layout = new QVBoxLayout(&panel);
    auto* note = new QLabel(QStringLiteral("预览文字"), &panel);
    auto* spin = new QSpinBox(&panel);
    layout->addWidget(note);
    layout->addWidget(spin);

    dumpPalette(panel.palette(), "default palette");

    QColor windowDark("#1E1E1E");
    std::printf("-- highlight candidates vs Window #1E1E1E\n");
    std::printf("contrast(#0F4C81, Window) = %.2f:1\n",
                contrast(QColor("#0F4C81"), windowDark));
    std::printf("contrast(#1565C0, Window) = %.2f:1\n",
                contrast(QColor("#1565C0"), windowDark));
    std::printf("contrast(#64B5F6, Window) = %.2f:1\n",
                contrast(QColor("#64B5F6"), windowDark));
    std::printf("contrast(#1E1E1E, #64B5F6) = %.2f:1\n",
                contrast(QColor("#1E1E1E"), QColor("#64B5F6")));

    QPalette dark = panel.palette();
    dark.setColor(QPalette::Window, windowDark);
    dark.setColor(QPalette::WindowText, QColor("#E0E0E0"));
    dark.setColor(QPalette::Base, QColor("#262626"));
    dark.setColor(QPalette::Text, QColor("#E0E0E0"));
    dark.setColor(QPalette::Button, QColor("#333333"));
    dark.setColor(QPalette::ButtonText, QColor("#F0F0F0"));
    dark.setColor(QPalette::Highlight, QColor("#64B5F6"));
    dark.setColor(QPalette::HighlightedText, QColor("#1E1E1E"));
    dark.setColor(QPalette::PlaceholderText, QColor("#8A8A8A"));
    panel.setPalette(dark);
    app.setPalette(dark);
    panel.show();

    dumpPalette(panel.palette(), "dark palette");
    return 0;
}
```

笔者在自己的 Linux 机器上用 `QT_QPA_PLATFORM=offscreen` 跑了它，咱们看到这样的输出：

```text
-- default palette
Window         #efefef
WindowText     #000000
Base           #ffffff
Text           #000000
Button         #efefef
ButtonText     #000000
Highlight      #308cc6
HighlightedText #ffffff
PlaceholderText #000000
-- highlight candidates vs Window #1E1E1E
contrast(#0F4C81, Window) = 1.88:1
contrast(#1565C0, Window) = 2.90:1
contrast(#64B5F6, Window) = 7.53:1
contrast(#1E1E1E, #64B5F6) = 7.53:1
-- dark palette
Window         #1e1e1e
WindowText     #e0e0e0
Base           #262626
Text           #e0e0e0
Button         #333333
ButtonText     #f0f0f0
Highlight      #64b5f6
HighlightedText #1e1e1e
PlaceholderText #8a8a8a
```

默认的这组数值在您机器上未必跟笔者的一样，调色板的默认值跟着平台和样式走，这正好说明角色是对的、数值是环境给的。

## 深色主题：换一套角色值，不改控件代码

程序的后半段就是深色主题的全部：`setColor` 把各个角色换成咱们本篇挑选的一组颜色，`Window` 咱们用 `#1E1E1E`，文字色咱们用上 `#E0E0E0`，输入框的底换成 `#262626`。高亮的角色咱们没有随手挑，咱们照的是第 13 篇现算对比度的办法。深蓝 `#0F4C81` 对深底的 Window 只有 1.88:1，第 13 篇真算过的 `#1565C0` 当年是对白底算的，搬到深底上的对比度只有 2.90:1，两支的对比度都够不到 3:1 的线。咱们换成浅一档的 `#64B5F6`，它对 Window 有 7.53:1 的对比度，配上深色的 `HighlightedText`（对它也是 7.53:1）就两头都立得住了。这些数都是程序现算的，候选色的三行对比度就排在输出里。咱们给面板 `setPalette`，接着给整个的应用 `app.setPalette`，跑起来的时候，标签、输入框连同它们的底色全部跟上了，咱们没有改任何控件的任何一行绘制代码。

这就是按用途组织颜色的回报。假如咱们当初把颜色写死在 `setStyleSheet` 或者 `paintEvent` 的字面量里，今天换主题咱们就得满工程找色值了，颜色住在角色里的话，主题就是一份调色板的数据。回访一下第一卷搭的 `SettingsWindow`，它成员里的 `preview_label_` 和 `font_size_spin_` 都会自动吃应用调色板，咱们一行不用改。有特殊需要的控件才单独 `setPalette`，比如想让预览区的底色跟全局不同的时候，咱们只对那个控件单独 `setPalette`，其余的照旧跟系统走。

单独设色还有一层省事的语义藏在 `QPalette` 自己身上。文档给 `resolve` 函数的说明是：角色设过的以设置过的为准，没设过的角色从另一份调色板里拿。落到控件上的用法就是，您给一个控件单独设调色板的时候，只需要写您要改的那些角色，其余的角色继承下来，不用把整套角色抄一遍的。所以给预览区换一个米色的底，代码就两行就写完了：拷贝当前的调色板，设好 `Base` 的值再还给控件。

还有一个细节值得您留意：文档提醒部分样式（Windows 与 macOS 的原生风格）不完全走调色板绘图，同样的代码在不同平台上观感可能有差别。所以深浅两套主题的对比度，咱们还是按第 13 篇的办法拿数值验收，不能凭跑起来的感觉签字。

## 官方文档参考

角色定义笔者对照 Qt 文档核对过，程序是笔者在 Qt 6.12.0（Linux，offscreen）上实测过的。

- [Qt 文档 · QPalette](https://doc.qt.io/qt-6/qpalette.html)：颜色组、颜色角色与 `setColor`、`color` 的说明。
- [Qt 文档 · QColor](https://doc.qt.io/qt-6/qcolor.html)：`QColor` 的分量取值，咱们用它读角色里的颜色。
