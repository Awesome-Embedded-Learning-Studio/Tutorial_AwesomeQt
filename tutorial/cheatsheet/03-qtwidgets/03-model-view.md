---
title: "Model/View 架构 速查"
description: "QStringListModel 和 QStandardItemModel 怎么创建、怎么填数据、怎么开编辑、怎么取数写回，笔者按用法逐个讲。"
classes:
  - QStringListModel
  - QStandardItemModel
  - QListView
  - QTableView
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# Model/View 架构 速查

模型管的是数据，视图管的是显示，便利类替您把最常用的模型写好了。QStringListModel 管的是一列字符串，QStandardItemModel 管的是二维表格，本页讲的就是它们两个的用法。笔者在本页按用法讲它们的创建、填数、开编辑和取数写回，行为为什么会这样的问题都在手册页里，本页您只看怎么用。

## 一列字符串：QStringListModel 配 QListView

您要显示一组字符串的话，把数据在创建模型时就传了进去。之后一行 `setModel()` 把模型交给了视图：

```cpp
#include <QStringListModel>
#include <QListView>

auto *model = new QStringListModel({"苹果", "香蕉", "橘子"}, this);
auto *view = new QListView(this);
view->setModel(model);
```

`setStringList()` 整体替换的是模型里的数据，视图自动就刷新了。您要单独改一个条目的话，`setData(model->index(row), "新值")` 就够用了，改动量小的时候它比整体替换便宜。

## 二维表格：QStandardItemModel 配 QTableView

您建模型时给出行列数，数据用 `setItem()` 一格一格地放，表头您用 `setHorizontalHeaderLabels()` 一行设齐：

```cpp
#include <QStandardItemModel>
#include <QTableView>

auto *model = new QStandardItemModel(4, 3, this);
model->setHorizontalHeaderLabels({"姓名", "年龄", "成绩"});
model->setItem(0, 0, new QStandardItem("张三"));
auto *view = new QTableView(this);
view->setModel(model);
view->horizontalHeader()->setStretchLastSection(true);
```

`setItem()` 交进去的 QStandardItem 归的是模型管，您不用 delete。`setStretchLastSection(true)` 让最后一列撑满剩下的宽度，逐列均分的话就用 `setSectionResizeMode(i, QHeaderView::Stretch)`。

## 让格子可以编辑：setEditTriggers

视图出厂没给编辑的入口，您把触发方式设开，之后的编辑入口才是双击和 F2：

```cpp
view->setEditTriggers(QAbstractItemView::DoubleClicked
                      | QAbstractItemView::EditKeyPressed);
```

您设好了触发方式，等用户敲完了回车，新值就自动写回了模型，界面也跟着刷新了，您不用接任何的信号。

## 取数与写回：data() 和 setData()

您在程序里读写模型，走的是和视图同一条路，取数用的是 `data()`，写回用的是 `setData()`：

```cpp
QString name = model->data(model->index(0, 0)).toString();
model->setData(model->index(0, 0), "李四");
```

您调 `data()` 的时候，它的第二个参数是角色，`Qt::DisplayRole` 拿的是显示文本，`Qt::EditRole` 拿的是编辑值，`Qt::ToolTipRole` 拿的是悬停提示，缺省用的是显示角色。`setData()` 写成功了返回 true，视图的通知也一并发出去了，改便利类的数据就用不到别的函数。

## 另见

- [手册：Model/View 架构](/beginner/03-qtwidgets/03-model-view)，insertRow 之后的空行、QStandardItem 的所有权和排序的类型分岔。
- [文档：QStringListModel（Qt 6）](https://doc.qt.io/qt-6/qstringlistmodel.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)。
