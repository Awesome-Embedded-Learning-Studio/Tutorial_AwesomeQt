---
title: "QAbstractItemView：选择模型、拖拽排序和按需加载"
description: "setModel 为什么会让 selectionModel 变成别人，两个视图怎么共享一份选中状态，InternalMove 替您打开了哪些开关，滚到底部时加载下一批数据是谁在触发。行为对照 Qt 6.9.1 源码。"
classes:
  - QAbstractItemView
  - QItemSelectionModel
  - QStyledItemDelegate
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QAbstractItemView：选择模型、拖拽排序和按需加载

QListView、QTableView、QTreeView 都是它的子类，选中状态、模型绑定和编辑器的开关这三件事都由 QAbstractItemView 统一管理，您在哪个子类身上都能调到本页的接口。数据的画法归 QStyledItemDelegate 管，滚动的骨架归它的父类 QAbstractScrollArea 管，咱们在本页只碰视图自己的一层。

咱们要摆出一个能用的视图，常见的起点是给它配好模型，再把交互的属性一并配齐：

```cpp
auto *model = new QStandardItemModel(this);
model->appendRow({new QStandardItem("张三"), new QStandardItem("25")});

auto *tableView = new QTableView(this);
tableView->setModel(model);
tableView->setSelectionBehavior(QAbstractItemView::SelectRows);
tableView->setSelectionMode(QAbstractItemView::ExtendedSelection);
connect(tableView->selectionModel(), &QItemSelectionModel::currentChanged,
        this, &MainWindow::onCurrentChanged);
```

## setModel 之后，selectionModel 已经换了新人

您在构造函数里把 `selectionModel()` 返回的指针存了下来，后来您为了换数据又调了一次 `setModel()`，您再发信号过去的时候，那边什么反应都没有了。指针还是原来的指针，干活的已经是别人了，这就是很多人在这里愣住的地方。

`setModel()` 每次都会造一个新的 QItemSelectionModel 交给视图（`qabstractitemview.cpp:759–763`），旧的选择模型被顶掉之后是不会自己删除的，写在该函数文档里的一句话提醒咱们，不再用的旧选择模型要由您自己 `deleteLater()`（`qabstractitemview.cpp:782–786`）。所以您在 `setModel()` 之前连接过的 `currentChanged`、保存过的指针，调用之后就全落在被顶掉的旧身上了，新的连接和指针都要在 `setModel()` 之后重新取。本页开头那段创建代码也是照该顺序写的，setModel 排在了 connect 的前面。

## 两个视图共享一个选择模型

您想让表格里选中的行在旁边的列表里也跟着高亮，咱们就给两个视图传同一个 QItemSelectionModel：

```cpp
auto *shared = new QItemSelectionModel(model, this);
listView->setSelectionModel(shared);
tableView->setSelectionModel(shared);
```

`setSelectionModel()` 对传入的对象有一个硬性的要求，它得工作在视图当前绑定的模型上，模型的归属对不上的时候函数是直接拒绝的，并且发出了警告之后才返回（`qabstractitemview.cpp:796–801`）。所以共享的顺序是定了的，您得让两个视图都调过 `setModel(model)`，之后您再传同一个选择模型进去，创建它的时候您把模型指针原样传进去。共享之后选中和焦点项就是同一份了，两个视图各自维护的只是滚动位置和列宽。

## 焦点项和选中项不是一回事

您把模式设成了 `MultiSelection`，用户点了三项的时候，您调 `currentIndex()` 拿到的只是最后一项，调 `selectedIndexes()` 才拿得到全部的三项。焦点项说的是键盘导航停在哪一格，选中项说的是哪些格子被划进了选中集合，两者平时贴在一起的，多选的时候就分开了。

拿数据的时候按您要的粒度选接口，单选场景您用 `currentIndex()`，批量处理您用 `selectionModel()->selectedIndexes()`，表格里按行处理时您用 `selectedRows(0)` 更省事，它每行只返回您指定的列，省去了合并同一行的格子的功夫。默认的选择模式是 `ExtendedSelection`（`qabstractitemview.cpp:50`），Ctrl 加点、Shift 连选都是它支持的，普通桌面应用的直觉就是它，您不改模式的时候连代码都不用写。

## 日期列要日历弹出，得给该列配委托

模型里的日期列，双击弹出的编辑器是一个不带日历的 QDateEdit，您想给用户一个日历选择器，您就得给该列换一个委托。默认的编辑器由一张登记表决定，QDate 类型的格子配的是 QDateEdit，QString 配的是 QLineEdit（`qitemeditorfactory.cpp:113–116`），弹不弹日历是登记表管不到的细节，所以 Qt 留了 `setItemDelegateForColumn()` 给您：

```cpp
class DateDelegate : public QStyledItemDelegate {
public:
    using QStyledItemDelegate::QStyledItemDelegate;
    QWidget *createEditor(QWidget *parent, const QStyleOptionViewItem &,
                          const QModelIndex &) const override {
        auto *ed = new QDateEdit(parent);
        ed->setCalendarPopup(true);           // 默认的那个没有这一句
        ed->setDisplayFormat("yyyy-MM-dd");
        return ed;
    }
};

tableView->setItemDelegateForColumn(3, new DateDelegate(this));
```

整列的委托您用 `setItemDelegateForColumn()` 换，单行的用 `setItemDelegateForRow()`，整个视图一起换的时候才是 `setItemDelegate()`。您只重写 `createEditor()` 的话，值的进出走的还是默认的那一套逻辑，多数的情况已经够用，要特殊格式的时候再补 `setEditorData()` 和 `setModelData()`。

## InternalMove 一设，两个开关它替您打开

