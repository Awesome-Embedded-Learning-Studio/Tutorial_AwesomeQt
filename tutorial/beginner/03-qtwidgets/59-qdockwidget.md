---
title: "QDockWidget：可停靠浮动面板"
description: "如果你用过 Qt Creator、Visual Studio、Eclipse 这类 IDE，或者 GIMP、Blender 这类专业工具，"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QDockWidget：可停靠浮动面板


## 1. 前言 / Dock 面板是专业级应用的标配

如果你用过 Qt Creator、Visual Studio、Eclipse 这类 IDE，或者 GIMP、Blender 这类专业工具，一定会注意到它们都有一个共同特征：界面中存在大量可以拖拽、停靠、浮动、关闭的面板——项目浏览器、代码大纲、属性面板、输出窗口、调试控制台、颜色选择器……这些面板就是 QDockWidget 的典型应用场景。没有 Dock 面板的桌面应用只能把所有功能塞进一个固定的布局中，用户无法根据自己的工作流自定义界面——这在简单应用中没问题，但在复杂的专业工具中是不可接受的。

QDockWidget 是 QMainWindow 体系中负责"可停靠浮动面板"的类。它可以作为一个子面板停靠在 QMainWindow 的四个边缘（左、右、上、下），也可以被拖出窗口变成一个独立的浮动窗口。用户可以自由地调整 Dock 的位置、大小、显示/隐藏状态——这种"让用户自定义工作区"的能力是专业级桌面应用的标配。Qt Creator 本身就是 QMainWindow + 大量 QDockWidget 构建的，你拖动面板时的所有交互体验都来自 QDockWidget 内置的行为。

今天我们从四个方面展开。先看 setAllowedAreas 如何限制 Dock 面板的停靠位置，然后研究 setFeatures 控制的关闭/浮动/移动行为，接着讨论 topLevelChanged / visibilityChanged 信号的使用场景，最后实现多 Dock 的 tabify 标签化合并。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QDockWidget 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QDockWidget、QMainWindow、QPlainTextEdit、QTextEdit、QTreeWidget、QListWidget、QLabel、QTimer 和 QAction。

## 3. 核心概念讲解

### 3.1 setAllowedAreas：限制停靠位置

QDockWidget 默认可以停靠在 QMainWindow 的四个边缘：左侧（Qt::LeftDockWidgetArea）、右侧（Qt::RightDockWidgetArea）、顶部（Qt::TopDockWidgetArea）、底部（Qt::BottomDockWidgetArea）。默认值是 Qt::AllDockWidgetAreas，即四个边缘都可以停靠。

通过 setAllowedAreas(Qt::DockWidgetAreas areas) 可以限制 Dock 面板只能停靠在指定的区域。这个限制作用于用户的拖拽行为——当用户尝试把 Dock 拖到不允许的区域时，QMainWindow 不会显示停靠预览（那个半透明的蓝色矩形），Dock 也不会停靠。

```cpp
// 只允许停靠在左侧或右侧（典型的侧边栏面板）
auto *outlineDock = new QDockWidget("大纲", this);
outlineDock->setAllowedAreas(Qt::LeftDockWidgetArea |
                              Qt::RightDockWidgetArea);
addDockWidget(Qt::LeftDockWidgetArea, outlineDock);

// 只允许停靠在底部（典型的输出/日志面板）
auto *outputDock = new QDockWidget("输出", this);
outputDock->setAllowedAreas(Qt::BottomDockWidgetArea);
addDockWidget(Qt::BottomDockWidgetArea, outputDock);
```

限制停靠位置的逻辑很好理解——不同功能的面板有不同的最佳位置。文件浏览器、代码大纲这类"辅助浏览"面板适合放在左右两侧（垂直空间大，适合列表/树形展示）；编译输出、调试日志这类"横向阅读"的面板适合放在底部（水平空间大，适合长文本行）；工具面板（颜色选择、图层管理）则可能允许停靠在任意位置。

setAllowedAreas 的限制不仅影响用户拖拽，也影响程序化的停靠操作。如果你在代码中调用 addDockWidget(Qt::TopDockWidgetArea, dock) 但 dock 的 allowedAreas 不包含 Qt::TopDockWidgetArea，Dock 仍然会被添加到指定位置（Qt 不会阻止你），但用户无法通过拖拽把它移回那个位置。所以在 addDockWidget 时确保指定的区域在 allowedAreas 范围内。

还有一个相关的设置是 QMainWindow::setCorner。QMainWindow 的四个角落是 Dock 区域的交叉地带——左上角是顶部 Dock 和左侧 Dock 的重叠区域。默认情况下，左上角和左下角属于左侧 Dock 区域，右上角和右下角属于右侧 Dock 区域。你可以通过 setCorner 来改变角落的归属。

