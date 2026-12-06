---
title: "QPushButton：最常用的按钮"
description: "QPushButton 是所有 Qt 开发者接触的第一个控件——新建一个 Qt 项目，往界面上拖一个按钮，连接一个 clicked 信号，跑起来看到 \"Hello World\" 弹窗，Qt 开发之旅就这么开始了。"
---


# QPushButton：最常用的按钮


## 1. 前言 / 为什么 QPushButton 值得单独一篇

QPushButton 是所有 Qt 开发者接触的第一个控件——新建一个 Qt 项目，往界面上拖一个按钮，连接一个 clicked 信号，跑起来看到 "Hello World" 弹窗，Qt 开发之旅就这么开始了。正因为它的使用门槛几乎为零，很多开发者对 QPushButton 的认知停留在"创建、设文字、连 clicked 信号"这个层面就止步了。但 QPushButton 实际上有不少被低估的能力：对话框中的默认按钮与回车键关联、带下拉菜单的按钮、图标按钮的尺寸与对齐、扁平按钮与 QSS 美化——这些都是你在实际项目中会高频使用但可能从来没系统了解过的功能。

说实话，QPushButton 在 Qt 的按钮家族里算是最"通用"的一个。它不像 QToolButton 那样跟工具栏绑定，不像 QCheckBox / QRadioButton 那样专注于选中状态，也不像 QCommandLinkButton 那样是 Vista 时代的遗留产物。QPushButton 就是那个最朴素的"按一下触发一个动作"的按钮，但它能做的事情比你想象的丰富。这篇文章我们就把 QPushButton 的四个核心维度讲清楚：默认按钮机制、带菜单的下拉按钮、图标按钮的使用技巧、以及扁平按钮与 QSS 美化。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QPushButton 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QPushButton 的行为在所有桌面平台上一致，视觉差异由各平台自带的 QStyle 负责——比如 Windows 上的按钮有轻微的 3D 效果，macOS 上的按钮是圆角胶囊型，Linux 上取决于你使用的桌面主题。本篇涉及的 QMenu 和 QIcon 也在 QtWidgets 模块内，不需要额外链接。

## 3. 核心概念讲解

### 3.1 setDefault / setAutoDefault：对话框回车键关联

如果你在 QDialog 中放过 QPushButton，你可能遇到过这样一个现象：对话框上有好几个按钮，但你按 Enter 键的时候总是某一个特定的按钮被触发——即使你的焦点根本不在这个按钮上。这个行为就是 QPushButton 的"默认按钮"机制在起作用。

`setDefault(bool)` 把一个按钮设置为所在对话框的默认按钮。当用户在对话框中按下 Enter 或 Return 键时，默认按钮的 `clicked()` 信号会被触发，无论当前焦点在哪个控件上。一个对话框同一时间只能有一个默认按钮——如果你把两个按钮都设为 `setDefault(true)`，最后设置的那个生效。

```cpp
auto *dialog = new QDialog();
auto *layout = new QVBoxLayout(dialog);

auto *okBtn = new QPushButton("确定");
auto *cancelBtn = new QPushButton("取消");

okBtn->setDefault(true);  // 按回车 = 点击"确定"

layout->addWidget(okBtn);
layout->addWidget(cancelBtn);
```

`setAutoDefault(bool)` 是一个更容易被忽略的属性，而且它的默认行为可能让你踩坑。在 QDialog 中，所有 QPushButton 的 `autoDefault` 属性默认是 true。这意味着：当用户把焦点移到一个按钮上时（通过 Tab 键或鼠标点击），这个按钮会自动变成"临时默认按钮"——它会被绘制成默认按钮的样式（通常有一个额外的边框或高亮），此时按 Enter 会触发这个按钮。当焦点移走后，它会恢复为普通按钮。

这个 `autoDefault` 的默认行为在大多数简单对话框里没什么问题，但在某些场景下会导致困惑。比如你有一个包含 QLineEdit 的对话框，用户在 QLineEdit 中输入完文字后按 Enter，你以为会触发 QLineEdit 的 `returnPressed` 信号——但实际上 Enter 键被对话框的默认按钮（或 autoDefault 按钮）拦截了，触发的是按钮的 `clicked()` 信号而不是 QLineEdit 的 `returnPressed`。如果你不希望按钮拦截 Enter 键，需要手动把按钮的 `autoDefault` 设为 false。

