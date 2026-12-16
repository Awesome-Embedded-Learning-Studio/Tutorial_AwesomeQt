---
title: "QListView：Model 驱动列表视图"
description: "上一篇我们聊了 QListWidget——一个把 Model 和 View 合二为一的便捷控件。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QListView：Model 驱动列表视图


## 1. 前言 / 当 QListWidget 不够用时

上一篇我们聊了 QListWidget——一个把 Model 和 View 合二为一的便捷控件。它能覆盖大部分简单列表场景，但一旦你的需求稍微复杂一点——比如同一个数据源需要在多个列表中展示、需要对数据进行排序过滤、需要完全自定义每个条目的渲染方式——QListWidget 就显得力不从心了。原因很简单：QListWidget 内部的 Model 被封装死了，你没法把它拿出来和别的 View 共享，也没法方便地做数据层的操作。

Qt 的 Model/View 架构把数据和显示彻底分离。Model 负责管理数据（增删改查），View 负责把 Model 中的数据渲染到界面上。QListView 就是这个架构里最基础的列表视图——它本身不持有任何数据，所有数据都来自外部传入的 Model。这种设计带来的好处是灵活：你可以给同一个 Model 同时挂多个 View（一个列表视图、一个表格视图、一个树视图），数据只存一份但展示形式可以完全不同。你可以自由替换 Model 的实现——用 QStringListModel 做简单的字符串列表、用 QStandardItemModel 做带图标和自定义数据的列表、用 QSortFilterProxyModel 做搜索过滤、甚至完全自己写一个 QAbstractItemModel 子类对接数据库。

今天的内容从四个方面展开。先用 QStringListModel 配合 QListView 跑通一个最基本的列表，再通过 setViewMode 切换列表模式和图标模式两种视图风格，然后调整 setSpacing 和 setGridSize 来控制图标模式下的布局细节，最后用自定义 QStyledItemDelegate 来完全接管条目的渲染方式。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QListView、QStringListModel、QStyledItemDelegate 都在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QListView、QStringListModel、QStyledItemDelegate、QStyleOptionViewItem、QPainter、QLineEdit、QPushButton、QVBoxLayout 和 QHBoxLayout。

## 3. 核心概念讲解

### 3.1 与 QStringListModel 配合的完整示例

QStringListModel 是 Qt 提供的最简单的 Model 实现——它内部管理一个 QStringList，每个字符串对应列表中的一行。它是 QAbstractListModel 的子类（不是 QAbstractTableModel 也不是 QAbstractItemModel 的直接子类），只支持一列数据。对于只需要显示一组字符串的场景，QStringListModel 是最轻量的选择。

使用方式非常直接：创建一个 QStringListModel，传入初始数据（或者之后用 setStringList 设置），然后创建一个 QListView，调用 setModel 把 Model 挂上去。QListView 会自动从 Model 中读取数据并渲染。

```cpp
// 创建 Model 并设置初始数据
const QStringList items = {
    "Qt Core", "Qt GUI", "Qt Widgets", "Qt Network",
    "Qt SQL", "Qt XML", "Qt Test"
};
auto *model = new QStringListModel(items, &app);

// 创建 View 并挂载 Model
auto *listView = new QListView;
listView->setModel(model);
```

setModel(QAbstractItemModel *model) 是 QListView 的核心方法——它把一个 Model 绑定到 View 上。调用之后 QListView 会立刻连接 Model 的信号（dataChanged、rowsInserted、rowsRemoved 等），并在数据变化时自动刷新显示。一个 Model 可以同时绑定到多个 View 上——如果你把同一个 QStringListModel 设给了三个 QListView，那么在任何一处修改 Model 的数据，三个 View 都会同步更新。

```cpp
auto *sharedModel = new QStringListModel(
    {"Item 1", "Item 2", "Item 3"}, &app);

auto *view1 = new QListView;
view1->setModel(sharedModel);

auto *view2 = new QListView;
view2->setModel(sharedModel);

// 修改 model 数据后，view1 和 view2 同时更新
sharedModel->setStringList({"Updated 1", "Updated 2", "Updated 3"});
```

