---
title: "QDateEdit / QTimeEdit / QDateTimeEdit：日期时间的范围、格式和日历弹窗"
description: "出厂默认值为什么是 2000 年 1 月 1 日，越界的输入控件怎么处理，日历弹窗在什么条件下才生效，格式字符串里 MM 和 mm 差在哪。行为对照 Qt 6.9.1 源码。"
classes:
  - QDateTimeEdit
  - QDateEdit
  - QTimeEdit
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QDateEdit / QTimeEdit / QDateTimeEdit：日期时间的范围、格式和日历弹窗

QDateEdit、QTimeEdit 和 QDateTimeEdit 管的是日期和时间的输入，它们都从 QAbstractSpinBox 继承来的（`qdatetimeedit.h:21`），上下箭头和键盘输入走的其实是数字输入框的一套路数。咱们再往下一层看，QDateEdit 和 QTimeEdit 又都是从 QDateTimeEdit 继承的（`qdatetimeedit.h:181`、`qdatetimeedit.h:194`），分工只在出厂的显示格式上，您看到的差别是 QDateEdit 显示的是日期，QTimeEdit 显示的则是时间，QDateTimeEdit 把两样都摆出来了。纯数字的输入归 QSpinBox 管，它的机制写在手册的 [QSpinBox 与 QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox) 一页，咱们在这里就不展开了。

创建的时候，您把要显示的值和父对象一起传进去，控件的取值和取值变化时的信号也就有了着落：

```cpp
#include <QDateEdit>
#include <QTimeEdit>

auto *startDate = new QDateEdit(QDate::currentDate(), this);
startDate->setCalendarPopup(true);          // 点箭头弹日历
startDate->setDateRange(QDate::currentDate(), QDate::currentDate().addYears(1));

auto *startTime = new QTimeEdit(QTime(9, 0), this);
startTime->setTimeRange(QTime(6, 0), QTime(23, 0));
connect(startTime, &QTimeEdit::timeChanged, this, &MeetingDialog::onStartChanged);
```

## 出厂的值是 2000 年 1 月 1 日，不是今天

您新建了一个 QDateEdit，什么值都没设过，它显示的却是 2000/01/01。构造函数兜底用的常量写的是 2000 年 1 月 1 日（`qdatetimeedit_p.h:39`，构造处的用法在 `qdatetimeedit.cpp:169`），`date` 属性的文档也写着它的默认值指的是 2000 年 1 月 1 日（`qdatetimeedit.cpp:244–247`）。QTimeEdit 的出厂值是 00:00:00，您看 QDateTimeEdit，它显示的出厂值就是 2000/01/01 00:00:00。

您的界面上日期要落在当天，那么 `setDate(QDate::currentDate())` 这句就省不得了。咱们配套的示例工程里，三个控件都在构造的时候给了当天的值，日历弹出来也停在了当天，走的正是这个写法。

## 范围的默认边界是 1752 年和 9999 年

您没有设过任何范围，您再输一个 1492 年，它也是收下的。最小日期的出厂值写在文档里，写的是 1752 年 9 月 14 日（`qdatetimeedit.cpp:352–355`），常量的定义在 `qdatetimeparser_p.h:37`，最大的日期则是 9999 年 12 月 31 日（`qdatetimeparser_p.h:38`）。1752 年 9 月是英国从儒略历换到格里历的那次改历，Qt 拿它当了能表示的最早的日期。

做预约、排期这一类往未来选日期的界面，您要把下限设到今天，`setMinimumDate(QDate::currentDate())` 一句就办了。它内部走的是 `setMinimumDateTime()`，不过有个您值得知道的门槛：传进来的日期早于公元 100 年 1 月 1 日的时候，这句调用是无效的（`qdatetimeedit.cpp:484–489`，门槛的常量在 `qdatetimeparser_p.h:36`）。您调 `clearMinimumDate()`，下限回到的也就是 1752 年 9 月 14 日了（`qdatetimeedit.cpp:491–494`）。

## 越界的输入，控件把它拉回来或者根本不收

用户在框里键入了 2030 年，可您的上限设的是今年，控件是不会报错的，值也是不会停在 2030 的。按上下箭头跨出边界的时候，步进的结果越过了上限，不回绕的控件就保持原值不动（`qdatetimeedit.cpp:2260–2277`），越过下限的处理也是一样的（`qdatetimeedit.cpp:2241–2258`），咱们往下再看一层，还有兜底的 `bound()` 把任何越界的结果拉回到边界上（`qabstractspinbox.cpp:1718–1742`）。

程序里调的 `setDate()` 走的是另一条路：您传进来一个无效的 QDate，比如 2023 年 2 月 29 日这样的值，整句调用就静默地被忽略了（`qdatetimeedit.cpp:264–277`，入口的判断在 266 行），控件保持着原来的值，`dateChanged` 也是不会发的。所以您从配置文件或者网络回来的字符串里解析日期，解析完的字符串就得拿 `isValid()` 查一下再喂给控件，不然无效的值被吞掉了，界面上是看不出任何动静的。

## 日历弹窗，控件里得有日期的段才生效

您调了 `setCalendarPopup(true)`，控件右边就多了一个下拉的箭头，点它弹出来的是一个月历（`qdatetimeedit.cpp:988–1003` 是开关本身，弹出的调用在 `qdatetimeedit.cpp:1579–1602` 里）。不过这句开关在 QTimeEdit 上调了也是白调的：弹窗生效的条件是控件的显示格式里得有日期的段（条件写在 `qdatetimeedit.cpp:2711–2714` 里），QTimeEdit 的格式里只有时分秒，条件是永远不成立的，箭头也就压根不画了。

