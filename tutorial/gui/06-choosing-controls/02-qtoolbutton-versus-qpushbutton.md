---
title: "工具栏里的 QToolButton 和表单底部的 QPushButton"
description: "咱们把 QToolButton 的默认值一项一项打出来看：autoRaise 跟着父控件走、弹出菜单有三种脾气、图标和文字有四种摆法，再给这两颗按钮划出各自的地盘。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 工具栏里的 QToolButton 和表单底部的 QPushButton

咱们给 reader-settings 的设置窗口收过一次尾，窗口底部的“增大字号”按钮用的是 `QPushButton`，它的来历您在第一卷第 6 篇里亲手接过了。这一篇咱们把 `QToolButton` 请到它隔壁，把两颗按钮的默认值一项一项打出来对着看，看完您会拿到一份能复现的默认值清单，也会有一条简单的划分依据，知道工具栏的活该交给谁，表单底部的活该交给谁。本篇的默认值说法笔者对着 Qt 6.9.1 的源码核过，外观相关的说法以 [Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html) 为准（Qt 6 文档当前版本），示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。

## 默认值清单，一颗一颗打出来看

外观上的差别咱们不靠嘴说，笔者在临时目录里建了个 toolbutton-defaults 工程，把两颗按钮的出厂设置用程序问了一遍，`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QApplication>
#include <QMenu>
#include <QToolBar>
#include <QToolButton>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget plain_parent;
    QToolButton plain_button(&plain_parent);
    fprintf(stderr, "plain: autoRaise = %d, popupMode = %d, toolButtonStyle = %d, iconSize = %dx%d\n",
            plain_button.autoRaise(),
            static_cast<int>(plain_button.popupMode()),
            static_cast<int>(plain_button.toolButtonStyle()),
            plain_button.iconSize().width(),
            plain_button.iconSize().height());

    QToolBar toolbar;
    QToolButton toolbar_button(&toolbar);
    fprintf(stderr, "toolbar child: autoRaise = %d\n", toolbar_button.autoRaise());

    QToolButton styled_button(&plain_parent);
    styled_button.setText(QStringLiteral("保存"));
    styled_button.setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
    QMenu* menu = new QMenu(&styled_button);
    menu->addAction(QStringLiteral("保存到本地"));
    menu->addAction(QStringLiteral("另存为模板"));
    styled_button.setMenu(menu);
    styled_button.setPopupMode(QToolButton::InstantPopup);
    fprintf(stderr, "styled: popupMode = %d, toolButtonStyle = %d, menu actions = %d\n",
            static_cast<int>(styled_button.popupMode()),
            static_cast<int>(styled_button.toolButtonStyle()),
            menu->actions().size());
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen ./build/toolbutton-defaults` 跑，看到的是：

```text
plain: autoRaise = 0, popupMode = 0, toolButtonStyle = 0, iconSize = 16x16
toolbar child: autoRaise = 1
styled: popupMode = 2, toolButtonStyle = 2, menu actions = 2
```

头一行打出来的四个数就是 `QToolButton` 的出厂设置，咱们逐个看它们的意思。

> 配图待制作：咱们这颗演示按钮的 autoRaise 关与开的外观（对照：普通父控件里的默认平面和工具栏里的自动凸起）

## autoRaise 跟着父控件走，图标尺寸跟着工具栏走

清单的头一个数是 `autoRaise = 0`，文档在 [Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html) 里讲了这个开关的用途，auto-raise 模式下的按钮平时画成平的，鼠标指上去才画出立体的边框，工具栏用这招把一排按钮连成了一块整体。第二行的输出给了咱们有意思的东西，同一个类的按钮，构造的时候父亲是 `QToolBar`，`autoRaise` 就自动是 1 了。这个自动行为咱们在 Qt 6.9.1 的源码里能对上，`qtbase/src/widgets/widgets/qtoolbutton.cpp` 第 167 行起的 `QToolButtonPrivate::init()`，它检查构造时的父控件是不是 `QToolBar`，检查的结果就定下了 autoRaise 的开与关。所以这个开关不用咱们操心，它是构造那一瞬间按出身定下来的，您要是想把工具栏里的按钮改回有边框的样子，咱们自己调 `setAutoRaise(false)` 就行。

