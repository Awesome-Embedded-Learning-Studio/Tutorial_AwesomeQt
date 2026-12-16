---
title: "QStackedWidget：堆叠页面控件"
description: "QStackedWidget 是 Qt 里最\"低调\"的多页容器。它不像 QTabWidget 那样自带一排醒目的标签栏，也不像 QToolBox 那样有可折叠的分区标题——它什么导航控件都没有，就只是一堆 QWidget 叠在一起，"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QStackedWidget：堆叠页面控件


## 1. 前言 / 那个没有标签头却撑起了半个 Qt 导航体系的控件

QStackedWidget 是 Qt 里最"低调"的多页容器。它不像 QTabWidget 那样自带一排醒目的标签栏，也不像 QToolBox 那样有可折叠的分区标题——它什么导航控件都没有，就只是一堆 QWidget 叠在一起，你在代码里通过索引切换当前显示哪一个，其余的全部隐藏。听起来简陋得不像话，但 QStackedWidget 的出场频率远比你想象的高。QTabWidget 内部的页面区域就是它，QWizard（向导对话框）的页面管理也靠它，各种设置界面中左侧是导航列表、右侧是切换页面的经典布局还是它。它之所以被广泛使用，恰恰是因为它不绑定任何导航 UI——你可以自由选择用 QComboBox、QListWidget、QTreeWidget、按钮组甚至自定义的手势操作来充当导航，QStackedWidget 只负责页面的显示和隐藏。

今天的内容分四个部分：addWidget 添加页面和 setCurrentIndex 切换页面的基本用法，QStackedWidget 与 QComboBox 或 QListWidget 组合构建导航菜单的实战模式，currentChanged 信号的响应机制，以及它和 QTabWidget 的根本区别与各自的适用场景。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QStackedWidget 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。示例代码中用到了 QStackedWidget、QComboBox、QListWidget、QLabel、QLineEdit、QSpinBox、QCheckBox、QPushButton、QVBoxLayout、QHBoxLayout 和 QSplitter。

## 3. 核心概念讲解

### 3.1 addWidget 添加页面与 setCurrentIndex 切换页面

QStackedWidget 的核心概念极为简单——它维护一个 QWidget 列表，同一时刻只显示其中一个，其余全部隐藏。addWidget(QWidget *page) 把一个 QWidget 添加到列表末尾，insertWidget(int index, QWidget*page) 在指定位置插入，removeWidget(QWidget *page) 从列表中移除（但不 delete）。切换当前显示页面的方法有两个：setCurrentIndex(int index) 按索引切换，setCurrentWidget(QWidget*widget) 按 QWidget 指针切换。

```cpp
auto *stack = new QStackedWidget;

auto *page1 = new QWidget;
auto *page2 = new QWidget;
auto *page3 = new QWidget;

stack->addWidget(page1);  // 索引 0
stack->addWidget(page2);  // 索引 1
stack->addWidget(page3);  // 索引 2

// 切换到第 2 个页面
stack->setCurrentIndex(1);
// 或者按指针切换
stack->setCurrentWidget(page3);
```

currentIndex() 返回当前显示页面的索引（从 0 开始），currentWidget() 返回当前显示页面的 QWidget 指针。如果 QStackedWidget 中没有任何页面，currentIndex() 返回 -1。

addWidget 的返回值是这个页面被分配的索引。大多数情况下索引就是 addWidget 的调用顺序——第 N 次 addWidget 得到索引 N-1。但如果你在中间用了 insertWidget，后续 addWidget 的索引仍然是追加到末尾。indexOf(QWidget *page) 可以随时查询某个页面的索引，返回 -1 说明这个页面不在 QStackedWidget 中。

removeWidget(QWidget *page) 只是从 QStackedWidget 的管理列表中移除页面，页面控件本身不会被 delete。这和 QTabWidget 的 removeTab 行为一致——你需要自己管理页面的生命周期。一个常见的模式是：removeWidget 之后紧接着 delete 页面指针。

```cpp
QWidget *page = stack->currentWidget();
stack->removeWidget(page);
delete page;
```

