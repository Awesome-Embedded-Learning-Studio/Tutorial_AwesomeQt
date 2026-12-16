---
title: "让应用共用一套颜色角色、字号层级和间距尺度"
description: "咱们写 ThemeTokens 和两个翻译函数，把令牌变成调色板和样式表，应用到阅读器之后打印各角色的颜色值和几处间距来验收。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 让应用共用一套颜色角色、字号层级和间距尺度

上一版的阅读器改一个主色要动几处，笔者数过自己早期的工程，标签的底色写在样式表里，高亮写在另一处的文件里，字号又在第三处里等着咱们，改动散在了四个文件里。咱们今天把这个散法收掉：上一篇整理出来的令牌住进 `ThemeTokens` 这个结构体，再配上了两个翻译函数，其中的一个把令牌翻成 `QPalette`，另一个翻成样式表的文本。翻译完了，令牌应用到整个的应用上，阅读器的每个窗口也就跟着换装了。您看过第四卷第 14 篇的调色板角色，也写过带布局的窗口，手里的这些就是咱们的起点。等您读完，手里会有一套能编译能运行的令牌工程，还会拿打印出来的角色值给它验收过。

## 令牌住进结构体

字段就是上一篇命名表的那一列，咱们原文搬过来：

```cpp
/// @file    theme_tokens.h
/// @brief   一份按用途命名的设计令牌，和从令牌生成调色板、样式表的两个函数。
struct ThemeTokens {
    QColor window;            // 窗口通用底色
    QColor window_text;       // 窗口通用文字色
    QColor base;              // 输入类控件的底色
    QColor text;              // 配着 base 用的文字色
    QColor highlight;         // 选中高亮
    QColor highlighted_text;  // 选中高亮上的文字
    QColor disabled_text;     // 禁用控件的文字
    int base_size;            // 正文基准字号，单位 pt
    int spacing_unit;         // 间距基准，单位 px，其余间距取它的倍数
};

QPalette makePalette(const ThemeTokens& tokens);
QString makeStyleSheet(const ThemeTokens& tokens);
```

字段的类型值得您留意：颜色是 `QColor`，字号记的是磅，间距记的是像素。磅是跟着第四卷第 5 篇[《标题、正文和次要信息要相差多大》](/gui/04-type-color-order/05-type-scale)定档位时用的单位，它跟设备脱开了，咱们就把档位原样存成磅。

## 两个翻译函数

翻译到调色板的那个函数，咱们让它做的就是把令牌塞进第四卷第 14 篇讲过的角色里：

```cpp
QPalette makePalette(const ThemeTokens& tokens)
{
    QPalette palette;
    palette.setColor(QPalette::Window, tokens.window);
    palette.setColor(QPalette::WindowText, tokens.window_text);
    palette.setColor(QPalette::Base, tokens.base);
    palette.setColor(QPalette::Text, tokens.text);
    palette.setColor(QPalette::Highlight, tokens.highlight);
    palette.setColor(QPalette::HighlightedText, tokens.highlighted_text);
    palette.setColor(QPalette::Disabled, QPalette::Text, tokens.disabled_text);
    palette.setColor(QPalette::Disabled, QPalette::WindowText, tokens.disabled_text);
    palette.setColor(QPalette::Disabled, QPalette::ButtonText, tokens.disabled_text);
    return palette;
}
```

禁用的三个角色咱们单独设了 `disabled_text`，控件被禁用的时候，Qt 就换到 `Disabled` 组里的颜色，咱们一行控件代码都不用写。样式表的翻译更短一些，字号与内边距都是从令牌出发的，正文取的是 `base_size`，按钮的内边距取间距基准的倍数：

```cpp
QString makeStyleSheet(const ThemeTokens& tokens)
{
    return QStringLiteral(
                "QLabel { font-size: %1pt; }\n"
                "QPushButton { padding: %2px %3px; }\n")
        .arg(tokens.base_size)
        .arg(tokens.spacing_unit)
        .arg(tokens.spacing_unit * 2);
}
```

间距的倍数咱们在 C++ 侧也算了一处：布局的间隔直接用 `layout->setSpacing(tokens.spacing_unit)` 设进去，样式表管不到布局的事，所以两边要各翻译各的。

## 应用到阅读器

`main.cpp` 里咱们构造一份浅色主题的令牌，翻译完了就交给应用：

