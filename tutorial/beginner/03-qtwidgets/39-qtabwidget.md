---
title: "QTabWidget：标签页控件"
description: "如果你的应用有\"设置\"界面，十有八九你会看到标签页——\"常规\"、\"外观\"、\"高级\"、\"关于\"，每个标签背后藏着一整页控件。浏览器更不用说了，整个窗口就是一个巨型标签页管理器。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QTabWidget：标签页控件


## 1. 前言 / 桌面应用里出场率最高的多页容器

如果你的应用有"设置"界面，十有八九你会看到标签页——"常规"、"外观"、"高级"、"关于"，每个标签背后藏着一整页控件。浏览器更不用说了，整个窗口就是一个巨型标签页管理器。标签页这种交互范式之所以如此普及，根本原因在于它能在不增加导航层级的前提下把大量控件平铺在不同的页面上——用户一眼就能看到所有分类标签，点一下就切换，不需要像向导对话框那样一步一步点"下一步"。

Qt 提供的 QTabWidget 就是这个范式的标准实现。它把一个标签栏（QTabBar）和一个堆叠页面区域（QStackedWidget）打包在一起，对外提供 addTab、insertTab、removeTab 这套 API 来动态管理标签页的增删，用 setTabPosition 控制标签栏放在上、下、左、右哪个位置，用 currentChanged 信号通知你用户切换了标签页。此外，setTabIcon 和 setTabToolTip 提供了标签的视觉美化手段——给每个标签加上小图标和悬浮提示，让界面更专业。

今天的内容分四个部分：QTabWidget 的基本创建和标签页的动态增删管理，标签栏位置和形状的配置，currentChanged 信号的响应机制，以及通过 setTabIcon 和 setTabToolTip 对标签进行视觉美化。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QTabWidget 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。示例代码中用到了 QTabWidget、QLabel、QLineEdit、QTextEdit、QSpinBox、QComboBox、QPushButton、QVBoxLayout、QHBoxLayout 以及标准对话框相关的控件。

## 3. 核心概念讲解

### 3.1 标签页的动态增删管理

QTabWidget 最核心的操作就是在运行时动态添加、插入和删除标签页。这三个操作分别对应 addTab、insertTab 和 removeTab 三个方法。

addTab(QWidget *page, const QString &label) 是最常用的添加方式——传入一个 QWidget 作为页面内容，再传入标签上显示的文字。QTabWidget 会把这个页面添加到最后一个标签的位置。你可以在创建 QTabWidget 后连续调用多次 addTab 来构建出完整的标签页结构。

```cpp
auto *tabs = new QTabWidget;

auto *generalPage = new QWidget;
// ... 给 generalPage 设置布局和控件 ...

auto *networkPage = new QWidget;
// ... 给 networkPage 设置布局和控件 ...

tabs->addTab(generalPage, "常规");
tabs->addTab(networkPage, "网络");
```

insertTab(int index, QWidget *page, const QString &label) 的行为和 addTab 类似，但它允许你指定插入位置。比如你有一个标签页管理器，用户可以新建标签页，新标签页需要插到当前标签的后面而不是末尾——这时就用 insertTab。index 参数是从 0 开始的，插入后原来 index 及之后的标签页都会往后移一位。如果 index 等于 count()（即当前标签页总数），效果等同于 addTab。

removeTab(int index) 删除指定位置的标签页。这里有一个非常关键的细节：removeTab 只是把页面从 QTabWidget 的管理中移除，但不会 delete 这个 QWidget。也就是说，如果你在堆上 new 了一个页面，removeTab 之后这个页面的内存仍然存在，你需要自己负责 delete。如果你希望移除的同时销毁页面，得手动 delete——或者在 removeTab 之前先取出页面指针，removeTab 之后再 delete。

```cpp
// 移除第 2 个标签页并销毁其内容
QWidget *doomed = tabs->widget(2);
tabs->removeTab(2);
delete doomed;
```