配套的两个函数也照这个条件走。您去调 calendarWidget 这个函数，弹窗关着或者没有日期段的时候，它返回的就会是空指针了（`qdatetimeedit.cpp:811–819` 里的判断）。您用 `setCalendarWidget()` 换上自己配的 QCalendarWidget，弹窗没开的时候它会用 qWarning 提醒一句“calendarPopup is set to false”（那句警告是在 `qdatetimeedit.cpp:839–841` 发出来的），所以您要换日历，`setCalendarPopup(true)` 就得写在 `setCalendarWidget()` 的前面。

## 格式字符串里，MM 是月份，mm 是分钟

您写了 `"yyyy-MM-dd HH:mm"`，界面显示的是 2025/06/01 14:30 这样的样子，要是把月份写成了小写的 `mm`，冒号前后就都成了分钟，日期里的一个字段直接丢了。格式的解析是按单字符走的：`m` 建的是分钟的段（`qdatetimeparser.cpp:474`），`M` 建的是月份的段（`qdatetimeparser.cpp:538`），大小写在解析器眼里是两个完全不同的段。`setDisplayFormat()` 把您给的字符串交给解析器，解析不出有效的段，格式就不换了（`qdatetimeedit.cpp:929–933`）。

咱们把几个常写的字母对着列一下：`yyyy` 指的是四位的年份，`MM` 指的是月份，`dd` 指的是日，`HH` 指的是二十四小时制的小时，`mm` 指的是分钟，`ss` 指的是秒。您没有显式设过格式的时候，显示格式跟着系统的区域设置走，取的是 QLocale 的短格式（`qdatetimeedit.cpp:2391–2393`），同一个程序在不同语言的系统上显示的样子可能就不一样了，您要固定的样子，那就把格式写死了。

## 改值和改文字，信号什么时候发

用户敲下一个数字的时候，`dateChanged` 就响一次了，您的槽里要是算着费用，中间态的残值就进了计算，算出来的费用也就错了。这套行为是键盘跟踪定的，`keyboardTracking` 的出厂值是开的（`qabstractspinbox.cpp:1406`），咱们看源码，开着的时候每次按键都会解释一遍并且发信号（`qabstractspinbox.cpp:1052`）。

您把 `setKeyboardTracking(false)` 写上，信号就等到整个值合法了才发，用户敲完了 2025 整个年份，费用才算了一次。程序里调的 `setDate()`、`setTime()`、`setDateTime()` 也会发对应的信号，条件是值真的变了（`qdatetimeedit.cpp:264–277`），您能连的信号是 `dateTimeChanged`、`dateChanged`、`timeChanged` 三个，这几份信号的文档是在 `qdatetimeedit.cpp:108–135` 里。您的槽里要区分用户改的还是程序改的，那就拿一个设初值的标志，把初值的几次调用包住了。

## 跑一跑配套的工程

咱们跑的入门示例是一个“日程安排面板”，上半部分摆的是三个输入控件，中间一块绿底的摘要实时算着时长，下面是添加按钮和已添加的日程列表：

```bash
cmake -S src/examples/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit-beginner -B build/30-qdatetimeedit-dateedit-timeedit-beginner
cmake --build build/30-qdatetimeedit-dateedit-timeedit-beginner
./build/30-qdatetimeedit-dateedit-timeedit-beginner/30-qdatetimeedit-dateedit-timeedit-beginner
```

这是个带窗口的程序，终端里是不会有什么输出的，您在窗口里做这几件事，本页讲的机制就都过了一遍：

- 开始日期的日历弹出来，今天以前的日期是灰的，翻到明年以后也选不了，这是 `setMinimumDate` 和 `setMaximumDate` 在拦着。您把日历翻到能看见的最早一天，那就是当天了，1752 年的出厂下限被您盖掉了。
- 开始时间的范围是 06:00 到 23:00，您用箭头把分钟一路往下减，减到 06:00 就停住不动了，本页讲过的越界处理就是这个样子。
- 截止时间改一下，中间的绿底摘要跟着重算了，持续时长用的是 `QDateTime::secsTo()` 的结果换算的，具体打出来是几天几小时，跟着您改的值走。
- 标题空着的时候点“添加日程”，出来的是一个提示框，您填了标题再点，日程就进了下面的列表。

## 另见

- [速查：QDateEdit / QTimeEdit / QDateTimeEdit](/cheatsheet/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit)，创建、范围、格式和日历弹窗的速查卡。
- [手册：QAbstractSpinBox 基类](/beginner/03-qtwidgets/16-qabstractspinbox-base)，上下箭头的输入框共有的行为。
- [手册：QSpinBox 与 QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox)，纯数字输入的近亲。
- [手册：QCalendarWidget](/beginner/03-qtwidgets/37-qcalendarwidget)，日历控件本身怎么用。
- [教程：从日历选一天，还是手输起止时间：QCalendarWidget 与日期时间编辑框](/gui/06-choosing-controls/10-calendar-and-datetimeedit)，日历弹窗和手输各自的适用场景。
- [文档：QDateTimeEdit（Qt 6）](https://doc.qt.io/qt-6/qdatetimeedit.html)，[QDateEdit](https://doc.qt.io/qt-6/qdateedit.html)，[QTimeEdit](https://doc.qt.io/qt-6/qtimeedit.html)，[QDate](https://doc.qt.io/qt-6/qdate.html)，[QTime](https://doc.qt.io/qt-6/qtime.html)，[QDateTime](https://doc.qt.io/qt-6/qdatetime.html)。