```cpp
ThemeTokens tokens;
tokens.window = QColor(QStringLiteral("#F3F3F1"));
tokens.window_text = QColor(QStringLiteral("#1A1A1A"));
tokens.base = QColor(QStringLiteral("#FFFFFF"));
tokens.text = QColor(QStringLiteral("#1A1A1A"));
tokens.highlight = QColor(QStringLiteral("#1E64C8"));
tokens.highlighted_text = QColor(QStringLiteral("#FFFFFF"));
tokens.disabled_text = QColor(QStringLiteral("#8A8A8A"));
tokens.base_size = 16;
tokens.spacing_unit = 8;

app.setStyleSheet(makeStyleSheet(tokens));
app.setPalette(makePalette(tokens));
```

咱们把令牌交给应用而不是单个控件，第八卷搭起来的 `reader-window` 里的每个控件都会自己来取色，咱们的窗口代码一行都不用改。验收咱们用打印的办法来做，画面在 offscreen 下是看不见的，可角色的值看得见：

```cpp
const QPalette pal = central_text->palette();
std::printf("Base    = %s\n", qUtf8Printable(pal.color(QPalette::Base).name()));
std::printf("Text    = %s\n", qUtf8Printable(pal.color(QPalette::Text).name()));
std::printf("Window  = %s\n", qUtf8Printable(pal.color(QPalette::Window).name()));
std::printf("Highlight = %s\n", qUtf8Printable(pal.color(QPalette::Highlight).name()));
std::printf("disabled Text = %s\n", qUtf8Printable(pal.color(QPalette::Disabled, QPalette::Text).name()));
std::printf("title font pointSize = %f\n", title->fontInfo().pointSizeF());
std::printf("title font pixelSize = %d\n", title->fontInfo().pixelSize());
std::printf("layout spacing = %d\n", layout->spacing());
std::printf("button sizeHint = %d x %d\n",
            ok_button->sizeHint().width(), ok_button->sizeHint().height());
```

窗口显示之后咱们再打印，样式表的字体是控件被 polish 的时候才落下去的，没显示过的控件读出来的还是旧的字号。打印用的窗口里，咱们摆了一个标题标签 `title`、一个正文编辑框 `central_text` 和一个确定按钮 `ok_button`，间距是设在布局 `layout` 上的。笔者在 Qt 6.12.0（Linux、offscreen）上跑了一段，输出是这样的：

```text
Base    = #ffffff
Text    = #1a1a1a
Window  = #f3f3f1
Highlight = #1e64c8
disabled Text = #8a8a8a
title font pointSize = 15.750000
title font pixelSize = 21
layout spacing = 8
button sizeHint = 58 x 36
```

角色的值和令牌一字不差，间距也落了一个基准，这两组是咱们写死的数据。字号那一行值得多说一句：令牌里存的是 16 磅，`fontInfo` 报出来的是 15.75 磅和 21 像素，因为样式表把磅换算成了像素再存，`QFontInfo` 又把像素折回了磅，两头一取整就差出了零点几磅，这个数字随机器的分辨率而异。16 磅跟的是第四卷第 5 篇里正文那一档的数。按钮的建议尺寸从默认的 26 像素高变成了 36，那是 8 像素的内边距垫出来的，读者按下去的手感明显宽了一圈。主题换成深色的时候，咱们只改令牌里的色值，翻译函数和窗口代码都原样地不动，这就是上一篇说的“名字不动，色值在名字底下换”。

深色主题的预演咱们当场就能做，令牌里的色值换成深底浅字的一组，翻译函数是一行都不用动的。底色咱们换成 `#1E1E1E`，文字换成了 `#E0E0E0`，高亮咱们选了 `#64B5F6`，对比度按第四卷第 13 篇的办法自己算：它对 `#1E1E1E` 的深底是 7.53:1，这个数是第四卷第 14 篇实测过的。其余的角色照着对调。换完之后咱们再跑一遍打印，各角色报出来的就是深色那组值，翻译函数对两套主题是一视同仁的。字号与间距在深浅两版里用的是同一组令牌值，字号要不要跟着主题变的问题，咱们把它留到[第 8 篇的真实窗口样张](/gui/14-design-system-and-motion/08-samples-in-real-windows)里再定，那里有放大字体的实验等着。令牌在浅色主题下立住了，可样张要放进换主题、放大字体、切换语言的真实窗口里才算过完验收，咱们在第 8 篇里就做这件事。角色映射笔者以 Qt 文档为准，程序是笔者在 Qt 6.12.0（Linux、offscreen）上编译运行过的。

## 官方文档参考

- [Qt 文档 · QPalette](https://doc.qt.io/qt-6/qpalette.html)：颜色组与颜色角色，`setColor` 的用法。
- [Qt 文档 · QStyleSheet](https://doc.qt.io/qt-6/stylesheet.html)：样式表支持的属性，`font-size` 与 `padding` 在其中。