```cpp
auto *dialog = new QDialog();
auto *layout = new QVBoxLayout(dialog);

auto *lineEdit = new QLineEdit();
auto *searchBtn = new QPushButton("搜索");

// 禁止按钮自动成为默认按钮，让 Enter 键正常传递给 QLineEdit
searchBtn->setAutoDefault(false);

layout->addWidget(lineEdit);
layout->addWidget(searchBtn);

connect(lineEdit, &QLineEdit::returnPressed, this, []() {
    qDebug() << "LineEdit 收到回车";
});
connect(searchBtn, &QPushButton::clicked, this, []() {
    qDebug() << "按钮被点击";
});
```

一个值得记住的规则：在 QDialog 中，始终显式处理 `autoDefault`——要么把你想要的默认按钮设为 `setDefault(true)`，要么把不需要这个行为的按钮都设为 `setAutoDefault(false)`。不要依赖默认行为，因为 `autoDefault` 默认为 true 这个设计本身就是一个历史遗留问题——它来自 Qt 1.x 时代为了兼容 Motif 风格对话框而做的妥协。

还有一点：`setDefault` 和 `setAutoDefault` 只在 QDialog 中有效。在 QMainWindow 或普通 QWidget 中，这两个属性不会有任何效果——Enter 键不会被拦截。

### 3.2 按钮带菜单：setMenu(QMenu*) 下拉按钮

QPushButton 可以通过 `setMenu(QMenu *)` 关联一个下拉菜单。关联之后，按钮的右侧会出现一个小箭头，点击按钮（不是箭头）会弹出关联的菜单。这个功能在"新建"按钮、"导出"按钮这类"一个主操作带多个子操作"的场景下特别实用。

```cpp
auto *newBtn = new QPushButton("新建");

auto *menu = new QMenu(newBtn);
menu->addAction("新建项目", this, []() { qDebug() << "新建项目"; });
menu->addAction("新建文件", this, []() { qDebug() << "新建文件"; });
menu->addAction("新建文件夹", this, []() { qDebug() << "新建文件夹"; });
menu->addSeparator();
menu->addAction("从模板新建", this, []() { qDebug() << "从模板新建"; });

newBtn->setMenu(menu);
```

`setMenu()` 之后，按钮的 `clicked()` 信号仍然可以正常使用——点击按钮会弹出菜单，而不是触发 clicked。但实际上在 Qt 6 中，带菜单的 QPushButton 点击时直接弹出菜单，clicked 信号不会被触发。所以如果你需要在"点击按钮主体"和"选择菜单项"时分别做不同的事情，你需要重新考虑你的设计方案——比如用 QToolButton 的 `setToolButtonStyle` 和 `setPopupMode` 来实现"按钮主体点击触发动作，箭头部分弹出菜单"的效果。

```cpp
auto *menu = new QMenu();
menu->addAction("导出为 PDF", this, []() { qDebug() << "PDF"; });
menu->addAction("导出为 PNG", this, []() { qDebug() << "PNG"; });
menu->addAction("导出为 SVG", this, []() { qDebug() << "SVG"; });

auto *exportBtn = new QPushButton("导出");
exportBtn->setMenu(menu);
```

菜单的 ownership 需要注意：如果你把 menu 的 parent 设为按钮（`new QMenu(button)`），当按钮被销毁时菜单也会被销毁。如果你把 menu 的 parent 设为其他对象（比如 this），按钮被销毁时菜单不会被销毁。建议把菜单的 parent 设为按钮，让它们的生命周期绑定在一起，避免悬空指针。

### 3.3 图标按钮：setIcon + setIconSize

QPushButton 可以通过 `setIcon(const QIcon &)` 和 `setIconSize(const QSize &)` 来显示图标。图标显示在文字的左侧，按钮的布局会自动调整来容纳图标。

```cpp
auto *openBtn = new QPushButton("打开");
openBtn->setIcon(QIcon::fromTheme("document-open"));
openBtn->setIconSize(QSize(16, 16));
```

`QIcon::fromTheme(const QString &name)` 是从系统图标主题加载图标的方法。它在不同平台上行为不同：Linux 上会从当前的图标主题（比如 Adwaita、Papirus）加载图标；macOS 和 Windows 上回退到 Qt 内置的少量图标。如果你需要保证跨平台一致的图标，建议把图标文件打包到 Qt 资源系统（QRC）中，用 `QIcon(":/icons/open.png")` 来加载。

