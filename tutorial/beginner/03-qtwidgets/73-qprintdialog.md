---
title: "QPrintDialog：打印对话框"
description: "上一篇我们讲了 QPrinter 的页面配置和绘制流程，但有一个关键环节被故意跳过了：QPrinter 默认使用系统默认打印机，用户没法在运行时选择用哪台打印机、打几份、打哪几页。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QPrintDialog：打印对话框


## 1. 前言 / 让用户自己选打印机比硬编码靠谱得多

上一篇我们讲了 QPrinter 的页面配置和绘制流程，但有一个关键环节被故意跳过了：QPrinter 默认使用系统默认打印机，用户没法在运行时选择用哪台打印机、打几份、打哪几页。如果你的应用直接调用 QPainter 开始画，用户连改个打印份数的机会都没有——这不是正常的桌面软件该有的体验。QPrintDialog 就是补上这一环的：它弹出操作系统原生的打印对话框，让用户选择打印机、设置份数、指定页面范围、切换单双面打印，然后你根据用户的选择来驱动后续的打印流程。

QPrintDialog 和 QColorDialog、QFontDialog 属于同一类——它们是 Qt 对操作系统原生对话框的封装。在 Windows 上你会看到标准的 Windows Print 对话框，在 macOS 上是标准的打印面板，在 Linux 上则是 CUPS 的打印配置界面。这意味着对话框的外观和功能因平台而异，但核心的交互模式是统一的：用户配置参数，点"打印"返回 Accepted，点"取消"返回 Rejected。

今天我们从四个方面来展开。先看 QPrintDialog::exec() 弹出对话框并获取用户选择的返回值，然后深入讨论如何读取用户配置的打印份数、页面范围、单双面等参数，接着把这些参数和 QPainter 的绘制流程串起来形成完整的打印管线，最后处理一个在实际部署中必然会遇到的问题——用户的机器上可能根本没有安装打印机，这时候需要提供一个 PDF 导出的回退方案。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QPrintDialog 和 QPrinter 一样属于 Qt6::PrintSupport 模块，CMake 配置需要 find_package(Qt6 REQUIRED COMPONENTS Core Gui Widgets PrintSupport) 并链接 Qt6::PrintSupport。示例代码涉及 QPrintDialog、QPrinter、QPainter、QMainWindow、QPushButton、QTextEdit、QLabel、QVBoxLayout 以及 QFileDialog 等类。在无打印机的环境下（比如 WSL、Docker 容器、CI 服务器），QPrintDialog::exec() 可能直接返回 Rejected，示例代码中包含了这种情况的 PDF 回退处理。

## 3. 核心概念讲解

### 3.1 exec() 弹出系统打印对话框

QPrintDialog 的核心用法和其他标准对话框（QFileDialog、QFontDialog）完全一致：创建实例，调用 exec()，根据返回值决定后续操作。exec() 是模态的——对话框弹出后主窗口被阻塞，用户必须处理对话框（点击打印或取消）才能回到主窗口。

```cpp
QPrinter printer;
QPrintDialog dialog(&printer, this);

if (dialog.exec() == QDialog::Accepted) {
    // 用户点击了"打印"，printer 已经被更新为用户的配置
    QPainter painter(&printer);
    painter.drawText(100, 100, "Hello from QPrintDialog");
} else {
    // 用户点击了"取消"
    qDebug() << "用户取消了打印";
}
```

这里有一个容易忽略的关键点：QPrintDialog 在构造时接受一个 QPrinter 指针。当用户在对话框中修改了打印机选择、份数、页面范围等配置后，这些修改会直接写入到你传入的那个 QPrinter 对象中。也就是说，dialog.exec() 返回 Accepted 之后，你的 QPrinter 对象已经携带了用户的所有配置——你不需要从 QPrintDialog 上读任何属性，直接用这个 QPrinter 开始绘制就行。这个设计非常干净：QPrintDialog 只是负责收集用户的打印参数，真正的打印行为完全由你和 QPrinter 之间的交互决定。

你可以通过 setWindowTitle() 自定义对话框的标题，也可以通过 setEnabledOptions() / addEnabledOption() 控制对话框上显示哪些配置选项。

