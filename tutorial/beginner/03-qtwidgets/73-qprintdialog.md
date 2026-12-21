---
title: "QPrintDialog：把用户的打印配置写进 QPrinter"
description: "对话框的状态存在哪、选项的默认值和两把开关、确认键到写回打印机之间隔着哪两道检查、打印到文件为什么只在 Unix 上有，行为对照 Qt 6.9.1 源码。"
classes:
  - QPrintDialog
  - QAbstractPrintDialog
  - QPrinter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPrintDialog：把用户的打印配置写进 QPrinter

QPrintDialog 弹出系统原生的打印对话框，让您挑打印机、定份数、选页码范围，打印的活儿它自己一件也不干。页面配置和绘制的职责在 QPrinter 身上，手册的 [QPrinter：打印机抽象类](/beginner/03-qtwidgets/72-qprinter) 一页讲的就是它。打印以前您想看一眼效果的话，用的就是 [QPrintPreviewDialog](/beginner/03-qtwidgets/74-qprintpreviewdialog)。

创建它您要传进一只现成的 QPrinter，用户确认了之后，配置就落在您传的该打印机对象上：

```cpp
QPrinter printer;
QPrintDialog dialog(&printer, this);
if (dialog.exec() == QDialog::Accepted) {
    QPainter painter(&printer);   // printer 已带着用户的配置
    painter.drawText(100, 100, "Hello");
}
```

它看着是个普通的对话框，内部的分工、选项的默认值、确认之后的检查顺序，都跟您直觉里的不太一样，笔者在本页顺着走一遍。

## 对话框不存状态，配置全写在 QPrinter 里

您调 `dialog.setPrintRange(QPrinter::PageRange)`，其实该值没有存进对话框，函数体把它原样转给了打印机：

```cpp
void QAbstractPrintDialog::setPrintRange(PrintRange range)
{
    Q_D(QAbstractPrintDialog);
    d->printer->setPrintRange(QPrinter::PrintRange(range));
}
```

转发是这套类的基本结构（`qabstractprintdialog.cpp:149–153`）。读取的走法也一样，`fromPage()` 和 `toPage()` 读的是打印机里的记录（`qabstractprintdialog.cpp:217–231`）。所以您在 `exec()` 返回之后不要去对话框上找配置，答案一直在您传的 QPrinter 上。

构造函数还有一个只传 parent 的重载，那时它会自己 new 一只 QPrinter 并替您删掉（`qabstractprintdialog.cpp:244–256`）。这样造出来的对话框能用，但是内部的打印机您拿不到配置入口，正经的打印流程咱们还是建议自己造 QPrinter 传进去。

构造时还有一处自动的联动。打印机里要是已经带了页码范围的话，`PrintPageRange` 选项就自动打开了（`qabstractprintdialog.cpp:249–250`）。反过来的方向有个断言等着您，`setFromTo` 的 from 大于 to 会直接崩（`qabstractprintdialog.cpp:205–206`），而 QPrinter 那头的 `setFromTo` 只在两个值都非零的时候才记录范围，两个 0 记下的效果是整篇全打（`qprinter.cpp:1415–1419`）。

## 选项的默认值和两把开关

选项全集咱们从头文件里数给您（`qabstractprintdialog.h:32–39`），一共是六个的，笔者给您列在下面：

- `PrintToFile` 是 0x0001，入口是打印到文件。
- `PrintSelection` 是 0x0002，含义是只打选中的内容。
- `PrintPageRange` 是 0x0004，含义是页码范围。
- `PrintShowPageSize` 是 0x0008，含义是页面尺寸面板。
- `PrintCollateCopies` 是 0x0010，含义是逐份打印。
- `PrintCurrentPage` 是 0x0040，含义是只打当前页。

位 0x0020 咱们数下来是缺着的，历史留下的空洞。

您在网上常见的说法是这些选项默认全关，源码说的却是另一套话。私有类的构造函数给 `options` 塞了四项，打印到文件、页码范围、逐份打印和页面尺寸面板出厂就是开着的（`qabstractprintdialog_p.h:37–43`）。您一只选项都不设，Unix 对话框照样把这几处亮给您，写代码时照源码的默认值来。

