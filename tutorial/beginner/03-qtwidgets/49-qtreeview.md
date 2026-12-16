---
title: "QTreeView：Model 驱动树视图"
description: "上一篇我们聊了 QTreeWidget——一个把 Model 和 View 合二为一的便捷树形控件。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QTreeView：Model 驱动树视图


## 1. 前言 / 当 QTreeWidget 不够用时

上一篇我们聊了 QTreeWidget——一个把 Model 和 View 合二为一的便捷树形控件。它能覆盖大部分简单的层级数据展示场景，但一旦你的需求稍微复杂一点——比如同一个数据源需要在树和表格两种视图中展示、需要对接文件系统或者数据库、需要做排序过滤——QTreeWidget 就显得力不从心了。原因和 QListWidget 一样：QTreeWidget 内部的 Model 被封装死了，你没法把它拿出来和别的 View 共享，也没法方便地在数据层做操作。

QTreeView 是 Qt Model/View 架构中专门处理树形数据的视图类。和 QListView 一样，它本身不持有任何数据——所有数据来自外部传入的 Model。你可以给同一个 Model 同时挂一个 QTreeView 和一个 QTableView，数据只存一份但展示形式完全不同。你可以自由替换 Model 的实现——用 QStandardItemModel 做通用的树形数据、用 QFileSystemModel 直接展示文件系统、甚至完全自己写一个 QAbstractItemModel 子类对接你的数据源。

今天的内容从四个方面展开。先看 QStandardItemModel 和 QTreeView 配合构建一棵通用树，然后通过 QFileSystemModel 直接把文件系统映射成目录树，接着研究 setRootIndex 如何控制树的显示根节点，最后用 expand、collapse 和 expandAll 来编程控制节点的展开状态。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QTreeView、QStandardItemModel、QFileSystemModel 都在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QTreeView、QStandardItemModel、QFileSystemModel、QLabel、QPushButton、QLineEdit、QVBoxLayout、QHBoxLayout 和 QHeaderView。

## 3. 核心概念讲解

### 3.1 与 QStandardItemModel 配合树结构展示

QStandardItemModel 是 Qt 提供的最灵活的标准 Model 实现。它可以同时用于列表、表格和树——在树形场景下，每个 QStandardItem 可以有子节点，形成一棵任意深度的层级树。QStandardItem 本身支持文本、图标、复选框、工具提示、自定义字体和前景/背景色，表达能力很强。

创建一棵树的基本流程是：先创建一个 QStandardItemModel，然后创建若干 QStandardItem，通过 setChild 或者 appendRow 建立父子关系，最后调用 QTreeView 的 setModel 把 Model 挂上去。

```cpp
auto *model = new QStandardItemModel(this);
model->setHorizontalHeaderLabels({"名称", "描述"});

// 顶层节点
auto *rootItem = new QStandardItem("项目根目录");
rootItem->setIcon(QIcon::fromTheme("folder"));

// 子节点
auto *srcItem = new QStandardItem("src");
srcItem->setIcon(QIcon::fromTheme("folder"));
rootItem->appendRow(srcItem);

auto *mainItem = new QStandardItem("main.cpp");
mainItem->setIcon(QIcon::fromTheme("text-x-generic"));
srcItem->appendRow(mainItem);

// 把顶层节点加入 model
model->appendRow(rootItem);

// 挂载到 view
auto *treeView = new QTreeView;
treeView->setModel(model);
treeView->expandAll();
```

这里有一个非常关键的细节需要注意：appendRow(QStandardItem *item) 的行为和 QTreeWidget 中的 addChild 不同。QStandardItemModel 的 appendRow 是在当前节点下追加一行——如果模型有多列，这一行的第一列（column 0）是你传入的 QStandardItem，后续列需要通过 setChild(row, column, item) 单独设置。这在刚开始用 QStandardItemModel 构建多列树时是一个常见的困惑点。

