---
title: "QAbstractItemView 速查"
description: "模型绑定、选择模式和选中项获取怎么写，给某列换编辑器、配拖拽排序、做按需加载各用哪些接口，笔者按用法逐个讲。"
classes:
  - QAbstractItemView
  - QItemSelectionModel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QAbstractItemView 速查

QAbstractItemView 是列表、表格、树共同的基类，您在 QListView、QTableView、QTreeView 身上调的本页接口，出处都在它的身上。笔者按用法把 API 讲一遍，行为为什么会这样、哪一步会出事，笔者都放在手册页里了，本页您只看怎么用。

## 创建，连同模型绑定

```cpp
#include <QTableView>
#include <QStandardItemModel>

auto *model = new QStandardItemModel(this);
model->appendRow({new QStandardItem("张三"), new QStandardItem("25")});

auto *tableView = new QTableView(this);
tableView->setModel(model);
```

`setModel()` 把数据接给了视图，视图随后自己连模型的变更信号，模型改了界面就跟着动。它每次调用都会新建一个 QItemSelectionModel 顶掉旧的（`qabstractitemview.cpp:759–763`），所以您连接选择模型信号的代码要写在它的后面。

## 选择模式和选择行为

```cpp
tableView->setSelectionMode(QAbstractItemView::ExtendedSelection); // 默认值
tableView->setSelectionBehavior(QAbstractItemView::SelectRows);    // 按行选
```

您用 `setSelectionMode()` 定的是用户能选多少，`SingleSelection` 对应的是单选，`MultiSelection` 点一下切换一项的选中状态，`ExtendedSelection` 是默认的值（`qabstractitemview.cpp:50`），Ctrl 加点、Shift 连选都是它支持的，`NoSelection` 对应的是不允许选。您用 `setSelectionBehavior()` 定的是表格里选中的粒度，`SelectRows` 选中的是整行，`SelectItems` 选中的是单元格，`SelectColumns` 选中的是整列，展示记录的表格一般选的就是整行。

## 拿焦点项和选中项

```cpp
QModelIndex cur = tableView->currentIndex();          // 键盘停在哪一格
QModelIndexList sel = tableView->selectionModel()->selectedIndexes();
QModelIndexList rows = tableView->selectionModel()->selectedRows(0); // 每行一列
```

您调 `currentIndex()` 拿到的是焦点项，多选的时候它只是其中的一个格子，方向键移动的也是它。您调 `selectedIndexes()` 拿到的是全部选中格，同一行的几个格子都选中了它会都给您的，按行处理的时候 `selectedRows(0)` 用着更省事。选择模型的信号也是常用的，`currentChanged` 报的是焦点换了格，`selectionChanged` 报的是选中集合变了。

## 共享选择模型

```cpp
listView->setModel(model);
tableView->setModel(model);
auto *shared = new QItemSelectionModel(model, this);
listView->setSelectionModel(shared);
tableView->setSelectionModel(shared);
```

您让两个视图都绑同一个模型，之后您再给它们传同一个 QItemSelectionModel，一个视图里选中的，另一个就跟着高亮了。传入的选择模型必须工作在视图绑定的那个模型上，归属对不上的时候调用是被拒绝的，并且还会发出一条警告的（`qabstractitemview.cpp:796–801`）。

## 给某列换编辑器

```cpp
class DateDelegate : public QStyledItemDelegate {
public:
    using QStyledItemDelegate::QStyledItemDelegate;
    QWidget *createEditor(QWidget *parent, const QStyleOptionViewItem &,
                          const QModelIndex &) const override {
        auto *ed = new QDateEdit(parent);
        ed->setCalendarPopup(true);
        return ed;
    }
};

tableView->setItemDelegateForColumn(3, new DateDelegate(this));
```

某一列的委托您用 `setItemDelegateForColumn()` 换，某一行的用 `setItemDelegateForRow()`，整个视图一起换的时候才是 `setItemDelegate()`。您只重写 `createEditor()` 的话，值的进出走的还是默认的逻辑，想让日期编辑器弹出日历的话，您就在编辑器上调 `setCalendarPopup(true)`。

## 拖拽排序的属性

```cpp
listView->setDragDropMode(QAbstractItemView::InternalMove);
listView->setDropIndicatorShown(true);
```

`InternalMove` 模式下视图自己把 `setDragEnabled(true)` 和 `setAcceptDrops(true)` 都带开了（`qabstractitemview.cpp:1531–1534`），落地动作固定成了 `Qt::MoveAction`。`DragDrop` 模式下才用得上 `setDefaultDropAction()` 的，您给它传 `Qt::CopyAction` 就是复制过去了。数据搬运靠的是模型的 `mimeData()` 和 `dropMimeData()`，QStandardItemModel 自带它们的实现，自定义的模型要自己实现这些方法。

## 按需加载的模型接口

```cpp
bool VirtualLogModel::canFetchMore(const QModelIndex &) const {
    return m_loaded < m_total;
}

void VirtualLogModel::fetchMore(const QModelIndex &) override {
    int toFetch = qMin(50, m_total - m_loaded);
    beginInsertRows({}, m_loaded, m_loaded + toFetch - 1);
    m_loaded += toFetch;
    endInsertRows();
}
```

模型的 `rowCount()` 只报已加载的行数的，`canFetchMore()` 回答的是还有没有下一批，`fetchMore()` 补一批的时候用 `beginInsertRows()` 和 `endInsertRows()` 包住。您把滚动条拖到了底，视图调的就是上述的两个接口（`qabstractitemview.cpp:2880–2881`），常驻控件的列表和日志面板都靠它撑住大模型的。

| 接口 | 干什么 |
| --- | --- |
| `setModel()` | 绑定数据模型 |
| `setSelectionMode()` | 定用户能选多少 |
| `setSelectionBehavior()` | 定表格选中的粒度 |
| `currentIndex()` | 取焦点项 |
| `selectedIndexes()` / `selectedRows()` | 取全部选中格 / 每行一列 |
| `setSelectionModel()` | 换成共享的选择模型 |
| `setItemDelegateForColumn()` | 给某列配编辑器 |
| `setDragDropMode()` | 定拖拽方向 |
| `openPersistentEditor()` | 让编辑器常驻某个格子 |

## 另见

- [手册：QAbstractItemView](/beginner/03-qtwidgets/15-qabstractitemview-base)，selectionModel 为什么会换新人、InternalMove 替您打开了哪些开关、行删掉时编辑器怎么清理。
- [文档：QAbstractItemView（Qt 6）](https://doc.qt.io/qt-6/qabstractitemview.html)，[QItemSelectionModel](https://doc.qt.io/qt-6/qitemselectionmodel.html)。
