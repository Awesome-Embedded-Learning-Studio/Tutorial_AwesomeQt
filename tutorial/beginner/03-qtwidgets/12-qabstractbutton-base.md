---
title: "QAbstractButton：四个信号、连发与互斥的机制"
description: "一次点击里四个信号按什么顺序到场，程序里 setChecked 走的是哪条路，按住不放 clicked 为什么连发，autoExclusive 的互斥边界画在哪，继承它写自定义按钮要补的活有哪些。行为对照 Qt 6.9.1 源码。"
classes:
  - QAbstractButton
  - QButtonGroup
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QAbstractButton：四个信号、连发与互斥的机制

QAbstractButton 是 QPushButton、QCheckBox、QRadioButton、QToolButton 共同的基类，按下、松开、选中、快捷键这套状态机全是它替子类做好的，子类要补的只剩绘制。您平时点的 QPushButton 在它之上加了对话框的默认按钮，QCheckBox 加了三态，各自的分工写在各字的一页里。

按钮您在基类上就能造，给它开了可选中，把它的信号接进您的槽：

```cpp
auto *btn = new QAbstractButton(this);
btn->setCheckable(true);
connect(btn, &QAbstractButton::toggled, this, &Widget::onToggled);
```

## 一次点击，四个信号按什么顺序到场

您在按钮上按下又松开，四个信号是依次到场的，咱们顺着源码把顺序核一遍。鼠标按下的事件走 `mousePressEvent`，它在命中区内把 `down` 置成了真，随后把 `pressed` 发了出来（`qabstractbutton.cpp:937–953`）。松开的事件走 `mouseReleaseEvent`，指针还在按钮上的时候它就调 `click()`（`qabstractbutton.cpp:974–977`），而 `click()` 里 `nextCheckState()` 翻转了选中态，`toggled` 就是从这里发出的（`qabstractbutton.cpp:345–367`、`qabstractbutton.cpp:616`），接下来的才是 `emitReleased()` 和 `emitClicked()`（`qabstractbutton.cpp:368–376`）。

所以您的槽收到的次序是 `pressed`、`toggled`、`released`、`clicked`，`toggled` 排在 `released` 的前面，您把状态切换的逻辑挂在 `toggled` 上，它比松开的动作本身到得还早。指针按下去又拖出了边界再松手，`released` 是照样发的，`clicked` 就没有了，这一路的对照在教材《按下后移出按钮，用户还有没有机会放弃操作》里做了很细的实验。

## 程序里 setChecked，走的是另一条路

您在代码里写 `setChecked(true)`，它改了选中态并且发出了 `toggled`（`qabstractbutton.cpp:584–627`，`toggled` 的发出点在 616 行），`down` 这个瞬时状态它是碰都不碰的，`clicked` 自然也是没有的。想让您的槽把程序设值和用户的点击分开处理，您把初始化的逻辑接 `toggled`，把用户的动作接 `clicked`，两条路就断不开了。

还有一条边界要留意：互斥组里正在选中的按钮，您用 `setChecked(false)` 是摘不掉的，函数在入口处就返回了（`qabstractbutton.cpp:592–600`）。您想让互斥组换人的话，您得选中另一个来顶上，而不是取消现有的。

## 按住不放，clicked 为什么连发

您调了 `setAutoRepeat(true)` 之后按住按钮不松手，`clicked` 就按您设的间隔连发，做数值加减的按钮靠它就够了。机制全挂在 `down` 上：`setDown(true)` 的时候若 `autoRepeat` 是开着的，基类拿 `autoRepeatDelay` 启动了重复的定时器（`qabstractbutton.cpp:645–655`），定时器每次到点的时候，用 `autoRepeatInterval` 给自己续了期，然后按 `released`、`clicked`、`pressed` 的次序把三个信号各发一遍（`qabstractbutton.cpp:1098–1112`）。默认的值是 300 毫秒的延迟加 100 毫秒的间隔（`qabstractbutton.cpp:30–31`）。

咱们提醒一句，这个定时器的命是拴在 `down` 上的，您一松手它就停了。您要是重写了 `mouseReleaseEvent()` 却忘了调基类的实现，`down` 就清不掉了，连发也就停不下来了，把打开对话框之类的逻辑接在连发的按钮上，弹窗就会一个接一个地冒出来。

## autoExclusive 的互斥，边界画在同一个 parent 上

您不想引入 QButtonGroup 的话，基类自带了一个轻量的互斥，名字就叫 `autoExclusive` 了。您把它打开，按钮选中时会自动取消别的选中，候选的名单是 `queryButtonList()` 从 `parent->findChildren<QAbstractButton *>()` 里筛出来的（`qabstractbutton.cpp:153–174`），筛完剩下的全是同一个 parent 下、同样开着 `autoExclusive` 又没进组的兄弟。互斥因此被严格地圈在一个父容器里，按钮分布在不同容器的时候它就管不到了，您得回到 QButtonGroup。

