---
title: "QToolButton：弹出模式、箭头和工具栏里的跟随"
description: "按住多久菜单才弹，三种弹出模式下信号各走哪条路，箭头和图标谁压过谁，工具栏里的跟随管谁，绑定了动作之后外观归谁管。行为对照 Qt 6.9.1 源码。"
classes:
  - QToolButton
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QToolButton：弹出模式、箭头和工具栏里的跟随

QToolButton 是工具栏里的按钮，它的看家本领是让点击和弹菜单分成两件事。表单和对话框底部的按钮归 QPushButton 管，而选中状态归 QCheckBox 和 QRadioButton，分工写在手册的 [QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base) 一页，您要摆表单按钮的时候去那里看。

您创建它的时候一般不带文字，图标才是它的话，提示是用 `setToolTip` 补的：

```cpp
auto *btn = new QToolButton(this);
btn->setIcon(QIcon::fromTheme("document-save"));
btn->setToolTip("保存");
btn->setMenu(menu);                                  // 菜单从外面传进来
btn->setPopupMode(QToolButton::MenuButtonPopup);
```

它最值得讲的地方在鼠标按下之后，菜单弹不弹、什么时候弹、弹了之后 `clicked` 来不来，都是它定的。咱们在本页把这些路顺着走一遍，末尾再看配套的工程。

## 按住多久菜单才弹，三种弹出模式的分岔

同一个挂了菜单的按钮，您快速点一下是执行操作，按住一秒菜单就弹了出来，而分岔由 `setPopupMode()` 决定。默认的模式是 `DelayedPopup`，分岔的逻辑全在一个私有槽里（`qtoolbutton.cpp:675–686`）。咱们顺着它的分支看，`MenuButtonPopup` 是直接返回的，`DelayedPopup` 启动一个内部的定时器，而 `InstantPopup` 当场就把菜单弹了出来。定时器的时长取自样式的 `SH_ToolButton_PopupDelay`，通用样式给的是 600 毫秒（`qcommonstyle.cpp:5215–5217`）。

到点之前您就松手的话，另一个私有槽停掉了定时器（`qtoolbutton.cpp:688–690`），`released` 和 `clicked` 照常地到来，用户得到的就是一次普通点击。定时器到了点，菜单在 `popupTimerDone` 里弹了出来，走的是 QMenu 的 `exec()`，同步的模态循环（`qtoolbutton.cpp:784`）。菜单抓住了鼠标，释放事件归的是它，所以按住不放的那次点击，`clicked` 是不会来的。

`InstantPopup` 把等待去掉了，您按下那一瞬菜单就在屏上，而 `clicked` 同样是没有的。Qt 文档给 `DelayedPopup` 举的原型是浏览器的后退按钮，您快点点它就退一页，按住它就出的是历史列表。

`MenuButtonPopup` 把按钮划成了两个区。您按下的时候，`mousePressEvent` 问样式要箭头区的范围（`SC_ToolButtonMenu` 子控件），而点落在箭头区里就调 `showMenu()` 并且当场返回（`qtoolbutton.cpp:567–574`），`pressed` 和 `clicked` 是都不发的。它连 `hitButton()` 都覆写过了（`qtoolbutton.cpp:596–600`），菜单关掉之后的释放也凑不齐一次点击。点落在主体区的话，走的就是普通按钮的路。

三种模式的信号归宿，咱们列成一张表：

| 弹出模式 | 快速点击 | 按住不放 | 点箭头区 |
| --- | --- | --- | --- |
| `DelayedPopup` | `clicked` 正常触发 | 约 600 毫秒后弹菜单，`clicked` 不触发 | 没有独立的箭头区 |
| `InstantPopup` | 菜单立刻弹出，`clicked` 不触发 | 菜单已在屏上 | 没有独立的箭头区 |
| `MenuButtonPopup` | `clicked` 正常触发 | 主体按住不弹菜单 | 弹菜单，`clicked` 不发 |

