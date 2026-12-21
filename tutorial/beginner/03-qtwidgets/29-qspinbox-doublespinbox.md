---
title: "QSpinBox / QDoubleSpinBox：范围、步进和取值的时机"
description: "每敲一个字 valueChanged 就发一次的原因，超范围的值被静默收回边界，小数位数的上限，前缀后缀只进显示，PageUp 的大步进和自适应步进，输入到一半的文本什么时候被接受。行为对照 Qt 6.9.1 源码。"
classes:
  - QSpinBox
  - QDoubleSpinBox
  - QAbstractSpinBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSpinBox / QDoubleSpinBox：范围、步进和取值的时机

QSpinBox 管的是整数的步进输入，QDoubleSpinBox 管的是小数的，而两个类都继承自 QAbstractSpinBox，信号和交互也用的同一套。候选固定、点选就够的输入归 QComboBox，随便打字、范围由您自己校验的归 QLineEdit 加校验器，有范围也有步进的数字，咱们就交给它们两个。

咱们创建起来要设的就是范围和显示的格式：

```cpp
#include <QSpinBox>
#include <QDoubleSpinBox>

auto *widthSpin = new QSpinBox(this);
widthSpin->setRange(1, 4096);
widthSpin->setSuffix(" px");

auto *scaleSpin = new QDoubleSpinBox(this);
scaleSpin->setRange(0.1, 5.0);
scaleSpin->setDecimals(1);
scaleSpin->setSingleStep(0.1);
```

## 输入框里每敲一个字，valueChanged 就发一次

您给 `valueChanged` 连了重活的时候，比如咱们要重绘一整张预览图，用户把 1000 改成 1024 得逐位地敲下去，那每个数字落下的那一刻，信号就响了一次，您的槽会被拉上几十回。

它的源头是 `keyboardTracking` 属性，出了厂就是开着的（`qabstractspinbox.cpp:1406`）。该属性开着的时候，内部的输入框每发一次 `textChanged`，咱们看到的就是控件把文本验一遍、验出合法就立刻 `setValue()` 并且把信号发出去（`qabstractspinbox.cpp:1525–1534`）。用户按了回车，走的还是同一条 `interpret()` 路径，档位取的还是 `AlwaysEmit`（`qabstractspinbox.cpp:1051–1053`），所以回车并不起拦截的作用。

要改完才生效的话，您就写一句 `setKeyboardTracking(false)`。关掉了之后，敲字只把待发的标志挂起来，要等到用户按了回车、失去焦点或者点了箭头，文本才被解释、该发的信号才发出去。

## 超出范围的值被静默收回边界

您在代码里写 `setValue(200)`，而范围是 0 到 100 的时候，它不报错、存进去的其实是 100。私有的 `setValue()` 干的头一件事就是 `value = bound(val)`，出界的数直接收回到最近的边界（`qabstractspinbox.cpp:1755–1763`），`bound()` 里做的正是到两个边界的两次比较（`qabstractspinbox.cpp:1718–1740`）。点箭头走的 `stepBy()` 也在同一个 `bound()` 里收回越界的值（`qabstractspinbox.cpp:641`），所以代码设值和用户操作超界之后的行为是一致的。

出厂的范围小得出人意料。QSpinBox 出厂给的是 0 到 99（`qspinbox.cpp:1022–1029`），QDoubleSpinBox 给的是 0.0 到 99.99，小数位的出厂值还是 2（`qspinbox.cpp:1171–1179`）。您忘了设范围的话，用户敲进去的 1000 也会被收回 99，并且不带任何的提示。

QDoubleSpinBox 身上还多了一道手续，`setValue()` 收到的数要按 `decimals` 四舍五入、然后才进范围的检查（`qspinbox.cpp:661–666`），四舍五入用的是 `QString::number` 转回去的办法（`qspinbox.cpp:1219–1222`）。咱们把 `decimals` 设成 3，`setValue(3.14159)` 之后实际拿到的是 3.142。所以在 QDoubleSpinBox 上复核值得多看一眼，`value()` 返回的数和您传进去的数，在小数位上是对不上的。

## 小数位数的上限是 323，改位数会动范围和值

`setDecimals()` 的参数被压在 0 到 323 之间，上限是 double 类型的十进制极限决定的（`qspinbox.cpp:934–937`），超了不报错、照 323 算，平常咱们用到 2 到 8 位也就够了。

您改了位数，动的不只是显示的文本。位数变了，`value`、最小值和最大值都要按新的位数重新四舍五入，范围也跟着缩小了（说明在 `qspinbox.cpp:920–925`，设范围的舍入在 `qspinbox.cpp:865`）。咱们把 `decimals` 从 2 改成 0，存着的 1.5 就变成了 2，范围里的 0.05 也变成了 0。所以位数的设置要放在设初值以前，放到了后面，您的初值可能就不是当初传进去的数了。

## 前缀后缀只进显示，value 拿到的数不带它们

`setPrefix()` 和 `setSuffix()` 改的是输入框里的文本，您存进去的数不受影响，`value()` 返回的也是不带前后的裸数值。要看显示出来的完整文本用 `text()`，`cleanText()` 返回的是剥掉前后的纯数值文本，内部走的就是 `stripped()`（`qspinbox.cpp:275–285`）。

