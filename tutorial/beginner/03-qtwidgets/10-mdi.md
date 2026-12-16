---
title: "QMdiArea 多文档界面"
description: "如果你用过 GIMP、Excel 早期版本、或者某些老式的 CAD 软件，你应该对\"一个主窗口里面套着好几个子窗口\"这种界面布局不陌生。这就是 MDI（Multiple Document Interface）——多文档界面。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QMdiArea 多文档界面


## 1. 前言 / 什么时候需要 MDI

如果你用过 GIMP、Excel 早期版本、或者某些老式的 CAD 软件，你应该对"一个主窗口里面套着好几个子窗口"这种界面布局不陌生。这就是 MDI（Multiple Document Interface）——多文档界面。和"每个文档开一个独立窗口"的 SDI（Single Document Interface）不同，MDI 把所有子窗口限定在一个主窗口的范围内，子窗口不会跑到主窗口外面去，最小化的时候也是缩到主窗口底部而不是任务栏上。

说实话，现在新做的桌面应用用 MDI 布局的已经不太多了。大多数场景下，标签页（QTabWidget）或者拆分面板（QSplitter）就能解决问题，而且交互上更现代。但 MDI 依然有它不可替代的场景——比如你需要子窗口可以在主区域内自由拖拽、调整大小、互相重叠、级联或平铺排列，这些是标签页和拆分面板做不到的。如果你的需求正好是"在一个区域内管理多个自由浮动的子窗口"，那 QMdiArea 就是你需要的工具。

这篇文章我们聚焦四个核心议题：QMdiArea 子窗口的创建和基本管理、QMdiSubWindow 的标题图标和关闭行为配置、子窗口的级联和平铺排列模式、以及激活子窗口与信号监听机制。掌握这些之后，你就能够搭建起一个功能完整的 MDI 应用骨架。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QMdiArea 和 QMdiSubWindow 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QMdiArea 在不同平台上的渲染行为基本一致——子窗口默认使用 Qt 自己的窗口装饰（而不是操作系统的原生窗口边框），所以在 Windows、macOS、Linux 上的外观是统一的。如果你需要原生子窗口外观（不推荐，因为会引入平台相关的问题），可以通过 `QMdiArea::setViewMode` 切换。

## 3. 核心概念讲解

### 3.1 QMdiArea 子窗口创建与管理

QMdiArea 本质上是一个特殊的 QWidget，它的内部区域用来放置多个子窗口。你可以把它想象成一个桌面——QMdiArea 是桌面，QMdiSubWindow 是桌面上的窗口。每个子窗口都是一个独立的 QWidget，被 QMdiSubWindow 包装后添加到 QMdiArea 中。

创建子窗口的方式有两种。第一种是用 `QMdiArea::addSubWindow(QWidget *widget)`，传入一个你自定义的 widget，QMdiArea 会自动为它创建一个 QMdiSubWindow 包装器并添加到区域中。这是最常用的方式——你只需要关注子窗口的"内容"（即那个自定义 widget），窗口边框、标题栏、最小化/最大化/关闭按钮等都由 QMdiSubWindow 自动提供。

```cpp
auto *mdiArea = new QMdiArea(this);
setCentralWidget(mdiArea);

// 创建第一个子窗口
auto *editor1 = new QTextEdit("文档 1 的内容");
auto *subWin1 = mdiArea->addSubWindow(editor1);
subWin1->setWindowTitle("文档 1");
subWin1->show();

// 创建第二个子窗口
auto *editor2 = new QTextEdit("文档 2 的内容");
auto *subWin2 = mdiArea->addSubWindow(editor2);
subWin2->setWindowTitle("文档 2");
subWin2->show();
```

你会发现整个过程非常线性：创建内容 widget、调用 `addSubWindow()` 获取包装器、配置包装器属性、调用 `show()` 显示。`addSubWindow()` 返回的是 `QMdiSubWindow*`，你可以通过这个指针进一步设置子窗口的标题、图标、大小等属性。

