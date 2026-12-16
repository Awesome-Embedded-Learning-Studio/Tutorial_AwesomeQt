---
title: "QCommandLinkButton：命令链接按钮"
description: "如果你用过 Windows Vista 之后的系统对话框，你一定见过这种控件：一个扁平的蓝色文字链接，下面跟了一行灰色的小字作为描述说明，点击之后触发某个操作。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QCommandLinkButton：命令链接按钮


## 1. 前言 / 为什么会有这样一个按钮

如果你用过 Windows Vista 之后的系统对话框，你一定见过这种控件：一个扁平的蓝色文字链接，下面跟了一行灰色的小字作为描述说明，点击之后触发某个操作。这就是 Windows Vista 时代引入的"命令链接"（Command Link）控件——微软当时在设计 Aero 界面风格时，希望用一种比传统 QPushButton 更具"引导性"的方式来呈现向导对话框中的功能选项。传统的 QPushButton 只有一行文字，用户需要读完按钮标题才能理解它的含义；而命令链接按钮在主标题下方额外提供了一行描述文字，让用户在不点开任何东西的情况下就能快速了解每个选项的详细含义。

Qt 提供了 QCommandLinkButton 来对应这种 Windows 原生控件。说实话，QCommandLinkButton 在 Qt 的按钮家族里算是存在感最低的一个——很多开发者甚至不知道 Qt 里有这么个控件。但它在特定场景下确实有用：当你需要设计一个"选择接下来要做什么"的向导页面时，用 QCommandLinkButton 来展示各个选项比堆一堆 QPushButton 清晰得多。这篇文章我们就把 QCommandLinkButton 的核心用法讲清楚：外观与描述文字的设置、它在向导对话框中的应用场景、以及跨平台下的外观差异处理。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QCommandLinkButton 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QCommandLinkButton 在 Windows 平台上会使用原生风格绘制（Vista 及以上版本），在其他平台上会回退到 Qt 的通用 QStyle 绘制——这意味着它在 Linux 和 macOS 上的外观跟 Windows 上有明显的差异，后面我们会详细讨论这个问题。

## 3. 核心概念讲解

### 3.1 外观构成：主标题与描述文字

QCommandLinkButton 的外观由三部分构成：主标题（title）、描述文字（description）、以及一个指向右方的箭头图标。主标题就是按钮的文字，通过 `setText()` 设置，跟 QPushButton 一样。描述文字是 QCommandLinkButton 相比 QPushButton 独有的部分，通过 `setDescription()` 设置。描述文字会显示在主标题的下方，字体更小、颜色更浅，用来补充说明这个选项的具体含义。

```cpp
auto *installBtn = new QCommandLinkButton(
    "安装",
    "将程序安装到本地硬盘，推荐大多数用户选择此选项");
```

这段代码创建了一个命令链接按钮，主标题是"安装"，下面跟了一行描述"将程序安装到本地硬盘……"。你还可以在构造之后单独设置这两个属性：

```cpp
auto *btn = new QCommandLinkButton();
btn->setText("修复");
btn->setDescription("检测并修复当前安装中的问题，不会删除用户数据");
```

描述文字的内容没有硬性的长度限制，但实际使用中你应该把描述控制在两到三行以内——太长的描述会撑高按钮，让界面变得不紧凑。如果描述文字超出了按钮的宽度，Qt 会自动换行。

我们来看一下 QCommandLinkButton 的继承关系。QCommandLinkButton 继承自 QPushButton，所以它拥有 QPushButton 的全部能力——clicked 信号、setDefault、setMenu、setIcon 等等都可用。但 QCommandLinkButton 不支持 setFlat()（调用了也没效果），因为它本身就是"扁平"风格的设计。QCommandLinkButton 的绘制完全由 QStyle 控制，它使用了 `PE_PanelButtonCommand` 这个独立的绘制元素，而不是 QPushButton 使用的 `PE_PanelButtonCommand` 的基础绘制。

### 3.2 向导对话框中的应用场景

