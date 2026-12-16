---
title: "增删行或批量刷新后，怎样保留用户的选区"
description: "把 beginInsertRows、beginRemoveRows 和 dataChanged 的范围写法做一遍实验，用 QPersistentModelIndex 追着记录走，看裸行号从哪一步开始指错记录。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 增删行或批量刷新后，怎样保留用户的选区

用户在咱们的相册里点选了两张照片，正打算删掉几张废片的时候，前面的一删就让选中记录的行号整体挪了位，等他抬起手来的时候，高亮还是亮着的，亮的却已经是别的照片了。咱们上一篇刚把代理模型的行号映射理顺，这一篇咱们就回到原始模型这一层来，把增删行时的通知写法、选区跟着记录走的办法一起交代给您。您读完这一篇，手里的 PhotoModel 会在任意位置插入和删除行了，两行照片的选中从删行、插行里穿了过去，咱们一行都没有丢，而且您能说清裸行号是从哪一次增删开始指错记录的。本篇的输出出自笔者在 Qt 6.12.0（Linux）上编译运行的工程，涉及选中模型和重置行为的说法，笔者在 Qt 6.9.1 的源码 `qtbase/src/corelib/itemmodels/qitemselectionmodel.cpp` 里核对过。

## 增删行的通知要成对地发

模型往视图报信的时候，靠的是成对的 begin 和 end 调用，咱们给 PhotoModel 添的插入和删除是这样的：

```cpp
void PhotoModel::insertPhotoAt(int row, const Photo& photo)
{
    // 通知的开头要写清新行落在哪个区间，end 之后视图才会来要数据。
    beginInsertRows(QModelIndex(), row, row);
    photos_.insert(row, photo);
    endInsertRows();
}

void PhotoModel::removePhoto(int row)
{
    // 删除也一样，区间写在 begin 里，end 之前视图不能碰这些行。
    beginRemoveRows(QModelIndex(), row, row);
    photos_.removeAt(row);
    endRemoveRows();
}
```

区间要写在 begin 的参数里，first 和 last 填的都是新行落在的位置，插入填的是 row 到 row，删除填的也是 row 到 row。视图收到 rowsAboutToBeInserted 这样的信号，就把手里涉及这些行号的索引提前调整好了，选择模型也是一样的，它在 rowsAboutToBeRemoved 上挂着自己的处理函数，咱们在 6.9.1 的 `qitemselectionmodel.cpp` 第 613 行附近读到了这个连接。begin 和 end 之间的数据是不能让外界碰的，因为这时的区间还没有生效，这段纪律官方文档在 QAbstractItemModel 的子类化说明里写得很重，咱们照着做就不会出事。

顺序错了会怎么样呢，begin 放到了 photos_ 已经改完之后，视图收到的行号就错了一格了，轻的后果是显示串行，重的后果是视图拿着越界的索引来 `data()` 里要数据。这个反面实验咱们没有专门做，上面的正路写法已经够本篇用的了，您想亲眼看乱子的话，把 begin 挪到 insert 后面跑一遍就明白了。

## 选区记行号还是记索引，实验见分晓

记选区的办法有两种，一种是把选中的行号存成 int，另一种是把选中的索引存成 QPersistentModelIndex。持久索引是 Qt 替咱们准备的一类索引，模型一有增删移动的话，它就跟着自己的记录搬家了，咱们查过官方文档 QPersistentModelIndex 一页，它写明自己适用于想长期保存索引的场合。咱们在实验里把两样都记上了，第 1 行和第 3 行是用 `QItemSelectionModel::Select | QItemSelectionModel::Rows` 两个标志选出来的，Select 负责不清空已有的选中，Rows 这个标志负责按整行地选，少了它的话 `selectedRows()` 会交上来一张空表，持久索引存的是 `index(1, 0)` 和 `index(3, 0)`，裸行号存的是两个 int，然后咱们删掉最前面的行，再往最前面的位置插一行，每个阶段咱们都打印一遍：

