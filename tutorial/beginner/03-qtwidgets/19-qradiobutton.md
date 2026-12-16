---
title: "QRadioButton：单选按钮"
description: "QRadioButton 是所有 GUI 框架里最\"看着简单但用起来有坑\"的控件之一。表面上看，它就是一个圆形的选择框——选中就填充一个小圆点，没选就空着。你把它往界面上放几个，同一组里只能选一个，完事。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QRadioButton：单选按钮


## 1. 前言 / 为什么单选按钮不像你想象的那么简单

QRadioButton 是所有 GUI 框架里最"看着简单但用起来有坑"的控件之一。表面上看，它就是一个圆形的选择框——选中就填充一个小圆点，没选就空着。你把它往界面上放几个，同一组里只能选一个，完事。但实际在 Qt 项目中，"同一组"这个概念本身就是一个需要仔细处理的命题。QRadioButton 的互斥机制依赖于 QObject 的 parent-child 层次关系，这意味着如果两个单选按钮的 parent 不同，它们天然就不在同一组——即使它们在视觉上看起来是挨在一起的。当你需要把分布在不同容器中的单选按钮归为一组时，就需要引入 `QButtonGroup` 来手动管理互斥关系。

还有一个容易忽略的点：QRadioButton 的 `toggled(bool)` 信号会在每次选中状态变化时触发，包括"从选中变成取消选中"的情况。如果你只关心"哪个按钮被选中了"而不关心"哪个按钮被取消了"，你需要在信号处理中做判断。这篇文章我们就把 QRadioButton 的四个核心问题讲清楚：Qt 的自动互斥机制是怎么工作的、QButtonGroup 如何跨 parent 实现互斥分组、`toggled(bool)` 信号的正确监听方式，以及如何用 QSS 把默认的方形复选框外观改成真正的圆形按钮。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QRadioButton 和 QButtonGroup 都属于 QtWidgets 模块，链接 Qt6::Widgets 即可，不需要额外引入其他模块。QRadioButton 在所有桌面平台上的行为一致，视觉外观由 QStyle 决定——不同主题下圆点的大小和颜色可能有微妙差异，但交互逻辑完全相同。

## 3. 核心概念讲解

### 3.1 自动互斥：同一 parent 下单选按钮天然互斥

QRadioButton 继承自 QAbstractButton，而 QAbstractButton 内部有一个 `autoExclusive` 属性。对于 QRadioButton，这个属性默认为 true。这意味着：当多个 QRadioButton 拥有同一个 parent Widget 时，它们自动构成一个互斥组——选中其中一个，其他的自动取消选中。

```cpp
auto *container = new QWidget();
auto *layout = new QVBoxLayout(container);

auto *radio1 = new QRadioButton("选项 A", container);
auto *radio2 = new QRadioButton("选项 B", container);
auto *radio3 = new QRadioButton("选项 C", container);

radio1->setChecked(true);  // 默认选中 A

layout->addWidget(radio1);
layout->addWidget(radio2);
layout->addWidget(radio3);
```

这三个按钮的 parent 都是 `container`，所以它们自动互斥。用户点击"选项 B"后，"选项 A"的选中状态会被自动取消。这个过程完全由 Qt 的 QAbstractButton 内部逻辑处理——当一个 `autoExclusive` 为 true 的按钮被 `setChecked(true)` 时，Qt 会遍历 parent 的所有子控件，找到同属 `autoExclusive` 的按钮，把它们全部 `setChecked(false)`。

这里有一个你可能踩的坑：`autoExclusive` 的范围是"同一个 parent 的所有子控件"，而不是"同一个 layout 内的所有控件"。在 Qt 中，layout 不拥有控件——控件是 parent Widget 的子对象。所以如果你把两个 QRadioButton 放在不同的 layout 中，但它们的 parent 是同一个 Widget，它们仍然互斥。反过来，如果你把两个 QRadioButton 放在同一个 layout 中，但它们的 parent 不同（通过 `setParent()` 手动改过），它们就不互斥。

另一个需要注意的地方：`autoExclusive` 只对 QRadioButton 默认为 true。QPushButton 和 QCheckBox 的 `autoExclusive` 默认为 false。如果你想让 QPushButton 或 QCheckBox 也实现类似单选的互斥行为，需要手动调用 `setAutoExclusive(true)`——但说实话，这种需求用 QButtonGroup 来实现更合理。

