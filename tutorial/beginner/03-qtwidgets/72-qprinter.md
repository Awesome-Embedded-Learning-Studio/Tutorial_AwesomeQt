---
title: "QPrinter：输出格式、画笔原点和 newPage"
description: "没配打印机的机器上默认构造拿到什么格式，打印进行中改配置会怎样，画笔原点默认落在哪里，newPage 重置哪些状态、不重置哪些。行为对照 Qt 6.9.1 源码。"
classes:
  - QPrinter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPrinter：输出格式、画笔原点和 newPage

QPrinter 是打印系统里您拿 QPainter 往上面画内容的绘制目标，物理打印机和 PDF 文件在它这里走的是同一套绘制代码。您在 QtWidgets 的头文件里找不到它，归属的模块是 QtPrintSupport，所以您的 CMake 里要单独找 PrintSupport 组件，而只导 PDF、不碰打印机的场景，用 QtGui 里的 QPdfWriter 是更轻的选择。

模块配好了以后，咱们要做的创建就是配参数加开画笔的两步：

```cpp
#include <QPrinter>
#include <QPainter>

QPrinter printer(QPrinter::HighResolution);
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName("report.pdf");
printer.setPageSize(QPageSize(QPageSize::A4));
printer.setPageMargins(QMarginsF(15, 15, 15, 15),
                       QPageLayout::Millimeter);

QPainter painter(&printer);
painter.drawText(100, 100, "Hello, printer");
```

下面的篇幅顺着讲几处让您愣一下的地方，从默认构造拿到什么格式讲起，讲到 newPage 以后的画笔状态，配套工程的用法笔者放在了页尾的跑一跑一节。

## 没配打印机的机器上，默认构造拿到的是 PDF 输出

您在一台没接任何打印机的开发机上写 `QPrinter printer;`，随后读到的 `outputFormat()` 就是 `PdfFormat`，中间不会有任何的提示。您想请求的是原生打印，写的是 `QPrinter printer(QPrinter::NativeFormat)`，不过您的请求也未必兑现。

源码里 `initEngines` 的起点写死了 PDF，只有平台打印插件在场、并且能找到一台可用打印机的时候，输出的格式才会升到 NativeFormat（`qprinter.cpp:62–74`）。所以您在一台没配打印机的机器上默认构造，悄悄退回的 PDF 就是回退逻辑在兜底。

顺着输出目的地，咱们还能看到两条联动的规则。`setOutputFileName()` 给的文件名后缀是 `.pdf` 的时候，不分它的大小写，输出的格式就直接切到了 PdfFormat，您给了空名，它就切回了 NativeFormat（`qprinter.cpp:723–726`）。上面的几条合起来看，格式是跟着目的地走的。

您要在代码里拿到确定的行为，就显式地写 `setOutputFormat(QPrinter::PdfFormat)`，别指望默认值替您表态。要打印的话，您得确认机器上有可用打印机，或者干脆把格式的切换交给打印对话框。

## 打印进行中改配置，setter 会拒绝并告警

QPainter 已经绑定了 QPrinter 开始绘制以后，您中途调 `setPrinterName()` 想换一台打印机，什么都换不动，终端里多出的是一条 `Cannot be changed while printer is active` 的警告。

同一批 setter 的开头挂着同一个宏，引擎要是处于 Active 的状态，它就发一声 `qWarning` 而后直接返回了（`qprinter.cpp:30–34`）。在册的就有 `setPrinterName`（`qprinter.cpp:641`）、`setOutputFileName`（`qprinter.cpp:720`）、`setResolution`（`qprinter.cpp:1039`），页面和目的地相关的设置大多躲不开。函数是正常返回的，您要是不看警告，程序表面上就是一路风平浪静的。

所以页面尺寸、边距、输出格式和目的地，咱们要在 `QPainter::begin()` 以前一次配齐。画上去以后想换目的地，咱们的办法是结束这次绘制，改好了再来一遍。

## 画笔原点默认落在可打印区的左上角

您从 `(0, 0)` 开始画内容，落笔的位置并不在纸张的纸边，边距以内的可打印区域才是它的起点。

`setFullPage()` 的文档写明，默认关闭的时候，QPrinter 坐标系的原点与可打印区左上角重合，开启以后原点才挪到纸张的左上角，边距就全归您自己管了（`qprinter.cpp:982–985`）。引擎侧的实现是页矩阵里的一次平移，标准模式下 `pageRect` 的左上偏移被叠进了变换（`qpdf.cpp:3561–3564`），咱们从零点落笔就在边距的内侧，不必自己加偏移了。

配套的边距参数有两个容易错的地方。QMarginsF 四个值的顺序是左、上、右、下（`qmargins.h:274`），填错了四条边就转了位。`setPageMargins()` 的单位参数默认就是毫米（`qpagedpaintdevice.h:34`），您想按磅填的话，第二个参数要您自己给。

做贴着边排版的活，`setFullPage(true)` 之后原点就回到了纸角，可打印区的概念没了，边距要您自己留。普通文档走默认的模式就够了。

## newPage 推进页面，画笔的世界变换不被重置

分页是您自己的活，QPainter 不会替您进位。空间不够的时候您调 `printer.newPage()`，它就结束了当前的页，新的页面就等着您画了。

QPrinter::newPage 的开头就查了引擎的状态，引擎不处于 Active 的话，它直接给您返回 `false`（`qprinter.cpp:1248–1252`）。文档另给了两条使用的语义，第一页在 `QPainter::begin()` 的时候已经备好了，您前面不必调 newPage，末页画完再调一次的话，文档的末尾会多出一张空白页（`qprinter.cpp:297–302`）。

