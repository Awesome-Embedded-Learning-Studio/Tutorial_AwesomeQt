---
title: "QTreeWidget 速查"
description: "QTreeWidget 怎么创建、怎么加节点删节点、怎么做多列的树表、常用信号怎么连，笔者按用法逐个讲。"
classes:
  - QTreeWidget
  - QTreeWidgetItem
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTreeWidget 速查

QTreeWidget 是现成的树控件，装节点的类是 QTreeWidgetItem，您把控件指针或者父节点指针传给构造函数，节点就挂好了。笔者在本页按用法把常用的 API 过一遍，机制和行为层面的内容都在手册页里。

## 创建，连同表头和列数

```cpp
#include <QTreeWidget>
#include <QTreeWidgetItem>

auto *tree = new QTreeWidget(this);
tree->setColumnCount(2);
tree->setHeaderLabels({"名称", "大小"});
tree->header()->setStretchLastSection(true);  // 最后一列占满剩余宽度

auto *root = new QTreeWidgetItem(tree);   // 传控件指针，得到顶层节点
root->setText(0, "src");
root->setExpanded(true);                  // 出生就展开
auto *file = new QTreeWidgetItem(root);   // 传节点指针，得到它的孩子
file->setText(1, "2.1 KB");
```

`setHeaderLabels` 的列数不够时它会自动补齐，空出来的列顶着数字当标题。您不要表头的话，`setHeaderHidden(true)` 一句就藏掉了。

## 添加和取出节点

```cpp
auto *item = new QTreeWidgetItem;
item->setText(0, "新建节点");
tree->addTopLevelItem(item);        // 追加为顶层节点
tree->insertTopLevelItem(0, item);  // 或者插到指定位置

auto *parent = tree->currentItem();
if (parent) {
    parent->addChild(new QTreeWidgetItem);  // 挂成该节点的孩子
    parent->setExpanded(true);              // 展开了才看得见新节点
}

auto *taken = parent->takeChild(0);  // 取出孩子，归您管
delete taken;                        // 不要了就自己删
delete tree->currentItem();          // 直接 delete 也行，孩子跟着一起删
```

`takeChild`、`takeChildren` 和 `takeTopLevelItem` 取出节点而不销毁，返回的指针归您管。`clear()` 清空了整棵树，节点也随之全部销毁了。

## 常用信号

```cpp
connect(tree, &QTreeWidget::itemClicked, this,
        [](QTreeWidgetItem *item, int column) {
    qDebug() << item->text(0) << column;
});
connect(tree, &QTreeWidget::currentItemChanged, this,
        [this](QTreeWidgetItem *cur, QTreeWidgetItem *) {
    statusLabel->setText(cur ? cur->text(0) : QString());
});
```

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `itemClicked` | 单击了某个节点 | 节点、列号 |
| `itemDoubleClicked` | 双击了某个节点 | 节点、列号 |
| `itemExpanded` / `itemCollapsed` | 节点展开、折叠 | 节点 |
| `currentItemChanged` | 选中项变了 | 新节点、旧节点 |
| `itemChanged` | 节点数据变了 | 节点、列号 |

批量填数据时您把 `blockSignals(true)` 包在填充外面，`itemChanged` 就不会一遍遍地响。

## 另见

- [手册：QTreeWidget](/beginner/03-qtwidgets/48-qtreewidget)，顶层项的 parent()、展开箭头和延迟排序的来龙去脉。
- [文档：QTreeWidget（Qt 6）](https://doc.qt.io/qt-6/qtreewidget.html)，[QTreeWidgetItem](https://doc.qt.io/qt-6/qtreewidgetitem.html)。
