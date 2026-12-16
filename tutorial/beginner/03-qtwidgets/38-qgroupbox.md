---
title: "QGroupBox：分组框"
description: "在 Qt 的控件体系里，QGroupBox 是最容易被忽视的一个。它不像 QPushButton 那样有点击交互，不像 QTableView 那样承载复杂的数据展示，也不像 QProgressBar 那样有动感的视觉效果。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QGroupBox：分组框


## 1. 前言 / 最不起眼但使用频率最高的容器

在 Qt 的控件体系里，QGroupBox 是最容易被忽视的一个。它不像 QPushButton 那样有点击交互，不像 QTableView 那样承载复杂的数据展示，也不像 QProgressBar 那样有动感的视觉效果。它的全部存在感就是一个带标题的边框——把几个相关的控件框在一起，告诉你"这些控件属于同一组"。但如果你翻开任何一个正经的 Qt 桌面应用，你会发现 QGroupBox 几乎无处不在：设置对话框里"网络配置"一组、"显示选项"一组、"快捷键绑定"一组，登录界面里"服务器信息"一组、"认证方式"一组。它做的事情很朴素——视觉分组，但正是这种朴素的组织能力让复杂界面不至于变成一锅乱炖。

QGroupBox 有两个比较有意思的特性值得单独讲。第一个是 setCheckable——把分组框变成一个可勾选的开关，勾选时组内控件全部启用，取消勾选时全部禁用。这个功能在做"高级选项"折叠面板、可选功能开关这种 UI 时特别实用。第二个是嵌套布局——QGroupBox 本身是一个容器，里面可以放任何布局和控件，也可以在布局里再嵌套 QGroupBox。但嵌套的姿势不对很容易搞出边距叠加、间距混乱的问题，这一块我们也会仔细讲清楚。

今天的内容分四个部分：QGroupBox 带标题边框的基本分组容器用法，setCheckable 可勾选分组框的启用/禁用联动机制，setAlignment 标题对齐的控制，以及嵌套布局的正确姿势。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QGroupBox 属于 QtWidgets 模块，链接 Qt6::Widgets 即可，不需要额外依赖。示例代码中用到了 QLabel、QLineEdit、QCheckBox、QRadioButton、QSpinBox、QComboBox、QVBoxLayout、QHBoxLayout、QGridLayout 和 QGroupBox。

## 3. 核心概念讲解

### 3.1 带标题边框的分组容器

QGroupBox 继承自 QWidget，它的核心功能就是在视觉上把一组控件框起来并标注一个标题。使用方式很直接：创建 QGroupBox 对象，通过 setTitle(const QString &) 设置标题文字，然后在 QGroupBox 上设置一个布局，把需要分组的控件放进这个布局里。

```cpp
// 创建一个"网络设置"分组框
auto *networkGroup = new QGroupBox("网络设置");
auto *layout = new QVBoxLayout(networkGroup);

layout->addWidget(new QLabel("服务器地址:"));
layout->addWidget(new QLineEdit);
layout->addWidget(new QLabel("端口号:"));
layout->addWidget(new QSpinBox);

// 把分组框加入主窗口的布局中
mainLayout->addWidget(networkGroup);
```

QGroupBox 默认会在控件外围画一个带圆角的边框，标题显示在边框的左上角（边框线上方，背景色遮住边框线的位置形成"标题嵌入边框"的效果）。这个视觉效果是 QGroupBox 区别于普通 QWidget 容器的关键——普通 QWidget 没有边框也没有标题，视觉上完全不可见。

QGroupBox 的标题可以为空。如果 setTitle("") 或者不调用 setTitle，QGroupBox 仍然会显示边框，但标题区域为空——边框线是完整的矩形，没有"嵌入标题"的缺口。这种用法在一些不需要文字标题但需要视觉分组的场景下很常见。

```cpp
auto *group = new QGroupBox;    // 无标题，只显示边框
auto *group2 = new QGroupBox("");  // 等价于无标题
```