### 3.2 QButtonGroup 跨 parent 实现互斥分组

自动互斥在面对复杂界面时会遇到一个明显的短板：如果你的单选按钮分布在不同容器中（比如一个在 QGroupBox 里，另一个在 QFrame 里），它们的 parent 不同，自动互斥就失效了。这个时候你需要 `QButtonGroup`。

`QButtonGroup` 是一个不可见的逻辑分组容器——它不会在界面上显示任何东西，只负责管理一组按钮的互斥关系和选中状态。你把按钮 `addButton()` 进同一个 QButtonGroup，无论这些按钮的 parent 是谁，它们都会互斥。

```cpp
auto *group = new QButtonGroup(this);

auto *groupBox1 = new QGroupBox("外观设置");
auto *layout1 = new QVBoxLayout(groupBox1);
auto *lightRadio = new QRadioButton("浅色主题");
auto *darkRadio = new QRadioButton("深色主题");
layout1->addWidget(lightRadio);
layout1->addWidget(darkRadio);

auto *groupBox2 = new QGroupBox("高级设置");
auto *layout2 = new QVBoxLayout(groupBox2);
auto *autoRadio = new QRadioButton("跟随系统");
layout2->addWidget(autoRadio);

// 三个按钮在不同的 QGroupBox 中，parent 不同
// 自动互斥失效，但 QButtonGroup 让它们互斥
group->addButton(lightRadio, 0);
group->addButton(darkRadio, 1);
group->addButton(autoRadio, 2);
```

`addButton()` 的第二个参数是一个可选的整数 ID。给每个按钮分配一个 ID 之后，你可以通过 `group->checkedId()` 快速获取当前选中按钮的 ID，而不用挨个调用 `isChecked()` 来判断。这个 ID 在连接信号时特别方便。

```cpp
connect(group, &QButtonGroup::idClicked, this, [](int id) {
    switch (id) {
        case 0: qDebug() << "选中: 浅色主题"; break;
        case 1: qDebug() << "选中: 深色主题"; break;
        case 2: qDebug() << "选中: 跟随系统"; break;
    }
});
```

`QButtonGroup` 提供了三个选中相关的信号。`idClicked(int)` 在按钮被点击时触发，参数是按钮的 ID。`idToggled(int, bool)` 在按钮的选中状态变化时触发，第一个参数是 ID，第二个参数是是否选中。`buttonClicked(QAbstractButton *)` 跟 `idClicked` 类似，但参数是按钮指针而不是 ID。实际项目中 `idClicked(int)` 用得最多——你只需要一个整数就能确定用户选了什么，代码最简洁。

还有一个细节：当你把按钮加入 QButtonGroup 后，QButtonGroup 会自动把这些按钮的 `autoExclusive` 设为 true。所以如果你之前手动设置过 `autoExclusive`，加入 QButtonGroup 后会被覆盖。

QButtonGroup 默认是互斥的（`exclusive` 属性为 true）。如果你把它设为非互斥（`setExclusive(false)`），它就退化成一个纯粹的按钮集合——每个按钮可以独立选中/取消选中，行为跟 QCheckBox 一样。这个模式用得很少，但偶尔在"允许不选"的场景下有用——因为 QRadioButton 默认是"组内必须有一个被选中"的，而 `setExclusive(false)` 可以实现"一个都不选"的状态。

说到"允许不选"这个话题——QRadioButton 有一个不太直观的行为：一旦组内有一个按钮被选中，用户就无法通过点击来取消选中它（再点一次不会取消）。这是单选按钮的标准行为——它的语义是"从多个选项中选一个"而不是"可以选择或不选"。如果你需要"不选任何选项"的能力，要么在组内加一个"无"或"不适用"的 QRadioButton，要么使用 QButtonGroup 的 `setExclusive(false)` 配合手动状态管理。

### 3.3 toggled(bool) 信号监听状态变化

QRadioButton 从 QAbstractButton 继承了两个常用的信号：`clicked()` 和 `toggled(bool)`。`clicked()` 在按钮被鼠标点击或键盘空格键按下时触发。`toggled(bool)` 在按钮的选中状态发生变化时触发，参数 `true` 表示选中，`false` 表示取消选中。