第二种方式是直接创建 `QMdiSubWindow` 对象，设置它的内部 widget，然后调用 `QMdiArea::addSubWindow()`。这种方式在你需要对 QMdiSubWindow 做更精细的初始化时使用，效果和第一种方式等价。

```cpp
auto *subWindow = new QMdiSubWindow(mdiArea);
subWindow->setWindowTitle("自定义子窗口");
subWindow->setWidget(new QTextEdit("通过 QMdiSubWindow 直接创建"));
mdiArea->addSubWindow(subWindow);
subWindow->show();
```

不管用哪种方式，子窗口必须调用 `show()` 才会显示。这一点和普通的 QWidget 一样——添加到 QMdiArea 只是建立了归属关系，不会自动让子窗口可见。

QMdiArea 提供了 `subWindowList()` 方法来获取当前所有子窗口的列表，这在实现"窗口"菜单（列出所有打开的文档）或者批量操作子窗口时非常有用。你可以传入 `QMdiArea::WindowOrder` 参数来指定排序方式——`CreationOrder`（默认）按创建顺序排列，`StackingOrder` 按层叠顺序排列（最上面的在列表最前面），`ActivationHistoryOrder` 按最近激活的历史排列。

```cpp
// 获取所有子窗口，按最近激活顺序排列
auto windows = mdiArea->subWindowList(QMdiArea::ActivationHistoryOrder);
for (auto *subWin : windows) {
    qDebug() << "子窗口:" << subWin->windowTitle();
}
```

### 3.2 QMdiSubWindow 标题、图标与关闭行为

QMdiSubWindow 提供了和普通窗口类似的属性配置接口，但它是嵌入在 QMdiArea 内部的，所以行为上有些区别。

设置标题和图标是最基本的配置。标题通过 `setWindowTitle()` 设置，会显示在子窗口的标题栏上。图标通过 `setWindowIcon()` 设置，会显示在标题栏的左侧。

```cpp
auto *subWin = mdiArea->addSubWindow(editor);
subWin->setWindowTitle("README.md");
subWin->setWindowIcon(QIcon::fromTheme("text-x-generic"));
subWin->resize(500, 400);
subWin->show();
```

关闭行为是一个需要特别注意的地方。默认情况下，当用户点击子窗口标题栏上的关闭按钮时，子窗口会被隐藏（`hide()`），但不会被删除。这意味着如果你再次调用 `subWin->show()`，它又会出现——包括之前的内容状态都还在。如果你的应用需要"关闭子窗口就销毁它"的行为，需要连接 `QMdiSubWindow::aboutToClose` 信号或者设置 `Qt::WA_DeleteOnClose` 属性。

```cpp
// 关闭时自动删除子窗口及其内容 widget
subWin->setAttribute(Qt::WA_DeleteOnClose);
```

设置了 `WA_DeleteOnClose` 之后，用户关闭子窗口时它会自动被 `delete`，包括其内部的 widget 也会一起被销毁。这是最常见的配置方式——除非你需要"关闭但保留状态"的功能。但要注意，一旦设置了 `WA_DeleteOnClose`，关闭后你就不能再访问这个子窗口指针了，否则会触发野指针。如果你需要在关闭后做清理工作，应该连接 `QMdiSubWindow::destroyed` 信号或者 QMdiArea 的 `subWindowActivated` 信号来检测。

另一个有用的属性是 `setWindowFlags()`，你可以通过它控制子窗口标题栏上显示哪些按钮。

```cpp
// 子窗口只有关闭按钮，禁用最小化和最大化
subWin->setWindowFlags(Qt::SubWindow | Qt::WindowSystemMenuHint);
```

`Qt::SubWindow` 标志表示这是一个子窗口（不是顶级窗口），`Qt::WindowSystemMenuHint` 表示显示系统菜单（包含关闭选项）。通过组合不同的 WindowFlags，你可以定制子窗口的标题栏外观。

