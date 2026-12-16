---
title: "两条去向都需要解释时，试试 QCommandLinkButton"
description: "咱们让窗口给出两条去向，去向的解释由 QCommandLinkButton 自己带在身上，量一量它和普通按钮的建议尺寸差，外观的差异按文档交代清楚。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 两条去向都需要解释时，试试 QCommandLinkButton

咱们设想一个场面，用户在阅读器里点完了“导出”，窗口要问他想去的是哪条路，是导出成 PDF 的，还是导出成网页的。两颗 `QPushButton` 摆在那儿的话，解释去向的话就没地方写了，挤在按钮的字里又太长了。这一篇咱们请 `QCommandLinkButton` 出场，把去向的解释交给按钮自己带上，您读完会拿到一个能复现的小工程，看到说明文字怎么摆、按钮的建议尺寸差多少，外观的跨平台差异咱们也按文档交代清楚。说明文字与用途的说法以 [Qt 文档 · QCommandLinkButton](https://doc.qt.io/qt-6/qcommandlinkbutton.html) 为准（Qt 6 文档当前版本），示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。

## 说明文字长在按钮身上

`QCommandLinkButton` 是 `QPushButton` 的子类，按下、弹起、`clicked` 这些按钮的活它全继承下来了，新给的东西是一道 `description` 属性。文档说这道属性装的是补充按钮文字的描述性文字，通常以比主文字小的字号显示。换一种说法的话，去向的名字咱们写进按钮文字，去向的解释写进 description，一行放不下的长句子咱们也能塞进去，不用在按钮旁边另摆一个说明用的标签。文档在概述里还讲了，这颗按钮的默认样子带一个箭头图标，它的意思是按下去会打开另一个窗口或者页面，向导和对话框里用它替代单选按钮加下一步的组合，下一步按钮就省掉了。

笔者在临时目录里建了个 command-link-demo 工程，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QCommandLinkButton>
#include <QPushButton>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    window.setWindowTitle(QStringLiteral("导出"));

    auto* link = new QCommandLinkButton(QStringLiteral("导出为 PDF"),
                                        QStringLiteral("把当前章节导出成 PDF 文件，插图会一并带上"),
                                        &window);
    auto* plain = new QPushButton(QStringLiteral("导出为 PDF"), &window);

    fprintf(stderr, "command link sizeHint = %dx%d\n",
            link->sizeHint().width(), link->sizeHint().height());
    fprintf(stderr, "push button sizeHint = %dx%d\n",
            plain->sizeHint().width(), plain->sizeHint().height());
    fprintf(stderr, "description = \"%s\"\n",
            link->description().toUtf8().constData());

    QObject::connect(link, &QCommandLinkButton::clicked, &app,
                     [] { fprintf(stderr, "export clicked\n"); });
    link->click();
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen ./build/command-link-demo` 跑，看到的是：

```text
command link sizeHint = 172x73
push button sizeHint = 80x26
description = "把当前章节导出成 PDF 文件，插图会一并带上"
export clicked
```

同样的按钮文字，命令链接的建议尺寸是普通按钮的两倍多高，多出来的地方装的就是说明文字和箭头。打出来的两个数是笔者机器上样式给的，尺寸是跟着样式和字体走的，您机器上的数不必跟笔者的一样，比例关系是一样的。信号这边的话它跟普通按钮没有分别，`clicked` 是照常发的，咱们照常接住。

> 配图待制作：咱们这颗命令链接按钮的整体外观（对照：同文字的 QPushButton 与带说明文字的 QCommandLinkButton）

## 外观的跨平台差异，按文档交代

这颗按钮的出身咱们要交代一句，文档说它是 Windows Vista 引入的控件，类说明里写的外观是一般类似扁平按钮。Windows 上的原生画法咱们在本机的 Linux 环境里看不着，笔者也不敢替您断言。仓库入门手册的 [QCommandLinkButton 一篇](/beginner/03-qtwidgets/21-qcommandlinkbutton) 里有更细的展开，它的说法是 Windows 上走原生的 Vista 风格，Linux 和 macOS 上外观接近普通的按钮。这个差异对咱们写代码的实际影响不大，`description` 属性和点击的行为在各平台上是同一套，变的只是画出来的样子。您要是做跨平台的界面，发布之前在各家的系统上把带说明文字的按钮过一眼就好，本篇就不替您下断言了。

## 它站在单选和命令的交界上

文档给了咱们一个有意思的定位，命令链接的用途跟单选按钮相似，都是在互斥的选项里挑一个，它的位置适合向导和对话框，替用户省掉了下一步按钮。咱们把这层关系摆开来比较就清楚了。有一种对话框是挑完去向还要在原地填别的参数的，比如导出之前还能调参数的那一类对话框，这样的场合单选按钮接得住。另有一种场合的话，选择本身就是目的地、按下去就出发的，咱们眼前这个导出窗口就是它，命令链接在这边是接得住的。两条去向都需要解释的时候，说明文字正好长在按钮的身上，这就是它比两颗 `QPushButton` 加一个标签省事的地方，也是笔者劝您把它放进工具箱的理由。

## 官方文档参考

- [Qt 文档 · QCommandLinkButton](https://doc.qt.io/qt-6/qcommandlinkbutton.html)：description 属性、箭头图标与向导用途的说明，笔者核对的是 Qt 6 文档当前版本。
- [QCommandLinkButton：命令链接按钮](/beginner/03-qtwidgets/21-qcommandlinkbutton)：入门手册里跨平台外观的展开。
- [单选按钮还是下拉框：QRadioButton 与 QComboBox 的可见选项](/gui/06-choosing-controls/04-radiobutton-versus-combobox)：下一篇把互斥选项摆开来比。