实际的取消动作发生在 `notifyChecked()` 里，新的按钮选中时它挑出组里已选中的一个，调它的 `setChecked(false)`（`qabstractbutton.cpp:196–212`）。咱们核过入口，程序里调 `setChecked(true)` 也是一样走到这里的（`qabstractbutton.cpp:613–614`），代码设值和用户的点击在互斥上的表现是一致的。互斥组里您要知道选了谁，`autoExclusive` 给不了 `idClicked` 这样的信号，用 QButtonGroup 的 `addButton(btn, id)` 加 `idClicked(int)` 来得更直接。

## 继承它写自定义按钮，绘制和命中区都在子类

您直接继承 QAbstractButton，基类把 `paintEvent()` 留成了纯虚的函数（`qabstractbutton.h:95`），不重写它按钮就是一片空白的，像下文配套工程里的圆形按钮那样，按 `isDown()`、`isChecked()`、`underMouse()` 三个状态画就行了。命中区的事归 `hitButton()` 管，默认的实现把整个矩形都算成了有效区（`qabstractbutton.cpp:887–889`），鼠标按下和松开用的都是它的判定（`qabstractbutton.cpp:944`、`qabstractbutton.cpp:974`）。您做了圆形、六边形之类的非矩形按钮，就把 `hitButton()` 一并重写了，不然圆的四个角点上去也会有反应。

还有一处是容易漏的：焦点策略。QPushButton 出厂就带键盘的焦点，按空格就能触发它的 `clicked`，那是它初始化时照样式的 `SH_Button_FocusPolicy` 设的（`qabstractbutton.cpp:329`），基类的构造同样会走到这一句。您要是拿样式把焦点框盖掉了，键盘的用户就看不出焦点落在了哪，补的办法见手册的 [QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet) 一页的 `:focus` 写法。

## 跑一跑配套的工程

入门示例是咱们给您准备的三区窗口：顶上三个可加粗、斜体、下划线的格式按钮接的是 `toggled`，中间四个调字号的 QRadioButton 由 QButtonGroup 互斥，底下两个圆形的自定义按钮开着 `autoRepeat` 当计数器用。

```bash
cmake -S src/examples/beginner/03-qtwidgets/12-qabstractbutton-base-beginner -B build/12-qabstractbutton-base-beginner
cmake --build build/12-qabstractbutton-base-beginner
./build/12-qabstractbutton-base-beginner/12-qabstractbutton-base-beginner
```

您打开窗口，预览标签的字随格式按钮变粗变斜。点加号的按钮按住不放，数字按您设的间隔往上连跳。两个圆形按钮是方的控件中央画了一个圆，指针点到圆外按下是没反应的，那是 `hitButton()` 把命中区圈在了圆内。

进阶示例是咱们准备的三个三态的自定义按钮，各配了一个状态标签：

```bash
cmake -S src/examples/advanced/03-qtwidgets/12-qabstractbutton-base-advanced -B build/12-qabstractbutton-base-advanced
cmake --build build/12-qabstractbutton-base-advanced
./build/12-qabstractbutton-base-advanced/12-qabstractbutton-base-advanced
```

您每点一下，按钮就在 Unchecked、PartiallyChecked、Checked 的三档里循环，标签跟着换了字。两份程序都是带窗口的图形界面，终端里是没有输出可看的，您看到的就是窗口本身。

## 另见

- [速查：QAbstractButton](/cheatsheet/03-qtwidgets/12-qabstractbutton-base)，属性、信号和常用函数的速查卡。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，对话框默认按钮和带菜单的按钮。
- [手册：QRadioButton](/beginner/03-qtwidgets/19-qradiobutton)，单选按钮的用法。
- [手册：QCheckBox](/beginner/03-qtwidgets/20-qcheckbox)，三态复选框。
- [教程：执行一次命令还是保持一种状态：从 QAbstractButton 看按钮行为](/gui/06-choosing-controls/01-command-or-state-qabstractbutton)，四条信号的出场顺序与 autoExclusive 的生效范围。
- [教程：按下后移出按钮，用户还有没有机会放弃操作](/gui/07-input-and-accessibility/06-press-drag-out-release)，移出边界后各信号的表现。
- [教程：从鼠标按下到预览更新](/gui/02-object-collaboration/03-from-mouse-press-to-preview)，`pressed` 和 `clicked` 谁早谁晚。
- [文档：QAbstractButton（Qt 6）](https://doc.qt.io/qt-6/qabstractbutton.html)，[QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html)。