### 3.3 子窗口排列模式：级联与平铺

当子窗口数量多了之后，手动一个个调整位置和大小是非常痛苦的。QMdiArea 内置了两种自动排列模式——级联（Cascade）和平铺（Tile），一行代码就能搞定。

级联排列（Cascade）把所有子窗口按照阶梯状依次排列——每个子窗口相对于前一个向右下方偏移一小段距离，形成类似扑克牌展开的效果。这种排列方式的好处是你能看到每个子窗口的标题栏，方便快速切换到目标窗口。

```cpp
mdiArea->cascadeSubWindows();
```

平铺排列（Tile）把所有子窗口在 QMdiArea 内部等分排列——不重叠，每个子窗口占据相同大小的矩形区域。这种排列方式适合需要同时查看多个窗口内容的场景，比如对比两个文档。

```cpp
mdiArea->tileSubWindows();
```

两种排列方式都是即时生效的，调用之后子窗口会立即移动到新位置。你可以把它们绑定到菜单项或工具栏按钮上，让用户自由选择排列方式。

除了这两种排列方式之外，QMdiArea 还支持切换视图模式。默认模式下子窗口以"子窗口"的形式显示在 MDI 区域内部（类似传统 MDI），你也可以切换到标签页模式：

```cpp
mdiArea->setViewMode(QMdiArea::TabView);
```

切换到 `TabView` 模式后，所有子窗口会以标签页的形式排列在顶部，用户点击标签页切换——外观上和 QTabWidget 类似，但底层仍然是 QMdiArea 的子窗口管理机制。你可以随时切回子窗口模式：

```cpp
mdiArea->setViewMode(QMdiArea::SubWindowView);  // 默认模式
```

这个特性在"同一个应用同时支持传统 MDI 和标签页布局"的场景下非常方便，用户可以根据自己的偏好切换。

### 3.4 激活子窗口与信号监听

MDI 应用的一个核心交互是"当前活动的子窗口"。QMdiArea 在任意时刻最多只有一个活动子窗口（active subwindow），它的标题栏会高亮显示，键盘输入会发送给它。QMdiArea 提供了 `activeSubWindow()` 方法来获取当前活动的子窗口。

```cpp
QMdiSubWindow *active = mdiArea->activeSubWindow();
if (active) {
    qDebug() << "当前活动窗口:" << active->windowTitle();
}
```

当用户点击某个子窗口切换焦点时，或者通过代码调用 `QMdiArea::setActiveSubWindow()` 时，QMdiArea 会发出 `subWindowActivated(QMdiSubWindow *)` 信号。这个信号是你实现"窗口感知"功能的核心——比如在菜单中高亮当前文档名称、在状态栏显示当前文档路径、启用或禁用与当前文档相关的操作按钮等。

```cpp
connect(mdiArea, &QMdiArea::subWindowActivated,
        this, &MainWindow::onSubWindowActivated);

void MainWindow::onSubWindowActivated(QMdiSubWindow *subWin)
{
    if (!subWin) {
        // 所有子窗口都关闭了
        statusBar()->showMessage("没有打开的文档");
        return;
    }

    statusBar()->showMessage("当前文档: " + subWin->windowTitle());

    // 更新菜单中的窗口列表
    updateWindowMenu();
}
```

你也可以通过代码激活某个子窗口：

```cpp
// 激活指定子窗口
mdiArea->setActiveSubWindow(subWin);

// 切换到下一个子窗口（按创建顺序）
mdiArea->activateNextSubWindow();

// 切换到上一个子窗口
mdiArea->activatePreviousSubWindow();
```

`activateNextSubWindow()` 和 `activatePreviousSubWindow()` 适合绑定到快捷键上（比如 Ctrl+Tab 切换到下一个文档），让用户快速在子窗口之间切换。