和增删相关的还有 count() 返回当前标签页总数，widget(int index) 返回指定位置的 QWidget 指针，indexOf(QWidget *page) 返回指定页面所在的索引。这三个方法在动态管理标签页时经常用到——比如你想知道某个页面是否还在标签页中，就调用 indexOf，返回 -1 说明已经不在了。

QTabWidget 在标签页数量为 0 时不会崩溃，但标签栏区域会变成一块空白。如果你的应用有"关闭所有标签页"的场景，建议在 count() 变为 0 时显示一个占位提示或者隐藏整个 QTabWidget。

有一个容易踩的坑：当你在槽函数中响应某个标签页的按钮点击来 removeTab 时，如果删除的是当前活动的标签页，QTabWidget 会自动切换到相邻的标签页（优先切换到前一个，如果没有前一个则切换到后一个），同时触发 currentChanged 信号。如果你的槽函数逻辑依赖于"当前标签页"的状态，需要意识到这个自动切换行为——删除操作结束后"当前标签页"已经不是你预期的那个了。

### 3.2 setTabPosition 与 setTabShape

默认情况下，标签栏显示在 QTabWidget 的上方。但你可以通过 setTabPosition(QTabWidget::TabPosition) 把标签栏挪到下方、左侧或右侧。四个可选值分别是 QTabWidget::North（上方，默认）、QTabWidget::South（下方）、QTabWidget::West（左侧）和 QTabWidget::East（右侧）。

```cpp
tabs->setTabPosition(QTabWidget::North);   // 标签在上方（默认）
tabs->setTabPosition(QTabWidget::South);   // 标签在下方
tabs->setTabPosition(QTabWidget::West);    // 标签在左侧
tabs->setTabPosition(QTabWidget::East);    // 标签在右侧
```

当标签栏放在左侧或右侧时，标签文字默认是垂直排列的——每个标签的图标在上、文字在下，标签整体水平宽度会比较窄。如果你觉得这种布局不够好看，可以通过 QSS 给 QTabBar::tab 设置固定宽度或者通过 setStyle 自定义标签外观。左右侧标签栏在一些工具型应用中比较常见，比如 Photoshop 的属性面板、IDE 的侧边工具栏——标签文字短、图标明确的情况下，左右布局比上下布局更节省垂直空间。

setTabShape(QTabWidget::TabShape) 控制标签的外形。默认值是 QTabWidget::Rounded（圆角标签），另一个选项是 QTabWidget::Triangular（三角形标签）。Rounded 是绝大多数应用的标准外观——标签的四个角是圆弧形的。Triangular 会把标签画成三角形或者梯形的形状，视觉上更棱角分明。实际上 Triangular 样式在日常应用中几乎见不到，它主要出现在一些特殊的主题或者嵌入式设备的 UI 中。

```cpp
tabs->setTabShape(QTabWidget::Rounded);     // 圆角（默认）
tabs->setTabShape(QTabWidget::Triangular);  // 三角形
```

还有一个相关的属性是 tabsClosable()。通过 setTabsClosable(true) 可以在每个标签的右侧显示一个关闭按钮（小叉号）。用户点击关闭按钮时，QTabWidget 会发出 tabCloseRequested(int index) 信号。注意，这个信号只是通知你"用户想关闭这个标签"，QTabWidget 不会自动删除标签页——你需要在槽函数中自己调用 removeTab。

```cpp
tabs->setTabsClosable(true);

connect(tabs, &QTabWidget::tabCloseRequested,
        this, [tabs](int index) {
    QWidget *page = tabs->widget(index);
    tabs->removeTab(index);
    delete page;
});
```

setMovable(bool) 控制用户是否可以通过拖拽来重新排列标签的顺序。设为 true 后，用户可以按住标签拖动来改变标签页的位置。这个功能在浏览器式标签页管理中特别常见。

```cpp
tabs->setMovable(true);   // 允许拖拽排序
```

