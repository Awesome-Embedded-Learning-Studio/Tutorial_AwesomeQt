---
title: "用 QColumnView 并排比较层级，让用户看得见来路"
description: "把上一篇的树模型接到 QColumnView 上，年月照片一级一列，选中 2021 和 6 月，各级的项数咱们打印出来。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 13 节 · Qt 6.12.0
  variant: verified
---

# 用 QColumnView 并排比较层级，让用户看得见来路

树视图看层级是一层一层缩进的，用户钻到第三层的时候，头两层的来路就卷上去了，想回头看看同年别的月份的话，您得把它收起来再点一遍。QColumnView 给的是另一种摆法，官方文档把它描述成一串 QListView 的并排，树的每一级占一列，选中左边的一项，右边就补上一列它的孩子。这一篇咱们把上一篇那个按年份和月份分组的 PhotoTreeModel 直接接到 QColumnView 上，一个字的模型代码都不改，咱们选中 2021 再选中 6 月，把各级的项数打印出来给您看。您读完这一篇，知道什么样的层级适合并排地看，也知道懒加载的模型在列视图底下照样工作。本篇的输出出自笔者在 Qt 6.12.0（Linux）上编译运行的工程，取列的行为笔者另在 Qt 6.9.1 的源码 `qtbase/src/widgets/itemviews/qcolumnview.cpp` 里核对过。

## 接线只有两行，取数是视图的事

接线的代码短得出奇的，模型是现成的，咱们把视图接上去就好：

```cpp
tree_model_ = new PhotoTreeModel(samplePhotos(), this);
photo_column_ = new QColumnView(central);
photo_column_->setModel(tree_model_);
```

选中之后的新列是视图自己造的，用的都是 QListView 的，每一列把上一级的选中项当根，取数的活儿也是它顺手干了。咱们在 6.9.1 的 `qcolumnview.cpp` 第 747 行附近读到了 `createColumn()` 的实现，它造好了新列以后会问一遍 `canFetchMore()`，答是的话就去调 `fetchMore()`，所以上一篇的懒加载模型接过来不用改一行，月份和照片还是等选中了才生成。官方文档把 `createColumn()` 列为可重载的入口，最右边那一列要是想换成缩略图面板的话，咱们重载它返回自己的窗口部件就行，这个活儿适合相册往下走的时候做。

## 选中两级，各数一遍

实验里咱们用 `setCurrentIndex()` 模拟用户的两次点击，一级选中以后打印它下面现成的项数：

```text
还没选的时候，年级有 3 项
选中 2021 以后，月这一级有 2 项
选中 6 月以后，照片这一级有 1 项
```

咱们用的还是上一篇的六张照片样例的，跨的是从 2021 到 2023 的三个年份。

您对照着界面想象这个数字的节奏就行。还没有选中任何一项的时候，咱们看到屏幕上只有一列，三个年份就站成了这一列。咱们选中 2021，旁边就补上了第二列，里面摆的是 6 月和 8 月，懒加载的月份在这一刻才生成。咱们再选中 6 月，第三列就添上了，海边日出一个人占着它了。来路全在屏幕上摆着的，2021 和 6 月都是亮着的，别的月份想换一下的话，点了它就行，旁边的列当场换血。模型的 `rowCount()` 还是那个 `rowCount()`，变了的是视图的摆法，数据咱们一层都没有动。

> 配图待制作：咱们在 QColumnView 里选中 2021 和 6 月之后的三列并排示意（对照：同样三层在 QTreeView 里的缩进摆法）

什么时候值得用它摆呢，层级浅、同层项多、用户爱来回比较的场景是它的地盘，文件管理器的列视图是最有名的一个例子。层级深就吃亏了的，四层五层的树摆下来，一列挨着一列的，每列都窄得可怜了，那样的场景还是上一篇的缩进树合适。预览也是它的长项，最右列选中的是照片叶子的时候，视图会把 `updatePreviewWidget` 这个信号发出来的，咱们把缩略图面板用 `setPreviewWidget()` 挂上去，来路、选项、预览就在一屏上齐了。

## 官方文档参考

- [Qt 文档 · QColumnView](https://doc.qt.io/qt-6/qcolumnview.html)：一列一级的摆法、`createColumn()` 与预览窗口部件的说明，笔者打开核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html)：`currentChanged()` 与选择模型的约定。
- [从 QTreeWidget 到 QTreeView，按需展开很深的目录](/gui/11-views-of-one-dataset/12-from-qtreewidget-to-qtreeview)：本篇的 PhotoTreeModel 是那一篇原样搬来的，懒加载的机关在那边讲过了。
