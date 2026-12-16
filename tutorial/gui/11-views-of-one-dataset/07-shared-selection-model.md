---
title: "选中的是哪条记录：QAbstractItemView 与共享选择模型"
description: "咱们把两个视图各自的选择模型换成同一份 QItemSelectionModel，在表格里选中一行看清单跟着亮，也把 current 和 selection 这对概念分开说清。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 选中的是哪条记录：QAbstractItemView 与共享选择模型

两个视图显示同一批的照片之后，新的问题紧跟着就来了，用户在表格里选中了“巷口的猫”，清单那边是一片安静的，两边根本就不知道对方选了谁。这一篇咱们把选中这件事的结构摸清，`QItemSelectionModel` 是怎么记的，`current` 和 `selection` 两个概念差在了哪里，再把两个视图的选择模型换成同一份，您读完就能看到，在表格里点一行、清单里同一行跟着亮的联动。

## current 和 selection 是两回事

[Qt 文档 · QItemSelectionModel](https://doc.qt.io/qt-6/qitemselectionmodel.html) 一页开头的交代值得咱们念一遍，它管的是两样东西，一样是选中了哪些项，另一样是当前项要算在哪一项的头上。`currentIndex()` 是带焦点框的那一项，键盘上下移动挪的就是它，`selection()` 是选中范围的集合，`selectedRows()` 把选中的行号列了出来。两项是可以重合也可以分开的，按住 Ctrl 点选的时候，新点的那项成了当前项，选中的集合里却可能多出好几项来。选中集合在模型里是按区间记的，连着的几行并成一个范围存着，文档说的 stored using ranges 就是这个意思，选一千行也不会存一千条的记录。文档还给了两层结构，拖一个橡皮筋框选的过程里，正在划的范围跟已经落定的选中是分开记的。

每个视图默认是有一个自己的选择模型的，用 `selectionModel()` 把它取了出来，又用 `setSelectionModel()` 换进去就是了。换进去是有条件的，新的选择模型管着的必须是同一个数据模型，咱们在 Qt 6.9.1 的源码里核过这一段，`qabstractitemview.cpp` 第 798 行附近的那句 qWarning 写着 Trying to set a selection model, which works on a different model than the view 的告警，模型对不上的话，它是直接拒绝换的。

## 把一份选择模型交给两个视图

咱们在表格里建出自己的选择模型，把这个指针交到清单的手里就是了：

```cpp
photo_list_->setModel(photo_model_);
photo_table_->setModel(photo_model_);
photo_list_->setSelectionModel(photo_table_->selectionModel());
```

顺序是有讲究的，`setSelectionModel()` 交给清单的，是表格已经建好的一份选择模型，清单自己默认建下的就此退场了。咱们在程序里把两个视图报出来的选择模型指针比了比，再让表格选中 1 号的行：

```cpp
window.photoTable()->selectRow(1);
printSelection("table", window.photoTable()->selectionModel());
printSelection("list ", window.photoList()->selectionModel());
window.photoTable()->selectRow(2);
printSelection("table", window.photoTable()->selectionModel());
printSelection("list ", window.photoList()->selectionModel());
```

示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，输出的样子是这样：

```text
shared: 1
table rows=[1] current=1
list  rows=[1] current=1
table rows=[2] current=2
list  rows=[2] current=2
```

两把视图报出的指针是同一个的，行数也是一样多的，您一眼就能对上：表格选中了哪一行，清单的选中集合和当前项就跟着走到了哪一行。联动的机制是不复杂的，选择模型一变就发出了 `selectionChanged()` 和 `currentChanged()` 的信号，两个视图都连着同一个的模型，谁听见了谁就把选中重画一遍。

用上这一层选择模型的地方不止是视图的。主窗口的状态栏想跟着显示当前选中的是哪张照片的话，把选择模型的 `currentChanged()` 信号接到状态栏的槽上就行了，两个视图共享了同一个模型，接一处就够了，您不用挨着视图去接两遍。这一篇咱们就可以把这行接法写进窗口的构造代码，状态栏一收到信号就把当前照片的标题摆出去，这件事本卷的窗口代码当场就能做。

选中的行为还受着视图的选择模式管，`QAbstractItemView` 的文档把几档的模式列了出来，`SingleSelection` 档至多让人选中一项的，`ExtendedSelection` 档就是 Ctrl 加选、Shift 连选的那一套。咱们这个窗口用的是默认的那一档，输出的行数始终只有一行的，这就是模式的功劳了。共享了选择模型的话，模式仍是归各视图自己管的，两把视图对同一份的选中集合动手，档位设得不一样的话，行为是会打架的，咱们把两边设成同一档就好。

拿到选中的行之后怎么取记录，路也是现成的，咱们拿 `selectedRows()` 给出的行号索引，用它的 `row()` 去问 `photoAt()` 的话，记录就递出来了。选中的是屏幕上的行，记录是数据里的行，两边在这一卷里暂时是对得上的，排序筛选插进来之后怎么对，后面的一篇有专门的交代。

## 一个模型，几把视图，一份选择

这套结构对视图的数量是没有限制的，第三把视图接进来的话，也只要再把同一个指针交一回就是了。反过来讲的话，选择模型一旦共享了，清空选中就是两个视图一起清空的，没有各管各的余地，想让清单和表格各选各的，就别共享了，每把视图用自己的默认模型就好。用户接着删掉了选中的照片会发生什么，选中项的行号失了效之后，咱们怎么让选区跟着记录走的问题，答案就在您眼前的[《增删行或批量刷新后，怎样保留用户的选区》](/gui/11-views-of-one-dataset/09-keep-selection-after-changes)这一篇里，办法就架在今天的共享之上。

## 官方文档参考

- [Qt 文档 · QItemSelectionModel](https://doc.qt.io/qt-6/qitemselectionmodel.html)：`currentIndex()` 与 `selection()` 的分工、两层选中结构与各信号的说明，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html)：`selectionModel()` 与 `setSelectionModel()` 的说明。