```cpp
// 多列树：第一列是名称，第二列是描述
auto *nameItem = new QStandardItem("main.cpp");
auto *descItem = new QStandardItem("C++ 源文件");

// 先 appendRow 添加第一列
srcItem->appendRow(nameItem);

// 再通过 setChild 设置第二列（行号，列号，item）
// nameItem 在 srcItem 中是第 0 行
srcItem->setChild(0, 1, descItem);
```

你会发现这比 QTreeWidget 的 setText(1, "xxx") 多了一步操作，原因是 Model/View 架构中每一列的数据都是一个独立的 QStandardItem，而不是同一个 item 的不同属性。这种设计的好处是每一列都可以有独立的图标、字体、前景色等属性，代价是写法稍微繁琐一些。如果只有一列数据，用 appendRow 就够了，不需要操心 setChild。

QStandardItem 支持和 QTreeWidgetItem 类似的丰富属性。setText(const QString &) 设置文本，setIcon(const QIcon &) 设置图标，setCheckable(bool) 启用复选框，setCheckState(Qt::CheckState) 设置勾选状态，setEditable(bool) 控制是否可编辑，setData(const QVariant &, int role) 存储自定义数据。setToolTip(const QString &) 设置悬停提示。大部分方法和 QTreeWidgetItem 是一一对应的，迁移成本很低。

### 3.2 QFileSystemModel + QTreeView 文件树

QFileSystemModel 是 Qt 提供的一个"开箱即用"的 Model 实现——它直接读取操作系统的文件系统，把目录和文件映射成一棵树。配合 QTreeView 使用时，你不需要手动创建任何 QStandardItem，只需要创建一个 QFileSystemModel，设置一个根路径，然后把它挂到 QTreeView 上，就能得到一个完整的文件浏览器。

```cpp
auto *fsModel = new QFileSystemModel(this);
fsModel->setRootPath(QDir::homePath());

auto *treeView = new QTreeView;
treeView->setModel(fsModel);

// 只显示第一列（文件名），隐藏其他列
treeView->setColumnHidden(1, true);  // 大小
treeView->setColumnHidden(2, true);  // 类型
treeView->setColumnHidden(3, true);  // 修改日期
```

QFileSystemModel 默认提供四列数据：文件名称（列 0）、文件大小（列 1）、文件类型（列 2）和最后修改日期（列 3）。如果你只需要文件名这一列，可以用 setColumnHidden 把其他三列隐藏掉，也可以只显示你关心的列。

setRootPath(const QString &) 是 QFileSystemModel 的核心方法。它告诉 Model 从哪个路径开始监控文件系统。注意这里的措辞是"监控"而不是"读取"——QFileSystemModel 内部使用了一个后台线程来监听文件系统的变化（文件创建、删除、重命名、修改），当文件系统发生变化时 Model 会自动更新，QTreeView 会自动刷新显示。这意味着你的文件浏览器是"实时"的——如果用户在操作系统的文件管理器中创建了一个新文件，你的 QTreeView 会自动多出一个节点，不需要手动刷新。

setRootPath 设置的路径只是监控的起点，不影响 QTreeView 显示的根节点。QFileSystemModel 实际上会读取整个文件系统的结构（从根目录开始），只是通过 setRootPath 告诉后台线程优先加载哪个路径下的内容。这就是为什么你还需要用 setRootIndex 来控制 QTreeView 的显示范围——下一节会详细讲。

QFileSystemModel 还有一些有用的过滤方法。setFilter(QDir::Filters) 控制显示哪些类型的文件系统条目——比如 QDir::AllDirs | QDir::Files | QDir::NoDotAndDotDot 表示显示所有目录和文件但不显示 . 和 ..。setNameFilters(const QStringList &) 设置文件名过滤器——比如 {"*.cpp", "*.h", "*.txt"} 只显示这三种扩展名的文件。setNameFilterDisables(bool) 控制不匹配的文件是被隐藏（false）还是变灰显示（true，默认）。

```cpp
fsModel->setFilter(QDir::AllDirs | QDir::Files
                   | QDir::NoDotAndDotDot);
fsModel->setNameFilters({"*.cpp", "*.h", "*.txt", "*.md"});
fsModel->setNameFilterDisables(false);  // 不匹配的直接隐藏
```