### 3.3 currentChanged 信号响应标签切换

QTabWidget 在用户切换标签页时会发出 currentChanged(int index) 信号，参数是切换后新标签页的索引。这个信号在你需要根据当前标签页状态更新其他 UI 元素时非常有用——比如菜单栏的可用操作随标签页变化，或者状态栏显示当前标签页的上下文信息。

```cpp
connect(tabs, &QTabWidget::currentChanged,
        this, [this](int index) {
    if (index < 0) return;  // 所有标签被移除时会触发 index == -1

    QString tabText = tabs->tabText(index);
    m_statusLabel->setText(
        QString("当前页面: %1 (第 %2 页)").arg(tabText).arg(index + 1));
});
```

这里要注意一个细节：当标签页被移除导致当前标签变化时，currentChanged 也会触发。如果所有标签页都被移除了，currentChanged 会发出一次 index == -1 的信号。你的槽函数必须处理 index < 0 的情况，否则调用 tabs->widget(-1) 会返回 nullptr，后续操作大概率会崩溃。

另一个相关的信号是 tabBarClicked(int index)，在用户点击标签栏上的标签时触发——即使用户点击的已经是当前标签页（也就是没有实际切换发生）。这个信号和 currentChanged 的区别在于：currentChanged 只在标签页真正切换时才触发，tabBarClicked 在任何点击标签时都触发。

setCurrentIndex(int index) 和 setCurrentWidget(QWidget *widget) 用于在代码中程序化地切换标签页。这两个方法会触发 currentChanged 信号。如果你需要在不触发信号的情况下切换标签页——虽然不太推荐，但确实有这种场景——可以用 blockSignals(true) 临时阻塞信号：

```cpp
tabs->blockSignals(true);
tabs->setCurrentIndex(0);
tabs->blockSignals(false);
```

currentIndex() 返回当前标签页的索引（从 0 开始），currentWidget() 返回当前标签页对应的 QWidget 指针。如果 QTabWidget 中没有标签页，currentIndex() 返回 -1，currentWidget() 返回 nullptr。

### 3.4 setTabIcon 与 setTabToolTip 标签美化

纯文字标签在标签页数量少的时候没问题，但当标签页多了或者你希望界面更专业时，给标签加上图标和悬浮提示会让交互体验好很多。

setTabIcon(int index, const QIcon &icon) 给指定标签设置图标。图标显示在标签文字的左侧，尺寸由 QTabBar 的 iconSize 属性决定，默认大约是 16x16 像素。你可以通过 tabBar()->setIconSize(QSize(24, 24)) 来调整图标大小。

```cpp
tabs->addTab(generalPage, "常规");
tabs->addTab(networkPage, "网络");
tabs->addTab(advancedPage, "高级");

tabs->setTabIcon(0, QIcon::fromTheme("preferences-system"));
tabs->setTabIcon(1, QIcon::fromTheme("network-wired"));
tabs->setTabIcon(2, QIcon::fromTheme("preferences-other"));
```

QIcon::fromTheme() 会从系统主题图标中加载指定名称的图标。在 Linux 上这通常能正常工作（系统有 freedesktop.org 图标主题），但在 Windows 和 macOS 上可能找不到对应的图标名。如果你需要跨平台一致的图标，建议把图标资源打包进 qrc 资源文件，用 QIcon(":/icons/general.png") 这种方式加载。

setTabToolTip(int index, const QString &tip) 设置鼠标悬浮在标签上时显示的提示文字。这个功能在标签文字被截断时特别有用——比如窗口太窄导致标签文字显示不全，用户把鼠标悬停在标签上就能看到完整的提示。

```cpp
tabs->setTabToolTip(0, "常规设置：语言、主题、启动选项");
tabs->setTabToolTip(1, "网络设置：代理、DNS、连接超时");
tabs->setTabToolTip(2, "高级设置：调试、日志、实验性功能");
```

