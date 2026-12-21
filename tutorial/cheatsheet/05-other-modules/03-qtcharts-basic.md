---
title: "QtCharts 速查"
description: "折线、柱状、饼图怎么创建，坐标轴怎么配，主题、动画、图例和缩放怎么设，咱们按用法逐个讲。"
classes:
  - QChart
  - QChartView
  - QLineSeries
  - QBarSeries
  - QPieSeries
  - QValueAxis
  - QBarCategoryAxis
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QtCharts 速查

QtCharts 的用法有一个固定的套路，您 new 一个系列来装数据，把它挂到 QChart 的上面，配好了坐标轴，交给 QChartView 替您显示，视图是您摆进布局里的。本页把这个套路拆成几个常用的用法，折线、柱状、饼图咱们各讲一段，坐标轴、主题、图例和缩放跟着往后排的。所有权、默认轴、右键缩放这些行为上的细节，咱们都放在了手册页里。

## 创建一张折线图

系列装您的数据，图表挂您的系列，视图替您管显示，三层是各管各的：

```cpp
#include <QChartView>
#include <QChart>
#include <QLineSeries>

auto *series = new QLineSeries();
*series << QPointF(0, 120) << QPointF(1, 135) << QPointF(2, 148);

auto *chart = new QChart();
chart->addSeries(series);
chart->createDefaultAxes();

auto *view = new QChartView(chart);  // chart 的所有权归视图
view->setRenderHint(QPainter::Antialiasing);
```

`createDefaultAxes()` 按数据的范围造好了坐标轴，原型阶段的您用它就够了。抗锯齿的那句让折线是平滑的，不加的话线画出来是锯齿的。系列和 chart 的所有权都被接走了，您不用自己释放。

## 柱状图：QBarSet 加 QBarSeries

一组柱子在您手里是一个 QBarSet，几个组塞进了 QBarSeries 就并排画出来了：

```cpp
#include <QBarSeries>
#include <QBarSet>
#include <QBarCategoryAxis>

auto *eng = new QBarSet("Engineering");
auto *mkt = new QBarSet("Marketing");
*eng << 85 << 92 << 98 << 105;
*mkt << 55 << 60 << 58 << 65;

auto *series = new QBarSeries();
series->append(eng);
series->append(mkt);

auto *axisX = new QBarCategoryAxis();
axisX->append(QStringList() << "Q1" << "Q2" << "Q3" << "Q4");
```

想要堆叠总量的您把 QBarSeries 换成 QStackedBarSeries，其余的代码是不动的。set 被系列接走了，同一个 set 加进两个系列是加不进去的。

## 饼图：QPieSeries 和切片

append 传您的标签和数值，返回的是切片的指针，您要的强调和标签都在切片上改：

```cpp
#include <QPieSeries>
#include <QPieSlice>

auto *series = new QPieSeries();
auto *slice = series->append("Engineering", 40);
series->append("Marketing", 25);
series->append("Sales", 20);

series->setHoleSize(0.35);       // 0 到 1 之间，设了就是环形图
slice->setExploded(true);        // 这一片弹出来一截
slice->setLabelVisible(true);
```

数值是您填的原始值，比例是 Qt 替您算的，`slice->percentage()` 读出来的是小数。传进去的值要是 NaN 或者 Inf，append 返回的就是空指针。

## 坐标轴：addAxis 加 attachAxis

`createDefaultAxes()` 不够您用的时候，您就手动造轴，两步把它们接起来的：

```cpp
#include <QValueAxis>

auto *axisY = new QValueAxis();
axisY->setRange(0, 200);
axisY->setTickCount(5);
axisY->setLabelFormat("%d");
axisY->setTitleText("销售额（万元）");

chart->addAxis(axisY, Qt::AlignLeft);   // 轴进图表
series->attachAxis(axisY);              // 系列关联轴
```

两句缺了任何一句，系列都不认这根轴的。柱状图的横轴用的是 QBarCategoryAxis，写法在上一节里已经给过了。每个系列都要您各自 attach 一次，您要让多个系列共享一根轴也是允许的。

