---
title: "去掉表格里的线：共同区域、连续性与行列误读"
description: "用 QTableView 关掉网格线、开交替行色做对照：线替眼睛做了什么，去掉之后哪几处会开始串行，以及交替行色接住了多少。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 去掉表格里的线：共同区域、连续性与行列误读

您跟着上一篇认识了共同区域和连续性，这一篇咱们把它们放进一张真实的表格里。咱们学完之后，您会用 `setShowGrid` 和 `setAlternatingRowColors` 做出两个版本的对照窗口，也能判断自己的表格去了线之后，行列会不会开始串了。本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过，打印的结果是笔者机器上的真实输出，行为的文档核对以 [Qt 文档 · QTableView](https://doc.qt.io/qt-6/qtableview.html) 为准。

## 线替眼睛干了什么活

表格默认是画网格线的，QTableView 的 showGrid 属性默认为 true。咱们值得停下来想想线干了什么：相邻的两列数字离得近，单靠接近性就把它们拉成一团了，是竖线硬生生把列切开了。行的方向也一样，相邻的两行离得近，是横线把行隔开了。而连续性帮的也是同一类的忙，一条笔直的线从上贯到下，读者的视线就顺着它走，不会在中途滑进隔壁的列里去。

线的问题是它们太吵了。几十行乘几列的表格里，网格线加起来的墨迹比数据本身还多，咱们扫的是数据，可满眼都是线的交叉点。于是不少设计稿都把线去了，用别的办法补上分组的信息。

## 对照实验：去线，再补底色

笔者建了一个六行两列的小表，装的是设备通道的电压读数。程序把开关前后的两个属性各打印一遍，代码的关键部分是这样的：

```cpp
QTableView table;
auto* model = new QStandardItemModel(6, 2, &table);
model->setHeaderData(0, Qt::Horizontal, QStringLiteral("通道"));
model->setHeaderData(1, Qt::Horizontal, QStringLiteral("电压（伏）"));
const double volts[] = {3.28, 3.31, 3.25, 0.04, 3.29, 3.27};
for (int row = 0; row < 6; ++row) {
    model->setItem(row, 0, new QStandardItem(QStringLiteral("CH%1").arg(row)));
    model->setItem(row, 1, new QStandardItem(QString::number(volts[row], 'f', 2)));
}
table.setModel(model);

printf("before: showGrid = %s, alternatingRowColors = %s\n",
       table.showGrid() ? "true" : "false",
       table.alternatingRowColors() ? "true" : "false");
table.setShowGrid(false);
table.setAlternatingRowColors(true);
printf("after : showGrid = %s, alternatingRowColors = %s\n",
       table.showGrid() ? "true" : "false",
       table.alternatingRowColors() ? "true" : "false");
```

笔者跑出来的输出是这样的：

```text
before: showGrid = true, alternatingRowColors = false
after : showGrid = false, alternatingRowColors = true
```

两个默认值您也看到了：网格线是开着的，交替行色是关着的。`setShowGrid(false)` 把线撤掉了，`setAlternatingRowColors(true)` 让相邻两行的底色深浅交替，交替用的颜色对应调色板里的 AlternateBase 角色。角色的用法咱们在第 14 篇里讲过了，链接给您：[《给颜色分配用途：窗口调色板 QPalette 和系统主题》](/gui/04-type-color-order/14-qpalette-and-themes)。

> 配图待制作：读者看到的表格的三种状态（对照：带网格线的默认版、只去线的版、去线加交替行色的版）

## 什么时候会串行

线撤掉了之后，您拿自己的眼睛当仪器，把数据逐格地读上一遍，就能摸到串行的边界在哪了。列的方向上，两列的内容离得近、又都是同样格式的数字，没有竖线的话，眼睛容易从上一行的一列滑到同一行的另一列去。列越排越多了，列宽越拉越大了，滑得也就越勤了。行的方向上，行高要是参差了，或者某一行的文字折了行，底下又没有横线给您垫着，读者的视线就容易跳到隔壁行去。

交替行色接住的正是行的方向。相邻两行的底色深浅不同，共同区域把每行圈成了一条色带，读者的眼睛沿着色带走就不容易跳到隔壁行去。列的方向它帮不上忙，所以去了线之后，列与列的间距咱们要主动拉开一点，或者咱们把表头跟数据对得更齐。数值那一列要是讲究逐位的对齐，那是第 8 篇的题目，这里咱们把位置留出来就行。

串不串行还取决于数据本身的长相。六行两列的电压表，去了线之后笔者盯着读了几遍也没有串。可要是几十行的表、五六列的宽，中间还夹着空的单元格，没有线也没有交替色的表格就真的会读丢行了。这样的判断咱们不写成硬性的条文，您拿着自己的数据各试一版，串了就补回一种分隔手段，不串的话线就省下了。

> 配图待制作：读者看到的容易串行的表格（对照：多列无间隔无分隔的去线版与加了交替行色的同表）

## 官方文档参考

行为笔者以 [Qt 文档 · QTableView](https://doc.qt.io/qt-6/qtableview.html) 核对，showGrid 默认为 true 的说法出自该页属性表，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QTableView](https://doc.qt.io/qt-6/qtableview.html)：showGrid 与 gridStyle 属性的默认值和用法。
- [Qt 文档 · QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)：给视图喂数据的最简模型。

表格的行列稳住了，下一篇咱们看另一种二维排布：缩略图阵列里的选区，怎么靠图形与背景的关系立起来。
