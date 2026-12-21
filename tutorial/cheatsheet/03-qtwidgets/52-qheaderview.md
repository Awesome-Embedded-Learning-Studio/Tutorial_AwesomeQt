---
title: "QHeaderView 速查"
description: "QHeaderView 怎么设列宽、怎么开排序、怎么藏列、怎么换算两套列号、怎么存取状态，笔者按用法逐个讲。"
classes:
  - QHeaderView
  - QTableView
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QHeaderView 速查

QHeaderView 是 Qt 里的表头控件，您用 `tableView->horizontalHeader()` 拿到的是水平的，`verticalHeader()` 拿到的是垂直的。笔者在本页按用法把它的 API 讲了一遍，列宽、排序、藏列、换列和状态存取各占了一节。它的表现为什么会这样，本页就不展开了，那些放在了手册页里。

## 列宽档位：setSectionResizeMode

五个档位您按场景挑。Interactive 是用户可拖的，算出厂的默认。Fixed 是固定的，用户是拖不动的。Stretch 平分剩余的宽度。ResizeToContents 按的是内容。Custom 是 Fixed 的别名。单参数的版本设的是全部列，双参数的版本只设一列：

```cpp
#include <QHeaderView>

auto *header = tableView->horizontalHeader();
header->setSectionResizeMode(0, QHeaderView::ResizeToContents); // 单列贴内容
header->setSectionResizeMode(QHeaderView::Interactive);         // 全局重设，会覆盖逐列的设置
header->setMinimumSectionSize(50);                              // 所有档位都守住的下限
header->setDefaultSectionSize(120);                             // 新列的出厂宽
```

单参数的版本会重置全部列，您要混搭就全用双参数版本。`setResizeContentsPrecision(1000)` 能调的是 ResizeToContents 最多掂量多少行，大表嫌慢的话您就调小它。

## 末列吃掉剩余宽度：setStretchLastSection

您懒得数最后一列是第几列的话，这个开关就管用了，效果等同于您给末列设了 Stretch：

```cpp
header->setStretchLastSection(true);
```

它一旦开着的话，末列自己设的档位就都被无视了，您给末列写了 `Fixed` 又发现它跟着窗口缩放，查这里就对了。

## 排序箭头：setSortIndicator 和 setSortingEnabled

箭头画在哪列、朝向哪边的事，您用 `setSortIndicator()` 设。您要让点击表头真的重排数据，就得在视图上开了 `setSortingEnabled(true)`，排序的接线是它建立的：

```cpp
header->setSortIndicator(2, Qt::AscendingOrder); // 第 2 列画升序箭头
header->setSortIndicatorShown(true);             // 箭头可见，出厂即真
tableView->setSortingEnabled(true);              // 点击表头触发重排

int col = header->sortIndicatorSection();        // 读回当前排序的列
Qt::SortOrder order = header->sortIndicatorOrder();
```

您只调 `setSortIndicator()` 而不开 `setSortingEnabled()` 的话，箭头翻了数据是不动的。传 -1 就能把箭头收掉了。

## 藏列与显列：hideSection 和 showSection

藏列只影响了显示，模型的数据是一点不动的。您显列回来，列宽还是藏以前的宽：

```cpp
header->hideSection(1);          // 藏第 1 列
header->showSection(1);          // 显示回来
bool hidden = header->isSectionHidden(1);
bool any = header->sectionsHidden();
```

接口吃的是逻辑索引，也就是模型的列号，您拿屏幕上看到的第几列去调是错的，您得用 `logicalIndex()` 转一道。

## 两套列号：logicalIndex 和 visualIndex

模型给列发的编号咱们叫它逻辑索引，屏幕上排第几的是视觉索引，换算靠的是两个函数：

```cpp
int visual = header->visualIndex(2); // 模型第 2 列在屏幕上排第几
int logical = header->logicalIndex(1); // 屏幕第 1 个位置是模型的哪列
header->moveSection(0, 2);           // 把视觉位置 0 的列挪到位置 2
header->setSectionsMovable(true);    // 放开用户拖列换位，出厂是关的
```

没人动过列的时候，两套编号是同一个数了。表格视图的第一列默认拖得动，树视图是拖不动的，放开树的第一列要您用 `setFirstSectionMovable(true)`。

## 状态存取：saveState 和 restoreState

您把列宽、换列的映射、隐藏列、排序指示器打包成一个 QByteArray，存进的是 QSettings，下次启动了再恢复：

```cpp
QByteArray state = header->saveState();
header->restoreState(state); // 恢复成功返回 true
```

恢复完成的时候它会代发一次 `sortIndicatorChanged`，视图接着排序线的话当场触发一次重排，您只想还原外观就把恢复安排在 `setSortingEnabled(true)` 以前。

## 另见

- [手册：QHeaderView](/beginner/03-qtwidgets/52-qheaderview)，Stretch 分宽度的算法、两套列号的换算实现、排序箭头和接线的分工。
- [文档：QHeaderView（Qt 6）](https://doc.qt.io/qt-6/qheaderview.html)，[QTableView（Qt 6）](https://doc.qt.io/qt-6/qtableview.html)。
