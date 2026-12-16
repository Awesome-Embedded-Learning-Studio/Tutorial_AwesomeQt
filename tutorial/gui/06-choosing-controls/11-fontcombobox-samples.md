---
title: "为字体选择提供可读的样张：QFontComboBox 和 QLabel"
description: "用 QFontComboBox 选字体，拿 QLabel 摆一段样张，看字体名的解析和样张尺寸与字体度量的关系。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 为字体选择提供可读的样张：QFontComboBox 和 QLabel

选字体的这一行控件，咱们要给用户的是“选完之前就知道长什么样”的底气。一列干巴巴的字体名摆在那里，用户看着名字是猜不出样子的，他得选一个换一个地试，试到第三回他就烦了。所以咱们这一篇把 QFontComboBox 和 QLabel 摆在一起，选了字体，样张就当场换给您看。您读完这一篇，就知道了怎么给设置窗口加一行字体选择，也知道了样张的尺寸该怎么跟字体度量搭上关系。示例代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 选字体拿的是 QFont

QFontComboBox 是 QComboBox 的孩子，它把系统里装的字体列成了清单，用户下拉一下就选中了。跟普通下拉框不一样的地方在信号上。咱们接的信号是 currentFontChanged，它带给咱们的是现成的 QFont，咱们不用再拿名字去构造，而 currentIndexChanged 在这里就不够用了。咱们在临时目录里建一个 font-samples 工程来看，`main.cpp` 贴在下面了：

```cpp
// 演示 QFontComboBox 与 QLabel 字体样张，顺带量两种字体的宽度差。
#include <cstdio>

#include <QApplication>
#include <QFontComboBox>
#include <QFontInfo>
#include <QFontMetrics>
#include <QLabel>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    auto* font_combo = new QFontComboBox(&window);
    auto* sample_label = new QLabel(&window);
    sample_label->setText(QStringLiteral("窗外下着雨，Library 0123"));
    sample_label->setWordWrap(true);

    QObject::connect(font_combo, &QFontComboBox::currentFontChanged, &window,
                     [sample_label](const QFont& font) {
        sample_label->setFont(font);
        QFontInfo info(font);
        std::fprintf(stderr, "currentFontChanged: requested=\"%s\", resolved=\"%s\"\n",
                     font.family().toUtf8().constData(),
                     info.family().toUtf8().constData());
    });

    font_combo->setCurrentFont(QFont(QStringLiteral("Noto Serif CJK SC")));
    std::fprintf(stderr, "combo count=%d, current=\"%s\"\n", font_combo->count(),
                 font_combo->currentFont().family().toUtf8().constData());

    const QFont chosen = font_combo->currentFont();
    const QFont fallback(QStringLiteral("Noto Sans Mono CJK SC"));
    QFontMetrics m_chosen(chosen);
    QFontMetrics m_fallback(fallback);
    const QString text = QStringLiteral("窗口 12 pt 阅读 0123456789");
    std::fprintf(stderr, "advance(chosen)  = %d\n", m_chosen.horizontalAdvance(text));
    std::fprintf(stderr, "advance(fallback)= %d\n", m_fallback.horizontalAdvance(text));
    return 0;
}
```

样张是一行 QLabel 摆出来的，文字咱们挑了中文夹英文带数字的“窗外下着雨，Library 0123”，阅读器预览里常见的几种字符都在里头了。笔者构建之后用 `QT_QPA_PLATFORM=offscreen` 跑了一遍，输出是这样的：

```text
currentFontChanged: requested="Noto Serif CJK SC", resolved="Noto Serif CJK SC"
combo count=544, current="Noto Serif CJK SC"
advance(chosen)  = 200
advance(fallback)= 208
```

字体清单的长度和这两笔宽度，都是笔者机器上的实测值，随机器上装了的字体而异，您拿到的会是别的数。第一行输出咱们要多说一句。requested 是咱们要的字体名，resolved 是 Qt 实际解析到的字体名，在笔者装了 Noto Serif CJK SC 的机器上，两者刚好是一致的，可是换到一台没装它的机器上，resolved 就会换成别的名字了。字体替换的来龙去脉第四卷《中英文混排、缺字与字体替换》讲过，咱们做设置窗口时值得把 QFontInfo 的结果也存进配置，用户下次打开窗口看到的，才是他当初真正用上的字体。

## 样张的尺寸跟度量挂钩

样张的字号和尺寸，咱们是不能拍脑袋定的，得看字体度量给的数。上面的代码里咱们顺手量了一笔，量的是同一段文字，衬线体量出来的宽度是 200 像素，等宽体量出来的是 208 像素，这个 8 像素的差也是笔者机器上的数。样张只有一行的场合，这样的差别无伤大雅，可是用户选中了一款更宽的字体时，样张要是被框挤住了，他就看不全了。所以咱们的做法是让 QLabel 自己定尺寸，再给样张留出伸缩的余地，第五卷《能伸缩的窗口》讲的伸缩规则在这里正好用上。样张的宽度，咱们要拿 QFontMetrics 的 horizontalAdvance 来量，行高要用它给的 height。量的办法咱们在第四卷练过了，那一篇讲的是字体的基线、行高和实际字宽，讲的就是 QFont 与 QFontMetrics。

样张的文字选什么也是讲究的。咱们建议您放一段本程序真实的文字，字号就用默认正文的字号，用户看到的样张和他选完之后看到的效果是一致的，这样的样张才有参考价值。样张要是用一句与程序无关的标语，用户选出来的感觉和他真正用的时候是两回事。

> 配图待制作：读者看到的字体下拉清单展开的样子（对照：只列字体名不配样张的普通下拉框）

## 官方文档参考

- [Qt 文档 · QFontComboBox](https://doc.qt.io/qt-6/qfontcombobox.html)：字体清单的来源与 currentFontChanged，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QFontInfo](https://doc.qt.io/qt-6/qfontinfo.html)：字体替换之后的真实字体。
- [Qt 文档 · QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)：horizontalAdvance 与 height 的量法。

- [字体的基线、行高和实际字宽：QFont 与 QFontMetrics](/gui/04-type-color-order/06-qfont-and-font-metrics)：字体度量的量法在那一篇里，本篇的样张尺寸靠它定。
- [中英文混排、缺字与字体替换](/gui/04-type-color-order/07-mixed-scripts-and-fallback)：字体名的解析与替换在那边讲过。