```text
-- 刚选好的时候 --
  视图选中第1行  IMG_20210815_2130.jpg (城市夜景)
  视图选中第3行  IMG_20221001_1548.jpg (山间小路)
  持久索引指到第1行和第3行：城市夜景、山间小路
  裸行号 1 和 3 记下的标题：城市夜景、山间小路
-- 删掉第0行以后 --
  视图选中第0行  IMG_20210815_2130.jpg (城市夜景)
  视图选中第2行  IMG_20221001_1548.jpg (山间小路)
  持久索引指到第0行和第2行：城市夜景、山间小路
  裸行号 1 和 3 现在指到的标题：海边栈道、海边礁石
-- 插进新的一行以后 --
  视图选中第1行  IMG_20210815_2130.jpg (城市夜景)
  视图选中第3行  IMG_20221001_1548.jpg (山间小路)
  持久索引指到第1行和第3行：城市夜景、山间小路
```

输出里最要紧的是中间的那一段。删掉了第 0 行以后，视图里的选区自己挪到了第 0 行和第 2 行，亮的还是城市夜景和山间小路，选择模型收到了删除的信号，把手里选中索引的行号改小了一格，这一步不需要咱们做任何事。裸行号那边就露馅了，1 和 3 还站在原地，指到的却已经是海边栈道和海边礁石了，您拿着它去删除或者显示详情，操作的就不是用户选的照片了。持久索引经历了删和插两轮搬家，落点又回到了 1 和 3，因为它追的是记录本身，所以记录挪一步它就跟一步。还有一种记录法咱们也值得提一句，咱们可以在增删之后拿 `mapSelectionToSource()` 或者选中的文件名重新定位，不过那是把 Qt 已经做好的跟踪再手写一遍了，除非您的选区要跨线程或者存盘，否则持久索引就够用了。

> 配图待制作：咱们实验里的删行前后，选中的高亮跟着记录挪位的示意（对照：裸行号 1 和 3 在删行前后各指到哪条记录）

## 批量刷新为什么不该整个重置

改了一批照片的标题，咱们就要往视图报数据变了，报信的写法是 dataChanged，带的参数是范围的左上角和右下角：

```cpp
emit dataChanged(index(first_row, 0), index(last_row, columnCount() - 1),
                 {Qt::DisplayRole, Qt::EditRole});
```

范围写准了的话，视图就只重画它范围里的这一段，选择模型也不会被惊动的，因为 dataChanged 报的只是数据变了，行号是不改的，选中记录的位置本来就没有动，咱们把六行的标题全改一遍再打印选区，选中的还是原来的那两行。有的朋友嫌逐段报信麻烦，批量刷新就直接 beginResetModel 加 endResetModel 了，这样的路是要当心的，模型重置的信号 modelReset 一响，选择模型会把自己的选区整个清掉的，咱们在 6.9.1 的 `qitemselectionmodel.cpp` 第 633 行附近读到了 modelReset 连接到 `QItemSelectionModel::reset` 的代码，reset 干的就是清空重来的事。选区丢了还算是小事，用户的滚动位置也一起回到了顶端，界面也会闪一下的，这些体验上的代价，换来的只是省了几行报信的代码而已，这样的交换值不值，您按自己的数据量掂量就好。

## 官方文档参考

- [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)：beginInsertRows、beginRemoveRows、dataChanged 的成对调用纪律与区间写法。
- [Qt 文档 · QPersistentModelIndex](https://doc.qt.io/qt-6/qpersistentmodelindex.html)：持久索引跟随增删移动的保证。
- [Qt 文档 · QItemSelectionModel](https://doc.qt.io/qt-6/qitemselectionmodel.html)：选中模型对行删除与模型重置的反应。
- [排序和筛选以后，把屏幕上的行号映射回原始数据](/gui/11-views-of-one-dataset/08-map-rows-back-through-proxy)：代理坐标系的行号问题在上一篇里交代过了。
- [选中的是哪条记录：QAbstractItemView 与共享选择模型](/gui/11-views-of-one-dataset/07-shared-selection-model)：选中模型的接法在那一篇里搭好了底子。