### 3.3 setRootIndex 设置显示根节点

QTreeView 默认会显示 Model 中的所有顶层节点。对于 QFileSystemModel 来说，这意味着它会从文件系统的根目录（Linux 上是 /，Windows 上是各个盘符）开始显示，展示整个文件系统的目录树——这通常不是你想要的。

setRootIndex(const QModelIndex &index) 是 QTreeView 的方法，它设置一个"显示根节点"——QTreeView 只显示这个节点及其子树，其他部分全部隐藏。这对于 QFileSystemModel 来说是必须的操作，否则你会看到从 / 开始的整个文件系统。

```cpp
auto *fsModel = new QFileSystemModel(this);
fsModel->setRootPath(QDir::homePath());

auto *treeView = new QTreeView;
treeView->setModel(fsModel);

// 只显示用户主目录下的内容
QModelIndex rootIndex =
    fsModel->index(QDir::homePath());
treeView->setRootIndex(rootIndex);
```

fsModel->index(const QString &path) 把一个文件系统路径转换成对应的 QModelIndex。QFileSystemModel 内部为每个文件和目录都维护了一个 QModelIndex，index 方法根据路径查找并返回它。注意这个方法可能返回一个无效的 QModelIndex（如果路径不存在），所以在实际代码中应该先检查 index.isValid()。

对于 QStandardItemModel，setRootIndex 同样有效——你可以把一棵大树的某个子节点设为显示根，让 QTreeView 只展示那棵子树。这种能力在实现"浏览历史"或者"面包屑导航"时非常有用——用户点击不同的路径节点，你通过 setRootIndex 切换显示的子树，实现"钻入/钻出"的浏览体验。

```cpp
// QStandardItemModel 中设置显示根节点
// 假设 treeRoot 下面有一棵多层级的树
QModelIndex subRoot = model->index(0, 0, treeRoot);
treeView->setRootIndex(subRoot);
```

有一个细节值得注意：setRootIndex 只是改变了显示范围，不影响 Model 的数据。Model 仍然持有完整的树结构，你只是让 QTreeView "聚焦"到了某个子树上。如果你需要"回到上层"，重新 setRootIndex 到父节点的 index 即可。

QTreeView 的 clicked(const QModelIndex &index) 信号在用户点击节点时发射。对于 QFileSystemModel，你可以通过 fsModel->filePath(index) 获取被点击节点对应的文件系统路径——这比手动拼接路径方便得多，也是使用 QFileSystemModel 的核心优势之一。

```cpp
connect(treeView, &QTreeView::clicked,
        [fsModel](const QModelIndex &index) {
    QString path = fsModel->filePath(index);
    QFileInfo info(path);
    if (info.isDir()) {
        qDebug() << "目录:" << path;
    } else {
        qDebug() << "文件:" << path
                 << "大小:" << info.size();
    }
});
```

### 3.4 expand / collapse / expandAll 节点展开控制

QTreeView 提供了一组方法让你在代码中控制节点的展开和折叠状态。expand(const QModelIndex &index) 展开指定节点，collapse(const QModelIndex &index) 折叠指定节点，expandAll() 展开所有节点，collapseAll() 折叠所有节点。

expandAll() 是最暴力的展开方式——它递归展开整棵树的所有节点。如果你的文件树有几十层嵌套，expandAll 会一次性展开所有层级，可能会比较慢（尤其是使用 QFileSystemModel 时，它会触发大量的文件系统 I/O）。在数据量不大时用 expandAll 很方便，在数据量大时应该避免。

```cpp
treeView->expandAll();    // 展开全部
treeView->collapseAll();  // 折叠全部
```

expand(const QModelIndex &) 展开单个节点。它只展开你指定的那个节点的一级子节点——不会递归展开子节点的子节点。这比 expandAll 精确得多，适合用在"懒加载"场景：用户展开一个目录时，你检查它的子目录是否已经加载，如果没有就触发加载，然后调用 expand 展开它。

```cpp
// 展开特定的节点
QModelIndex srcIndex = model->index(0, 0);
treeView->expand(srcIndex);
```