```cpp
// 把左上角分配给顶部 Dock 区域，左下角分配给底部 Dock 区域
setCorner(Qt::TopLeftCorner, Qt::TopDockWidgetArea);
setCorner(Qt::BottomLeftCorner, Qt::BottomDockWidgetArea);
setCorner(Qt::TopRightCorner, Qt::TopDockWidgetArea);
setCorner(Qt::BottomRightCorner, Qt::BottomDockWidgetArea);
```

这种配置在顶部和底部 Dock 面板比较多、需要横向空间的场景中有用——它让顶部/底部 Dock 可以延伸到窗口的最左端和最右端，不被左右两侧的 Dock 截断。

### 3.2 setFeatures：控制关闭/浮动/移动行为

QDockWidget 提供了一组特性标志，通过 setFeatures(QDockWidget::DockWidgetFeatures features) 来控制用户可以对 Dock 面板执行哪些操作。这些特性包括三个基本标志和一个组合标志。

DockWidgetClosable 控制 Dock 面板是否可以被关闭。当这个标志启用时，Dock 的标题栏上会显示一个关闭按钮（X），用户点击后 Dock 被隐藏（不是被删除——它仍然存在于 QMainWindow 的 Dock 列表中，只是不可见了）。如果禁用这个标志，关闭按钮消失，用户无法通过 UI 操作隐藏这个 Dock。这在"核心面板不允许被关闭"的场景中有用——比如一个应用的中央辅助面板。

```cpp
// 不允许用户关闭这个面板
outlineDock->setFeatures(QDockWidget::DockWidgetMovable |
                          QDockWidget::DockWidgetFloatable);
// DockWidgetClosable 被排除了，所以没有关闭按钮
```

DockWidgetMovable 控制 Dock 面板是否可以在 QMainWindow 的各个 Dock 区域之间移动。禁用后，用户无法把 Dock 拖到其他位置，但可以关闭和浮动它。

DockWidgetFloatable 控制 Dock 面板是否可以拖出窗口变成浮动窗口。禁用后，用户只能在 QMainWindow 的 Dock 区域内移动 Dock，不能把它拖出来。

```cpp
// 只允许在窗口内移动，不能浮动、不能关闭
outlineDock->setFeatures(QDockWidget::DockWidgetMovable);
```

DockWidgetFloatable 有一个容易混淆的地方：禁用浮动后，Dock 仍然可以被关闭（如果 DockWidgetClosable 启用）。关闭和浮动是两个独立的操作——关闭是隐藏面板，浮动是把面板拖出窗口。如果你想完全锁定一个面板（不能移动、不能关闭、不能浮动），需要 setFeatures(QDockWidget::NoDockWidgetFeatures)。

```cpp
// 完全锁定的面板：用户无法进行任何操作
auto *lockPanel = new QDockWidget("锁定面板", this);
lockPanel->setFeatures(QDockWidget::NoDockWidgetFeatures);
addDockWidget(Qt::RightDockWidgetArea, lockPanel);
```

Qt 6.4 之后还引入了 DockWidgetDrawerMode 特性。当启用这个模式时，Dock 面板会以一种"抽屉"的方式显示——面板覆盖在中央区域上方而不是推开中央区域。这在需要临时查看信息又不想改变布局的场景中有用。不过这个特性在 Qt 6.9 中仍然相对较新，使用时需要确认目标平台的渲染效果。

一个经常被问到的问题是：setFeatures 和 setAllowedAreas 的关系是什么？setAllowedAreas 限制 Dock 可以停靠在哪些位置，setFeatures 限制用户可以执行哪些操作（移动、浮动、关闭）。它们是互补的：setAllowedAreas 说"去哪里"，setFeatures 说"做什么"。如果你 setFeatures 排除了 DockWidgetMovable，那 setAllowedAreas 的限制就没有意义了——因为用户根本无法移动 Dock。

### 3.3 topLevelChanged / visibilityChanged：信号响应

QDockWidget 提供了几个有用的信号来监控面板的状态变化。

topLevelChanged(bool topLevel) 在 Dock 面板的浮动状态发生变化时发射。当 Dock 被拖出窗口变成浮动窗口时，topLevel 为 true；当 Dock 被重新停靠到 QMainWindow 中时，topLevel 为 false。这个信号在需要根据面板的浮动/停靠状态调整 UI 时有用——比如浮动窗口中可能需要显示额外的工具栏或标题栏信息。