setTitle 和 title() 分别用于设置和读取标题文字。如果你在运行时动态修改了标题，QGroupBox 会自动更新显示，不需要手动触发重绘。

边框的外观可以通过 QSS 进行定制。QGroupBox 的 QSS 支持比较丰富——你可以控制边框的样式、颜色、圆角、标题的字体和位置等。下面是一个常见的自定义样式：

```css
QGroupBox {
    font-weight: bold;
    border: 1px solid #CCCCCC;
    border-radius: 6px;
    margin-top: 10px;
    padding-top: 16px;
}

QGroupBox::title {
    subcontrol-origin: margin;
    subcontrol-position: top left;
    left: 12px;
    padding: 0 6px;
    color: #333333;
}
```

这里面有几个 QSS 属性值得解释。margin-top 给 QGroupBox 顶部留出空间来放标题文字——如果不设 margin-top，标题文字会和边框线重叠在一起。padding-top 控制的是 QGroupBox 内容区域（也就是你放的子控件）距离边框的距离，留够空间才不会让内容控件贴着边框。subcontrol-origin: margin 表示标题的定位基准是 margin 区域（而不是内容区域），subcontrol-position: top left 表示标题放在左上角。left: 12px 控制标题距离左边缘的偏移量。padding: 0 6px 在标题文字左右各留 6px 的间距，避免文字紧贴边框线。

QGroupBox::title 的 subcontrol-position 可以设为 top left、top center、top right 等位置，对应标题在边框上方的左/中/右对齐。但这个 QSS 属性和 setAlignment 是两套机制——setAlignment 在 C++ 层面控制标题对齐，QSS 的 subcontrol-position 在样式层面控制。如果两者同时设置了，QSS 的优先级更高。

### 3.2 setCheckable 可勾选分组框

QGroupBox 有一个很实用但经常被忽略的功能：setCheckable(bool)。设为 true 后，QGroupBox 的标题左侧会出现一个 QCheckBox 风格的勾选框。勾选时，组内的所有子控件处于启用状态；取消勾选时，所有子控件自动变为禁用状态（灰色、不可交互）。

```cpp
auto *proxyGroup = new QGroupBox("使用代理服务器");
proxyGroup->setCheckable(true);
proxyGroup->setChecked(false);  // 默认不勾选

auto *layout = new QVBoxLayout(proxyGroup);
layout->addWidget(new QLabel("代理地址:"));
layout->addWidget(new QLineEdit);
layout->addWidget(new QLabel("端口:"));
layout->addWidget(new QSpinBox);
```

上面这段代码创建了一个"代理设置"分组框。默认不勾选时，组内的 QLineEdit 和 QSpinBox 都是灰色禁用的，用户无法输入。勾选后，所有子控件自动变为可用。这个"勾选 → 子控件启用、取消 → 子控件禁用"的联动是 QGroupBox 内部自动处理的——它通过遍历所有子控件并调用 setEnabled(checked) 来实现，不需要你手动写代码。

setChecked(bool) 设置勾选状态，isChecked() 读取当前状态。toggled(bool) 信号在勾选状态变化时触发（和 QCheckBox 的信号同名，行为一致）。你可以在 toggled 信号的槽函数里做一些额外的逻辑——比如取消勾选时清空输入框的内容，或者勾选时设置默认值。

```cpp
connect(proxyGroup, &QGroupBox::toggled, this,
        [this](bool checked) {
    if (!checked) {
        // 取消勾选时清空输入
        m_proxyAddressEdit->clear();
        m_proxyPortSpin->setValue(8080);
    } else {
        // 勾选时设置默认代理地址
        m_proxyAddressEdit->setText("127.0.0.1");
    }
});
```

