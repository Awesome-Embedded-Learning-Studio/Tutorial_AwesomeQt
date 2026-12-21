---
title: "QListView：模型、布局和虚拟化绘制"
description: "setModel 之后选择模型为什么被换掉，一帧里哪些条目会被画，插行删行布局怎么重排，setViewMode 和 gridSize、spacing 的分工，懒加载由谁触发。行为对照 Qt 6.9.1 源码。"
classes:
  - QListView
  - QStringListModel
  - QItemSelectionModel
  - QStyledItemDelegate
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QListView：模型、布局和虚拟化绘制

QListView 是 Model/View 架构里的列表视图，它自己是不存数据的，显示什么全由您挂进来的模型决定。QListWidget 把模型藏在壳里了，给您的是现成的条目，而 QListView 把模型交还给您，您的数据源可以共享给多个视图，也可以换成您自己写的模型。创建它就是模型加视图两步的事，挂上模型就有东西看了：

```cpp
#include <QListView>
#include <QStringListModel>

auto *model = new QStringListModel({"Qt Core", "Qt GUI", "Qt Widgets"}, this);
auto *view = new QListView(this);
view->setModel(model);
connect(view, &QListView::clicked, this, [](const QModelIndex &index) {
    qDebug() << "row" << index.row();
});
```

## setModel 之后，选择模型跟着换了新的

您给视图换模型的次数多了，就会发现选中状态被清得干干净净的。您的模型没有出问题，动手的是视图自己：`setModel()` 每次都就地新建一个自己的 `QItemSelectionModel` 挂给视图，接完模型的信号之后，收尾还调了一次 `reset()`，把编辑器、根索引和布局全部重置了（`qabstractitemview.cpp:759–764`）。旧的选中记录跟着旧的选择模型一起没了。

顺序上咱们还有一处讲究，源码的注释自己写明了的：您要是自建了选择模型、调了 `setSelectionModel()`，回头又调了 `setModel()`，自建的就被视图新建的顶掉了（`qabstractitemview.cpp:777–778`）。所以咱们把 `setModel()` 放在前面，把 `setSelectionModel()` 放在后面就行了。换上的选择模型还得绑同一个模型，绑的不是视图当前的模型的话，视图就直接 qWarning 加提前返回了，咱们等于换了个寂寞（`qabstractitemview.cpp:794–799`）。

## 一帧里只有视口内的条目会被画

您挂了上万条的数据进去，滚动和重绘却不见卡顿的，咱们要找的依据就在 `paintEvent` 里。它拿的是刷新矩形加滚动偏移，去问内部的布局结构要一组索引，回来的是当帧真正落进视口的条目（`qlistview.cpp:998–999`），然后逐个填好绘制选项的状态，最后交给委托去画了（`qlistview.cpp:1074`）。视口外的条目一个是不会被碰的，绘制量跟着的是可见条数，跟的从来不是总量。您看到的流畅，是虚拟化在替您省活儿。

画条目的委托，视图在初始化的时候就装好了一个默认的 `QStyledItemDelegate`（`qabstractitemview.cpp:101`）。您没有换过它的话，动手画的就是它，文字、图标、选中高亮都是它在管的。您想接管绘制的话，一条 `setItemDelegate()` 就够了，换完不用您手动释放旧的。

## 插一行删一行，布局整个重来

您在模型里插了一行，视图的响应比您想的要重。模型发出了 `rowsInserted` 之后，QListView 的处理是把已有的布局整个清掉，再挂上一个延后的重排，等事件循环空下来的时候全表排一遍（`qlistview.cpp:709–716`）。源码的注释里留了一句“be smarter about inserted items”，咱们读到的意思是，增量重排到 6.9.1 还是没做出来的，您插一万次就是一万次的全表重排。删行走的是同一套路数，基类的那趟走在前面，收掉删除区间里的编辑器，然后清掉隐藏行里被删的行号，收尾也是整表的重排（`qlistview.cpp:721–738`）。

大批量重建数据的时候，咱们建议您换一条通道：在模型里把容器整个换好，然后咱们发一次 `modelReset`，视图只整表重排一回就够了，比一千次的插行各重排一回划算得多。

## setViewMode 换的不只是长相

您把 `ListMode` 切成 `IconMode`，改掉的远不止排列的方向。`setViewMode()` 把内部的布局基类整个换掉了，`ListMode` 配的是 `QListModeViewBase`，`IconMode` 配的是 `QIconModeViewBase`（`qlistview.cpp:418–426`）。而且凡是您没有显式设置过的属性，全都回退到该模式的出厂值：`ListMode` 是不换行、纵向流、`movement` 为 `Static` 的组合，`IconMode` 是换行、横向流、`movement` 为 `Free` 的组合（`qlistview.cpp:427–444`）。您之前调过的 setter 记进了 `modeProperties` 掩码，换模式的时候它们不会被回退，这就是为什么有的属性切了模式还在，有的悄悄变了。

