---
title: "QtCharts：系列、坐标轴、主题和缩放"
description: "系列和坐标轴的所有权归谁、createDefaultAxes 会不会清掉配好的轴、setTheme 会不会盖掉调过的颜色、右键缩放在哪种模式里才生效。行为对照 Qt 6.9.1 源码。"
classes:
  - QChart
  - QChartView
  - QLineSeries
  - QBarSeries
  - QPieSeries
  - QValueAxis
  - QBarCategoryAxis
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QtCharts：系列、坐标轴、主题和缩放

QtCharts 把您的数据装在系列里，折线用的是 QLineSeries，柱状用的是 QBarSeries，占比用的是 QPieSeries。QChart 管的是图表本身，您把系列挂到它的上面。坐标轴的话，数值用的是 QValueAxis，分类用的是 QBarCategoryAxis。显示交给的是 QChartView，它是从 QGraphicsView 继承来的。咱们本页讲的几处，都是这套四层结构接起来时会出岔子的地方。

创建一段折线图您只需要这几行：

```cpp
#include <QChartView>
#include <QChart>
#include <QLineSeries>

auto *series = new QLineSeries();
*series << QPointF(0, 120) << QPointF(1, 135) << QPointF(2, 148);

auto *chart = new QChart();
chart->addSeries(series);
chart->createDefaultAxes();

auto *view = new QChartView(chart);  // chart 的所有权从此归视图
view->setRenderHint(QPainter::Antialiasing);
```

## addSeries 接走了所有权，removeAllSeries 还会顺手删掉

您 new 出来的系列传给了 `addSeries()`，它就成了图表的孩子，它的析构跟着图表走，您自己不用去 delete。源码里加进列表之后的是一句 `series->setParent(this)`，旁边的注释写着 take ownership（`chartdataset.cpp:89`）。坐标轴也是同样的待遇，`addAxis()` 的里面就是 `axis->setParent(this)`（`chartdataset.cpp:121`）。

分家的时候两条路的待遇是不一样的。`removeSeries()` 只是把所有权还给您，源码里写的是 `series->setParent(0)`（`chartdataset.cpp:149`），对象还是活的，您接着用是没问题的。`removeAllSeries()` 走的路是逐个把系列交给 `removeSeries()`，随后又 delete 了它们（`qchart.cpp:275–282`），出来的时候系列已经没了。您要是留着 QLineSeries 的指针，回头还想往里 append 的话，访问到的就是悬空指针了。所以想复用系列的话，您走的是 `removeSeries()`，批量清空并且确定不要了，您再用 `removeAllSeries()` 收尾。

视图对 chart 也是接管的。构造的文档写着 the ownership of the chart is passed to the chart view（`qchartview.cpp:62`），视图析构的时候连着图表一起删了（`qchartview.cpp:74`）。您调 `setChart()` 换图表的时候，旧的那个它只松手不删，文档要您自己把旧的删掉，不然就漏了（`qchartview.cpp:92`）。还有一条小的：只传 parent 构造 QChartView 的时候，它自己 new 一个默认的 QChart 出来（`qchartview.cpp:284–286`），所以 `view->chart()` 永远有东西可拿。

## 系列没挂轴，画出来的是它自己撑满的样子

您加了两个系列，只给头一个挂了轴，第二条线画出来就压扁了，跟坐标轴的刻度对不上。文档在 `addSeries()` 的说明里写得直白，新加的系列默认不挂到任何轴上，显示之前要是还没有轴挂上去的话，它画出来的样子就当自己有一组正好撑满绘图区的轴（`qchart.cpp:243–249`）。在您画的同一张图上，挂了轴的系列用的是轴的范围，没挂的系列用自己的范围，两套刻度摆在一起了，图就读歪了。

