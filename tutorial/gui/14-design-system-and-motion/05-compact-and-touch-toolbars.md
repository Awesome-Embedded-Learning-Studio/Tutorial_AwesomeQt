---
title: "把常用工具排成紧凑版，给触摸操作保留宽松版"
description: "咱们用 QToolBar 排出紧凑和触摸两版工具栏，量下图标尺寸与按钮的最小尺寸，给两套排法各定一条切换的办法。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 把常用工具排成紧凑版，给触摸操作保留宽松版

工具栏上的图标按钮，给鼠标用的时候可以排得密，给手指用的时候就得留得宽，一套尺寸伺候两种输入方式是伺候不好的。咱们今天给阅读器的工具栏排两版：紧凑版接着桌面的习惯，宽松版照着触摸目标的下限来，两版的尺寸都打印出来量给大家看。您搭过第八卷的 `reader-window`，工具栏就是那时顺手加上去的。第七卷第 10 篇的[《触摸没有悬停，长按要另开一条路》](/gui/07-input-and-accessibility/10-touch-without-hover)把各家的触摸目标尺寸核对过，苹果的人机界面指南要求按钮的点击区至少 44×44 pt，Android 的建议是 48×48 dp，[WCAG 2.2 的目标尺寸下限](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)是 24×24 CSS 像素，更严的一档也是 44×44，咱们今天宽松版的数字就从这里取。等您读完，手里会有两版编译过的工具栏排法，还有一条输入方式切换时的改动清单。

## 紧凑版接着桌面的习惯

桌面上的工具栏走的是样式的默认值。融合样式给的 `PM_ToolBarIconSize` 是 24 像素，`PM_SmallIconSize` 记的是 16 像素，工具栏的图标比按钮内部的大一档，这个分工咱们在[第 1 篇的尺寸清单](/gui/14-design-system-and-motion/01-find-inconsistent-same-actions)里量过。紧凑版咱们把图标收到 16 像素，工具按钮就不加文字了，排出来是一条窄窄的带子：

```cpp
#include <QApplication>
#include <QIcon>
#include <QMainWindow>
#include <QStyle>
#include <QToolBar>
#include <QToolButton>
#include <cstdio>

static QToolButton* makeButton(const QString& text, QStyle::StandardPixmap icon,
                               QToolBar* parent)
{
    auto* b = new QToolButton(parent);
    b->setIcon(parent->style()->standardIcon(icon));
    b->setText(text);
    b->setToolButtonStyle(Qt::ToolButtonIconOnly);
    parent->addWidget(b);
    return b;
}

static void dump(const char* tag, const QToolButton* b)
{
    const QSize hint = b->sizeHint();
    const QSize minimum = b->minimumSize();
    std::printf("%-8s button sizeHint = %d x %d, minimumSize = %d x %d\n",
                tag, hint.width(), hint.height(), minimum.width(), minimum.height());
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    QMainWindow main_window;

    const QStyle* style = QApplication::style();
    std::printf("PM_ToolBarIconSize = %d, PM_SmallIconSize = %d, PM_LargeIconSize = %d\n",
                style->pixelMetric(QStyle::PM_ToolBarIconSize),
                style->pixelMetric(QStyle::PM_SmallIconSize),
                style->pixelMetric(QStyle::PM_LargeIconSize));

    auto* compact = new QToolBar(&main_window);
    main_window.addToolBar(compact);
    compact->setIconSize(QSize(16, 16));
    QToolButton* compact_open = makeButton(QStringLiteral("打开"),
                                           QStyle::SP_DirOpenIcon, compact);
    dump("compact", compact_open);

    auto* touch = new QToolBar(&main_window);
    main_window.addToolBar(touch);
    touch->setIconSize(QSize(24, 24));
    touch->setToolButtonStyle(Qt::ToolButtonTextUnderIcon);
    QToolButton* touch_open = makeButton(QStringLiteral("打开"),
                                         QStyle::SP_DirOpenIcon, touch);
    touch_open->setToolButtonStyle(Qt::ToolButtonTextUnderIcon);
    touch_open->setMinimumSize(44, 44);
    dump("touch", touch_open);

    std::printf("spacing = %d\n",
                style->pixelMetric(QStyle::PM_ToolBarItemSpacing));
    return 0;
}
```

## 宽松版照触摸的下限来

触摸版的改动有四处，咱们一处一处过。图标回到了 24 像素，那正好是 `PM_ToolBarIconSize` 的默认值。文字挪到了图标底下，按钮高了一截，落点也好认了。最要紧的是 `setMinimumSize(44, 44)`，WCAG 的更严一档和苹果的 44 pt 都落在这个数上，咱们把它当宽松版的下限。另有一条咱们记进走查清单的观察，工具按钮之间样式给的间隔只有 1 像素，紧挨着的目标对手指不友好，垫开的办法要按您自己的布局来定。笔者在 Qt 6.12.0（Linux、offscreen）上跑出这样的输出：

```text
PM_ToolBarIconSize = 24, PM_SmallIconSize = 16, PM_LargeIconSize = 32
compact  button sizeHint = 24 x 23, minimumSize = 0 x 0
touch    button sizeHint = 38 x 53, minimumSize = 44 x 44
spacing = 1
```

紧凑版的按钮只有 24 乘 23 的建议尺寸，最下限是没有设的，鼠标用户的落点靠的是指针的准头。宽松版的建议尺寸是 38 乘 53，宽的那 38 还够不到 44，真正兜底的是 `minimumSize` 写下的 44，布局最后给按钮的地盘取的是两者的较大值。这些数字随样式而异，您在自己的平台上跑一遍，看的还是差值的方向。图标换成了样式自带的标准图标，您接到自己的工程里时换成应用的真实图标就行，尺寸的判断不受影响。

## 切换的时机写在设置里

两版都立住了，切换的时机咱们定在输入方式上：设备带触摸屏而且程序跑在全屏或者平板形态的时候用宽松版，桌面会话里咱们就用紧凑版，切换的动作就是把上面三处改动收进一个函数里。设置窗口里要是留了开关，读者自己选的那一档咱们永远不覆盖。第七卷的第 10 篇留过一个尾巴，触摸是没有悬停的，长按要靠定时器另开菜单的入口，宽松版把目标放大了，那个长按的入口照样要留着，两件事是各管各的。

> 配图待制作：读者看到的两版工具栏并排的截图，紧凑版与触摸版的落点范围画框标出（对照：同一排按钮只用一套默认尺寸的版本）

两版工具栏立住了，外观的取舍还没有完，平台的样子和应用的统一外观什么时候各让一步，咱们在[第 6 篇的平台习惯与统一外观](/gui/14-design-system-and-motion/06-platform-habit-or-app-look)里摆出两边的理由来称一称。像素度量的默认值笔者以 [Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) 为准，触摸目标的数字出自第七卷第 10 篇核对过的三家页面，程序是笔者在 Qt 6.12.0（Linux、offscreen）上编译运行过的。

## 官方文档参考

- [Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html)：`PM_ToolBarIconSize`、`PM_SmallIconSize` 等像素度量由样式决定。
- [WCAG 2.2 · 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)：指针输入目标 24×24 CSS 像素的下限与间距例外。
- [Apple · Human Interface Guidelines: Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)：点击区至少 44×44 pt 的要求。