QStringListModel 提供了 setStringList(const QStringList &) 来整体替换数据，也支持通过 QAbstractItemModel 的接口做增删改。比如 setData 修改某个位置的数据，insertRows 插入新行，removeRows 删除行。这些操作会触发对应的信号，QListView 收到信号后自动刷新。

```cpp
// 修改第 2 行的数据
QModelIndex index = model->index(2);
model->setData(index, "Qt Multimedia", Qt::DisplayRole);

// 在末尾追加一行
model->insertRows(model->rowCount(), 1);
QModelIndex newIndex = model->index(model->rowCount() - 1);
model->setData(newIndex, "Qt 3D", Qt::DisplayRole);

// 删除第 0 行
model->removeRows(0, 1);
```

这里你需要理解一个核心概念：QModelIndex。在 Model/View 架构中，View 通过 QModelIndex 来定位数据——它是一个轻量级的"指针"，包含行号、列号和一个指向 Model 的内部指针。对于 QStringListModel 这种一维列表 Model，QModelIndex 的行号就是数据在 QStringList 中的位置，列号始终是 0。你通过 model->index(row) 获取指定行的 QModelIndex，然后用 model->data(index, role) 读取数据。role 参数决定你要读取哪种数据——Qt::DisplayRole 返回显示文本，Qt::DecorationRole 返回图标，Qt::ToolTipRole 返回工具提示。

QListView 的 clicked(QModelIndex) 信号和 doubleClicked(QModelIndex) 信号在用户点击/双击条目时发射，参数是被点击的 QModelIndex。你可以通过 index.row() 获取行号，通过 model->data(index) 获取数据。这比 QListWidget 直接给你 QListWidgetItem 指针的方式多了一层间接——但代价换来的是 Model 和 View 的解耦。

### 3.2 setViewMode 列表模式 vs 图标模式

QListView 默认使用 QListView::ListMode——条目从上到下排列成一列，每个条目占一行，文字在图标右侧。这是最常见的列表展示形式，和 QListWidget 的默认外观完全一样。

但 QListView 还支持 QListView::IconMode——在这种模式下，条目从左到右、从上到下排列成网格，文字在图标下方。这种模式适合展示文件、图片、应用图标等"大图标 + 短文字"的场景——Windows 资源管理器的大图标视图、Android 的应用列表、macOS 的 Launchpad，都是 IconMode 的典型应用。

```cpp
auto *listView = new QListView;

// 列表模式（默认）
listView->setViewMode(QListView::ListMode);
listView->setIconSize(QSize(24, 24));

// 图标模式
listView->setViewMode(QListView::IconMode);
listView->setIconSize(QSize(64, 64));
```

两种模式的核心区别在于布局策略。ListMode 下，条目只在垂直方向排列，水平方向占满整行宽度（或者只占 sizeHint 的宽度，取决于 resizeMode）。IconMode 下，条目在两个方向上自由排列，形成一个流式布局（flow layout）——一行排满了自动换行到下一行。Flow 方向由 setFlow 控制——默认是 QListView::LeftToRight（从左到右排列），设为 QListView::TopToBottom 则变成从上到下排列（此时效果接近 ListMode 但条目仍然可以有图标样式的布局）。

在 IconMode 下，条目的可拖动行为也有区别。默认情况下 IconMode 允许用户拖拽条目来重新排列它们的位置——这适合做"桌面图标"式的交互。如果你不希望用户拖拽，可以 setDragEnabled(false) 或者 setMovement(QListView::Static)（静态布局，不允许移动）。

```cpp
// 图标模式 + 禁止拖拽
listView->setViewMode(QListView::IconMode);
listView->setMovement(QListView::Static);
```

还有一个有用的属性是 setWrapping(bool)。在 IconMode 下默认开启换行（wrapping = true），条目排满一行后自动换行。如果你关闭换行，所有条目会在一行内水平排列，列表变成水平的滚动条——适合做"横向滚动选择栏"这种 UI。

```cpp
// 横向滚动列表（不换行）
listView->setViewMode(QListView::ListMode);
listView->setFlow(QListView::LeftToRight);
listView->setWrapping(false);
```

