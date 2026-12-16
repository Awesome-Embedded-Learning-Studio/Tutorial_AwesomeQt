---
title: "QToolButton：工具栏专用按钮"
description: "上一篇文章我们刚把 QPushButton 的默认按钮机制、下拉菜单、图标用法和 QSS 美化全部过了一遍。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QToolButton：工具栏专用按钮


## 1. 前言 / 为什么 QToolButton 跟 QPushButton 不一样

上一篇文章我们刚把 QPushButton 的默认按钮机制、下拉菜单、图标用法和 QSS 美化全部过了一遍。你可能会想：QPushButton 已经能带菜单了（`setMenu`），也能显示图标了（`setIcon`），那 QToolButton 存在的意义是什么？这个问题特别好，而且答案并不简单——QToolButton 跟 QPushButton 的核心区别不在于"能做什么"，而在于"在什么场景下做什么更方便"。

QPushButton 是一个通用按钮，它在对话框、表单、主窗口中都可以使用，设计目标是"点击触发一个动作"。而 QToolButton 的设计初衷是专门服务于工具栏（QToolBar）的，它在工具栏中的行为有一套自动适配机制——比如根据工具栏的样式自动切换"只显示图标""只显示文字""图标加文字"的显示模式，再比如根据 `popupMode` 决定菜单是延迟弹出还是立即弹出。这些能力 QPushButton 要么不支持，要么需要你手动管理。

我们在实际项目中最常遇到 QToolButton 的场景有这几个：在 QMainWindow 的工具栏上放置带下拉菜单的操作按钮（比如"撤销"按钮旁边带一个下拉箭头展示历史操作列表），在工具栏之外需要"按钮主体点击做一件事、箭头点击弹出菜单"这种双区域交互的按钮，以及需要根据工具栏状态动态切换图标/文字显示模式的情况。这篇文章我们就把 QToolButton 的四个核心能力讲透：`setToolButtonStyle` 的显示模式控制、`setPopupMode` 的菜单弹出策略、与 `QAction` 的关联机制，以及在 `QToolBar` 中自动调整样式的底层原理。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QToolButton 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。本篇涉及 QToolBar、QMenu、QAction 也都在 QtWidgets 模块内，不需要额外链接其他模块。QToolButton 在所有桌面平台上的行为一致，视觉外观由 QStyle 和当前主题决定。

## 3. 核心概念讲解

### 3.1 setToolButtonStyle：图标、文字、还是两者都要

`setToolButtonStyle(Qt::ToolButtonStyle)` 控制的是 QToolButton 的显示模式——按钮上显示什么内容。这个枚举有四个值，我们按使用频率从高到低来理解。

`Qt::ToolButtonTextBesideIcon` 是最常见的模式，图标在左、文字在右，水平排列。大多数现代应用的工具栏用的就是这个模式——比如 VS Code 的"运行和调试"按钮，左边一个三角播放图标，右边跟着文字说明。

`Qt::ToolButtonIconOnly` 只显示图标不显示文字，适合工具栏空间紧张的场景。这个模式要求你给按钮设置一个含义明确的图标，否则用户根本不知道按钮是干什么的。记得配上 `setToolTip()`。

`Qt::ToolButtonTextOnly` 只显示文字不显示图标，看起来就像一个普通的 QPushButton。这个模式用得不多，但偶尔在工具栏需要展示"长文字操作"的时候会用到。

`Qt::ToolButtonTextUnderIcon` 图标在上、文字在下，垂直排列。这个模式在老版本的 Microsoft Office 工具栏里特别常见，现代应用用得相对少一些，但在需要突出图标的场景下还是有用的。

```cpp
auto *btn = new QToolButton();
btn->setText("新建");
btn->setIcon(QIcon::fromTheme("document-new"));
btn->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
```

你可以在运行时随时调用 `setToolButtonStyle()` 来切换显示模式，按钮会立即更新布局——不需要手动触发任何刷新操作。这个特性在"用户可以在设置里切换工具栏风格"这种需求中非常方便。

### 3.2 setPopupMode：菜单的弹出时机