引擎侧的 newPage 做完翻页，重发的是画刷、画笔、裁剪路径三份脏标记（`qpdf.cpp:1318–1327`）。您留意重发的名单，QPainter 的 `worldTransform()` 不在里面，它是画笔一侧的状态，换了页也没有人动它。您第一页 `translate()` 过，第二页的平移还跟着，笔尖可能已经出了页外。

所以您每画一页，都要从一个固定的基准起笔。页眉在每页的开头重画了一遍，正文的 y 坐标从页面顶部重新算起，上一页留下的坐标就不依赖了，字体也在每个区域里重设了一次，跨页的状态依赖就压到了零。

## QCoreApplication 之前构造 QPrinter，程序直接终止

您把 QPrinter 放进了全局的对象，或者在任何 QApplication 构造以前就造了它，程序就起不来了，直接就终止了。

咱们看 QPrinterPrivate::init 的开头，那里挂着的一处检查，QCoreApplication 的实例不存在就 `qFatal`（`qprinter.cpp:466–469`），该检查没有回旋的余地。静态的全局对象在 main 以前就初始化了，那时的 QCoreApplication 还没有出生，您这么放一只 QPrinter 就正好命中了它。

您让打印对象跟着窗口的生命周期走就好，成员变量加上了父子关系，创建的时机自然就在应用以后了。

## 分辨率在构造的时候随档位定了下来

构造 QPrinter 的时候，您给它的第二个参数就是分辨率的档位，它决定页面上一个设备像素对应多大的物理尺寸。

PDF 引擎把档位翻译成了一句的赋值，默认的档是 72，HighResolution 就拉到了 1200，ScreenResolution 取的是屏幕的逻辑 dpi（`qprintengine_pdf.cpp:367–371`）。以 point 计的字号不随该分辨率变，您按磅写出的字，在 72 和 1200 两个档位下物理尺寸是一样的，变的是可用区域的设备像素数。

由此有一处换算要您留心。您拿 `pageRect()` 的像素宽去除以字号算每页能放几行，行数就跟着档位走了，同一个文档换了构造参数，页数也就变了。想让布局稳定的话，度量就统一用 point 或者毫米的物理单位。

## 预览窗口和打印共用 paintRequested 同一个槽

用户在打印以前想看一眼效果的话，QPrintPreviewDialog 就是干这个的了。它的用法和一般的对话框不太一样，您要连它的 `paintRequested` 信号，在槽里拿传进来的 QPrinter 画内容：

```cpp
QPrinter printer;
QPrintPreviewDialog dialog(&printer, this);
connect(&dialog, &QPrintPreviewDialog::paintRequested,
        this, &MainWindow::paintDocument);
dialog.exec();
```

预览控件内部连着对话框的同名信号，用户要刷新预览的时候，您连的槽就被调了（`qprintpreviewdialog.cpp:207`）。槽里的 QPrinter 指针指向的是预览渲染器，您照常开 QPainter 画就行。用户在预览窗口里点了打印，您的绘制代码就再被调一次，此时传来的 QPrinter 指向的是真正的输出目标。

所以画内容的函数咱们只写一份，预览和打印就自动共享了。它会被反复地调，数据的准备放在 `exec()` 以前做好，槽里就只管画了。

## 跑一跑配套的工程

配套的入门工程在 `src/examples/beginner/03-qtwidgets/72-qprinter-beginner/`，咱们构建它，然后您再运行：

```bash
cmake -S src/examples/beginner/03-qtwidgets/72-qprinter-beginner \
      -B build/72-qprinter-beginner
cmake --build build/72-qprinter-beginner
./build/72-qprinter-beginner/72-qprinter-beginner
```

窗口的顶部有两个下拉框，您选纸张尺寸和方向，中间的文本框预填了一段演示文本，底部摆着打印预览和导出 PDF 的两个按钮。您按打印预览，翻到后面几页就能看到页脚居中的页码。您把方向换成横向再看一次，每页装得下的内容就变多了。

您按导出 PDF、选好一个保存的路径，生成的文件顶部有分隔线和标题，正文是按行距排布的。有个一分钟的实验值得做，您把绘制循环里的换页判断去掉再跑，所有的内容就叠在第一页上了，因为分页本来就是您自己的活。

## 另见

- [速查：QPrinter](/cheatsheet/03-qtwidgets/72-qprinter)，页面配置、newPage、预览和导出 PDF 的速查卡。
- [手册：QPrintDialog](/beginner/03-qtwidgets/73-qprintdialog)，选打印机、份数和页码范围交给用户拍板。
- [手册：QPrintPreviewDialog](/beginner/03-qtwidgets/74-qprintpreviewdialog)，预览对话框自身的配置和用法。
- [教程：从屏幕表格到纸面报表：QPrinter 的纸张、页边距和分页](/gui/21-database-report-print/06-qprinter-paper-margins-pages)，报表打印的完整走法。
- [教程：QPrintDialog 选定的页码范围与 QPrintPreviewDialog 里的预览](/gui/21-database-report-print/07-print-dialog-page-range-preview)，打印范围怎么接进预览。
- [文档：QPrinter（Qt 6）](https://doc.qt.io/qt-6/qprinter.html)
- [文档：QPrintPreviewDialog（Qt 6）](https://doc.qt.io/qt-6/qprintpreviewdialog.html)
- [文档：QPdfWriter（Qt 6）](https://doc.qt.io/qt-6/qpdfwriter.html)