count() 返回页面总数。widget(int index) 返回指定索引的页面指针，index 超出范围时返回 nullptr。

一个值得注意的细节：QStackedWidget 在切换页面时，会把旧页面调用 hide()，把新页面调用 show()。这意味着如果你的页面控件有需要在显示时刷新的内容（比如重新读取数据、更新列表），你不能依赖构造函数里的一次性初始化——应该监听 QStackedWidget 的 currentChanged 信号，在页面被切换到前台时执行刷新逻辑。

还有一个容易忽略的点是 QStackedWidget 的尺寸策略。QStackedWidget 的默认 sizePolicy 是 (Preferred, Preferred)，它在计算自身大小时会取所有页面中最大的那个作为建议尺寸——也就是说，如果第 1 个页面很小但第 2 个页面很大，QStackedWidget 会按照第 2 个页面的尺寸来汇报给父布局。这个行为在大多数情况下是合理的——你不会希望切换页面时窗口大小跟着跳来跳去。但如果你希望 QStackedWidget 的大小跟随当前页面而不是所有页面中的最大值，需要手动处理——比如在 currentChanged 槽函数中调整窗口大小。

### 3.2 与 QComboBox / QListWidget 组合做导航

QStackedWidget 没有自带的导航 UI，所以实际使用时它总是和某个导航控件搭配出现。最常见的两种搭配是 QComboBox 和 QListWidget。

QComboBox + QStackedWidget 的模式适合页面数量较少（3-8 个）且导航入口不需要占用太多空间的场景——比如一个设置对话框的顶部，用下拉框选择不同类别，下方切换对应的设置页面。实现方式很直接：QComboBox 中每一项的索引和 QStackedWidget 中页面的索引保持一致，QComboBox 的 currentIndexChanged 信号直接连接到 QStackedWidget 的 setCurrentIndex 槽。

```cpp
auto *combo = new QComboBox;
combo->addItems({"个人信息", "网络设置", "外观", "高级"});

auto *stack = new QStackedWidget;
stack->addWidget(createPersonalPage());
stack->addWidget(createNetworkPage());
stack->addWidget(createAppearancePage());
stack->addWidget(createAdvancedPage());

// 一行信号连接搞定导航
connect(combo, &QComboBox::currentIndexChanged,
        stack, &QStackedWidget::setCurrentIndex);
```

这就是全部代码了。QComboBox 的索引从 0 开始，QStackedWidget 的索引也从 0 开始，两者完全对齐，不需要任何转换逻辑。这种简洁性是 QStackedWidget 配合索引型导航控件的核心优势。

QListWidget + QStackedWidget 的模式适合页面数量较多或者需要更丰富的导航展示的场景。QListWidget 的每一项可以显示文字和图标，选中某一项后切换 QStackedWidget 到对应页面。信号连接方式和 QComboBox 一样——currentRowChanged(int) 直接连 setCurrentIndex(int)。

```cpp
auto *list = new QListWidget;
list->addItem("个人信息");
list->addItem("网络设置");
list->addItem("外观");
list->addItem("高级");

auto *stack = new QStackedWidget;
// ... 添加页面 ...

connect(list, &QListWidget::currentRowChanged,
        stack, &QStackedWidget::setCurrentIndex);
```

这两种模式的核心逻辑完全一样——导航控件发出索引变化的信号，QStackedWidget 接收索引并切换页面。区别只在于导航控件的视觉呈现：QComboBox 是下拉框，节省空间；QListWidget 是列表，可以展示更多信息（图标、描述文字、分组等）。

实际项目中更常见的是用 QTreeWidget 或者自定义的侧边栏导航来替代 QListWidget——逻辑是一样的，只是导航的层级结构更复杂。Qt Creator 的"选项"对话框、系统设置应用的主界面，都是这种"左侧导航 + 右侧 QStackedWidget"的布局。