QToolButton 的 `setPopupMode(QToolButton::ToolButtonPopupMode)` 是它跟 QPushButton 在菜单交互上最大的区别。QPushButton 通过 `setMenu()` 关联菜单后，点击按钮就直接弹出菜单——没有中间地带。而 QToolButton 提供了三种弹出模式，让你可以精细控制菜单弹出的时机和方式。

`QToolButton::DelayedPopup` 是默认模式。在这个模式下，用户按住按钮一段时间（大约 600 毫秒，具体时长由 QStyle 决定）后菜单才会弹出。如果用户快速点击并释放，则触发按钮的 `clicked()` 信号而不是弹出菜单。这个模式的设计意图是：按钮的主体点击仍然是"执行默认操作"，长按才是"展示更多选项"。一个典型的例子是浏览器的"后退"按钮——快速点击执行后退操作，长按展示历史页面列表。

`QToolButton::InstantPopup` 模式下，点击按钮立刻弹出菜单，不触发 `clicked()` 信号。这个模式的行为跟 QPushButton 的 `setMenu()` 类似，区别在于 QToolButton 还可以在菜单弹出前执行 `aboutToShow` 信号等逻辑。适合那种"按钮本身没有默认操作，纯粹就是用来弹出菜单"的场景。

`QToolButton::MenuButtonPopup` 是最强大的模式，也是 QPushButton 完全做不到的。在这个模式下，QToolButton 会被分成两个独立的点击区域——按钮主体和右侧的一个小箭头。点击按钮主体触发 `clicked()` 信号（执行默认操作），点击箭头弹出菜单。这个模式让你能同时提供"快速操作"和"更多选项"两个入口，而且两个入口在视觉上是明确分离的。

```cpp
auto *btn = new QToolButton();
btn->setText("保存");
btn->setIcon(QIcon::fromTheme("document-save"));

auto *menu = new QMenu(btn);
menu->addAction("保存", []() { qDebug() << "保存"; });
menu->addAction("另存为...", []() { qDebug() << "另存为"; });
menu->addAction("保存全部", []() { qDebug() << "保存全部"; });
btn->setMenu(menu);

// 关键：MenuButtonPopup 让按钮和箭头分成两个区域
btn->setPopupMode(QToolButton::MenuButtonPopup);
btn->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
```

你会发现 `MenuButtonPopup` 在实际项目中用得特别多——几乎所有 IDE 和编辑器的工具栏都大量使用这个模式。比如 Qt Creator 的"运行"按钮，主体点击是运行当前项目，箭头弹出菜单让你选择运行配置。

有一点值得注意：`setPopupMode` 只在按钮关联了菜单（`setMenu()` 被调用过）的情况下才有意义。如果你没有给 QToolButton 设置菜单，三个模式的行为完全一样——都是普通的按钮点击。

### 3.3 与 QAction 关联：setDefaultAction()

QToolButton 跟 QPushButton 的另一个重要区别是它可以直接绑定一个 `QAction`。`setDefaultAction(QAction *)` 把一个 action 设置为按钮的默认行为——按钮的文字、图标、tooltip、快捷键、enabled 状态全部从 action 同步过来，并且点击按钮等同于触发这个 action。

```cpp
auto *copyAction = new QAction(QIcon::fromTheme("edit-copy"), "复制");
copyAction->setShortcut(QKeySequence::Copy);
copyAction->setToolTip("复制选中内容 (Ctrl+C)");
connect(copyAction, &QAction::triggered, []() {
    qDebug() << "复制操作被触发";
});

auto *btn = new QToolButton();
btn->setDefaultAction(copyAction);
// 此时 btn 的文字、图标、tooltip 都是从 copyAction 同步过来的
// 点击 btn 等同于触发 copyAction->triggered()
```

这个机制的好处在于"一处定义，到处使用"。你定义一个 action，设置好它的图标、文字、快捷键和触发逻辑，然后把它同时添加到菜单（QMenu::addAction）和工具栏按钮（QToolButton::setDefaultAction）上。用户无论从哪个入口触发，走的都是同一个 action 的逻辑，不需要你手动同步状态。

