---
title: "列宽、隐藏列和排序提示：QHeaderView 的取舍"
description: "把四档 ResizeMode 配在同一张表上，拖宽一列看别人的反应，藏一列看空间的去向，排序提示立起来再撤下去。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 列宽、隐藏列和排序提示：QHeaderView 的取舍

表格的列宽看起来是小事，配错了的体验是具体的：内容长的列被截成了省略号，您想拖宽它却又拖不动，或者一拖起来的时候，别的列就全跟着乱挤了。这些行为都归表格的横向表头 QHeaderView 管，它给每一列配的档位决定了列宽归哪一档管。这一篇咱们把四档 ResizeMode 配在同一张相册表上，咱们把列拖一拖、藏一藏、立一个排序提示再撤掉它，每一步的列宽像素咱们都打印出来给您看。您读完这一篇，会给自己的表格挑档位了，也知道拖宽一列的时候别的列各自会怎么反应。本篇的输出出自笔者在 Qt 6.12.0（Linux）上编译运行的工程，列宽的像素数随字体和主题而变，档位的行为本身与版本无关，笔者另在 Qt 6.9.1 的文档上核对了同样的说明。

## 四档 ResizeMode，各听各的

咱们用 `setSectionResizeMode()` 给列配档，四档的名字和脾气，官方文档 QHeaderView 一页的枚举表写得很清楚，咱们挑着说。Interactive 是默认的档，您拖得动，咱们用 `resizeSection()` 也改得动，初始宽度取的是 defaultSectionSize。Fixed 档您拖不动，程序倒是改得动，适合大小、日期这类不该长的列。Stretch 档会自动把剩余的空间吃满，您和程序都改不动它，咱们把它放在最后一列凑满整行正合适。ResizeToContents 档按整列的内容算出一个合适的宽度，您和程序都改不动它，标题、文件名这类长短不齐的文字列配它最合适。咱们给相册表配的方案是这样的：

```cpp
QHeaderView* header = photo_table_->horizontalHeader();
// 每列一个档位：可拖、随内容、固定、抢剩余空间。
header->setSectionResizeMode(0, QHeaderView::Interactive);
header->setSectionResizeMode(1, QHeaderView::ResizeToContents);
header->setSectionResizeMode(2, QHeaderView::Fixed);
header->resizeSection(2, 120);
header->setSectionResizeMode(3, QHeaderView::Stretch);
```

配完以后咱们打印各列的宽度，再把文件名列拖宽了，看看是谁让了位：

```text
-- 四列各按自己的档位排好以后 --
  第0列宽度 100 像素
  第1列宽度 55 像素
  第2列宽度 120 像素
  第3列宽度 423 像素
-- 文件名列拖到300像素以后 --
  第0列宽度 300 像素
  第1列宽度 55 像素
  第2列宽度 120 像素
  第3列宽度 223 像素
```

这一段的列宽像素数是随机器而异的，咱们后面贴的输出也一样随机器而异。

您看这两段输出的差就明白了档位的分工。文件名列的档是 Interactive，从 100 拖到 300 的时候，它自己变宽了，Stretch 档的拍摄时间列从 423 缩到了 223，内容列和固定列您看起来也就纹丝没动了。窗口一共就那么宽，多出来的一定从 Stretch 列身上扣，这就是为什么咱们常把最不重要的列放在最后配 Stretch。ResizeToContents 有一笔开销要交代给您，它算宽度时要扫过整列的内容，官方文档写明了数据来自整列，大表上配这一档的话您要掂量，数据一多的话，宽度的计算量也就跟着上去了。

## 藏一列，空间有去处

列太多放不下的时候，咱们就把用户暂时不看的列藏起来，用的是 `setSectionHidden()`。藏是显示层的动作，模型里的数据一个字没少的，程序照常还是能读到的，要显示回来的话调 `showSection()` 就行了。咱们的实验把标题列藏了，打印的结果是这样的：

```text
-- 藏掉标题列以后 --
  第0列宽度 300 像素
  第2列宽度 120 像素
  第3列宽度 278 像素
  标题列隐藏了吗：是，隐藏列数：1
```

标题列从打印里消失了，它省下的宽度跑到了 Stretch 档的拍摄时间列身上，从 223 涨到了 278。列号这里有一处您要小心的，`setSectionHidden()` 和 `sectionSize()` 收的都是逻辑列号，也就是模型里的列号，用户要是拖动过列的顺序，屏幕位置和逻辑号就对不上了，文档里另有一套 visualIndex 是管屏幕位置的，咱们混用两者就会藏错列。

## 排序提示立起来，也撤得下去

表头上的小箭头就是排序提示，它自己是不排序的，只是把当前按哪列排显示给用户看的，真正排序的是上一篇咱们接的 QSortFilterProxyModel，用户点表头想让它联动排序的话，走的是 `setSortingEnabled()` 加代理的接法。提示的开关在表头手里：

```cpp
QHeaderView* header = photo_table_->horizontalHeader();
header->setSortIndicatorShown(true);
header->setSortIndicator(2, Qt::DescendingOrder);
header->setSortIndicator(-1, Qt::AscendingOrder);
```

排序指示默认是不显示的，`setSortIndicatorShown(true)` 把它打开的，`setSortIndicator(2, Qt::DescendingOrder)` 把箭头指到了大小列的降序上，发出去的信号是 `sortIndicatorChanged`，排序的活儿您在信号里接到代理身上做。撤掉的写法是把列号传 -1，咱们的实验打印了两遍状态：

```text
  排序提示在第2列，方向 1
  撤掉以后，排序提示在第-1列
```

方向里的 1 是 Qt::DescendingOrder 的值，撤掉以后列号回到了 -1，跟代理的 `sort(-1)` 正好接得上，表头说没有排序了，代理就回到数据的自然顺序。 Qt 6.1 起还有个叫 sortIndicatorClearable 的属性，咱们开了它的话，用户在同一列上连点了两轮，箭头就自己撤了，这个 since 标注笔者在官方文档的属性表上核对过。

> 配图待制作：咱们同一张表格拖宽文件名列前后的对照（对照：Stretch 档的拍摄时间列让出空间的次序）

## 官方文档参考

- [Qt 文档 · QHeaderView](https://doc.qt.io/qt-6/qheaderview.html)：ResizeMode 各档的语义、sortIndicator 相关属性与逻辑列号和屏幕位置的分别，笔者打开核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QTableView](https://doc.qt.io/qt-6/qtableview.html)：`setSortingEnabled()` 与默认表头的说明。
- [排序和筛选以后，把屏幕上的行号映射回原始数据](/gui/11-views-of-one-dataset/08-map-rows-back-through-proxy)：排序提示背后的真排序归代理模型管，接法在那一篇里。
- [把校验放进单元格编辑器：委托、提交与回退](/gui/11-views-of-one-dataset/10-delegate-validate-commit-revert)：列的显示归表头管，列的内容归委托管，两件事正好接得上。