在实现"窗口"菜单时，你通常需要列出所有打开的子窗口并在当前活动窗口旁边打勾。`subWindowList()` 配合 `activeSubWindow()` 就能做到：

```cpp
void MainWindow::updateWindowMenu()
{
    m_windowMenu->clear();
    auto windows = m_mdiArea->subWindowList();
    QMdiSubWindow *active = m_mdiArea->activeSubWindow();

    for (auto *subWin : windows) {
        QString title = subWin->windowTitle();
        auto *action = m_windowMenu->addAction(title);
        action->setCheckable(true);
        action->setChecked(subWin == active);
        connect(action, &QAction::triggered, this, [this, subWin]() {
            m_mdiArea->setActiveSubWindow(subWin);
        });
    }
}
```

这段代码每次菜单打开时都会重建窗口列表，把当前活动窗口标记为勾选状态，点击某个菜单项时激活对应的子窗口。这是一个非常经典的 MDI 应用模式。

## 4. 踩坑预防

第一个坑是忘记调子窗口的 `show()`。`addSubWindow()` 只是把子窗口添加到 MDI 区域中，但不会自动显示它。如果你发现 MDI 区域是空白的，大概率是忘了 `show()`。

第二个坑是 `WA_DeleteOnClose` 和 `subWindowList()` 的配合问题。如果子窗口设置了 `WA_DeleteOnClose`，关闭后它会被删除，但 `subWindowList()` 在子窗口被 `hide()` 之后、`delete` 之前可能还会返回这个子窗口。所以在遍历 `subWindowList()` 时，应该检查 `subWin->isVisible()` 或者用 `qobject_cast` 验证指针有效性。

第三个坑是在 `subWindowActivated` 信号处理函数中直接操作子窗口列表。当关闭一个子窗口时，Qt 会先激活另一个子窗口，然后才删除被关闭的那个。这意味着在 `subWindowActivated` 的处理函数中，`subWindowList()` 可能还包含即将被删除的子窗口。如果你需要在关闭时做清理，更安全的做法是连接子窗口的 `destroyed` 信号。

第四个坑是平铺模式下子窗口数量太多。`tileSubWindows()` 会对所有子窗口做等分排列，如果你有 20 个子窗口，每个窗口会被压成非常小的面积，基本不可用。平铺适合 2-4 个子窗口的场景，再多就应该用级联或标签页模式了。

第五个坑是子窗口的最大化行为。在 MDI 区域中，一个子窗口最大化后不会覆盖整个屏幕，而是占满整个 QMdiArea 区域。当你在最大化状态下打开新子窗口时，新窗口也会以最大化状态出现。这种行为和普通窗口的最大化不同，可能会让用户困惑。

## 5. 练习项目

我们来做一个综合练习：实现一个简易的"多文档文本编辑器"。主窗口使用 QMainWindow，中央控件是 QMdiArea。工具栏上有三个按钮——"新建文档"创建一个新的子窗口（内含 QTextEdit）、"级联排列"和"平铺排列"。菜单栏有一个"窗口"菜单，动态列出所有打开的子窗口，当前活动的子窗口前面打勾。状态栏显示当前活动子窗口的标题和子窗口总数。每个子窗口设置 `WA_DeleteOnClose`，关闭后自动销毁。

几个提示：新建文档时用 `addSubWindow(new QTextEdit)` 创建子窗口，设置递增的标题如"文档 1""文档 2"；窗口菜单在每次 `subWindowActivated` 信号触发时重建；状态栏用 `activeSubWindow()` 获取当前窗口标题，用 `subWindowList().size()` 获取总数；子窗口关闭后如果 MDI 区域为空，状态栏应显示"没有打开的文档"。

## 6. 官方文档参考链接