### 3.3 setSpacing / setGridSize 图标视图布局

当使用 IconMode 时，条目之间的间距和整体网格尺寸需要额外调整。默认情况下 IconMode 的条目间距比较紧凑，如果你展示的是大图标，条目之间可能挤在一起看起来不够清爽。

setSpacing(int) 设置条目之间的间距（像素），默认是 0。这个间距同时作用于水平方向和垂直方向——它会在每两个相邻条目之间插入指定像素的空白。

```cpp
listView->setViewMode(QListView::IconMode);
listView->setIconSize(QSize(64, 64));
listView->setSpacing(16);  // 条目之间留 16px 间距
```

setGridSize(QSize) 设置一个固定的网格大小——每个条目都会被放到这个大小的格子中。如果条目本身比格子小，条目在格子中居中显示；如果条目比格子大，条目会被裁切。setGridSize 的效果是让所有条目在网格中对齐——不管每个条目的实际 sizeHint 有多大，它们都会被均匀地排列在相同大小的格子里。

```cpp
listView->setViewMode(QListView::IconMode);
listView->setIconSize(QSize(48, 48));
listView->setGridSize(QSize(100, 100));  // 每个格子 100x100
listView->setSpacing(8);
```

setGridSize 和 setSpacing 可以同时使用——setGridSize 决定每个格子的大小，setSpacing 决定格子之间的间距。这两者的叠加效果就是每个条目的占据空间为 gridSize + spacing。

有一个细节值得注意：setGridSize 只在 IconMode 下有效果。在 ListMode 下调用 setGridSize 不会有任何视觉变化——ListMode 的条目始终是从上到下的线性排列，不受网格约束。如果你在 ListMode 下需要控制条目的行高，应该通过 QStyledItemDelegate 的 sizeHint 或者 QListView 的 setUniformItemSizes 来间接控制。

setUniformItemSizes(bool) 是一个性能优化属性。当你知道所有条目的 sizeHint 都相同（比如纯文本列表或者统一大小的图标列表），把它设为 true 可以让 QListView 跳过逐个计算条目大小的步骤，直接用第一个条目的 sizeHint 统一所有条目的大小。这在列表有上千个条目时能显著提升滚动性能。默认值是 false。

```cpp
// 性能优化：所有条目大小相同时开启
listView->setUniformItemSizes(true);
```

### 3.4 自定义 ItemDelegate 改变显示样式

QStyledItemDelegate（以及它的父类 QAbstractItemDelegate）是 Model/View 架构中控制"每个条目怎么画"的核心机制。默认情况下 QListView 使用一个内部的默认 delegate 来渲染每个条目——它把 Qt::DisplayRole 的文本画在条目区域，把 Qt::DecorationRole 的图标画在文本旁边，加上选中高亮和焦点框。如果你对这个默认渲染不满意——比如想在条目右侧画一个小标签、想让选中效果是圆角矩形而不是默认的蓝色高亮、想在条目上画一个进度条或者自定义的图形——就需要继承 QStyledItemDelegate 并重写 paint 和 sizeHint 方法。

paint(QPainter *painter, const QStyleOptionViewItem &option, const QModelIndex &index) 是渲染的核心方法。QPainter 提供绘图画布，QStyleOptionViewItem 包含条目的几何信息和状态（是否选中、是否悬停、是否获得焦点等），QModelIndex 指向 Model 中的数据项。

```cpp
class ColorDelegate : public QStyledItemDelegate
{
    Q_OBJECT

public:
    using QStyledItemDelegate::QStyledItemDelegate;

    void paint(QPainter *painter,
               const QStyleOptionViewItem &option,
               const QModelIndex &index) const override
    {
        // 先让基类画默认的背景和文本
        QStyledItemDelegate::paint(painter, option, index);

        // 在条目右侧画一个小色块标记
        QString colorName = index.data(Qt::DisplayRole).toString();
        QColor color(colorName);

        int tagSize = 12;
        int margin = 6;
        QRect tagRect(
            option.rect.right() - tagSize - margin,
            option.rect.top() + (option.rect.height() - tagSize) / 2,
            tagSize, tagSize);

        painter->save();
        painter->setRenderHint(QPainter::Antialiasing);
        painter->setBrush(color);
        painter->setPen(Qt::NoPen);
        painter->drawRoundedRect(tagRect, 2, 2);
        painter->restore();
    }
};
```

