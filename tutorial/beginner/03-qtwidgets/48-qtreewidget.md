---
title: "QTreeWidget：树节点、展开箭头和排序开关"
description: "顶层项的 parent() 为什么是空指针，delete 一个节点时孩子去了哪，展开箭头由谁决定，itemChanged 为什么会被自己填的数据触发，开了排序之后插入走了什么路。行为对照 Qt 6.9.1 源码。"
classes:
  - QTreeWidget
  - QTreeWidgetItem
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTreeWidget：树节点、展开箭头和排序开关

QTreeWidget 管的是带层级的树，文件目录、组织架构这样的数据放它上面正合适。一维的列表归 [QListWidget](/beginner/03-qtwidgets/46-qlistwidget)，数据量大、要过滤排序的树归 QTreeView 配您自己写的模型，而 QTreeWidget 把模型封在壳里，咱们用它搭个面板，就不用自己去搭 Model/View 了。

咱们创建它只要几行，控件指针和节点指针传给谁的构造函数，决定了节点挂在哪一层：

```cpp
#include <QTreeWidget>
#include <QTreeWidgetItem>

auto *tree = new QTreeWidget(this);
tree->setColumnCount(2);
tree->setHeaderLabels({"名称", "大小"});

auto *root = new QTreeWidgetItem(tree);  // 传控件指针，得到的是顶层节点
root->setText(0, "src");
root->setExpanded(true);
auto *file = new QTreeWidgetItem(root);  // 传节点指针，得到的是它的孩子
file->setText(1, "2.1 KB");
```

## 顶层项的 parent() 为什么是空指针

您给构造函数传的是 QTreeWidget 指针，出来的就是顶层节点。源码里的构造函数把新的项交给一棵隐藏的根 item，调的是它的 addChild（`qtreewidget.cpp:1395–1402`）。项往树里插的时候，插在隐藏的根 item 名下，par 就被置成了空指针（`qtreewidget.cpp:1940–1943`），par 存的是它爹，所以顶层项的 parent() 返回的是 nullptr。

您要递归遍历整棵树的话，invisibleRootItem() 返回的就是该根（`qtreewidget.cpp:2626–2630`），顶层和下层就统一成一种写法了。

## delete 一个节点，它的孩子跟着一起没了

您 delete 一个还在树里的 QTreeWidgetItem，析构函数做的有两件事，一件是把自己从父亲的 children 里摘掉，另一件是循环 delete 它的全部孩子（`qtreewidget.cpp:1498–1541`，孩子在 1532–1541 被逐个 delete 了）。您想删父亲而留孩子的话，就得靠 takeChildren() 把孩子取出来了，再对返回的列表做 qDeleteAll。

取而不删的方法有两个。takeChild 摘的是单个孩子，摘下来之后子树上的 view 指针被逐个清空了（`qtreewidget.cpp:1996–2013`），takeChildren 干的是同一件事，只是把整批一起端走了（`qtreewidget.cpp:2082–2107`）。摘下来的项归您管，您 delete 它也好，把它挂到别的树上去也罢，原来的树都不再过问。

clear() 干得更干脆了，它把选择清掉了之后，整棵树连根 delete 了（`qtreewidget.cpp:3137–3141` 与 `119–133`）。您手里存过某项的裸指针，clear() 过后就全部悬空了，您想继续用的话，就得用 clear 以前的 takeTopLevelItem()，把项取出来了。

## 展开箭头由 policy 和孩子数一起决定

您见过没有孩子却带着箭头的节点，也见过明明有孩子却不显示箭头的。而分支箭头画不画，视图问的是模型的 hasChildren，QTreeModel 的答案存在每项的 policy 上（`qtreewidget.cpp:304–312`），咱们照原文摘出来看：

```cpp
// hasChildren 只认项上的 policy（qtreewidget.cpp:304–312，摘录）
switch (itm->d->policy) {
case QTreeWidgetItem::ShowIndicator:
    return true;
case QTreeWidgetItem::DontShowIndicator:
    return false;
case QTreeWidgetItem::DontShowIndicatorWhenChildless:
    return (itm->childCount() > 0);
}
```

它的默认值是 DontShowIndicatorWhenChildless，出处是 QTreeWidgetItemPrivate 的构造（`qtreewidget_p.h:156–157`），有了孩子才亮箭头。您要做懒加载的话，摆在您面前的是两条路，其中一条是您给空节点设 ShowIndicator，箭头凭空就出现了，另一条是您塞一个占位孩子，默认的 policy 自然把它点亮。占位项等真实数据到了，您再用 takeChildren() 把它摘掉。

## itemExpanded 是视图信号的转译

您连的 itemExpanded 并不是新发明的信号，构造函数把视图的 expanded 连到了私有槽 emitItemExpanded（`qtreewidget.cpp:2565–2566`），槽里做的只是把 QModelIndex 换回 item 再发一遍（`qtreewidget.cpp:2321–2325`），底下走的还是 QTreeView::expanded 的通路。