开关咱们数下来有两把，差别是容易踩的。`setOption()` 一次翻的是一位，背后的实现是一个异或（`qabstractprintdialog.cpp:97–102`）。`setOptions()` 做的是整组替换，您传什么它就变成什么（`qabstractprintdialog.cpp:129–138`）。您要是把 `setOptions(QPrintDialog::PrintSelection)` 当追加用，默认开着的另外几项会被一次抹掉，打印到文件的入口当场消失。想留旧项的话就逐个 `setOption()`，或者把想要的组合凑齐了再传给 `setOptions()`。

## 确认键到写回之间，隔着两道检查

Unix 的实现里，确认键接的并不是 accept。按钮盒的 accepted 信号接的是内部槽 `_q_checkFields`（`qprintdialog_unix.cpp:634–638`），它查的是文件名可不可写、要不要覆盖已有的文件，全过了才调 accept（`qprintdialog_unix.cpp:856–862`）。您在文件名框里填一个只读的路径，对话框弹了警告还不关，做检查的就是这段。

accept 了之后还有第二道检查，查的是 CUPS 页面语法的合法性和双面打印的冲突，查完了才执行写回（`qprintdialog_unix.cpp:988–1013`）。写回的活由 `setupPrinter()` 完成，四选一的单选钮决定 `printRange` 写哪个值（`qprintdialog_unix.cpp:763–783`），份数和逐份打印也在同一趟里写进了打印机（`qprintdialog_unix.cpp:825–826`）。您之后从 QPrinter 读到的每样东西，都是它一项项写进去的。

Selection 这里有个提醒咱们要给您。写回的只是范围等于选区的状态，打印机并不知道用户选中了哪些内容，选区由谁提供全靠您自己实现。您没写选区打印的逻辑，用户选了 Selection 的话，输出的多半是空页。不支持选区的应用干脆别开 `PrintSelection`，按钮藏掉的话比事后解释便宜。

## 打印到文件那一项，只有 Unix 有

选项开着的时候，Unix 对话框的打印机列表末尾会追加一个分隔线，末尾加的是 “Print to File (PDF)” 这样的条目（`qprintdialog_unix.cpp:1077–1085`）。用户选中它的话，咱们就看到输出格式当场切到了 PdfFormat，填的路径写进打印机（`qprintdialog_unix.cpp:1291–1303`）。

打印到文件的路，在 Windows 与 macOS 上是断的。Windows 的构造函数见到非原生格式的打印机，打了一句警告就返回，接着设的是 `WA_DontShowOnScreen`，整个对话框就形同虚设了（`qprintdialog_win.cpp:141–145`、`qprintdialog_win.cpp:150–159`）。macOS 的 `setVisible()` 对非原生格式同样直接返回（`qprintdialog_mac.mm:296–306`）。所以在 Windows 与 macOS 上想输出 PDF，您要用 QPrinter 自己的 PdfFormat 加 `setOutputFileName()`，对话框帮不上您的忙了。

## 不阻塞界面的话，接 accepted(QPrinter*)

`exec()` 是阻塞的，非阻塞的路是 `open()` 加信号。QPrintDialog 在 QDialog 的 accepted 之外加了一个带打印机参数的版本，对话框关闭时用单发连接把 QDialog 的 accepted 桥过去，信号参数就是您配好的打印机（`qabstractprintdialog.cpp:365–383`）。配套的 `open(receiver, member)` 重载帮您在关闭时自动断开连接（`qabstractprintdialog.cpp:394–401`）：

```cpp
auto *dialog = new QPrintDialog(&printer, this);
connect(dialog, &QPrintDialog::accepted,
        this, &MainWindow::doPrint);
dialog->open();   // 槽里拿到的正是 printer
```

非阻塞的代价是生命周期归您管，咱们提醒一句，没有 parent 又没人 `deleteLater()` 的话，它就一直留在了内存里。上面的写法给了 parent，跟随窗口销毁就够了。