在 Qt 5 的时代，QToolBar::addWidget() 返回的是 QWidget，你需要手动创建 QToolButton 再把 action 设上去。但在 Qt 6 中，`QToolBar::addAction()` 可以直接把 action 添加为工具栏按钮——内部自动创建一个 QToolButton 并调用 `setDefaultAction()`。所以如果你只是在工具栏上添加按钮，用 `QToolBar::addAction()` 就够了，不需要手动创建 QToolButton。手动创建 QToolButton 并 `setDefaultAction()` 主要用在需要自定义按钮样式或弹出模式的场景。

```cpp
// 方式一：QToolBar 直接添加 action（最常用）
auto *toolbar = addToolBar("编辑");
toolbar->addAction(copyAction);
toolbar->addAction(cutAction);
toolbar->addAction(pasteAction);

// 方式二：手动创建 QToolButton，适用于需要自定义 popupMode 的场景
auto *undoBtn = new QToolButton();
undoBtn->setDefaultAction(undoAction);
undoBtn->setPopupMode(QToolButton::MenuButtonPopup);
undoBtn->setMenu(undoHistoryMenu);
toolbar->addWidget(undoBtn);
```

`setDefaultAction()` 之后，按钮的文字和图标由 action 决定。如果你之后再调用 `setText()` 或 `setIcon()`，这些手动设置会被下一次 action 状态同步覆盖掉。所以如果你绑定了 action，就不要手动设置按钮的文字和图标——一切都通过 action 来管理。

### 3.4 在 QToolBar 中自动调整样式的机制

QToolButton 在 QToolBar 中有一个其他容器中没有的特殊行为：它会自动跟随工具栏的 `toolButtonStyle` 属性来决定自己的显示模式。

`QToolBar::setToolButtonStyle(Qt::ToolButtonStyle)` 设置工具栏的全局样式。当你调用这个方法后，工具栏内所有的 QToolButton 都会自动使用这个样式——无论它们自己有没有调用过 `setToolButtonStyle()`。这个"工具栏全局样式覆盖按钮本地样式"的机制是 Qt 的 QStyle 系统实现的，具体来说是在 `QToolButton::paintEvent()` 中，QStyle 会检查按钮是否在工具栏内，如果在就使用工具栏的样式而不是按钮自身的样式。

```cpp
auto *toolbar = addToolBar("主工具栏");
toolbar->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
// 工具栏内的所有 QToolButton 都会显示"图标 + 文字"

toolbar->setToolButtonStyle(Qt::ToolButtonIconOnly);
// 切换后所有按钮立即变成"只显示图标"
```

这个机制带来一个你可能踩的坑：如果你手动给 QToolBar 中的 QToolButton 调用了 `setToolButtonStyle()`，你设置的值会被工具栏的全局样式覆盖掉——你改了但看不到效果。如果你确实需要某个按钮在工具栏中使用不同的样式，你需要子类化 QToolButton 并重写 `paintEvent()`，或者干脆不把它放在 QToolBar 里。

还有一个相关的方法：`QToolBar::setMovable(bool)`。虽然它不直接影响按钮样式，但它控制了用户是否可以拖拽工具栏到窗口的其他位置。当工具栏被拖拽到不同的区域（顶部、底部、左侧、右侧）时，主窗口可能会根据空间情况自动调整 `toolButtonStyle`——比如拖到侧边栏时切换为 `ToolButtonTextUnderIcon`。这个行为取决于 QMainWindow 的 `unifiedTitleAndToolBarOnMac` 等属性和当前的 QStyle 实现，不同平台上可能有差异。

另外，`QToolBar::setIconSize(QSize)` 也有类似的"全局覆盖"效果——工具栏内的所有 QToolButton 的图标尺寸会被统一设置为工具栏的 iconSize，按钮自身的 `setIconSize()` 会被忽略。

## 4. 踩坑预防

第一个坑是 `MenuButtonPopup` 模式下按钮的外观跟想象中不一样。`MenuButtonPopup` 在某些 QStyle 下（特别是 Fusion 风格）可能不会显示一个明显的分隔箭头，导致用户不知道按钮旁边还有一个可点击的箭头区域。如果你发现箭头不够明显，可以通过 QSS 来自定义箭头的样式。