```cpp
connect(outlineDock, &QDockWidget::topLevelChanged,
        this, [this](bool topLevel) {
    if (topLevel) {
        statusBar()->showMessage("大纲面板已浮动", 2000);
        // 浮动时可以给面板添加更多控件
    } else {
        statusBar()->showMessage("大纲面板已停靠", 2000);
    }
});
```

visibilityChanged(bool visible) 在 Dock 面板的可见性发生变化时发射。当用户关闭 Dock（点击关闭按钮）或通过代码调用 hide() 时，visible 为 false；当 Dock 重新显示时，visible 为 true。这个信号和 QWidget::setVisible / QWidget::hide 的关系是：visibilityChanged 在 Dock 的实际可见性变化后发射，而不仅仅是调用了 show()/hide() 方法。如果一个 Dock 被隐藏但因为父窗口也被隐藏了而没有实际变化，visibilityChanged 可能不会发射。

```cpp
connect(outlineDock, &QDockWidget::visibilityChanged,
        this, [this](bool visible) {
    // 更新菜单中的勾选状态
    m_showOutlineAction->setChecked(visible);
});
```

实际上 QDockWidget 已经内置了一个 toggleViewAction，这个 QAction 自动和 Dock 的可见性同步——勾选时显示 Dock，取消勾选时隐藏 Dock。所以上面的代码在大多数情况下不需要手写——直接把 toggleViewAction 添加到"视图"菜单就行了。但如果你需要在 Dock 可见性变化时执行额外的逻辑（比如记录日志、更新其他 UI 状态），visibilityChanged 信号是正确的接入点。

```cpp
// 把 Dock 的显示/隐藏控制权交给菜单
auto *viewMenu = menuBar()->addMenu("视图(&V)");
viewMenu->addAction(outlineDock->toggleViewAction());
viewMenu->addAction(outputDock->toggleViewAction());
viewMenu->addAction(propertiesDock->toggleViewAction());
```

dockLocationChanged(Qt::DockWidgetArea area) 在 Dock 的停靠位置发生变化时发射。area 是新的停靠位置。如果 Dock 变成浮动的，area 为 Qt::NoDockWidgetArea。这个信号在需要记录 Dock 布局或者根据 Dock 位置调整内容布局时有用。

```cpp
connect(outlineDock, &QDockWidget::dockLocationChanged,
        this, [this](Qt::DockWidgetArea area) {
    QString position;
    switch (area) {
        case Qt::LeftDockWidgetArea:   position = "左侧"; break;
        case Qt::RightDockWidgetArea:  position = "右侧"; break;
        case Qt::TopDockWidgetArea:    position = "顶部"; break;
        case Qt::BottomDockWidgetArea: position = "底部"; break;
        default: position = "浮动"; break;
    }
    statusBar()->showMessage(
        "大纲面板已移动到" + position, 2000);
});
```

featuresChanged(QDockWidget::DockWidgetFeatures features) 在 Dock 的特性标志发生变化时发射。这个信号比较少用，因为你通常知道自己什么时候调用了 setFeatures。

### 3.4 多 Dock tabify 标签化合并

当你有多个 Dock 面板需要放在同一侧时，如果让它们全部平铺排列，每个面板只能分到很小的空间。QMainWindow 提供了 tabifyDockWidget 方法，可以把多个停靠在同一侧的 Dock 合并成标签页形式——就像浏览器的多标签页一样，一次只显示一个 Dock 的内容，通过点击标签切换。

```cpp
auto *outlineDock = new QDockWidget("大纲", this);
outlineDock->setWidget(new QTreeWidget);
addDockWidget(Qt::LeftDockWidgetArea, outlineDock);

auto *symbolsDock = new QDockWidget("符号", this);
symbolsDock->setWidget(new QListWidget);
addDockWidget(Qt::LeftDockWidgetArea, symbolsDock);

auto *bookmarksDock = new QDockWidget("书签", this);
bookmarksDock->setWidget(new QListWidget);
addDockWidget(Qt::LeftDockWidgetArea, bookmarksDock);

// 把 symbolsDock 和 bookmarksDock 标签化到 outlineDock
tabifyDockWidget(outlineDock, symbolsDock);
tabifyDockWidget(outlineDock, bookmarksDock);

// 默认显示第一个标签页
outlineDock->raise();
```

tabifyDockWidget(QDockWidget *first, QDockWidget*second) 把 second 作为一个新标签页添加到 first 所在的标签组中。如果 first 当前不是标签页形式（它独占一个位置），Qt 会自动把 first 转换成标签页模式，然后把 second 作为第二个标签页添加进去。tabifyDockWidget 可以被多次调用来添加更多标签页。