QCommandLinkButton 最经典的使用场景是向导对话框（QWizard）中的功能选择页面。在这种场景下，用户需要从几个选项中选一个——比如安装程序中的"安装""修复""卸载"三个选项。传统做法是用三个 QPushButton 排成一列，每个按钮上只有简短的标题。但用 QCommandLinkButton 的话，每个选项都能附带一段说明文字，用户不需要挨个点击或查看 tooltip 就能理解每个选项的差异。

我们来设计一个完整的向导选择页面。假设我们正在做一个"数据库迁移向导"，第一步需要用户选择迁移方式——从本地文件导入、从远程服务器拉取、还是手动配置连接参数。三种方式的操作复杂度和风险各不相同，用户在做选择时需要了解每种方式的大致流程——这正是 QCommandLinkButton 的用武之地。

```cpp
auto *layout = new QVBoxLayout(this);

auto *localBtn = new QCommandLinkButton(
    "从本地文件导入",
    "选择一个 SQL 转储文件（.sql / .dump），适合离线环境或小规模数据迁移");
localBtn->setIcon(style()->standardIcon(QStyle::SP_DirOpenIcon));

auto *remoteBtn = new QCommandLinkButton(
    "从远程服务器拉取",
    "连接到源数据库服务器并直接传输数据，适合大规模数据迁移");
remoteBtn->setIcon(style()->standardIcon(QStyle::SP_ComputerIcon));

auto *manualBtn = new QCommandLinkButton(
    "手动配置连接参数",
    "自行填写主机地址、端口、认证信息等，适合高级用户");
manualBtn->setIcon(style()->standardIcon(QStyle::SP_FileDialogDetailedView));

layout->addWidget(localBtn);
layout->addWidget(remoteBtn);
layout->addWidget(manualBtn);
layout->addStretch();
```

你会发现这个页面的可读性远高于三个 QPushButton 排列。每个选项的主标题是粗体大字，一眼扫过去就能看到三个关键词"本地文件""远程服务器""手动配置"；如果用户需要更多信息，目光下移就能看到描述文字。这就是 QCommandLinkButton 的设计意图——减少用户的认知负担，让他们更快做出选择。

在向导对话框中，QCommandLinkButton 通常配合 `clicked()` 信号来触发页面切换。当用户点击某个选项按钮时，向导跳转到对应的下一步页面。

```cpp
connect(localBtn, &QCommandLinkButton::clicked, this, [this]() {
    qDebug() << "用户选择: 本地文件导入";
    // wizard()->next();
});

connect(remoteBtn, &QCommandLinkButton::clicked, this, [this]() {
    qDebug() << "用户选择: 远程服务器拉取";
    // wizard()->next();
});

connect(manualBtn, &QCommandLinkButton::clicked, this, [this]() {
    qDebug() << "用户选择: 手动配置";
    // wizard()->next();
});
```

另外有一个值得注意的设计原则：QCommandLinkButton 适用于"选择一条路径"的场景，不适用于"确认/取消"这种二元操作。如果你的向导页面只有"下一步"和"取消"两个按钮，用 QPushButton 就够了——QCommandLinkButton 的价值在于用描述文字来辅助用户在多个选项之间做决策，只有两个简单选项时用它反而显得累赘。

### 3.3 跨平台外观差异处理

QCommandLinkButton 在不同平台上的外观差异是使用它时最需要注意的问题。在 Windows Vista 及以上版本中，QCommandLinkButton 会使用 Windows 原生的命令链接控件风格绘制——主标题是蓝色的文字链接样式，鼠标悬停时变成深蓝色并带下划线，描述文字是灰色小字，左侧有一个绿色的小箭头图标。这是 QCommandLinkButton 设计时的目标外观。

但在 Linux 和 macOS 上，Qt 的通用 QStyle（Fusion 风格）会接管绘制。Fusion 风格下 QCommandLinkButton 的外观跟 QPushButton 差别不大——主标题是普通黑色文字，描述文字用灰色小字显示在下方，整体看起来像一个稍微高一些的普通按钮。没有蓝色文字链接效果，没有绿色箭头，视觉引导性比 Windows 上弱了很多。

