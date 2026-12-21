---
title: "QTreeView 速查"
description: "QTreeView 怎么挂模型、怎么配 QFileSystemModel 做文件树、怎么控制展开和排序，笔者按用法逐个讲。"
classes:
  - QTreeView
  - QStandardItemModel
  - QFileSystemModel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTreeView 速查

QTreeView 是 Model/View 架构里的树形视图，您给它挂一个模型，它就照模型把树画了出来。笔者在本页按用法把它的 API 讲一遍，开头是创建和模型的挂法，往后的顺序是文件树、显示根、展开和排序。它的表现为什么会这样，笔者都放在手册页里，本页您只看怎么用。

## 创建，挂一个 QStandardItemModel

创建视图和模型您各写一行，节点用 QStandardItem 一个一个地搭，搭好了 `setModel()` 挂上去：

```cpp
#include <QTreeView>
#include <QStandardItemModel>

auto *model = new QStandardItemModel(this);
model->setHorizontalHeaderLabels({"名称", "描述"});
auto *src = new QStandardItem("src");
src->appendRow({new QStandardItem("main.cpp"),
                new QStandardItem("C++ 源文件")});
model->appendRow(src);
auto *tree = new QTreeView(this);
tree->setModel(model);
tree->expandAll();
```

多列树的一行用 `appendRow({第一列, 第二列})` 一次传齐。您要分两步写的话，`appendRow(item)` 只把您的 item 放进第 0 列，其余的列要 `setChild(行号, 列号, item)` 来补。节点上的文字、图标和复选框都是 QStandardItem 的属性，您用 `setText()` 设文字、`setIcon()` 挂图标、`setCheckable(true)` 开复选框、`setEditable(true)` 开编辑。

## 文件树：挂 QFileSystemModel

您想做文件浏览器的话，模型都不用咱们自己搭，QFileSystemModel 把文件系统直接读进来给您：

```cpp
#include <QFileSystemModel>

auto *fsModel = new QFileSystemModel(this);
fsModel->setRootPath(QDir::homePath());
tree->setModel(fsModel);
tree->setColumnHidden(1, true);  // 大小
tree->setColumnHidden(2, true);  // 类型
tree->setColumnHidden(3, true);  // 修改日期
```

模型默认给的是四列，文件名之外您不要的就 `setColumnHidden()` 隐藏。过滤用 `setFilter(QDir::AllDirs | QDir::Files | QDir::NoDotAndDotDot)` 控制条目的类型，`setNameFilters({"*.cpp", "*.h"})` 只留匹配的文件名，配 `setNameFilterDisables(false)` 让不匹配的直接隐藏。您点了一个节点，`fsModel->filePath(index)` 给回完整的路径，还有 `fileName()` 和 `fileInfo()` 都能用的。

## 只显示某个子树：setRootIndex

视图默认画的是模型的全部顶层节点，文件树会从系统的根目录一路列下来。您把显示根指到某个目录，界面上就只剩它的内容：

```cpp
QModelIndex root = fsModel->index(QDir::homePath());
if (root.isValid()) {
    tree->setRootIndex(root);
}
```

`index(路径)` 把路径换成对应的一个索引，路径不存在时它给回无效的索引，所以咱们挂之前查一下 `isValid()`。它对 QStandardItemModel 的树同样有效，您指到某个子节点，视图就只画那棵子树了。

## 展开、折叠和信号

展开控制常用的有四个，您按需要挑：

```cpp
tree->expand(index);         // 展开一个节点
tree->collapse(index);       // 折叠一个节点
tree->expandAll();           // 展开整棵树
tree->expandToDepth(1);      // 展开到第几层
```

大树用 `expandAll()` 您要掂量，它一口气铺开全部的层级。懒加载的模型在数据没到的时候，它展开的是空树，`expandToDepth()` 或单个的 `expand()` 都更稳。`isExpanded(index)` 查的是节点当前展没展开。节点展开和折叠的时候，模型分别发出了 `expanded(index)` 和 `collapsed(index)`，您连上它们就能记录和恢复展开的状态。搜索定位您用 `scrollTo(index, QAbstractItemView::PositionAtCenter)` 滚过去，当前的项就交给 `setCurrentIndex(index)` 了。

## 排序：setSortingEnabled 和 sortByColumn

您开了排序，用户点列头模型就收到 sort 的调用，QStandardItemModel 自带的排序直接就能用：

```cpp
tree->setSortingEnabled(true);
tree->sortByColumn(0, Qt::AscendingOrder);
```

您自己写的模型要重写 `sort()` 再开这个开关，不重写的话点了列头是没有反应的。排序开关您要在 `setModel()` 之后开，表头才能接到要连的信号。您不想动模型就排的话，接一个 QSortFilterProxyModel 在中间的一层，视图挂的是代理。

## 另见

- [手册：QTreeView](/beginner/03-qtwidgets/49-qtreeview)，第二列为什么靠 setChild、setRootPath 和 setRootIndex 各管哪头、sort 默认实现为什么什么都不做。
- [手册：QTreeWidget](/beginner/03-qtwidgets/48-qtreewidget)，内置模型的便捷树。
- [文档：QTreeView（Qt 6）](https://doc.qt.io/qt-6/qtreeview.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)，[QFileSystemModel](https://doc.qt.io/qt-6/qfilesystemmodel.html)。