这里有一个容易踩的坑：setCheckable(true) 但 setChecked(true) 时（即默认勾选），子控件都是启用的。setCheckable(true) 且 setChecked(false) 时（即默认不勾选），子控件都是禁用的。但如果你在代码里手动调用了某个子控件的 setEnabled(true)，它在当前分组框不勾选的情况下也会被启用——QGroupBox 的启用/禁用联动只在 toggled 信号触发时生效，不会持续监听子控件的 enabled 状态变化。如果你之后需要精确控制单个子控件的启用状态，建议不用 setCheckable，改为手动用 QCheckBox + toggled 信号来管理。

另外一个细节是 setCheckable 的默认值为 false——也就是说普通的 QGroupBox 是不可勾选的，只显示边框和标题，没有勾选框。只有显式调用 setCheckable(true) 才会添加勾选框。checkable() 方法可以查询当前是否可勾选。

setCheckable 在一些 UI 模式下的表现略有不同。如果你的 QGroupBox 使用了自定义 QSS 并且覆盖了 QGroupBox::indicator（勾选框的样式），你需要自己绘制 indicator 的勾选/未勾选状态。默认的 indicator 使用平台原生的 QCheckBox 风格——Windows 上是一个小方框，macOS 上是一个圆形勾选框。

### 3.3 setAlignment 标题对齐

setTitle 在默认情况下显示在边框的左上角。但你可以通过 setAlignment(Qt::Alignment) 来改变标题的对齐位置。支持的对齐方式包括 Qt::AlignLeft（左对齐，默认）、Qt::AlignHCenter（水平居中）、Qt::AlignRight（右对齐），以及按位组合的 Qt::AlignLeft | Qt::AlignTop 等等。

```cpp
auto *group = new QGroupBox("标题");

group->setAlignment(Qt::AlignLeft);      // 左对齐（默认）
group->setAlignment(Qt::AlignHCenter);   // 居中
group->setAlignment(Qt::AlignRight);     // 右对齐
```

setAlignment 只影响标题文字的水平对齐，不影响垂直位置——标题始终在边框上方。alignment() 方法返回当前的对齐方式。

实际使用中，setAlignment(Qt::AlignHCenter) 是最常见的变体——有些 UI 设计规范偏好分组框标题居中显示。Qt::AlignRight 很少用到，但在某些从右到左（RTL）语言布局下可能会用到。

setAlignment 和 QSS 的 QGroupBox::title 的 subcontrol-position 会互相影响。如果 QSS 中设置了 subcontrol-position: top center，而 C++ 中 setAlignment(Qt::AlignLeft)，最终表现取决于 QSS 引擎的优先级。一般建议只在一处设置对齐方式，不要同时用 C++ 和 QSS 控制——容易造成混乱。

还有一个相关的属性是 setFlat(bool)。设为 true 后，QGroupBox 不显示边框，只显示标题。这种"扁平"模式下分组框的视觉存在感很弱，适合在不想要边框但想保留分组标题的场景下使用。

```cpp
auto *group = new QGroupBox("高级选项");
group->setFlat(true);  // 不显示边框，只显示标题
```

isFlat() 查询当前的扁平模式状态。setFlat 后 QGroupBox 的 QSS 边框样式不再生效，但标题样式仍然有效。扁平模式配合 setCheckable 使用时，勾选框仍然显示在标题旁边。

### 3.4 嵌套布局的正确姿势

QGroupBox 作为容器，可以嵌套使用——一个 QGroupBox 的布局中包含另一个 QGroupBox。这种嵌套在复杂的设置界面中非常常见：外层是"网络设置"分组框，内层嵌套"代理设置"和"DNS 设置"两个子分组框。

嵌套布局最大的问题是边距叠加。QGroupBox 默认有 contentsMargins（内边距），默认值大约是 (9, 9, 9, 9) 像素。如果你在 QGroupBox 里再放一个 QGroupBox，外层的内边距加上内层的内边距，再加上边框的宽度，叠加起来可能有 20-30 像素的浪费空间。嵌套三层以上时界面就会显得非常"空"，控件只占中间一小块。

