---
title: "QDateEdit / QTimeEdit / QDateTimeEdit 速查"
description: "这三个日期时间控件怎么创建、怎么限范围、怎么改显示格式、怎么开日历弹窗，笔者按用法逐个讲。"
classes:
  - QDateTimeEdit
  - QDateEdit
  - QTimeEdit
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QDateEdit / QTimeEdit / QDateTimeEdit 速查

QDateEdit、QTimeEdit 和 QDateTimeEdit 管的是日期和时间的输入，您看到的分工是 QDateEdit 显示的是日期，QTimeEdit 显示的则是时间，QDateTimeEdit 把两样都摆出来了。笔者在本页按用法把常用的 API 讲一遍，表现为什么会这样、越界和弹窗的机制，都放在手册页里了，本页您只看怎么写。

## 创建和取值

构造的时候把初始值和父对象一起传进去，控件就归父对象管了，释放的事您就不用操心了：

```cpp
#include <QDateEdit>
#include <QDateTimeEdit>
#include <QTimeEdit>

auto *dateEdit = new QDateEdit(QDate::currentDate(), this);
auto *timeEdit = new QTimeEdit(QTime(9, 0), this);
auto *dtEdit = new QDateTimeEdit(QDateTime::currentDateTime(), this);

QDate d = dateEdit->date();
QTime t = timeEdit->time();
QDateTime dt = dtEdit->dateTime();
```

取值用的其实是 `date()`、`time()`、`dateTime()`，设值用的则是 `setDate()`、`setTime()`、`setDateTime()`，程序里设了值，对应的信号也是会发的。出厂的日期是 2000 年 1 月 1 日，您要落在当天就得自己设。

## 限制范围

您用 `setDateRange()` 一句就把上下限设好了，时间的版本是 `setTimeRange()`，也有分开设的 `setMinimumDate()` 和 `setMaximumDate()`：

```cpp
dateEdit->setDateRange(QDate::currentDate(), QDate::currentDate().addYears(1));
timeEdit->setTimeRange(QTime(6, 0), QTime(23, 0));
```

用户输到了边界外，您看到的处理是控件把值拉回到了边界上，它是不报错的。往未来选日期的界面，`setMinimumDate(QDate::currentDate())` 这句是值得写的，出厂的下限其实是 1752 年。

## 显示格式

`setDisplayFormat()` 定的是显示的样子，您常写的是 `yyyy` 四位年份、`MM` 月份、`dd` 日、`HH` 小时、`mm` 分钟：

```cpp
dateEdit->setDisplayFormat("yyyy 年 MM 月 dd 日");
timeEdit->setDisplayFormat("HH:mm");
dtEdit->setDisplayFormat("yyyy-MM-dd HH:mm");
```

大小写是有讲究的，月份写大写的 `MM`，分钟写小写的 `mm`，写反了日期的一个字段就没了。您不设格式，显示的样子就跟着系统的区域设置走了。

## 日历弹窗

咱们调 `setCalendarPopup(true)`，控件的右边就多了一个箭头，点它弹出来的是月历，用户点一下日期就选好了：

```cpp
auto *calendar = new QCalendarWidget(this);
calendar->setFirstDayOfWeek(Qt::Monday);
calendar->setGridVisible(true);

dateEdit->setCalendarPopup(true);       // 要写在换日历的前面
dateEdit->setCalendarWidget(calendar);
```

弹窗只在控件的格式里有日期段的时候生效，所以 QTimeEdit 上调它也是没有用的。您要换自定义的日历，弹窗的开关就得开着。

## 信号

控件的值一变，信号就来了，您按需连一个，参数里带的就是新的值：

```cpp
connect(dateEdit, &QDateEdit::dateChanged, this, &Panel::onDateChanged);
connect(timeEdit, &QTimeEdit::timeChanged, this, &Panel::onTimeChanged);
connect(dtEdit, &QDateTimeEdit::dateTimeChanged, this, &Panel::onDateTimeChanged);
```

用户每敲一个键它就发了一次，您的槽要是做着计算，那就得补上 `setKeyboardTracking(false)` 的调用，等值合法了它才发信号。咱们在手册页里核过这个行为在源码里的位置。

| 用法 | 关键调用 | 效果 |
| --- | --- | --- |
| 创建并设初值 | `new QDateEdit(QDate::currentDate(), this)` | 控件归父对象管，显示当天 |
| 限制范围 | `setDateRange(min, max)` | 越界的值被拉回边界 |
| 固定显示的样子 | `setDisplayFormat("yyyy-MM-dd")` | 样子不跟着系统区域变 |
| 点箭头弹日历 | `setCalendarPopup(true)` | 用户点日期就选好了 |
| 换自定义日历 | `setCalendarWidget(calendar)` | 一周的头一天、网格线由您定 |
| 键入过程不发信号 | `setKeyboardTracking(false)` | 值合法了它才发信号 |

## 另见

- [手册：QDateEdit / QTimeEdit / QDateTimeEdit](/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit)，出厂默认值、越界处理和日历弹窗的机制。
- [文档：QDateTimeEdit（Qt 6）](https://doc.qt.io/qt-6/qdatetimeedit.html)，[QDateEdit](https://doc.qt.io/qt-6/qdateedit.html)，[QTimeEdit](https://doc.qt.io/qt-6/qtimeedit.html)。