图标尺寸的设置有一些需要注意的地方。`setIconSize()` 只设置了图标的"建议尺寸"——实际渲染尺寸还会受到 QStyle 的缩放影响。在高 DPI 显示器上，如果你设置了 16x16 的 iconSize，Qt 在 200% 缩放的环境下会把图标渲染为 32x32 像素。所以你应该始终使用逻辑像素来设置 iconSize——16 就代表"16 逻辑像素"，Qt 会自动处理物理像素的缩放。

如果你想让按钮只显示图标不显示文字，直接不调用 `setText()` 或者传空字符串即可。纯图标按钮在工具栏和紧凑型界面中很常见。

```cpp
auto *playBtn = new QPushButton();
playBtn->setIcon(QIcon(":/icons/play.png"));
playBtn->setIconSize(QSize(24, 24));
playBtn->setFixedSize(36, 36);  // 固定大小的纯图标按钮
playBtn->setToolTip("播放");      // 别忘了加 tooltip
```

一个容易被忽略的点：纯图标按钮务必设置 `setToolTip()`——因为用户看不到文字，需要通过鼠标悬停的 tooltip 来了解按钮的功能。

### 3.4 扁平按钮 setFlat(true) 与 QSS 美化

`setFlat(bool)` 是 QPushButton 特有的属性（不在 QAbstractButton 上）。设为 true 之后，按钮的背景和边框会被移除，只剩下文字和图标——看起来就像一段可点击的文字。当鼠标悬停或按钮被按下时，会有轻微的背景高亮来提示可交互状态。

```cpp
auto *flatBtn = new QPushButton("文字链接风格");
flatBtn->setFlat(true);
```

扁平按钮最常见的用途是"文字链接"——在界面中你需要一个可点击的文字但不想让它看起来像一个厚重的按钮。比如对话框底部的"了解更多"链接、表格中的"编辑"操作链接、或者工具栏旁边的"清除全部"文字按钮。

但 `setFlat(true)` 本身的视觉效果比较朴素——它只是去掉了背景和边框，没有做额外的美化。在实际项目中，你通常会配合 QSS 来让扁平按钮看起来更精致。

```cpp
// 扁平按钮 + QSS 美化成"文字链接"风格
auto *linkBtn = new QPushButton("查看详情");
linkBtn->setFlat(true);
linkBtn->setStyleSheet(
    "QPushButton {"
    "  color: #1565C0;"
    "  border: none;"
    "  padding: 2px 4px;"
    "  font-size: 12px;"
    "}"
    "QPushButton:hover {"
    "  color: #0D47A1;"
    "  text-decoration: underline;"
    "}"
    "QPushButton:pressed {"
    "  color: #0A3D91;"
    "}"
);
```

QPushButton 配合 QSS 可以做出非常丰富的视觉效果。下面展示几种常见的按钮美化方案。

带圆角和阴影的"主要操作"按钮：

```cpp
auto *primaryBtn = new QPushButton("确认提交");
primaryBtn->setStyleSheet(
    "QPushButton {"
    "  background-color: #1976D2;"
    "  color: white;"
    "  border: none;"
    "  border-radius: 6px;"
    "  padding: 8px 24px;"
    "  font-size: 14px;"
    "  font-weight: bold;"
    "}"
    "QPushButton:hover {"
    "  background-color: #1565C0;"
    "}"
    "QPushButton:pressed {"
    "  background-color: #0D47A1;"
    "}"
    "QPushButton:disabled {"
    "  background-color: #B0BEC5;"
    "  color: #ECEFF1;"
    "}"
);
```

带边框的"次要操作"按钮：

```cpp
auto *secondaryBtn = new QPushButton("取消");
secondaryBtn->setStyleSheet(
    "QPushButton {"
    "  background-color: transparent;"
    "  color: #37474F;"
    "  border: 1px solid #B0BEC5;"
    "  border-radius: 6px;"
    "  padding: 8px 24px;"
    "  font-size: 14px;"
    "}"
    "QPushButton:hover {"
    "  border-color: #78909C;"
    "  background-color: #ECEFF1;"
    "}"
    "QPushButton:pressed {"
    "  background-color: #CFD8DC;"
    "}"
);
```

QSS 美化按钮时有一个细节需要注意：当你在 QSS 中设置了 `border` 和 `background`，QPushButton 默认的 3D 效果（QStyle 绘制的那些微妙的渐变和阴影）会被完全覆盖。这通常是好事——你不需要 QStyle 的默认效果跟你的 QSS 打架。但如果你只想微调某个属性（比如只改文字颜色），而不想丢失默认的 3D 外观，就不要在 QSS 里设置 `background` 和 `border`——只设置 `color` 和 `font` 等不影响绘制的属性。

