---
title: "QColumnView 速查"
description: "QColumnView 怎么创建、怎么绑层级模型、怎么定列宽、怎么挂预览面板，笔者按用法逐个讲。"
classes:
  - QColumnView
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QColumnView 速查

QColumnView 是把层级数据摆成一列一列的级联视图，您点开一个条目，右边多出一列显示它的孩子。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、哪一步会出事，都写在手册页里了，本页您只看怎么用。

## 创建，绑定一个层级模型

您把带层级的模型交给 setModel，列就自己出来了，QStandardItemModel、QFileSystemModel 和您自定义的树形模型都能直接喂：

```cpp
#include <QColumnView>
#include <QStandardItemModel>

auto *model = new QStandardItemModel(this);
auto *dev = new QStandardItem("开发工具");
dev->appendRow(new QStandardItem("编辑器"));
model->appendRow(dev);

auto *view = new QColumnView(this);
view->setModel(model);
```

模型里的层级有几层，视图里的列就有几列。喂给它一个平铺的 QStringListModel 的话，您见到的就只有一列，因为没有能钻进去的层级。喂给 QTreeView 的模型不用改一行就能换过来用了。

## setColumnWidths 定每列的宽度

您传一个整数的清单进去，每个数对应一列的像素宽度：

```cpp
view->setColumnWidths({160, 160, 180});
int w = view->columnWidths().first();
```

清单比现有列长的时候，多出来的值预存了起来，等更深的列出生时领用。用户也可以拖列角的手柄调宽，您调 setResizeGripsVisible(false)，就能把手柄全部关掉了。

## setPreviewWidget 挂预览面板

您交给它一个部件，该部件摆到所有列的右边，内容更新您连到 updatePreviewWidget 信号上：

```cpp
auto *panel = new QLabel("选择一个条目查看详情");
panel->setAlignment(Qt::AlignTop | Qt::AlignLeft);
view->setPreviewWidget(panel);

connect(view, &QColumnView::updatePreviewWidget,
        this, [=](const QModelIndex &index) {
    panel->setText(model->data(index, Qt::DisplayRole).toString());
});
```

面板的滚动由视图内部管，您不用再包 QScrollArea。选中的条目有孩子时面板不出场，右边出的是子列，选中的是叶子时面板才换内容。

## clicked 和键盘导航

任意一列里的点击都转发到了外层的 clicked，参数是被点的条目，面包屑您拿 parent 链回溯就行：

```cpp
connect(view, &QColumnView::clicked,
        this, &MainWindow::onItemClicked);
```

键盘上您按左方向回到的是父条目，按右方向探的是头一个孩子，没有孩子的时候就跳到下一个兄弟，这样方向键就能带您在层级里游。

## 常用函数速览

| 函数或信号 | 干什么 |
| --- | --- |
| `setModel()` | 绑层级模型，列按层级自动出来 |
| `setColumnWidths()` | 按清单定各列像素宽度，多出的值预存 |
| `columnWidths()` | 读回当前各列的宽度 |
| `setPreviewWidget()` | 把部件挂到最右边当预览面板 |
| `setResizeGripsVisible()` | 开关列角的手势调宽手柄 |
| `clicked(index)` | 任意列里的点击都转发到这里 |
| `updatePreviewWidget(index)` | 选中的叶子变化时发出，让您更新面板 |

## 另见

- [手册：QColumnView](/beginner/03-qtwidgets/53-qcolumnview)，每列怎么出生、预览为什么只在叶子上换内容、选中的共享模型怎么搬家。
- [文档：QColumnView（Qt 6）](https://doc.qt.io/qt-6/qcolumnview.html)，[QListView](https://doc.qt.io/qt-6/qlistview.html)。