上面这个 delegate 在每个条目右侧画了一个小色块——色块的颜色来自条目的文本内容（假设文本是颜色名称如"red"、"green"）。先调用基类的 paint 方法画好默认的背景和文本，然后在上面叠加自定义的绘制内容。painter->save() 和 painter->restore() 是好习惯——确保你的自定义绘制不会污染 QPainter 的状态，影响后续条目的渲染。

sizeHint(const QStyleOptionViewItem &option, const QModelIndex &index) 返回条目的推荐大小。默认实现返回一个基于文本大小计算的 QSize。如果你想让条目更高（比如要在条目中画两行信息），或者更宽（要为自定义绘制留空间），就需要重写 sizeHint。

```cpp
QSize sizeHint(const QStyleOptionViewItem &option,
               const QModelIndex &index) const override
{
    // 在默认高度基础上额外加 8 像素
    QSize baseSize =
        QStyledItemDelegate::sizeHint(option, index);
    return QSize(baseSize.width(), baseSize.height() + 8);
}
```

设置自定义 delegate 的方法是 QListView::setItemDelegate(QAbstractItemDelegate *delegate)。QListView 会接管 delegate 的所有权并在适当时候 delete 它——所以你通常用 new 创建 delegate 后不需要手动 delete。

```cpp
auto *delegate = new ColorDelegate(listView);
listView->setItemDelegate(delegate);
```

自定义 delegate 还可以重写 createEditor 和 setEditorData / setModelData 来提供原地编辑（in-place editing）的自定义控件。默认情况下如果 Model 的 flags 包含 Qt::ItemIsEditable，双击条目会弹出一个 QLineEdit 让用户编辑文本。如果你想让用户编辑时弹出一个 QSpinBox 或者 QDateTimeEdit，就需要在 createEditor 中返回你想要的编辑控件。

## 4. 踩坑预防

第一个坑是忘记调用 setModel。QListView 在没有 Model 的情况下什么都不显示——一个空白的矩形。这和 QListWidget 不同，QListWidget 内部自带 Model，不需要手动设置。如果你发现 QListView 是空的，第一件事就是检查 setModel 是否被调用了，以及 Model 中是否有数据（model->rowCount() > 0）。

第二个坑是 QModelIndex 的生命周期问题。QModelIndex 是一个轻量级的值类型，它不持有 Model 的引用计数。如果 Model 的结构发生了变化（比如删除了行、插入了行），之前保存的 QModelIndex 可能失效——它的内部指针指向的数据可能已经被移走或者删除了。如果你需要在异步操作中使用 QModelIndex，应该用 QPersistentModelIndex 来保存——它会自动跟踪 Model 的变化并更新内部的行号和列号。

第三个坑是在自定义 delegate 的 paint 方法中忘记处理选中状态的背景。如果你完全重写了 paint 而没有调用基类的 paint，那么条目在选中时不会自动高亮——你需要自己在 paint 中根据 option.state & QStyle::State_Selected 来绘制选中背景。如果你只是想在默认渲染的基础上叠加自定义内容，先调用基类的 paint 再画自定义部分是最安全的做法。

第四个坑是 setGridSize 在 ListMode 下不生效。如果你发现调了 setGridSize 但布局没有任何变化，检查一下 setViewMode 是否被设成了 IconMode。ListMode 下条目始终是线性排列的，setGridSize 会被忽略。

第五个坑是 QListView 的 setModel 在切换 Model 时不会自动 delete 旧的 Model。如果你多次调用 setModel(modelA)、setModel(modelB)，modelA 仍然在内存中。你需要在切换之前手动 delete 旧 Model，或者把旧 Model 的 parent 设为一个会在适当时机析构的 QObject。

## 5. 练习项目