## 4. 踩坑预防

第一个坑是 `autoDefault` 在 QDialog 中默认为 true 导致 Enter 键被意外拦截。这个问题前面已经详细讲过了。解决方案很简单：要么显式设置你想要的默认按钮，要么把不需要 autoDefault 的按钮全部设为 `setAutoDefault(false)`。

第二个坑是 `setMenu()` 之后 `clicked()` 信号不再触发。带菜单的 QPushButton 点击时直接弹出菜单，不会触发 clicked。如果你需要"点击按钮主体做一件事，选菜单项做另一件事"，应该考虑用 QToolButton 代替 QPushButton——QToolButton 的 `setPopupMode(QToolButton::MenuButtonPopup)` 可以让按钮和箭头分成两个独立的点击区域。

第三个坑是 QSS 美化后 `setFlat(true)` 的行为变化。`setFlat(true)` 会影响 QStyle 的默认绘制，但如果你在 QSS 中设置了完整的 background 和 border，flat 属性的效果会被 QSS 覆盖——你的按钮看起来跟没有设 flat 一样，因为 QSS 接管了所有绘制。如果你需要 flat + QSS 的组合，在 QSS 中自己控制 background 和 border 的显示/隐藏，而不是依赖 flat 属性。

第四个坑是图标在高 DPI 下的模糊问题。如果你使用的是低分辨率的图标文件（比如 16x16 PNG），在高 DPI 显示器上 Qt 会把图标放大，导致模糊。解决方案是使用 SVG 图标（`QIcon("icon.svg")`），或者在 QRC 中为同一个图标提供多个分辨率版本（`icon@2x.png`、`icon@3x.png`），Qt 会根据当前的 DPI 缩放比例自动选择合适的版本。

第五个坑是在 QSS 中设置了 `border-radius` 但按钮仍然是直角。这通常是因为你同时设置了 `border` 但没有设置 `background-color` 或者设置了透明背景。QSS 的 border-radius 在没有 background-color 的情况下可能不生效——因为圆角裁剪是作用在背景上的，没有背景就没有裁剪目标。确保你在设置了 border-radius 的同时也设置了 background-color。

## 5. 练习项目

我们来做一个综合练习：创建一个模拟"文件操作对话框"的窗口，展示 QPushButton 的各项能力。窗口上部是一个文本区域（用 QLabel 模拟文件内容展示区）。窗口下部是按钮行，分为三组。左侧组是一个带下拉菜单的 QPushButton（"新建"按钮，菜单包含"新建文本文件""新建文件夹""新建快捷方式"三个选项，选择后在 QLabel 上显示对应的操作提示）。中间组有三个 QPushButton 排成一行——"打开"按钮带图标、"保存"按钮设为默认按钮（setDefault(true)）、"关闭"按钮使用 QSS 美化成红色警告按钮。右侧组是一个扁平按钮（setFlat(true) + QSS），显示"高级选项"，点击后在 QLabel 上显示提示信息。窗口底部有一个 QLabel 实时显示哪个按钮被点击了。

几个提示：默认按钮在普通 QWidget 中不会拦截 Enter，所以为了演示 setDefault 的效果，可以把整个窗口改为 QDialog 的子类；带菜单按钮用 `setMenu()` 配合 `menu->addAction()`；图标按钮用 `QIcon::fromTheme()` 或资源文件中的图标；QSS 红色警告按钮的关键样式属性是 `background-color: #D32F2F; color: white; border: none; border-radius: 6px; padding: 6px 16px;`。

## 6. 官方文档参考链接