解决方案是手动控制每层 QGroupBox 的 contentsMargins。外层保持默认或者适当加大，内层的 margins 要缩小——特别是嵌套层数较多时，内层 QGroupBox 的 margins 可以设为 (4, 4, 4, 4) 甚至 (2, 2, 2, 2)。

```cpp
// 外层分组框
auto *outerGroup = new QGroupBox("系统设置");
outerGroup->setContentsMargins(12, 16, 12, 12);

// 内层分组框（缩小边距）
auto *networkGroup = new QGroupBox("网络配置");
networkGroup->setContentsMargins(8, 12, 8, 8);

auto *displayGroup = new QGroupBox("显示选项");
displayGroup->setContentsMargins(8, 12, 8, 8);

auto *outerLayout = new QVBoxLayout(outerGroup);
outerLayout->addWidget(networkGroup);
outerLayout->addWidget(displayGroup);
```

QSS 中的 padding 和 C++ 的 contentsMargins 是叠加关系——QSS 的 padding 作用在边框内部，contentsMargins 作用在内容区域外围。如果你用 QSS 给 QGroupBox 设了 padding: 16px，再加上 C++ 的 contentsMargins(9, 9, 9, 9)，实际的内边距是 16 + 9 = 25 像素。嵌套时这个问题会更严重。建议在 QSS 中把 padding 设为 0 或者很小的值，把边距控制权交给 C++ 的 contentsMargins。

另外一个常见的嵌套问题是 spacing（布局间距）。QVBoxLayout 和 QHBoxLayout 默认的 spacing 大约是 6-8 像素。嵌套布局中，每一层布局的 spacing 都会在视觉上产生间隔。如果你觉得子分组框之间的间距太大，可以手动设 layout->setSpacing(4) 来缩小。

```cpp
auto *outerLayout = new QVBoxLayout(outerGroup);
outerLayout->setSpacing(8);  // 子分组框之间的间距

auto *innerLayout = new QVBoxLayout(networkGroup);
innerLayout->setSpacing(4);  // 网络配置组内控件间距更紧凑
```

最后一个关于嵌套的建议是：不要嵌套超过三层 QGroupBox。三层以上时界面会变得非常嵌套和空旷，用户体验很差。如果确实需要组织大量控件，考虑使用 QTabWidget（标签页切换）或者 QScrollArea + 扁平布局来替代深层嵌套。

## 4. 踩坑预防

第一个坑是 contentsMargins 和 QSS padding 叠加导致内边距过大。嵌套 QGroupBox 时一定要检查每一层的实际内边距，必要时手动设 setContentsMargins 或者 QSS 中设 padding: 0。

第二个坑是 setCheckable(false) 不会自动恢复子控件的 enabled 状态。如果你先 setCheckable(true) 再 setCheckable(false)，子控件的 enabled 状态停留在最后一次 toggled 信号触发的状态——不会自动恢复为全部 enabled。如果需要恢复，手动遍历子控件调用 setEnabled(true)。

第三个坑是 QGroupBox 的标题在 QSS 自定义时容易和 C++ 的 setAlignment 冲突。建议只在一处控制标题对齐——要么只用 setAlignment，要么只用 QSS 的 subcontrol-position，不要两处都设。

第四个坑是 setFlat(true) 后 QSS 中的边框样式不生效。flat 模式下 QGroupBox 不画边框，QSS 中的 border 属性被忽略。如果需要在扁平模式下加下划线之类的视觉分隔，需要用 QSS 的 border-bottom 或者额外的 QFrame 来实现。

第五个坑是嵌套层级过多导致界面空旷。QGroupBox 每层都有边框和内边距，嵌套三层以上控件区域会被严重压缩。如果界面复杂到需要三层以上分组，建议改用 QTabWidget 或者折叠面板。

## 5. 练习项目