isExpanded(const QModelIndex &) 返回某个节点当前是否处于展开状态。这在保存/恢复树的展开状态时很有用——你可以遍历所有可见节点，记录哪些是展开的，下次打开程序时恢复。

```cpp
// 保存展开状态
QModelIndex root = model->index(0, 0);
if (treeView->isExpanded(root)) {
    // 记住这个节点是展开的
}
```

还有一个实用的方法是 scrollTo(const QModelIndex &, ScrollHint)。它让 QTreeView 滚动到指定节点位置。ScrollHint 参数控制滚动后的位置：QAbstractItemView::EnsureVisible 让节点可见即可（可能在视口边缘），PositionAtCenter 把节点滚动到视口中心，PositionAtTop 放到视口顶部。这在"搜索并定位到某个文件"的场景下很有用。

```cpp
// 滚动到某个节点并居中显示
treeView->scrollTo(targetIndex,
                   QAbstractItemView::PositionAtCenter);
treeView->setCurrentIndex(targetIndex);
```

QTreeView 的 expanded(const QModelIndex &) 和 collapsed(const QModelIndex &) 信号分别在节点展开和折叠时发射。和 QTreeWidget 的 itemExpanded/itemCollapsed 对应，区别是参数类型——QTreeView 的信号传的是 QModelIndex 而不是 QTreeWidgetItem 指针。通过 model->data(index, Qt::DisplayRole) 就能获取节点的文本数据。

## 4. 踩坑预防

第一个坑是 QFileSystemModel 的 setRootPath 和 QTreeView 的 setRootIndex 必须配合使用。setRootPath 只是告诉 Model 从哪里开始监控文件系统，不设置 setRootIndex 的话 QTreeView 会显示从根目录开始的完整文件系统树。如果你只想显示用户主目录，两步缺一不可。

第二个坑是 QFileSystemModel 在后台线程中加载文件系统数据，首次展开一个大目录时可能会有短暂的延迟。Model 的 directoryLoaded(const QString &path) 信号在一个目录加载完成时发射，你可以用这个信号来更新加载状态指示器。如果你在 setRootPath 之后立刻调用 expandAll()，很可能在数据还没加载完时就尝试展开了——此时节点还没有子数据，expandAll 实际上展开的是一棵空树。解决方案是连接 directoryLoaded 信号，在数据加载完后再调用 expandAll。

第三个坑是 QStandardItemModel 构建 多列树时 setChild 的行号问题。appendRow 之后新行在父节点中的行号是 parent->rowCount() - 1。如果你连续 appendRow 多个子节点，每个子节点的第二列需要用 setChild(row, 1, descItem) 来设置——row 必须是正确的行号。如果你不确定行号，可以用 appendRow 的重载版本，一次传入一整行的 items：parent->appendRow({nameItem, descItem})——这比先 appendRow 再 setChild 更不容易出错。

第四个坑是 QTreeView 的 setModel 在切换 Model 时不会自动 delete 旧的 Model。如果你多次调用 setModel(modelA)、setModel(modelB)，modelA 仍然在内存中。你需要在切换之前手动 delete 旧 Model，或者把旧 Model 的 parent 设为一个会在适当时机析构的 QObject。

第五个坑是 QFileSystemModel 的 index(path) 在路径不存在时返回无效 QModelIndex。如果你用了一个不存在的路径，setRootIndex 接收到无效 index 后 QTreeView 会显示空。在设置之前先检查路径是否存在是一个好习惯。

## 5. 练习项目

我们来做一个综合练习：创建一个"文件浏览器"窗口，左侧是 QTreeView 配合 QFileSystemModel 显示用户主目录下的文件树（只显示文件名列），右侧是信息面板显示选中文件/文件夹的详细信息（路径、大小、类型、修改时间）。窗口顶部有一个 QLineEdit 作为路径导航栏，显示当前显示根目录的路径，用户可以输入新路径后按回车切换 setRootIndex。下方有四个按钮："展开全部"、"折叠全部"、"展开选中"和"折叠选中"，分别调用 expandAll、collapseAll、expand 和 collapse。"展开选中"和"折叠选中"操作当前高亮的节点。窗口底部有一个 QLabel 显示当前选中文件的完整路径，用 clicked 信号驱动更新。程序启动时默认展开用户主目录的第一层子目录。

