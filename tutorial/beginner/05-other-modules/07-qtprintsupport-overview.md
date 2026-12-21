---
title: "QtPrintSupport：打印、预览和导出 PDF 的统一管线"
description: "QPrinter 默认用屏幕分辨率，换输出格式时连配置一起搬进新引擎，预览会反复调 paintRequested，newPage 在任务没激活时给 false。行为对照 Qt 6.9.1 源码。"
classes:
  - QPrinter
  - QPrintDialog
  - QPrintPreviewDialog
  - QPrintPreviewWidget
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QtPrintSupport：打印、预览和导出 PDF 的统一管线

QtPrintSupport 管的是把内容送上纸张这件事，咱们在这一页里围着四个类转：QPrinter 是咱们要画的输出目标，QPrintDialog 帮您让用户挑打印机，QPrintPreviewDialog 给您看打印前的效果，四者走的都是同一套 QPainter 绘制。只想出一份 PDF 文件而不碰打印机的话，QtGui 里的 QPdfWriter 也够您用的，本页的进阶工程用的就是它。

创建一个输出到 PDF 的 QPrinter，咱们只要几行：

```cpp
#include <QPrinter>

QPrinter printer(QPrinter::HighResolution);
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName("report.pdf");
printer.setPageSize(QPageSize(QPageSize::A4));

QPainter painter(&printer);   // 往 printer 上画，画的就是纸
```

## 分辨率不指定，QPrinter 走的是屏幕的

您写 `QPrinter printer;` 而不带参数，它拿到的分辨率就是屏幕的 96 DPI 上下，画到纸上自然是糊的。构造函数的默认参数写着 `PrinterMode mode = ScreenResolution`（`qprinter.h:33`），候选的值有 `ScreenResolution`、`PrinterResolution` 和 `HighResolution` 三个（`qprinter.h:31`），咱们在打印场景建议您带上 `QPrinter::HighResolution`，它的文档说明对 PDF 输出固定的精度是 1200 DPI（`qprinter.cpp:343–345`）。

分辨率的另一个后果落在了单位上，咱们得提一句。`pageRect(QPrinter::DevicePixel)` 的实现是把布局给的可绘制矩形乘上 `resolution()` 换成像素（`qprinter.cpp:1162–1167`），同样的一张 A4 纸，96 DPI 和 600 DPI 下您读到的矩形差着六倍多。您的代码要是写死了像素坐标，换一台打印机排版就乱了，位置用毫米来表达对您来说会更稳，写法咱们放进速查卡里了。

## 打印和导出 PDF，共用的是同一套绘制

QPrinter 在咱们手里有两种输出格式，这一点从它的头文件里能读到：`NativeFormat` 走的是系统打印机，而 `PdfFormat` 写的是文件（`qprinter.h:69`）。`setOutputFormat()` 收到新的格式时，它把内部的一对引擎整个换掉（`qprinter.cpp:549–563`），而换引擎的 `changeEngines()` 会把您在旧引擎上设过的属性一项一项搬进新引擎（`qprinter.cpp:97–117`），纸张、边距这些配置不会因为换了目标而丢。

这就是统一管线的来历，您写渲染函数时收一个 `QPrinter*` 就够了，您往上面画完就结束了，至于是纸还是文件的问题，而 QPrinter 自己心里是有数的：

```cpp
void renderDocument(QPrinter *printer) {
    QPainter painter(printer);
    QRectF page = printer->pageRect(QPrinter::DevicePixel);
    painter.drawText(page, Qt::AlignTop | Qt::AlignLeft, "标题");
    painter.end();
}
```

打印、预览和导出三条路咱们都调它，咱们要写的区别其实在 QPrinter 怎么配。入门工程里的 `renderDocument()` 就是这个写法，咱们在配套的工程一节里带您看它。

## 用户在 QPrintDialog 里选的打印机，怎么落到 QPrinter

您把 QPrinter 的地址交给 QPrintDialog，对话框收掉之后 printer 上已经是用户挑好的设备了。用户换选下拉里的打印机时，对话框就把新的打印设备建了出来，再写进了 `setPrinterName()` 里，同时把输出格式拨回了 `NativeFormat`（`qprintdialog_unix.cpp:1150–1160`）。用户按了“打印”，`accept()` 还要过一遍页码范围和双面设置的自检，过不了它就不关（`qprintdialog_unix.cpp:988–1010`）。

所以咱们的代码只要认 `exec()` 的返回值，它返回 `QDialog::Accepted` 咱们就开始画，返回 `Rejected` 咱们就什么都不做。打印逻辑您写在 `Accepted` 分支里就好，对话框关掉之后凭感觉接着跑的做法是靠不住的。

## 预览为什么反复调 paintRequested

QPrintPreviewDialog 和别的对话框不一样，它不是问您要结果，它是问您要画面。您把渲染函数连在 `paintRequested` 上，而对话框里真正干活的是 QPrintPreviewWidget：预览刷新的时候，它把 QPrinter 调进了预览模式，`paintRequested` 就由它 emit 了一次（`qprintpreviewwidget.cpp:355–368`），这一层信号在对话框里原样往外又发了一次（`qprintpreviewdialog.cpp:207`），咱们连在对话框上的槽就被调到了。