挂轴本身咱们也说一句。`attachAxis()` 的检查是严的，轴还没有 `addAxis()` 进图表的时候，图表给您打出一条 “Can not find axis on the chart” 的警告，然后就把您拒绝了（`chartdataset.cpp:198–200`）。所以顺序是两步，`chart->addAxis(axis, Qt::AlignLeft)` 把您的轴放进图表，`series->attachAxis(axis)` 再把您的系列关联过去，缺了哪步系列都不认这根轴。

## createDefaultAxes 把您配好的轴全部清掉再重来

`createDefaultAxes()` 的名字听着温和，您进去看它做的第一件事是 `deleteAllAxes()`（`chartdataset.cpp:315–316`），您以前 `addAxis()` 的、手动配好了范围和刻度的轴，全部删光了。然后它按现有系列的类型造新轴，造好一根挂到所有的系列上，范围用的是所有系列的极值合起来的（`chartdataset.cpp:366–368`）。

所以这句的用法您记成 “初始化的时候调一次” 就够了，头一个系列加完了就调它，后面的系列再各自 `attachAxis()` 上去，这一步就收了。图配到一半您再调它的话，您配好的刻度、格式、标题就一起没了。

## setTheme 把您调过的颜色盖回去

您给某条线 setPen 调好了粗细和颜色，转头 `chart->setTheme(QChart::ChartThemeDark)` 一调的话，线的颜色就成了主题指定的颜色。`setTheme()` 走到了主题管理器那里，对每个系列调 `initializeTheme` 的时候，最后一个参数传的是 true（`chartthememanager.cpp:64–66`）。这个 true 在 QLineSeries 里的分叉是这样的：

```cpp
if (forced || QChartPrivate::defaultPen() == m_pen) {
    QPen pen;
    pen.setColor(colors.at(index % colors.size()));
    pen.setWidthF(2);
    q->setPen(pen);
}
```

（`qlineseries.cpp:149–156`）forced 为真的时候，不管您改没改过画笔，主题的颜色都直接写回去了。

所以配色要跟主题配合的话，您把顺序排成 setTheme 在以前、setPen 在以后。反过来调的话，您的颜色只有被盖回去的份。饼图和柱状的主题上色走的也是同一个 forced 参数（`qpieseries.cpp:1016`、`qabstractbarseries.cpp:1157`），待遇是一样的。

## 右键恢复缩放，只在单轴模式里生效

您调了 `setRubberBand(QChartView::RectangleRubberBand)`，按住您的左键在绘图区里拖一个框，松开的时候图表就放大到了框住的范围，这套行为本身是可靠的。按下那一步有个条件的，光标要落在绘图区（plotArea）的里面橡胶带才启动，落在图例或者标题上拖的话，走的是 QGraphicsView 的普通路径（`qchartview.cpp:143–158`）。

右键的那半边咱们对着源码看。松开的处理里，右键走的是一个单独的分支（`qchartview.cpp:223–240`），注释写着单轴模式下没有现成的 API，办法是造一个比绘图区更大的矩形再 `zoomIn()`。它造的这个更大的矩形，只有单轴的模式下才造得出来，对应的 flag，一个是单轴的 VerticalRubberBand，另一个是横轴的 HorizontalRubberBand（`qchartview.cpp:227–238`）。您设的是 RectangleRubberBand，两个 flag 您都没有设，事件被 accept 了，什么都不发生。函数头上的文档却写着松开右键视图会缩小（`qchartview.cpp:198–199`），文档和代码在这里是对不上的，咱们把两边都摆在您面前。框选缩放配右键恢复的话，您选的是单轴模式才能成。

## NaN 和 Inf 的数据进不了图

传感器断线的时候您往 `append()` 里塞了 `nan`，运行时终端打出了一行 “Ignored NaN, Inf, or -Inf value.”，图上却看不到任何的异常。检查是在一个内联函数里做的，NaN、Inf、负 Inf 的检查一律返回 false（`charthelpers_p.h:20–26`），调用方对 false 的处理就是丢弃加警告，系列的点列表里没有它的位置。

