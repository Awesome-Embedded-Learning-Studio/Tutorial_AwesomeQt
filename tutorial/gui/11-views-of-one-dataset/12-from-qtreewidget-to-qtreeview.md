---
title: "从 QTreeWidget 到 QTreeView，按需展开很深的目录"
description: "亲手写一个按拍摄年份和月份分组的 PhotoTreeModel，年月照片三层懒加载，展开前后把节点数打印给您看。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 从 QTreeWidget 到 QTreeView，按需展开很深的目录

咱们相册想按拍摄时间摆成一棵树，年份底下是月份的层，月份底下是照片的层。要是拿 QTreeWidget 来做的话，六张照片全量建树要造出十五个 QTreeWidgetItem（三年加六个月加六张照片）存进它自带的模型里，照片的数据得复制一份塞进条目，上万张的相册就要造上万个条目了，数据的原件在 `photos_` 里，副本却留在了条目里，两份要靠您自己盯着同步。QTreeWidget 自己的文档把它定位成方便用的场合，数据要跟显示分开的话，官方推荐的路子是 QTreeView 配自己的模型。这一篇咱们照官方推荐的路子来走，写一个按年份和月份分组的 PhotoTreeModel，月和照片两层是懒加载的，数据只生成到您展开的那一层。您读完这一篇，手里有一个三层懒加载的树模型，展开前后咱们各数一遍节点，省下了什么咱们算得清清楚楚。本篇的输出出自笔者在 Qt 6.12.0（Linux）上编译运行的工程，懒加载的行为笔者另在 Qt 6.9.1 的源码 `qtbase/src/widgets/itemviews/qtreeview.cpp` 里核对过。

## 树模型的骨架，四件套加一个节点

树模型跟表格模型的差别，全都在父索引上的，表格的 rowCount 对所有父索引答零，树的每一层都要能报出自己有几个孩子。咱们给 PhotoTreeModel 用一个内部节点类搭骨架，年担当的是骨架，月和照片挂在它的底下：

```cpp
/// 树里的一个节点：年份、月份或照片。
struct Node {
    enum Kind { Year, Month, Photo };
    Kind kind = Year;
    QString label;          ///< 显示的文字。
    int photo_row = -1;     ///< 照片节点记录它在 photos_ 里的下标。
    Node* parent = nullptr;
    QVector<Node*> children;
    bool fetched = false;   ///< 月和照片两层是否已经生成过。
};
```

照片节点存的是 `photos_` 里的下标而已，没有照片的副本，这是咱们选 QTreeView 路线的全部意义所在，数据原封不动地留在 `photos_` 里，树只负责记一条到每张照片的路。`index()` 和 `parent()` 是一对互逆的换算，`index(row, column, parent)` 帮咱们从父索引找到孩子，`parent(child)` 往回找孩子的爸爸，回程的要紧处是算出父节点在它自己父亲的孩子表里的位置，那个位置就是父索引的行号：

```cpp
QModelIndex PhotoTreeModel::parent(const QModelIndex& child) const
{
    const Node* node = nodeForIndex(child);
    if (node == nullptr || node->parent == nullptr)
        return QModelIndex();
    const Node* parent_node = node->parent;
    // 父节点在自己父亲的孩子列表里的位置，就是父索引的行号。
    const QVector<Node*>& siblings = parent_node->parent
        ? parent_node->parent->children
        : year_nodes_;
    const int row = siblings.indexOf(parent_node);
    return row < 0 ? QModelIndex()
                   : createIndex(row, 0, const_cast<Node*>(parent_node));
}
```

`createIndex()` 的第三个参数塞的是节点指针，咱们在 `nodeForIndex()` 里把它取回来的，索引到节点的往返就通了。年份这一级咱们在构造函数里就建好了，因为它担当的是骨架，所以视图一上来就要报得出有哪几年。

## 懒加载的两道机关