如果你需要保证跨平台一致的视觉效果，有两种处理方式。第一种方式是使用 QSS 来手动统一样式。你可以给 QCommandLinkButton 加上蓝色文字、去边框、加悬停效果，让它在所有平台上看起来都接近 Windows 原生的命令链接风格。

```cpp
// 跨平台统一的 QSS 样式
QString commandLinkStyle =
    "QCommandLinkButton {"
    "  color: #0066CC;"
    "  border: none;"
    "  text-align: left;"
    "  padding: 8px 12px;"
    "  font-size: 13px;"
    "}"
    "QCommandLinkButton:hover {"
    "  color: #004499;"
    "  text-decoration: underline;"
    "}"
    "QCommandLinkButton:pressed {"
    "  color: #003366;"
    "}";

localBtn->setStyleSheet(commandLinkStyle);
remoteBtn->setStyleSheet(commandLinkStyle);
manualBtn->setStyleSheet(commandLinkStyle);
```

但 QSS 对 QCommandLinkButton 的控制力有限——`setDescription()` 设置的描述文字是在 QStyle 的绘制逻辑中处理的，QSS 无法直接控制描述文字的颜色和字体。如果你需要精确控制描述文字的样式，需要考虑第二种方式：不使用 QCommandLinkButton，改用自定义的 QWidget 来实现类似的外观。比如用一个 QVBoxLayout 包含一个蓝色的 QLabel 作为标题和一个灰色的 QLabel 作为描述，外层套一个可点击的自定义 widget。

实际项目中建议的做法是：如果你的应用主要面向 Windows 用户，直接使用 QCommandLinkButton 的默认样式就好，Windows 原生风格本身就很好看；如果你的应用需要跨平台且对视觉一致性有要求，使用 QSS 统一基本样式（文字颜色、去边框），但接受描述文字的样式在不同平台上可能略有差异这个事实。完全追求像素级一致的投入产出比通常不划算。

还有一个关于 `setAutoDefault` 的问题需要提一下。QCommandLinkButton 继承自 QPushButton，所以在 QDialog 中它的 `autoDefault` 默认也是 true。这意味着在对话框中使用 QCommandLinkButton 时，焦点移到某个按钮上后按 Enter 会触发该按钮——这个行为在向导对话框中通常是你想要的（用户选好选项后按 Enter 确认），但如果你不需要这个行为，记得调用 `setAutoDefault(false)` 来禁用它。

## 4. 踩坑预防

第一个坑是跨平台外观差异。在 Linux 和 macOS 上，QCommandLinkButton 的默认外观跟 QPushButton 差不多，没有 Windows 上那种蓝色文字链接的效果。如果你的界面设计依赖于命令链接按钮的"视觉引导性"，在非 Windows 平台上测试时可能会觉得效果不理想。使用 QSS 可以部分解决这个问题，但描述文字的样式无法通过 QSS 精确控制。

第二个坑是 `setDescription()` 的文字长度控制。描述文字太长会撑高按钮，如果同一个页面上有几个 QCommandLinkButton 且描述文字长度差异很大，界面会显得参差不齐。建议在设置描述文字时控制在一到两行以内，并且让同页面的各个按钮描述文字长度尽量接近。

第三个坑是 `setIcon()` 对布局的影响。QCommandLinkButton 可以设置图标（继承自 QPushButton），图标会显示在按钮的左侧。但 QCommandLinkButton 的布局设计是把文字放在左侧、箭头放在右侧，如果你再加一个图标到左侧，可能会导致按钮宽度超出预期。建议只在描述文字较短的情况下使用图标，或者干脆不设置图标——QCommandLinkButton 默认的右箭头图标已经足够传达"这是一个可点击的选项"这个语义了。

第四个坑是在 QDialog 中 `autoDefault` 默认为 true 的问题。这跟 QPushButton 的问题完全一样——在对话框中使用 QCommandLinkButton 时，焦点移到某个按钮上后按 Enter 会触发它。如果你的向导页面中有 QLineEdit 或其他需要接收 Enter 键的控件，记得把不需要 autoDefault 的按钮都设为 `setAutoDefault(false)`。

## 5. 练习项目

