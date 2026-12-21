---
title: "Model/View 架构：预置模型、角色和增删改"
description: "这一页讲 QStringListModel 和 QStandardItemModel 怎么配视图用，编辑怎么写回模型，insertRow 之后为什么是空行，QStandardItem 的所有权归谁，排序时数字和字符串为什么走出两种结果。行为对照 Qt 6.9.1 源码。"
classes:
  - QStringListModel
  - QStandardItemModel
  - QListView
  - QTableView
  - QSortFilterProxyModel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# Model/View 架构：预置模型、角色和增删改

Model/View 架构把数据和显示分成了两层，模型（Model）管的是您的数据，视图（View）管的是怎么把它画出来的，您的代码跟数据说话走的也是同一层接口。数据小、界面又固定的场合，您用 QListWidget 这类控件就够了，它把两层捏在了一起。

咱们从最短的一份配置开始，三行就把一列字符串摆进了列表：

```cpp
#include <QStringListModel>
#include <QListView>

auto *model = new QStringListModel({"苹果", "香蕉", "橘子"}, this);
auto *view = new QListView(this);
view->setModel(model);
```

## 双击进不了编辑，是触发方式没开

您把配置跑起来，双击条目却什么反应都没有。视图出厂的编辑触发方式是 `DoubleClicked | EditKeyPressed`（`qabstractitemview.cpp:62`），列表控件自己把编辑的入口关了。

想让它能编辑的话，您把触发方式再设一遍：

```cpp
view->setEditTriggers(QAbstractItemView::DoubleClicked
                      | QAbstractItemView::EditKeyPressed);
```

您设完了触发方式，双击了条目或者按下了 F2，编辑框就打开了。等您敲完回车，视图调模型的 `setData()` 把新值写了回去，`QStringListModel::setData()` 改的是它内部的字符串列表（`qstringlistmodel.cpp:185–203`），写回成功了它还发出 `dataChanged`，界面也就跟着刷新了。

## insertRow 开出来的行是空的

您想给列表加一个条目，代码写成了 `insertRow(rowCount())`，跑出来列表末尾多了一个空白行，看着像是出了毛病，其实它本来就什么都没有。

咱们点开 `QStringListModel::insertRows()` 的实现，它做的事只有一件，往内部的列表里塞进 `QString()`，塞的就是空字符串（`qstringlistmodel.cpp:221–232`）：

```cpp
beginInsertRows(QModelIndex(), row, row + count - 1);

for (int r = 0; r < count; ++r)
    lst.insert(row, QString());

endInsertRows();
```

它不会替您填占位文本的，空间开好了内容还是空的。所以您插了行要补一步，拿新行的索引调 `setData()`，初始值就有了。

删行就没有这些麻烦了，您把行号传给 `removeRow()` 就行，视图的刷新由模型的通知接管，您不用再做什么。

## setItem 之后，QStandardItem 归模型管

您给 QStandardItemModel 填数据，代码多半写成了 `setItem(row, col, new QStandardItem("张三"))`，new 出来的 item 要不要您 delete，新手最容易含糊的就是这里。

答案是不用的。咱们跟着 `QStandardItemModel::setItem()` 走，它把 item 交给了根项，调的是 `setChild(row, column, item, true)`（`qstandarditemmodel.cpp:2379–2383`），后者再把它的父亲和模型一起设好（`qstandarditemmodel.cpp:101–107`）。QStandardItem 的释放跟着父亲走，item 进了模型的家，它的生死就归模型接手了。同类条目重复插进去的话它也不收，它给一条警告就返回了。

您要是用 `takeItem()` 或 `takeRow()` 把条目从模型里取了出来，所有权就回到了您手上，不用了要自己 delete，这跟 `setItem()` 的方向正好是相反的。

## data() 的 role：同一个格子被问很多遍