对于 QRadioButton 来说，`toggled(bool)` 比 `clicked()` 更适合用来监听状态变化。原因是：当用户点击一个单选按钮时，实际上有两个按钮的状态发生了变化——新点击的按钮从"未选中"变为"选中"（toggled 收到 true），之前选中的按钮从"选中"变为"未选中"（toggled 收到 false）。如果你用 `clicked()` 来监听，你只会收到新按钮的信号；如果你用 `toggled()` 来监听，你会收到两个信号。

```cpp
auto *radioA = new QRadioButton("选项 A");
auto *radioB = new QRadioButton("选项 B");

connect(radioA, &QRadioButton::toggled, this, [](bool checked) {
    if (checked) {
        qDebug() << "选项 A 被选中";
    } else {
        qDebug() << "选项 A 被取消选中";
    }
});

connect(radioB, &QRadioButton::toggled, this, [](bool checked) {
    if (checked) {
        qDebug() << "选项 B 被选中";
    }
});
```

你会发现，用 `toggled` 信号时，绝大多数情况下你只关心 `checked == true` 的情况——你只想知道"哪个按钮被选中了"，而不关心"哪个按钮被取消了"。所以在 lambda 中加一个 `if (checked)` 判断是几乎必写的样板代码。

如果你觉得给每个按钮都连一个 toggled 信号太麻烦，QButtonGroup 提供了更优雅的方式。前面提到的 `idClicked(int)` 信号只在按钮被实际点击选中时触发（不会在取消选中时触发），而且直接给你按钮的 ID——这省去了 `if (checked)` 的判断。所以在实际项目中，推荐的模式是：用 QButtonGroup 管理按钮组，连接 `idClicked(int)` 信号，用 ID 来区分选项。

```cpp
auto *group = new QButtonGroup(this);
group->addButton(radioA, 0);
group->addButton(radioB, 1);

// idClicked 只在按钮被选中时触发，参数直接是按钮 ID
connect(group, &QButtonGroup::idClicked, this, [](int id) {
    qDebug() << "用户选中了 ID =" << id;
});
```

有一个特殊情况需要注意：`setChecked()` 是通过代码设置选中状态的，它会触发 `toggled(bool)` 信号，但不会触发 `clicked()` 信号。同样，QButtonGroup 的 `idToggled(int, bool)` 也会被触发，但 `idClicked(int)` 不会被触发——因为按钮不是被"点击"选中的，而是被程序设置选中的。所以如果你需要在代码初始化时就设置默认选中状态，并且不想触发响应逻辑，你需要在 `connect()` 之前调用 `setChecked()`。

### 3.4 自定义样式 QSS 圆形按钮美化

QRadioButton 的默认外观在不同平台上差异比较大。Windows 上是一个小圆形加右侧文字，macOS 上是蓝色填充的圆形，Linux 上取决于主题。大多数情况下默认外观就够了，但如果你需要自定义颜色、大小或者做出更精致的设计，就需要用 QSS 来美化。

QRadioButton 的 QSS 选择器支持几个子控件：`::indicator` 是圆形选择框本身，剩余的空间用来绘制文字。自定义样式时，你主要操作的就是 `::indicator`。

```cpp
radioButton->setStyleSheet(
    "QRadioButton::indicator {"
    "  width: 16px;"
    "  height: 16px;"
    "  border-radius: 8px;"        // 圆形：半径 = 宽度/2
    "  border: 2px solid #BDBDBD;"
    "  background-color: white;"
    "}"
    "QRadioButton::indicator:checked {"
    "  border-color: #1976D2;"
    "  background-color: #1976D2;"  // 选中时整个圆填充蓝色
    "}"
    "QRadioButton::indicator:hover {"
    "  border-color: #90CAF9;"
    "}"
);
```

这段 QSS 把 indicator 设为一个 16x16 的圆形，未选中时白色填充加灰色边框，选中时蓝色填充。`border-radius: 8px` 等于宽度的一半，确保 indicator 是正圆。

如果你想让选中状态保持外圈空心但内部加一个小圆点（类似标准单选按钮的样式），可以用 `background-color` 配合 `border` 来实现——外圈用白色背景加深色边框，选中时在内部绘制一个小圆点。但 QSS 本身不支持"在圆形内部再画一个更小的圆形"这种操作。要实现这个效果，你有两个选择：一是用 QSS 的 `image` 属性直接用图片替换 indicator（提供选中和未选中两种状态的图片），二是子类化 QStyle 并重写绘制逻辑。在实际项目中，用 `image` 属性加 SVG 图标是最简单高效的做法。

