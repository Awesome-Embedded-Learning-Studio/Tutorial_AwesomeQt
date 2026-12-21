---
title: "QListWidget：条目所有权、itemChanged 与拖放重排"
description: "内置的模型为什么换不掉，条目归谁删，itemChanged 的递归从哪来，currentItem 和 selectedItems 为什么可以不同，行号越界和排序之后行号的变化，拖放重排在模型里发什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QListWidget
  - QListWidgetItem
  - QListModel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QListWidget：条目所有权、itemChanged 与拖放重排

QListWidget 是自带着数据的列表控件，您调 `addItem` 塞几行文字进去，它就显示一个能点选的列表。它的底子是一个 QListView，模型被换成了私有的 QListModel，数据和视图合在了一个类里。您想要数据和显示分开的写法，就用隔壁的 QListView 配自己的模型，分工写在手册的 [QListView](/beginner/03-qtwidgets/47-qlistview) 一页里。

创建它是几行的事：您把头文件带进来，加条目、接上当前条目变化的信号，一个能用的列表就有了。加条目、接当前条目变化的信号，一个能用的列表就有了：

```cpp
#include <QListWidget>

auto *list = new QListWidget(this);
list->addItems({"苹果", "香蕉", "橘子"});
connect(list, &QListWidget::currentItemChanged, this,
        [this](QListWidgetItem *current) {
    detailLabel->setText(current ? current->text() : QString());
});
```

本页挑了六处值得您停下来的地方，咱们从模型本身说起，往后的顺序是条目的删法、itemChanged 的来路、选中相关的两个函数、行号的两处意外，最后才到拖放重排的地方。

## 条目住在一个换不掉的私有模型里

您想给 QListWidget 换一个自己的模型，编译能过的，一跑就断了，断言就直接失败了。`setModel()` 在这个类里被故意封掉了，它只留了一句断言，说什么都不许换（`qlistwidget.cpp:1886`）。模型是构造的时候定下来的，私有的 `setup()` 头一件事就是 new 一个 QListModel 挂上去（`qlistwidget.cpp:1069–1072`）。

QListModel 没有出现在公开的头文件里，它内部就是一条装着行指针的 `QList<QListWidgetItem *>` 容器。您问 `count()`，它回答的就是这个模型的行数，您调 `item(row)` 取的也是该容器里的东西。模型这一层对您是关着门的，您能走的门只有条目本身的接口，这是这个类所有方便的来源，也是它所有限制的来源。

## 条目归谁删

条目一旦进了列表，回收的事就归模型了。模型清空的时候把每一条 delete 掉再清自己的容器（`qlistwidget.cpp:35–49`），整个控件析构的时候文档也写明了连同全部条目一起收（`qlistwidget.cpp:1362`），所以挂在列表里的条目，您平时不用管它们的释放。

您要从列表里取出一条而留着它，用的函数是 `takeItem(row)`。它只把条目从容器里摘出来还给您，删除的事它不做（`qlistwidget.cpp:1471–1476`），拿到的指针归您管，您不要了就自己 delete。

您直接 delete 一条还挂在列表里的条目，它也是走得通的。条目的析构会调模型的 `remove()`，后者带着 `beginRemoveRows` 把视图的刷新做好再摘（`qlistwidget.cpp:632–635`、`qlistwidget.cpp:54–66`），模型里不会留下悬空的指针。真正的险处在时序上：您要删的条目正处在某个信号的槽里，比如 itemChanged 传进来的那个条目，您的删除动作就把模型的信号链掐在了半路上。咱们给您的建议是：您用 `takeItem` 把它摘出来，然后用了 `deleteLater()` 把它交给事件循环，不在槽的半路动手。

## itemChanged 是模型的 dataChanged 转出来的

`itemChanged` 不是 QListWidget 自己盯着条目看出来的。构造的时候它把模型的 `dataChanged` 接到了内部的转发槽上（`qlistwidget.cpp:1086`），转发槽把索引换算成条目指针再发给您（`qlistwidget.cpp:1132–1136`）。所以您改条目的数据一定会响它：`setText()`、`setIcon()`、`setCheckState()` 这些函数走到最后都是条目的 `setData()`，`setData()` 存好了值就通知模型（`qlistwidget.cpp:656–679`），模型发了 `dataChanged`，您的槽就被叫到了。