第二个坑是 `setDefaultAction()` 之后手动设置的文字和图标被覆盖。前面已经说过了，绑定 action 后按钮的一切外观属性都由 action 驱动。如果你需要动态改变按钮文字，去改 action 的 `setText()` 而不是按钮的。

第三个坑是在 QToolBar 中手动设置 `setToolButtonStyle()` 不生效。这也是前面提到的——工具栏的全局样式会覆盖按钮的本地样式。如果你真的需要某个按钮的样式跟其他按钮不同，考虑用 `QWidget::setStyleSheet()` 给那个按钮单独设置 QSS 来绕过这个限制，或者把它放在工具栏外面。

第四个坑是 `DelayedPopup` 的延迟时间不可直接配置。延迟时间由 `QStyle::SH_ToolButton_PopupDelay` 这个 style hint 决定，默认大约 600 毫秒。如果你觉得太长或太短，可以通过 `QApplication::setStyle()` 切换 style 或者子类化 QStyle 来修改这个值——但说实话，大多数情况下默认的延迟时间已经够用了。

第五个坑是 QToolButton 在 QToolBar 之外使用时不会自动调整大小。在工具栏中，QToolButton 会根据 `iconSize` 和 `toolButtonStyle` 自动计算合适的大小。但在普通 QWidget 布局中，QToolButton 的尺寸计算跟 QPushButton 差不多，需要你手动设置 `setFixedSize()` 或者依赖布局来管理大小。如果你在工具栏外使用 QToolButton 并且设置了 `ToolButtonIconOnly` 模式，按钮可能会变得特别小——记得用 `setMinimumSize()` 或 `setFixedSize()` 来约束。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow，顶部放一个 QToolBar，工具栏里放多个 QToolButton 展示不同模式。窗口中央放一个 QTextEdit 作为文档编辑区。工具栏的按钮分为三组：第一组是"文件操作"按钮，使用 `MenuButtonPopup` 模式，按钮主体点击弹出"保存成功"提示（通过 `setDefaultAction`），箭头弹出包含"保存""另存为""保存全部"的菜单；第二组是"编辑操作"按钮，使用 `DelayedPopup` 模式，包含"撤销""重做"两个按钮，长按弹出操作历史列表，快速点击直接执行撤销/重做并在 QTextEdit 中记录日志；第三组是纯菜单按钮，使用 `InstantPopup` 模式，弹出"插入"菜单（插入时间、插入日期、插入模板文字）。窗口底部放一个 QPushButton 用于切换工具栏的 `toolButtonStyle`，在 IconOnly 和 TextBesideIcon 之间来回切换，让你直观感受工具栏自动调整样式的效果。

几个提示：`MenuButtonPopup` 需要同时调用 `setMenu()` 和 `setDefaultAction()`；`DelayedPopup` 的快速点击会触发 `clicked()` 信号；切换工具栏样式用 `toolbar->setToolButtonStyle()`；QTextEdit 的 `append()` 方法可以在末尾追加一行文字。

## 6. 官方文档参考链接

[Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html) -- 工具栏按钮