您在信号里还能找到一位带文本的兄弟。`textChanged(QString)` 和 `valueChanged` 是一起发的，发的顺序是文本在前、数值在后，带的参数是前后缀都在的显示文本（`qspinbox.cpp:1188–1196`）。所以接联动逻辑的时候咱们连 `valueChanged` 就够，拿到的是干净的 int 或 double，不需要您再从字符串里剥单位，剥文本的活留给确实要显示原文的场合。

## PageUp 一步跳十格，步进还能自适应

点箭头和按上下键走的是 `singleStep()`，按 PageUp 和 PageDown 走的是十倍的 `stepBy(10)`（`qabstractspinbox.cpp:604–605`），出界的照样被 `bound()` 收回（`qabstractspinbox.cpp:641`）。范围大而步进小的场合，您按住 PageUp 比点箭头快得多。

步进的粒度也可以交出去。写了 `setStepType(QAbstractSpinBox::AdaptiveDecimalStepType)` 之后，每次实际走的步长按当前值的量级取 10 的幂：QSpinBox 的值小于 100 的时候一格走的是 1，上到千位附近一格走的就是 100（`qspinbox.cpp:1148–1160`），而 QDoubleSpinBox 的版本还会照顾小数位，步长不至于跳过了末位（`qspinbox.cpp:1403` 起）。`singleStep()` 的出厂值 1 在大范围里是不够用的，要么您按业务含义设，要么交给自适应的步型。

## 输入到一半的文本，什么时候被接受

用户删到框里只剩一个负号的时候，或者敲了范围以外的数，`validate()` 给不出可接受的答复，敲字的路径就不发信号、只把待发的标志挂起来（`qabstractspinbox.cpp:1527–1536`）。文本一直没被接受的话，`valueChanged` 就一直不发、内部的值也停在改以前的数上，控件里显示的是用户敲的原文。要等到用户按了回车、失去焦点或者点了箭头，或者您手动调一次 `interpretText()`，这时候的文本才被解释、合法的生效、非法的回退（`qabstractspinbox.cpp:1051–1053`、`qabstractspinbox.cpp:623–628`）。

非法的文本还有一道自动修复，`fixup()` 负责把输入修回能接受的样子，QSpinBox 里的实现是去掉千位分隔符（`qspinbox.cpp:539–542`），修不动的时候才回退。您要知道用户最后留没留下有效的数，别在 `textChanged` 里瞎猜、回车以后查一次 `value()` 就够了。

## 跑一跑配套的工程

入门示例是咱们要看的一个图像导出设置的面板，左边是宽度、高度、DPI、缩放和质量的步进框，右边是摘要的标签加只读的日志。

```bash
cmake -S src/examples/beginner/03-qtwidgets/29-qspinbox-doublespinbox-beginner -B build/29-qspinbox-doublespinbox-beginner
cmake --build build/29-qspinbox-doublespinbox-beginner
./build/29-qspinbox-doublespinbox-beginner/29-qspinbox-doublespinbox-beginner
```

- 您改宽度，“锁定宽高比”勾着的时候高度自动跟着算，日志里记一条宽度的变化。
- 您把宽度敲到 5000，它就停在 4096 了，日志记下的就是收回边界以后的数。
- 您在摘要标签里看到宽、高、DPI、缩放和质量拼出的一行导出说明，任意一个步进框动了它就刷新。

进阶示例是一个带单位解析的自定义步进框，咱们可以直接在输入框里敲带单位的文本：

```bash
cmake -S src/examples/advanced/03-qtwidgets/29-qspinbox-advanced -B build/29-qspinbox-advanced
cmake --build build/29-qspinbox-advanced
./build/29-qspinbox-advanced/29-qspinbox-advanced
```

您敲 `2.5 MB`，窗口下方两个标签分别显示解析后的文本和换算成字节的内部值，敲了纯数字它就当字节数收下，点一下箭头一格走的是 1 KB。

## 另见

- [速查：QSpinBox / QDoubleSpinBox](/cheatsheet/03-qtwidgets/29-qspinbox-doublespinbox)，范围、步进、小数位和信号的速查卡。
- [手册：QAbstractSpinBox](/beginner/03-qtwidgets/16-qabstractspinbox-base)，只读、步进和编辑收尾这些两个类共享的行为。
- [手册：QComboBox](/beginner/03-qtwidgets/27-qcombobox)，候选固定的下拉选择。
- [手册：QDateEdit / QTimeEdit / QDateTimeEdit](/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit)，日期和时间的步进输入。
- [教程：拆分一段带前缀的数值输入，认识 QAbstractSpinBox 的编辑过程](/gui/06-choosing-controls/08-qabstractspinbox-editing)，编辑状态拆成一步一步看。
- [教程：两个控件互相改值，怎样避免一轮又一轮通知](/gui/02-object-collaboration/10-avoid-notification-loops)，联动更新里挡住循环的办法。
- [教程：给阅读器摆上预览文字和字号输入框](/gui/01-first-window/04-preview-and-font-size)，步进框联动预览的实例。
- 文档：[QSpinBox（Qt 6）](https://doc.qt.io/qt-6/qspinbox.html)，[QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html)，[QAbstractSpinBox](https://doc.qt.io/qt-6/qabstractspinbox.html)。