## 没挂菜单，长按就只是一次普通点击

您忘了调 `setMenu()`，模式设的是哪个都一样，长按是弹不出菜单的，按钮的行为和普通按钮完全相同。判断有没有菜单的 `hasMenu()` 查三处（`qtoolbutton.cpp:73–77`）：`setMenu()` 挂进来的菜单，默认动作自带的菜单，按钮上除了默认动作之外还挂着的其他 action。三处都落空的话，私有槽在启动定时器之前就返回了（`qtoolbutton.cpp:678–679`）。

还有一处是容易被漏掉的：按钮上挂了额外的 action 却没设菜单，长按是会弹菜单的，Qt 把其余的 action 临时组成一份菜单（`qtoolbutton.cpp:755–758`）。您只是想给按钮加一个快捷入口，又设了 `DelayedPopup`，用户按住不放就会看到一份意外的菜单。

所以您要把菜单对象真的 `setMenu()` 到按钮上，两个 setter 的次序是随意的，`setMenu()` 与 `setPopupMode()` 各管各的，到了运行时才合到一起起作用。

## 箭头压过图标，两个都设了只剩箭头

您用 `setArrowType(Qt::DownArrow)` 让按钮画一个方向箭头，做滚动区两端的调节按钮是顺手的。它有一条出名的脾气：`setIcon()` 设的图标一次都不露面，按钮上露面的就只有箭头。

绘制发生在样式画按钮标签的地方，通用样式在 `CE_ToolButtonLabel` 里做的判断，旁边留着的注释原话是“Arrow type always overrules and is always shown”（`qcommonstyle.cpp:1685–1688`）：箭头特性挂着就走画箭头的图元，图标的分支根本轮不上。您想让图标回来，改 `setIcon()` 是没用的，咱们得把 `setArrowType()` 设回 `Qt::NoArrow`，图标才有回来的机会。

咱们要的组合是有出路的：`MenuButtonPopup` 模式自带的箭头由样式单独画，跟图标是互不干扰的，正文开头的代码用的就是它。

## 进了工具栏就自动扁平

您把按钮一放进 QToolBar，它的边框和背景就没了，悬停时浮的是一层轻高亮，这是工具栏按钮的标准长相。出手的是 QToolButton 自己：构造的时候查父控件，父控件是 QToolBar 的话 `autoRaise` 就被顶成了 `true`（`qtoolbutton.cpp:172–176`），后来换了父控件也是同样的处理（`qtoolbutton.cpp:544–546`）。

工具栏代建的按钮走 addAction 路径的，出生时还另有一行显式的 `setAutoRaise(true)`（`qtoolbarlayout.cpp:701`）。您用 `addWidget()` 把自己 new 的按钮放进去，换了父控件之后，它一样自动地变成 `true`，两条路走到的是同一个结果。`autoRaise` 向样式声明的意思是“按工具栏风格画我”，各家样式画出来的悬停效果不一样，咱们想统一观感就自己补样式表。

## 绑定了动作之后，外观归动作管

`setDefaultAction()` 把按钮的文字、图标、提示、可用状态一并从 QAction 灌了进来，您点击主体，触发的还有这个动作，而入口是共用的，一处定义就够了。咱们要注意的是它的接管范围：动作挂上了之后，它的任何变动都以 `ActionChanged` 事件送到按钮，按钮照动作的当前值把外观重新灌一遍。您 `btn->setText("另存为")` 手动改了字样，动作那边的任何一次变动都把字样拉了回去。您想改外观的话，改动作的 `setText()`，别碰按钮自己的。

`setDefaultAction()` 还有一个附带的切换：动作自带菜单、而按钮此前没有菜单的时候，弹出模式就被切到了 `MenuButtonPopup`（`qtoolbutton.cpp:942–946`），进门时记下的 `hadMenu` 就是这个切换的前提（`qtoolbutton.cpp:917–918`）。您要是给按钮挂了自己的菜单再绑定动作，模式是不会被强切的，弹出的是您挂上的菜单。所以“点主体执行默认操作、点箭头挑更多选项”的组合，用一个带菜单的动作就配齐了。