```cpp
radioButton->setStyleSheet(
    "QRadioButton::indicator {"
    "  width: 18px;"
    "  height: 18px;"
    "}"
    "QRadioButton::indicator:unchecked {"
    "  image: url(:/icons/radio_unchecked.svg);"
    "}"
    "QRadioButton::indicator:checked {"
    "  image: url(:/icons/radio_checked.svg);"
    "}"
);
```

还有一种常见的做法是把 QRadioButton 美化成"卡片式选择器"——把整个按钮（包括文字区域）做成一个带圆角边框的卡片，选中时边框高亮。这种样式在设置页面和选项表单中很流行。

```cpp
// 卡片式单选按钮（需要给每个按钮单独设置 objectName 以区分样式）
radioButton->setStyleSheet(
    "QRadioButton {"
    "  spacing: 8px;"
    "  padding: 12px 16px;"
    "  border: 2px solid #E0E0E0;"
    "  border-radius: 8px;"
    "  background-color: #FAFAFA;"
    "}"
    "QRadioButton:checked {"
    "  border-color: #1976D2;"
    "  background-color: #E3F2FD;"
    "}"
    "QRadioButton:hover {"
    "  border-color: #90CAF9;"
    "}"
    "QRadioButton::indicator {"
    "  width: 16px;"
    "  height: 16px;"
    "  border-radius: 8px;"
    "  border: 2px solid #BDBDBD;"
    "  background-color: white;"
    "}"
    "QRadioButton::indicator:checked {"
    "  border-color: #1976D2;"
    "  background-color: #1976D2;"
    "}"
);
```

QSS 美化 QRadioButton 时有一个容易被忽略的属性：`spacing`。`QRadioButton { spacing: 8px; }` 控制 indicator 和文字之间的间距。默认的间距在不同 QStyle 下不一样，如果你觉得文字离圆形太近或太远，调整 `spacing` 就行。

## 4. 踩坑预防

第一个坑是 parent 不同导致自动互斥失效。如果你把 QRadioButton 放在不同的 QGroupBox 或其他容器中，它们不会自动互斥。解决方案是用 QButtonGroup 手动分组。这个坑特别隐蔽，因为界面上看起来按钮是挨在一起的，但逻辑上它们不在同一组。

第二个坑是 `toggled(bool)` 在初始化时也会触发。如果你在构造函数中先 `connect()` 再 `setChecked()`，`setChecked()` 会触发 `toggled` 信号，你的处理逻辑会在初始化阶段被执行一次。如果你不希望这样，要么在 `connect()` 之前完成所有 `setChecked()` 调用，要么用一个 `m_initializing` 标志位在信号处理中跳过初始化阶段。

第三个坑是 QRadioButton 的"不可取消选中"行为。一旦组内有一个按钮被选中，用户无法通过点击来取消它。如果你的业务需求是"可以不选任何选项"，加一个"无"选项比改用其他控件更合理。

第四个坑是 QSS 美化时 `::indicator` 的尺寸。如果你在 QSS 中给 indicator 设置了固定宽高，但没有同时设置 `border-radius` 为宽度的一半，indicator 会变成方形而不是圆形——因为 QSS 的 `border-radius` 默认是 0。这是一个细节上的坑，`border-radius` 一定要手动设置。

第五个坑是 QButtonGroup 的 `checkedId()` 在没有任何按钮被选中时返回 -1。如果你在代码中用 `checkedId()` 来获取当前选项，记得处理返回 -1 的情况——否则你的 switch 语句可能走入意外的分支。

## 5. 练习项目

我们来做一个综合练习：创建一个"应用设置"窗口，展示 QRadioButton 的各种用法。窗口左侧是一个 QGroupBox "主题选择"，包含三个 QRadioButton（浅色、深色、跟随系统），它们在同一个 parent 下自动互斥。窗口右侧分为上下两个 QGroupBox，上方的 QGroupBox 叫"语言选择"包含两个 QRadioButton（中文、英文），下方的 QGroupBox 叫"字体大小"包含三个 QRadioButton（小、中、大）。左右两侧的按钮需要用 QButtonGroup 跨 parent 实现互斥——也就是说"主题选择"和"语言选择"的按钮是同一组（虽然分布在不同容器中），"字体大小"是另一组。窗口底部有一个 QLabel 实时显示当前所有选项的状态，以及一个 QPushButton "重置为默认值"。使用 QSS 给所有 QRadioButton 的 indicator 做圆形美化（自定义颜色和尺寸）。