我们来做一个综合练习：创建一个"应用设置"对话框，包含多个 QGroupBox 分组。窗口分为三个主要分组区域："基本设置"分组包含用户名 QLineEdit、语言选择 QComboBox、自动启动 QCheckBox；"网络配置"分组是一个 setCheckable(true) 的可勾选分组框，勾选后启用内部的代理地址 QLineEdit 和端口 QSpinBox；"界面偏好"分组嵌套了两个子分组框"主题设置"和"字体设置"，每个子分组框内各有自己的控件。外层分组框使用正常的内边距，内层子分组框缩小内边距避免空间浪费。所有 QGroupBox 通过 QSS 统一设置为蓝色边框、标题加粗的视觉风格。

提示：可勾选分组框通过 setCheckable(true) + setChecked(false) 实现，组内控件的启用/禁用是自动联动的。嵌套时内层 QGroupBox 调用 setContentsMargins(6, 14, 6, 6) 缩小边距。

## 6. 官方文档参考链接

[Qt 文档 -- QGroupBox](https://doc.qt.io/qt-6/qgroupbox.html) -- 分组框控件

[Qt 文档 -- QLayout](https://doc.qt.io/qt-6/qlayout.html) -- 布局基类（contentsMargins 和 spacing 的文档）

---

到这里，QGroupBox 的核心用法就全部讲完了。它虽然只是一个"带标题边框的容器"，但 setCheckable 让它能充当整组启用/禁用的开关，setAlignment 和 QSS 让标题的视觉位置灵活可控，嵌套布局在合理控制边距的前提下可以组织出层次分明的复杂界面。QGroupBox 不是什么高深的控件，但它是 Qt 界面布局的"骨架"——几乎所有需要把控件分组呈现的界面都会用到它。掌握它的边距控制、可勾选联动和 QSS 定制，你就能把设置对话框、选项面板这类常见界面做得整洁有序。

## 进阶：QGroupBox 进阶


[3.37 QCalendarWidget 进阶](37-qcalendarwidget) 收尾时咱们预告过容器家族，QGroupBox 把一组控件圈进一个带标题的框里。框和标题都不复杂，门道藏在几处不起眼的地方：标题旁的勾选框根本没有对应的对象，取消勾选时禁用是挨个落到子控件头上的，标题里的 & 记号另握着一条送焦点的通路。咱们对着 6.9.1 源码把几处都翻出来，源稿在禁用传播和 flat 边距上偏得最远，正文按源码改准。

咱们把默认状态照源码记一遍。标题为空、标题左对齐、flat 关闭、不可勾选，私有位 checked 却是 true，出处（qgroupbox.cpp 第 176-188 行），尺寸策略用 QSizePolicy::GroupBox 这个专用档，出处第 187-188 行。正文引用以 qgroupbox.cpp 为主，绘制侧补 qcommonstyle.cpp 的行号，样式表侧补 qstylesheetstyle.cpp 的行号。

### 勾选框是画上去的，没有一个真的 QCheckBox 对象

咱们从绘制管线看起。paintEvent 的活儿很薄，建一个 QStylePainter，填一个 QStyleOptionGroupBox，再调 drawComplexControl 交给样式，出处（qgroupbox.cpp 第 278-284 行）。勾选框没有子控件身份，initStyleOption 只是把 SC_GroupBoxCheckBox 加进 subControls，把 State_On 或 State_Off 写进 state，出处第 80-86 行，实际下笔的是 common style 侧的 PE_IndicatorCheckBox，出处（qcommonstyle.cpp 第 3839-3845 行）。所以您在对象树上找不到它，findChild 按类型找 QCheckBox 永远拿回空指针。有个细节值得多看一眼，_q_setChildrenEnabled 上方的注释还在说 “except the qt_groupbox_checkbox”，源码里早就没这个对象了，注释留着旧世界的名字，出处（qgroupbox.cpp 第 618-621 行）。

点击判定靠命中测试，不走任何按钮信号。鼠标按下时 mousePressEvent 拿 hitTestComplexControl 算出按在哪个子控件上，按中 SC_GroupBoxCheckBox 或 SC_GroupBoxLabel 都算压下，出处（qgroupbox.cpp 第 672-676 行），抬起时 release 侧再测一次，两回都落在标题区域才触发 click，出处第 716-721 行。hover 同样只认 checkable 分组框的标题与勾选框，出处第 313 行。键盘也能触发同样的切换，您在分组框有焦点时按下空格，KeyPress 记下 pressedControl，KeyRelease 才完成切换，键位来自平台的 ButtonPressKeys 主题提示，出处第 329-349、727-738 行。

QSS 的定制入口也在这里。样式表把 SC_GroupBoxLabel 映射成 ::title，把 SC_GroupBoxCheckBox 映射成 ::indicator，出处（qstylesheetstyle.cpp 第 266-267 行），勾选框最终仍走 PE_IndicatorCheckBox 绘制，出处第 3259-3265 行，您写 QGroupBox::indicator 的宽度规则就能改勾选框尺寸，写 ::title 的规则能管标题文字。

标题文字的颜色另有一个样式提示口子。调色板没给 WindowText 设画刷时，initStyleOption 会去问样式提示 SH_GroupBox_TextLabelColor，把结果存进 option.textColor，出处（qgroupbox.cpp 第 88-91 行）。您自绘时想跟平台风格保持一致，读这个字段比硬编码颜色稳妥。

### 取消勾选是挨个禁用子控件，您手动禁用的会保住

setChecked 的路径咱们全程跟一遍。状态翻过来后，_q_setChildrenEnabled 遍历 children()，对每个子控件直接调 setEnabled(false)，出处（qgroupbox.cpp 第 601-616、622-639 行）。分组框自己不禁用，它得保持可用，不然下一次勾选就没人接了。您手动 setEnabled(false) 过的子控件另有保护，禁用方向上已经禁用的控件被跳过，启用方向上带着 WA_ForceDisabled 标记的也被跳过，出处第 629-635 行，勾选轮回几轮，您压住的那几个都不会被拉起来。

后加的子控件也有人管。childEvent 在控件加入或抛光时看一眼分组框状态，未勾选就把新来的禁用，出处（qgroupbox.cpp 第 357-380 行）。还有一处联动容易被漏看，整个分组框被外部禁用再启用后，changeEvent 的 EnabledChange 分支会在未勾选的状态下把子控件再压回禁用，出处第 645-650 行。嵌套的场景咱们照源码推一遍：外层取消勾选时，内层分组框作为普通子控件被 setEnabled(false)，内层的 checked 位原样保留，外层恢复后内层接着用之前的勾选状态，想让外层连带清掉内层，得您自己在 toggled 槽里写。

打开 checkable 这个动作本身也有副作用。setCheckable(true) 会顺带 setChecked(true)，保证子控件开箱可用，同时把焦点策略设成 StrongFocus，关掉 checkable 时退回 NoFocus，出处（qgroupbox.cpp 第 521-548 行）。您后面想用 focusPolicy 微调键盘行为，记得这里被动过手脚。isChecked 的实现也顺手看一眼，checkable 为假时它永远返回假，私有位 checked 再真也不算数，出处第 557-561 行。

子控件的内容它一概不碰。禁用传播只管 enabled 一层，输入框里的文字、下拉框的当前项都留在原地，取消勾选再勾回来，现场原样恢复。要不要在取消时清空内容是业务决定，咱们建议保留，用户关掉一组选项多半是暂时不用，内容没了才让人恼火，真要清就在 toggled 槽里自己动手。

焦点不用担心。源稿说禁用后焦点留在原处、光标还在闪，笔者在 QWidget 这一层查了实证：禁用一个持有焦点的控件时，setEnabled_helper 会把焦点交给焦点链上的下一个可停靠目标，交不出去才 clearFocus，出处（qwidget.cpp 第 3407-3410 行）。挨个禁用的路径正好挨个走完这套交接，toggled 槽里再补 setFocus 属于多余的保险。

### 标题里的 & 记号把焦点递给选中的单选按钮

setTitle 每次都重新抓助记符。标题变了就释放旧的快捷号，再拿 QKeySequence::mnemonic 解析标题抓新号，出处（qgroupbox.cpp 第 191-209 行）。触发时 event() 的 Shortcut 分支分两路，不可勾选的分组框走 _q_fixFocus 送焦点，可勾选的直接 click 切换再给自己 setFocus，出处第 291-302 行。同样一个 Alt 加字母，勾选与否行为完全两样，您做表单时得想清楚标题给谁用。

_q_fixFocus 的挑法，笔者把代码读了一遍：它沿着 nextInFocusChain 把分组框的后代扫一圈，只收带 TabFocus 且可见的控件，选中状态的 QRadioButton 排在最前，出处第 390-419 行。设计意图贴合典型用法：一组互斥的单选按钮住在分组框里，Alt 加标题字母直接落到您选中的那一项上。分组框自己拿到焦点时，focusInEvent 在 NoFocus 策略下也走同一套挑选，出处第 437-445 行。

标题对齐只有水平方向几档，setAlignment 改完触发重绘加几何重算，值经 initStyleOption 的 textAlignment 传给样式，出处第 260-266、72 行。想让标题靠右或居中就在这里设，垂直位置归样式管，您插不上手。

### flat 只画顶部一条线，内容边距却停在旧状态

flat 的外观变化发生在绘制原语那一层。PE_FrameGroupBox 看到 Flat 标记就只画顶部一条阴影线，非 flat 画整圈阴影矩形，出处（qcommonstyle.cpp 第 410-424 行）。子控件矩形同样看这个标记，flat 时 frameWidth 取 0、标题左右缩进取 0，非 flat 时标题上下边距写死为 8、frameWidth 取 PM_DefaultFrameWidth，出处第 4391-4403 行。flat 瘦身之后剩的就是顶部一条线，标题为空时线还在，分组框在视觉上只剩一根头发，您调试布局时别把它当成不存在的容器。这一段说的是 common 一系样式的行为，Fusion 把 PE_FrameGroupBox 整个换成边框贴图，不认 Flat 标记，Linux 默认就是 Fusion，flat 切过去画的是整圈圆角边框，您以本机样式实测为准。

边距的更新有个反直觉的地方。内容边距由 calculateFrame 拿 SC_GroupBoxContents 算出来，一次写进 setContentsMargins，出处（qgroupbox.cpp 第 424-433 行），可 setFlat 只做 updateGeometry 加 update，不回头重算边距，出处第 494-502 行。运行时把 flat 切来切去，子控件区域还停留在算边距那一刻的形态，要等字体或样式变更触发 changeEvent 才重算，出处第 651-657 行。您真需要运行时切 flat，就自己调一把 setContentsMargins 把两种形态对齐，别指望它自动跟。

### 标题宽度记在 minimumSizeHint 里

QGroupBox 没有覆写 sizeHint，覆写的是 minimumSizeHint。标题文字宽度加一个空格宽度做底，checkable 再叠上指示器宽度与间距，高度取文字与指示器的较大者，出处（qgroupbox.cpp 第 451-469 行）。切换 checkable 同样牵动几何，两条路径都调了 updateGeometry，出处第 533、539 行，勾选框加进标题后最小尺寸跟着长。setTitle 本身也不轻，文字一变就 update 加 updateGeometry，布局系统跟着把脏标记往上冒，出处第 203-204 行，calculateFrame 也被顺带重跑，内容边距跟着标题走，出处第 201 行。您拿标题当状态栏用，一秒一改 “已启用 3/5” 式的计数，每秒都是一轮几何重算，紧凑布局里能感觉到。省事的办法是给分组框一个够宽的 setMinimumWidth，标题在宽度里怎么变，布局都懒得重排。

### 接管 paintEvent 就接管了全部视觉

默认那套 “标题嵌在边框线上” 的效果，咱们看它怎么实现。drawComplexControl 画框之前把标题矩形（勾选时连勾选框一起）从绘制区域里减掉，再带着裁剪区画 PE_FrameGroupBox，线遇到标题就断，出处（qcommonstyle.cpp 第 3790-3818 行）。示例里换成拿窗口背景色的小矩形压在边框线上，是同一视觉的另一条实现路，两条都走得通。

咱们看示例的骨架（checkable_group_box.cpp 第 60-98 行）：

```cpp
QStyleOptionGroupBox option;
initStyleOption(&option);

const int titleHeight = fontMetrics().height();
QRect frameRect = rect();
frameRect.setTop(frameRect.top() + titleHeight / 2);
painter.drawRoundedRect(frameRect, kCornerRadius, kCornerRadius);

QRect titleBoundingRect = fontMetrics().boundingRect(title());
titleBoundingRect.adjust(-kTitlePadding, -kTitleVerticalPadding,
                         kTitlePadding, kTitleVerticalPadding);
painter.fillRect(titleBoundingRect, palette().window().color());
painter.drawText(titleBoundingRect, Qt::AlignCenter, title());
```

initStyleOption 把标题、对齐、勾选状态、hover 全部填好，出处（qgroupbox.cpp 第 62-95 行），示例里边框颜色跟着 isChecked 分两态，读的就是 option.state 里的 State_On。接管之后 QSS 的 border 一类规则不再落地，那些规则靠 QStyleSheetStyle 在 drawComplexControl 里生效，您把绘制全揽下来，样式表就没口子可进了。微调边框颜色这类活能走 QSS 就走 QSS，想要圆角、渐变、标题背景条一类样式表表达不了的效果，再动手重写。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QGroupBox 在 QtWidgets，绘制侧的 QStyleOptionGroupBox 与 QStyle 同在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QGroupBox](https://doc.qt.io/qt-6/qgroupbox.html) -- 分组框控件，checkable、flat、title、alignment 属性与信号说明

[Qt 文档 · QStyleOptionGroupBox](https://doc.qt.io/qt-6/qstyleoptiongroupbox.html) -- 绘制选项结构体，自定义 paintEvent 时的数据源

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- 样式基类，CC_GroupBox、SC_GroupBoxCheckBox 与 PE_IndicatorCheckBox 的定义处

[Qt 文档 · QWidget::enabled](https://doc.qt.io/qt-6/qwidget.html#enabled-prop) -- 启用属性，禁用与焦点交接的机制说明

[Qt 文档 · QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html) -- 键序列，mnemonic 对标题助记符的解析

---

分组框到这就拆完了，下一程咱们去翻页签，QTabWidget 把一组组控件叠进同一块地盘，每层只露一个标题，入口在 [3.39 QTabWidget 进阶](39-qtabwidget)。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/38-qgroupbox-advanced/，可执行文件 38-qgroupbox-advanced）。构造里标题设成 “代理设置”，setCheckable 一开，勾选态与 StrongFocus 策略跟着进来，出处（checkable_group_box.cpp 第 44-53 行）。paintEvent 里圆角框配背景条压线，边框和标题颜色都分勾选两态，出处第 60-98 行。取消勾选时输入内容原样保留，窗口里另有一个分组框外的对照控件，取消前后它都不受影响，出处（main.cpp 第 20-46 行）。

完成标准照旧。勾选框为什么 findChild 找不到、它由谁画在哪一步，您指得出行号。取消勾选时您手动禁用的子控件会不会被拉起来、依据是哪个标记，您答得上来。标题里写了 & 之后，Alt 加字母在可勾选与不可勾选两种分组框上各做什么，您不跑程序就能推。运行时切 flat 为什么内容边距不动，您说得出来。
