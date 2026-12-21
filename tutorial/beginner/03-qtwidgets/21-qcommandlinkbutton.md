---
title: "QCommandLinkButton：描述文字、箭头和两套画法"
description: "标题下面那一行描述文字是谁画的，样式表为什么分不开标题和描述，按钮静息时为什么不画面板，描述一长按钮为什么跟着长高，箭头图标从哪里来，Windows 和别的平台各怎么画。行为对照 Qt 6.9.1 源码。"
classes:
  - QCommandLinkButton
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QCommandLinkButton：描述文字、箭头和两套画法

QCommandLinkButton 是 QPushButton 的子类，按钮的按下、松开和 `clicked` 它全都继承了（`qcommandlinkbutton.h:17`），它自己添的东西是一道 `description` 属性（`qcommandlinkbutton.h:21`），标题底下多出的是一行描述文字。向导页里要让用户从几个带说明的选项里挑一条路，您用它就合适，文档举的用法是拿它顶替单选按钮加“下一步”的组合（`qcommandlinkbutton.cpp:25–29`）。只求点一下做一件事的场合，QPushButton 对您就够用了。

创建它的时候，您把标题、描述和父对象一起传进去，照下面的样子写，十行以内就摆出了一个：

```cpp
#include <QCommandLinkButton>

auto *install = new QCommandLinkButton(
    "安装", "将程序安装到本地硬盘，适合大多数情况", this);
install->setIcon(style()->standardIcon(QStyle::SP_DirOpenIcon));
connect(install, &QCommandLinkButton::clicked,
        this, &SetupWizard::installChosen);
```

## 两带文字读的是同一个颜色角色，样式表分不开它们

您给按钮写了 `color` 想调描述文字的颜色，结果标题跟着一起变了，翻遍样式表的选择器也找不到只对准描述的写法。根子出在绘制的路径上：按钮的 `paintEvent` 里把标题和描述都交给 `drawItemText` 画，两处读的都是 `QPalette::ButtonText` 这个调色板角色，颜色是按角色取的，您改的正是同一个角色，所以两带文字一起动。描述的绘制在按钮自己的 `paintEvent` 里完成，它不经过样式的绘制分支，您翻遍样式表也找不到一个能单独对准它的子控件选择器。

字号也是连在一起的。标题和描述各有各的一套字体，两套都是 `paintEvent` 里自己 `setFont` 的（`qcommandlinkbutton.cpp:362`、`qcommandlinkbutton.cpp:368`），样式表的 `font-size` 改的是按钮整体的字体，两行就跟着一起缩放了。您要是必须把标题和描述分成两部分各调各的，出路其实有两条，一条是您从 QCommandLinkButton 派生重写 `paintEvent`，另一条是咱们不用它，改拿两个 QLabel 拼出您要的样子。

## 静息状态不画面板，鼠标挪上去才补

在 Linux 的 Fusion 样式下您会看到，您看到的按钮平时只有文字和一枚箭头悬在空白上，边框和底色都是没有的，鼠标挪上去的时候面板才补出来。这不是坏了，绘制选项里有一个叫 `CommandLinkButton` 的特性位，`initStyleOption` 给自己置上了它（`qcommandlinkbutton.cpp:232–236`），通用样式画按钮面板的时候，带这个位并且没有按下、选中的按钮直接跳过面板的绘制，悬停的时候才补画（`qcommonstyle.cpp:1325–1329`）：

```cpp
            if (!(btn->features & (QStyleOptionButton::Flat | QStyleOptionButton::CommandLinkButton))
                || btn->state & (State_Sunken | State_On)
                || (btn->features & QStyleOptionButton::CommandLinkButton && btn->state & State_MouseOver)) {
                proxy()->drawPrimitive(PE_PanelButtonCommand, &tmpBtn, p, widget);
            }
```

`setFlat(true)` 您调了也不管用，`flat` 在这个类上被标成了不可设计（`qcommandlinkbutton.h:22`），而静息跳过面板的待遇生来就有。平时想要边框的话，您在样式表里写一句 `border` 就行。

## 描述一长，按钮跟着长高

咱们把一行描述换成长到折行的段落，布局里的按钮当场就变高了。`sizeHint()` 的计算里描述占一份：没有描述的时候高度保底 41 像素，有描述的时候保底 60 像素，再和标题加描述排出来的实际高度取大的（`qcommandlinkbutton.cpp:289–306`）。描述的行数不是拍脑袋估的，它是拿 `QTextLayout` 按按钮宽度逐行排了一遍数出来的（`qcommandlinkbutton.cpp:196–217`）。

您在运行时调 `setDescription()`，函数末尾调了 `updateGeometry()`（`qcommandlinkbutton.cpp:373–379`），布局拿到新的建议尺寸就重排，按钮的高度当场就调整了。配套的进阶示例里摆了一个这样的按钮，您点一下切换按钮，描述就在短文本和长文本之间来回换给您看，按钮一伸一缩的。

同一个页面摆几个这样的按钮，描述长短不齐的时候高度就参差了。把描述收在一到两行以内是零成本的做法，您用 `setFixedHeight` 把按钮固定住的话，装不下的描述会在行尾折成省略号（`qcommandlinkbutton.cpp:367`），该丢的信息还是丢。

## 箭头图标是构造时向样式要的

