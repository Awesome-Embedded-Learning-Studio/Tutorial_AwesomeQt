---
title: "QRadioButton：互斥归谁管、信号怎么挑、圆点怎么画"
description: "同一排单选按钮为什么互斥，进了 QButtonGroup 之后互斥归谁管，选中的按钮为什么点不掉，toggled 与 clicked 各接什么事，QSS 怎么把方框改成圆点。行为对照 Qt 6.9.1 源码。"
classes:
  - QRadioButton
  - QButtonGroup
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QRadioButton：互斥归谁管、信号怎么挑、圆点怎么画

QRadioButton 管的是“多个选项里挑一个”的选择，您摆几个在同一个 parent 下，它自己就互斥了，不用您写一行分组的代码。挑多项的活归 QCheckBox 管，几个组要各选各的、或者按钮分散在不同的容器里，就得请 QButtonGroup 来画界线了，它的分工写在手册的 [QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base) 一页里。

创建它的时候您把文字和 parent 一起传进去，默认选中的一句 `setChecked(true)` 就够：

```cpp
#include <QRadioButton>
auto *light = new QRadioButton("浅色主题", this);
auto *dark  = new QRadioButton("深色主题", this);
light->setChecked(true);
connect(dark, &QRadioButton::toggled, this, &SettingsWidget::onDarkToggled);
```

互斥本身不用您管，出事的都在边角上：按钮换了 parent 它就不互斥了，进了组互斥听组的，选中的那个点不掉，程序设的选中惊动不了 `clicked`。笔者在本页把这几处挨个走一遍，走完您再看页尾配套的工程。

## 同一个 parent 才互斥，layout 说了不算

您在两个 QGroupBox 里各摆了两个单选按钮，界面上它们挨在一块了，可您点右边的，左边的那一组纹丝不动。互斥的界线其实画在 parent 上，跟 layout 没有半点的关系，因为 layout 在 Qt 里只管摆放的位置，控件照旧是 parent 的子对象。

机制咱们到源码里看。QAbstractButton 出厂的 `autoExclusive` 是 `false`（`qabstractbutton.cpp:143`），QRadioButton 的初始化里有一句 `setAutoExclusive(true)`（`qradiobutton.cpp:35–36`），所以单选按钮天生就是互斥的。按钮被您选中时，`notifyChecked()` 走的是没有组的那个分支，它拿 `queryCheckedButton()` 找同 parent 里已经选中的兄弟，找到了就把旧的熄灭（`qabstractbutton.cpp:196–211`）。候选名单是 `queryButtonList()` 从 `parent->findChildren<QAbstractButton *>()` 里筛出来的（`qabstractbutton.cpp:157–172`），筛掉两类：`autoExclusive` 关着的，和已经进了组的。

所以您想让它们互斥，就把要一组的按钮建在同一个 parent 下。您想让两组各选各的，就给每组一个自己的容器，配套示例里的语言和字号两组就是这么摆的。跨容器要合成一组的话，下一节的 QButtonGroup 就是为它准备的。

## 进了 QButtonGroup，互斥归组管，parent 的扫描轮不上

按钮分散在几个容器里要互斥的话，您建一个 QButtonGroup 把它们 `addButton()` 进去，组的 `exclusive` 出厂就是开着的（`qbuttongroup.cpp:39–41` 的说明与 `qbuttongroup.cpp:103–106` 的实现），组内同时只认一个选中的按钮：

```cpp
auto *group = new QButtonGroup(this);
group->addButton(lightRadio, 0);
group->addButton(darkRadio, 1);
group->addButton(systemRadio, 2);
connect(group, &QButtonGroup::idClicked, this, &SettingsWidget::onThemePicked);
```

两个开关都在的时候互斥听谁的，源码里的写法其实是一根 if/else：按钮有组，它走的就是组分支，组早一步记下新的选中，组互斥的话就把旧的熄灭了。没有组的时候，才轮到 `autoExclusive` 去扫同 parent 的兄弟（`qabstractbutton.cpp:196–211`）。按钮进了组之后，parent 扫描的那整条路都不会执行，`queryButtonList()` 筛候选时又把组员从名单里剔掉了（`qabstractbutton.cpp:163–172`）。两套机制咱们说它们不叠加，是让位的关系，组一进局互斥就归它管了。

