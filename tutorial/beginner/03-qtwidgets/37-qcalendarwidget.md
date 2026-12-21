---
title: "QCalendarWidget：选中、范围和格子格式"
description: "设了选中日期为什么页面跟着翻，两头的范围怎么互相拉扯，三层日期格式按什么次序叠起来的，想自己画格子的时候覆写哪个函数。行为对照 Qt 6.9.1 源码。"
classes:
  - QCalendarWidget
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QCalendarWidget：选中、范围和格子格式

QCalendarWidget 是嵌进布局的整月日历，用户挑日子点的就是它的格子。手输日期的小框是 QDateEdit，您要的是紧凑的样子就用它，分工您到手册的 [QDateEdit 一页](/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit) 里看。

摆出它能用的样子，您只要几行，网格线是打开的，选中的日子设成今天，选择变化的信号接住就够用了：

```cpp
auto *calendar = new QCalendarWidget(this);
calendar->setGridVisible(true);
calendar->setSelectedDate(QDate::currentDate());
connect(calendar, &QCalendarWidget::selectionChanged,
        this, &TripPlanner::onDatePicked);
```

## 设了选中日期，页面跟着翻，信号跟着发

您在代码里调 `setSelectedDate(QDate(2025, 8, 20))`，日历当时显示的是 1 月，画面的月份就换成了 8 月。源码里的次序值得您看一眼，日期交给模型做了钳位（`qcalendarwidget.cpp:1166–1173`），接着整页翻到了新的年月（`qcalendarwidget.cpp:2311–2312`），最后 `selectionChanged` 是无条件发出的（`qcalendarwidget.cpp:2315`）。所以您在槽里做的联动，没有用户点击的信号也会来一趟。

钳位的用途还有一层，比最大日期还晚的日子，设进去的生效值是边界上的日子，您用 `selectedDate()` 读回来的就是它。

只想翻页、不动选中的日子，用的是 `setCurrentPage(year, month)`。它调的是 `showMonth()`，再把视图的当前格挪到了新月份的同一天，选中日期是不受影响的（`qcalendarwidget.cpp:2359–2378`）。您想在程序里保存用户上次看的是哪个月，恢复用的就是它，跳月又改选中的 `setSelectedDate` 是干不了这件事的。

## 两头的范围会互相拉扯

您给 `setMinimumDate` 一个晚于当前最大日期的日子，源码不会拒绝您，报错也是不会有的，它把最大日期直接抬到了最小日期（`qcalendarwidget.cpp:1200–1211`）。`setMaximumDate` 反过来做的是压，最小日期被压到了最大日期（`qcalendarwidget.cpp:1213–1224`）。两头交叉了之后，可选的范围就悄悄退化成了一天，界面上没有任何的提示。

一次设两端用的是 `setDateRange(min, max)`，min 大于 max 的时候它自动把两边交换了（`qcalendarwidget.cpp:1226–1236`、`qcalendarwidget.cpp:2612–2633`）。动态改范围的代码走它，比您自己比较大小再分两次调用干净。

范围收紧了之后，选中的日子要是被挤出了范围，控件把它挪到了边界上再发一次 `selectionChanged`，所以连着改两端，您就可能收到两次信号（`qcalendarwidget.cpp:2513–2531`、`qcalendarwidget.cpp:2569–2587`）。信号是不带参数的，您在槽里自己读 `selectedDate()`。

您点范围外的格子是没有反应的，那些格子的 `flags` 返回的是空（`qcalendarwidget.cpp:1154–1164`），`clicked` 信号在范围外也是不发的（`qcalendarwidget.cpp:3053–3059`）。灰色的样子是画出来的，样式表是管不着的，来历在下面的格式一节。

## 三层格式叠在一起，后来的压住早来的

您给格子换颜色、换字体，走的是 `QTextCharFormat`，样式表管不到日期的格子。格式是分三层的，分成了表头、星期和日期，合成的活是模型的 `formatForCell` 做的（`qcalendarwidget.cpp:1078–1116`），底子是调色板打的，表头格式盖的是表头格，星期格式按列对应的星期再盖一层，日期格式是最后压上去的。合并用的是 `QTextFormat::merge`，规则是后来的属性赢（`qtextformat.cpp:940–963`），所以在同一个格子上，日期格式压住了星期格式，星期格式压住了表头格式。

给所有周日设灰字的便宜办法是 `setWeekdayTextFormat`，一次就管住了每一页的周日。某个特定的日子要单独高亮，您就再调一次 `setDateTextFormat`，赢的是它：

```cpp
QTextCharFormat gray;
gray.setForeground(QColor("#757575"));
calendar->setWeekdayTextFormat(Qt::Sunday, gray);

QTextCharFormat mark;
mark.setBackground(QColor("#D32F2F"));
mark.setForeground(Qt::white);
calendar->setDateTextFormat(QDate(2025, 10, 1), mark);
```

合并了之后还有两道的强制处理，谁的格式都盖不住它们。日期落在范围外的时候，背景被强制换成了 `QPalette::Window`，日期不在当前显示的月份，前景被强制换成了 `Disabled` 组的 `Text`（`qcalendarwidget.cpp:1110–1113`）。您给下个月的日子设了醒目的前景色，它露脸的时候照样是灰字，您在这里别白费功夫。