按钮的箭头不是画死的，构造的时候它拿 `SP_CommandLink` 这个标准图标向样式要了一枚，挂在咱们能看到的图标位上（`qcommandlinkbutton.cpp:189–192`），Fusion 给的是一枚普通的右箭头，Windows 给的则是主题位图描出来的、引导感更强的箭头。图标的尺寸出厂定的是 20×20（`qcommandlinkbutton.cpp:189`）。

您调 `setIcon()` 配了自定义图标，默认的箭头当场就被顶掉了，文字的起点又按当前图标的宽度来算（`qcommandlinkbutton.cpp:157–161`），换上一枚窄图标的话，标题和描述就整体左移了。您想省掉箭头腾出空间的话，一行 `setIcon(QIcon())` 就是正式的办法。换样式的时候图标会重新要一回，按钮的 `event` 见到 `StyleChange` 就会再调一次 `standardIcon`（`qcommandlinkbutton.cpp:277–286`），所以程序里切样式不用您自己补这一手。

## Windows 上是另一套配色，别的平台退回通用画法

咱们看 Windows 的一侧，Vista 样式给命令链接按钮单独修了门面：polish 阶段给它置上一个内部的属性，字体也换成了 Segoe UI，标题文字的颜色设成深蓝，悬停用的亮蓝另放在 `BrightText` 角色里（`qwindowsvistastyle.cpp:4639–4650`）。画面板的时候拿特性位换用 `BP_COMMANDLINK` 这个主题部件（`qwindowsvistastyle.cpp:2424–2425`），箭头的图标也是从主题位图描出来的（`qwindowsvistastyle.cpp:5006–5008`）。悬停的反馈是渐变，按钮的 `paintEvent` 里把亮蓝和当前颜色逐帧插值（`qcommandlinkbutton.cpp:348–356`），所以光标停在按钮上的时候标题从深蓝滑向亮蓝。

Linux 和 macOS 上走的是另一套画法。通用画法下的标题是粗体 9 磅，描述的字号同为 9 磅，颜色读的又是同一个角色（`qcommandlinkbutton.cpp:101–110`、`qcommandlinkbutton.cpp:121–125`），看着描述浅一截其实是粗细不同带来的错觉。macOS 的样式更是干脆，命令链接的绘制整个交回了 QCommonStyle（`qmacstyle_mac.mm:3565–3568`）。代码其实没变，观感就朴素一截了，您要跨平台统一的话，样式表把 `color` 和 `border` 定住就是实际的做法，两带文字一起变色的限制照旧在。

## 在对话框里它也抢回车

它连 QPushButton 的 `autoDefault` 也一并继承了下来，父链上挂着 QDialog 的时候 `autoDefault()` 读出来就是真（`qpushbutton.cpp:316–321`），对话框里的回车就会点到聚焦的或者默认的按钮。向导页用 QDialog 实现的时候，命令链接按钮其实也会跟着抢回车，您要是不要它抢，创建的时候就写上 `setAutoDefault(false)`，配套示例里的每个按钮都写了它。回车、默认按钮和焦点联动的细节，手册的 [QPushButton](/beginner/03-qtwidgets/17-qpushbutton) 一页讲过了，本页也就不重复了。

## 跑一跑配套的工程

咱们跑一跑入门示例，它摆的是一个项目创建向导的选择页面，三个命令链接按钮各带各的描述和图标，底部的标签记录最近的一次选择。

```bash
cmake -S src/examples/beginner/03-qtwidgets/21-qcommandlinkbutton-beginner -B build/qcommandlinkbutton-beginner
cmake --build build/qcommandlinkbutton-beginner
./build/qcommandlinkbutton-beginner/21-qcommandlinkbutton-beginner
```

它是个带界面的窗口程序，您在终端里看不到输出。您点任何一个选项，中间的结果区显示您选的项目类型，左下角的状态行跟上时间和选项名，右下角的退出按钮关窗口。三个按钮统一套的是一份 QSS，标题和描述在非 Windows 的平台上也是蓝字。

咱们再看进阶示例，它把本页的几个现象摆进了同一个窗口：

```bash
cmake -S src/examples/advanced/03-qtwidgets/21-qcommandlinkbutton-advanced -B build/qcommandlinkbutton-advanced
cmake --build build/qcommandlinkbutton-advanced
./build/qcommandlinkbutton-advanced/21-qcommandlinkbutton-advanced
```

第一个分区是一枚没套样式的原生按钮，第二个分区是套了 QSS 的按钮，两个摆在一起的话，正好给您对照两套观感。第三个分区的按钮，您点一下切换，描述就在长段和短段之间来回换给您看，按钮的高度就跟着一伸一缩。

## 另见

- [速查：QCommandLinkButton](/cheatsheet/03-qtwidgets/21-qcommandlinkbutton)，创建、描述、图标和尺寸的速查卡。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，回车、默认按钮和 flat 的机制。
- [手册：QToolButton](/beginner/03-qtwidgets/18-qtoolbutton)，工具栏里的按钮。
- [教程：两条去向都需要解释时，试试 QCommandLinkButton](/gui/06-choosing-controls/03-qcommandlinkbutton)，和普通按钮的建议尺寸差。
- [文档：QCommandLinkButton（Qt 6）](https://doc.qt.io/qt-6/qcommandlinkbutton.html)，[QPushButton](https://doc.qt.io/qt-6/qpushbutton.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)，[QCommonStyle](https://doc.qt.io/qt-6/qcommonstyle.html)。
