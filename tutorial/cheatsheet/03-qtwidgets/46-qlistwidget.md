---
title: "QListWidget 速查"
description: "QListWidget 怎么创建、怎么加条目、怎么取选中、条目怎么带复选框和数据、怎么删条目，笔者按用法逐个讲。"
classes:
  - QListWidget
  - QListWidgetItem
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QListWidget 速查

QListWidget 是自带着数据的列表控件，您把条目塞进去，它就显示一个能点选的列表。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，这些都在您的手册页里，本页您只看怎么用。

## 创建，连同加条目的几种写法

您创建的时候把父对象传进去，条目的释放就跟着列表走了：

```cpp
#include <QListWidget>

auto *list = new QListWidget(this);
list->addItem("苹果");                      // 一次一条
list->addItems({"香蕉", "橘子"});           // 一次一批
list->insertItem(0, "置顶");                // 插到指定的行
list->setIconSize(QSize(20, 20));          // 统一图标的大小
```

`addItem` 和 `addItems` 是追加在末尾的，`insertItem` 按您给的行号插，行号是从 0 算起的。行号给了过头也不报错的，负数是按 0 来处理的，超过了总数就是追加。图标的大小用 `setIconSize` 统一定，`count()` 读的是条目总数，`clear()` 一次清空了全部。

## 条目带图标、复选框和自定义数据

一条条目能带的不只是文字，您提前把属性配好了，再交给您的列表：

```cpp
auto *item = new QListWidgetItem("文档");
item->setIcon(QIcon::fromTheme("text-x-generic"));
item->setCheckState(Qt::Unchecked);        // 设了才有复选框
item->setData(Qt::UserRole, 1001);         // 存业务里的编号
list->addItem(item);
```

`setData` 配的是 `Qt::UserRole` 及以上的角色，存的数据是给您的程序逻辑用的，界面上是不显示它们的，取的时候您用 `item->data(Qt::UserRole)`。您想让条目双击可编辑，就给它加上 `Qt::ItemIsEditable` 的标志。

## 取选中，单选和多选各一套

单选模式下您拿当前条目就够了，多选模式要用的是 `selectedItems()`：

```cpp
auto *cur = list->currentItem();           // 空列表给的是空指针
if (cur) {
    qDebug() << cur->text() << list->currentRow();
}

list->setSelectionMode(QAbstractItemView::ExtendedSelection);
const auto picked = list->selectedItems(); // 多选的那一串
for (auto *it : picked)
    qDebug() << it->text();
```

默认的模式是单选，`selectedItems()` 在单选下最多一条的。“当前条目”在您的列表里始终只有一个，选中的一串里它不一定是头一个，您接哪路逻辑就取哪一路。您用之前判一下空，列表空了 `currentItem()` 给的是空指针。

## 常用的信号

连用户的操作，您从下面几个里挑：

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `itemClicked` | 用户单击了条目 | 条目指针 |
| `itemDoubleClicked` | 用户双击了条目 | 条目指针 |
| `itemChanged` | 条目的数据变了，程序改的也算 | 条目指针 |
| `currentItemChanged` | 当前条目换了 | 新条目、旧条目 |
| `currentRowChanged` | 当前行换了 | 新行号 |
| `itemSelectionChanged` | 选区变了 | 无 |

双击打开您连 `itemDoubleClicked`，右侧的详情跟选联动就连 `currentItemChanged`，只要行号的话接 `currentRowChanged`。您在 `itemChanged` 的槽里再改同一条的属性，信号就会递归的，改的前后包一对 `blockSignals()` 就好了。

## 删条目

挂在列表里的条目由列表回收，您要主动删的话，用 `takeItem` 取出来了再 delete：

```cpp
int row = list->currentRow();
if (row >= 0)
    delete list->takeItem(row);
```

`takeItem` 只把条目摘出来还给您，删除的事它不做，越界返回的是空指针。您要删的条目正处在某个信号的槽里的话，摘出来了再用 `deleteLater()` 交给您的事件循环。

## 另见

- [手册：QListWidget](/beginner/03-qtwidgets/46-qlistwidget)，内置的模型为什么换不掉、itemChanged 的来路、行号越界和排序、拖放重排。
- [文档：QListWidget（Qt 6）](https://doc.qt.io/qt-6/qlistwidget.html)，[QListWidgetItem](https://doc.qt.io/qt-6/qlistwidgetitem.html)。