用户在预览里按了打印按钮，`print()` 把同一件事又做了一遍（`qprintpreviewwidget.cpp:581–586`），您的渲染函数于是又被调到一次，这次画出来的才是真送出去的内容。渲染函数会被咱们调很多回，所以它得是可重入的，您别在里面改自己依赖的状态才好。入门工程的预览槽每次都从输入框里现读标题和正文了，为的就是这一点。

## 内容超过一页，翻页靠 newPage

画完了一页想另起一页，您调 `printer->newPage()`。它的实现里有一个值得咱们知道的分支：任务的 `printerState()` 不是 `Active` 的时候，它就返回了 `false`（`qprinter.cpp:1246–1250`），您的画笔根本没动过。任务什么时候算激活呢，`QPainter` 在 QPrinter 上 `begin()` 了才算，所以 `newPage()` 要写在 `begin()` 和 `end()` 之间，写在别处它只会静默地给您一个 false。

多页文档的分页判断是您自己的活，Qt 不替您断句。进阶工程的做法是把行数数一遍、算出总页数，之后再画一遍真正的内容，因为页脚上的“第几页，共几页”在画到最后一行之前咱们是不知道的，配套的工程一节里咱们带您看这个两遍法。

## 没接打印机，对话框里能有什么

开发机上没有打印机的时候，QPrintDialog 列不出可供选择的设备，`exec()` 出来的对话框里打印机列表是空的，用户点不了打印。这不算出了故障，系统里本来就没有设备给您选。咱们建议您给没有打印机的用户留一条导 PDF 的路：格式拨成 `PdfFormat`、设上文件名就行了，渲染函数一行不用您改，本页前面咱们说过引擎会带着配置换。

预览倒是不受影响，它吃的本来就是画进图片的内容，没有打印机您照样预览。入门工程您在无打印机的机器上跑，打印到打印机是走不通的，不过预览和导 PDF 两条照常能走。

## 跑一跑配套的工程

入门示例是咱们准备的一个图文报表窗口，您在左边编辑标题、正文和图片，右边的三个按钮分别对应打印、导 PDF 和预览，底部的标签报告每次操作的结局。

```bash
cmake -S src/examples/beginner/05-other-modules/07-qtprintsupport-beginner -B build/qtprintsupport-beginner
cmake --build build/qtprintsupport-beginner
./build/qtprintsupport-beginner/07-qtprintsupport-beginner
```

您点“打印预览”，弹出的窗口里是一页 A4：标题被排在顶上，正文换行后排在了中间，选了图片的话图片落在正文下方，而页脚写着页码。您改一下正文再开一次预览，画面就跟着变了，这就是 `paintRequested` 又被调了一遍。“导出为 PDF”让您选保存路径，选完之后状态标签写明文件去哪了，您用阅读器打开它，内容和预览就是同一副样子了，因为它们调的是同一个渲染函数。

进阶示例生成的是咱们准备的一份跨页 PDF 报表：

```bash
cmake -S src/examples/advanced/05-other-modules/07-qtprintsupport-advanced -B build/qtprintsupport-advanced
cmake --build build/qtprintsupport-advanced
./build/qtprintsupport-advanced/07-qtprintsupport-advanced
```

您点“Generate PDF Report”，窗口里列出输出的页数、文件大小和路径，文件被写在系统的临时目录里。打开它咱们看到一张多页表格，每一页的顶上都带着表头，页脚的页码格式是“第几页，共几页”，隔行的底色交替变化。它输出走的是 QtGui 的 QPdfWriter，API 的用法和 QPrinter 几乎一样，分页和页眉页脚的逻辑咱们能直接搬去自己的工程。

## 另见

- [速查：QPrinter](/cheatsheet/05-other-modules/07-qtprintsupport-overview)，导 PDF、打印对话框、预览和页面设置的速查卡。
- [教程：从屏幕表格到纸面报表：QPrinter 的纸张、页边距和分页](/gui/21-database-report-print/06-qprinter-paper-margins-pages)，毫米和设备像素怎么换算，表格怎么跨页。
- [教程：QPrintDialog 选定的页码范围与 QPrintPreviewDialog 里的预览](/gui/21-database-report-print/07-print-dialog-page-range-preview)，页码范围和份数怎么读写，对话框和预览各自管什么。
- [文档：QtPrintSupport 模块（Qt 6）](https://doc.qt.io/qt-6/qtprintsupport-index.html)，[QPrinter](https://doc.qt.io/qt-6/qprinter.html)，[QPrintDialog](https://doc.qt.io/qt-6/qprintdialog.html)，[QPrintPreviewDialog](https://doc.qt.io/qt-6/qprintpreviewdialog.html)，[QPrintPreviewWidget](https://doc.qt.io/qt-6/qprintpreviewwidget.html)。