`setDateTextFormat` 传的是无效的 `QDate`，清掉的是全部的日期格式（`qcalendarwidget.cpp:2908–2915`）。设置过的格式一直留在内部的 `QMap` 里，切走了再切回来也不会丢，每个月都大批量设置的话，您在 `currentPageChanged` 里清一次旧的再设新的，是省内存的做法。

## 想自己画格子，覆写 paintCell

格式系统够不着的东西，比如您想在格子的角落画一个小圆点，出口是 `paintCell` 这样的虚函数。控件把它直接转发给了内部的委托（`qcalendarwidget.cpp:2281–2284`），它的声明在 `qcalendarwidget.h:118`，签名结尾的 `const` 您别漏了：

```cpp
class MarkedCalendar : public QCalendarWidget {
public:
    using QCalendarWidget::QCalendarWidget;

protected:
    void paintCell(QPainter *painter, const QRect &rect,
                   QDate date) const override
    {
        QCalendarWidget::paintCell(painter, rect, date);
        if (m_marks.contains(date)) {
            painter->setBrush(Qt::red);
            painter->drawEllipse(rect.bottomRight() + QPoint(-8, -8), 3, 3);
        }
    }

private:
    QSet<QDate> m_marks;
};
```

父类的调用放在覆写的开头，默认的画面齐了之后，您再往上叠自己的东西。委托合成的选中高亮、范围外的底色，都是从父类的调用里来的，跳过它就全没了。进入覆写的 `date` 永远是有效的日期，表头行和周号列的格子走的是默认分支，该函数是轮不到它们的（`qcalendarwidget.cpp:1678–1689`），您不用判断表头。

## 表头文字和一周从哪天开始

表头的文字是没有缓存的，每一次绘制都是现场从 locale 取的（`qcalendarwidget.cpp:1059–1076`），短名档用的是 `dayName` 的短格式，单字母档取的是窄格式的头一个字。中文的环境下，短名档印的是“周一”这样的短名，单字母档印出来的是“一”这样的单字。您想换档位的话，用的是 `setHorizontalHeaderFormat`。

一周的起点默认跟的是 locale。您用 `setFirstDayOfWeek` 改了它，一次 `setLocale` 就把它冲掉了，locale 变化的处理里写的是重读 `locale().firstDayOfWeek()`（`qcalendarwidget.cpp:3102–3103`）。两个都要设的话，您把 locale 写在前头。

默认的范围宽得您碰不到边，下界落在了儒略日 1（`qcalendarwidget.cpp:941`），上界落在了 9999 年 12 月 31 日，日常的业务够不着两头，要收紧的时候您才去设。

## 跑一跑配套的工程

入门示例的窗口里，您看到的是左边的日历，周末的表头是红色加粗的，周六周日带的是灰字，网格线也是开着的。右边摆的是三个分组框，装的是当前选中的日期、一个跟日历双向联动的 QDateEdit、设范围用的两个 QDateEdit 加应用按钮，下面还排了三个高亮按钮和一个状态标签。

```bash
cmake -S src/examples/beginner/03-qtwidgets/37-qcalendarwidget-beginner -B build/qcalendarwidget-beginner
cmake --build build/qcalendarwidget-beginner
./build/qcalendarwidget-beginner/37-qcalendarwidget-beginner
```

您点日历，右上的标签就换成了选中的日子，手输框跟着变了。您在手输框里改日期，日历翻过去并选中了它。您把最小日期设得比最大日期晚再点应用，状态栏报出了错误而且不改范围，这是示例自己挡下来的。三个按钮干的事分别是给当前月份的周末上色、给今天上色、清掉全部的格式，您翻一个月再回来，上次的高亮还在。

进阶示例您打开看到的是一整面定制好的日历：

```bash
cmake -S src/examples/advanced/03-qtwidgets/37-qcalendarwidget-advanced -B build/qcalendarwidget-advanced
cmake --build build/qcalendarwidget-advanced
./build/qcalendarwidget-advanced/37-qcalendarwidget-advanced
```

表头印的是中文短名，一周的起点是周一，周末的两列浅红底，今天的格子是浅蓝加粗的，部分的日子带橙色标记，可选的范围锁在当年。您点“标记今天 +5 天”，一个新标记就出来了，您点“清除所有标记”，橙色的日子就全部恢复了。窗口底部的标签跟着 `selectionChanged` 走。

## 另见

- [速查：QCalendarWidget](/cheatsheet/03-qtwidgets/37-qcalendarwidget)，创建、范围、格式和信号的速查卡。
- [手册：QDateEdit / QTimeEdit / QDateTimeEdit](/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit)，手输日期的框和它的日历弹窗。
- [教程：从日历选一天，还是手输起止时间：QCalendarWidget 与日期时间编辑框](/gui/06-choosing-controls/10-calendar-and-datetimeedit)，两种日期输入的分工。
- [文档：QCalendarWidget（Qt 6）](https://doc.qt.io/qt-6/qcalendarwidget.html)，[QTextCharFormat](https://doc.qt.io/qt-6/qtextcharformat.html)，[QDate](https://doc.qt.io/qt-6/qdate.html)。
