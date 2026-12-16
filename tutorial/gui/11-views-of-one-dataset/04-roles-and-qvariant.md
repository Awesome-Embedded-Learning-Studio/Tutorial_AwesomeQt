---
title: "一条记录怎样提供文字、图标和排序值：数据角色与 QVariant"
description: "咱们对同一格照片数据按不同角色各取一次，看看展示文字、悬停提示、对齐方式和排序用的原始值各走哪条通道，也把 QVariant 装过什么交代清楚。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 一条记录怎样提供文字、图标和排序值：数据角色与 QVariant

您上一篇已经见过 `data()` 里那个按列分发的 `switch`，这一篇咱们把另一个方向的分发讲全：同一格数据，问的角色不同，答的东西也不同。窗口要显示的是排好版的文字，悬停要的是一段提示，排序要的是不经过排版的原值，这些要求全都涌向 `data()` 这么一个函数，靠的是角色参数来分辨。您读完会明白 `data()` 的两个参数各自管什么，也会知道 `QVariant` 为什么能把这么多种回答装进同一个返回值。

## 一格数据，多条通道

角色是给同一格数据开的多条通道。展示用的文字走 `Qt::DisplayRole`，悬停的提示走 `Qt::ToolTipRole` 的通道，对齐的方式走 `Qt::TextAlignmentRole`，排序和自用的原值走 `Qt::UserRole`，想给格子配个小色块的话还有 `Qt::DecorationRole`。文档把这组枚举归在 [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html) 的 `Qt::ItemDataRole` 一节里，`Qt::UserRole` 的值是 0x0100，咱们对照 Qt 6.9.1 源码里 `qnamespace.h` 第 1520 行核过，自己的角色从它往后排就是了，免得占用了内置角色留出的号段。

咱们在自己的 `PhotoModel` 里，把大小格子的回答按角色分了工，各是各的：

```cpp
if (role == Qt::DisplayRole)
    return QStringLiteral("%1 字节").arg(photo.size_bytes);
if (role == Qt::TextAlignmentRole && index.column() == 2)
    return static_cast<int>(Qt::AlignRight | Qt::AlignVCenter);
if (role == Qt::UserRole)
    return photo.size_bytes; // 排序要的是原始值，不经过字符串
```

您看同一个格子，展示给用户看的是“1809408 字节”，交给排序的却是 1809408 这个数本身的。要是排序也走排好版的字符串，按文字从小到大排的话，“1809408 字节”反而排到了“961340 字节”的前头（两个数是 1 号照片和 0 号照片的大小），大小那一列就排乱了。这是 `UserRole` 在这一卷里的头一个用处，后面的[《排序和筛选以后，把屏幕上的行号映射回原始数据》](/gui/11-views-of-one-dataset/08-map-rows-back-through-proxy)那一篇，排序靠的还是它。

## 取出来看一眼

咱们对着 1 号照片的大小和时间两格，把几个角色的回答原样打出来：

```cpp
static void printRole(const QModelIndex& index, int role, const char* label)
{
    const QVariant value = index.data(role);
    std::printf("%-14s type=%-9s ", label, value.typeName());
    if (value.typeName() == QByteArrayLiteral("int"))
        std::printf("value=0x%x\n", value.toInt());
    else if (value.typeName() == QByteArrayLiteral("qlonglong"))
        std::printf("value=%lld\n", static_cast<long long>(value.toLongLong()));
    else
        std::printf("value=%s\n", value.toString().toUtf8().constData());
}
```

示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，看到的输出是这样：

```text
DisplayRole    type=QString   value=1809408 字节
ToolTipRole    type=QString   value=晚上的渡轮（IMG_2042.jpg）
拍摄于 2026-05-01 19:22
TextAlignRole  type=int       value=0x82
UserRole       type=qlonglong value=1809408
DisplayRole    value=2026-05-01 19:22
UserRole       type=qlonglong value=1777634520
```

对齐的格子答出来的是整数，咱们把 0x82 分解开来看，是水平右对齐加垂直居中两个标志合在一起的值。时间的格子更有意思了，展示的是排好的字符串，排序值是 1777634520 这样的秒数，两种回答是互不打扰的。没被问到的角色返回空的 `QVariant` 就行了，模型不必样样都答全的，文档的原话也这么说。

写的方向也是按角色分的道。`setData()` 收到的默认角色是 `Qt::EditRole`，视图的委托编辑完一格，把新的值连同这个角色递了回来，模型认了这个角色才去改数据，它和显示用的 `DisplayRole` 是两条分开的道，咱们在 `setData()` 的开头就把它拦下了。要是拿不准自己的模型都答过哪些角色，文档给的 `itemData()` 能把一格上所有答过的角色一次收走，调出来看一眼就清楚了。

自定义的角色从 `Qt::UserRole` 的 0x0100 往后排就行，咱们在这一卷里只用到 `UserRole` 本身，要给自己的模型开一条私有的通道，从 `Qt::UserRole + 1` 起编就是了。取值的时刻咱们心里也要有数，视图每画一轮的界面，`data()` 就被一格一格地问过去，问题又密又频的，回答里咱们干不得重活的，算好的东西留在 `photos_` 里，`data()` 只做分发的活儿，模型的滚动和刷新才顺得起来。

这些通道在界面上是有看得见的效果的。悬停提示就是一条通道的产出，咱们把鼠标在大小那一栏上停一停的话，视图就拿着 `ToolTipRole` 的回答弹出一小块的浮层，文件名和拍摄时间都摆在了上面。角色的好处省下了存储：同一份记录不用为显示存一份，提示和排序的事情也各不用再存一份，几份的答案全从 `photos_` 里的一条记录里现算了出来。

> 配图待制作：咱们把鼠标停在大小一栏上时弹出的悬停提示浮层（对照：同一格数据在表格里的展示文字）

## QVariant：一格一物，装什么都行

`data()` 的返回类型是 `QVariant`，它像个能换内容的盒子，咱们这回装字符串，下回装 64 位的整数，再下回装时间点也是可以的。三样东西咱们各装了一回，类型名原样打了出来：

```text
QVariant: QString / qlonglong / QDateTime
count as string: 961340
```

要取回本来的类型用 `value<T>()`，要个通用的读法用 `toString()`，装的是数字它就转成数字的文字。`DecorationRole` 的通道也借这个盒子装颜色，视图拿到里面装着的 `QColor` 就画一小块的色样，咱们拿 `QStandardItem` 试了一回，类型名和颜色值都如约地出来了：

```text
DecorationRole: type=QColor color=#008080
```

咱们自己的 `PhotoModel` 没有实现 `DecorationRole`，格子也就保持了素面的样子，哪天您想给照片配缩略图了，往这个角色里装东西的路数跟今天的是完全一样的。

## 官方文档参考

- [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)：`data()` 按角色取值与 `Qt::ItemDataRole` 各角色的分工，笔者核对的是 Qt 6 文档当前版本。
