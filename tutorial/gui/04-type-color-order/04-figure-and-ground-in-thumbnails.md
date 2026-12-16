---
title: "从缩略图中辨认选区：图形与背景的关系"
description: "用 QListView 的 IconMode 摆一个缩略图阵列：选中色块怎样把照片从背景里抬成图形，对比不够时选区怎样融回背景，网格尺寸与间距的互斥也要亲手看一遍。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 从缩略图中辨认选区：图形与背景的关系

您在第三卷旁观过别人找照片，这一篇咱们凑近看那个阵列本身。咱们学完之后，您会用 QListView 的 IconMode 摆出一个缩略图网格，您选中一张照片，咱们看看选区怎样把它抬起来，也亲手确认网格尺寸和间距之间的互斥约定。本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过，打印的输出是笔者机器上的真实结果。

## 图形与背景是辨认的第一步

看缩略图阵列的时候，读者的眼睛干的头一件事就是把画面分成图形和背景：图形是“照片在那儿”，背景是放照片的底。这一层划分是格式塔心理学里专门研究的对象，公开的百科条目把它叫作图形与背景的组织。黑字被看成了图形，白纸被当成了背景，就是最日常的例子。它的推论咱们做界面时用得上：照片能不能从背景里立起来，跟照片自身没什么关系，看的是它跟底子差了多少。选中态就是咱们替读者做的强调，被选中的照片成了图形，别的暂时沉为背景。

## 摆一个缩略图阵列

笔者用 QListWidget 摆了八张照片，代码贴在下面了，咱们一段一段把它过一遍：

```cpp
QListWidget view;
view.setViewMode(QListView::IconMode);
view.setMovement(QListView::Static);
view.setIconSize(QSize(64, 64));
view.setGridSize(QSize(96, 96));
view.setSpacing(12);
view.setResizeMode(QListView::Adjust);
for (int i = 1; i <= 8; ++i)
    view.addItem(QStringLiteral("照片 %1").arg(i));
view.resize(420, 240);
view.show();

view.setCurrentRow(2);
const QList<QListWidgetItem*> selected = view.selectedItems();
printf("viewMode = IconMode, gridSize = 96x96, spacing = %d\n", view.spacing());
printf("selected count = %d, text = %s\n", selected.size(),
       selected.first()->text().toUtf8().constData());
```

`setViewMode(QListView::IconMode)` 把列表视图换成了图标视图，条目从上到下的一列变成从左到右的一排网格。有一处笔者要提醒您：文档里写着 IconMode 默认的移动方式是 Free，也就是条目能被用户拖来拖去了，做相册的话这多半不是您想要的，所以咱们紧接着用 `setMovement(QListView::Static)` 把它定住了。窗口缩放的时候条目要不要重排，这件事就归 resizeMode 管了，咱们设成 Adjust。

笔者跑出来的输出是这样的：

```text
viewMode = IconMode, gridSize = 96x96, spacing = 12
selected count = 1, text = 照片 3
```

第三行被选中了。可是输出里藏着一个小机关：咱们明明设了 12 像素的间距，条目之间的实际空隙却不是它管出来的。QListView 的文档写明了，gridSize 一旦被设成非空的值，布局就走网格的那一套，spacing 属性就被忽略了。`spacing()` 打印出来的 12 只是属性的存值，真正把条目隔开的是 96 乘 96 的格子，每张照片都在格子的中央待着。您想调条目之间的松紧，动 gridSize 才是有效的手。

> 配图待制作：读者看到的缩略图阵列的截图（对照：未选中时的阵列与选中第三张时的阵列）

## 选区怎样立起一个图形

您跑起程序，点一下第三张的照片，它就落进一块高亮的色块里了。这块色块干的就是把图形抬出来的活：被选中的照片跟色块一起成了前景，周围的阵列沉成了背景，读者扫一眼就知道操作落在哪一张上。这里有个值得咱们警觉的反面：色块的深浅要是跟缩略图本身的颜色太接近，图形就又沉回背景里去了，读者得靠文字标签才认得出选中的照片。深色的照片落在深色的选区上，浅色的照片落在浅色的选区上，都是常见的翻车现场。同一块灰放在不同的背景上看起来差了多少，第 10 篇专门做它的实验，浅色和深色背景下的对比度与焦点轮廓则归第 13 篇管。

图形与背景的划分还提醒咱们一件事：背景不是没有。阵列的窗口底色、色块的形状、条目之间的空隙，全都是背景的一部分。它们看着是安静的，却在替读者的眼睛定基准。咱们改任何一个参数之前，都想一想背景被谁动了。

> 配图待制作：读者看到的选区对比不足的情形（对照：深色照片落在深色选区上与浅色照片落在浅色选区上）

## 官方文档参考

图形与背景的划分笔者引的是 [Wikipedia · Figure–ground (perception)](https://en.wikipedia.org/wiki/Figure%E2%80%93ground_(perception))，IconMode 的默认移动方式与 gridSize 对 spacing 的覆盖出自 [Qt 文档 · QListView](https://doc.qt.io/qt-6/qlistview.html)，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QListView](https://doc.qt.io/qt-6/qlistview.html)：viewMode、gridSize、spacing 与 movement 各属性的约定。
- [Qt 文档 · QListWidget](https://doc.qt.io/qt-6/qlistwidget.html)：最省事的图标列表容器。

缩略图靠选区立起来了，文字靠什么立起来呢？下一篇咱们看字号层级。