有一个实用的布局技巧：把导航控件和 QStackedWidget 放在一个 QHBoxLayout 中，导航控件在左侧设置固定宽度，QStackedWidget 在右侧占据剩余空间。可以用 QSplitter 来让用户自由调节左右比例，也可以直接用 QHBoxLayout + setStretch 因子来固定比例。

```cpp
auto *layout = new QHBoxLayout;
layout->addWidget(list, 1);      // 导航列表占 1 份
layout->addWidget(stack, 3);     // 内容区域占 3 份
```

### 3.3 currentChanged 信号响应页面切换

QStackedWidget 在当前页面切换时发出 currentChanged(int index) 信号，参数是新页面的索引。这个信号在你需要在页面切换时执行额外逻辑的场景下很重要——比如切换到某个页面时刷新数据、保存前一个页面的状态、更新窗口标题等。

```cpp
connect(stack, &QStackedWidget::currentChanged,
        this, [this](int index) {
    if (index < 0) return;

    // 根据当前页面更新窗口标题
    QString title = m_pageNames.value(index, "未知");
    setWindowTitle(QString("设置 — %1").arg(title));

    // 切换到"网络设置"页面时自动刷新 DNS 列表
    if (index == 1) {
        refreshDnsList();
    }
});
```

currentChanged 在 setCurrentIndex 和 setCurrentWidget 切换时都会触发。如果你需要在某些场景下切换页面但不触发信号——比如初始化阶段批量设置页面状态——可以用 blockSignals(true) 临时屏蔽。

```cpp
stack->blockSignals(true);
stack->setCurrentIndex(0);
// ... 其他初始化操作 ...
stack->blockSignals(false);
```

和 currentChanged 配合使用的还有 widgetRemoved(int index) 信号（Qt 5.15+ 引入），在 removeWidget 执行后发出。这个信号在需要维护索引映射的场景下很有用——比如你有一个 QMap 记录每个索引对应的页面名称，当某个页面被移除后需要更新映射关系。

还有一个容易忽略的场景：当 QStackedWidget 只有一个页面时，setCurrentIndex(0) 不会触发 currentChanged——因为"当前页面"没有发生变化。如果你依赖 currentChanged 来做初始化，需要确保初始化逻辑不是只在信号触发时才执行。

### 3.4 区别于 QTabWidget（无标签头）

QStackedWidget 和 QTabWidget 的核心区别可以归结为一点：QStackedWidget 没有导航头。

QTabWidget = QTabBar（导航标签栏） + QStackedWidget（页面容器） + 内部连接逻辑。它把导航和内容绑定在一起，优点是开箱即用——addTab 一行代码同时添加了标签和页面，currentChanged 同时响应了标签切换和页面切换。缺点是灵活性受限于 QTabBar 的能力——标签栏只能在四个固定位置（上/下/左/右），标签的样式定制需要通过 QTabBar 的有限接口或者 QSS。

QStackedWidget 去掉了导航层，只保留页面容器。这意味着你可以选择任何控件来充当导航——QComboBox、QListWidget、QTreeWidget、QPushButton 组成的按钮组、甚至是一个自定义的手势识别器。导航控件和页面容器之间的连接通过信号槽实现，你完全掌控连接逻辑。

选择 QTabWidget 的场景很明确：需要标准标签页导航，标签在上方/下方/左侧/右侧，没有特殊的导航定制需求。一行 addTab 搞定一切，开发效率高。

选择 QStackedWidget 的场景包括：导航控件不是标签栏（比如下拉框、侧边列表、树形导航），导航控件和页面区域之间需要插入其他控件（比如工具栏、搜索框），一个导航控件需要同时控制多个区域的内容，或者导航逻辑比较复杂（比如某些页面之间有前置条件、跳转逻辑）。

从实现复杂度来说，QStackedWidget 配合导航控件的代码量比 QTabWidget 多几行——你需要手动创建导航控件、添加导航项、连接信号。但这几行代码换来的是完全的布局自由度和导航灵活性。在复杂应用中，这种灵活性几乎是必需的。

