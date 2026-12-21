---
title: "QColumnView：多列级联、预览面板和列宽"
description: "点开一层右边就多一列的级联视图怎么运作，预览面板为什么只在叶子上换内容，setColumnWidths 的清单多出来的值去了哪，导航时选中的共享模型怎么搬家。行为对照 Qt 6.9.1 源码。"
classes:
  - QColumnView
  - QListView
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QColumnView：多列级联、预览面板和列宽

QColumnView 把层级数据的每一层摆成一列，您点开一个条目，右边的列里就多出它的孩子，路径咱们一路向右看得见。QTreeView 用缩进和展开折叠来表现同样的层级，QListView 只管一层的列表，而 QColumnView 的每一列恰恰就是一只 QListView，各层都被它横着排开了。

创建它您只要把一个带层级的模型交给 setModel，列就自己出来了：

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

## 每点开一层，右边出生一只 QListView

您把模型交给视图之后点一个条目，这时右边的新列是哪里来的，判决写在私有的 createColumn 里（`qcolumnview.cpp:661–675`）。它拿 `model->hasChildren(index)` 的返回值当分岔条件，有孩子的就走受保护的虚函数 createColumn，里面 new 出一只新的 QListView，再用 setRootIndex 挂上该层的根。模型支持按需取数的时候，canFetchMore 和 fetchMore 也被顺手调了（`qcolumnview.cpp:740–751`）。条目没有孩子的时候就不发新列，右边顶上来的是预览列。QFileSystemModel 这样的懒加载模型在这里讨到了便宜，列出生的那一刻抓取就被触发了一次。

新列出生了之后，initializeColumn 把自己的设置配给它（`qcolumnview.cpp:761–797`），边框去掉了，竖向滚动条设成了常开，最小宽度定成了 100，外层视图的选中模式、编辑触发、图标尺寸、文本省略模式也挨个复制了过去。省略模式的出厂值是 ElideMiddle（`qcolumnview.cpp:68`），列里的长文件名从中间打点，和 QListView 默认的右侧省略不一样。您想让某一层用别的视图，重写 createColumn 返回自己的就行（`qcolumnview.h:64`）。

每只列视图自己的 activated 和 clicked 等信号，都原样转发给了外层（`qcolumnview.cpp:677–684`）。所以您在外层连 QColumnView 的 clicked，任何一列里的点击都到了您的槽里。

## 预览面板只在叶子上换内容

您调 setPreviewWidget 交给它一个部件，这个部件会被塞进内部预览列的视口里（`qcolumnview.cpp:846`），尺寸变化和滚动条的事都归预览列管，您不用在外面包 QScrollArea，包了反而是双层滚动。换新的预览部件时，旧的连列一起 deleteLater（`qcolumnview.cpp:831–835`），所以预览在整个视图里只有一份，您想按节点的类型换界面，就得在部件的内部用 QStackedWidget 来切了。

内容更新的钩子是 updatePreviewWidget 信号（`qcolumnview.h:22`）。currentChanged 里做的判定是当前项没有孩子才 emit（`qcolumnview.cpp:940–941`），有孩子的中间节点永远等不到它，因为那一步视图走的是开子列。配套的工程没有继承 QColumnView，而是 connect 了 updatePreviewWidget 去更新面板，您照这个写就不用碰 moc 的那一套，您想继承着重写也行，两条路里挑一条就够用了。

## setColumnWidths 清单里多出来的值不丢

您想定每列的宽度就调 setColumnWidths（`qcolumnview.cpp:857–871`）。它的语义值得您读一遍，清单里靠前的几列当场 resize 并且写进了登记册 columnSizes，清单比现有列长的时候，多出来的值追加进了登记册，等更深的列出生时按位置领用（`qcolumnview.cpp:700–710`），而清单比列短的时候，多出来的列完全不动。谁跟您说没给宽度的列会用一个默认值，那是讲错了的，columnWidths() 返回的就是登记册里已入册的值，新列按 sizeHint 起算的宽度也记了进去（`qcolumnview.cpp:878–886`）。

列宽的另一个写入口是用户的鼠标，每只列的右下角出厂装着一只 QColumnViewGrip 手柄（`qcolumnview.cpp:691–698`），拖动时新的宽度写回了登记册，右侧的列整体平移（`qcolumnview.cpp:508–535`），您双击手柄，列宽就跳回了 sizeHint（`qcolumnviewgrip.cpp:98–106`）。您想关掉手势调宽，setResizeGripsVisible(false) 一句就把全部的手柄卸下了（`qcolumnview.cpp:111–132`），此后宽度的写入口只剩 setColumnWidths。

## 导航时列的生灭和选中模型的搬家

您用方向键也能在层级里走，moveCursor 里按左方向回到的是父条目（`qcolumnview.cpp:329–355`），而按右方向探的是头一个孩子，没有孩子的时候就跳到下一个兄弟。点选一个有孩子的条目时，currentChanged 造出了一列藏着的，滚动到位了才亮出来（`qcolumnview.cpp:931`），您跳到另一条枝上，closeColumns 沿父链把不合路径的列逐个删掉了，而预览列是例外，它被藏起来留作复用了（`qcolumnview.cpp:544–620`）。

选中的机制容易想错。每只列视图确实各有一个自己的 QItemSelectionModel 实例，算数的只有 selectionModel() 返回的共享模型，它在整只视图里是唯一的一份，谁当了当前列谁就持有它。您导航一层，changeCurrentColumn 把共享模型交给了新的父列，原来持有它的列领一只替补的，选区原样拷了过去（`qcolumnview.cpp:950–1006`）。所以您在 selectionModel 上连 currentChanged，任何一层发出的信号都来自同一份的模型，接一处就够了。

## 跑一跑配套的工程

配套的工程在 `src/examples/beginner/03-qtwidgets/53-qcolumnview-beginner`，您照下面的命令来构建和运行它：

```text
cmake -S src/examples/beginner/03-qtwidgets/53-qcolumnview-beginner -B build/53-qcolumnview-beginner
cmake --build build/53-qcolumnview-beginner
./build/53-qcolumnview-beginner/53-qcolumnview-beginner
```

它是带界面的程序，终端里看不见它的输出。窗口里摆的是一只产品分类浏览器，头一列列的是电子产品、服装、食品三个大类，您点开电子产品，第二列就出现手机、笔记本、音频设备了，您再点手机，第三列就列出了具体的型号，底部的面包屑跟着点击变成“电子产品 > 手机”。选中叶子上的型号，右侧的预览面板就显示分类、价格、品牌和描述了，点中间的分类节点，面板里换成了子项数量和深度，这恰好是上面说的叶子才更新预览的表现。列宽出厂时由 setColumnWidths 定成了 160、160、180，您拖列角的手柄可以调，您双击就跳回去了，您往第三列点进去，登记册里预存的宽度什么时候被新列领走，一眼就看得出来了。

## 另见

- [速查：QColumnView](/cheatsheet/03-qtwidgets/53-qcolumnview)，创建、列宽、预览面板和信号的速查卡。
- [手册：QTreeView](/beginner/03-qtwidgets/49-qtreeview)，同样的层级模型用缩进和展开折叠来表现。
- [手册：QAbstractItemView 基类](/beginner/03-qtwidgets/15-qabstractitemview-base)，选择模型、拖拽和按需加载是各视图共用的底子。
- [教程：用 QColumnView 并排比较层级，让用户看得见来路](/gui/11-views-of-one-dataset/13-qcolumnview-side-by-side)，把树模型接到 QColumnView 上逐级数项数。
- [文档：QColumnView（Qt 6）](https://doc.qt.io/qt-6/qcolumnview.html)