## 工具栏的样式跟随，只管代建的按钮

您在工具栏上调 `setToolButtonStyle()`，有的按钮跟着变了，有的却是不动的。分界线在按钮是怎么进工具栏的：`addAction()` 路径的按钮由工具栏代建，创建的当场就把 `toolButtonStyleChanged` 和 `iconSizeChanged` 两个信号连到了它身上（`qtoolbarlayout.cpp:698–707`），样式一变它就跟着变了。`addWidget()` 放进去的自有按钮没有这样的连接，工具栏的样式属性文档里写得直白，只作用于以 action 形式添加的按钮（`qtoolbar.cpp:701–705`）。

您要让自有按钮也跟随，可选的路子有两条，一条是改用 `addAction()` 的路，由工具栏代建的按钮天然跟随，另一条是您自己监听上面的两个信号，手动地做同步。

## 跑一跑配套的工程

入门示例把三种弹出模式摆成了一个工具栏加编辑区的窗口，咱们挨个看。

```bash
cmake -S src/examples/beginner/03-qtwidgets/18-qtoolbutton-beginner -B build/qtoolbutton-beginner
cmake --build build/qtoolbutton-beginner
./build/qtoolbutton-beginner/18-qtoolbutton-beginner
```

这是图形界面的程序，终端里是没有输出的，您看的是窗口本身。工具栏上的保存按钮是 `MenuButtonPopup`，您点主体就在编辑区记一笔默认操作，点箭头弹出的是另存为、保存全部的菜单。撤销和重做按钮走的是 `DelayedPopup`，快速点击时动作照常地执行，按住一秒弹出的就是历史列表。窗口里还有一个切换按钮供您点，工具栏的风格就在两种模式之间来回地切。

进阶示例把正文里的时序做成了可以动手的对照，咱们动手点一遍。

```bash
cmake -S src/examples/advanced/03-qtwidgets/18-qtoolbutton-advanced -B build/qtoolbutton-advanced
cmake --build build/qtoolbutton-advanced
./build/qtoolbutton-advanced/18-qtoolbutton-advanced
```

咱们看到的三个按钮各是一个模式，都连着自己的日志探针。您快速点了 `DelayedPopup` 的按钮，`pressed` 和 `clicked` 两条都到了，而 `pressed` 在前。按住一秒之后菜单弹了出来，`clicked` 是不会来的。`InstantPopup` 的按钮您一点，菜单立刻就弹了出来，日志里落下的是一条 `pressed`，`clicked` 探针从头到尾是不落的，它的标注写着“不应出现”。顶部工具栏的 History 按钮演示 `aboutToShow` 在每次弹出前重建菜单内容，Export 按钮演示的是主体和箭头两类日志分开记。

## 另见

- [速查：QToolButton](/cheatsheet/03-qtwidgets/18-qtoolbutton)，弹出模式、菜单和动作绑定的速查卡。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，表单和对话框底部的按钮，挂了菜单的表现也不一样。
- [手册：QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base)，几种按钮的分工。
- [教程：工具栏里的 QToolButton 和表单底部的 QPushButton](/gui/06-choosing-controls/02-qtoolbutton-versus-qpushbutton)，两种按钮各放在哪。
- [教程：图标旁边要不要写字：识别、歧义与工具提示](/gui/04-type-color-order/15-icon-with-or-without-text)，图标和文字是怎么配的。
- [文档：QToolButton（Qt 6）](https://doc.qt.io/qt-6/qtoolbutton.html)，[QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)，[QAction](https://doc.qt.io/qt-6/qaction.html)，[QMenu](https://doc.qt.io/qt-6/qmenu.html)，[QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)。