另外一个细微但重要的区别是 QStackedWidget 在页面切换时的动画支持。QStackWidget 本身不提供切换动画，但你可以利用 QPropertyAnimation 或者 QGraphicsOpacityEffect 来自己实现淡入淡出、滑动等过渡效果。QTabWidget 在 Qt 6.x 中也不提供内置的标签页切换动画。所以在这方面两者没有本质区别——想要动画都得自己写。

## 4. 踩坑预防

第一个坑是 removeWidget 不会 delete 页面控件。这和 QTabWidget 的 removeTab 行为一致——如果你 new 了 QWidget 放进 QStackedWidget，之后 removeWidget 只是从管理列表中移除，控件仍然存在于内存中。如果你忘了 delete，就是内存泄漏。正确做法是 removeWidget 之后紧接着 delete 取出的 widget 指针，或者一开始就用 Qt 的父子对象树来管理生命周期——把 QStackedWidget 设为页面控件的 parent，但注意 removeWidget 并不会触发 deleteLater，你还是得手动 delete。

第二个坑是 setCurrentIndex 在索引不变时不会触发 currentChanged。如果当前已经是第 0 个页面，再次调用 setCurrentIndex(0) 不会有任何效果——信号不会发出。如果你的初始化逻辑依赖 currentChanged 来刷新页面，在首次 setCurrentIndex 之前需要确认信号是否会被触发。一个稳妥的做法是在初始化完成后手动调用一次刷新函数，而不是完全依赖信号。

第三个坑是 QStackedWidget 的大小计算基于所有页面中的最大值。如果你的页面尺寸差异很大（比如第一个页面只有几行输入框，第二个页面有一整棵树），QStackedWidget 会按照大树页面的尺寸来汇报大小。在小页面上会看到大量留白。解决方法是在 currentChanged 槽中调用 adjustSize() 或者设置 QStackedWidget 的 sizePolicy 为 QSizePolicy::Minimum，让窗口大小跟随当前页面。

第四个坑是 addWidget 的顺序必须和导航控件的项顺序完全一致。如果你先往 QComboBox 里加了 4 个项目，再往 QStackedWidget 里 addWidget 了 4 个页面，两者的索引天然对齐。但如果中间做了一次 insertWidget 或者 insertItem，某一边的索引发生了偏移而另一边没有同步，就会出现"选导航项 A 却显示页面 B"的错位问题。建议封装一个 addPage(name, widget) 方法来保证两边同步添加。

第五个坑是 QStackedWidget 在没有任何页面时 currentIndex 返回 -1，widget(-1) 会返回 nullptr。如果你在代码中没有检查空容器就直接用 currentIndex() 去访问 widget()，程序可能崩溃。防御性的做法是在使用 widget(currentIndex()) 之前先检查 count() > 0。

## 5. 练习项目

我们来做一个综合练习：创建一个"系统偏好设置"窗口，采用经典的左侧导航 + 右侧内容区布局。左侧使用 QListWidget 作为导航列表，包含五个项目："个人信息"、"网络设置"、"外观偏好"、"快捷键"、"关于"。右侧使用 QStackedWidget，每个导航项对应一个内容页面。"个人信息"页面包含用户名 QLineEdit 和邮箱 QLineEdit；"网络设置"页面包含代理地址 QLineEdit 和端口 QSpinBox；"外观偏好"页面包含深色模式 QCheckBox 和字体大小 QSpinBox；"快捷键"页面显示一个说明标签"此功能开发中"；"关于"页面显示版本信息和版权声明。QListWidget 的 currentRowChanged 信号直接连接 QStackedWidget 的 setCurrentIndex 槽。顶部添加一个 QComboBox 允许快速跳转到指定页面，currentIndexChanged 同样连接到 setCurrentIndex。窗口标题通过 currentChanged 信号动态更新为"系统偏好设置 — [当前页面名]"。

提示：QComboBox 和 QListWidget 的索引变化信号都可以连到同一个 setCurrentIndex 槽，但两者之间需要互相同步——切换 QComboBox 时需要同步 QListWidget 的当前项，反之亦然。可以用 blockSignals 避免循环触发。