回退还有一笔连带：`movement` 不是 `Static` 的时候，`dragEnabled` 和 `acceptDrops` 会跟着打开了（`qlistview.cpp:446–449`）。您切到 `IconMode` 之后发现条目能拖着跑了，就是这个联动干的活，不想让用户拖的话，您补一句 `setMovement(QListView::Static)`。

## gridSize 和 spacing，二选一的开关

您想给图标模式的条目留点空隙，其实咱们拿 `setSpacing()` 和 `setGridSize()` 都能干，但它们是互斥的。属性文档写明了的：设了非空的 `gridSize` 就打开网格布局，您的 `spacing` 就被忽略了（`qlistview.cpp:374–388`）。`gridSize` 给每个条目一个固定大小的格子，条目是在格子里摆的，`spacing` 是只往条目之间垫空白的，两个都设的话，起作用的是 `gridSize`，`spacing` 就像没设过一样了。您要均匀的网格就用 `gridSize`，只要透气的就用 `spacing`，别指望叠加的效果。

## uniformItemSizes 省的是逐项算尺寸

条目成千上万的时候，布局就得为每一条问一遍 `sizeHint` 了，这一步的开销您在滚动里能感觉得到。咱们把 `uniformItemSizes` 开成 `true` 之后，条目的尺寸从逐项的计算换成取缓存，缓存算了一次就全表复用（`qlistview.cpp:2483–2484`）。代价是所有的条目按最高的那个算，高矮不齐的列表开了它，矮条目会被撑到一样高的。默认值咱们从私有构造里对了一遍：`uniformItemSizes` 是默认关的，`spacing` 和 `batchSize` 的默认值是 0 和 100，`movement` 是默认 `Static` 的（`qlistview.cpp:1755–1772`）。您的条目高矮一致的话，就放心把它打开了。

## 懒加载什么时候触发，视图说了算

模型的 `canFetchMore` 和 `fetchMore` 是虚函数，但什么时候调它们，决定权在视图的手里。最常用的一处在滚动条上：滚动条的值一到最大，视图就去问模型能不能再取了，答是的话就立刻 `fetchMore`（`qabstractitemview.cpp:2877–2881`）。首批数据您不用动手，`updateGeometries()` 会启动一只零毫秒的定时器，等事件循环转一圈再取的（`qabstractitemview.cpp:2866–2871`），所以视图一显示，头部的那批就补齐了。

模型侧的职责，咱们分两头看：咱们写的 `rowCount()` 只报已经加载的数目，咱们在 `fetchMore()` 里用 `beginInsertRows()` 和 `endInsertRows()` 把新区间包住了，视图自然收到 `rowsInserted` 就走重排了。您的滚动条反映的是已加载的部分，滚到底了视图就补一批，固有的行为就是这样的。

## 跑一跑配套的工程

咱们这套入门示例演示的是一个颜色列表，窗口的左边是列表，右边是咱们摆的控制面板，列表条目的右侧画着和文字同名的色块，画色块的是自定义委托。

```bash
cmake -S src/examples/beginner/03-qtwidgets/47-qlistview-beginner -B build/qlistview-beginner
cmake --build build/qlistview-beginner
./build/qlistview-beginner/47-qlistview-beginner
```

您操作之后会看到的是：窗口起来的时候列表是竖排的列表模式，每个条目的文字带一块对应的颜色。您点了“图标模式”，条目变成网格里的大色块，文字挪到了色块的下方。您拖动间距和格子的数字框，条目之间的空隙跟着变了。

## 另见

- [速查：QListView](/cheatsheet/03-qtwidgets/47-qlistview)，创建、视图模式、间距和委托的速查卡。
- [手册：QListWidget](/beginner/03-qtwidgets/46-qlistwidget)，模型藏在壳里的便捷列表。
- [手册：QAbstractItemView 基类](/beginner/03-qtwidgets/15-qabstractitemview-base)，选择模型、拖拽排序和按需加载的公共行为。
- [手册：QTreeWidget](/beginner/03-qtwidgets/48-qtreewidget)，便捷树形控件。
- [教程：同一份通讯录，用 QListWidget 还是独立数据模型](/gui/11-views-of-one-dataset/01-qlistwidget-or-own-model)，两种做法的取舍。
- [教程：让 QListView 和 QTableView 显示同一批照片](/gui/11-views-of-one-dataset/05-two-views-one-model)，一个模型挂多个视图。
- [文档：QListView（Qt 6）](https://doc.qt.io/qt-6/qlistview.html)，[QStringListModel](https://doc.qt.io/qt-6/qstringlistmodel.html)，[QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html)，[Model/View Programming](https://doc.qt.io/qt-6/model-view-programming.html)。