## 主题与动画

`setTheme` 一句就换了一整套的配色，八种主题咱们都数过，QChart 的头文件里列着它们：

```cpp
chart->setTheme(QChart::ChartThemeDark);
chart->setAnimationOptions(QChart::SeriesAnimations);
chart->setAnimationDuration(1000);
```

切换主题会把您调过的颜色盖回去，改某条线的颜色的话，您的 setPen 要写在 setTheme 以后才保得住。动画有系列、坐标轴和全部的三档，数据每秒刷新的监控界面您把动画关了，不然每次的更新都播一遍。

## 图例

图例是挂在 chart 上的，位置和对齐随您调：

```cpp
chart->legend()->setVisible(true);
chart->legend()->setAlignment(Qt::AlignBottom);
chart->legend()->setMarkerShape(QLegend::MarkerShapeCircle);
```

图例里的名字来自系列的 `setName()`，您改了名字图例就跟着换，各个系列的颜色是 Qt 自动分配的。

## 框选缩放

您在视图上开了橡胶带，用户拖框就放大了：

```cpp
view->setRubberBand(QChartView::RectangleRubberBand);
// 水平或竖直方向缩放用 HorizontalRubberBand / VerticalRubberBand
```

用户的左键在绘图区里拖了框，松开了就放大到框住的范围。您把右键当恢复键用的只有单轴的两档，RectangleRubberBand 下您的右键是没有任何效果的。

## 更新数据点

滚动窗口一类的实时曲线，您用 `replace()` 换掉头部的点，别 clear 了再重新填：

```cpp
series->replace(0, newX, newY);      // 换下标 0 的点
series->remove(0);                   // 或者删掉头部的点
series->append(newX, newY);          // 尾部追加
```

`replace` 只动了下标给的那个点，发的是 `pointReplaced` 的增量信号，clear 加 append 是整条曲线重画的。数据点上的悬停和点击不用您写事件，连 QXYSeries 的 `hovered` 和 `clicked` 就行。

## 速览

| 用法 | 关键调用 | 效果 |
| --- | --- | --- |
| 折线图 | `QLineSeries` + `addSeries` + `createDefaultAxes` | 数据点连成折线 |
| 柱状图 | `QBarSet` + `QBarSeries` | 各组柱子并排 |
| 堆叠柱状 | `QStackedBarSeries` | 各组柱子叠起来 |
| 饼图 | `QPieSeries::append(label, value)` | 返回切片指针 |
| 数值轴 | `QValueAxis` + `addAxis` + `attachAxis` | 连续数值刻度 |
| 分类轴 | `QBarCategoryAxis` | 横轴显示类别名 |
| 主题 | `chart->setTheme(...)` | 换整套配色 |
| 动画 | `chart->setAnimationOptions(...)` | 数据或坐标轴过渡 |
| 图例 | `chart->legend()` | 系列名和颜色标记 |
| 缩放 | `view->setRubberBand(...)` | 拖框放大 |
| 悬停 | `series` 的 `hovered` 信号 | 拿到命中的数据点 |

## 另见

- [手册：QtCharts](/beginner/05-other-modules/03-qtcharts-basic)，所有权、默认轴、主题盖颜色和右键缩放的行为。
- [教程：用 Qt Charts 比较趋势与分布，辨认截断坐标轴造成的误读](/gui/21-database-report-print/05-charts-trend-and-distribution)，折线和柱状各配哪种问题。
- [文档：QLineSeries（Qt 6）](https://doc.qt.io/qt-6/qlineseries.html)，[QBarSeries](https://doc.qt.io/qt-6/qbarseries.html)，[QPieSeries](https://doc.qt.io/qt-6/qpieseries.html)，[QValueAxis](https://doc.qt.io/qt-6/qvalueaxis.html)，[QBarCategoryAxis](https://doc.qt.io/qt-6/qbarcategoryaxis.html)。
- [文档：Qt Charts 模块（Qt 6）](https://doc.qt.io/qt-6/qtcharts-index.html)