视图画一个格子的时候，不是只问一次数据的，它带着不同的角色（role）来问了很多遍，`Qt::DisplayRole` 问的是显示文本，`Qt::EditRole` 问的是编辑用的值，`Qt::DecorationRole` 问的是图标，`Qt::ToolTipRole` 问的是悬停提示。咱们自己写模型的 `data()` 时要按角色分发，教材的《一条记录怎样提供文字、图标和排序值：数据角色与 QVariant》里有完整的写法，您可以照着过一遍。

便利类把这件事替您办了，不过它内部有一处对不上直觉的行为值得您知道。`QStandardItem::data()` 收到 `Qt::EditRole` 的时候，把它当成了 `Qt::DisplayRole` 来查（`qstandarditemmodel.cpp:943–951`）：

```cpp
QVariant QStandardItem::data(int role) const
{
    Q_D(const QStandardItem);
    const int r = (role == Qt::EditRole) ? Qt::DisplayRole : role;
    for (const auto &value : d->values) {
        if (value.role == r)
            return value.value;
    }
    return QVariant();
}
```

这段实现告诉咱们，QStandardItem 的编辑框拿到的初始值，跟格子显示的文本走的是同一份数据。您想给一个格子配“显示带单位、编辑只有数”的两套值，这个类是做不到的，您得换自定义模型。

## 排序时数字和字符串走出两种结果

您给视图开了 `setSortingEnabled(true)`，或者给 QSortFilterProxyModel 设了排序列，比较的活落在哪一层，决定了两位数排出来对不对。

咱们看 QSortFilterProxyModel 的 `lessThan()`，它取两个格子的值，交给的是 `QAbstractItemModelPrivate::isVariantLessThan()`（`qsortfilterproxymodel.cpp:3209–3215`）。后者按 QVariant 的类型分岔，整数走的是数值比较，字符串走的是字典序（`qabstractitemmodel.cpp:759–773`）：

```cpp
switch (left.userType()) {
case QMetaType::Int:
    return left.toInt() < right.toInt();
```

所以您的 `data()` 在数值列返回 int，排序就是对的。返回的是拼好百分号的 QString，排序就按字符串走了，“10”就排在了“2”的前面。还有一层要您留意，代理默认取的是显示角色的值，您在显示里做了美化，排序吃的也是美化后的文本。数值列想排对的话，`data()` 的显示角色返回原始数值，单位这些装饰就归委托（Delegate）管了，教材的《从 QTableWidget 的单元格迁到自定义表格模型》里有完整的做法，您可以照它走。

## 跑一跑配套的工程

咱们要跑的入门示例是一个学生成绩管理窗口，它分成了上下两块，上面是 QStandardItemModel 配的 QTableView，下面是 QStringListModel 配的 QListView，两边共用的是同一份姓名数据。

```bash
cmake -S src/examples/beginner/03-qtwidgets/03-model-view-beginner -B build/model-view-beginner
cmake --build build/model-view-beginner
./build/model-view-beginner/03-model-view-beginner
```

您启动窗口，表格和列表就都摆在窗口里了，上面的表格里有姓名和成绩列，下面的列表只有一列姓名。您在表格里双击单元格改个名字，下面的列表当场跟着变了。您在列表下方输入名字点添加，表格末尾多出了一行。您右键表格里的某一行，在菜单里选了删除，上下两边就一起少一行了。您改数据不用手动刷新界面，模型的信号把两个视图都带上了。

## 另见

- [速查：Model/View 架构](/cheatsheet/03-qtwidgets/03-model-view)，预置模型和视图常用函数的速查卡。
- [教程：一条记录怎样提供文字、图标和排序值：数据角色与 QVariant](/gui/11-views-of-one-dataset/04-roles-and-qvariant)，role 的完整清单和写法。
- [教程：从 QTableWidget 的单元格迁到自定义表格模型](/gui/11-views-of-one-dataset/06-from-qtablewidget-to-model)，自定义模型的入门路线。
- [文档：QStringListModel（Qt 6）](https://doc.qt.io/qt-6/qstringlistmodel.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)，[QListView](https://doc.qt.io/qt-6/qlistview.html)，[Model/View Programming](https://doc.qt.io/qt-6/model-view-programming.html)。