```cpp
QPrintDialog dialog(&printer, this);
dialog.setWindowTitle("打印报表");
dialog.setOptions(
    QPrintDialog::PrintToFile |
    QPrintDialog::PrintSelection |
    QPrintDialog::PrintPageRange);
```

QPrintDialog::PrintToFile 选项允许用户选择"打印到文件"（PDF 或 PS），PrintSelection 让用户可以选择只打印选中的内容，PrintPageRange 让用户可以指定打印的页面范围（比如只打第 2-5 页）。这些选项是否可用取决于当前平台的打印系统是否支持——如果不支持，选项会在对话框中灰显或隐藏。

### 3.2 获取用户配置：份数、打印范围、单双面

QPrintDialog 把用户的配置写入了 QPrinter 对象，所以我们通过 QPrinter 的接口来读取这些参数。

打印份数通过 copyCount() 获取。这个值就是用户在对话框中设置的"打印份数"——如果用户设了 3 份，copyCount() 返回 3。默认值是 1。有些打印驱动自身支持多份打印（硬件级多份），这时 QPrinter::supportsMultipleCopies() 返回 true，驱动会负责打印多份；如果不支持，你的应用需要自己循环多次绘制。不过在大多数场景下，你不需要关心这个区别——QPainter 内部会处理 copyCount 的逻辑。

```cpp
int copies = printer.copyCount();
qDebug() << "打印份数:" << copies;
```

打印范围通过 printRange() 获取，它返回一个 QPrinter::PrintRange 枚举值。QPrinter::AllPages 表示打印全部页面，QPrinter::PageRange 表示用户指定了页面范围，QPrinter::Selection 表示只打印选中的内容。当 printRange() 返回 PageRange 时，你可以通过 fromPage() 和 toPage() 获取具体的范围。

```cpp
if (printer.printRange() == QPrinter::PageRange) {
    int from = printer.fromPage();
    int to = printer.toPage();
    qDebug() << "打印范围: 第" << from << "页 到 第"
             << to << "页";
}
```

这里有一个实现细节需要注意：fromPage() 和 toPage() 返回的是 1-based 的页码——第一页是 1，不是 0。如果你的绘制逻辑中用 0-based 的页码索引，需要做转换。另外，如果 printRange() 是 AllPages，fromPage() 和 toPage() 返回 0，表示没有范围限制。

单双面打印通过 duplex() 获取，返回 QPrinter::DuplexMode 枚举。QPrinter::DuplexNone 是单面打印，QPrinter::DuplexLongSide 是长边翻转（像书本一样翻页），QPrinter::DuplexShortSide 是短边翻转（像记事本一样翻页）。不过 duplex 设置是否生效完全取决于打印机硬件是否支持——如果你把 duplex 设为 DuplexLongSide 但打印机只支持单面打印，这个设置会被静默忽略。

```cpp
auto duplexMode = printer.duplex();
switch (duplexMode) {
    case QPrinter::DuplexNone:
        qDebug() << "单面打印"; break;
    case QPrinter::DuplexLongSide:
        qDebug() << "双面打印（长边翻转）"; break;
    case QPrinter::DuplexShortSide:
        qDebug() << "双面打印（短边翻转）"; break;
    default:
        break;
}
```

还有一个实用的属性：printerName()。它返回用户选择的那台打印机的名称。如果你需要在打印之前显示"正在发送到 HP LaserJet Pro..."这样的状态信息，就用这个。

```cpp
QString printerName = printer.printerName();
m_statusLabel->setText(
    QString("正在打印到 %1...").arg(printerName));
```

### 3.3 与 QPainter 联动的完整打印流程

现在我们把 QPrintDialog 的用户配置和 QPainter 的绘制流程串起来，形成一条完整的打印管线：用户点击打印按钮 -> 弹出 QPrintDialog -> 用户配置参数 -> 读取参数并决定打印内容 -> QPainter 开始绘制 -> 完成。

最典型的场景是"用户指定了页面范围，只打印其中一部分"。比如文档总共有 10 页，用户只想打印第 3-5 页。你的绘制函数需要知道当前正在绘制的是第几页，然后判断这一页是否在用户指定的范围内——如果在范围内就正常绘制内容，如果不在范围内就跳过（但仍需调用 newPage() 来推进页面计数）。