组还有个脾气您要知道，`setExclusive()` 的函数体只有一行赋值（`qbuttongroup.cpp:109–113`），它切过去的时候不看组里谁亮着。非互斥期间攒下的两个选中，切回互斥之后照样都还亮着的，互斥要等下一次的选中发生才重新执行。您要在运行时切这个开关，切完就得自己把多余的选中清掉。

互斥的归属咱们列成一张表，您写代码以前扫一眼：

| 按钮的处境 | 互斥由谁执行 |
| --- | --- |
| 进了组，exclusive 开着 | 组在每次新的选中时熄灭旧的 |
| 进了组，exclusive 关着 | 没有互斥，同 parent 的也不互斥 |
| 没进组，autoExclusive 开着 | 同 parent 的兄弟互相排他 |
| 没进组，autoExclusive 关着 | 没有互斥 |

## 选中的按钮点不掉，setChecked(false) 也无效

组里有一个亮着了之后，您再去点它，它是不会灭的，您在代码里对它写的 `setChecked(false)`，它也是不会灭的。单选按钮的语义本来就是从多个里挑一个，空着不挑是 QRadioButton 不给您的状态，您要“允许不选”，就得自己想办法了。

源码里这是两道拦路的判断。您写下的 `setChecked(false)` 收到之后，如果按钮正是组或者 autoExclusive 记着的那个选中，互斥开着的情况下这个调用就直接返回了，什么都不做（`qabstractbutton.cpp:593–601`）。用户点它的路径也一样，`QAbstractButtonPrivate::click()` 里有一句您能对上的注释，写的是互斥组的选中按钮不能被取消，命中了它就把状态翻转换成不换（`qabstractbutton.cpp:348–357`）。

您想让程序接受空着不挑的状态，摆在前面的有两条路。一条路是您组内加一个表示无的选项，用户自己挑它就可以了，另一条路是您 `setExclusive(false)` 之后自己管选中状态，第二个办法多见于动态的列表，用完您要记得切回去，上一节说过它切回去是不清理现场的。

## toggled 接全部的状态变化，clicked 只认点击

您在构造函数里连好 `idClicked` 再写一句默认选中的话，程序跑起来详情区是空的，用户点一下它才有了内容。原因是程序设的选中走的是 `setChecked` 的状态路径，它发的只有 `toggled`（`qabstractbutton.cpp:614–616`），`clicked` 要到点击路径的末尾才发出来（`qabstractbutton.cpp:825–841`），程序设的选中从头到尾碰不到它。

两条信号咱们按需求挑。您要响应一切的状态变化就连 `toggled`，用户点的、程序设的、互斥连带熄灭的旧按钮，全都到您的槽里来。您只关心用户点了哪个的话，就连 `clicked` 或者组的 `idClicked`，初始化的默认选中就不惊动您的业务逻辑：

```cpp
// 初始化时默认选中不触发业务逻辑的写法
connect(group, &QButtonGroup::idClicked, this, &SettingsWidget::onPicked);
group->button(0)->setChecked(true);   // 只有 toggled 到场
onPicked(0);                          // 您想刷一遍初始视图就手动调一次
```

`toggled` 还有次序上的一个讲究，您点新的按钮时，旧按钮的 `toggled(false)` 在前，新的 `toggled(true)` 在后，您的槽只处理 `true` 的话，不写 `if (checked)` 会把取消的那一半也当成选中。

## 移除选中的按钮，checkedId() 报 -1

设备列表跟着上下线增减的时候，您把当前选中的那个从组里摘走，`checkedId()` 从此就报 -1 了，拿它当索引用的后续逻辑当场落空。`removeButton()` 摘按钮的时候，组发现自己记着的选中被摘走了，就调 `detectCheckedButton()` 把记录清空了（`qbuttongroup.cpp:232–237`、`qbuttongroup.cpp:11–20`），-1 就是这么来的。

