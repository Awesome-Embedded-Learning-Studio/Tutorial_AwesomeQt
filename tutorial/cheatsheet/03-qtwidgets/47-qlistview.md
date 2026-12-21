---
title: "QListView 速查"
description: "QListView 怎么配模型、怎么切列表和图标模式、怎么留间距、怎么换委托，笔者按用法逐个讲。"
classes:
  - QListView
  - QStringListModel
  - QStyledItemDelegate
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QListView 速查

QListView 是模型驱动的列表视图，它自己是不存数据的，您给它挂一个模型，它就显示模型里的内容。笔者在本页按用法把常用的 API 讲一遍，它的表现为什么会这样，都放在手册页里了，本页您只看怎么用。

## 创建，配上一个模型

创建视图只是第一步的事，它自己是没有内容的，您要再给它挂一个模型才有东西看。最轻的搭配是 QStringListModel，咱们一行塞一个字符串：

```cpp
#include <QListView>
#include <QStringListModel>

auto *model = new QStringListModel({"Qt Core", "Qt GUI", "Qt Widgets"}, this);
auto *view = new QListView(this);
view->setModel(model);
connect(view, &QListView::clicked, this, [](const QModelIndex &index) {
    qDebug() << index.row();
});
```

您的 `setModel()` 挂上模型之后，数据的增删改都走模型的接口，视图自己会刷新的。`clicked` 信号带的是被点的 `QModelIndex`，您用 `index.row()` 拿行号，内容就用 `model->data(index)` 来取了。

## 列表模式和图标模式：setViewMode

您要竖排一列文字，就用默认的 `ListMode`。要的是大图标加网格的样子，您就切成 `IconMode`：

```cpp
view->setViewMode(QListView::IconMode);   // 默认是 ListMode
view->setMovement(QListView::Static);     // IconMode 默认能拖动，不想让用户拖就设回 Static
```

切模式的同时，您没显式设过的属性会回到该模式的出厂值，`IconMode` 是默认换行、横向流、条目可拖动的。拖动的联动是 `movement` 带来的，您设成 `Static` 就收回去了。

## 间距和格子：setSpacing 与 setGridSize

条目挤在一起的时候，您用 `setSpacing()` 在条目之间垫空白，垫多少像素由您给：

```cpp
view->setViewMode(QListView::IconMode);
view->setIconSize(QSize(64, 64));
view->setSpacing(8);
```

您要的是所有条目对齐到同样大小的格子，您就上 `setGridSize(QSize(100, 100))`。两个是二选一的关系，`gridSize` 设了非空值，您的 `spacing` 就被忽略了，挑一个用就行了。

## 条目大小统一时：setUniformItemSizes

您的条目高矮一致的话，比如纯文本的列表，咱们就把 `setUniformItemSizes(true)` 打开了，布局的尺寸算一次全表复用，列表长了滚动更顺：

```cpp
view->setUniformItemSizes(true);
```

高矮不齐的列表开了它，矮条目会被撑到一样高的，所以这样的列表您就别开了。

## 换绘制：setItemDelegate

默认的委托画的是文字加图标，您想在条目上多画点东西的话，就自己继承一个 `QStyledItemDelegate` 的子类，咱们重写 `paint()` 和 `sizeHint()`，然后把它换上去就行了：

```cpp
auto *delegate = new ColorDelegate(view);
view->setItemDelegate(delegate);
```

`paint()` 里的写法，建议您句句都调一遍 `QStyledItemDelegate::paint()` 画好默认的背景和文字，再叠加自己的部分，这样选中的高亮不会丢。委托的父对象写 view，释放就跟着 view 走了。

## 另见

- [手册：QListView](/beginner/03-qtwidgets/47-qlistview)，选择模型为什么被换掉、一帧画哪些条目、插行删行怎么重排。
- [文档：QListView（Qt 6）](https://doc.qt.io/qt-6/qlistview.html)，[QStringListModel](https://doc.qt.io/qt-6/qstringlistmodel.html)，[QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html)。