图标尺寸这边也有个跟着父亲走的细节。文档讲了，工具栏里的工具按钮会自动对齐 `QMainWindow` 的图标尺寸设置，笔者对着 Qt 6.9.1 源码里 `qtoolbutton.cpp` 的 `initStyleOption()` 也核实了这个路径，父控件是 `QToolBar` 的时候，图标的尺寸取的是工具栏的 `iconSize()`。脱离工具栏单独用的 `QToolButton`，它的图标尺寸跟的是应用样式的默认值，咱们机器上打出来是 16×16，这个数是跟着样式走的，您机器上的样式不同的话，数也可能是不一样的。`QPushButton` 的身上没有这套机制，它的图标就贴在文字旁边，默认的尺寸出自的是应用样式里的度量 `PM_ButtonIconSize`，这个默认值笔者对着 Qt 6.9.1 的 `qabstractbutton.cpp` 第 1234 行起的 `iconSize()` 核过，要改尺寸的话就用 `setIconSize()`。

## 弹出菜单有三种脾气

`QPushButton` 的身上也能挂菜单，可它挂上去之后整个按钮都变成了菜单的入口。`QToolButton` 给了咱们三档选择，也就是 `popupMode` 这道属性的档位，它的出厂值是 `DelayedPopup`，按住不放的话等一小会儿，菜单就冒出来了，单击的话照常执行按钮自己的动作，浏览器工具栏的后退按钮就是这个路数。`MenuButtonPopup` 在按钮上画出一个小小的箭头，箭头的那半边按下去才弹菜单，另外的半边照常触发动作，一个按钮干两种活的路子。第三档 `InstantPopup` 是咱们演示里设的，`popupMode = 2` 对着的就是它，一按就把菜单给弹了出来，文档里写明了这个模式下按钮自己的动作是不触发的。

所以分配的依据咱们就拿到了，动作只有一步的，`QPushButton` 够咱们用。动作旁边还挂着一串可选去向的，该用 `QToolButton` 配菜单了，档位咱们按交互挑，去向不常打开的话就用 `DelayedPopup`，要把单击和选菜单分开的话就用 `MenuButtonPopup`，按钮的全部职责就是开菜单的话就用 `InstantPopup`。

## 文字摆放是工具按钮的专长

清单里的 `toolButtonStyle = 0` 也是出厂值，文档写明了它的默认是 `Qt::ToolButtonIconOnly`，也就是只画图标的摆法。工具按钮给文字和图标准备了四种摆法，只图标的、只文字的、文字在图标旁边的、文字在图标底下的，咱们换摆法就是换一个枚举值。咱们演示里把它设成了 `Qt::ToolButtonTextBesideIcon`，输出里的 `toolButtonStyle = 2` 对着的就是这个摆法，保存两个字就排在了图标的旁边。文档里还有一句对咱们有用的，`Qt::ToolButtonFollowStyle` 的意思是想让按钮跟随系统设置，Unix 上它读桌面环境的配置，别的平台上这个值的意思就是只显示图标。`QPushButton` 的身上没有这道属性，文字是它的主角，图标是它的配角。

还有一条要紧的差异，文档在概述里就讲了，工具按钮通常是不显示文字标签的，显示的是图标，图标用 `QIcon` 装的话还能给禁用状态和悬停状态各备一张图。所以咱们给按钮挑字还是挑图，跟摆放的位置是一致的，表单底部用户要读懂的话选 `QPushButton` 配文字，工具栏里密集排布的话选 `QToolButton` 配图标，悬停的提示交给 tooltip 补上。

## 各自的地盘划在哪

咱们把划分依据收拢成两问。头一问看的是按钮住在哪，工具栏里的就交给 `QToolButton`，表单底部和对话框底部的就交给 `QPushButton`，autoRaise 和图标尺寸的联动只有前者认工具栏这个父亲。按钮干什么活，一步到位的命令两颗都能干，带一串可选去向的只有 `QToolButton` 给得起三种弹出档位。设置窗口的“增大字号”咱们就不动了，它住的地方是表单，文字就是它的说明书。

## 官方文档参考

- [Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html)：autoRaise、popupMode、toolButtonStyle 的说明，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)：工具栏的图标尺寸与按钮的自动收编。
- [给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化](/gui/01-first-window/06-increase-button-and-logs)：表单底部那颗按钮的来历在这一篇里。