```cpp
void paintDocument(QPrinter *printer)
{
    QPainter painter(printer);
    if (!painter.isActive()) return;

    const int totalPages = calculateTotalPages(printer);
    const int fromPage =
        printer->printRange() == QPrinter::PageRange
            ? printer->fromPage() : 1;
    const int toPage =
        printer->printRange() == QPrinter::PageRange
            ? printer->toPage() : totalPages;

    int currentPage = 1;

    for (int page = 1; page <= totalPages; ++page) {
        if (page >= fromPage && page <= toPage) {
            // 这一页在用户指定的范围内，正常绘制
            paintPage(&painter, printer, page);
        }
        // 不管是否在范围内，都需要推进到下一页
        if (page < totalPages) {
            printer->newPage();
        }
    }
}
```

这段代码的逻辑需要仔细理解。循环遍历所有页面（从 1 到 totalPages），对于每一页：如果在用户指定的范围内，就调用 paintPage() 绘制实际内容；如果不在范围内，这一页会被跳过但仍然调用了 newPage()——不对，这里有个问题。实际上如果页面不在范围内，我们不应该调用 newPage()，因为我们根本不需要产生这个空白页。

正确的做法是：先跳过不在范围内的页面，只对范围内的页面执行绘制和分页。

```cpp
void paintDocument(QPrinter *printer)
{
    QPainter painter(printer);
    if (!painter.isActive()) return;

    const int totalPages = calculateTotalPages(printer);
    const int fromPage =
        printer->printRange() == QPrinter::PageRange
            ? printer->fromPage() : 1;
    const int toPage =
        printer->printRange() == QPrinter::PageRange
            ? printer->toPage() : totalPages;

    bool firstPage = true;

    for (int page = fromPage; page <= toPage; ++page) {
        if (!firstPage) {
            printer->newPage();
        }
        firstPage = false;

        paintPage(&painter, printer, page);
    }
}
```

这样就对了。循环直接从 fromPage 遍历到 toPage，只绘制用户需要的那几页。firstPage 标志确保第一页不需要 newPage()（因为 QPrinter 创建时默认就在第一页上），后续每一页在绘制前先 newPage()。

copyCount（份数）通常不需要你在代码中处理——QPainter + QPrinter 的内部实现会自动处理多份打印。但如果你需要自己控制（比如每份的页眉上标注"第 X 份"），可以手动循环：

```cpp
const int copies = printer->copyCount();
for (int copy = 0; copy < copies; ++copy) {
    // 在页眉上标注份数
    // 然后绘制所有页面...
}
```

### 3.4 无打印机时的 PDF 回退方案

这是一个在真实部署中必然会遇到的场景。你的应用可能在各种环境下运行——开发机上通常有虚拟打印机，但客户的办公电脑可能没装打印机驱动，Linux 服务器上可能连 CUPS 都没启动，WSL 环境下根本就没有打印子系统。如果 QPrintDialog::exec() 直接返回 Rejected，你不知道是用户主动取消了还是因为系统根本没有可用的打印机。

QPrinter 提供了几个有用的查询函数来判断当前打印环境的状态。printerName() 返回空字符串表示没有可用打印机，isValid() 在 QPrinter 被正确初始化后返回 true。但最可靠的方式是检查 QPrinterInfo::availablePrinters() 是否为空——它能告诉你系统上到底有没有可用的打印设备。

```cpp
#include <QPrinterInfo>

QList<QPrinterInfo> printers =
    QPrinterInfo::availablePrinters();

if (printers.isEmpty()) {
    // 没有打印机，直接走 PDF 回退
    int ret = QMessageBox::question(
        this, "未检测到打印机",
        "当前系统没有可用的打印机。\n"
        "是否将内容导出为 PDF 文件？",
        QMessageBox::Yes | QMessageBox::No);

    if (ret == QMessageBox::Yes) {
        exportToPdf();
    }
    return;
}
```