[Qt 文档 · QToolBar](https://doc.qt.io/qt-6/qtoolbar.html) -- 工具栏

[Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html) -- 动作类

[Qt 文档 · QMenu](https://doc.qt.io/qt-6/qmenu.html) -- 菜单控件

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 按钮基类

---

到这里，QToolButton 的四个核心维度我们就全部梳理完了。`setToolButtonStyle` 让你控制按钮上显示什么内容，`setPopupMode` 提供了 QPushButton 做不到的"按钮与菜单分离交互"能力，`setDefaultAction()` 把按钮的整个生命周期跟 QAction 绑定在一起实现了"一处定义到处使用"，而在 QToolBar 中的自动样式适配机制则让你不需要手动管理工具栏中每个按钮的显示模式。QToolButton 看起来像 QPushButton 的一个变体，但它在工具栏场景下的设计考量远比 QPushButton 深入，用好它能让你的工具栏交互体验上一个台阶。

## 进阶：QToolButton 进阶


入门篇 QToolButton 基础 把 setToolButtonStyle 的显示模式、setPopupMode 的三种弹出策略、setDefaultAction 的绑定连同 QToolBar 里的样式自适应过了一遍，往工具栏上摆几个按钮够用。[3.17 QPushButton 进阶](17-qpushbutton) 结尾留了个话头，点主体执行默认操作、点箭头挑更多选项，出路在 QToolButton 身上。按钮五连走到第二个，咱们把一个现象摆在眼前。同一个 QToolButton 挂着同一个菜单，快速点一下，clicked 响了，动作照常执行。换成按住一秒再松手，菜单弹了出来，clicked 一声不吭。QPushButton 挂菜单时 clicked 从头沉默到尾，QToolButton 把点击与弹菜单的分界做成了三档可调，分岔点就在按住多久，本篇把三档模式连同它们牵动的信号时序一起理清。

笔者把三个容易把人问住的场面摆出来。方向按钮设了 setIcon，图标从头到尾不露面。您在 pressed 里发起网络请求，用户长按想弹菜单时，请求早已经出去了。给按钮 setText 改了个字样，action 状态一变，字样被拉回原样。三个场面各有一套根因，本篇讲三件事：箭头与图标在绘制层的归属，三种弹出模式下信号的触发时序，工具栏里 autoRaise 的来历与 action 对外观的接管。

### 箭头压过图标：setArrowType 与 setIcon 只能活一个

`setArrowType(Qt::DownArrow)` 让按钮画一个标准方向箭头，上、下、左、右四选一，做滚动区两端的调节按钮、绘图区的平移指示都靠它。它有个不写在使用说明里的脾气：跟 setIcon 谁也容不下谁。咱们要是两个都设，按钮上只有箭头，图标一次都不露面。

根因在绘制层。ArrowType 不是 Qt::NoArrow 时，QToolButton 的 initStyleOption 填样式选项时，会往里面挂一个 Arrow 特性。QStyle 沿着绘制按钮标签的路径（CE_ToolButtonLabel）走，先查这个特性，挂了就画箭头，走的是 PE_IndicatorArrowUp、PE_IndicatorArrowDown 这些图元，图标的 pixmap 分支根本轮不上。qcommonstyle.cpp 的判断旁边留着一句注释原话“Arrow type always overrules and is always shown”，翻译过来是箭头总是压过一切并且始终显示。咱们想让箭头按钮换成自己的图标，改 setIcon 没用，得把 `setArrowType()` 设回 Qt::NoArrow。

箭头按钮的 sizeHint 由 QStyle 按箭头尺寸计算，比带文字的按钮小一截。您把它放进布局，占的地方可能比预期的还小，需要 `setFixedSize()` 或 `setMinimumSize()` 把尺寸稳住，配套示例的四个方向按钮就是 `setFixedSize(32, 32)` 固定的。

“图标加下拉箭头”的组合（比如刷新图标旁边带个向下的小箭头）咱们另有出路，不必跟 setArrowType 较劲。更常见的一条是 MenuButtonPopup 模式，它自带的箭头指示由 QStyle 单独绘制，跟图标互不干扰，下方代码里的方式二走的就是这条路，后文还会展开。剩下两条路，一条是自己合成一张带箭头的 QIcon，另一条是用 QSS 的 sub-control 补画指示器。

```cpp
// 方式一：纯箭头按钮
auto *scrollDown = new QToolButton();
scrollDown->setArrowType(Qt::DownArrow);
scrollDown->setAutoRaise(true);  // 扁平化外观，更像滚动箭头

// 方式二：自定义图标 + 下拉箭头（不用 setArrowType）
auto *exportBtn = new QToolButton();
exportBtn->setIcon(QIcon(":/icons/export.png"));
exportBtn->setMenu(exportMenu);
exportBtn->setPopupMode(QToolButton::MenuButtonPopup);
```

配套示例顶部的工具栏摆着上、下、左、右四个方向按钮，点击后状态栏报出方向，日志区同步记一笔。咱们可以当场做个实验：给某个方向按钮补一行 setIcon，跑起来图标不露面，箭头照画。再把 setArrowType 那行改成 Qt::NoArrow，图标才出现。绘制的归属，两轮运行就看明白了。

### 按下、按住、点箭头：三种弹出模式各走各的路

17 篇讲过 QPushButton 挂菜单的机制，按下触发的内部槽调 `menu->popup()` 异步弹出菜单，菜单抢走鼠标释放事件，clicked 凑不齐按下后原地释放的条件，从此沉默。QToolButton 的三种弹出模式，差别就在按下之后走哪条路。咱们把 DelayedPopup 的时序从头顺一遍。

按下鼠标，QAbstractButton::mousePressEvent 让按钮进入按下状态，pressed 信号当场发出。QToolButton 在构造时就把 pressed 连到了一个私有槽上，槽里先查按钮有没有菜单，查到了且模式是 DelayedPopup，就启动一个内部定时器，时长取自 QStyle 的 SH_ToolButton_PopupDelay 样式提示，CommonStyle 默认 600 毫秒。到点之前松手，released 信号触发另一个私有槽把定时器停掉，clicked 随后照常发出，用户得到一次普通点击。定时器先到点，按钮把菜单以同步模态的 exec 循环弹出，与 QPushButton 那边的异步 popup 是两条路。菜单一弹就接管了鼠标，释放事件归它管，按钮的 clicked 不会再来。Qt 文档举的原型咱们都熟，浏览器工具栏的后退按钮，快点点它就后退一页，按住它就弹出历史列表。

这套时序里有一处要留神。定时器是 pressed 之后才启动的，pressed 自己在按下那一瞬就发出去了，用户最后是快按还是长按，它一概不管。您要是把不可逆的操作（发起网络请求、删一份文件）连在 pressed 上，用户长按想弹菜单，操作已经在按下那一下执行了，收不回来。刷新按钮外观、预取数据一类的状态准备放 pressed 没问题，动作本身，放 clicked 或 action 的 triggered 里才安全。

InstantPopup 把延迟去掉。按下那一瞬 pressed 照常发出，同一个私有槽发现模式是 InstantPopup，不等定时器，当场调 `showMenu()` 把菜单弹出来，同步模态循环就此接管，clicked 不会再有。菜单每次将弹未弹时，QMenu 会发 aboutToShow 信号，咱们想动态更新菜单内容（最近打开的文件、当前可用的设备），挂它最稳，它不依赖按钮侧的信号时序，17 篇里笔者建议过同一个入口。

```cpp
connect(menu, &QMenu::aboutToShow, this, [this]() {
    // 每次弹出菜单前动态更新选项
    menu->clear();
    for (const auto& item : getRecentItems()) {
        menu->addAction(item.name, this, [item]() { openItem(item); });
    }
});
```

MenuButtonPopup 把一个按钮划成两个区。咱们看箭头区，它单独绘制、有自己的按下反馈，视觉上与主体分得开。区域边界由 QStyle 的 subControlRect 给出，落在 SC_ToolButtonMenu 这个子控件上。点击落在箭头区，mousePressEvent 里当场调 `showMenu()` 弹出菜单，然后提前返回，pressed 与 clicked 一个都不发。QToolButton 连 hitButton 都覆写过，菜单关闭后的释放事件也凑不出 clicked。点击落在主体区，一切照普通按钮走，pressed、released、clicked 依次到来。

三种模式的信号归宿，咱们列一张表：

| 弹出模式 | pressed | 快速点击 | 按住不放 |
| -------- | -------- | -------- | -------- |
| DelayedPopup | 按下即发 | clicked 正常触发 | 约 600 毫秒后弹菜单，clicked 不触发 |
| InstantPopup | 按下即发，先于弹菜单 | 菜单立刻弹出，clicked 不触发 | 菜单已在屏上 |
| MenuButtonPopup | 点主体发，点箭头不发 | 点主体 clicked 正常，点箭头弹菜单 | 主体按住不弹菜单 |

#### 一道调试题：DelayedPopup 的菜单迟迟不弹

咱们再看一段代码，用户怎么按，菜单都不出来，您先自己找找原因：

```cpp
auto *btn = new QToolButton();
btn->setPopupMode(QToolButton::DelayedPopup);
auto *menu = new QMenu(btn);
menu->addAction("选项");
// 没有调用 btn->setMenu(menu)

connect(btn, &QToolButton::clicked, []() {
    qDebug() << "clicked";
});
```

咱们把毛病定位到 menu 从没挂到按钮身上。QToolButton 判断自己有没有菜单，查三处：setMenu 挂进来的菜单，defaultAction 自带的菜单，按钮上除了 defaultAction 之外还挂着的其他 action。三处都查不到，那个私有槽在启动定时器之前就返回了，长按定时器压根没启动过，按钮的行为跟普通按钮一模一样，clicked 正常触发。menu 对象倒是创建出来了，父对象还是 btn，只是从头到尾没人用它，白占一份资源。修法就是把 `btn->setMenu(menu)` 补上，setMenu 与 setPopupMode 谁先谁后都行，两个属性各管各的，运行时才合到一起起作用。第三处还解释了一个少见的行为，按钮上挂了额外 action 却没设菜单时，长按会把这些 action 弹成一个临时菜单。

配套示例把三种模式摆成了可以动手的对比，咱们挨个点过去。中央区域一排三个按钮，DelayedPopup 那个同时连着 pressed 与 clicked 两条日志探针。咱们快速点它，两条都落，pressed 在前。再按住一秒，pressed 那条落完菜单弹出，clicked 那条不会来。InstantPopup 那个点下去，菜单立刻弹出，日志里落一条 pressed。按下那一瞬它就发出了，驱动弹菜单的正是这一下，正文前面推的时序当场看得见。clicked 探针从头到尾不落，它的标注写着“不应出现”，动静与标注对得上。顶部工具栏的 History 按钮是 DelayedPopup 的实用版。咱们快速点它，撤销计数在日志里往上走。按住它，最近十条操作记录弹出来，菜单内容由 aboutToShow 在每次弹出前重建，咱们一次撤销都没做过时，看到的是一个禁用的占位项。旁边的 Export 按钮是 MenuButtonPopup 的实用版，点主体记一笔默认导出，点箭头弹出 PDF、PNG、SVG 三种格式，两类日志一眼分得开。

### 进了工具栏就自动扁平：autoRaise 的来历与 action 的接管

QToolButton 一放进 QToolBar，边框和背景就没了，悬停时才浮一层轻高亮，工具栏按钮的标准长相。这件事不是 QToolBar 动的手，QToolButton 在 changeEvent 里处理父控件变化事件，发现新父控件是 QToolBar，就把 autoRaise 顶成 true，写在 qtoolbutton.cpp 里短短几行。工具栏代建的按钮（addAction 路径）出生时还另有一行显式的 setAutoRaise(true)，写在 qtoolbarlayout.cpp 里。您用 addWidget 把自己 new 的按钮放进去，父控件一换，同样自动变 true，两条路走到的是同一个结果。这是工具栏的视觉惯例，绝大多数情况下不必去改。

[3.12 QAbstractButton 基类进阶](12-qabstractbutton-base) 讲 QStyleOptionButton 的 features 字段时提过：QPushButton 的扁平用 features 里的 Flat 标记，QToolButton 的扁平用 QStyleOptionToolButton 的 autoRaise。工具栏外手动 `setAutoRaise(true)` 也合法，只是它向 QStyle 声明的是“按工具栏风格画我”，画成什么样各家样式说了算：Fusion 悬停时铺一层浅灰背景，Windows 样式悬停时给一点蓝色高亮，macOS 样式下可能什么变化都看不出。想跨样式统一观感，咱们得自己补 QSS。

setDefaultAction 与 setMenu 可以同时挂在同一个按钮上，分工清楚。action 管文字、图标、enabled、checked 这些外观与状态，点击主体时，按钮自己的 clicked 会照常到来，action 的 triggered 也一并发出。menu 管弹出，箭头区域的点击交给它。绑定的 action 自己带着菜单时，setDefaultAction 还会顺手把 popupMode 切到 MenuButtonPopup，qtoolbutton.cpp 里写着，连 Qt 源码注释都承认这是工具栏时代留下的默认行为。这个切换有一个前置：函数进门先记下按钮当下有没有菜单（源码里的 hadMenu 变量），按钮此前已经挂了菜单，模式就不动。您要是先 setMenu 给按钮挂了自己的菜单，再 setDefaultAction 绑一个带菜单的 action，popupMode 不会被强切，弹出的还是您挂上的那份菜单。所以“按钮执行默认操作、箭头挑更多选项”的组合，咱们用一个带菜单的 action 就配齐了。

绑了 action，按钮的外观就归 action 管，这里有一处不动声色的覆盖。action 挂上后，它的任何属性变动都以 ActionChanged 事件送到按钮的 actionEvent，处理时对 defaultAction 重跑一遍 setDefaultAction，按钮的 text、icon、tooltip，连同 enabled，全按 action 的当前值重新灌一遍。您要是 `btn->setText("另存为")` 手动改了字样，action 那边任何一次变动（setEnabled、setChecked 都算）都把字样拉回 action 的 text。想改外观，改 action，别碰按钮自己的 setter：

```cpp
auto *action = new QAction("保存");
action->setIcon(QIcon::fromTheme("document-save"));

auto *btn = new QToolButton();
btn->setDefaultAction(action);
btn->setText("另存为");  // 这行会被 action 的 text 同步覆盖

// 正确做法：通过 action 修改
action->setText("另存为");
```

还有一处跟 QToolBar 相关的范围问题值得说清，它要把入门篇 3.4 的说法收窄一步。入门篇讲过，工具栏设好 toolButtonStyle 后栏内按钮自动跟随，切换后所有按钮立即变样。这话对 addAction 代建的按钮成立，addWidget 放进去的自有按钮不在跟随之列。`setToolButtonStyle()` 与 `setIconSize()` 看着像管全工具栏，官方文档写得直白：样式只给以 action 形式添加的按钮，addWidget 放进去的 QToolButton，拿不到这个 button style。源码对得上，工具栏代建按钮时顺手把 toolButtonStyleChanged、iconSizeChanged 两个信号连到按钮上，addWidget 的自有按钮没被连上那两个信号。配套示例正好摆着现成的对照：Toggle Style 按钮是 addAction 代建的，点击在 IconOnly 与 TextBesideIcon 之间切换，变样的只有它自己。History 与 Export 是 addWidget 放进去的，切换对它们不生效。四个方向按钮没 text 也没 icon，从始至终只有箭头。您要让自己的按钮跟随工具栏风格，要么改用 addAction 交给工具栏代建，要么自己监听 toolButtonStyleChanged 与 iconSizeChanged，手动做同步。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QToolButton 属于 QtWidgets 模块，内容涉及 QToolBar、QMenu、QAction 与 QStyle 的协作，示例可在任何支持 Qt 6 的桌面平台上编译运行。

[Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html) -- 工具栏按钮，包含 ArrowType 和 PopupMode 的详细说明

[Qt 文档 · QToolBar](https://doc.qt.io/qt-6/qtoolbar.html) -- 工具栏，setToolButtonStyle / setIconSize 的作用范围（只管 addAction 代建的按钮）

[Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html) -- 动作类，与 QToolButton 的绑定机制

[Qt 文档 · QMenu](https://doc.qt.io/qt-6/qmenu.html) -- 菜单控件，aboutToShow 信号

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- 样式系统，SH_ToolButton_PopupDelay 等 style hint

---

17 篇留下的弹出模式话头到这里有了着落。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/18-qtoolbutton-advanced/，可执行文件 18-qtoolbutton-advanced）完整玩一轮。DelayedPopup 按钮快按与长按各来一次，两条日志探针的先后对着正文看。InstantPopup 按钮点一下，把 pressed 探针的动静记下来。Toggle Style 切换前后扫一遍整个工具栏，谁变了样谁没变，两个信号的连接范围肉眼可辨。给某个方向按钮补一行 setIcon 再跑，箭头与图标谁上场当场就能看到。下一篇 [3.19 QRadioButton 进阶](19-qradiobutton) 讲按钮五连的第三个 QRadioButton，QButtonGroup 的 exclusive 边界与 idClicked 的信号选择，互斥这摊事比入门篇看到的要深。