raise() 让指定的 Dock 成为当前活动标签页。这在初始化时确定默认显示哪个标签页很有用——如果你不调用 raise()，最后一个被 tabifyDockWidget 的 Dock 会自动成为活动标签页。

用户也可以通过拖拽来手动创建标签页——把一个 Dock 拖到另一个已停靠的 Dock 的标题栏上，Qt 会自动把它们合并成标签页。这个交互在 Qt 的默认样式中会显示一个标签页形状的预览指示。

标签页的文本默认使用 Dock 的 windowTitle。你可以通过 setWindowTitle 来设置标签页的显示文本。如果你想给标签页添加图标，目前 Qt 没有提供直接的 API——需要通过 QTabBar（内部使用的标签栏控件）来访问和自定义。

setDockNestingEnabled(bool enable) 控制是否允许 Dock 的嵌套停靠。默认是启用的，意味着用户可以把一个 Dock 拖到另一个 Dock 的内部区域，形成嵌套布局（左右上下均可）。如果你只希望使用简单的标签化和平铺布局，可以禁用嵌套。

```cpp
// 禁止嵌套，只允许平铺和标签化
setDockNestingEnabled(false);
```

在一个真实的应用中，多 Dock 布局的初始化通常是这样的：先 addDockWidget 把每个 Dock 添加到指定位置，然后用 tabifyDockWidget 把同一位置的多个 Dock 合并成标签页，最后调用 raise() 确定默认的活动标签页。用户拖拽调整后的布局通过 saveState / restoreState 来持久化。

```cpp
// 初始化 Dock 布局
void MainWindow::setupDocks()
{
    // 左侧：浏览面板组
    m_outlineDock = createDock("大纲", new QTreeWidget,
                                Qt::LeftDockWidgetArea);
    m_symbolsDock = createDock("符号", new QListWidget,
                                Qt::LeftDockWidgetArea);
    m_bookmarksDock = createDock("书签", new QListWidget,
                                  Qt::LeftDockWidgetArea);

    tabifyDockWidget(m_outlineDock, m_symbolsDock);
    tabifyDockWidget(m_outlineDock, m_bookmarksDock);
    m_outlineDock->raise();

    // 底部：输出面板组
    m_outputDock = createDock("输出", new QTextEdit,
                               Qt::BottomDockWidgetArea);
    m_problemsDock = createDock("问题", new QListWidget,
                                 Qt::BottomDockWidgetArea);
    m_consoleDock = createDock("控制台", new QTextEdit,
                                Qt::BottomDockWidgetArea);

    tabifyDockWidget(m_outputDock, m_problemsDock);
    tabifyDockWidget(m_outputDock, m_consoleDock);
    m_outputDock->raise();
}

QDockWidget* MainWindow::createDock(const QString &title,
                                      QWidget *widget,
                                      Qt::DockWidgetArea area)
{
    auto *dock = new QDockWidget(title, this);
    dock->setWidget(widget);
    addDockWidget(area, dock);
    return dock;
}
```

这种"分组 + 标签化"的布局模式是专业 IDE 和编辑器的标准做法——左侧放浏览类面板（大纲、符号、书签），底部放输出类面板（编译输出、问题列表、终端），右侧放属性类面板（属性编辑、颜色设置）。每组内部通过标签页切换，避免界面过于拥挤。

## 4. 踩坑预防

第一个坑是 Dock 面板的 widget 生命周期。QDockWidget 通过 setWidget(QWidget *widget) 设置面板内容。这个 widget 的 parent 会被设置为 QDockWidget，当 QDockWidget 被析构时 widget 也会被自动 delete。如果你需要在 Dock 关闭后继续使用这个 widget，需要在 Dock 析构前调用 setWidget(nullptr) 把它取出来，或者使用 QDockWidget::takeWidget() 方法。

第二个坑是 restoreState 时 Dock 的匹配机制。QMainWindow::restoreState 通过 objectName 来匹配 Dock——它遍历保存的状态数据，找到 objectName 匹配的 QDockWidget，然后恢复其位置、大小、可见性。如果你没有给 Dock 设置 objectName，或者 objectName 发生了变化，restoreState 就找不到对应的 Dock，所有布局状态都无法恢复。务必在 addDockWidget 之后立刻 setObjectName。

```cpp
auto *outlineDock = new QDockWidget("大纲", this);
outlineDock->setObjectName("outlineDock");  // 必须！
addDockWidget(Qt::LeftDockWidgetArea, outlineDock);
```