## 页码范围是 1-based，绘制循环要对着它写

`fromPage()` 和 `toPage()` 的页码从 1 开始，没有范围的时候两个值都是 0（`qabstractprintdialog.cpp:213–231`）。咱们要是用 0-based 的数组下标去写绘制循环，页数就不对了。对齐的写法是从 from 循环到 to，头一页是不调 `newPage()` 的，后面的每页画以前推进一次：

```cpp
for (int page = printer.fromPage();
     page <= printer.toPage(); ++page) {
    if (page != printer.fromPage())
        printer.newPage();
    paintOnePage(&painter, page);
}
```

份数您一般不用自己循环，`copyCount()` 的处理在打印引擎内部。只有每份要印不同标记的时候（比如“第 X 份”的水印）才手动循环，循环的次数读 `copyCount()`。

## 跑一跑配套的工程

入门示例是一个打印的小工具，窗口上方摆的是文本区，预填了多页的演示文稿，下面摆的三个按钮分别是打印、导出 PDF 和刷新打印机列表，启动时的标签会告诉您本机有没有检测到打印机。

```bash
cmake -S src/examples/beginner/03-qtwidgets/73-qprintdialog-beginner -B build/73-qprintdialog-beginner
cmake --build build/73-qprintdialog-beginner
./build/73-qprintdialog-beginner/73-qprintdialog-beginner
```

本机有打印机的话，您点打印，弹出的就是系统打印对话框。您确认了之后，状态栏给您列出打印机名、份数、范围和单双面，这些值全部来自您确认以前设好的 QPrinter。本机没有打印机的话，点打印弹的是询问框，问您要不要转成 PDF 导出，走的是 `QPrinterInfo::availablePrinters()` 为空时的回退路径。

导出 PDF 按钮走的是 QFileDialog 选路径，选完了切到 PdfFormat，咱们看到打印和导出复用的是同一个绘制函数，分页的逻辑也只有一份。

这里有个看点咱们给您标出来：示例在构造对话框之后调了 `setOptions(PrintPageRange | PrintToFile)`，按上面的两把开关一节您能推出来，该调用把出厂开着的逐份打印和页面尺寸面板两项抹掉了，对话框上因此少了对应的控件。示例代码咱们不动它，您在自己项目里想留全默认的话，就不要做整组的替换。

进阶示例是一个多页文本的打印器，编辑区里躺着多页的分段文本，您在页码范围里填起止页，输出就只保留落在所选页上的内容。

```bash
cmake -S src/examples/advanced/03-qtwidgets/73-qprintdialog-advanced -B build/73-qprintdialog-advanced
cmake --build build/73-qprintdialog-advanced
./build/73-qprintdialog-advanced/73-qprintdialog-advanced
```

它在构造打印机时调了 `setFromTo(1, 9999)`，按上面写的自动联动，`PrintPageRange` 选项其实早就开了，该调用咱们看到还留在示例里，您就当它是给读者标路径的注解。

## 另见

- [速查：QPrintDialog](/cheatsheet/03-qtwidgets/73-qprintdialog)，创建、选项开关和配置读取的速查卡。
- [手册：QPrinter：打印机抽象类](/beginner/03-qtwidgets/72-qprinter)，页面配置和绘制流程。
- [手册：QPrintPreviewDialog](/beginner/03-qtwidgets/74-qprintpreviewdialog)，打印以前的预览。
- [教程：QPrintDialog 选定的页码范围与 QPrintPreviewDialog 里的预览](/gui/21-database-report-print/07-print-dialog-page-range-preview)，页码范围和份数的读写对证。
- [文档：QPrintDialog（Qt 6）](https://doc.qt.io/qt-6/qprintdialog.html)，[QAbstractPrintDialog](https://doc.qt.io/qt-6/qabstractprintdialog.html)，[QPrinter](https://doc.qt.io/qt-6/qprinter.html)，[QPrinterInfo](https://doc.qt.io/qt-6/qprinterinfo.html)。