setTabText(int index, const QString &text) 可以在运行时修改已有标签的文字，setTabWhatsThis(int index, const QString &text) 设置"这是什么"帮助文本（在 Windows 上按 Shift+F1 触发，现代应用中很少用到）。

还有一个实用的方法 setTabEnabled(int index, bool enabled)——它可以禁用某个标签页。禁用后标签文字变灰，用户无法点击切换到该标签页，但标签仍然可见。这比 removeTab 更温和：你不想让用户访问某个标签页，但又想让它保持可见，用 setTabEnabled(false) 就行。

```cpp
tabs->setTabEnabled(2, false);  // 禁用"高级"标签页
```

对应的 tabEnabled(int index) 查询某个标签是否启用，setTabVisible(int index, bool visible)（Qt 5.15+ 引入）可以隐藏标签但保留页面在内部管理中。

## 4. 踩坑预防

第一个坑是 removeTab 不会 delete 页面控件。如果你 new 了 QWidget 放进 QTabWidget，之后 removeTab 只是从管理列表中移除，内存泄漏就在那摆着。正确做法是 removeTab 之后手动 delete 取出的 widget 指针，或者一开始就用 setAttribute(Qt::WA_DeleteOnClose) 但这在 QTabWidget 场景下不太适用——最靠谱的还是手动管理生命周期。

第二个坑是 currentChanged 信号在所有标签被移除时会发出 index == -1。如果你的槽函数里直接用 index 去 widget(index) 或者 tabText(index)，必定越界或者拿到 nullptr。槽函数开头加一行 if (index < 0) return; 是最简单的防御。

第三个坑是 setTabPosition(QTabWidget::West) 或 QTabWidget::East 时标签文字的可读性问题。垂直标签栏默认会把文字旋转 90 度排列，如果标签文字较长，整个标签栏会变得很宽或者文字被截断。建议在使用左右标签栏时保持标签文字简短，或者配合图标使用——让图标承担主要的识别功能，文字作为辅助。

第四个坑是 setTabsClosable(true) 配合 setMovable(true) 的交互冲突。在 Qt 6.9 中这两个功能可以共存，但点击关闭按钮时手指稍微一移动就可能被识别为拖拽操作而不是点击。如果你的用户反馈"关闭按钮不好按"，可以考虑在 tabCloseRequested 槽函数中加一个确认对话框，或者干脆用右键菜单提供关闭功能。

第五个坑是标签页数量过多时的溢出问题。当标签数超出标签栏的可见宽度时，QTabBar 会自动显示滚动箭头。但如果你用的是 setTabPosition(West) 或 (East)，标签过多时滚动箭头出现在标签栏的上下端——视觉上可能不太明显，用户可能不知道还有更多标签。这种情况下考虑使用 elideMode 来控制文字截断方式：tabs->setElideMode(Qt::ElideRight) 会让超长标签文字在右侧显示省略号。

## 5. 练习项目

我们来做一个综合练习：创建一个"系统设置"窗口，使用 QTabWidget 组织四个标签页。"常规"标签页包含用户名 QLineEdit、语言选择 QComboBox、自动启动 QCheckBox；"网络"标签页包含代理地址 QLineEdit、端口 QSpinBox，并用 setTabIcon 给标签配上对应的系统主题图标；"外观"标签页包含深色模式 QCheckBox 和字体大小 QSpinBox；"高级"标签页默认被 setTabEnabled(false) 禁用，但通过一个 QCheckBox 可以解锁它。窗口底部有一个状态栏，通过 currentChanged 信号实时显示当前标签页的名称和索引。标签栏放在上方，使用 Rounded 形状，开启 tabsClosable 和 movable 功能。

提示：禁用标签页用 setTabEnabled(index, false)，解锁时通过 setTabEnabled(index, true) 恢复。关闭标签时在 tabCloseRequested 槽中 removeTab + delete 页面指针。

## 6. 官方文档参考链接

[Qt 文档 -- QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html) -- 标签页控件