[Qt 文档 · QPushButton](https://doc.qt.io/qt-6/qpushbutton.html) -- 推送按钮

[Qt 文档 · QMenu](https://doc.qt.io/qt-6/qmenu.html) -- 菜单控件

[Qt 文档 · QIcon](https://doc.qt.io/qt-6/qicon.html) -- 图标类

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 按钮基类（clicked/toggled 信号）

[Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html) -- 工具栏按钮（MenuButtonPopup 模式）

---

到这里，QPushButton 的核心能力你就搞定了。setDefault 和 setAutoDefault 让你的对话框能正确响应回车键，setMenu 给按钮加上了下拉菜单的能力，setIcon 配合 setIconSize 实现了图标按钮，而 setFlat 加上 QSS 则让你能做出从文字链接到渐变圆角按钮的各种视觉效果。QPushButton 虽然是 Qt 里最简单的控件之一，但用好它需要的细节比你想象的多。

## 进阶：QPushButton 进阶


入门篇 QPushButton 基础 把 setDefault、setMenu、setIcon、setFlat 连同 QSS 美化过了一遍，写小工具界面够用。控件基类六篇在 [3.16 QAbstractSpinBox 基类进阶](16-qabstractspinbox-base) 收了官，从本篇起咱们转到具体控件，QPushButton 打头，QToolButton、QRadioButton、QCheckBox、QCommandLinkButton 随后，凑成按钮五连。QPushButton 在普通窗口里没什么脾气，一放进 QDialog，键盘行为就超出直觉：表单里明明摆着好几个输入框，焦点也停在输入框里，按 Enter，触发的却是某个按钮的 clicked。您要是在带多个 QLineEdit 和多个 QPushButton 的表单对话框里遇到过，别急着怀疑信号连错了地方。这是 QPushButton 在 QDialog 环境里的既定行为，来历能查到 Qt 1.x 时代，那时为了兼容 Motif 风格的对话框，Qt 引入了 autoDefault 机制。[3.12 QAbstractButton 基类进阶](12-qabstractbutton-base) 讲键盘路径时留过一个尾巴，Enter 是例外，QPushButton 对它另有一套处理，本篇来兑现。

笔者把最容易把人问住的三个场面摆出来。焦点停在 QLineEdit 里，按 Enter，clicked 却从一个没碰过的按钮里冒出来。给按钮挂上 `setMenu()`，菜单能弹，连着的 clicked 槽一次都没进来过。flat 按钮看着干净，点一下，一圈焦点指示收不回去，文字链接的伪装当场穿帮。三个场面各有一套根因，本篇把三件事讲明白：autoDefault 在 QDialog 里跟焦点链怎么互动，`setMenu()` 之后 clicked 为什么沉默，flat 的状态管理跟 QStyle 与 QSS 怎么纠缠。

### 焦点在输入框，Enter 却点了按钮：autoDefault 的接管

入门篇提过 autoDefault 在 QDialog 中默认为 true，焦点停在输入框里按 Enter、按钮的 clicked 跟着响的现象，连同把 autoDefault 显式设为 false 的修法，当时也当场给过。本篇接着往机制层走，Enter 的传播次序、默认按钮的认定依据、默认边框的视觉细节，这三处入门篇都没碰。咱们跟着一枚 Enter 从输入框一路走到按钮，看它经过谁、被谁消费。

键盘事件总是先送到焦点控件手上，Enter 也不意外。焦点停在 QLineEdit 里时，输入框先处理，发一串完成输入的信号出来，returnPressed 就在其中，发完把事件标记为 ignore，让它沿着父控件链继续向上走。QDialog 的 keyPressEvent 收到这枚上传的 Enter，遍历按钮时只认 isDefault() 为真且可见的那一个，找到就 click() 它。咱们翻 qdialog.cpp 能看到，这段查找从头到尾没查过 autoDefault，查的是默认按钮这个最终身份。

那 autoDefault 在哪里起作用？它管的是谁有资格被提升成默认按钮，提升有两条路。第一条路在对话框显示的时候，QDialog 沿着焦点链找第一个 autoDefault 为 true 的按钮，把它设为默认，这段逻辑写在 qdialog.cpp 里。第二条路在按钮自己身上，autoDefault 按钮获得焦点时，QPushButton 的 focusInEvent 会把自己升为对话框的默认按钮，写在 qpushbutton.cpp 里。咱们摆一个 QDialog，放一个 QLineEdit 和一个提交按钮进去，一行 setDefault 都没写，对话框一显示，提交按钮的 isDefault() 就已经是 true 了，这就是第一条路干的活。

Enter 最终落在谁头上，咱们把常见状态列一张表：

| 按下 Enter 时对话框里的状态 | 触发对象 |
| -------- | -------- |
| 焦点停在 autoDefault 为 true 的 QPushButton 上 | 焦点所在按钮的 clicked，keyPressEvent 当场消费，事件不再上传 |
| 焦点在别处，对话框里存在默认按钮（显式设的或提升上来的都算） | 默认按钮的 clicked |
| 焦点在别处，也没有默认按钮 | 没有按钮被触发，输入框的信号在这之前已照常发过 |

表里第一行值得单独看。焦点停在 autoDefault 按钮上时，qpushbutton.cpp 的 keyPressEvent 先于 QDialog 见到 Enter，咱们能在分支里直接读到判断条件，autoDefault() 或 defaultButton 为真就 click() 自己，事件就地消费。所以显式 setDefault(true) 的按钮也压不住焦点按钮，谁握着焦点谁说了算。

```cpp
auto *dialog = new QDialog();
auto *layout = new QVBoxLayout(dialog);

auto *input = new QLineEdit();
auto *submitBtn = new QPushButton("提交");
// submitBtn 的 autoDefault 在 QDialog 中默认为 true

layout->addWidget(input);
layout->addWidget(submitBtn);

connect(input, &QLineEdit::returnPressed, []() {
    qDebug() << "输入框的 returnPressed 触发";  // 先触发，早于按钮的 clicked
});
connect(submitBtn, &QPushButton::clicked, []() {
    qDebug() << "按钮的 clicked 触发";
});
```

咱们把焦点放进输入框，按 Enter，两条日志都会出现，returnPressed 在前，clicked 紧跟其后。returnPressed 是输入框先发的。事件标记为 ignore 向上走，QDialog 一查，对话框里有默认按钮，click() 就落在 submitBtn 头上。这个默认身份没人显式设过，是显示时那条提升路径把它顶上去的。两个信号都到，要提防的反而是双响应：表单同时连着 returnPressed 和 clicked 各干各的活，一回车，提交逻辑跑了两次。只有输入框带着校验器且当前输入不合规的时候，returnPressed 才会缺席，日志里只剩按钮那一条。

您要是想让 Enter 只归输入框，得把按钮从默认位置上撤下来。在对话框显示之前把 autoDefault 设为 false，显示时那条提升路径就轮不到它。对话框已经显示过、按钮已经顶着默认身份的场合，光 setAutoDefault(false) 撤不干净，默认身份是单独一份状态，setAutoDefault 动不到它，得连 setDefault(false) 一起调。

还有一个容易忽略的细节跟视觉有关。默认按钮会比别的按钮多画一圈边框，视觉反馈由 QStyle 的 PE_FrameDefaultButton 绘制元素负责，跟 QSS 里设置的 border 是独立的。咱们要是用 QSS 给按钮自定义了 border，可能把这圈默认边框盖掉，用户就没法从视觉上判断哪个按钮正顶着默认身份。这圈边框的去留也值得单独说一句。autoDefault 按钮获得焦点时升为默认、画上边框，焦点移走后边框并不消失，对话框记着自己的主默认按钮，会把失焦的那个恢复回默认身份，isDefault() 实测保持为 true。想让边框挪个地方，得有另一个 autoDefault 按钮来接棒，接棒的瞬间边框从旧按钮挪到新按钮。

配套示例的窗口按本篇三件事分成三个分区，第一个分区摆的就是这个实验，文件在 examples/advanced/03-qtwidgets/17-qpushbutton-advanced/，可执行文件 17-qpushbutton-advanced。咱们跑一轮实验，焦点放进输入框，按 Enter，日志区多出 [returnPressed] 与 [clicked] 各一条，先后顺序一眼可辨。勾掉“autoDefault = true”复选框再按一次，这回只剩 [returnPressed]，按钮那条没了。复选框连着 auto_default_demo.cpp 里 submitBtn 的 setAutoDefault 与 setDefault 两行，勾选时两个都设 true，勾掉时两个都设 false，把正文里那条连默认身份一起撤的修法做成了手动开关。要看默认身份的那圈边框，把复选框勾回来，再用 Tab 把焦点送进提交按钮，留意按钮边缘，那圈边框就画在那一带。

#### 一道调试题：autoDefault 全关，Enter 落不到按钮上

咱们再看一段摆在 QDialog 里的代码，用户在输入框里按 Enter，日志里有 [returnPressed]，按钮那边一条动静都没有，您先自己找找原因：

```cpp
auto *dialog = new QDialog();
auto *input = new QLineEdit();
auto *btn1 = new QPushButton("确定");
auto *btn2 = new QPushButton("取消");
btn1->setAutoDefault(false);
btn2->setAutoDefault(false);
// 没有按钮设为 setDefault(true)
```

咱们把毛病定位到候选全空上。两个按钮的 autoDefault 都被关掉，对话框显示时那条提升路径找不到候选人，代码里也没有谁被显式设为默认，Enter 上传到 QDialog 的 keyPressEvent 之后，isDefault 的检查落空，事件就此打住，按钮侧一条日志都不会有。输入框那边一切照常，returnPressed 在事件上传之前就发过了。这里顺手把传播方向交代清楚，键盘事件只从焦点控件往父级走，QDialog 从不把键转发回子控件。想让 Enter 重新落到按钮上，保留至少一个按钮的 autoDefault 为 true，或者显式设一个 `setDefault(true)`。

### 挂上菜单，clicked 沉默：释放被菜单接管

入门篇提过带菜单的 QPushButton 点击时不触发 clicked，机制没有展开，咱们把按下之后的路径顺一遍。`setMenu()` 内部干的第一件事有点出人意料，它把按钮自己的 pressed 信号连接到一个内部槽上。按下鼠标，按钮照常进入按下状态、发出 pressed，正是这个信号把内部槽唤起来，槽里调 `menu->popup()` 把菜单异步弹出，走的不是 `QMenu::exec()` 那个同步模态循环。clicked 沉默的原因藏在释放那一步：菜单一经弹出就抓取了鼠标，随后的鼠标释放事件归菜单管，按钮凑不齐 clicked 要求的“按下后原地释放”条件，信号就一直不来。

```cpp
auto *btn = new QPushButton("操作");
auto *menu = new QMenu(btn);
menu->addAction("选项 A");
menu->addAction("选项 B");
btn->setMenu(menu);

connect(btn, &QPushButton::clicked, []() {
    qDebug() << "clicked 触发";  // 永远不会被触发
});
```

这套行为跟绘制无关，咱们把界线划清楚。QPushButton 没有重写 mousePressEvent，点击路径上看不见它的手笔，抑制完全出自 setMenu() 安装的那条信号连接。paintEvent 那一头只管画。initStyleOption 见到按钮带着 menu，就置上 HasMenu 特性，告诉样式这个按钮带着菜单，QStyle 据此在文字旁边多画一个下拉箭头，仅此而已。它跟 QToolButton 的 DelayedPopup 模式走的是两条路：DelayedPopup 允许快速点击触发 clicked、长按弹出菜单，QPushButton 没有这个中间态，点击只有弹菜单一条路。

pressed 不但活着，还是弹菜单的扳机，这条路咱们前面已经走过。想赶在菜单弹出前更新菜单项，连 pressed 做准备工作在机制上是通的，按下瞬间它先于菜单可见。更稳的入口是 QMenu 的 `aboutToShow` 信号，菜单每次将弹未弹时发出，不依赖按钮侧的信号时序，笔者建议优先用它。

要是您确实需要“点按钮主体执行默认操作，菜单只管更多选项”，路有两条。一条是改用 QToolButton，设 MenuButtonPopup 模式，按钮主体和箭头是两个独立的点击区域，主体点击触发 clicked，箭头点击弹出菜单。另一条是不用 `setMenu()`，自己处理 mousePressEvent，在事件里判断点击位置，点在主体上就手动触发 clicked，点在右侧自定义的箭头区域就弹菜单。第二条要多写不少代码，换来的灵活性也更高。

配套示例的第二个分区把“带菜单按钮”和“普通按钮（对照）”并排放着。咱们按下带菜单按钮，手先别松开，菜单已经弹出，日志里 [pressed] 先落一笔，这就是扳机的现场。松开、选一项，日志再记 [menu]。[clicked] 那条从头到尾不会来，释放那一下归了菜单。再点普通按钮看正常路径的样子，[clicked] 立刻就到。日志区每行带时间戳，比对起来方便。

### flat 的里子：跳过的绘制、残留的焦点框、不变的尺寸

入门篇把 `setFlat(true)` 当“去掉边框和背景”来用，这说的是正常状态下的效果，按钮一变到按下或选中状态，背景又会画回来一部分。咱们从绘制那一层看起。flat 属性影响的是 QStyle 对 PE_PanelButtonCommand 绘制元素的处理策略，正常状态（未按下）时跳过背景和边框的绘制，按下与选中时恢复背景绘制。悬停的反馈则要看样式，CommonStyle 和 Fusion 下压根不画背景，想要悬停效果得靠 QSS 自己补。笔者翻了 qcommonstyle.cpp 的 CE_PushButtonBevel，Flat 特性一挂上，PE_PanelButtonCommand 的绘制调用就被跳过了。

状态管理上另有一个微妙的问题。flat 按钮按下并释放后，某些 QStyle 实现会残留一个“焦点框”。按钮为什么一按就有焦点？QPushButton 的默认焦点策略是 StrongFocus，这个默认值来自 QStyle 的样式提示 SH_Button_FocusPolicy，qcommonstyle.cpp 里给的就是 StrongFocus。StrongFocus 同时包含 TabFocus 与 ClickFocus，Tab 能把焦点切进来，鼠标点击也能，所以手一按焦点就落在按钮上，释放后焦点仍在，QStyle 就会画出焦点指示器。您要是不希望 flat 按钮显示焦点框，把焦点策略改掉：

```cpp
auto *flatBtn = new QPushButton("文字链接");
flatBtn->setFlat(true);
flatBtn->setFocusPolicy(Qt::NoFocus);  // 防止残留焦点框
```

有个取舍咱们得交代：NoFocus 意味着用户没法用 Tab 切到这个按钮，界面有无障碍访问要求时，焦点能力得保留，改用 QSS 的 `outline: none` 隐藏焦点框更合适。

尺寸计算是另一处反直觉。普通 QPushButton 的 sizeHint 含着 QStyle 绘制的边框和内边距，flat 按钮不画边框，sizeHint 的计算却没有变，照样含着这些空间。咱们拿两个文字相同的按钮对比，一个 flat 一个不 flat，sizeHint 一样大。想让 flat 按钮紧凑些，得手动 `setContentsMargins`，或者用 QSS 的 padding 把内边距压小。

flat 跟 QSS 还有一层交互。入门篇提过 QSS 设置 background 和 border 后会覆盖 flat 的效果，原因还是在绘制权的归属上。QSS 定义了 background 和 border，QStyle 的绘制逻辑就被完全绕过，flat 开关从此不参与绘制，拨不拨都一个样。您要是需要按状态动态切换 flat 与非 flat 外观，别用 `setFlat()`，用 QSS 的伪状态选择器（`:hover`、`:pressed`、`:checked`）控制 background 和 border 的显隐更可靠。

实际项目里 flat 按钮最常见的用法是导航栏里的文字按钮：flat、纯文字、无焦点框，鼠标悬停时浮一层浅色背景。做出来除了 `setFlat(true)` 和 `setFocusPolicy(Qt::NoFocus)`，还得用 QSS 控制 hover 状态的背景色，flat 按钮默认的悬停效果指望不上，CommonStyle 和 Fusion 下干脆不画，这层 QSS 基本省不掉。笔者推荐的 QSS 模板是正常状态透明背景，hover 时加浅灰色背景（比如 rgba(0,0,0,0.05)），pressed 时加深一档。这样 flat 按钮跟普通文字在视觉上就有了明确的区分。

配套示例第三个分区摆了两个 flat 按钮，右边那个出厂就是 NoFocus。咱们点左边的“flat 按钮（可获焦）”，点完看边缘，焦点指示停在按钮上收不回去。勾上“左侧按钮启用 NoFocus”复选框再点，边缘干净了。两个按钮的 clicked 都会进日志，焦点框的差别得用眼睛看。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QPushButton 属于 QtWidgets 模块，内容涉及 QMenu 和 QStyle 的协作，示例可在任何支持 Qt 6 的桌面平台上编译运行，autoDefault 的行为只在 QDialog 中生效。

[Qt 文档 · QPushButton](https://doc.qt.io/qt-6/qpushbutton.html) -- 推送按钮，包含 default/autoDefault 属性说明

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 按钮基类，clicked/pressed/released 信号的触发条件

[Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html) -- 对话框基类，默认按钮的键盘事件处理机制

[Qt 文档 · QMenu](https://doc.qt.io/qt-6/qmenu.html) -- 菜单控件，popup() 与 exec() 两种弹出行为

---

3.12 留下的 Enter 话题到这里有了着落。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/17-qpushbutton-advanced/，可执行文件 17-qpushbutton-advanced）完整玩一轮。输入框里按 Enter，勾掉复选框再按一次，两轮日志对照看。带菜单按钮和普通按钮各点一遍，看两类按钮的日志差别。flat 按钮在勾选 NoFocus 前后各点一次，焦点框的来去肉眼比对。日志区带时间戳，每条信号几时到的都留了底。下一篇 [3.18 QToolButton 进阶](18-qtoolbutton) 讲按钮五连的第二个 QToolButton，本篇两处请您留意的替代方案都落在它身上，DelayedPopup 与 MenuButtonPopup 的弹出模式比 QPushButton 细分得多。