用户勾了复选框走的也是同一条路，于是就有了那个出名的递归：您的槽在响应里又改了该条目的外观，比如勾上了就加删除线，改动又走了一遍 `setData()`，信号又发了一遍，循环到了栈溢出为止。程序不崩在改动的句子那里，报的错也不指到您的槽，您找起来是费劲的。保护的办法是改属性的前后包一对 `blockSignals()`，配套的示例工程里就是这么写的。

有两处不响的情况，您知道一下有好处。`setData()` 发现了新值和旧值相等就直接返回，什么都不发（`qlistwidget.cpp:662–664`），所以您反复设同一个文字是不会连响的。构造函数里给条目设初始文字的动作，被 Qt 自己用信号屏蔽包住了（`qlistwidget.cpp:576–589`），条目在进列表以前是不会提前发出 itemChanged 的。

## currentItem 和 selectedItems 可以不是同一个条目

列表的默认是单选，QListView 的构造里写死了 `setSelectionMode(SingleSelection)`（`qlistview.cpp:144–152`），单选模式下 `currentItem()` 给您的条目和 `selectedItems()` 里的条目是同一个，您用哪个都行。

您的选区模式换成了 ExtendedSelection，两者的差别就露出来了。“当前条目”是选择模型记着的焦点位置，您的列表里任何时候只有一个。“选中条目”是选区里的全部，Ctrl 加点能攒出一长串的。“用户指向了哪一条”的逻辑，您接的就是 currentItemChanged。“用户勾了哪几条”的答案，您就交给 selectedItems()。

currentItemChanged 的发射过程也值得您看一眼。选择模型的 `currentChanged` 在 `setSelectionModel()` 里被接到了内部的槽上（`qlistwidget.cpp:1375–1392`），内部槽一次连发了三个信号，currentItemChanged 是打头的，currentTextChanged 排在中间的位置，currentRowChanged 是收尾的（`qlistwidget.cpp:1138–1155`）。发射的半路上模型可能已经被改了：您的槽里把当前条目删了，后面的信号读到的就该是改过之后的状态，源码用一个持久索引把这一手防住了（`qlistwidget.cpp:1146–1150`）。所以您在这些信号的槽里删条目是安全的，只是要记得列表空掉的时候 `currentItem()` 给的是空指针，您用之前判一下空。

## insertItem 的行号越界被悄悄收进来

您给 `insertItem(row, item)` 的行号给了过头，它不报错也不抛异常的。模型插入的时候，负数行号收成了 0，超过条目总数的收成了总数，等于追加到了末尾（`qlistwidget.cpp:80–83`）。您以为插到了第 999 行，实际它安安静静躺在了最后一行，这样的偏差靠您的肉眼在界面上是看不出来的，行号要您自己保证。

还有一处安静得更彻底的。`insertItem()` 对条目指针是有一个前提的，它还没挂到别的列表上，判断写的是条目里没有记录视图（`qlistwidget.cpp:1428–1432`）。您把属于列表甲的条目传给了列表乙的 `insertItem()`，什么也不发生，连一条警告都不给的。您想让条目搬家，正确的路是从甲那里 `takeItem` 出来，再插给了乙。

行号的另一头，`takeItem()` 对越界的 row 返回的是空指针（`qlistwidget.cpp:1471–1476`），您 delete 一个空指针是没有事的，但接下来的逻辑要当心这个空。

## 排序之后行号全部作废

`sortItems()` 排的是显示文字。比较走的是条目的 `operator<`，取的是 DisplayRole 的值（`qlistwidget.cpp:698–702`），也就是界面上您看到的那行字。模型排序用的是稳定排序，条目和它的原始行号配成对再排（`qlistwidget.cpp:295–320`），文字相同的条目保持原来的次序，排序只挪了位置，不发插入和删除的信号。

排序走完了一遍，您存在变量里的行号就全错了，昨天的第 3 行今天可能排到了头上。要引用条目的话，您用指针，或者把业务里的编号存进了 `setData(Qt::UserRole, ...)` 里，排序挪不动条目身上的数据。`sortingEnabled` 被您打开之后，每一条新插的条目都会被放到按序的位置上（`qlistwidget.cpp:73–78`），这个模式下行号就更不能当身份用了。