第三个坑是浮动 Dock 窗口在应用关闭时的行为。当 QMainWindow 被关闭时，浮动的 Dock 窗口也会被自动关闭和析构——它们是 QMainWindow 的子窗口。但如果你的 Dock 中有长时间运行的操作（比如一个正在运行的进程），关闭 Dock 会中断操作。如果你需要在 Dock 关闭时执行清理逻辑，可以重写 QDockWidget 的 closeEvent 或者监听 aboutToHide 信号。

第四个坑是 tabifyDockWidget 的调用顺序。tabifyDockWidget 要求两个 Dock 已经通过 addDockWidget 添加到 QMainWindow 中。如果你在 addDockWidget 之前调用 tabifyDockWidget，它不会做任何事情。同时，两个 Dock 必须停靠在同一侧——如果 outlineDock 在左侧而 outputDock 在底部，tabifyDockWidget(outlineDock, outputDock) 会先把 outputDock 移动到左侧，然后再合并成标签页。这个隐式的位置移动可能不是你期望的。

第五个坑是 Dock 面板的最小尺寸。如果 Dock 中的 widget 设置了很大的 minimumSize，用户可能无法把 Dock 拖拽缩小到那个尺寸以下。在 Dock 面板中使用的控件应该设置合理的 minimumSize 或者使用 sizePolicy 来控制缩放行为——不要让 minimumSize 过大，否则会挤压中央区域的可用空间。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，模拟一个简易 IDE 的布局。中央区域使用 QPlainTextEdit 作为代码编辑器。左侧创建三个 Dock 面板："文件浏览器"（QTreeWidget，模拟文件树）、"符号列表"（QListWidget）、"书签"（QListWidget），通过 tabifyDockWidget 合并成标签页组，默认显示"文件浏览器"。底部创建两个 Dock 面板："编译输出"（QTextEdit）和"问题列表"（QListWidget），同样标签化合并。"文件浏览器"只允许停靠在左右两侧，"编译输出"只允许停靠在底部。所有 Dock 都不允许程序化关闭（移除关闭按钮中的 X），但可以通过"视图"菜单的 toggleViewAction 控制显示/隐藏。监听 topLevelChanged 信号，在 Dock 浮动时通过状态栏显示提示信息。监听 dockLocationChanged 信号，在状态栏显示 Dock 的新位置。

提示：tabifyDockWidget 之后记得调用 raise() 设置默认活动标签页。给每个 Dock 设置唯一的 objectName 以便未来集成 saveState/restoreState。

## 6. 官方文档参考链接

[Qt 文档 -- QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html) -- 可停靠面板类

[Qt 文档 -- QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html) -- 主窗口类（Dock 管理）