月和照片这两层要是也建在了构造函数里，懒加载就白设计的，所以咱们把它们的出生搬到了取数的机关里。机关有两道的，`hasChildren()` 负责让视图把展开的箭头画出来，您点箭头的时候，`canFetchMore()` 加上 `fetchMore()` 负责把孩子们生出来：

```cpp
bool PhotoTreeModel::hasChildren(const QModelIndex& parent) const
{
    // 照片是叶子，年月两层还没取数也知道下面有东西，箭头要画出来。
    const Node* node = parent.isValid() ? nodeForIndex(parent) : nullptr;
    return node == nullptr || node->kind != Node::Photo;
}

bool PhotoTreeModel::canFetchMore(const QModelIndex& parent) const
{
    const Node* node = parent.isValid() ? nodeForIndex(parent) : nullptr;
    if (node == nullptr || node->kind == Node::Photo)
        return false;
    return !node->fetched;
}
```

`hasChildren()` 要是按默认实现走的话，它就拿 rowCount 来回答咱们，没取数的年下面是零个孩子的，箭头就不画了，用户根本没有地方点的，所以这一道必须重写。`fetchMore()` 里生成月份或者照片的时候，beginInsertRows 和 endInsertRows 的成对纪律跟上一篇讲的一样，区间写在 begin 的参数里，end 之后视图才来向咱们要数据。视图这边是自动的，用户点开一个节点的时候，视图就会去调 `canFetchMore()` 的，答是的话接着调 `fetchMore()`，咱们在 6.9.1 的 `qtreeview.cpp` 第 3162 行附近读到了这段调用。有一处例外要交代给您，`expandAll()` 是个偷懒的批量动作，官方文档在它的说明里写明它不会去取数，懒加载的模型配它就只展开已经生成的部分，您的代码要么逐级调 `expand()`，要么自己把 `fetchMore()` 调一轮。

## 展开前后，数一遍节点

实验的数法是递归地问 rowCount，咱们一层一层往下数，只数模型里现成的节点的，不碰取数的机关：

```text
展开前，现成的节点数：3
展开 2021 以后，节点数：5
展开 6 月以后，节点数：6
2021 年下有 2 个月，6 月下有 1 张照片
```

咱们用的样例是六张照片，跨的是 2021 到 2023 三个年份，您用别的样例数字自然另算。

您看打印里的节奏，就能看出懒加载省在哪儿了。这个开头的数字是 3，屏幕上只有年份的骨架。咱们展开了 2021 这一年之后，节点数走到了 5，多出来的两个是 6 月和 8 月，照片的那一层还睡着。再展开 6 月的时候，照片这才生成了，节点数走到了 6，2021 年 6 月底下站着的就只有海边日出了。同样的树要是拿 QTreeWidget 来做，您一开始就得把十五个条目全造出来，懒加载的版本把造条目的工夫推迟到了用户真展开的时刻，树越大就省得越多了，几万张照片的相册里，没被展开的月份连一个节点都不占。这一篇的树模型在结构上是完整的，不过它没进过测试的关口，索引的换算写错一行，毛病就得等用户在界面上才看得出来了，下一篇咱们把模型测试配起来，树模型也在被测的名单里。

> 配图待制作：咱们这棵年份月份照片树懒加载的展开示意（对照：展开前后模型里现成节点数的变化）

## 官方文档参考

- [Qt 文档 · QTreeWidget](https://doc.qt.io/qt-6/qtreewidget.html)：方便类与自带模型的定位，笔者打开核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QTreeView](https://doc.qt.io/qt-6/qtreeview.html)：`expandAll()` 不取数的说明与展开信号。
- [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)：`hasChildren()`、`canFetchMore()`、`fetchMore()` 的约定与模型子类化的注意事项。
- [增删行或批量刷新后，怎样保留用户的选区](/gui/11-views-of-one-dataset/09-keep-selection-after-changes)：beginInsertRows 和 endInsertRows 的成对纪律，`fetchMore()` 里同样要守。