QPieSeries 的 `append(label, value)` 更安静一点，值非法的时候它返回的是空指针，连警告都省了（`qpieseries.cpp:523–530`）。所以饼图的切片您要是拿返回值接着 setExploded，碰到脏数据的话这一步就在空指针上炸了。接收外部数据进图表的入口，咱们建议您自己过滤一遍，或者至少留意它的警告输出。

## 饼图的切片归系列管，百分比是算出来的

`series->append("Engineering", 40)` 返回的是切片的指针，切片的归属也走了 `setParent(this)`（`qpieseries.cpp:557`），系列的析构带着切片走了。您拿到指针做的是强调类的操作，您调 `setExploded(true)` 的话就把这一片弹出了一截，标签和颜色也都是要在切片上改的。

`slice->percentage()` 读出来的是小数比例，它存的是最近一次计算的结果，系列在汇总数据的时候逐片写入了 `value() / sum`（`qpieseries.cpp:878`）。您改了一个切片的数值，百分比就在下一次汇总的时候更新，打印的时机太早的话您拿到的是旧值。还有一个边界您要知道，`setHoleSize()` 传超出 0 到 1 的值也不会出错，`qBound` 把它夹回了范围内（`qpieseries.cpp:689–692`），您想要环形图，写 0.35 就是了。

## 同一个 QBarSet 加两次，加不进去

QBarSeries 的 `append(set)` 成功之后是 `set->setParent(this)`（`qabstractbarseries.cpp:437`），柱子组的析构跟着系列走了。私有的 `append` 开头有一个检查，set 已经在列表里或者是个空指针的话，直接返回的就是 false（`qabstractbarseries.cpp:936–939`），公开的 `append` 拿到 false 就不打扰您了，它的返回值是 void。

结果就是重复添加悄悄地失败了。您在两个系列的代码里复用同一个 QBarSet，头一个系列把它接走了，第二个的 `append()` 静默地返回 false，图上那组柱子就不见了。一组数据想出现在两张图上的话，QtCharts 给您的路是建两个 QBarSet 各填一遍，复用是不行的。

## 悬停和点击的信号是现成的

数据点上的交互您不用自己写事件过滤，QXYSeries 声明了五个鼠标信号，`hovered(const QPointF &point, bool state)` 进出的时候都发，state 告诉您的是进还是出，`clicked`、`pressed`、`released`、`doubleClicked` 带的参数都是命中的那个点（`xychart/qxyseries.h:155–160`）。您 connect 一个 `hovered` 弹个提示框，几行就够了：

```cpp
connect(series, &QLineSeries::hovered, this,
        [](const QPointF &point, bool state) {
            if (state)
                QToolTip::showText(QCursor::pos(),
                                   QString("(%1, %2)").arg(point.x()).arg(point.y()));
        });
```

信号带的是数据坐标，您把它换算回屏幕位置的时候用的是 QChartView 的 `mapFromScene()`，图缩放平移过了之后这层换算照样是对的。

## 另见

- [速查：QtCharts](/cheatsheet/05-other-modules/03-qtcharts-basic)，三种图表、坐标轴、主题和缩放的速查卡。
- [教程：用 Qt Charts 比较趋势与分布，辨认截断坐标轴造成的误读](/gui/21-database-report-print/05-charts-trend-and-distribution)，折线和柱状各配哪种问题。
- [手册：QSqlDatabase 数据库](/beginner/05-other-modules/01-qtsql-database)，图表背后常见的数据来源。
- [文档：QLineSeries（Qt 6）](https://doc.qt.io/qt-6/qlineseries.html)，[QBarSeries](https://doc.qt.io/qt-6/qbarseries.html)，[QPieSeries](https://doc.qt.io/qt-6/qpieseries.html)，[QValueAxis](https://doc.qt.io/qt-6/qvalueaxis.html)，[QBarCategoryAxis](https://doc.qt.io/qt-6/qbarcategoryaxis.html)。
- [文档：Qt Charts 模块（Qt 6）](https://doc.qt.io/qt-6/qtcharts-index.html)
