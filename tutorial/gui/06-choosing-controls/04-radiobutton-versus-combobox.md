---
title: "单选按钮还是下拉框：QRadioButton 与 QComboBox 的可见选项"
description: "咱们把同一组字体选项分别摆成单选按钮和下拉框，看选项摊开和藏起来的两种形态各适合什么场景，再用一个小工程确认互斥的信号与下拉的通知各自怎么走。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 单选按钮还是下拉框：QRadioButton 与 QComboBox 的可见选项

咱们接着第三篇《两条去向都需要解释时，试试 QCommandLinkButton》的导出场面往回走一步，选择去向之前还有一层更常见的选择，排版方向是横排的、还是竖排的，字体是宋体的、还是黑体的。这一类的多选一活儿，Qt 给了咱们两件趁手的工具，一件是摊开用的单选按钮 `QRadioButton`，另一件是收起来的下拉框 `QComboBox`，它们差的是选项露不露面这件事，一边是摊在窗口里的，另一边是藏进弹出列表里的。这一篇咱们把同一组选项在两种控件里各摆一遍，您读完会拿到一个能复现的小工程，看到互斥的信号与下拉的通知各自怎么走，也会弄明白什么时候摊开、什么时候藏的道理。本篇对照的是 Qt 6.9.1 的源码，可见性相关的说法以 [Qt 文档 · QRadioButton](https://doc.qt.io/qt-6/qradiobutton.html) 和 [Qt 文档 · QComboBox](https://doc.qt.io/qt-6/qcombobox.html) 为准（Qt 6 文档当前版本），示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。

## 单选按钮把选项摊在桌面上

文档对 `QRadioButton` 的定位咱们看清楚，它是带文字标签的选项按钮，典型的用法是给用户“多选一”的选择，同一组里同时只能有一个是被选中的。这组互斥咱们在第一篇《执行一次命令还是保持一种状态》已经摸过了底，`QRadioButton` 是天生开着 `autoExclusive` 的，文档写明了同属一个父控件的单选按钮表现得像在同一个互斥组里，咱们不用自己写一行互斥的代码。

摊开这个形态的意义，咱们要讲清楚的是可见性：窗口一打开，几个选项连着各自的圆点和文字就全在用户的眼前了，当前选中的是哪个、备选的还有哪些，一眼就扫完了。用户要做比较的时候，摆在他面前的选项就是他的工作台。当然代价也是明摆着的，每个选项都占一行的高度，选项一多窗口就被撑长了。所以咱们用它的时候心里想的问题就是，这几个选项值不值得占着地方一直露脸。

## 下拉框把选项收进抽屉里

咱们再看 `QComboBox` 的样子，它是另一路的，文档的说法是它把按钮和下拉列表合在一起，平时只显示当前的选项，用户点它一下才弹出一个可选的列表。收起来的形态只占一行，窗口再挤的话也放得下，代价是备选的选项藏起来了，用户不点开的话就看不见全貌，比较的心思只能在列表弹开之后才动得起。

笔者在临时目录里建了个 choice-controls 工程，两种控件各摆了一份，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QComboBox>
#include <QRadioButton>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    window.setWindowTitle(QStringLiteral("排版方向"));

    auto* horizontal = new QRadioButton(QStringLiteral("横排"), &window);
    auto* vertical = new QRadioButton(QStringLiteral("竖排"), &window);
    horizontal->setChecked(true);

    QObject::connect(horizontal, &QRadioButton::toggled, &app,
                     [](bool checked) {
                         fprintf(stderr, "horizontal: toggled, checked = %d\n", checked);
                     });
    QObject::connect(vertical, &QRadioButton::toggled, &app,
                     [](bool checked) {
                         fprintf(stderr, "vertical: toggled, checked = %d\n", checked);
                     });

    QComboBox style_box(&window);
    style_box.addItem(QStringLiteral("宋体"));
    style_box.addItem(QStringLiteral("黑体"));
    style_box.addItem(QStringLiteral("楷体"));
    style_box.addItem(QStringLiteral("仿宋"));
    style_box.addItem(QStringLiteral("圆体"));
    style_box.addItem(QStringLiteral("隶书"));
    QObject::connect(&style_box, &QComboBox::currentIndexChanged, &app,
                     [](int index) {
                         fprintf(stderr, "style_box: currentIndexChanged %d\n", index);
                     });

    fprintf(stderr, "-- pick vertical\n");
    vertical->setChecked(true);
    fprintf(stderr, "-- combo starts at %d, then pick 2\n", style_box.currentIndex());
    style_box.setCurrentIndex(2);
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen ./build/choice-controls` 跑，看到的是：

```text
-- pick vertical
horizontal: toggled, checked = 0
vertical: toggled, checked = 1
-- combo starts at 0, then pick 2
style_box: currentIndexChanged 2
```

单选按钮这边咱们看输出，竖排被选中的时候，横排自己退了位，`toggled` 通知带的是一个布尔，谁的选中变了它就报谁的。下拉框这边咱们接着看，`setCurrentIndex(2)` 一句就把当前项挪到了楷体，`currentIndexChanged` 带着 2 出来了。这个信号的脾气咱们要对您讲清楚，文档在 Signals 一节写明了，`currentIndexChanged` 不论是用户点的、还是程序改的，它都是照发的，`activated` 才是只认用户操作的。所以咱们接哪条要看意图，跟着界面的状态走就连 `currentIndexChanged`，只关心用户亲手做的选择就连 `activated`。

> 配图待制作：咱们这组排版方向选项的两种形态（对照：摊开的单选按钮与收起时只显示当前项的下拉框）

## 挑选的依据在选项的可见性上

咱们把依据收拢一下。依据落在选项要不要一直露脸的问句上，数量的多少咱们不掺进来，多少条的话该用哪个，笔者没查到有出处支持的定论，就不给您编数字了。要用户比较着挑的，比如排版方向、导出格式这类少数几个的选项，摊开的单选按钮让他一眼看全，挑选就是扫一眼的事。选项是长名单的，比如系统里装了几十种字体，摊开就把窗口毁了，下拉框收着的话，用户要挑的时候点开慢慢看。还有一类两头都占的场合，选项不常改、窗口又挤的话，下拉框的紧凑就占了上风。您在自己的界面上做决定的时候，把选项露脸的收益和占地方的代价放在天平两端称一称，就落在合适的控件上了。

## 官方文档参考

- [Qt 文档 · QRadioButton](https://doc.qt.io/qt-6/qradiobutton.html)：autoExclusive 与多选一定位的说明，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QComboBox](https://doc.qt.io/qt-6/qcombobox.html)：收起的形态与信号分工的说明。
- [执行一次命令还是保持一种状态：从 QAbstractButton 看按钮行为](/gui/06-choosing-controls/01-command-or-state-qabstractbutton)：autoExclusive 的源码细节在这一篇里。