## 拖放重排在模型里走的是 moveRow

`setDragDropMode(QAbstractItemView::InternalMove)` 一行把拖出和接收都打开了。您拖动条目换个位置松手，落点的事在 QListView 的 `dropEvent` 里处理（`qlistview.cpp:883` 起的函数体），它把选中的条目按行排好，逐条调模型的 `moveRow`（`qlistview.cpp:915–928`）。有两种位置是不搬的：落回条目自己的身上，或者紧挨在了自己的后面，这样的两处搬了等于没搬，源码的条件和注释把它们标成了 blocked（`qlistview.cpp:917`、`qlistview.cpp:924`）。

模型这边 `moveRows` 校验的是同一批位置，然后做的是 `beginMoveRows` 加挪容器的收尾（`qlistwidget.cpp:261–292`），发布出去的信号是 `rowsMoved`。这和插入加删除是两回事：您在外部维护了一份自己的顺序数据，只接 `rowsMoved` 就够了，槽里按 `count()` 重读一遍就是新的顺序。

落点压在选中条目身上的时候走不到 moveRow，代码回退到了基类的默认拖放路径（`qlistview.cpp:936–945`），模型按 MIME 数据插入了新行，原来的行由另一头收掉，这时您收到的就是插入和删除两种信号了。外部的顺序副本两种信号都接，或者干脆不存副本、要用的时候现读，笔者更倾向后一种。

还有格式上的一个事实：拖出去的数据默认用的是 Qt 家里的私有 MIME 格式 `application/x-qabstractitemmodeldatalist`（`qlistwidget.cpp:1770–1772`，常量登记在了 `qabstractitemmodel.cpp:2120` 里），Qt 自己的控件互相认它，文件管理器是不认的。接收动作默认也比基类多了一个移动，基类给的是复制，QListWidget 又或上了移动（`qlistwidget.cpp:1837–1840`），您只想让人复制，就重写您的 `supportedDropActions()`，只还回去一个 `Qt::CopyAction` 就够了。

## 跑一跑配套的工程

配套的入门示例是咱们给您备好的一个待办任务的窗口，列表的每个条目带复选框，文字颜色按存进 `Qt::UserRole` 的分档值分成了三档，窗口的顶上是输入栏，底部的标签实时报着总数、已完成和选中的条数：

```bash
cmake -S src/examples/beginner/03-qtwidgets/46-qlistwidget-beginner -B build/46-qlistwidget-beginner
cmake --build build/46-qlistwidget-beginner
./build/46-qlistwidget-beginner/46-qlistwidget-beginner
```

您启动它，窗口里已经摆了五条预填的任务，颜色的深浅一眼能分出档来。您在输入框里打字按回车，新任务就追加到了列表的末尾。您双击一条，弹出来的是一个改名的对话框。您在条目上点右键，菜单里能换该条的颜色档，也能把它给删掉了。您勾选一条，文字变灰添上了删除线，底部的计数跟着变。您选中多条以后点“删除选中”，一次就能清掉一串的。勾选变灰的实现就是上面 itemChanged 一节的写法，槽里包着一对 `blockSignals()` 的保护，您可以对着 `MainWindow.cpp` 里的 `onItemChanged` 读。

## 另见

- [速查：QListWidget](/cheatsheet/03-qtwidgets/46-qlistwidget)，添加条目、取选中、复选框和常用信号的速查卡。
- [手册：QListView](/beginner/03-qtwidgets/47-qlistview)，视图和模型分开的写法。
- [手册：Model/View 架构](/beginner/03-qtwidgets/03-model-view)，预置模型、角色和增删改。
- [教程：同一份通讯录，用 QListWidget 还是独立数据模型](/gui/11-views-of-one-dataset/01-qlistwidget-or-own-model)，数据住在条目里还是住在自己的模型里。
- [教程：关闭动效后，怎样说明列表里哪一项刚刚移动过](/gui/14-design-system-and-motion/13-explain-moved-item-without-motion)，rowsMoved 之后界面上的说法。
- [文档：QListWidget（Qt 6）](https://doc.qt.io/qt-6/qlistwidget.html)，[QListWidgetItem](https://doc.qt.io/qt-6/qlistwidgetitem.html)，[QListView](https://doc.qt.io/qt-6/qlistview.html)，[QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html)。
