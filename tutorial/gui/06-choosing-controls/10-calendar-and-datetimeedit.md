---
title: "从日历选一天，还是手输起止时间：QCalendarWidget 与日期时间编辑框"
description: "给阅读器加借阅期限，看 QDateEdit 的日历弹窗、日期范围限制和 QCalendarWidget 各自接得住哪种意图。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 从日历选一天，还是手输起止时间：QCalendarWidget 与日期时间编辑框

咱们这一篇把输入的对象从数字换成日期了。咱们假设阅读器要加一个借阅期限，读者得挑一天还书，日期是几号他心里未必有数的，星期几他是记得住的，这样的意图就该日历来接。而查一段时间的记录时，比如看 12 月 1 日到 12 月 31 日的阅读日志，起止都是明确的，手输就快过了翻日历。选日期的这部分咱们做出来给您看，用的是 QDateEdit 加日历弹窗的办法。起止时间的手输，咱们当作设计上的考虑放在后面聊两句，那里就不另摆工程了。示例代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 日历弹窗和范围限制

QDateEdit 本来的样子是一个可以编辑的日期框，咱们给它 `setCalendarPopup(true)`，框边就多出了一个箭头，点开就是一整面的月历。咱们在临时目录里建一个 calendar-demo 工程来看它，`main.cpp` 贴在下面了：

```cpp
// 演示 QDateEdit 的日历弹窗、日期范围限制与 QCalendarWidget。
#include <cstdio>

#include <QApplication>
#include <QCalendarWidget>
#include <QDateEdit>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    auto* date_edit = new QDateEdit(&window);
    date_edit->setCalendarPopup(true);
    date_edit->setDateRange(QDate(2026, 12, 1), QDate(2026, 12, 31));
    std::fprintf(stderr, "calendarPopup=%s, minimumDate=%s, maximumDate=%s\n",
                 date_edit->calendarPopup() ? "true" : "false",
                 date_edit->minimumDate().toString(QStringLiteral("yyyy-MM-dd"))
                     .toUtf8().constData(),
                 date_edit->maximumDate().toString(QStringLiteral("yyyy-MM-dd"))
                     .toUtf8().constData());

    QObject::connect(date_edit, &QDateEdit::dateChanged, &window,
                     [](const QDate& date) {
        std::fprintf(stderr, "dateChanged: %s\n",
                     date.toString(QStringLiteral("yyyy-MM-dd"))
                         .toUtf8().constData());
    });

    date_edit->setDate(QDate(2027, 1, 15));  // 超出范围，看落点
    std::fprintf(stderr, "after setDate(2027-01-15): %s\n",
                 date_edit->date().toString(QStringLiteral("yyyy-MM-dd"))
                     .toUtf8().constData());

    QCalendarWidget calendar;
    calendar.setDateRange(QDate(2026, 12, 1), QDate(2026, 12, 31));
    calendar.setGridVisible(true);
    calendar.setSelectedDate(QDate(2026, 12, 15));
    std::fprintf(stderr, "calendar selectedDate=%s\n",
                 calendar.selectedDate().toString(QStringLiteral("yyyy-MM-dd"))
                     .toUtf8().constData());
    return 0;
}
```

笔者构建之后用 `QT_QPA_PLATFORM=offscreen` 跑了一遍，输出是这样的：

```text
calendarPopup=true, minimumDate=2026-12-01, maximumDate=2026-12-31
dateChanged: 2026-12-31
after setDate(2027-01-15): 2026-12-31
calendar selectedDate=2026-12-15
```

咱们把范围这一段读给您听。`setDateRange(2026-12-01, 2026-12-31)` 把借阅期限圈在了一个月里，界外的日期从此进不来了。您看第三行的输出，笔者塞了一个 2027-01-15 进去，印出来的却是 2026-12-31，超界的日期被压回了上限，dateChanged 报的也是这个被压过的值。这个行为对用户是友好的，不过对咱们是提了个醒，别当 `setDate` 给什么就存什么，接住 dateChanged 时的值才是用户真正拿到的。

弹出来的月历用户看着是舒服的，挑星期几看整月都是不费眼的。可是它占的地方不小，弹出来还盖住了别的控件，所以一句话的取舍是这样的。用户要挑的是“哪一天合适”的话，咱们就给日历。用户心里已经有了“12 月 31 日”这样的明确答案时，咱们让他直接打字，手输是快过翻页的。

## 单独摆一面月历

弹窗不够用的时候，QCalendarWidget 是可以单独摆进窗口里的。上面演示代码的后半段就是它，`setDateRange` 照样把范围圈住了，`setGridVisible(true)` 把格子线画了出来，日历的范围限制和微调框是同一个路数，界外的日子根本点不了，用户也就不用猜为什么选不上了。您要是想让某几个日期显示成别的样子，QCalendarWidget 也提供了按日期上色的接口，这一篇咱们就不展开了。

## 起止时间怎么配，是设计上的事

查日志时的起止输入，意图是明确的，这类场合该配的就是日期时间编辑框。管时间的，QDateEdit 换成了 QTimeEdit 就行，连日期带时间一起管的，就换成了 QDateTimeEdit，显示的格式用 `setDisplayFormat()` 定成 “yyyy-MM-dd HH:mm” 这样的写法。范围限制的路数和前面是同一套，起止两个字段还要互相牵制的，结束是不能早于开始的，这样的牵制咱们要在代码里自己做，Qt 不会替咱们猜业务。

> 配图待制作：读者看到的日历弹窗展开的样子和范围外的日期置灰的状态（对照：无范围限制的日历）

## 官方文档参考

- [Qt 文档 · QDateEdit](https://doc.qt.io/qt-6/qdatetimeedit.html)：setCalendarPopup、日期范围与 dateChanged 的定义，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QCalendarWidget](https://doc.qt.io/qt-6/qcalendarwidget.html)：单独摆月历、范围限制与日期上色的接口。
- [Qt 文档 · QDateTimeEdit](https://doc.qt.io/qt-6/qdatetimeedit.html)：日期时间的显示格式与范围。

- [输入到一半的内容算不算错：QLineEdit、校验器和正则表达式](/gui/06-choosing-controls/09-lineedit-validators-and-regex)：手输框配校验的路数在那一篇里，日期框同样用得上。
