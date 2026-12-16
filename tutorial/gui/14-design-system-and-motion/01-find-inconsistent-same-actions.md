---
title: "把设置页、搜索栏和导出对话框摆在一起，找出外观不同的同一种操作"
description: "咱们把阅读器的几个界面并到一处，量出同一种命令按钮在各个窗口里的真实尺寸，把外观差异记录成可以逐行核对的清单。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 把设置页、搜索栏和导出对话框摆在一起，找出外观不同的同一种操作

到上一卷收尾的时候，咱们手里的阅读器已经不止主窗口了，设置窗口读者调过，文件菜单里也挂着导出的入口。窗口各自在不同卷里长了起来，外观是各写各的，从来没被咱们并到一起看过。咱们今天就做这件事：把设置页、搜索栏和导出对话框摆到同一张桌上，找出同一种操作在不同地方长得不一样的例子，再把找到的差异记成可以逐行核对的清单。您需要跟着前面的卷搭过阅读器，也写过多文件的 CMake 工程。等您读完，手里就多了一张外观差异清单，它就是下一篇整理设计系统的原料。

## 什么叫同一种操作

判断的口径咱们当场定下来：操作按它干的事算，不按它住的窗口算。咱们说的“确定”，指的是同一个动作，它在设置页里叫的是确定，到了导出对话框里也叫确定，所以两个按钮是同一种操作的两次出场。搜索栏角落的清除按钮也是一样，它干的是“清除输入”，这活跟它住的窗口没有关系。找到了同一种操作，咱们把它们的观感尺寸并排一量，差异自己就浮出来了。

量什么，咱们挑三样读者眼睛最能感知的：按钮的尺寸建议值、图标的大小、内边距的量。尺寸建议值（`sizeHint`）是控件告诉布局的数，布局多半是照着它排的，所以读者看到的尺寸基本就是它。留白的道理咱们在第四卷第 1 篇[《留白和对齐：距离与归属感的视觉语法》](/gui/04-type-color-order/01-whitespace-and-alignment)里推过一遍，距离和尺寸本身就在替读者分组。高度差着一像素的两排按钮，读者未必说得出差在哪里，可读者心里那句“这些按钮不太一样”的感觉是会留下的。

## 把三个窗口的控件量一遍

咱们写一个小程序，把三处的控件各建出来，打印它们的尺寸建议值和图标大小：

```cpp
#include <QApplication>
#include <QDialog>
#include <QDialogButtonBox>
#include <QFormLayout>
#include <QPushButton>
#include <QLineEdit>
#include <QStyle>
#include <QToolBar>
#include <QToolButton>
#include <QWidget>
#include <QLabel>
#include <QHBoxLayout>
#include <QVBoxLayout>
#include <cstdio>

static void dumpButton(const char* tag, const QAbstractButton* b)
{
    const QSize hint = b->sizeHint();
    std::printf("%-26s sizeHint = %3d x %2d, iconSize = %d x %d\n", tag,
                hint.width(), hint.height(), b->iconSize().width(), b->iconSize().height());
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);
    const QStyle* style = QApplication::style();

    // 设置页：表单布局里的“确定”按钮
    QWidget settings_page;
    auto* form = new QFormLayout(&settings_page);
    auto* ok_button = new QPushButton(QStringLiteral("确定"), &settings_page);
    form->addRow(QStringLiteral("字号"), new QLineEdit(&settings_page));
    form->addRow(ok_button);
    dumpButton("settings ok_button", ok_button);

    // 搜索栏：一行输入框加清除小按钮
    QWidget search_bar;
    auto* row = new QHBoxLayout(&search_bar);
    auto* search_edit = new QLineEdit(&search_bar);
    auto* clear_button = new QToolButton(&search_bar);
    clear_button->setText(QStringLiteral("清除"));
    row->addWidget(search_edit);
    row->addWidget(clear_button);
    dumpButton("search clear_button", clear_button);

    // 导出对话框：按钮盒里的“导出”
    QDialog export_dialog;
    auto* box = new QDialogButtonBox(&export_dialog);
    auto* export_button = box->addButton(QStringLiteral("导出"), QDialogButtonBox::AcceptRole);
    auto* dialog_layout = new QVBoxLayout(&export_dialog);
    dialog_layout->addWidget(new QLabel(QStringLiteral("导出范围"), &export_dialog));
    dialog_layout->addWidget(box);
    dumpButton("dialog export_button", export_button);

    // 工具栏的默认图标大小和样式的几个像素度量
    QToolBar toolbar;
    std::printf("%-26s iconSize = %d x %d\n", "toolbar default iconSize",
                toolbar.iconSize().width(), toolbar.iconSize().height());
    std::printf("PM_ToolBarIconSize = %d, PM_SmallIconSize = %d, PM_ButtonMargin = %d\n",
                style->pixelMetric(QStyle::PM_ToolBarIconSize),
                style->pixelMetric(QStyle::PM_SmallIconSize),
                style->pixelMetric(QStyle::PM_ButtonMargin));
    std::printf("style = %s\n", style->name().toUtf8().constData());
    return 0;
}
```