[Qt 文档 · QMdiArea](https://doc.qt.io/qt-6/qmdiarea.html) -- MDI 区域控件，子窗口管理和排列

[Qt 文档 · QMdiSubWindow](https://doc.qt.io/qt-6/qmdisubwindow.html) -- MDI 子窗口类，标题栏和关闭行为配置

[Qt 文档 · SDI vs MDI](https://doc.qt.io/qt-6/qmdiarea.html#details) -- 官方对 SDI 和 MDI 模式的对比说明

[Qt 文档 · QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html) -- 主窗口类，MDI 通常作为 QMainWindow 的中央控件

---

到这里，QMdiArea 的基础你就掌握了。创建子窗口、配置标题和关闭行为、级联平铺排列、激活窗口与信号监听——这四个核心操作覆盖了 MDI 应用的绝大多数需求。虽然现在新应用用 MDI 的场景在减少，但当你的确需要"一个区域内管理多个自由浮动的子窗口"时，QMdiArea 是最现成、最稳定的方案。下一篇我们回到 QWidget 基类本身，看看所有控件的"根"都提供了哪些基础能力。

## 进阶：MDI 进阶


入门篇 MDI 基础 把 addSubWindow、级联平铺、subWindowActivated 的基本接法过了一遍，写一个能跑的多文档骨架确实够用。可咱们把 MDI 往真实项目里搬，麻烦跟着就来了。用户在子窗口里敲了半小时文字，手滑点了关闭按钮，挂了 `WA_DeleteOnClose` 的窗口连同它包着的编辑器一起销毁，内容一点找回的余地都没有。窗口菜单想跟着活动窗口同步，`subWindowActivated` 的槽函数里拿到的指针却可能是马上要析构的。子窗口最大化之后，主窗口菜单栏的两个角上还会突然多出一个图标和三个按钮。本篇把三件事补上：closeEvent 的 accept 与 ignore 分岔怎么接保存确认，subWindowActivated 的触发时机怎么防，子窗口最大化后菜单栏被接管是怎么回事，最后回答一个架构问题，多文档的活儿什么时候根本不该用 MDI。

### 关闭可以否决：保存确认落在 accept 与 ignore 的分岔上

入门篇提过 `Qt::WA_DeleteOnClose`，挂上它子窗口一关就销毁。销毁本身没什么不对，问题是它不问内容同不同意。您往子窗口里放的是一个文本编辑器，就得在真正关闭之前拦下关闭事件，给用户一次保存确认的机会。咱们假设自己写了一个 QMdiSubWindow 子类，就叫 EditorSubWindow（虚构的教学类名，配套示例里没有这个类，示例选了哪条路下文交代）。拦的位置是重写它的 `closeEvent(QCloseEvent *event)`，在函数里检查内容有没有未保存的修改，有就弹对话框让用户选保存、放弃还是取消：

```cpp
void EditorSubWindow::closeEvent(QCloseEvent *event)
{
    auto *editor = qobject_cast<QTextEdit*>(widget());
    if (editor->document()->isModified()) {
        auto result = QMessageBox::warning(
            this, "确认关闭",
            "文档有未保存的修改，是否保存？",
            QMessageBox::Save | QMessageBox::Discard | QMessageBox::Cancel);
        if (result == QMessageBox::Save) {
            saveContent();  // 你的保存逻辑
            event->accept();
        } else if (result == QMessageBox::Discard) {
            event->accept();
        } else {
            event->ignore();  // 用户取消，不关闭
        }
    } else {
        event->accept();
    }
}
```

分岔全在 `event->accept()` 和 `event->ignore()` 两个调用上。accept 是放行，ignore 把关闭顶回去，子窗口原地继续存在。您要是图省事在函数末尾无条件 accept，前面的确认框就成了纯装饰，本节末尾的调试题咱们再看它怎么出的事故。脏标记不用自己维护，QTextEdit 底下的 QTextDocument 自带 `isModified()`，内容被改过就返回 true，保存完调 `setModified(false)` 复位。咱们自己另记一个 bool 的毛病是插入删除的路径一多总有漏改的地方，QTextDocument 的标记跟在编辑器内部机制上，不会漏。

接着要弄清一件事，确认框为什么会弹两次。咱们把关闭事件的真实走法从 Qt 6.9.1 源码里翻出来看（qmdisubwindow.cpp 的 QMdiSubWindow::closeEvent）。用户点子窗口标题栏的关闭按钮，关闭事件先送进 QMdiSubWindow::closeEvent，这个函数头一件事是调用内容控件的 close()，等于把一份关闭事件转发给内容控件。内容控件 ignore 的话 close() 返回 false，QMdiSubWindow 跟着 ignore，窗口留下。内容控件 accept，QMdiSubWindow 才继续收尾并最终 accept。所以内容控件和 QMdiSubWindow 两层各有一次过问关闭的机会，确认对话框在两层都写了，用户就得连着见两个框。上面片段是做在 QMdiSubWindow 子类一层的写法，同样可以只做在内容控件一层，纪律就一条，确认只做在一层，另一层别再弹。

配套示例选的是内容控件一层，咱们直接看 MdiChild::closeEvent 的写法，文件在 examples/advanced/03-qtwidgets/10-mdi-advanced/mdi_child.cpp。它检查自己的 `isModified()`，有修改就弹一个“放弃/取消”二选一的确认框，默认按钮是取消。QMdiSubWindow 保持原装不子类化，整个程序只会有一次弹窗。

#### 一道调试题：警告框弹了，窗口照关不误

咱们看一段有问题的关闭处理，您先自己找找原因：

```cpp
void EditorSubWindow::closeEvent(QCloseEvent *event)
{
    if (hasUnsavedChanges()) {
        QMessageBox::warning(this, "提示", "有未保存的修改");
        // 忘了 event->ignore()，也没有 accept()
    }
    event->accept();  // 不管怎样都 accept
}
```

咱们把毛病找出来了，就在最后一行的无条件 `event->accept()`。警告框弹了，可不管用户看完是什么反应，窗口都会被关掉，那个框完全成了摆设。正确写法是按用户的选择分别走 accept 或 ignore，配套示例 mdi_child.cpp 的 closeEvent 就是标准形状，Discard 分支 accept，其余一律 ignore。

### subWindowActivated 的触发时机：激活在前，销毁在后

入门篇咱们拿 subWindowActivated 更新状态栏和窗口菜单，进阶要把它的三个行为特性看准，不然槽函数里迟早出事。咱们把表现和对策摆成表：

| 行为特性 | 表现 | 槽函数里的对策 |
| -------- | ---- | -------------- |
| 参数可为 nullptr | 最后一个子窗口关闭后，信号带着 nullptr 来 | 入口判空，走“无文档”分支 |
| 激活先于销毁 | 被关的子窗口销毁前，别的子窗口先被激活并发出信号 | 遍历 subWindowList() 前想清楚列表里有没有将析构的窗口 |
| closeAllSubWindows 期间连发 | 关闭过程中信号反复触发，全部关完以一次 nullptr 收尾 | 用标志位挡住耗时刷新，循环返回后手动补一次 |

nullptr 一条是信号文档明说的，参数为 nullptr 表示 QMdiArea 刚取消了最后一个活动窗口，工作区里已经没有活动窗口。咱们要是忘了判空直接调 windowTitle()，收获的就是一个段错误。

激活先于销毁一条，官方在 closeAllSubWindows 的文档注释里专门提醒过，关闭过程中可能先收到别的子窗口的激活信号。机制咱们顺着源码看（qmdiarea.cpp），子窗口销毁时 QMdiArea 会激活下一个可见子窗口，被关闭的那个随后才销毁。您要是在槽函数里遍历 `subWindowList()` 做操作，列表里可能还站着即将析构的窗口，对它们调用方法就是在摸野指针。

配套示例的槽函数咱们拿来当参照，文件在 examples/advanced/03-qtwidgets/10-mdi-advanced/mdi_manager.cpp，表格三条对策里，示例做进去的只有入口判空：

```cpp
void MdiManager::onSubWindowActivated(QMdiSubWindow* subWin)
{
    // 子窗口全部关闭后 subWin 为 nullptr
    if (!subWin) {
        m_statusLabel->setText(QStringLiteral("无打开文档"));
        rebuildWindowMenu();
        return;
    }

    auto* child = qobject_cast<MdiChild*>(subWin->widget());
    if (child) {
        // 状态栏更新为当前文档标题与打开文档总数（完整代码见示例）
        ...
    }
    rebuildWindowMenu();
}
```

判空之后示例取了什么，咱们看着它走一遍，qobject_cast 把内容控件取出来，取不到就不动。接着有一处偏离得照实交代。槽函数里调用的 rebuildWindowMenu() 遍历 subWindowList() 重建窗口菜单，菜单动作的 lambda 里捕获的是裸 subWin 指针，正是上表第二条提醒咱们当心的用法。示例为简洁起见这么写，工程上您按表格的纪律来：需要跨信号长期持有子窗口指针，比如缓存“上一个活动窗口”、把窗口指针存进菜单动作，请改用 `QPointer<QMdiSubWindow>` 弱引用，对象一析构它自动置空，比裸指针安全。

连发一条的麻烦在耗时操作。您触发关闭所有子窗口（示例“文件”菜单里的“关闭所有”）时，槽函数里要是有重建复杂窗口列表一类的重活，关闭过程中会被反复执行。惯用的挡法是关闭前设一个标志位，槽函数见到标志直接返回，等 closeAllSubWindows 返回后再清掉标志，手动补一次刷新。

### 子窗口最大化：图标进了菜单栏左角，按钮进了右角

咱们从现象看起。只要 QMdiArea 所在的顶层窗口是一个菜单栏可见的 QMainWindow，不必非得是中央控件，子窗口一最大化，观感就换了一副样子：子窗口自己的标题栏收起来，窗口图标出现在主窗口菜单栏的最左角，最小化、还原、关闭三个按钮出现在最右角，主窗口的标题也改写成“主窗口标题 - [子窗口标题]”的格式。点左角的图标弹出的是子窗口的系统菜单，还原、移动、大小、最小化、最大化、关闭六项都在里面，双击图标等于关闭。

您要是觉得这套动作眼熟，没错，这套布局行为与经典 Windows MDI 的观感一致。笔者把 Qt 6.9.1 的实现翻出来了（qmdisubwindow.cpp），干活的是 QMdiSubWindow 内部的 ControlContainer：最大化时它把图标标签塞进菜单栏左角（setCornerWidget 的 TopLeftCorner），把控件按钮塞进右角（TopRightCorner），还原时再原样摘下来。发生也有前提，QMdiArea 所在的顶层窗口得是菜单栏可见的 QMainWindow，TabbedView 模式下不做，实现里另有两道判断把关，一道叫 drawTitleBarWhenMaximized，另一道叫 isChildOfTabbedQMdiArea。

咱们去公开 API 里找开关，结果是找不到。Qt 给的 `DontMaximizeSubWindowOnActivation` 管的是另一件事，激活联动最大化。官方文档的原话大意是，活动子窗口处于最大化时，默认会把下一个被激活的子窗口也最大化，设这个选项就是取消联动。它管不到菜单栏接管。

真要拦下接管，路子有两条。一条是给 QMdiSubWindow 带上 `Qt::CustomizeWindowHint` 一类的自定义窗口标志。实现里只有在没带任何自定义标志时，才会自动补上系统菜单、最小化最大化按钮那一整套标准标志，您一带 CustomizeWindowHint，系统菜单标志不再自动补，菜单栏左角的图标就没了来处。代价是子窗口标题栏上的图标菜单和按钮也一起没了。另一条是干脆不用最大化，`showFullScreen()` 配自定义标题栏，观感自己说了算。

### MDI 还是标签页：从“要不要并排”问起

QMdiArea 自带一个 TabbedView 模式，`setViewMode(QMdiArea::TabbedView)` 一调，子窗口以标签页形式展示。顺着这个模式，咱们来掂量一个架构问题，多文档的界面，什么时候用 MDI，什么时候用 QTabWidget。判断就问一句，子窗口之间需不需要对比查看、互相重叠、自由拖拽。需要，MDI 是唯一选择，QTabWidget 同一时刻只显示一个标签页，做不到两个文档并排。不需要，只是“同时打开多个文档，一次看一个”，QTabWidget 更轻，交互也更符合当下习惯。

TabbedView 是个折中。底层仍然是 QMdiArea 的子窗口管理机制，外观切成标签页，运行时可以在 SubWindowView 和 TabbedView 之间来回切，让用户按自己的偏好选。代价也明摆着，标签页形态下子窗口自由拖拽的能力没了，QMdiArea 的生命周期管理和信号复杂度却一点没少。确定只要标签页的话，您直接用 QTabWidget 会简单很多。视图模式切换的更多行为，[3.71 QMdiArea 进阶](../../legacy/advanced/03-qtwidgets/71-qmdiarea-advanced) 里有专门一篇。

取舍咱们摆成表：

| 需求形态 | 典型应用 | 该用的方案 |
| -------- | -------- | ---------- |
| 多文档同时可见且可拖拽 | 图像编辑器、CAD、数据对比工具 | QMdiArea 的 SubWindowView |
| 多文档切换查看，一次看一个 | 文本编辑器、设置面板、浏览器 | QTabWidget |
| 布局模式想让用户自己选 | 偏好因人而异的工具类软件 | QMdiArea 的 TabbedView 与 SubWindowView 动态切换 |

最后劝您一句，别因为“觉得 MDI 功能更多”就上 MDI。MDI 的生命周期管理和信号处理复杂度远高于 QTabWidget，没有并排和拖拽的需求，这些复杂度全是白背的。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QMdiArea 与 QMdiSubWindow 都在 QtWidgets 模块，示例可在任何支持 Qt6 的桌面平台上编译运行。

[Qt 文档 · QMdiArea](https://doc.qt.io/qt-6/qmdiarea.html) -- MDI 区域控件，subWindowActivated 信号、视图模式和排列方法

[Qt 文档 · QMdiSubWindow](https://doc.qt.io/qt-6/qmdisubwindow.html) -- MDI 子窗口类，closeEvent 和窗口标志配置

[Qt 文档 · QCloseEvent](https://doc.qt.io/qt-6/qcloseevent.html) -- 关闭事件类，accept/ignore 机制说明

[Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html) -- 标签页控件，MDI 的替代方案之一

[Qt 文档 · QTabBar](https://doc.qt.io/qt-6/qtabbar.html) -- 标签栏控件，自定义标签页行为的底层类

---

MDI 的工程实践就补到这里。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/10-mdi-advanced/，可执行文件 10-mdi-advanced）完整玩一轮。新建三个文档，往其中一个敲几个字，看底部的修改指示和状态栏怎么跟着活动窗口走。带修改关掉它，确认框弹出来，点取消它留在原地。再点“文件”菜单的“关闭所有”，看窗口菜单怎么一个个收干净，状态栏最后停在“无打开文档”。胆子大一点的，把 mdi_child.cpp 里 QMessageBox::warning 的按钮参数从 `Discard | Cancel` 升级成 `Save | Discard | Cancel`，在 Save 分支里把 textContent() 写进文件再 accept()，示例就离一个真的多文档编辑器不远了。下一篇 [3.11 QWidget 基类进阶](11-qwidget-base) 回到所有控件的共同基类，把 QWidget 的窗口属性与底层机制补齐。
