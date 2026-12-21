---
title: "QCalendarWidget 速查"
description: "QCalendarWidget 怎么创建、怎么设选中日期和可选的范围、三层格式怎么改外观、信号各在什么时候发的，笔者按用法逐个讲。"
classes:
  - QCalendarWidget
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QCalendarWidget 速查

QCalendarWidget 是嵌进布局的整月日历，用户挑日子点的就是它的格子。笔者在本页按用法把它的 API 讲一遍，开头是创建的写法，往后依次是选中与翻页、可选的范围、三层的格式和信号。表现为什么会这样、哪一步会出事，笔者都放在了手册页里，本页您只看怎么用。

## 创建，连同最常改的几个属性

创建的时候您给它一个父对象，网格线和选中的日子顺手一起设了：

```cpp
#include <QCalendarWidget>
#include <QDate>

auto *calendar = new QCalendarWidget(this);
calendar->setGridVisible(true);
calendar->setSelectedDate(QDate::currentDate());
```

`setGridVisible` 打开的是格子的边界线，格子里要画额外内容的时候您开着它，边界感就好了。`setSelectedDate` 接的是 `QDate`，读的时候用 `selectedDate()`，您要当前显示的年月，用的是 `yearShown()` 和 `monthShown()`。翻页按钮、月份菜单藏起来用的是 `setNavigationBarVisible(false)`。

## 选中与翻页

用户在日历上点了一个格子，`selectionChanged` 就发出来了，日期您自己读：

```cpp
connect(calendar, &QCalendarWidget::selectionChanged, this, [this]() {
    QDate date = m_calendar->selectedDate();
    m_label->setText(date.toString("yyyy-MM-dd"));
});
```

程序里改选中的是 `setSelectedDate(QDate(2025, 8, 20))`，页面跟着翻到的就是 8 月。您只想翻页、不动选中的日子，用的是 `setCurrentPage(year, month)`。翻上一页和下一页还有现成的槽 `showPreviousMonth()` 和 `showNextMonth()`，跨年的时候它们自己处理。

## 可选范围：setMinimumDate、setMaximumDate 和 setDateRange

酒店预订不让选过去的日子，您一句 `setMinimumDate` 就够，上限交的是 `setMaximumDate`：

```cpp
calendar->setMinimumDate(QDate::currentDate());
calendar->setMaximumDate(QDate::currentDate().addDays(30));
```

设完之后范围外的格子变灰、点不动，`setSelectedDate` 也会把范围外的日子拉回边界。您要一次设两端，用的是 `setDateRange(min, max)`，两端给反了它自动交换。清除约束用的是 `clearMinimumDate()` 和 `clearMaximumDate()`。

## 三层格式：表头、星期和日期

您要改颜色和字体，走的是 `QTextCharFormat`，样式表管不到日期的格子。表头走的是 `setHeaderTextFormat`，某一列的星期几走 `setWeekdayTextFormat`，具体的日子走 `setDateTextFormat`：

```cpp
QTextCharFormat red;
red.setForeground(QColor("#D32F2F"));
calendar->setHeaderTextFormat(Qt::Saturday, red);
calendar->setHeaderTextFormat(Qt::Sunday, red);

QTextCharFormat gray;
gray.setForeground(QColor("#757575"));
calendar->setWeekdayTextFormat(Qt::Saturday, gray);
calendar->setWeekdayTextFormat(Qt::Sunday, gray);

QTextCharFormat mark;
mark.setBackground(QColor("#D32F2F"));
mark.setForeground(Qt::white);
calendar->setDateTextFormat(QDate(2025, 10, 1), mark);
```

落在同一个格子上的话，日期格式压住了星期格式，星期格式又压住了表头格式。您给 `setDateTextFormat` 传一个无效的 `QDate`，清掉的是全部的日期格式。格式系统够不着的东西，您覆写的是虚函数 `paintCell`，签名结尾的 `const` 别漏了。

## 信号速览

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `selectionChanged` | 选中的日期变了，用户点击和程序设置都算 | 无 |
| `clicked` | 用户单击一个可选范围内的格子 | `QDate` |
| `activated` | 用户双击一个格子，或在有的平台上按回车确认 | `QDate` |
| `currentPageChanged` | 显示的年月变了 | `year`、`month` |

`clicked` 和 `selectionChanged` 的分工是，前者只在真点了一个可选的日期时发，后者只看选中的日子变没变。“用户确认了”这样的动作，您连的是 `activated`。

## 另见

- [手册：QCalendarWidget](/beginner/03-qtwidgets/37-qcalendarwidget)，选中日期为什么连页面也翻了、两头的范围怎么互相拉扯、三层格式的叠放次序、paintCell 的覆写入口。
- [文档：QCalendarWidget（Qt 6）](https://doc.qt.io/qt-6/qcalendarwidget.html)，[QTextCharFormat](https://doc.qt.io/qt-6/qtextcharformat.html)。