在 PDF 回退方案中，我们把 QPrinter 的输出格式切换为 PdfFormat，通过 QFileDialog 让用户选择保存路径，然后用和打印完全相同的绘制函数输出内容。这样既处理了无打印机的环境，又不需要维护两套独立的代码路径。

```cpp
void exportToPdf()
{
    QString filePath = QFileDialog::getSaveFileName(
        this, "导出 PDF", "output.pdf",
        "PDF 文件 (*.pdf)");
    if (filePath.isEmpty()) return;

    QPrinter printer(QPrinter::ScreenResolution);
    printer.setOutputFormat(QPrinter::PdfFormat);
    printer.setOutputFileName(filePath);
    printer.setPageSize(QPageSize(QPageSize::A4));
    printer.setPageMargins(
        QMarginsF(20, 20, 20, 20), QPageLayout::Millimeter);

    // 复用同一个绘制函数
    paintDocument(&printer);

    QMessageBox::information(
        this, "导出成功",
        QString("内容已保存到:\n%1").arg(filePath));
}
```

还有一点值得注意：在有些 Linux 桌面环境下，QPrintDialog 会依赖系统的打印服务（CUPS）。如果 CUPS 服务没有运行，QPrintDialog 可能直接弹不出来或者一闪而过。在这种情况下，如果你的应用目标用户可能包括 Linux 桌面用户，建议在弹出 QPrintDialog 之前先做一次打印机检测，无打印机就直接走 PDF 路径，避免弹出一个空对话框让用户摸不着头脑。

更健壮的做法是把"打印"和"导出 PDF"合并在一个统一的入口中。比如工具栏上的按钮叫"输出"，点击后先检测打印机——有打印机就弹 QPrintDialog，对话框里也有"打印到文件"的选项；没有打印机就直接弹 PDF 导出。这样用户的体验是连贯的，不需要关心底层到底有没有打印硬件。

## 4. 踩坑预防

第一个坑是 exec() 返回 Rejected 时的误判。exec() 返回 Rejected 有两种原因：用户主动点了取消，或者系统没有可用的打印机导致对话框无法正常弹出。你的代码需要区分这两种情况。最简单的方式是在弹出 QPrintDialog 之前先检查 QPrinterInfo::availablePrinters()，如果没有打印机就跳过对话框直接走 PDF 回退——这样 exec() 返回 Rejected 就只意味着"用户取消了"。

第二个坑是页面范围的 1-based 索引。QPrinter::fromPage() 和 toPage() 返回的页码从 1 开始，而你的绘制循环中的页码索引可能从 0 开始（特别是用数组索引的时候）。如果你用 0-based 索引去和 1-based 的 fromPage/toPage 比较，会少打印一页或者多打印一页。建议在绘制函数中统一使用 1-based 页码。

第三个坑是 copyCount 在不同打印机上的行为差异。有些打印机驱动硬件级支持多份打印，这时候你只需要绘制一次内容，打印机会自动复制。有些打印机不支持硬件多份，需要应用层循环多次。QPainter 内部会根据打印机能力自动处理这个问题，所以通常你不需要自己循环——但如果你手动处理了 copyCount 循环，在某些打印机上可能会打出 copies^2 份。

第四个坑是 duplex（双面打印）设置无效。duplex 设置是否生效完全取决于打印机硬件是否支持双面打印。即使你在代码里设了 QPrinter::DuplexLongSide，如果打印机不支持，它照样单面输出。你可以通过 QPrinterInfo 查询打印机是否支持双面打印：QPrinterInfo::supportedDuplexModes() 返回该打印机支持的所有双面模式。如果你的应用有双面打印的需求，建议先检查打印机是否支持，不支持就在界面上禁用双面选项。