[Qt 文档 -- Main Window Examples](https://doc.qt.io/qt-6/examples-mainwindow.html) -- 主窗口示例集

[Qt 文档 -- Dock Widgets Example](https://doc.qt.io/qt-6/qtwidgets-mainwindows-dockwidgets-example.html) -- Dock 面板示例

---

到这里，QDockWidget 的核心用法就全部讲完了。setAllowedAreas 限制停靠位置保证布局的合理性，setFeatures 控制关闭/浮动/移动行为锁定关键面板，topLevelChanged / visibilityChanged / dockLocationChanged 信号让你在面板状态变化时执行自定义逻辑，tabifyDockWidget 把多个 Dock 合并成标签页避免界面拥挤。把这些组合起来，就能搭建出一个灵活、专业、可定制的面板系统——这正是用户对桌面专业工具的基本期望。

## 进阶：QDockWidget 进阶


56 到 58 三篇，咱们把菜单栏、工具栏、状态栏挨个读完，这篇回到停靠部件本体。55 篇里咱们站在主窗口主人的视角，读过 addDockWidget 的区域校验、setCorner 的角落归属、createPopupMenu 收编显隐开关，还有 saveState 拿 objectName 当钥匙存布局。本篇换到部件自己的视角。

笔者把 qdockwidget.cpp 从头读到尾，发现 QDockWidget 自己几乎不排版，标题栏、浮动钮、关闭钮、内容件全是私有 QDockWidgetLayout 里的角色，连拖拽都在 event() 里接鼠标事件亲手处理。这个观察是本篇的骨架。

引用文件咱们交代清楚。主战场是 qdockwidget.cpp 与 qdockwidget.h（src/widgets/widgets），私有结构下探到 qdockwidget_p.h，布局序列化那一头 55 篇读过了，本篇挂链不重讲。配套示例是一只带三只停靠面板与布局持久化的演示窗口，完整玩法放结语。

### 标题栏是布局里的一个角色，换它不必赔上拖拽

咱们去看出生记录。init()（qdockwidget.cpp 第 601-632 行）里两只 QDockWidgetTitleButton 一出生就挂进布局，objectName 一个叫 qt_dockwidget_floatbutton，另一个叫 qt_dockwidget_closebutton，出处第 608-617 行。角色表在 qdockwidget_p.h 第 142 行，Content、CloseButton、FloatButton、TitleBar 四个槽位，标题栏与内容件平起平坐，都是布局项。

两只按钮的个头也定得细。QDockWidgetTitleButton::sizeHint（第 140-151 行）拿 PM_DockWidgetTitleBarButtonMargin 与图标实际尺寸算一个正方形，图标尺寸另有讲究，样式说 SH_DockWidget_ButtonsHaveFrame 时图标还要折一圈，16 像素缩到 10（第 130-138 行）。sizeHint 您别急着跳过，后面算标题栏最小宽度时要拿它用。

您调 setTitleBarWidget（第 1855-1867 行），实际动作一行，把部件塞进 TitleBar 槽位，随后 updateButtons。传 nullptr 会把自定义栏摘下来但不删它，默认标题栏回来顶班（文档第 1817-1820 行）。updateButtons（第 674-709 行）里有这么一句：

```cpp
// 自定义栏或原生装饰在场，两只按钮退场（qdockwidget.cpp 第 682-684 行，摘录）
bool customTitleBar = dwLayout->widgetForRole(QDockWidgetLayout::TitleBar) != nullptr;
bool nativeDeco = dwLayout->nativeWindowDeco();
bool hideButtons = nativeDeco || customTitleBar;
```

随后两只按钮 setVisible(false)，出处第 692、701 行。浮动状态下待遇更彻底，nativeWindowDeco（第 245-248 行）要求 TitleBar 槽位空着才让窗口管理器画原生装饰，自定义栏一上场，浮动后也是 Qt 自己画的框，paintEvent 里画 PE_FrameDockWidget 与 CE_DockWidgetTitle（第 1604-1635 行），此时连默认标题都不画了。您想彻底不要标题栏，文档留了后门，拿一只默认构造的 QWidget 顶上去就行，出处第 1843-1845 行。

默认标题画什么，咱们让 initStyleOption 说了算（第 641-661 行），closable、movable、floatable、verticalTitleBar 一并交给样式，标题文字用的是洗过一遍的 fixedWindowTitle（第 654 行，init 时算好存下，第 625 行）。所以特性变了标题栏会跟着换脸，链条是 setFeatures 调 updateButtons，再触发重画。

咱们把竖排特性开起来，标题栏就挪到部件左侧。setGeometry（第 487 行起）里摆内容区时有这么一个分支，竖排时内容让到标题栏右侧，横排时让到下方（第 541、544 行）。您拿着窄面板想给内容多留横向空间，靠的就是它。

有种流传的说法是换了自定义标题栏，拖拽就没了，得自己写鼠标处理。源码不支持这个说法。咱们去查文档，第 1827-1832 行写明，标题栏没处理的鼠标事件调 QMouseEvent::ignore()，事件冒泡给部件本体，本体的 event() 在第 1700-1715 行接住 MouseButtonPress 一路到 Release，拖动、双击停靠照旧。

会丢拖拽的场景只有一种，您在自定义栏里把鼠标事件吃掉了。文档另有两句叮嘱，标题栏得给有效的 sizeHint 与 minimumSizeHint（第 1839-1841 行），开着竖排特性时，还要在它自己的 resizeEvent 里查方向，出处第 1834-1837 行。

### setFeatures：三只开关加一条竖排，关掉 Closable 连视图菜单一起哑

枚举咱们在 qdockwidget.h 第 40-50 行挨个数过，DockWidgetClosable 0x01、DockWidgetMovable 0x02、DockWidgetFloatable 0x04、DockWidgetVerticalTitleBar 0x08，全零叫 NoDockWidgetFeatures。默认值不在头文件里，在 qdockwidget_p.h 第 83-84 行，前三只全开。

咱们看 setFeatures（qdockwidget.cpp 第 1410-1434 行），进门套一层 DockWidgetFeatureMask 滤掉保留位，值没变直接回。VerticalTitleBar 位转给布局的 setVerticalTitleBar（第 1420 行，实现在第 552-559 行，只改标志重画）。第 1422 行是容易被漏看的一句：

```cpp
// 不可关闭的部件，视图菜单里的开关一并失能（qdockwidget.cpp 第 1422 行，摘录）
d->toggleViewAction->setEnabled((d->features & DockWidgetClosable) == DockWidgetClosable);
```

您把 Closable 关掉，视图菜单里对应开关整只灰掉，用户连重新唤出的入口都没有，设计固定面板时，得把它跟 NoDockWidgetFeatures 放在一起想。

咱们再看 closeEvent（第 1589-1601 行），同款脾气，不可关闭的部件拒收关闭事件，但父主窗口已经隐藏时放行，不然应用都没法退出。变更通知叫 featuresChanged（qdockwidget.h 第 81 行）。closable 位变了且浮动带原生装饰时，还会重设一次窗口状态（第 1425-1433 行），让装饰上的关闭钮跟着增减。

### setWidget：旧内容件只藏不删，换中央部件那套销毁这里没有

setWidget 只有一行（第 1394-1398 行），转给布局的 setWidgetForRole。您猜旧内容件什么下场？咱们看实现（第 407-424 行），旧件 hide 一句、removeWidget 一句，到此为止。removeWidget 删的是布局里的包装项，部件本体还挂在对象树上（qlayout.cpp 第 1297-1314 行）。

对照 55 篇读过的 setCentralWidget，旧中央部件是 hide 加 deleteLater 排队销毁，一家人两种脾气。想把停靠部件的内容件换下来复用，setWidget 本身就是安全的，旧件藏在那里等您收走。新件走 addChildWidget，父挂对了就直接 show（第 415-418 行），widget() 取回的，也正是 Content 槽位上的部件（第 1377-1381 行）。

### floating 切换：窗口旗标重设引发整场重开

咱们从 isFloating() 看起，它是 isWindow() 的内联，出处 qdockwidget.h 第 58 行，判定就这一句。setFloating（qdockwidget.cpp 第 1459-1463 行）转给私有实现（第 1468-1519 行），进门若正在拖拽就当场叫停（第 1472-1473 行），头一次拔出时把当前几何存进 undockedGeometry（第 1475-1478 行），从浮动 tab 组里单拔一只还要换父（第 1492-1497 行）。

真干活的是 setWindowState（第 1183-1247 行）。笔者数了它一只函数里做的事，本体 hide，算旗标，setWindowFlags，摆几何，再 show。setWindowFlags 会重建平台窗口，那套 hide 与 show 是它的代价。

咱们看旗标表，第 1204-1215 行。浮动的基底是 Qt::Tool，停靠的基底是 Qt::Widget，窗口管理器肯画原生装饰就补 CustomizeWindowHint 与 WindowTitleHint，Closable 开着再加 WindowCloseButtonHint，不肯画就换 FramelessWindowHint，平台拖拽中途，还会短暂加 X11BypassWindowManagerHint，出处第 1220-1221 行。

信号的发放有节制，咱们接着数。topLevelChanged 只在浮动状态真变了才发（第 1235-1236 行），同一场里 dockLocationChanged 也发，回停靠给实际区域，拔出给 NoDockWidgetArea（第 1237-1243 行）。Resize 事件另有一手，浮动中顺手把几何记回 undockedGeometry（第 1725-1728 行），下次拔出就能回老位置。

Qt 6.9 还给咱们添了一对区域接口。setDockLocation（第 1880-1890 行）直接给部件指派停靠区，浮动中的部件下一次 setFloating(false) 会落到指定区，传 NoDockWidgetArea，等于 setFloating(true)。dockLocation（第 1899-1912 行）回读时浮动状态恒返 NoDockWidgetArea，头文件里它已经是带 NOTIFY 的属性（qdockwidget.h 第 28-29 行）。

### 显隐、层级与尺寸：事件表接暗线，私有布局管算法

显隐的同步咱们到 event() 的 Hide 与 Show 分支里找（第 1647-1667 行），部件藏起来时 toggleViewAction 置未勾选并发 visibilityChanged(false)，亮出来时反向同步。Show 分支还多一道检查，几何的右下角要是落在屏幕可用区左上角之外，信号照样给 false（第 1657-1667 行），部件被挪到屏幕负坐标外时，isVisible() 与这个信号就分家了。叠进 tab 组的非激活页也发 false，文档第 1790-1801 行提醒过。

开关本身咱们在 55 篇读过出生记录（第 622-627 行），勾选调 show、取消调 close（第 663-672 行），窗口标题变了它还跟着换字，出处 changeEvent 第 1570-1571 行。changeEvent 里还有一小段，部件浮动时标题由平台窗口扛着，WindowTitleChange 分支会把平台标题同步回内部（第 1560-1565 行），省得两边各写各的。

ZOrderChange 分支在第 1676-1687 行，管的是 tab 组里谁在上。部件成为主窗口孩子列表的最后一个且未浮动时，布局就调 `raise` 把它顶上去，您在 tab 组里点谁谁浮上来，接的就是这一下。

尺寸这块 QDockWidget 自己不插手。笔者把头文件的护法清单数了一遍（qdockwidget.h 第 88-92 行），changeEvent、closeEvent、paintEvent、event 四个，没有 sizeHint 也没有 minimumSizeHint。建议尺寸与最小尺寸全由私有 QDockWidgetLayout 代算，sizeHint 第 363-372 行，minimumSize 第 385-394 行，都走 sizeFromContent 叠上标题栏的开销。

开销单独有一份算法。minimumTitleWidth（第 436-462 行）把关闭钮浮动钮的 sizeHint、标题高与样式边距全加进去，Closable 或 Floatable 关掉就少算一只按钮，titleHeight 在第 464-477 行，对自定义标题栏取它 sizeHint 的垂边。您关掉特性，部件能缩到的最小宽度真的会跟着缩。主窗口那头来问底线时，还要经过 QDockWidgetItem 一层包装（第 570-576 行），内容件的最小值叠上标题栏开销才交出去。

### 示例：持久化的整套流程装在一只窗口里

示例咱们走一遍（examples/advanced/03-qtwidgets/59-qdockwidget-advanced/，一只主窗口带三只停靠面板）。setupDockWidgets（main_window.cpp 第 64-121 行）造三只面板，三只都补了 objectName（saveState 的识别钥匙），第 113-120 行统一设 AllDockWidgetAreas，三特性全开，addDockWidget 进左区。View 菜单（第 123-136 行）收编三只 toggleViewAction，再挂一条 Reset Layout。

存取咱们交给 QSettings。main.cpp 里 setOrganizationName 与 setApplicationName（第 15-16 行）跟 saveLayout 里 QSettings 的构造参数对上，两处名字一致，存和取才落在同一条路径。saveLayout（第 138-150 行）存 saveGeometry 与 saveState，closeEvent 在第 58-62 行，析构在第 52-56 行，各存一遍。restoreLayout（第 152-170 行）在构造函数里就调（第 46 行），没存过就走 resetLayout（第 172-189 行），三只面板 show 回来，重新 addDockWidget 挪位，tabifyDockWidget 叠第 187 行，raise 第 188 行。resetLayout 的注释说 addDockWidget 会把已在布局里的部件挪到新位置，正是 55 篇读过的行为，进门发现部件已在布局里，摘出来重放。

saveState 与 restoreState 的机制 55 篇读过了，钥匙是 objectName。示例的早期版本在这里摔过一跤：三只面板都没设 objectName，序列化时写空名，qdockarealayout.cpp 第 1864 行的 qWarning 会替您提醒，恢复端拿名字认部件，三只无名部件各回各位就成了碰运气。现在的示例已把三句 setObjectName 补齐，出处 main_window.cpp 第 68、84、101 行。您把这三行注释掉再跑一轮持久化，warning 与错位就都回来了。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QDockWidget](https://doc.qt.io/qt-6/qdockwidget.html) -- 停靠部件类，标题栏定制、features 与 floating 的定义处

[Qt 文档 · QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html) -- addDockWidget 与 saveState、restoreState，55 篇的主战场

[Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html) -- 跨平台持久化后端，示例存布局的容器

[Qt 文档 · QLayout](https://doc.qt.io/qt-6/qlayout.html) -- removeWidget 与 addChildWidget 的通用语义

---

主窗口一家到这里收队，下一站 [3.60 QDialog 进阶](60-qdialog)，从常驻窗口转入对话框，exec 模态循环与三种模态粒度在那边等咱们。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/59-qdockwidget-advanced/，可执行文件 59-qdockwidget-advanced）。把 Output 面板拖出主窗口浮动，关掉再从 View 菜单勾回来，它仍以浮动窗口现身，因为旗标从没被动过。拖乱三只面板的位置，关掉程序重开，布局回到上次的样子，把三句 setObjectName 注释掉再试一轮，对比恢复的可靠程度。View 菜单里取消勾选再勾回 File Tree，开关与显隐的同步，就是 event() 的 Hide 与 Show 两条分支。再改一处代码，把第 116-118 行特性清单里的 DockWidgetClosable 删掉重编，View 菜单里 File Tree 的开关当场变灰，标题栏的关闭钮也不见了，两处联动都出自 setFeatures。

完成标准照旧。setWidget 对旧内容件做了什么，跟 setCentralWidget 差在哪，您说得出。Closable 关掉后视图菜单里的开关会怎样，您讲得明。setFloating 切换时窗口经历哪几步，您数得清。自定义标题栏怎么保住拖拽，您答得上。