列表拖拽排序的写法流传着好几个版本，有的四行，有的两行，咱们看源码里它是怎么替您收拾的。`setDragDropMode(InternalMove)` 一旦传了进去，函数把方向记下来的，顺手调用了 `setDragEnabled(true)` 和 `setAcceptDrops(true)`（`qabstractitemview.cpp:1531–1534`），所以显式的两行写出来是给自己和读代码的人看的，省掉它们也是能拖的。

```cpp
listView->setDragDropMode(QAbstractItemView::InternalMove);
listView->setDropIndicatorShown(true);   // 插入位置画一条指示线
```

有一处手工配反倒容易配错的地方，就出在 `dragDropMode()` 读取函数的身上。它不直接返回您存进去的值，推的时候按两个开关的组合重新算一遍，两个开关都开着但存的值又不是 `InternalMove` 的时候，推出来的就是 `DragDrop`（`qabstractitemview.cpp:1537–1559`），视图后续的分叉全部按推出来的算。`InternalMove` 下落地的动作也被定成了 `Qt::MoveAction`（`qabstractitemview.cpp:2180`），`setDefaultDropAction()` 在该模式下就没有用武之地了，它管的是 `DragDrop` 模式的默认动作。视图侧配的只是框架，数据怎么搬运也是模型的事，条目的拖出与放回用的都是模型的 `mimeData()` 和 `dropMimeData()`，QStandardItemModel 自带它们的实现，自定义的模型就得自己补。

## 滚到底部自动加载，两条路都通向 fetchMore

十万条日志装不进一个 QStandardItemModel 的时候，咱们就让模型的 `rowCount()` 只报已加载的行数，让 `canFetchMore()` 回答的是还有没有下一批，`fetchMore()` 负责的是补上一批，视图这边一行加载代码都不用您写，您把界面滚到底，它就自己去向模型要了。触发它的路是有两条的，垂直滚动条的值到了最大值的那一刻，`verticalScrollbarValueChanged` 直接调模型的 `fetchMore()`（`qabstractitemview.cpp:2877–2881`），另一条走的是定时器，`updateGeometries()` 每次都会启动一个零延迟的 `fetchMoreTimer`（`qabstractitemview.cpp:2866–2871`），到点之后它取最后一行的 `visualRect()`，矩形和视口相交的时候才真的加载（`qabstractitemview.cpp:4376–4391`），为的是不把用户看不见的行提前拉进内存。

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

您自己封一个“跳到第 N 行”的时候，有一条是要留意的，目标行还没加载出来的话 `scrollTo()` 是滚不过去的，模型里没有的行视图造不出它的矩形。跳转函数里您按批调 `fetchMore()` 补到目标行为止，最后再调 `scrollTo()` 就成了。

## 行删掉时，编辑器和焦点项跟着清理

列表里开着常驻编辑器的时候，您删了一行，担心的就是悬空的指针和错位的编辑器。`rowsAboutToBeRemoved()` 里视图把登记过的编辑器挨个查过去的，落在被删范围内的就地释放（`qabstractitemview.cpp:3566–3575`），没被删到的那些行不用您管，行号的偏移由视图自己处理。焦点项也有它的安排，单选模式下被删的正好是焦点项的时候，视图会把焦点挪到一个还活着的相邻条目上（`qabstractitemview.cpp:3503–3531`）。

所以您不持有编辑器的裸指针就不会出事，需要动它的时候通过委托去取。模型整体 reset 是更彻底的一档，视图的 `reset()` 会把编辑器清空，reset 过之后要由您对存活的行逐个 `openPersistentEditor()`。

## 跑一跑配套的工程

入门示例放在 `src/examples/beginner/03-qtwidgets/15-qabstractitemview-base-beginner` 目录下的，您按下面的两条命令构建和运行：

```bash
cmake -S src/examples/beginner/03-qtwidgets/15-qabstractitemview-base-beginner -B build/15-qabstractitemview-base-beginner
cmake --build build/15-qabstractitemview-base-beginner
./build/15-qabstractitemview-base-beginner/15-qabstractitemview-base-beginner
```

窗口里是一张姓名、年龄、城市、入职日期四列的表格，第 4 列配的就是上一节的日期委托，双击格子弹出的是带日历的日期选择器。右下角的三个单选按钮用来切换选择模式，您切到 SingleSelection 再去点第二行，第一行的选中就没了，切回 ExtendedSelection 过后您按住 Ctrl 能攒好几行，“显示选中项”按钮把选中的行列到下面的文本框里。您勾上“共享选择模型”的复选框，表格旁边就多出来一个列表了，两个视图绑的是同一个模型和同一个选择模型，您在表格里选一行，列表里对应的项跟着亮。

## 另见

- [速查：QAbstractItemView](/cheatsheet/03-qtwidgets/15-qabstractitemview-base)，选择模式、选中项获取和委托设置的速查卡。
- [手册：QAbstractScrollArea 基类](/beginner/03-qtwidgets/14-qabstractscrollarea-base)，视图滚动的骨架和视口坐标系。
- [教程：选中的是哪条记录：QAbstractItemView 与共享选择模型](/gui/11-views-of-one-dataset/07-shared-selection-model)，共享选择模型在真实界面里的用法。
- [教程：让 QListView 和 QTableView 显示同一批照片](/gui/11-views-of-one-dataset/05-two-views-one-model)，两个视图绑同一个模型的完整例子。
- [文档：QAbstractItemView（Qt 6）](https://doc.qt.io/qt-6/qabstractitemview.html)，[QItemSelectionModel](https://doc.qt.io/qt-6/qitemselectionmodel.html)，[QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html)。