第五个坑是 QPrintDialog 在某些平台上的本地化问题。在中文环境下，QPrintDialog 的按钮文字和标签应该是中文的（因为它是原生对话框）。但如果你使用的是自定义的 QPrintDialog 子类或者手动添加了额外的控件，这些控件上的文字需要你自己翻译。建议在项目中启用 Qt 的翻译机制，确保 PrintSupport 模块的翻译文件被加载。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，模拟一个文档打印工具。主窗口中间放置一个 QTextEdit，预填多页的示例文本内容。工具栏上有"打印"和"导出 PDF"两个按钮。"打印"按钮先通过 QPrinterInfo::availablePrinters() 检测系统打印机——如果检测到打印机，弹出 QPrintDialog 让用户选择打印机和配置参数，确认后使用 QPainter 绘制 QTextEdit 的内容（自动分页，支持用户选择的页面范围）；如果没有检测到打印机，弹出一个 QMessageBox 询问用户是否导出为 PDF。"导出 PDF"按钮通过 QFileDialog 选择保存路径，直接输出 PDF。打印和导出共用同一个 paintDocument() 绘制函数，该函数读取 QPrinter 的 fromPage/toPage 参数来决定打印范围，在状态栏上显示打印进度。

提示：检测打印机使用 QPrinterInfo::availablePrinters()。打印范围判断使用 printer.printRange() == QPrinter::PageRange。绘制时注意 1-based 页码。

## 6. 官方文档参考链接