摘走的按钮要是马上删掉倒还简单，麻烦的是它还留在界面上，按钮亮着选中了，组却不认它了，两边的状态分了家。您拿 `checkedId()` 写逻辑的话，-1 就得当正常的值处理，您判一遍再往下走。补选还是停住是产品的决定，设备的场景不如自动跳到头一个还能用的，配置的场景里空着本身合法，让用户重挑一次就好了。

ID 还有两个细节顺手交代给您。`addButton()` 不传第二个参数的话，组就替您自动发号，从 -2 起往更小的数走（`qbuttongroup.cpp:206–224`），您自己定的 ID 就用正数，跟自动发的天然错开，-1 也是保留的值，`setId()` 收到它是会忽略的。进组之前就已经选中的按钮，`addButton()` 见到互斥的组会当场把组里旧的选中顶掉（`qbuttongroup.cpp:223`），您想让新的选项安静地进组，建它的时候别急着 `setChecked`。

## 圆点怎么画：QSS 的 ::indicator 和 spacing

默认的外观您在多数项目里够用了，要改颜色和尺寸就动 QSS 的 `::indicator` 子控件，圆框靠 `border-radius` 等于宽度的一半，选中的填充靠 `:checked` 伪状态：

```cpp
radio->setStyleSheet(
    "QRadioButton::indicator { width: 18px; height: 18px;"
    "  border-radius: 9px; border: 2px solid #BDBDBD;"
    "  background-color: white; }"
    "QRadioButton::indicator:checked {"
    "  border-color: #1976D2; background-color: #1976D2; }"
    "QRadioButton::indicator:hover { border-color: #64B5F6; }");
```

`border-radius` 您忘了写或者没对上半径的话，圆框就退化成方的了，QSS 里它的默认值是零，这个值您得亲手写。圆框和文字之间的间距归 `QRadioButton { spacing: 8px; }` 管，默认的值各样式不一样，您觉得太挤或太散就调它。您想在圆里画一个小点，这样的样式 QSS 是画不出来的，您用 `image:` 属性给选中与未选中各配一张图，这样是最省事的，整个按钮做成卡片样式的写法在手册的 [QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet) 一页里有。

## 跑一跑配套的工程

您启动它，看到的是一个应用设置的窗口，左边一组主题的选择，右边语言和字号两个组各选各的，底下有一条标签实时显示 `toggled` 信号的变化，整窗的圆点样式由全局的 QSS 统一画：

```bash
cmake -S src/examples/beginner/03-qtwidgets/19-qradiobutton-beginner -B build/qradiobutton-beginner
cmake --build build/qradiobutton-beginner
./build/qradiobutton-beginner/19-qradiobutton-beginner
```

您启动后点到深色主题，浅色主题的圆点自己灭了，底下的信号区记下两条变化，旧的取消在前，新的选中在后。您看到语言和字号两组各住在两个容器里，各挑各的互不牵连，您点字号不会动语言那一组。三个组都进了 QButtonGroup，`idClicked` 汇总到底部的状态条，您切一次选项它就刷一次。

## 另见

- [速查：QRadioButton](/cheatsheet/03-qtwidgets/19-qradiobutton)，创建、分组、信号和样式的速查卡。
- [手册：QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base)，四个信号、连发与互斥的机制。
- [手册：QCheckBox](/beginner/03-qtwidgets/20-qcheckbox)，多选和三态的复选框。
- [手册：QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet)，选择器与伪状态的写法。
- [教程：单选按钮还是下拉框：QRadioButton 与 QComboBox 的可见选项](/gui/06-choosing-controls/04-radiobutton-versus-combobox)，选项摊开还是藏起来各适合什么场景。
- [教程：执行一次命令还是保持一种状态：从 QAbstractButton 看按钮行为](/gui/06-choosing-controls/01-command-or-state-qabstractbutton)，四条信号的出场顺序。
- [文档：QRadioButton（Qt 6）](https://doc.qt.io/qt-6/qradiobutton.html)，[QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html)，[QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)。
