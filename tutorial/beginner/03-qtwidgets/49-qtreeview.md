---
title: "QTreeView：挂模型、显示根和展开"
description: "多列树的第二列为什么要拿 setChild 设，setRootPath 和 setRootIndex 各管哪一头，点列头排序没反应卡在模型的 sort，expandAll 一口气铺开整棵树的代价。行为对照 Qt 6.9.1 源码。"
classes:
  - QTreeView
  - QStandardItemModel
  - QFileSystemModel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTreeView：挂模型、显示根和展开

QTreeView 是 Model/View 架构里的树形视图，它自己不存任何的数据，内容全靠挂上去的模型提供。QTreeWidget 内置了模型，咱们摆一棵简单的树拿它就够了。数据要在几个视图之间共享的话，或者要把文件系统和您自己的数据源接进来的时候，咱们就换成 QTreeView 配模型。

创建它您只要十行以内的代码，照着摆就能得到一棵两层的树：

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
```

## 多列树里，第二列的格子要拿 setChild 设

您照 QTreeWidget 的习惯，给一个 item 调了 `appendRow()` 就指望两列都有字，跑起来之后界面上只有第 0 列的字。QStandardItemModel 里每个格子是一个独立的 QStandardItem，`appendRow(item)` 把您传的那个放进第 0 列，其余列它不替您填（`qstandarditemmodel.cpp:1668` 的文档写明了这一组重载的分工），咱们要单独调 `setChild(行号, 列号, item)` 补上：

```cpp
src->appendRow(new QStandardItem("main.cpp"));        // 第 0 行第 0 列
src->setChild(0, 1, new QStandardItem("C++ 源文件")); // 补第 1 列
```

行号是追加之后该行在父节点里的位置，连续 `appendRow()` 的时候，行号就是刚数出来的 `parent->rowCount() - 1`。咱们不想手工算行号的话，就用一行一组的重载，`appendRow({第一列, 第二列})`，咱们创建示例里用的就是它，格子就不容易错位了。单列的树没有这些讲究，`appendRow()` 一路用到底就够了。

## setRootPath 定的是监控范围，setRootIndex 定的才是显示根

您给 QFileSystemModel 调了 `setRootPath(QDir::homePath())`，树上却从文件系统的根目录开始画，从 / 开始的条目全列了出来。两头的事各管各的，您要是把它们混成了一头，就出刚才的效果了。

`setRootPath()` 告诉的是模型从哪开始收信息。它把路径交给后台的线程 QFileInfoGatherer，那个线程是 QThread 的子类，构造里就把自己跑了起来（`qfileinfogatherer.cpp:50–54`），目录的内容由它在后台慢慢地读，读完了模型转手发出 `directoryLoaded` 信号（`qfilesystemmodel.cpp:2148–2149`）。咱们看到的画面画到哪是另一头的事，归另一头的 `setRootIndex()` 管，它把表头的根索引同步过去，再交给基类记下了（`qtreeview.cpp:225–231`），视图从此只画这个索引之下的子树。所以主目录的文件浏览器两句要一起写：

```cpp
m_fsModel->setRootPath(QDir::homePath());
tree->setRootIndex(m_fsModel->index(QDir::homePath()));
```

路径写错了的话，`index()` 给回的索引对不上任何条目，挂上去树就是空的。`setRootPath()` 遇到不存在的路径不报错，返回的是原根路径的索引（`qfilesystemmodel.cpp:1519–1522`）。咱们设完查一下 `index.isValid()` 再挂，就不会对着空气找问题了。

## 点了列头没排序，卡在模型的 sort 什么都没做

您在自己写的模型上开了 `setSortingEnabled(true)`，表头亮出了排序指示，列头也能点了（`qtreeview.cpp:827–843`），点了之后树却纹丝不动。调用链其实只有一句，视图把列号和顺序原样交给了 `model->sort()`（`qtreeview.cpp:4062–4065`）。而 QAbstractItemModel::sort 的默认实现就一条注释 do nothing（`qabstractitemmodel.cpp:2472–2477`），您的模型不重写它，点了列头什么都不会发生，它是五个纯虚函数之外最容易漏掉的义务。

现成的 QStandardItemModel 自己实现了 sort（`qstandarditemmodel.cpp:3098`），按列上的文字排，开箱就能用了。程序化排序咱们走 `sortByColumn()`（`qtreeview.cpp:2662–2673`），没开排序或同列同序的时候它直接调 `model->sort()`，其余的情况等表头信号分发。您不想动模型就排的话，就把 QSortFilterProxyModel 接在中间的一层，视图挂的是代理，排序和过滤都在代理那层消化了。

## expandAll 一口气铺开整棵树

`expandAll()` 的实现很短，清空视图的条目表再递归布局整棵树（`qtreeview.cpp:2731–2740`），Qt 的文档里带着一句警告，项数多的时候它要花不少时间。挂在 QFileSystemModel 上的树更要当心，目录的内容还在后台线程里读着，您调了 `setRootPath()` 就立刻 `expandAll()`，数据还没到齐的时候，铺开的就是一棵空树。咱们等 `directoryLoaded` 到了再展，或者只要前几层的话，咱们就换 `expandToDepth(1)`（`qtreeview.cpp:2819`）。

`expand(index)` 只铺您指定的那个节点，孩子下面的孩子它就不管了，节点标了 `Qt::ItemNeverHasChildren` 的时候它直接返回（`qtreeview.cpp:724–725`），懒加载的模型靠这个标记挡住不必要的查询。行数上万的大树，您把 `uniformRowHeights` 设成了 true，视图就按第一行的高度统一算，省掉了逐行量尺寸的功夫（`qtreeview.cpp:395–410`）。

## 整行选中是树的出厂设置

QAbstractItemView 的出厂值是 SelectItems，点了哪个格子就选哪个格子，QTreeView 在构造里把它改成了 SelectRows，选择模式也同时定成了 SingleSelection（`qtreeview.cpp:3108–3109`），咱们什么都不用设，树默认整行就选中了。表头也被调过了，列头您可以拖住换位，末列自动吃掉剩余的宽度（`qtreeview.cpp:3112–3116`）。您要格子级选中的话，`setSelectionBehavior(SelectItems)` 一句就退回去了。

## 跑一跑配套的工程

```bash
cmake -S src/examples/beginner/03-qtwidgets/49-qtreeview-beginner -B build/qtreeview-beginner
cmake --build build/qtreeview-beginner
./build/qtreeview-beginner/49-qtreeview-beginner
```

您打开它，看到的是一个文件浏览器窗口。左边的主目录文件树只留了文件名一列，顶上的输入框填好路径按回车，或者您点跳转按钮，显示根就切了过去，路径不存在的时候状态栏会提示。您点一个条目，右边的面板列出名称、路径、类型和修改时间，文件另带大小和后缀的信息，数字随您机器上的文件而定。底下的四个按钮分别展开全部、折叠全部、展开选中和折叠选中，展开或折叠的时候，状态栏记下该节点的名字。

## 另见

- [速查：QTreeView](/cheatsheet/03-qtwidgets/49-qtreeview)，创建、文件树、展开和排序的速查卡。
- [手册：QTreeWidget](/beginner/03-qtwidgets/48-qtreewidget)，内置模型的便捷树。
- [手册：QAbstractItemView 基类](/beginner/03-qtwidgets/15-qabstractitemview-base)，选择模型和按需加载。
- [手册：QHeaderView](/beginner/03-qtwidgets/52-qheaderview)，表头控件的列宽与状态。
- [教程：从 QTreeWidget 到 QTreeView，按需展开很深的目录](/gui/11-views-of-one-dataset/12-from-qtreewidget-to-qtreeview)，自写模型配懒加载的完整例子。
- [教程：用模型测试检查空表、越界索引和连续删除](/gui/11-views-of-one-dataset/14-model-tests)，给自写模型加的检查。
- [文档：QTreeView（Qt 6）](https://doc.qt.io/qt-6/qtreeview.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)，[QFileSystemModel](https://doc.qt.io/qt-6/qfilesystemmodel.html)，[QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)。