我们来做一个综合练习：创建一个窗口，展示 QListView 的两种视图模式。窗口左侧是一个 QListView，使用 QStringListModel 管理一组颜色名称（如"Tomato"、"SteelBlue"、"SeaGreen"、"Gold"等 12 种颜色）。窗口右侧有一个控制面板，包含"列表模式"和"图标模式"两个 QPushButton 切换 setViewMode，一个 QSpinBox 控制 setSpacing（范围 0-30），以及一个 QSpinBox 控制 setGridSize（范围 60-200，同时设置宽高）。列表使用自定义 QStyledItemDelegate——在 ListMode 下，每个条目右侧画一个对应颜色的小圆角矩形色块；在 IconMode 下，每个条目区域中心画一个大的颜色圆，下方显示颜色名称。窗口底部有一个 QLineEdit 用于输入新的颜色名称，点击"添加"按钮后往 Model 中追加一行，QListView 自动刷新显示新条目。

提示：delegate 的 paint 方法中可以通过 index.data(Qt::DisplayRole).toString() 获取颜色名称，然后用 QColor(colorName) 构造颜色对象。QColor 的构造函数接受颜色名称字符串（如"red"、"tomato"、"steelblue"等），如果名称无效则返回无效颜色——可以用 QColor::isValid() 检查。

## 6. 官方文档参考链接