[Qt 文档 -- QTabBar](https://doc.qt.io/qt-6/qtabbar.html) -- 标签栏控件（QTabWidget 内部使用的标签栏）

[Qt 文档 -- QTabWidget::TabPosition](https://doc.qt.io/qt-6/qtabwidget.html#TabPosition-enum) -- 标签位置枚举

---

到这里，QTabWidget 的核心用法就全部讲完了。addTab/insertTab/removeTab 构成了标签页动态管理的三角支柱，setTabPosition 和 setTabShape 让标签栏的布局足够灵活，currentChanged 信号是标签页状态联动的核心，setTabIcon 和 setTabToolTip 则给标签赋予了更专业的视觉表现。QTabWidget 是 Qt 里最成熟的多页容器——如果你的界面需要把大量控件按功能分组呈现，标签页几乎永远是首选方案。掌握它的动态管理和信号机制，后面我们讲到 QTabBar 和 QStackedWidget 时你会发现很多概念是互通的。

## 进阶：QTabWidget 进阶


[3.38 QGroupBox 进阶](38-qgroupbox) 收尾时咱们约好来翻页签。QTabWidget 把一组组页面叠进同一块地盘，每层只露一个标题，用起来省心，壳底下的联动却值得咱们读一遍代码，看看页面堆叠与标签栏怎么接，关闭按钮为什么点了没动静，拖拽重排归谁管，标签多了往哪溢出。源稿有两处硬伤，iconSize 被说成没暴露、setTabBar 被说成不存在，正文按源码改准。

咱们把默认状态照源码记一遍。构造走 QTabWidgetPrivate::init，页面堆叠建在前面，对象名 qt_tabwidget_stackedwidget，标签栏随后落地，对象名 qt_tabwidget_tabbar，并且 setDrawBase(false)，出处（qtabwidget.cpp 第 190-218 行）。标签位置由构造里的样式提示决定，问的是 SH_TabWidget_DefaultTabPosition，North 保底，焦点代理也设给了标签栏，出处第 213-216 行。正文引用以 qtabwidget.cpp 为主，标签栏侧补 qtabbar.cpp，绘制与样式表侧补 qcommonstyle.cpp、qstylesheetstyle.cpp 的行号。

### 一根标签栏加一个堆叠页，连接全收在 setTabBar 里

壳里的组合关系，咱们从 setTabBar 读起。它把几路连接一次配好：QTabBar::currentChanged 接到私有槽 showTab，tabMoved 接到 tabMoved，tabBarClicked 与 tabBarDoubleClicked 原样中继，tabCloseRequested 只在 tabsClosable 已开时中继，出处（qtabwidget.cpp 第 711-736 行）。

setTabBar 本身是 protected，您想换成自定义的标签栏子类，机会在子类构造里、任何 addTab 之前，旧的内置栏会被 delete 掉，文档注释也明确要求在加标签之前调用，出处（qtabwidget.cpp 第 705-720 行，qtabwidget.h 第 135 行）。源稿说接口不存在，读漏了 protected 段。

查询类的接口也分头问两家，咱们拿 count() 与 indexOf() 对一下：count() 问标签栏，indexOf() 问堆叠页，出处（qtabwidget.cpp 第 688-692、1170-1174 行）。两侧靠回流机制保持同构，您随便问哪边，答案都一样。

切换的时序值得记牢。您调 setCurrentIndex，话落到 QTabBar::setCurrentIndex，同索引直接返回，拖拽进行中拒绝切换，出处（qtabbar.cpp 第 1401-1407 行）。

确实变了才发 QTabBar 的 currentChanged，进 showTab，那里调 stack->setCurrentIndex 把新页面立起来，随后才发 QTabWidget 自己的 currentChanged，出处（qtabwidget.cpp 第 755-761 行）。咱们在 currentChanged 槽里拿 currentWidget()，到手的已经是新页面，不用等下一轮事件循环。

增删的方向不对称，笔者读到这也停了半拍。insertTab 是双写，堆叠页插一条、标签栏插一条，出处（qtabwidget.cpp 第 435-446 行）。removeTab 却只调 stack->removeWidget，标签栏那边靠 QStackedWidget 的 widgetRemoved 信号回流到 QTabWidgetPrivate::removeTab，才删标签并重排布局，出处（qtabwidget.cpp 第 627-632、200、763-769 行）。

删页面从堆叠侧驱动，加页面在外层双写，咱们调试索引错位时按方向找源头，能少绕弯。

插入还带附赠行为。标签栏原本是空的，insertTab 落地第一根标签时自动把它设成当前项，插到当前项前面则只把当前索引往后顶一格、页面不动，出处（qtabbar.cpp 第 969-972 行）。标签文字里的 & 记号与 QGroupBox 的标题同路数，insertTab 拿 QKeySequence::mnemonic 抓成快捷键，出处第 964-966 行，您给标签写 “常规(&G)”，Alt 加 G 就能落到对应的标签上。

setTabEnabled 是又一处双写，标签栏那侧管视觉与点击，页面控件那侧挨个 setEnabled，出处（qtabwidget.cpp 第 524-530 行）。禁用标签只是点不进去，页面还躺在堆叠里，全禁用时窗口照样显示其中一页，咱们在官方文档 setTabEnabled 的说明里能读到原话。

### 关闭按钮是内置的 tabButton，点击只发信号

setTabsClosable(true) 之后您点关闭按钮没动静，原因在链路终点。QTabWidget::setTabsClosable 转发给标签栏，再把 QTabBar 的 tabCloseRequested 中继成自己的同名信号，出处（qtabwidget.cpp 第 1023-1036 行）。

标签栏那侧给每个标签 new 一个 CloseButton，QAbstractButton 的私有子类，出处（qtabbar.cpp 第 41-54 行）。它的绘制走 PE_IndicatorTabClose，尺寸问 PM_TabCloseIndicatorWidth 与 Height，工具提示写着 “Close Tab”，出处（qtabbar.cpp 第 2860-2878、2915 行）。点击之后 closeTab 拿 sender 与每个标签的 leftWidget、rightWidget 逐一比对找到索引，然后 emit tabCloseRequested，到这就停了，移除与销毁都在您手里，出处（qtabbar.cpp 第 771-792 行）。

关闭按钮落在哪一侧也不是写死的。侧别来自样式提示 SH_TabBar_CloseButtonPosition，common style 返回 RightSide，出处（qtabbar.cpp 第 2570 行，qcommonstyle.cpp 第 5349-5350 行）。样式表引擎也接管了同一条提示，您在 QSS 里给 close-button 规则写 position 对齐，靠左就答 LeftSide、靠右就答 RightSide，出处（qstylesheetstyle.cpp 第 5759-5767 行）。

侧别正是 setTabButton 冲突的根源。setTabButton 对同侧旧控件只 hide 不删，出处（qtabbar.cpp 第 2804-2812 行），您往 RightSide 塞进度条，内置关闭按钮被藏起来，closeTab 的比对从此找不到它，tabCloseRequested 也就停了。想在标签上带进度条又保留关闭，把自定义控件放 LeftSide，示例正是这么做的，出处（closable_tab_widget.cpp 第 179-192 行）。

还有一处连带的行为，关掉 tabsClosable 时，处在关闭侧的控件被无条件 deleteLater，代码分不清那是内置按钮还是您的自定义件，出处（qtabbar.cpp 第 2571-2581 行）。您把进度条放去了 RightSide，回头一关 tabsClosable，被清掉的就是那个进度条。

移除的写法有个顺序要守，咱们把次序摆正：widget(index) 要在 removeTab 之前取，移除之后同一个 index 指向的是下一页，您删错对象还算轻的，末尾标签时干脆拿回空指针。

示例的 handleCloseRequested 是范本，您照着它走：取指针、按需确认、removeTab、deleteLater，出处（closable_tab_widget.cpp 第 112-140 行）。连续关多个标签时索引会前移，您倒着遍历，或者攒一批索引再统一删。

源稿还有一处误传，咱们当场纠正。图标大小在 QTabWidget 上有公开的 setIconSize，属性挂在头文件里，实现是转给内部标签栏，出处（qtabwidget.cpp 第 1286-1304 行）。示例里写的 tabBar()->setIconSize(QSize(20, 20)) 与它等价，出处（closable_tab_widget.cpp 第 47-48 行），注释也写明了两条路等价。

### 拖拽重排整套在 QTabBar 手里

setMovable 在 QTabWidget 这边只有一行转发，出处（qtabwidget.cpp 第 1053-1056 行）。拖拽的实现，笔者把鼠标的按下与移动两个处理函数连起来读了一遍：按下时记下 dragStartPosition，位移的曼哈顿距离超过 QApplication::startDragDistance 才算开始拖，出处（qtabbar.cpp 第 2154-2156、2172-2177 行）。拖动过程中标签带着 dragOffset 跟手挪，松手才落位。

落位之后的联动在 moveTab。它重排内部列表并 emit tabMoved，出处（qtabbar.cpp 第 2087-2092 行），QTabWidgetPrivate::tabMoved 收到后，在 QSignalBlocker 里对堆叠页做一次 remove 加 insert，让页面顺序跟上标签，屏蔽信号是为了不给您塞多余的中继，出处（qtabwidget.cpp 第 771-777 行）。顺序只活在内存里，重启就丢，想跨重启保住顺序，得您自己写进设置。

### 溢出的两条路，滚动按钮或省略号

标签一多，咱们就得在长个儿与滚动之间选一边。usesScrollButtons 的默认值问样式提示 SH_TabBar_PreferNoArrows，出处（qtabbar.cpp 第 397-398 行）。

它还悄悄影响 sizeHint：滚动按钮开着时，QTabWidget 的 sizeHint 把标签栏那一维封顶在 200 像素，关着才允许随标签数长到屏幕尺寸，出处（qtabwidget.cpp 第 862-867、929-935 行）。您把按钮一开，窗口尺寸不再被标签栏绑架，代价是挤出去的标签要靠箭头找回来。

文字放不下归 elideMode 管。默认值同样问样式，common style 给 ElideNone，出处（qcommonstyle.cpp 第 5276-5278 行）。您一旦调过 setElideMode，用户标志 elideModeSetByUser 置位，之后样式变更也不再覆盖您的选择，出处（qtabbar.cpp 第 2510-2511、2458-2459 行）。示例里显式设了 Qt::ElideRight，超长标题右侧出省略号，出处（closable_tab_widget.cpp 第 41 行）。

### 位置、四角与自动藏栏

setTabPosition 看着管方向，咱们读实现只看到两步，存位置，折算成标签栏的 shape，出处（qtabwidget.cpp 第 960-1008 行）。East 与 West 的竖排文字，旋转的活儿不在标签栏手里，它发生在 common style 的 CE_TabBarTabLabel，East 转 90 度、West 转 -90 度，出处（qcommonstyle.cpp 第 1972-1997 行），您拿两侧页签对比着看，转向刚好相反。入门篇把竖排描述成图标在上、文字在下，与旋转出来的长相不同，竖排的呈现随样式走，您以本机样式为准。

键盘那边咱们也顺手试了，Ctrl 加 Tab 在页面间轮换，Shift 反着来，出处（qtabwidget.cpp 第 1111-1152 行）。

四角控件的归属咱们看准了，挂在 QTabWidget 本体，不挂标签栏，几何由 SE_TabWidgetLeftCorner 与 SE_TabWidgetRightCorner 两个子元素矩形决定，出处（qtabwidget.cpp 第 592-608、806-814 行）。文档注释提醒过，它只保证 North 与 South 下工作正常，East 与 West 属于没人管的地带，出处第 587-588 行，您真要用竖排页签，四角就别指望了。

tabBarAutohide 转发给标签栏的 autoHide，标签数不超过 1 时整根栏藏掉，出处（qtabwidget.cpp 第 1390-1400 行，qtabbar.cpp 第 763-769 行）。藏栏不影响尺寸测算，sizeHint 里查了 isAutoHidden，藏掉的栏不再往窗口尺寸里添贡献，出处（qtabwidget.cpp 第 163-167、861 行）。您做单文档界面时开着它，只剩一页的瞬间标签栏自己让位。

几何的重算节奏咱们也看了一眼。setUpLayout 在控件不可见时只标一个脏位就返回，等 showEvent 或 resizeEvent 再补算，出处（qtabwidget.cpp 第 784-797、955-958 行）。所以咱们在构造期连着 addTab 一串页面，布局活儿被攒着，显示那一刻一次算清。

### documentMode 连拨了一串开关

咱们把 setDocumentMode 的实现数了一遍，它连着调了标签栏的一串接口：setDocumentMode、setExpanding 取反、setDrawBase 同步开，出处（qtabwidget.cpp 第 1370-1377 行）。

expanding 默认是 true，标签会摊开占满空位，documentMode 把它关掉，咱们看到的标签就恢复自然宽度，出处（qtabbar.cpp 第 2651-2673 行）。外框那边，paintEvent 在 documentMode 下画完四角的底座线就提前返回，非 documentMode 才画整圈 PE_FrameTabWidget，出处（qtabwidget.cpp 第 1254-1283 行）。

外框一去，标签栏和页面容易糊在一起，您可以用 QSS 给 QTabWidget::pane 补一条顶线，示例就是这么处理的，出处（closable_tab_widget.cpp 第 43-45 行）。macOS 上 documentMode 会贴着原生样式走，跨平台验收时别拿某一个平台的效果当标准，要么统一开、要么统一关，再拿 QSS 兜住差异。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QTabWidget 与 QTabBar、QStackedWidget 同在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html) -- 标签页控件，tabsClosable、documentMode、tabBarAutohide 等属性与 tabCloseRequested 信号说明

[Qt 文档 · QTabBar](https://doc.qt.io/qt-6/qtabbar.html) -- 标签栏控件，setTabButton、movable、elideMode、usesScrollButtons 定义在此

[Qt 文档 · QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html) -- 堆叠页面容器，widgetRemoved 信号驱动 QTabWidget 删标签

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- 样式基类，SH_TabBar_CloseButtonPosition 等样式提示的定义处

[Qt 文档 · QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html) -- 堆叠布局，setCurrentIndex 与 removeWidget 的实际实现层

---

页签控件到这就拆完了，壳里的两件东西您都见过真身，下一程咱们单独去会标签栏本身，QTabBar 脱离 QTabWidget 之后还有一整套拖拽、按钮与选择策略的活儿，入口在 [3.40 QTabBar 进阶](40-qtabbar)。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/39-qtabwidget-advanced/，可执行文件 39-qtabwidget-advanced）。构造里四连开，setTabsClosable、setDocumentMode、setMovable、setElideMode 各就各位，出处（closable_tab_widget.cpp 第 38-41 行）。点 “当前标签加进度条”，进度条落在标签左侧，关闭按钮照常工作，出处第 179-192 行。往某个标签里敲几个字再点关闭，确认对话框会拦一下，出处第 112-140 行。入口在 main.cpp 第 13-21 行。

完成标准照旧。currentChanged 的槽里 currentWidget() 指向哪一页、依据哪几行代码，您指得出来。关闭按钮点下去为什么页面不动、链路在哪一行停住，您答得上来。RightSide 放了自定义控件后再关掉 tabsClosable，您的控件会遭遇什么，您不跑程序就能推。标签数翻倍之后窗口的 sizeHint 为什么不怎么长，您说得出来。