笔者在自己的 Linux 机器上用 `QT_QPA_PLATFORM=offscreen` 跑了它，输出是这样的：

```text
settings ok_button         sizeHint =  80 x 26, iconSize = 16 x 16
search clear_button        sizeHint =  38 x 25, iconSize = 16 x 16
dialog export_button       sizeHint =  80 x 26, iconSize = 16 x 16
toolbar default iconSize   iconSize = 24 x 24
PM_ToolBarIconSize = 24, PM_SmallIconSize = 16, PM_ButtonMargin = 6
style = fusion
```

这批数是 fusion 样式给的，您换一个平台或者换一个样式，具体的数字会跟着变，所以咱们要比的是差值，绝对值是跟着环境走的。想把搜索栏搬进您自己的工程，路也是现成的，`reader-window` 这个工程是[第八卷第 1 篇的窗口分区](/gui/08-window-commands-dialogs/01-qmainwindow-areas)那一篇搭起来的，分区的讲法就在那里面。

## 把观察记成清单

咱们把打印出来的数整理成表格。判定那一列写的是咱们的判断，前四行是量出来的，您照着程序跑一遍就能复核：

| 位置 | 控件 | 观感尺寸 | 判定 |
| --- | --- | --- | --- |
| 设置页 | 确定（`QPushButton`） | 80 × 26 | 基准 |
| 导出对话框 | 导出（`QPushButton`，按钮盒） | 80 × 26 | 与设置页一致 |
| 搜索栏 | 清除（`QToolButton`） | 38 × 25 | 高度矮了 1 像素 |
| 主窗口工具栏 | 图标 | 24 × 24 | 比按钮内的图标大一档 |
| 所有命令按钮 | 内部图标 | 16 × 16 | 一致 |

表里的数字是示例，随样式与平台而异，您要带走的是判定栏的思路。

咱们逐行读下来，读出了两类差异。一类是合理的：工具栏的图标 24 对按钮里的 16，工具栏的图标本来就要在离手更远、扫读更快的地方工作，Qt 替样式留了 `PM_ToolBarIconSize` 和 `PM_SmallIconSize` 两个度量，就是给这个分工用的，所以这类差异咱们记下来，目的不是抹掉它。另一类是要治的：清除按钮矮了 1 像素，根子是 `QToolButton` 和 `QPushButton` 在样式里的内边距度量不同。1 像素读者看不出来，可它到了更大的界面上就会放大，给其中一种按钮加了内边距、换了底色，忘了另一种，差异就从 1 像素放大到了 5 像素。搜索栏要是哪天被您搬进导出对话框，跟导出按钮排在了一排，那时的 1 像素就摆在读者眼前了。

清单的价值在回访。设计走到任何一个阶段的时候，咱们拿新界面回来对表格：同一种操作的尺寸还对得上吗，图标还分得清大小的角色吗。对不上的行，就是下一篇要收进设计系统的原料。

> 配图待制作：读者看到的三处界面并排的标注截图，同一种操作的尺寸差用引线指出（对照：三类按钮尺寸统一的理想版本）

尺寸数值是笔者在 Qt 6.12.0（Linux、offscreen、fusion 样式）上实测出来的，构建用的是 CMake 4.4.4 和 GCC 16.2.1，`sizeHint` 与像素度量的定义以 [Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) 为准。清单收上来了，下一篇咱们把散装的颜色和尺寸收拢、去重、命名，整理出阅读器自己的设计系统。

## 官方文档参考

- [Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html)：像素度量（`PM_ToolBarIconSize`、`PM_SmallIconSize` 等）是样式决定的单值尺寸。
- [Qt 文档 · QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html)：导出对话框里按钮盒的说明。