文档注记里还有一条您要留意，collapseAll() 收拢整树的时候 itemCollapsed 是不发的（`qtreewidget.cpp:2500–2501`），您的逻辑要是依赖逐项收拢的通知，收拢的事件就漏掉了。

## itemChanged 会被您自己填的数据触发

您在程序启动时批量填数据，槽里却一遍遍地响起了 itemChanged，这就是咱们常见的困惑。构造函数把模型的 dataChanged 连到了 emitItemChanged（`qtreewidget.cpp:2569–2570`），所以您调 setText 或者 setCheckState，底层发的就是模型的 dataChanged，itemChanged 是它转出来的。

您写入相同的值时 setData 直接就返回了（`qtreewidget.cpp:1748` 与 `1771`），值真的变了才 emitDataChanged（`qtreewidget.cpp:1792`）。批量填充的时候，咱们用 blockSignals(true) 把填充包住，填完了再放开，槽里的重逻辑就只跑您真正想要的次数。

## 开了排序，插入落下的位置是暂时的

您把排序开关打开之后，insertChild 放进去的项并不待在您给的下标上。插入照常落在给定的位置，随后代码启动的是一个零毫秒的 sortPendingTimer（`qtreewidget.cpp:1944–1948`），事件循环转了一圈之后整树重排，位置才最终是对的。

比较的规则也要看清楚。operator< 取的是排序列上的 DisplayRole（`qtreewidget.cpp:1834–1840`），所以比较最终落在 variantLessThan 手里（`qabstractitemmodel.cpp:827–838`），两侧都是数字的时候才按数值比，其余的一律退回 localeAwareCompare 的字符串比较。setText 存进去的是字符串，所以 9 和 “10” 排在一起的时候，“10” 反倒在了前面，您要数值序就得用 setData 把 int 存进去。

## 多列和表头都归 headerItem 管

您问树的列数，模型答的从来都是 headerItem 的列数（`qtreewidget.cpp:288–294`），而表头自己就是一个藏在模型里的 QTreeWidgetItem。setColumnCount 加列的时候，新列的默认标题是 QString::number(i + 1)（`qtreewidget.cpp:140–166`），也就是标题栏里的数字 1 和 2 了。

setHeaderLabels 做的是对 headerItem 逐列 setText，列数不够的时候它顺手把列数补齐了（`qtreewidget.cpp:2784–2792`）。所以您少传一个标题也不会崩，空出来的列顶着一个数字当标题。不要表头的树用 setHeaderHidden(true)，这样的面板看上去才干净。

## 跑一跑配套的工程

咱们配套的入门示例是一个项目文件浏览器的窗口，左侧是三列的树表，右侧的面板装的是路径显示、名称输入和三个操作按钮了。

```bash
cmake -S src/examples/beginner/03-qtwidgets/48-qtreewidget-beginner -B build/48-qtreewidget-beginner
cmake --build build/48-qtreewidget-beginner
./build/48-qtreewidget-beginner/48-qtreewidget-beginner
```

您启动它，窗口里根节点 QtProject 已经是展开的了，src、include、resources 三个文件夹都挂在根下了。您选中某个节点，右上角的路径框里显示从根拼下来的完整路径。您在输入框里写个名字，点了添加文件夹或者添加文件，新节点就挂在了当前选中的节点下面，并且自动被选中了。您双击节点就弹出了改名对话框，确认之后名字和路径一起更新了。您点了删除按钮，出来的确认框会问您一遍，确认之后节点连同它的孩子一起删掉了。您单击、展开或者折叠任何一个节点，右下角的状态栏都会跟着更新文字了。

## 另见

- [速查：QTreeWidget](/cheatsheet/03-qtwidgets/48-qtreewidget)，创建、增删节点、多列和常用信号的速查卡。
- [手册：QListWidget](/beginner/03-qtwidgets/46-qlistwidget)，一维列表的同门控件。
- [手册：QTreeView](/beginner/03-qtwidgets/49-qtreeview)，模型驱动的树视图。
- [手册：QHeaderView](/beginner/03-qtwidgets/52-qheaderview)，表头列宽与排序提示。
- [教程：从 QTreeWidget 到 QTreeView，按需展开很深的目录](/gui/11-views-of-one-dataset/12-from-qtreewidget-to-qtreeview)，自己写模型做懒加载。
- [文档：QTreeWidget（Qt 6）](https://doc.qt.io/qt-6/qtreewidget.html)，[QTreeWidgetItem](https://doc.qt.io/qt-6/qtreewidgetitem.html)，[QTreeView](https://doc.qt.io/qt-6/qtreeview.html)，[QHeaderView](https://doc.qt.io/qt-6/qheaderview.html)。