提示：QFileSystemModel 提供了 filePath(index)、fileName(index)、fileInfo(index) 等便捷方法来获取文件信息。QFileInfo 有 isDir()、size()、lastModified()、suffix() 等方法用于获取文件属性详情。

## 6. 官方文档参考链接

[Qt 文档 -- QTreeView](https://doc.qt.io/qt-6/qtreeview.html) -- Model 驱动树视图

[Qt 文档 -- QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html) -- 标准 Model 实现

[Qt 文档 -- QFileSystemModel](https://doc.qt.io/qt-6/qfilesystemmodel.html) -- 文件系统 Model

[Qt 文档 -- Model/View Programming](https://doc.qt.io/qt-6/model-view-programming.html) -- Model/View 编程指南

---

到这里，QTreeView 的核心用法就全部讲完了。QStandardItemModel 配合 QTreeView 构建通用的树形数据展示，QFileSystemModel 提供了直接对接文件系统的开箱即用方案，setRootIndex 精确控制显示范围，expand/collapse/expandAll 让你在代码中灵活控制节点的展开状态。当你理解了 Model/View 架构在树形控件中的应用方式，QTreeView 的灵活性和可扩展性就远非 QTreeWidget 能比了。

## 进阶：QTreeView 进阶


[3.48 QTreeWidget 进阶](48-qtreewidget) 结尾把话递了过来：树的规模上了万、要过滤、要自带数据结构时，QTreeView 配自己的模型才是正路。本篇接的就是这一棒。模型换成您自己写的，QTreeWidget 那层壳没了，原本被壳挡住的事一件件露面。树形索引怎么造，父怎么找，排序谁干活，过滤加在哪一层，咱们挨个交代。48 篇讲过的视图层通用机制，还有 QTreeWidget 侧的延后排序与 itemWidget，本篇只挂链不重讲。

引用文件咱们交代清楚：视图侧以 qtreeview.cpp 为主，模型基类补 qabstractitemmodel.h 与 qabstractitemmodel.cpp，代理层补 qsortfilterproxymodel.h 与 qsortfilterproxymodel.cpp，默认缩进补 qcommonstyle.cpp，表头默认值补 qheaderview_p.h。配套示例的完整玩法放在结语，正文引用文件名加行号。

### 五个纯虚函数是模型的答卷，树形的钥匙在 internalPointer

咱们直接继承 QAbstractItemModel 时，必须重写的函数有五个，index、parent、rowCount、columnCount、data，声明处 qabstractitemmodel.h 第 271-280 行。列表和表格模型好写，难就难在树形，难点集中在 index 与 parent 这对互逆换算上。

咱们看示例的写法。index 负责把树节点换成 QModelIndex，createIndex 的第三个参数放节点指针，Qt 管它叫 internalPointer，示例在 tree_model.cpp 第 131-152 行实现，开头一句 hasIndex 查边界（第 134 行）。hasIndex 本身没什么魔法，就是 rowCount 与 columnCount 的组合判断，出处 qabstractitemmodel.cpp 第 1966-1972 行。parent 反过来，从子索引里的 internalPointer 找回节点，再拿它在父节点里的行号造新索引：

```cpp
// parent 的顶层出口（tree_model.cpp 第 154-169 行，摘录）
auto* childNode = static_cast<TreeNode*>(child.internalPointer());
TreeNode* parentNode = childNode ? childNode->parent() : nullptr;
if (!parentNode || parentNode == m_rootNode.get()) {
    return QModelIndex();
}
return createIndex(parentNode->row(), 0, parentNode);
```

顶层那一级为什么返回无效索引，您对照 48 篇就通了。QTreeWidget 里顶层项的 parent() 是空指针，因为挂进 rootItem 那一步 par 被置空。到了自定义模型，数据根节点就是示例里不可见的 m_rootNode，根下第一层的 parent() 必须交无效 QModelIndex，视图靠它识别“到顶了”。

rowCount 这边拿到父索引就换回节点，数它的孩子，出处 tree_model.cpp 第 83-92 行。data 咱们只让它认 DisplayRole 与 EditRole 两种角色，出处第 100-112 行。

有两个现成的捷径可以省事。sibling 的默认实现是同行同列直接回原索引，否则 index(row, column, parent(idx))，绕一圈 parent，出处 qabstractitemmodel.cpp 第 2003-2006 行，您的模型索引造得快就可以重写它做优化。二维表更省心，QAbstractTableModel 已经替您把 index 与 parent 都实现了，parent 恒返回无效索引，出处 qabstractitemmodel.cpp 第 3809-3824 行，表格模型永远只需要关注行与列。

模型的根与视图的视觉根是两回事。setRootIndex 一进来就把表头的根索引同步过去，再走基类的实现，出处 qtreeview.cpp 第 225-231 行。视图只画 rootIndex 之下的内容，您把这个索引指到某个子树，界面上就只剩那棵子树，m_rootNode 里的数据一点没动。文件浏览器里“进入文件夹”的效果，用的正是它。

### 排序的开关在视图，干活的在模型的 sort

setSortingEnabled 做三件事，出处 qtreeview.cpp 第 827-843 行：表头亮出排序指示，列头变得可点，再把表头的 sortIndicatorChanged 信号接到私有槽上。您点一下列头，调用链走到槽里，就一句话：

```cpp
// 点击列头后的排序分发（qtreeview.cpp 第 4062-4065 行，摘录）
void QTreeViewPrivate::sortIndicatorChanged(int column, Qt::SortOrder order)
{
    model->sort(column, order);
}
```

视图只发号施令，干活的在模型。而 QAbstractItemModel::sort 的默认实现笔者把源码翻出来看了，函数体就一句 `do nothing`，出处 qabstractitemmodel.cpp 第 2472-2477 行。自定义模型不重写 sort，点表头什么都不会发生，它是五个纯虚函数之外最容易被漏掉的一个义务。重写时您要重排自己的数据，前后包一对 layoutAboutToBeChanged 与 layoutChanged，48 篇里 QTreeModel 的 sortChildren 就是这个套路，可以回看。

程序化排序咱们走 sortByColumn，出处 qtreeview.cpp 第 2662-2673 行。它设好排序指示后，在未开排序或同列同序的情形下直接调 model->sort，其余情况等信号来分发。不想自己写 sort 也有出路，把活外包给代理，后面有一整节讲它。

### expandAll 把整棵树铺进视图，大树要给视图留提示

expandAll 的实现只有几行，出处 qtreeview.cpp 第 2731-2740 行，清空 viewItems，然后 layout(-1, true) 递归铺开整棵树。文档原文带着警告，模型项数多时这个函数要花不少时间。懒加载的树您更要当心，一口气全展等于把懒加载的设计整个绕过去。只想铺开几层的话用 expandToDepth（第 2819-2845 行），示例就用它展开前两层，出处 widget.cpp 第 149 行。

大树的另一个提示是 uniformRowHeights。所有行高一致时咱们把它置 true，视图按第一项的高度统一处理，省掉逐项量尺寸，出处 qtreeview.cpp 第 123-127 行的文档与第 395-410 行的属性说明。

视觉参数咱们逐个对源码说准。默认缩进值您别在视图里找，它存在样式那边，键是 PM_TreeViewIndentation，QCommonStyle 给 dpiScaled(20)，出处 qcommonstyle.cpp 第 4857-4859 行，所以高分辨率屏幕上它自己会放大。setIndentation 设自定义值，resetIndentation 恢复样式值（qtreeview.cpp 第 349-365 行）。rootIsDecorated 只管顶层那圈展开箭头画不画，关掉它顶层节点照样能展开，双击展开归 expandsOnDoubleClick 管，属性声明在 qtreeview.h 第 32 行，默认开。

动画这边您别去找 setAnimationDuration，笔者翻遍 qtreeview.h 与 qtreeview.cpp，动画相关的公开接口只有 setAnimated 一个布尔开关，出处 qtreeview.cpp 第 864-870 行，没有时长可调。初始值也不是简单的 false，构造里按样式提示 SH_Widget_Animation_Duration 是否大于零来定，出处 qtreeview.cpp 第 3119-3121 行。

### 列的排布交给 QHeaderView，QTreeView 已替您调过默认值

表头是一只 QHeaderView，列怎么排布全归它管。有意思的是默认值分两层，咱们分开看。QHeaderView 裸用时相当朴素，整体 resize 模式 Interactive，列不可拖动换位，末列不拉伸，出处 qheaderview_p.h 第 65-75 行的初始化列表。而 QTreeView 构造里的 initialize 把表头调成了另一副样子，setSectionsMovable(true) 加 setStretchLastSection(true)，默认对齐靠左，出处 qtreeview.cpp 第 3112-3116 行。所以咱们开箱看到的树，列头可以拖住换位，末列自动吃掉剩余宽度。

列宽策略用 setSectionResizeMode 设，两个重载一个管整体一个管单列，声明在 qheaderview.h 第 100-101 行。常见配法是首列 Stretch 吃满剩余空间，数据列 ResizeToContents 按内容收窄，窗口缩小时跟着变窄的只有首列。有个叠加处您留意：树的末列拉伸已经默认开了，再给末列设 Stretch 就是重复动作，设列宽策略时把 stretchLastSection 关掉更干净。

列顺序有业务含义的场景，您记得关掉可拖动，setSectionsMovable(false) 一句的事，声明在 qheaderview.h 第 88 行。表头更深的门道，尺寸精度、隐藏列与保存恢复状态，[3.52 QHeaderView 进阶](52-qheaderview) 会展开讲，本篇不抢它的地盘。

### 整行选中开箱即得，画笔的活才轮到委托

选中行为有个容易记错的默认。QAbstractItemView 的出厂值是 SelectItems，点哪个格子选哪个格子，出处 qabstractitemview.cpp 构造的初始化列表第 51 行。但 QTreeView 构造里的 initialize 把它改成了 SelectRows，顺带把选择模式定为 SingleSelection，出处 qtreeview.cpp 第 3108-3109 行。所以树默认就是整行选中，您什么都不用设。要退回格子级选中，您调 setSelectionBehavior 传 SelectItems，一行就够。

整行选中的视觉是每列各画各的选中底色，横向连起来看着像一整条。示例的委托把画笔整个接管过来，咱们看它做了什么。FullRowDelegate 在第一列自己画三角形。要不要画，问模型的 hasChildren（widget.cpp 第 43 行）。朝下还是朝右，问视图的 isExpanded（第 59 行）。横向位置它按层级深度乘 indentation 累计，出处第 46-52 行。整行高亮拿 viewport 宽度 fillRect（第 30-32 行），hover 的浅色底需要 setMouseTracking(true) 才生效，出处第 146 行。委托还顺手把 sizeHint 的行高抬到至少 28，出处第 83-90 行。

挂委托有两档，setItemDelegate 管整个视图，setItemDelegateForColumn 只管单列，声明在 qabstractitemview.h 第 104、194 行。分支箭头的默认绘制在 drawBranches，最终走 PE_IndicatorBranch 原语，出处 qtreeview.cpp 第 1877、1933 行，QSS 的 ::branch 选择器改的就是这一层的皮肤。示例用 setRootIsDecorated(false) 关掉默认分支，出处 widget.cpp 第 143 行，三角形全部自己画。您要是只需要整行选中，别学这么长，默认行为已经够了，示例的价值在于画笔完全归您时的写法。

### QSortFilterProxyModel：过滤与排序加在中间一层

48 篇说过，树大了要真过滤，代理配 QTreeView 才是正路，现在兑现。接法三步，咱们一步步挂。代理的 setSourceModel 挂上您的模型，代理的 setFilterRegularExpression 设过滤正则，视图 setModel 挂代理。此后视图拿到的一切索引都是代理索引，咱们要回源模型就调 mapToSource，反向是 mapFromSource，出处 qsortfilterproxymodel.cpp 第 3278-3295 行，选择模型与持久索引的换算代理自动包办。

正则接口的名您记准。Qt 6 里只有 setFilterRegularExpression，声明在 qsortfilterproxymodel.h 第 105-106 行，带 QRegExp 的旧名 setFilterRegExp 随 Qt 5 一起退役，6.9.1 的头文件里已经搜不到它，老代码迁移记得换名。

过滤的裁决在 filterAcceptsRow，默认实现出处 qsortfilterproxymodel.cpp 第 3231-3245 行，正则模式为空全收，否则按 filterKeyColumn 取那一列的文本做 contains 命中，任一命中即收。filterKeyColumn 默认是 0，只看首列，您把它设成 -1 就扫全列，默认值出处第 196-203 行。判定用的角色由 filterRole 决定，默认 DisplayRole，名称列不想当过滤条件就把它换成 UserRole。要自定义过滤规则，重写 filterAcceptsRow，规则参数一变就得调 invalidateFilter 让代理重算（第 3122-3127 行），Qt 6 起配套的 beginFilterChange 建议调在参数变化之前，出处第 3096-3101 行。

树形过滤有个两难，孩子命中了，父没命中，孩子跟着父一起消失。recursiveFilteringEnabled 就是解这个的，孩子命中时父链一路保到根，裁决逻辑咱们在 filterAcceptsRowInternal 里读到，出处第 399-414 行，属性默认关（第 211-214 行）。您把树撑开做搜索联想时记得开它，48 篇教的手工递归 setHidden 那套可以退休了。

排序这边代理照样接活。视图点表头，sortIndicatorChanged 调的是代理的 sort，实现出处第 2513-2522 行。代理按 lessThan 重排，默认拿 sortRole（DisplayRole）的数据交给 isVariantLessThan 比较，出处第 3209-3218 行，您要自定义比较就重写 lessThan。dynamicSortFilter 默认开（第 220-222 行），源数据一变代理自动重排重滤。您写的模型一行不用改，排序过滤全在中间层消化。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。QTreeView 与代理都属于现成组件，链接 Qt6::Widgets 即可，自定义模型在 Qt6::Core。

[Qt 文档 · QTreeView](https://doc.qt.io/qt-6/qtreeview.html) -- setRootIndex、setSortingEnabled 与 expandAll 的定义处

[Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html) -- 五个纯虚函数与 sort 的模型侧义务

[Qt 文档 · QSortFilterProxyModel](https://doc.qt.io/qt-6/qsortfilterproxymodel.html) -- setFilterRegularExpression、filterAcceptsRow 与 mapToSource

[Qt 文档 · QHeaderView](https://doc.qt.io/qt-6/qheaderview.html) -- 列宽策略，52 篇会展开讲

[Qt 文档 · QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html) -- 自定义绘制的基类

---

树形视图配自定义模型的路走通了。视图侧的机制咱们讲到此告一段落，下一站是二维表，[3.50 QTableWidget 进阶](50-qtablewidget)，QTableWidget 的壳与 QTreeWidget 同族，48 篇攒下的读壳经验正好复用。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/49-qtreeview-advanced/，可执行文件 49-qtreeview-advanced）。三层样例树是系统、网络、存储，点任意节点，状态栏沿 parent 链拼出完整路径（widget.cpp 第 163-180 行）。顺手做个实验，把 FullRowDelegate 换成默认委托，整行选中还在，对比一下两套视觉的差别。做完再给 TreeModel 的 data 加一种 UserRole，套一层 QSortFilterProxyModel 上去试试递归过滤，示例没做这一层，正好留给您练手。

完成标准照旧。五个纯虚函数为什么缺一不可、index 与 parent 怎么互逆，您说得出。点表头之后调用链落到谁的 sort，您对得上。recursiveFilteringEnabled 解决什么问题、代理索引怎么回源，您答得上。