## 6. 官方文档参考链接

[Qt 文档 -- QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html) -- 堆叠页面控件

[Qt 文档 -- QComboBox](https://doc.qt.io/qt-6/qcombobox.html) -- 下拉框控件（组合导航参考）

[Qt 文档 -- QListWidget](https://doc.qt.io/qt-6/qlistwidget.html) -- 列表控件（侧边导航参考）

---

到这里，QStackedWidget 的核心用法就全部讲完了。它可能是 Qt 里最纯粹的页面容器——没有任何导航装饰，只做一件事：把一堆 QWidget 叠在一起，按索引显示其中一个。这种极简设计让它成为自定义导航布局的理想基石。无论是 QComboBox + QStackedWidget 的紧凑设置对话框，还是 QListWidget + QStackedWidget 的经典左右分栏，或者 QTreeWidget + QStackedWidget 的层级导航，核心都是同一个模式：导航控件发出索引变化信号，QStackedWidget 接收信号切换页面。掌握了 QStackedWidget，你就掌握了 Qt 中所有自定义多页导航的基础构建块。

## 进阶：QStackedWidget 进阶


[3.40 QTabBar 进阶](40-qtabbar) 收尾时咱们约好回到页面容器那半边，看堆叠页与标签栏怎么在各写各的代码里保持同构。QStackedWidget 在 39 里当过配角，qt_tabwidget_stackedwidget 这个对象名咱们照过面，QTabWidget 删标签，靠的也是堆叠件的 widgetRemoved 回流驱动。本篇把它扶正单独读，您会看到两边的机制处处对得上，删除当前页后的补位规则，与 QTabBar 的 SelectRightTab 同一套保位语义。源稿的重心放在切换动画上，容器本身的机制几乎空白，本篇按 6.9.1 源码重排，动画收进末节单独交代。

本篇引用以 qstackedlayout.cpp 为主，壳侧补 qstackedwidget.cpp 与 qstackedwidget.h，删除路径补 qlayout.cpp，继承链补 qframe.cpp。配套示例的完整玩法咱们放在结语，正文引用文件名加行号。

### 壳与芯：QStackedWidget 的每一行都在转发

继承链的头一行写在 qstackedwidget.h 第 16 行，QStackedWidget 继承 QFrame。它是 QFrame 后代这件事平时看不出来，默认 frameStyle 是 NoFrame 加 Plain，出处（qframe.cpp 第 20 行），边框一个像素都不画，但 setFrameShape、setLineWidth 和 QSS 的边框位都随时可用，[3.45 QFrame 进阶](../../legacy/advanced/03-qtwidgets/45-qframe-advanced) 咱们专门读它，这里挂链不展开。私有数据也顺着继承链走，QStackedWidgetPrivate 继承 QFramePrivate，成员只有一个布局指针，出处（qstackedwidget.cpp 第 12-18 行）。

构造体里拢共几句话（qstackedwidget.cpp 第 108-118 行）：new 一个 QStackedLayout 装进自己，随后三句 connect，把布局的 currentChanged、widgetRemoved、widgetAdded 逐一转发过来，信号名一个不改。此后 addWidget、insertWidget、removeWidget、count 全是一行委托，机制本体都在布局那边。读它的法子是把壳当目录、把 QStackedLayout 当正文，咱们下面直接进正文。widgetAdded 是 6.9 新增的信号（第 92-100 行），页面动态增删的同步逻辑从此不必拿 indexOf 轮询。

### 两扇门进同一间客厅：setCurrentWidget 验明在册，setCurrentIndex 静默返回

切换有两个入口。setCurrentWidget 在壳这边有独立守卫，indexOf 返回 -1 就发一句 qWarning 直接返回，警告原文是 “not contained in stack”，出处（qstackedwidget.cpp 第 220-228 行）。setCurrentIndex 没有这等待遇，越界索引走到布局里被 widget(index) 的 nullptr 挡回来，函数静默返回，一个字都不吭（qstackedlayout.cpp 第 277-280 行）。您调试时切页没反应，头一件事就是核对索引合法性。两扇门在 QStackedLayout::setCurrentIndex 汇合，setCurrentWidget 进来时，经布局的同名函数把指针换成索引，再进同一扇正门（第 349-357 行）。

正门里的切换比源稿写的“旧页 hide、新页 show，完事”厚实得多。函数开头取 prev 与 next，next 为空或者就是 prev，直接返回，切到当前页不重发信号（第 277-280 行）。切换全程包在父件的 setUpdatesEnabled(false) 与 true 之间，出处（第 282-288、329-330 行），中间态不进绘制，源稿说的一帧闪切并不存在，切页本身不闪，缺的只是几何插值，那是动画的活儿，末节咱们自己补。

骨架咱们摘出来对着看。

```cpp
// 切换的骨架（qstackedlayout.cpp 第 293-301 行）：
if (prev) {
    prev->clearFocus();
    if (d->stackingMode == StackOne)
        prev->hide();
}
d->index = index;
next->raise();
next->show();
```

顺序咱们逐行念下来：旧页让出焦点，StackOne 模式下才 hide，d->index 落位，新页 raise 再 show。hide 看模式，raise 不看，raise 这一步在 StackAll 模式里有特殊含义，下节展开。

焦点移交这段笔者停了半拍，它比想象中讲究。切换前记下窗口的焦点件，焦点原本落在旧页上的话，切完替它安排新家：头一个候选是新页的 focusWidget()（第 309-310 行），找不到就沿焦点链扫一圈，挑第一个能 Tab、可见、可用的件（第 313-318 行），再兜底给新页本体（第 323-324 行）。您做表单类页面，切页后焦点跟不跟手全看这一段。currentChanged 在末尾才发，参数是新索引（第 331 行）。

### 增删页：索引怎么挪，删掉的页面归谁

addWidget 是 insertWidget 的别名，转手传列表长度（qstackedlayout.cpp 第 179-183 行）。insertWidget 的规则在第 199-220 行：索引越界按追加算，负数同样处理（第 203-205 行）。堆叠还是空的时候，新页直接走 setCurrentIndex 上位，出处（第 209-210 行）。已有当前页时，插进的位置不晚于当前索引，d->index 就抬一格，当前件不换人（第 212-213 行）。您靠 currentChanged 同步导航控件的话，插入页面不会打扰它，信号认部件换人，索引挪动不入它的眼。StackOne 下新页被 hide，一律 lower 垫底（第 214-216 行），末尾发 widgetAdded（第 218 行）。

删除的路径多绕一站。QStackedWidget::removeWidget 委托给 QLayout::removeWidget，后者沿 itemAt 找到包装条目，delete takeAt(i)（qlayout.cpp 第 1297-1312 行），删掉的是 QWidgetItem 包装，页面本体无恙。后继规则在 takeAt 里（qstackedlayout.cpp 第 243-264 行），与 QTabBar 删当前标签的保位语义同构：删的不是当前页、位置又在当前索引之前，d->index 减一格，不发信号（第 257-259 行）。删的正是当前页，d->index 归 -1，列表还有人就让同位置的新面孔经 setCurrentIndex 补位，删的是末位则取前一位（第 249-253 行），删空了直接发 currentChanged(-1)，出处（第 254-256 行）。hide 之前还有个细节值得咱们多看一眼，删除发生在部件析构里时，hide 会被跳过，qt_wasDeleted 拿私有标志挡了一下（第 234-237、261 行），析构中的对象经不起再碰显示状态。

widgetRemoved 带着删除前的索引发出（第 260 行），咱们自己写的槽函数拿到的也是这个语义，39 篇 QTabWidget 删标签全靠它回流驱动。

所有权笔者单独核对过注释，removeWidget 不删除页面，父对象与父件都还是 QStackedWidget，想复用就自己 re-parent（qstackedwidget.cpp 第 163-177 行）。被删的页面几何停在旧位置、处于隐藏态，放着不管，它就以隐形孩子的身份留在堆叠件里，堆叠件析构时一并带走。想收回手动管理，removeWidget 之后补一句 setParent(nullptr)，这一步省不得。

### StackingMode：StackOne 只亮一页，StackAll 全员可见当前页压顶

咱们从默认值记起，私有构造把 stackingMode 初始化成 StackOne，出处（qstackedlayout.cpp 第 21 行），只亮当前页是常态。StackAll 反过来，全部页面可见，当前页只是被 raise 压到顶（枚举文档第 516-521 行），属性注释给的场景是图形编辑器的叠层绘制，半透明画布盖在内容上（第 524-533 行）。布局的 setGeometry 按模式分叉（第 452-467 行）：StackOne 只把矩形给当前页，StackAll 给所有页同一个矩形。咱们顺带记一笔，insertWidget 的 hide 只在 StackOne 下执行（第 214-216 行），StackAll 里新页插进来不藏，直接以 lower 的姿态垫在底下候场。这也埋下动画一节的伏笔，隐藏页的几何是陈旧的，轮到您把它切上场才被摆正。

切换模式的代码笔者读了两遍才敢信。切到 StackAll 时，当前页的几何被复制给全部页面再统一 setVisible(true)，叠层整整齐齐（第 559-569 行）。切回 StackOne 的分支请您看摘录。

```cpp
// 切回 StackOne 的分支（qstackedlayout.cpp 第 553-558 行）：
case StackOne:
    if (const int idx = currentIndex())
        for (int i = 0; i < n; ++i)
            if (QWidget *widget = d->list.at(i)->widget())
                widget->setVisible(i == idx);
    break;
```

条件拿 currentIndex() 的返回值直接当布尔值，当前页恰好是 0 号时整个整理循环被跳过，所有页面留在可见状态。您拿 6.9.1 做实验，从 StackAll 切回 StackOne 会看到几页内容叠在一起晾着，可见性的整理得自己补一句循环。另外 QStackedWidget 没把 stackingMode 暴露成属性，头文件里查无此名（qstackedwidget.h），要调 setStackingMode 得从 layout() 取出布局再 static_cast<QStackedLayout*> 转过去，壳转发了一切，唯独漏了这一项。

### sizeHint 取全体页的最大值，窗口不为切页跳动

sizeHint 从 (0,0) 起步，逐页 expandedTo 取最大（qstackedlayout.cpp 第 416-432 行），某页某轴的 sizePolicy 是 Ignored，那一维按 0 计（第 425-428 行）。minimumSize 同理，取全页最大的 qSmartMinSize，出处（第 437-447 行）。后果您一用就能感到：切到小页面窗口不缩，布局谈判的底牌是最大那页，导航类界面不会切一次页跳一次尺寸。

heightForWidth 有段源码注释值得念给您，它跳过 QLayoutItem，直接问 widget 本体，注释写明原因是 QWidgetItem::heightForWidth 对隐藏件会返回 -1，出处（第 493-505 行）。隐藏页照样参与高度计算，只是问法不同。反过来这也是约束，几页尺寸悬殊时堆叠件常驻最大页的地盘，想按当前页收缩，只能监听 currentChanged 自己重设尺寸策略，示例没做这一步，您扩展时可以补。

### 滑动动画：遮蔽非 virtual 的 setCurrentIndex，演完回基类对齐

给切换加动画，源稿的方向是对的，机制上有一处硬约束必须交代。setCurrentIndex 没有 virtual 修饰，就是普通槽（qstackedwidget.h 第 37-39 行），子类的同名函数只能算遮蔽，经基类指针或引用调用会绕过动画直达基类实现。您翻示例的类注释，这层后果写得很清楚，出处（slide_stacked_widget.h 第 32-36 行），注释同样写明 setCurrentWidget 没被遮蔽，直达基类实现，直接切不播动画，出处（文件头的类注释第 20-21 行）。

动画流程咱们照示例走。入口三道守卫，非法索引、同页请求、动画进行中一律返回，出处（slide_stacked_widget.cpp 第 22-29 行）。新页被 move 到视口外，show 加 raise 让它站上桌面（第 61-64 行）。两个 QPropertyAnimation 只动 pos 属性，旧页滑出、新页滑进，包在 QParallelAnimationGroup 里同步，出处（第 73-86 行）。收尾在 finished 回调里，咱们把摘录放在下面。

```cpp
// finished 收尾（slide_stacked_widget.cpp 第 89-98 行）：
connect(group, &QParallelAnimationGroup::finished, this,
        [this, toIndex, group]() {
            // QStackedWidget::setCurrentIndex (non-virtual call via scope resolution)
            // to update internal state without re-triggering our override
            QStackedWidget::setCurrentIndex(toIndex);
            m_animating = false;
            group->deleteLater();
        });
```

作用域解析直调基类的 setCurrentIndex，直调这一步不能省。动画期间咱们手动摆弄几何，堆叠件的 d->index 还是旧值，currentIndex() 会说谎，导航按钮的边界判断、currentChanged 的订阅者全跟着错。回到基类实现正好把状态收干净，raise 加 show 新页，hide 旧页，再发信号，一套齐全。

交互冻结用 m_animating 一个布尔就够，动画进行中新的切换请求直接丢弃，您舍不得丢就再记一个待办索引，finished 里看到就接着切。给整个堆叠件 setEnabled(false) 也是一路，控件变灰，用户知道系统在忙，代价是导航件在动画期间也点不动。

还有一个时段性风险，机制依据在 setGeometry 那段。动画进行中窗口被拖宽，布局重新分派矩形，StackOne 只认当前页（第 452-459 行），滑到半路的旧页被一把拽回完整矩形、站回 (0,0)，新页仍按旧宽度滑入，两页叠在一起。示例没处理 resize，您把时长压在两三百毫秒重合概率就小得多，要彻底处理就在 resizeEvent 里停动画、重摆几何、再续播。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，widgetAdded 信号要 6.9 起才有。QStackedWidget、QStackedLayout 与 QPropertyAnimation 同在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html) -- 堆叠页面容器，removeWidget 的所有权说明与 setCurrentWidget 的前置条件定义处

[Qt 文档 · QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html) -- 堆叠布局，setCurrentIndex 路径、sizeHint 聚合与增删后继规则的实现地

[Qt 文档 · QStackedLayout::stackingMode](https://doc.qt.io/qt-6/qstackedlayout.html#stackingMode-prop) -- 堆叠模式属性，StackOne 默认与 StackAll 叠层用法

[Qt 文档 · QPropertyAnimation](https://doc.qt.io/qt-6/qpropertyanimation.html) -- 属性动画，滑动切换里驱动 pos 的引擎

[Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html) -- 标签页控件，壳内堆叠件的行为在 3.39 讲过

---

容器这半边读穿了，标签栏与堆叠页各写各的代码、共用同一套补位语义，40 篇开头的约定在这两篇里对上了号。下一程换分地盘的容器，[3.42 QSplitter 进阶](42-qsplitter)，拖杆分尺寸的机制咱们接着看。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/41-qstackedwidget-advanced/，可执行文件 41-qstackedwidget-advanced），入口在 main.cpp 第 47-78 行，三页彩色堆叠加导航条一屏摆开。前进后退按钮直调 setCurrentIndex（main.cpp 第 91-105 行），页码指示靠 currentChanged 更新，出处（第 108-109 行）。您可以改 slide_stacked_widget.cpp 第 77、85 行的 QEasingCurve 换体感，或在动画播放时拖宽主窗口，观察旧页被布局拽回 (0,0) 的那一下，正是上文 setGeometry 分叉的现场。

完成标准照旧。setCurrentIndex 越界为什么一声不吭，您指得出拦截在哪一行。删除当前页后接位的是谁，末位与非末位两种情形您按 takeAt 推得出来。从 StackAll 切回 StackOne、当前页是 0 号会发生什么，您答得出第 554 行的条件毛病在哪。动画结束为什么直调基类 setCurrentIndex，您说得清不对齐会让谁说谎。