几个提示：跨 parent 互斥用 QButtonGroup；实时状态显示连接 `QButtonGroup::idClicked` 信号；重置默认值用 `group->button(defaultId)->setChecked(true)`；QSS 圆形 indicator 的关键是 `border-radius: width/2`。

## 6. 官方文档参考链接

[Qt 文档 · QRadioButton](https://doc.qt.io/qt-6/qradiobutton.html) -- 单选按钮

[Qt 文档 · QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html) -- 按钮分组

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 按钮基类（autoExclusive / toggled / clicked）

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- 样式系统

---

到这里，QRadioButton 的四个核心问题就全部梳理清楚了。自动互斥机制让你在简单场景下不需要任何额外代码就能实现单选逻辑，QButtonGroup 在复杂界面中提供了跨 parent 的互斥分组能力，`toggled(bool)` 和 `idClicked(int)` 两套信号机制覆盖了从单个按钮到整组按钮的状态监听需求，而 QSS 则让你能把默认外观美化成圆形按钮或卡片式选择器。QRadioButton 看起来是最简单的控件之一，但用好它的互斥分组和状态监听需要的细节比你预想的多不少。

## 进阶：QRadioButton 进阶


入门篇 QRadioButton 基础 把同 parent 的自动互斥、QButtonGroup 跨 parent 分组、toggled 与 idClicked 的取舍连同 QSS 圆形美化过了一遍，摆一组固定的选项够用。[3.18 QToolButton 进阶](18-qtoolbutton) 结尾留了个话头，说互斥的事比入门篇看到的要深。深在哪里，咱们直接看一个会把人问住的场面：同一排 QRadioButton 全部塞进 setExclusive(false) 的 QButtonGroup，照 autoExclusive 默认开着的思路去想，同 parent 的它们还得互斥，要真想多选就得挨个 setAutoExclusive(false)。实际跑起来，两个按钮可以同时亮着，setAutoExclusive 一行都不用写。互斥到底归谁管，答案在官方文档的一句话和 qabstractbutton.cpp 的几行代码里，本篇把它翻出来，动态增删按钮的状态管理、idClicked 与 idToggled 的分工也一并摆开。

笔者把三个容易把人问住的场面摆出来。同一排单选按钮进了非互斥的组，两个同时亮着，autoExclusive 与 exclusive 两个词都指着互斥，第一反应多半是再挨个 setAutoExclusive(false) 补一道保险，补了才发现是白补。设备列表运行时移除当前选中的按钮，checkedId() 变成 -1，拿它当索引用的后续逻辑当场落空。构造函数里 setChecked 设好默认选中，指望 idClicked 的槽刷新详情区，程序跑起来详情区空着，用户点一下才有内容。三个场面各有一套根因，本篇讲三件事：互斥的归属在源码里怎么分派，动态增删按钮时组与按钮的状态怎么分家，idClicked 与 idToggled 怎么分工、整数 ID 的映射怎么管。

### 互斥归组管：进了 QButtonGroup，parent 的扫描轮不上

QButtonGroup 出厂就是互斥的，exclusive 默认为 true，组里同一时间只认一个选中。setExclusive(false) 一调，组这边撒手，不再取消任何人的选中。到这一步都直白，让您拿不准的是另一头：QRadioButton 的 autoExclusive 出厂也是 true，qradiobutton.cpp 的构造函数里一行 setAutoExclusive(true) 白纸黑字，[3.12 QAbstractButton 基类进阶](12-qabstractbutton-base) 讲过它的生效范围是同一个 parent。两个开关都开着，按钮又同 parent 又同组，互斥听谁的？

官方文档在 autoExclusive 的说明里写过一句明话，“The property has no effect on buttons that belong to a button group”，进了组的按钮，autoExclusive 不起作用。机制咱们去 qabstractbutton.cpp 的 notifyChecked 里看：互斥的执行写成一个 if/else，按钮有组，走组分支，组先记下新的选中按钮，组互斥时把旧的选中取消。没有组，才轮到 autoExclusive 分支去扫同 parent 的兄弟。进了组的按钮，parent 扫描那整条路径不会执行。queryButtonList 把界线又补了一道，没进组的按钮扫 parent 找兄弟时，进了组的兄弟会被从候选里剔除。两套机制不叠加，是让位关系，组优先。

咱们拿一个最小的实验直接看结果。两个同 parent 的 QRadioButton 塞进 setExclusive(false) 的组，先后 setChecked(true)，两个都亮着，谁也没取消谁。12 篇给过工程建议，互斥这件事上 autoExclusive 与 QButtonGroup 二选一，本篇把边界划到了源码行上，比当时更清楚：按钮一旦进了组，互斥只由组的 exclusive 说了算，autoExclusive 连候选名单都进不去。想让同 parent 的单选按钮保持互斥，要么一个组都不给它们，要么给一个互斥的组。组不互斥又都进组，就没有互斥，挨个 setAutoExclusive(false) 是多余动作。

咱们把组在运行时切来切去，它不修正现状的脾气就冒出来了。setExclusive 的函数体只有一行赋值，qbuttongroup.cpp 里看得见，切过去时不检查组里谁亮着。非互斥期间攒下的两个选中，切回互斥后照样都亮。互斥要等下一次按钮状态变化才重新执行，而且只取消组记录着的那一个旧选中，另一个多出来的选中没人管，会一直亮到程序去处理它。

互斥的归属按按钮的处境列一张表，您写代码前扫一眼：

| 按钮的处境 | 互斥由谁执行 |
| --------- | --------- |
| 进了组，exclusive 为 true | 组在每次新的选中时取消旧选中 |
| 进了组，exclusive 为 false | 没有互斥，同 parent 也不互斥 |
| 没进组，autoExclusive 为 true（QRadioButton 出厂状态） | 同 parent 的兄弟互相排他 |
| 没进组，autoExclusive 为 false | 没有互斥 |

配套示例第一个分区是动态设备选择器，咱们拿它把归属过一遍。开局传感器 A 选中，点传感器 B，A 自动熄灭，底部信息条的 checkedId 从 0 跳到 1。按一下“切换 Exclusive”按钮把组切到 OFF，再点传感器 A，A、B 同时亮着，checkedId 报 0，非互斥的组不取消旧选中，autoExclusive 又因为按钮进了组而整段不起作用。再点 A 一下，A 熄灭，单选按钮平时点了不能取消的限制跟互斥绑在一起，组不互斥，点一下选中项就把它点灭了。第二个分区把颜色与尺寸六个单选按钮摆进同一个容器，颜色三个进一个组，尺寸三个进另一个组。开局亮着的尺寸选项是“小”，点“大”，熄灭的是“小”，颜色那边的“红色”纹丝不动。六个按钮同一个 parent，光靠 autoExclusive 只能活一个，现在两组互不牵连，组成员身份把 parent 扫描挡在了外面。做表单时多个单选组共用一个容器是安全的，组本身就是界线。

### 动态增删按钮：移除选中的那个，checkedId() 变 -1

静态界面在构造函数里把按钮建齐、进组、连信号，一次完事。设备列表跟着上下线增减，模板列表跟着数据改，选项就得运行时动。动态添加不难，建 QRadioButton，addButton(radio, id) 进组，addWidget 进布局，配套示例用自增计数给每个新设备发 ID，从 0 起往上走，button(id) 随时按 ID 找回按钮。有一个细节值得您记着，新按钮如果在进组前就已经选中，addButton 见到组互斥、按钮又是选中态，会当场执行一次互斥，把组里原来的选中顶掉。想让新选项安静地进组，建它的时候别急着 setChecked。

动态移除才有状态要处理。removeButton 把按钮从组里摘出去，不碰按钮自己的 checked，组这边发现记录着的选中被摘走，直接清空记录，checkedId() 从此报 -1。摘走的按钮马上 deleteLater 倒也罢了，有的场合只是从组里摘出来、控件还留在界面上，按钮亮着选中，组却不认它，两边状态分了家。咱们拿 checkedId() 当索引用的话，-1 得当正常值处理，不能假设它永远有效。补选还是放空是产品决定，设备场景停在一个已经下线的旧设备上，不如自动跳到第一个可用的，配置场景里“无选中”本身可以是合法状态，让用户重选就行。

咱们看配套示例的移除逻辑，它对被移除的正是选中项的情况备了两手：

```cpp
void removeOption(int id)
{
    auto *btn = m_group->button(id);
    if (btn == nullptr) return;

    bool wasChecked = btn->isChecked();
    m_group->removeButton(btn);

    // 从布局中移除并删除
    m_layout->removeWidget(btn);
    btn->deleteLater();

    // 如果被移除的是选中项，需要处理"无选中"的状态
    if (wasChecked) {
        // 方案一：自动选中剩余的第一个按钮
        if (auto *first = m_group->button(0)) {
            first->setChecked(true);
        }
        // 方案二：保持"无选中"状态，让用户重新选择
    }
}
```

补选的写法有一处 ID 上的讲究。方案一里的 button(0) 是按 ID 找按钮，被移除的恰好是 0 号时它返回 nullptr，补选落空，界面停在无选中。配套示例换成 buttons().first()，取组内按钮列表的头一个，跟 ID 怎么分配脱钩，组里还有按钮就一定补得上。咱们把断点停在 removeButton 之后、补选之前，调试器里读 checkedId() 就是 -1，那个值真实存在过，只是被补选立刻盖掉了。信息条上您看到的是换号后的结果，从被移除的号换成剩余头一个的号。

### idClicked 只认点击：程序设的默认选中，槽一次不进

QButtonGroup 的信号成对出现，id 系列带整数参数，button 系列带按钮指针，触发条件两边同一套，qabstractbutton.cpp 的 emitClicked 里 idClicked 与 buttonClicked 挨着连发。入门篇推荐过 idClicked，一个整数就能定位选项，省下指针到业务的转换。id 还是 button 只决定参数形态，触发上的分别藏在 clicked 与 toggled 两个词之间，咱们列一张表：

| 信号 | 参数 | 什么时候发 |
| --------- | --------- | --------- |
| idClicked | int | 真正的点击发生时，鼠标、键盘空格、快捷键都算，程序调 click() 与 animateClick() 也算 |
| buttonClicked | QAbstractButton* | 与 idClicked 同一套触发条件，参数换成按钮指针 |
| idToggled | int 与 bool | 选中状态起了任何变化就发，程序 setChecked 引起的也算 |
| buttonToggled | QAbstractButton* 与 bool | 与 idToggled 同一套触发条件，参数换成按钮指针与选中标志 |

分工落到业务上，咱们按需求挑就行。要区分用户主动选的和程序设置的，连 clicked 系列，初始化的 setChecked 不会惊动它。要响应全部状态变化，改连 toggled 系列，程序设的、用户点的、互斥被连带取消的，全都到。互斥取消旧选中时，旧按钮那条 idToggled(oldId, false) 也会发，连 toggled 的槽记得把 false 的分支也写上，只处理 true 的话，切换一次选中会漏掉半边。

咱们自己给组接上四个信号探针（示例没接，idPressed、idToggled、idReleased、idClicked 各写一行 connect），就能看一次完整点击的信号次序。传感器 A 选中时用户点了传感器 B，到的顺序是 idPressed(B)，然后 idToggled(A, false)、idToggled(B, true) 连着两条，再 idReleased(B)，最后 idClicked(B)。取消旧选中与设置新选中都发生在按下与释放之间。有一个对写槽有利的细节，在 idToggled(A, false) 的槽里读 checkedId()，拿到的已经是 B 的 ID，组在取消旧选中之前就把新选中记好了，中间不存在 checkedId() 报 -1 的空档，槽里尽管放心读。程序 setChecked 切换选中时，来的只有两条 idToggled，顺序同样是旧 false 在前、新 true 在后，pressed、released、clicked 一概没有。

#### 一道调试题：默认选中设好了，详情区却是空的

咱们再看一段初始化代码，程序跑起来详情区一片空白，用户随便点一个选项它才出内容，您先自己找找原因：

```cpp
m_group = new QButtonGroup(this);
m_group->setExclusive(true);
for (int i = 0; i < 3; ++i) {
    auto *radio = new QRadioButton(options[i], this);
    m_group->addButton(radio, i);
}
m_group->button(0)->setChecked(true);  // 想让"基础配置"默认选中

connect(m_group, &QButtonGroup::idClicked, this, [this](int id) {
    detailLabel->setText(optionDetail(id));  // 选中变化时刷新详情区
});
```

咱们把毛病定位到 setChecked 的路径上。idClicked 由 emitClicked 发出，emitClicked 只在点击路径的末尾被调用，setChecked 走的是状态设置路径，从头到尾碰不到它，初始化那次默认选中只发了一条 idToggled(0, true)，槽连的是 idClicked，自然一声不吭。入门篇 3.19 提醒过 setChecked 不触发 clicked，当时它是个免打扰的特性，这里反过来咬了需要刷新的人。修法两条，初始化末尾手动刷一次详情区，或者改连 idToggled，槽里判断 checked 为 true 再刷新，用户点的、程序设的就都接得住了。

剩下的疑问在整数 ID 本身。addButton 的第二个参数给按钮定 ID，任何整数都行，唯独 -1 不行，它是保留值，button() 查不到、id() 查不在组里的按钮、checkedId() 没有选中时，报的都是 -1，setId 收到 -1 会直接忽略。不传第二个参数，组自动分配，从 -2 起往更小的数走，笔者实测连加三个按钮，拿到 -2、-3、-4。自定 ID 用正数，跟自动分配天然错开，官方文档也是这么建议的。ID 不必连续、不必从 0 开始，拿它对齐枚举值或者数据库主键都行，槽里拿到 ID 直接当索引用。

setId 可以在进组之后改 ID，改完旧 ID 立即失效，button(旧ID) 返回 nullptr。代码里要是缓存过按钮的 ID，setId 一调缓存全部作废，ID 的分配与修改收拢到一处，集中在一个枚举或常量定义里管，别散在各个槽里手工发号。两个按钮分到同一个 ID 的话，button() 返回哪一个没有保证，唯一性得咱们自己守：

```cpp
auto *group = new QButtonGroup(this);
auto *r1 = new QRadioButton("A");
auto *r2 = new QRadioButton("B");
auto *r3 = new QRadioButton("C");

group->addButton(r1, 10);  // ID = 10
group->addButton(r2, 20);  // ID = 20
group->addButton(r3, 30);  // ID = 30

group->setId(r2, 25);      // 把 r2 的 ID 从 20 改为 25

qDebug() << group->id(r1);   // 10
qDebug() << group->id(r2);   // 25
qDebug() << group->button(20);  // nullptr（ID 20 已经不存在了）
qDebug() << group->button(25);  // r2
```

配套示例第三个分区摆着选项 X、Y、Z，下面两条计数标签分别连 idClicked 与 buttonClicked。程序启动时选项 X 顶着 setChecked 设的默认选中，两条计数都是 0，程序设置的那次选中，clicked 系列不认。咱们点一下选项 Y，两条计数一起加一，一条报最后 ID，一条报按钮文字，同时到、参数各报各的。idClicked 与 buttonClicked 的差别到参数为止，触发上的区分度在 clicked 与 toggled 之间，选信号时先选系列，再挑参数。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QRadioButton 与 QButtonGroup 属于 QtWidgets 模块，互斥归属与信号次序这两件事都对照 qtbase（Qt 官方源码仓库，QtWidgets 就在其中）核过，示例可在任何支持 Qt 6 的桌面平台上编译运行。

[Qt 文档 · QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html) -- 按钮分组，exclusive 属性和信号说明

[Qt 文档 · QRadioButton](https://doc.qt.io/qt-6/qradiobutton.html) -- 单选按钮，autoExclusive 机制

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 按钮基类，setChecked 的信号触发规则

---

18 篇留下的互斥话头到这里落了地。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/19-qradiobutton-advanced/，可执行文件 19-qradiobutton-advanced）完整玩一轮。切换 Exclusive 按钮按一下，再点第二个设备按钮，两个同时亮的样子对着正文里的归属表看。移除选中的设备，补选把 checkedId 拉回有效值之前，它刚当过一次 -1，调试器停在 removeButton 之后就能看见。信号对比区先看启动时那两个 0，再点一个选项，程序设的选中与用户点的选中，差别就摆在计数上。下一篇 [3.20 QCheckBox 进阶](20-qcheckbox) 讲按钮五连的第四个 QCheckBox，三态的传播、PartiallyChecked 在树形结构里的冒泡、blockSignals 防递归都在那边展开。