[Qt 文档 -- QListView](https://doc.qt.io/qt-6/qlistview.html) -- Model 驱动列表视图

[Qt 文档 -- QStringListModel](https://doc.qt.io/qt-6/qstringlistmodel.html) -- 字符串列表 Model

[Qt 文档 -- QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html) -- 样式化的 Item Delegate

[Qt 文档 -- QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html) -- 抽象 Model 基类

[Qt 文档 -- Model/View Programming](https://doc.qt.io/qt-6/model-view-programming.html) -- Model/View 编程指南

---

到这里，QListView 的核心用法就全部讲完了。QStringListModel 加 QListView 是 Model/View 架构最简单的入门组合——一个管数据，一个管显示，通过 setModel 一行代码把它们连起来。setViewMode 让你在列表和图标两种布局之间自由切换，setSpacing 和 setGridSize 精细控制图标布局的间距和网格，自定义 QStyledItemDelegate 让你完全掌控每个条目的渲染方式。当你理解了这一套机制，后面用 QTableView、QTreeView 配合更复杂的 Model 就会顺理成章——因为底层原理完全一样。

## 进阶：QListView 进阶


[3.46 QListWidget 进阶](46-qlistwidget) 结尾把话递了过来：QListWidget 把模型藏在壳里换省心，条目一多内存吃紧，把外壳翻到底、QListView 配自定义模型才是出路。本篇接的就是这一棒。模型换成您自己给的，视图侧的事一件件浮出来：setModel 之后选择模型归谁，绘制和编辑交给谁，插一行删一行视图怎么响应，十万行数据怎么懒加载。46 篇讲过的私有模型挂载、batchSize 分批布局、movement 的适用面，本篇只挂链不重讲。

引用文件咱们也交代清楚：以 qlistview.cpp 为主，模型连接与懒加载补 qabstractitemview.cpp，角色消费补 qstyleditemdelegate.cpp，样式表接手补 qstylesheetstyle.cpp。配套示例的完整玩法放在结语，正文引用文件名加行号。

### setModel 一落地，选择模型跟着就地换新

咱们从 setModel 读起，出处 qabstractitemview.cpp 第 715-764 行。它把旧模型上的连接全部断开，然后接一整批模型信号，从 dataChanged、rowsInserted 一直接到 modelReset、layoutChanged，出处第 727-753 行。您的模型发什么，视图就靠这批槽响应什么，本篇后面几节讲的都是这批槽里的活儿。

信号连接里有双线并行的值得认。rowsInserted 一路连公有槽、一路连私有槽（第 734-737 行），删行那边，rowsAboutToBeRemoved 连公有槽，rowsRemoved 连私有槽（第 738-741 行）。公有槽是留给子类重写的响应入口，私有槽做辅助的事，无障碍事件加几何刷新（第 3589-3605、3707-3719 行）。您子类化 QListView 时重写的是公有那一路，私有那一路照跑不冲突。

咱们接着看清单末尾，本节正主在那里。setModel 就地 new 一个 QItemSelectionModel 挂给视图（第 759 行），紧接 setSelectionModel 换上（第 762 行），收尾一个 reset()，把编辑器、根索引、布局全部重置（第 764 行）。

```cpp
// setModel 的收尾动作（qabstractitemview.cpp 第 759-764 行，摘录）
QItemSelectionModel *selection_model = new QItemSelectionModel(d->model, this);
connect(d->model, &QAbstractItemModel::destroyed,
        selection_model, &QItemSelectionModel::deleteLater);
setSelectionModel(selection_model);

reset(); // kill editors, set new root and do layout
```

调用时机有一处要留神。您自建了选择模型、提前调了 setSelectionModel，回头再 setModel，自建的选择模型会被顶掉，换成交给视图重建，源码注释明说了这一层（第 777-780 行）。顺序倒过来就稳：setModel 在前，setSelectionModel 在后。换上的选择模型还必须绑同一个模型，setSelectionModel 里有一句 qWarning 加提前返回守着（第 797-800 行），接好之后选择模型的 currentChanged 与 selectionChanged 两条信号由视图转发出去（第 820-823 行），您在视图上连的，源头就是它们。

### paintEvent 只把相交的条目交给委托

咱们把虚拟化的证据找出来，就在 paintEvent，出处 qlistview.cpp 第 989-1075 行。它拿刷新矩形加滚动偏移去问内部布局结构要一组索引，这组索引就是当帧要画的全部内容，出处第 998-999 行。接着逐个填 option 状态，选中的、悬停的、带焦点的，末尾交给委托去画（第 1074 行）。视口外的一个都不碰，十万行数据只有视口里那几十行在耗 paint，依据就在这几行。

```cpp
// paintEvent 的取材与派活（qlistview.cpp 第 998-999、1074 行，摘录）
const QList<QModelIndex> toBeRendered =
        d->intersectingSet(e->rect().translated(horizontalOffset(), verticalOffset()), false);
// ... 逐个填 option 状态 ...
itemDelegateForIndex(*it)->paint(&painter, option, *it);
```

还有一行值得您认下来：交替行底色画的是 PE_PanelItemViewRow（第 1067 行），源码注释写明它只管交替行的底色，其余背景由委托补齐。

indexAt 是同一套结构的另一面，示例里咱们也会用到它。它拿一个 1x1 的小矩形去问 intersectingSet，回来多个就取末位，再用 visualRect 复核点位确实落在条目里，出处 qlistview.cpp 第 1100-1111 行。示例拿它问视口顶和视口底，可见范围就是这么算出来的。

画的人是谁。基类的私有初始化里，默认装了一个 QStyledItemDelegate，qabstractitemview.cpp 第 101 行，您没换过委托，动手画的就是它。画什么由模型角色决定，multiData 一次取七样，FontRole、TextAlignmentRole 一组，ForegroundRole、CheckStateRole 一组，DecorationRole、DisplayRole，再加上 BackgroundRole，qstyleditemdelegate.cpp 第 66-74 行有清单，initStyleOption 把它们填进绘制选项（第 254-338 行），文字走 DisplayRole，图标走 DecorationRole，背景刷走 BackgroundRole。行高另走一路，sizeHint 里消费 SizeHintRole，模型没给就回退到样式算（第 389-393 行）。

您换自定义委托就一条 setItemDelegate。旧委托身上的三条信号，closeEditor、commitData，还有 sizeHintChanged，会被断开重接到新委托身上，出处 qabstractitemview.cpp 第 856-872 行，连接逻辑在第 223-232 行，换完还挂一次延后重排。编辑链也归委托：编辑器由 createEditor 建，收尾经 closeEditor 与 commitData 交回视图，视图只当中转。同一个视图里还能按行按列配不同的委托，setItemDelegateForRow 与 setItemDelegateForColumn（第 933、981 行），行委托压过列委托，取舍写在文档注释里（第 922-924 行），paintEvent 用的 itemDelegateForIndex，会按索引挑人。

QSS 的可达面也在这层。写 QListView::item 的样式表时，条目绘制会被样式表样式接手，接手位置是 CE_ItemViewItem，出处 qstylesheetstyle.cpp 第 4389 行。您要是换了自己的委托并整段重写 paint，样式表就管不到条目了，两套皮肤别混着用。

### 插一行删一行，布局整个重来

咱们看插行：模型发了 rowsInserted，QListView 的响应是清掉布局、挂一个延后重排，出处 qlistview.cpp 第 709-717 行，源码注释自己标了一句 be smarter about inserted items，到 6.9.1 增量重排还没做。删行走 rowsAboutToBeRemoved，基类那一趟走在前面，把删除区间里的编辑器与静态 widget 收掉，再清 hiddenRows 里被删的行号，收尾同样是整表重排（第 721-737 行）。dataChanged 转给内部布局基类，去更新受影响的条目（第 699-705 行）。

全量换血另有通道。模型发 modelReset（连接在第 752-753 行），视图走 reset 这一趟，QListView 在基类之外多清一份 hiddenRows，出处 qlistview.cpp 第 641-648 行。您大批量重建数据时，干脆在模型里换好容器再发 reset，视图只整表重排一回，比一千次 rowsInserted 各重排一回划算得多。

整表重排的代价靠开关压。uniformItemSizes 开成 true 之后，条目尺寸从逐项问 sizeHint 换成取缓存，缓存算一次全表复用，出处第 2484-2485 行。默认值咱们从私有构造里对一遍（第 1756-1772 行）：uniformItemSizes 默认 false，spacing 默认 0，layoutMode 默认 SinglePass，batchSize 默认 100，movement 默认 Static，resizeMode 默认 Fixed。spacing 动一下也会挂延后重排（第 337-341 行）。batchSize 配 Batched 分批布局的细节，46 篇已经讲过，本篇挂链不重讲。

### 懒加载的触发点在视图手里

canFetchMore 与 fetchMore 是模型的虚函数，什么时候调它们，却由视图定。笔者顺着源码把触发点找齐了，最常用的一处在 verticalScrollbarValueChanged：滚动条一到最大值，视图就问模型 canFetchMore，答是就立刻 fetchMore，出处 qabstractitemview.cpp 第 2877-2882 行。首批数据不用您动手，updateGeometries 会启动一只零毫秒的 fetchMoreTimer，等事件循环转一圈再取（第 2866-2871 行，派发在第 2594-2595 行），QListView::updateGeometries 末尾调了基类，出处 qlistview.cpp 第 1582 行。视图不可见时插入行也会启同一定时器（第 3477-3484 行），当前项落在末行时另有兜底（第 3859 行）。

模型侧的职责，咱们也就看清楚了。rowCount 只报已加载数，fetchMore 里用 beginInsertRows 与 endInsertRows 把新区间包住，视图自然接到 rowsInserted 走重排。示例的 LargeDataModel 正是这么写的：算本批数量、append、更新计数，出处 widget.cpp 第 59-83 行，beginInsertRows 在第 74 行，endInsertRows 在第 82 行。rowCount 只认 m_loadedCount（第 23-30 行），所以滚动条最大值反映的是已加载部分，滚到底再补一批，固有行为就是如此。

列表模型还有个 parent 要您守。示例的 canFetchMore 与 fetchMore 开头都查 parent，有效就直接返回，出处 widget.cpp 第 50-63 行。列表模型的行全挂在无效 parent 下，视图传来的若是有效索引，说明结构对不上，早退比硬撑安全。

### setRootIndex、wordWrap 与布局默认值

视觉根给咱们的便利是：setRootIndex 之后，视图显示的就是那个索引的子项。实现里按新根的列数把列号钳住，再走基类，收尾清布局与 hiddenRows，出处 qlistview.cpp 第 652-663 行。配套的 setRowHidden，您能拿它藏行不删数据，出处第 504-517 行。

藏行的判定，您也顺路看一眼：isIndexHidden 查的就是 hiddenRows 里存的行号，父索引等于视觉根、列号等于当前列才算藏，出处第 1605-1610 行，与 setRootIndex 那段清表的行为正好呼应。模型有多列的话，还有个 modelColumn 挑列显示，默认取第 0 列（第 1616-1617 行），setModelColumn 越界直接返回，合法才挂延后重排（第 1620-1627 行）。

wordWrap 的生效路径值得咱们跟一遍。setWordWrap 把私有成员 wrapItemText 置位（第 1676-1688 行），这个标志在基类的 initViewItemOption 里，变成绘制选项的 WrapText 特性，依据在 qabstractitemview.cpp，第 3941 到 3942 行，委托与布局两头都能读到。开了 wordWrap 之后窗口一变尺寸，resizeEvent 会挂一个延时十分之一秒的重排，连续拖拽窗口就不至于一路重排，出处 qlistview.cpp 第 828-853 行。

gridSize 与 spacing 是一对二选一的开关，您二选其一。设了非空 gridSize 就开网格布局，spacing 被忽略，属性文档写明了（第 370-389 行），绘制选项的 rect 尺寸也直接取网格（第 980-981 行），设置动作同样挂延后重排（第 390-396 行）。

setViewMode 值得多看一眼，换的远比长相多。它把内部布局基类整个换掉，ListMode 配 QListModeViewBase，IconMode 配 QIconModeViewBase，没被您显式设置过的属性全部回退到该模式的默认：ListMode 不换行、纵向流、movement Static、橡皮筋关，IconMode 换行、横向流、movement Free、橡皮筋开，出处第 419-458 行。您显式调过的 setter 记进了 modeProperties 掩码，换模式时不被回退。收尾还有一笔，movement 非 Static 时 dragEnabled 与 acceptDrops 跟着打开（第 461-464 行），46 篇说过的拖放联动就打这儿来。

滚动模式这里源稿说错了，笔者对着源码改准。verticalScrollMode 的默认值没有写死，是从样式提示 SH_ItemView_ScrollMode 取的，qabstractitemview.cpp 第 120-121 行，QCommonStyle 给的答案是 ScrollPerItem，qcommonstyle.cpp 第 5397-5400 行。默认一次滚一行，您换 ScrollPerPixel 才得到像素级滚动，代价是滚动条按像素计程，行高信息得跟得上。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为在 6.9.1 源码核对。QListView 属 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QListView](https://doc.qt.io/qt-6/qlistview.html) -- uniformItemSizes、wordWrap 与 setRootIndex 的定义处

[Qt 文档 · QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html) -- setModel、setItemDelegate 与滚动模式

[Qt 文档 · QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html) -- 默认委托的角色消费与编辑链

[Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html) -- canFetchMore、fetchMore 与 beginInsertRows

[Qt 文档 · QItemSelectionModel](https://doc.qt.io/qt-6/qitemselectionmodel.html) -- 选择模型的建立与替换

---

模型接入、委托绘制、整表重排、懒加载，都对上了号。QListWidget 的省心是别人替您管模型，QListView 把模型交还给您，换来的是协作链每一段都能自己定。数据还要往上长一层的话，下一篇 [3.48 QTreeWidget 进阶](48-qtreewidget)，咱们看树形数据怎么分层。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/47-qlistview-advanced/，可执行文件 47-qlistview-advanced）。模型总量十万条，构造里一批都不加载，首批由 updateGeometries 的零毫秒定时器补齐。setModel 之后紧接 setUniformItemSizes(true)，全表共用一份缓存尺寸（widget.cpp 第 111-113 行）。往下滚，底部标签的已加载数一跳一跳往上走（第 154-160 行），可见范围拿 indexAt 问视口顶和视口底（第 148-150 行），行号总在十几条以内打转，虚拟化就这么演给您看。

您点按钮把数据一口气取完（第 168-174 行），while 循环里反复 canFetchMore 加 fetchMore，取尽后按钮自己停用。之后滚动手感没什么变化，绘制量本来就没跟总量挂钩，差距在内存那头。

完成标准照旧。setModel 之后选择模型从哪来、什么时候会被顶掉，您说得出。一帧里哪些条目会被 paint、由谁画，您数得出。插一行删一行视图做什么、uniformItemSizes 兜的是什么，您答得上。懒加载的触发点在视图的哪几处，您对得上。