[Qt 文档 -- QPrintDialog](https://doc.qt.io/qt-6/qprintdialog.html) -- 打印对话框

[Qt 文档 -- QPrinter](https://doc.qt.io/qt-6/qprinter.html) -- 打印机抽象类

[Qt 文档 -- QPrinterInfo](https://doc.qt.io/qt-6/qprinterinfo.html) -- 打印机信息查询

[Qt 文档 -- QPrinter::PrintRange](https://doc.qt.io/qt-6/qprinter.html#PrintRange-enum) -- 打印范围枚举

---

到这里，QPrintDialog 的核心用法就全部讲完了。exec() 弹出操作系统原生的打印对话框，用户的所有配置直接写入 QPrinter 对象，我们通过 copyCount / printRange / fromPage / toPage / duplex 读取这些参数并驱动 QPainter 的绘制逻辑，当系统没有打印机时通过 PdfFormat 模式提供 PDF 回退。整个流程从用户交互到硬拷贝输出形成了一条完整的管线。

## 进阶：QPrintDialog 进阶


打印的话题，咱们聊到对话框了。QPrintDialog 与 QPrinter 是搭档关系，构造函数拿的就是打印机指针，用户在界面上做的每个决定，最终都写进 QPrinter 本体，您拿到手的就是配置好的打印机对象。笔者把 Qt 6.9.1 打印支持模块的对话框实现从头读到尾，Unix、Windows、macOS 三份平台实现各翻了一遍，本篇从这对搭档怎么共用状态讲起，讲到选项开关的真实默认值、确认键按下之后的写回路径，落到三个平台的分岔。旧稿与网上流传的几处说法，笔者逐一拿行号对过，对不上的当场改讲。

引用文件咱们交代清楚。笔者主读 qabstractprintdialog.cpp 与它的头文件、私有头文件，平台实现是 qprintdialog_unix.cpp、qprintdialog_win.cpp 与 qprintdialog_mac.mm，打印范围那头还要借 qprinter.cpp 对证。入门篇走过的基本三步，造对话框、exec、accept 之后拿配置，本篇不重讲，配套示例是一只多页文本打印器，咱们把玩法放结语。

### 搭档一体：对话框不存状态，状态住在 QPrinter 里

咱们从最反直觉的一处讲起。您调 dialog.setPrintRange，这个值并没有存进对话框，函数体把它原样转给了打印机。

```cpp
void QAbstractPrintDialog::setPrintRange(PrintRange range)
{
    Q_D(QAbstractPrintDialog);
    d->printer->setPrintRange(QPrinter::PrintRange(range));
}
```

（qabstractprintdialog.cpp 第 149-153 行）读取也一样，printRange 读的是打印机里的记录（第 158-162 行）。fromPage 与 toPage 咱们也查了，同样是转发（第 217-231 行）。所以压根不存在“对话框的初始值被用户覆盖”一说，对话框是打印机状态的一张皮，exec 之后您从打印机读到的就是用户改过的终值，这正是搭档设计的用意。

构造函数还有一个不传打印机的重载，只给 parent。您要是这么造，对话框会自己 new 一只 QPrinter 并把 ownsPrinter 置真，析构时替您删掉（第 244-256、84-89 行）。内部造的打印机可以工作，但您拿不到它的配置入口，正经打印流程还是该自己造 QPrinter 传进去。

还有一个联动咱们实测过。构造时要是打印机已经带着页码范围，PrintPageRange 选项会被自动打开。

```cpp
if (newPrinter) {
    printer = newPrinter;
    ownsPrinter = false;
    if (printer->fromPage() || printer->toPage())
        options |= QAbstractPrintDialog::PrintPageRange;
}
```

（qabstractprintdialog.cpp 第 246-250 行）示例在造对话框之前调了 setFromTo(1, 9999)，所以后面那句 setOption(PrintPageRange, true) 其实是重复劳动，选项早就开了。您把顺序倒过来调，不预设范围而想开页码选项，就得自己设。

范围的另一头咱们顺带对清。setFromTo 有个断言，from 大于 to 直接崩（第 205-206 行），而 QPrinter::setFromTo 的实现是清空页范围后仅在 from 与 to 都非零时才加入新范围，两个 0 等于整篇全打（qprinter.cpp 第 1415-1420 行）。setMinMax 则会顺手把 PrintPageRange 选项打开，出处同样落在基类实现（第 168-176 行）。示例里那句 setMinMax(1, 9999)，因此是一举两得。

### 六个选项与两把开关：单翻一位还是整组替换

PrintDialogOption 的全集咱们直接从头文件数给您，PrintToFile 是 0x0001，PrintSelection 是 0x0002，PrintPageRange 是 0x0004，PrintShowPageSize 是 0x0008，PrintCollateCopies 是 0x0010，PrintCurrentPage 是 0x0040，全都写在 qabstractprintdialog.h 第 32-39 行。成员一共六名，0x0020 缺着位，这是历史遗留的空洞，您别去猜那里本来是什么。旧稿写的 DontUseSheet 在 Qt 6 的头文件里不存在，笔者全库检索过，没有这个枚举名。PrintRange 那边倒是四名成员，AllPages、Selection、PageRange、CurrentPage（第 25-30 行），旧稿只数了三个，漏掉的 CurrentPage，恰好是 Windows 原生对话框里支持得最完整的一个。

两把开关的差别，咱们当成重点讲。setOption 一次翻一位，实现是一个异或。

```cpp
void QPrintDialog::setOption(PrintDialogOption option, bool on)
{
    auto *d = static_cast<QAbstractPrintDialogPrivate *>(d_ptr.data());
    if (!(d->options & option) != !on)
        setOptions(d->options ^ option);
}
```

（qabstractprintdialog.cpp 第 97-102 行）setOptions 则是整组替换，您传什么它就变成什么（第 129-138 行）。您要是把 setOptions(PrintSelection) 当成追加用，默认开着的另外几项会被一次性抹掉，打印到文件的入口当场消失。想留旧项就逐个 setOption，或者把想要的组合凑齐了一次性传给 setOptions。

选项的默认值，笔者发现文档与源码说的是两套话。选项属性的文档写着默认全部关闭（第 117-127 行），咱们到私有类的构造函数里一看，它却给 options 塞了四项。

```cpp
QAbstractPrintDialogPrivate()
    : printer(nullptr), pd(nullptr)
    , options(QAbstractPrintDialog::PrintToFile | QAbstractPrintDialog::PrintPageRange |
            QAbstractPrintDialog::PrintCollateCopies | QAbstractPrintDialog::PrintShowPageSize),
      minPage(0), maxPage(INT_MAX), ownsPrinter(false)
```

（qabstractprintdialog_p.h 第 37-43 行）三个平台的 QPrintDialogPrivate 都没有动过初值，所以您一只选项都不设，Unix 对话框照样亮着页码范围、逐份打印、打印到文件。咱们以源码为准，文档那句落后了。Qt 4 时代的 addEnabledOption 与 setEnabledOptions 在 Qt 6 全库无此函数，笔者只在一处文档示例片段里还见过它，您在网上资料里碰到了别往代码里抄。

### 确认键走过的路：从按钮到写回打印机

Unix 实现里，确认键并不是直接接 accept。按钮盒的 accepted 信号，接的是内部槽 _q_checkFields，咱们在 Unix 实现的第 634-638 行看到接线。它查两件事，一件是打印到文件的文件名是否可写、是否覆盖已有文件，另一件是 CUPS 下每张纸页数与奇偶页集不能同时设（第 1195-1244 行），全过才调 accept（第 856-862 行）。您在文件名框里填一个只读路径，对话框会弹警告并且不关，做检查的就是这段。

accept 之后还要再查一遍，查 CUPS 页面语法的合法性与双面打印的 PPD 冲突（第 988-1013 行），查完才执行写回，也就是 setupPrinter（第 737-827 行）。咱们把范围分支原文摘给您。

```cpp
// print range
if (options.printAll->isChecked()) {
    p->setPrintRange(QPrinter::AllPages);
    p->setPageRanges(QPageRanges());
} else if (options.printSelection->isChecked()) {
    p->setPrintRange(QPrinter::Selection);
    p->setPageRanges(QPageRanges());
} else if (options.printCurrentPage->isChecked()) {
    p->setPrintRange(QPrinter::CurrentPage);
    p->setPageRanges(QPageRanges());
} else if (options.printRange->isChecked()) {
    if (q->testOption(QPrintDialog::PrintPageRange)) {
        p->setPrintRange(QPrinter::PageRange);
        p->setFromTo(options.from->value(), qMax(options.from->value(), options.to->value()));
    } else {
        // This case happens when CUPS server-side page range is enabled
        // Setting the range to the printer occurs below
        p->setPrintRange(QPrinter::AllPages);
        p->setPageRanges(QPageRanges());
    }
}
```

（qprintdialog_unix.cpp 第 763-783 行）四选一的单选钮决定 printRange 写哪个值，其余配置也是同样节奏逐项落笔。咱们在源码里数到的有双面模式（第 746-753 行），有页序（第 761 行），还有份数与逐份打印（第 824-826 行）。对话框上半区的选择由 QUnixPrintWidgetPrivate 的同名 setupPrinter 写回，打印机名、输出格式、输出文件名都在那里定（第 1291-1314 行）。全部写完，QDialog::accept 才被调用（第 1011-1012 行）。您之后从 QPrinter 读到的每样东西，都是 setupPrinter 一项项写进去的。

Selection 这个值咱们要单独提醒。写回的只是 printRange 等于 Selection 这个事实，打印机并不知道用户选中了哪些内容，选区由谁提供，全靠应用自己实现。您若没提供选区打印的逻辑，用户选了 Selection，输出多半是空页。不支持选区的应用干脆别开 PrintSelection 选项，按钮藏掉比事后解释便宜。

### 打印到文件：Unix 列表尾上的那一项

PrintToFile 选项在 Unix 上的样子，咱们追了一遍。选项开着时，打印机下拉列表的末尾会被追加一个分隔线和一个“Print to File (PDF)”条目（第 1077-1085 行），选中它，输出格式当场切到 PdfFormat，文件名输入框同时点亮（第 1134-1147 行）。xcb 平台下文件名还有个贴心默认值，取打印机的 docName 拼上 .pdf 后缀，docName 空就用 print.pdf（第 1318-1349 行）。

打印到文件的路有平台边界，您得当心。Windows 实现里有个检查函数 warnIfNotNative，输出格式不是原生格式，它就打一句警告，内容是 QPrintDialog: Cannot be used on non-native printers，然后什么都不做（qprintdialog_win.cpp 第 141-145 行）。构造函数里接着设 WA_DontShowOnScreen（第 154-158 行），整个对话框形同虚设。macOS 的 setVisible 对非原生格式同样直接返回，出处是 qprintdialog_mac.mm 的第 305 行。所以想打印到 PDF，在 Unix 之外得靠 QPrinter 自己的 PdfFormat 输出，别指望对话框。

Windows 与 macOS 走原生对话框，写回逻辑咱们也对了一遍。Windows 用系统的 PrintDlgEx，选项被翻译成 `PD_` 前缀的系统标志，没开 PrintSelection 就设 PD_NOSELECTION，没开 PrintToFile 就设 PD_DISABLEPRINTTOFILE，没开 PrintCurrentPage 就设 PD_NOCURRENTPAGE（第 64-93 行），用户点完打印，另一段函数把结果读回来，用的还是对话框自己的 setPrintRange 与 setFromTo（第 115-139 行），绕一圈终究写进打印机。范围填反了它还会弹“The 'From' value cannot be greater than the 'To' value”并让您重填（第 218-242 行），这层校验是 Unix 那边没有的。macOS 用 NSPrintPanel，咱们数下来 Qt 只翻译了两项，PrintPageRange 对应显示页码范围，PrintShowPageSize 对应纸张尺寸加方向加页面设置附件，份数永远显示，其余选项没人翻译（qprintdialog_mac.mm 第 212-218 行），类文档也写明，macOS 原生对话框不支持 setOptions，咱们在基类实现的第 294-297 行核到这句话。macOS 确认后的范围回读还有个自作主张的映射，from 是 1 且 to 是 INT_MAX，就改写成 AllPages（第 79-93 行）。

### open 与 accepted 信号：不阻塞也能拿到打印机

exec 之外的另一条路咱们收尾讲。QPrintDialog 自己加了一个带打印机参数的 accepted 信号，done 里用单发连接把 QDialog 的 accepted 桥过去，信号参数就是配置好的打印机本身，出处是基类实现的第 365-383 行。配套还有一个 open 重载，您把接收者和槽传进去，对话框关闭时自动断连（第 394-401 行）。类文档还留了一句历史注脚，macOS 的 sheet 老用法已经撤掉，想要 sheet 的窗口模态观感，改用 open 就能拿到（第 299-301 行）。

非阻塞的生命周期归您管，这是用 open 换灵活性的代价。对话框没有 parent 又没人 deleteLater，它就一直留在内存里。示例走的是最普通的 exec 流程，您想改造成 open，接 accepted(QPrinter*) 信号是最省事的接法，槽里拿到的指针，正是您传进构造函数的打印机。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 Qt 6.9.1 源码核对过。

[Qt 文档 · QPrintDialog](https://doc.qt.io/qt-6/qprintdialog.html) -- 打印对话框类，选项与 accepted 信号的说明处

[Qt 文档 · QAbstractPrintDialog](https://doc.qt.io/qt-6/qabstractprintdialog.html) -- 对话框基类，PrintRange 与 PrintDialogOption 枚举的定义处

[Qt 文档 · QPrinter](https://doc.qt.io/qt-6/qprinter.html) -- 打印机类，fromPage 与 toPage 的语义出处

---

打印对话框走完，下一站 [3.74 QPrintPreviewDialog 进阶](74-qprintpreviewdialog)，那边要接的话咱们递一句，预览对话框的打印按钮内部就是 new 一只 QPrintDialog 然后 exec，本篇理清的写回路径在那边原样再用。在 Windows 与 macOS 上输出到 PDF 时，它还会绕开对话框，弹个保存框选好路径后直接存成 PDF。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/73-qprintdialog-advanced/，可执行文件 73-qprintdialog-advanced）。编辑器里躺着四段文本，每段开头一行“--- Page N Section ---”。您点 Print 按钮，Linux 上对话框起步是收拢的，选项区藏在右下角的 Options >> 按钮后面，点开才露出来，因为 qprintdialog_unix.cpp 第 623 行的初始化代码把下半区隐藏了。打印机列表末尾若有一项 Print to File (PDF)，选中它再点 Print，会在您填的路径下生成 PDF，您在范围里填 2 到 3，输出只保留落在所选页上的内容，页脚的 Page X / Y 分母仍是全文总页数，不随所选范围变，因为示例的页脚拿总页数当分母。连着打印两次，第二次对话框里默认选中的仍是全部页面，因为示例每次都重设 AllPages（widget.cpp 第 74 行）。

完成标准照旧。setPrintRange 的值最终存在谁身上，您说得出。setOption 与 setOptions 的差别，以及 setOptions 误当追加用的后果，您答得准。Unix 确认键到写回打印机之间隔着哪两道检查，您数得清。Windows 上拿 QPrintDialog 输出 PDF 会发生什么，您讲得明。