我们来做一个综合练习：创建一个模拟"项目创建向导"的窗口，展示 QCommandLinkButton 的各项能力。窗口顶部有一个标题 QLabel 显示"选择项目类型"。窗口中部排列三个 QCommandLinkButton，分别是"空项目"（描述："创建一个空白项目，手动添加源文件和配置"）、"Qt Widgets 应用"（描述："使用 QMainWindow 或 QDialog 作为主窗口的传统桌面应用"）、"Qt Quick 应用"（描述："基于 QML 和 Qt Quick 的现代声明式 UI 应用"）。每个按钮带有适当的图标（使用 QStyle 标准图标）。窗口底部有一个 QLabel，点击任何一个命令链接按钮后显示用户选择的项目类型。整个窗口底部还有一个 QPushButton 作为"退出"按钮。

几个提示：QCommandLinkButton 的构造函数可以一次传入主标题和描述文字；图标使用 `style()->standardIcon(QStyle::SP_*)` 获取系统图标；clicked 信号跟 QPushButton 的用法完全一致；给按钮统一应用 QSS 可以在非 Windows 平台上获得更好的视觉效果。

## 6. 官方文档参考链接

[Qt 文档 · QCommandLinkButton](https://doc.qt.io/qt-6/qcommandlinkbutton.html) -- 命令链接按钮

[Qt 文档 · QPushButton](https://doc.qt.io/qt-6/qpushbutton.html) -- 父类（setDefault / setAutoDefault）

[Qt 文档 · QWizard](https://doc.qt.io/qt-6/qwizard.html) -- 向导对话框框架

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- 样式系统（PE_PanelButtonCommand 绘制）

---

到这里，QCommandLinkButton 我们就讲完了。它的核心价值就是 setDescription() 带来的"标题 + 描述"双层信息结构，在向导对话框的功能选择页面中特别好用。Windows 平台上它有原生的 Aero 风格绘制，其他平台上需要用 QSS 做一些视觉补偿。虽然它是 Qt 按钮家族里存在感最低的一个控件，但在合适的设计场景下使用它能让界面的信息密度和可读性都有明显的提升。

## 进阶：QCommandLinkButton 进阶


入门篇 QCommandLinkButton 基础 把 setText 加 setDescription 的双层信息结构、向导对话框里的用法连同 Linux 与 macOS 上的外观回退过了一遍。[3.20 QCheckBox 进阶](20-qcheckbox) 收尾说过按钮五连在本篇收官，QCommandLinkButton 是 QPushButton 的子类，却是五连里脾气最偏的一个：同一份代码，咱们拿去 Windows 上编译，出来的是蓝标题加一枚箭头图标的引导按钮。挪到 Linux 上一跑，箭头还在，只是退化成一枚普通的右向箭头，标题也从主题深蓝变回普通字色，引导感弱了一大截。代码没写错，绘制路径本身就分了岔。

笔者把这类按钮最容易把人问住的场面摆出来。想用 QSS 单独把 description 调深一档颜色或缩一号字，color 和 font-size 写上去都生效，可标题跟着一起变，选择器翻遍文档也找不到只对准 description 的写法。给按钮 setIcon 配了自定义图标，默认箭头当场消失，自定义图标顶上了它的位置，文字的起点还跟着挪。同一个页面摆几个 QCommandLinkButton，description 长短不一，按钮高度参差不齐。这些场面各有一套根因，本篇顺着绘制路径、description 布局、选型三件事把它们拆完。

### 面板静息不画，悬停才补：分岔点在 CommandLinkButton 特性位

先把分岔点找准，它不在绘制元素的枚举上。普通按钮非 flat 时静息状态下画的同样是 PE_PanelButtonCommand，QCommandLinkButton 画的也是它，两个类在这枚元素上跑的是同一段代码。[3.17 QPushButton 进阶](17-qpushbutton) 聊 flat 的时候已经见过 PE_PanelButtonCommand 这名字，flat 按钮靠跳过它的背景绘制做出扁平感，当时看的是按钮怎么变干净，这回换个角度：QCommonStyle 的分支条件里，Flat 与 CommandLinkButton 两个特性位写进同一条“静息跳过面板”的判断，按下与选中面板照补，悬停补画单独认 CommandLinkButton，flat 按钮悬停时依旧没有面板。区别在这个位是谁置的，flat 要您手动 setFlat(true)，QCommandLinkButton 则在 initStyleOption 里给自己置上 CommandLinkButton 位，待遇生来就有。示例第三分区恰好有一枚普通 QPushButton 摆在命令链接按钮底下，咱们静息状态对一眼，普通按钮有边框面板，命令链接按钮只有文字和箭头悬在空白上，鼠标挪上去面板才补出来。

Windows 的画法是专门修过门面的。QWindowsVistaStyle 在 polish 阶段就给 QCommandLinkButton 调好一套专属配色，ButtonText 角色设成深蓝，BrightText 角色设成亮蓝，字体顺带换成 Segoe UI，再给按钮置一个内部属性，标记它正处在 Vista 主题之下。画面板时样式拿着 CommandLinkButton 特性位换用命令链接的主题部件，调 Visual Styles API 只画背景。标题、description 和箭头都不走主题的文字绘制，箭头是一枚由主题位图生成的标准图标，两带文字全由按钮自己的 paintEvent 来画。咱们在 Windows 上看到的蓝，源头就是 polish 调进去的调色板。悬停的反馈是变色：光标停在按钮上且未按下时，两带文字一起取亮蓝，再跟当前颜色做插值，逐帧从深蓝向亮蓝过渡，全程没有下划线参与。这套配色只在 Vista 主题可用时成立，老系统或经典主题下按钮落回通用画法，跟 Linux 同路。

Linux 上没有 Windows 那套主题，Fusion 的处理就是上面说的共用分支，静息不画面板，悬停补画。咱们在 Linux 上看到的两行文字，标题粗体 9pt，description 同样 9pt，颜色读同一个调色板角色，视觉上描述显得浅一些是标题独占粗体、笔画粗细不同带来的错觉，颜色本身与标题一致。macOS 的默认样式是 macos 插件，它没有给命令链接准备专属的主题绘制，面板画法交回 QCommonStyle 的共用分支，观感与 Linux 相近。

| 平台 | 绘制路径与外观 |
| ---- | ---- |
| Windows（Vista 及以上，主题启用） | QWindowsVistaStyle 用命令链接主题部件画面板，polish 调好深蓝标题，悬停向亮蓝过渡，箭头是主题位图生成的图标，文字由按钮自绘 |
| Linux | Fusion 走 QCommonStyle 共用分支，静息无面板、悬停补画，标题粗体 9pt，description 同号同色 |
| macOS | 默认 macos 插件，面板画法交回 QCommonStyle 共用分支，观感与 Linux 相近 |

#### QSS 够得着颜色字号，分不开两带文字

绘制分岔定下了 QSS 的能力边界，只是边界的位置跟直觉不一样。QSS 可以覆盖面板的背景和边框（background-color 与 border 属性），color 与 font 属性也够得着文字：color 落进调色板的 ButtonText 角色，而 paintEvent 里标题和 description 读的恰恰是同一个角色，两带文字一起变色，字号同样两边一起动。真正够不着的是单独控制，description 的绘制在 QCommandLinkButton 自己的 paintEvent 里完成，不经过任何样式的绘制分支，QSS 没有一个子控件选择器能单独对准它。开篇第一个场面的根因在这里，您怎么换写法都绕不开，能落笔的位置只有两带共享的同一处。

```cpp
// color 落进 QPalette::ButtonText，标题和 description 同角色，一起变色
// 背景、边框归面板绘制，QSS 同样够得着
btn->setStyleSheet(
    "QCommandLinkButton { color: #0066CC; background: transparent; border: none; }"
    "QCommandLinkButton:hover { color: #004499; }");
// 想只改 description 的颜色或字号，没有能单独对准它的选择器，写不出来
```

您要是必须精确控制 description 的外观（比如统一成深灰 12px），路有两条。一条从 QCommandLinkButton 派生，重写 paintEvent，面板照旧交给样式画，两带文字自己 drawItemText，想怎么分就怎么分，代价是悬停变色、按下位移这些细节得自己接住。另一条干脆不用 QCommandLinkButton，自己拼，方案在选型一节展开。

配套示例的第二分区摆着这套 QSS，写在 platform_style_demo.cpp 的 btnStyle 里，比上面的片段多补了边框、圆角与内边距（examples/advanced/03-qtwidgets/21-qcommandlinkbutton-advanced/，可执行文件与目录同名）。您把 btnStyle 里的 color 从 #0066CC 改成 #cc3300 重新编译，标题当场变色，description 跟着一起变，补一行 font-size 也一样两带同动。这个“分不开”正是能亲眼看到的真边界，边界不用背，看一眼就长在眼睛里。

### description 是画出来的，也是量出来的：换行与 sizeHint 联动

咱们说 description 的换行，它是自动的。文本超出按钮宽度时，绘制给 drawItemText 传了 Qt::TextWordWrap 加 Qt::ElideRight 的标志组，文字在按钮可用宽度内自动折行，放不下的行尾以省略号收场。换行本身省心，麻烦在换行牵动了尺寸：QCommandLinkButton 的 sizeHint 计算要考虑 description 的行数，三行描述就意味着按钮高度得容纳标题、间距和三行文字。运行时通过 setDescription() 修改描述长度，sizeHint 跟着变，按钮在布局里就自动重排，高度当场调整。

```cpp
btn->setDescription("短描述");   // 行数少，sizeHint 小，按钮矮
// 用户操作后换成一段长描述
btn->setDescription("一段长到自动换行的描述文字……");   // 行数变多，sizeHint 变大，布局重排
```

咱们到配套示例第三分区看，platform_style_demo.cpp 的 createDynamicSection 摆了一个 m_dynamicBtn 和一个切换按钮，您点一下切换按钮，描述就在短文本与长文本之间来回换，盯着 m_dynamicBtn 的高度，一伸一缩全是 sizeHint 在背后动。

咱们把几个这样的按钮摆到同一页面，这个特性就变成了开篇第三个场面的麻烦：description 长短不齐，按钮高度参差，一行排下来高高低低。处理方式有几种，代价各不相同：

| 处理方式 | 代价与边界 |
| ---- | ---- |
| 文案纪律，每个按钮的描述统一收在一到两行 | 零成本，靠写文案的人自觉 |
| setFixedHeight / setMinimumHeight 固定高度 | 长描述被右端省略号截断，装不下的信息照样丢 |
| QSS 设统一的 min-height | 只保下限，行数照样能撑超 |

布局上还有一个细节跟图标位有关。QCommandLinkButton 构造时会向样式要一枚命令链接标准图标放进自己的图标位，Fusion 把这个请求映射成普通右箭头，Windows 上才由主题位图生成那枚更有引导感的箭头。图标位只有一个，您再调 setIcon() 设置自定义图标，默认箭头当场被顶掉，自定义图标顶上它的位置。文字的起点又按当前图标的宽度来算，换一枚窄图标，标题和描述会整体左移。开篇第二个场面的来路在这里。想省掉箭头腾出空间，一行 setIcon(QIcon()) 就够，这就是隐藏它的正式办法。想在示例里亲眼看一下，给 createNativeSection 里的 fullBtn 补一行 setIcon()，图标被替换、文字起点跟着挪，宽度差异一眼可见。

### 选型就两条判据：描述文字要不要，平台一致要多少

平台差异和布局行为咱们都过了一遍，选型的问题就能落得干脆。判据是描述文字的必要性与平台一致性要求，两条定下来，选哪个基本不用犹豫：

| 需求场景 | 选什么 |
| ---- | ---- |
| 只要标题，不要描述 | QPushButton。QCommandLinkButton 不设描述也还挂着箭头和粗体标题，Linux 与 macOS 上静息无面板，高度也更高，与普通按钮的预期对不上 |
| 标题加描述，产品只发 Windows | QCommandLinkButton，原生风格零成本，效果好 |
| 标题加描述，要跨平台基本一致 | QCommandLinkButton 加 QSS，color 与 font-size 对两带文字一起生效，再配 background 与 border 统一面板，接受箭头位图的平台差异 |
| 标题加描述，要像素级一致或工程里大量复用 | 自定义 widget，一次封装换完全控制 |

咱们自己拼的时候，拿一个 QWidget 做容器，内部 QVBoxLayout 摆两个 QLabel，标题那个蓝色较大字号，描述那个灰色较小字号加 setWordWrap(true)，再配 setCursor(Qt::PointingHandCursor)，靠 mousePressEvent 模拟按钮的点击。关键片段长这样：

```cpp
m_title = new QLabel(title);
m_title->setStyleSheet("color: #0066CC; font-size: 13px; font-weight: bold;");
m_desc = new QLabel(desc);
m_desc->setStyleSheet("color: #666666; font-size: 12px;");
m_desc->setWordWrap(true);
setCursor(Qt::PointingHandCursor);
// 按钮的交互要自己补：enterEvent / leaveEvent 切悬停样式
// setFocusPolicy 定焦点策略，setAccessibleName 补辅助功能名称
```

这个方案的好处是每个元素的样式完全可控，代价是按钮的交互属性全要自己接，悬停效果靠 enterEvent / leaveEvent 切换样式，焦点管理靠 setFocusPolicy，辅助功能名称靠 setAccessibleName，一样都不能省。您工程里这类“标题 + 描述”的选项按钮要是量大，值得花时间把它封装成公共控件，摊薄一次就回本。

咱们回到那个具体场景收个尾：安装向导的“选择安装方式”页面，完整安装、自定义安装、最小安装三项各配两三行描述，Windows 上原生风格确实好看，产品还要上 macOS。笔者的答案是先拿 QCommandLinkButton 加 QSS 把文字颜色和边框统一起来，macOS 上没有主题配色撑场面，观感朴素一截，能接受就收工，完全追求像素级一致的投入产出比通常不划算，真被设计卡住，再把自定义 widget 封装出来顶上。示例已经把前两种方案摆进了同一个窗口，第一种在 createNativeSection（原生），第二种在 createStyledSection（QSS 美化），第三种留给您动手，照本节的片段在 platform_style_demo.cpp 里拼一个 CommandOption 类，在示例窗口的构造函数里加一行 addWidget 摆进主布局，点谁就让 m_resultLabel 显示谁的文案，完成标准是三种实现同页共存、每种都能点出反馈。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QCommandLinkButton 属于 QtWidgets 模块，绘制路径涉及 QStyle 与 QCommonStyle，示例可在任何支持 Qt 6 的桌面平台上编译运行，原生命令链接外观仅 Windows Vista 及以上可用。

[Qt 文档 · QCommandLinkButton](https://doc.qt.io/qt-6/qcommandlinkbutton.html) -- 命令链接按钮，setDescription 与绘制机制

[Qt 文档 · QPushButton](https://doc.qt.io/qt-6/qpushbutton.html) -- 父类，QCommandLinkButton 在它之上换掉了绘制路径与默认外观

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- 样式系统，PE_PanelButtonCommand 绘制元素

[Qt 文档 · QCommonStyle](https://doc.qt.io/qt-6/qcommonstyle.html) -- 通用样式基类，按钮面板静息跳过、悬停补画的共用分支在这里

---

按钮五连到本篇收官，QPushButton、QToolButton、QRadioButton、QCheckBox 加 QCommandLinkButton 一路看下来，按下、选中、三态、引导四种交互各归各位。下一篇 [3.22 QLineEdit 进阶](22-qlineedit) 转进输入类，从单行输入框的验证器与输入掩码讲起。想再动手的，请您把示例（examples/advanced/03-qtwidgets/21-qcommandlinkbutton-advanced/，可执行文件 21-qcommandlinkbutton-advanced）完整跑一轮，前两个分区对照两套外观，btnStyle 改一色看标题和描述一起变色，第三分区点切换按钮看高度一伸一缩，再照选型一节补上自定义 widget，三种方案同页点个遍。您手头要是正有要上双平台的向导页，先把两条判据过一遍再动手。
