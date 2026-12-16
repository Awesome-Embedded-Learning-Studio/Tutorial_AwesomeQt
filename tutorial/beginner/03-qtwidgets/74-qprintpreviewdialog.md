---
title: "QPrintPreviewDialog：打印预览"
description: "上一篇我们用 QPrintDialog 让用户选择打印机和配置参数，但用户在正式打印之前最想看到的是什么？是效果。打印消耗纸张和墨粉，如果打印出来的内容歪了、表格被截断、字体太大或太小、页码位置不对，用户只能扔掉重打。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QPrintPreviewDialog：打印预览


## 1. 前言 / 打印预览不是锦上添花，是刚性需求

上一篇我们用 QPrintDialog 让用户选择打印机和配置参数，但用户在正式打印之前最想看到的是什么？是效果。打印消耗纸张和墨粉，如果打印出来的内容歪了、表格被截断、字体太大或太小、页码位置不对，用户只能扔掉重打。对于一个正式的桌面应用来说，打印预览不是一个可选功能——它是打印流程中不可缺少的环节。QPrintPreviewDialog 就是 Qt 为此提供的标准预览对话框：它把你的绘制内容渲染在屏幕上，支持翻页、缩放、单页/双页/四页布局切换，用户确认效果无误后再一键发送到打印机。

QPrintPreviewDialog 的设计思路我们在第 72 篇已经接触过了——通过 paintRequested 信号把绘制逻辑委托给调用方。本篇我们要深入到它的交互细节中：如何在 paintRequested 槽函数中正确处理多页绘制，预览对话框自带的翻页和缩放操作是怎么和你的绘制代码联动的，如何通过自定义工具栏添加额外功能（比如页面跳转、打印参数调整），以及如何集成 QPageSetupDialog 让用户在预览过程中随时修改页面参数。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QPrintPreviewDialog 和 QPageSetupDialog 都属于 Qt6::PrintSupport 模块，CMake 配置需要 find_package(Qt6 REQUIRED COMPONENTS Core Gui Widgets PrintSupport) 并链接 Qt6::PrintSupport。示例代码涉及 QPrintPreviewDialog、QPageSetupDialog、QPrinter、QPainter、QMainWindow、QToolBar、QAction、QTextEdit、QVBoxLayout 以及 QFontMetricsF 等类。QPrintPreviewDialog 在没有物理打印机的环境下依然可以正常工作——预览渲染不依赖打印硬件。

## 3. 核心概念讲解

### 3.1 paintRequested 信号与多页绘制

QPrintPreviewDialog 的核心机制是 paintRequested(QPrinter*) 信号。每当对话框需要刷新预览内容时——无论是初次打开、用户翻页、用户改变缩放比例，还是用户修改了页面设置——它都会发射这个信号，把你传入的 QPrinter 指针作为参数传递。你在槽函数中用这个 QPrinter 创建 QPainter 并绘制内容，对话框就会把你的绘制结果显示在预览区域。

这里有一个关键的认知：你的 paintDocument() 槽函数不需要关心用户当前在看哪一页——你必须把所有页面的内容都绘制出来。QPrintPreviewDialog 内部会把你的多页绘制结果缓存起来，然后在预览区域中展示对应的页面。用户翻到第 3 页时，对话框不需要重新调用 paintDocument()——它直接从缓存中取出第 3 页的渲染结果。只有当预览需要完全刷新时（比如用户修改了页面设置），才会重新发射 paintRequested。

```cpp
void MainWindow::onPrintPreview()
{
    QPrinter printer;
    printer.setPageSize(QPageSize(QPageSize::A4));
    printer.setPageMargins(
        QMarginsF(20, 20, 20, 20), QPageLayout::Millimeter);

    QPrintPreviewDialog dialog(&printer, this);
    dialog.setMinimumSize(900, 700);

    connect(&dialog, &QPrintPreviewDialog::paintRequested,
            this, [this](QPrinter *p) {
                paintDocument(p);
            });

    dialog.exec();
}
```

paintDocument() 的实现和直接打印到纸张时完全一样——用 QPainter 逐行绘制文本，遇到页面底部时调用 newPage() 换页。区别在于 QPainter 的底层输出目标不同：在预览模式下，QPainter 把内容渲染到屏幕上的预览缓冲区；在打印模式下（用户点击了预览对话框上的"打印"按钮），QPainter 把内容发送到物理打印机或 PDF 文件。你的绘制代码完全不需要知道这个区别——这正是 QPaintDevice 抽象层的威力。

```cpp
void MainWindow::paintDocument(QPrinter *printer)
{
    QPainter painter(printer);
    if (!painter.isActive()) return;

    QRectF page = printer->pageRect(QPrinter::Point);
    QFont bodyFont("sans-serif", 11);
    painter.setFont(bodyFont);

    const QFontMetricsF fm(bodyFont);
    const qreal lineH = fm.lineSpacing();
    const qreal pageBottom = page.height() - 30;

    qreal y = 30;
    QStringList lines =
        m_textEdit->toPlainText().split('\n');

    for (const auto &line : lines) {
        if (line.isEmpty()) {
            y += lineH * 0.6;
            continue;
        }

        QRectF bounding = fm.boundingRect(
            QRectF(30, y, page.width() - 60, 0),
            Qt::TextWordWrap | Qt::AlignLeft, line);

        // 需要换页
        if (y + bounding.height() > pageBottom) {
            printer->newPage();
            y = 30;
        }

        painter.drawText(
            QRectF(30, y, page.width() - 60,
                   bounding.height()),
            Qt::TextWordWrap | Qt::AlignLeft, line);

        y += bounding.height() + lineH * 0.2;
    }
}
```

有一点值得强调：paintDocument() 可能被多次调用。每次对话框需要刷新时都会重新调用——如果绘制逻辑很重，建议在打开对话框之前把数据准备好，paintDocument() 只负责纯绘制操作。如果你的绘制涉及数据库查询或者文件读取，千万不要在 paintDocument() 中做这些——否则用户每次改变缩放都会触发一次数据库查询，性能会非常差。

### 3.2 翻页与缩放操作

QPrintPreviewDialog 内置了完整的翻页和缩放交互，你不需要写任何额外代码来支持这些功能。

翻页方面，对话框的工具栏上有"上一页"、"下一页"按钮和一个页码输入框。用户可以直接在输入框中键入页码跳转到指定页面，也可以用键盘方向键翻页。对话框底部的状态栏会显示"第 X 页 / 共 Y 页"的信息。这些功能全部是 QPrintPreviewDialog 内置的——它通过你调用 newPage() 的次数来计算总页数，不需要你额外告知。

缩放方面，工具栏上有"放大"、"缩小"、"适应宽度"、"适应页面"等按钮。用户也可以用 Ctrl+鼠标滚轮来缩放预览。缩放操作不会影响打印输出——它只是改变了预览的显示比例。你的绘制代码不应该对缩放做任何响应，因为缩放是预览对话框的 UI 行为，和实际打印无关。

预览布局方面，对话框支持单页、双页并排、四页网格等多种预览模式。工具栏上的页面布局按钮让用户在不同模式之间切换。这些模式只是改变了预览的排列方式——你的绘制代码仍然是一页一页地画，QPrintPreviewDialog 自动把渲染结果排列到对应的布局中。

```cpp
// 预览对话框支持的模式（在工具栏上切换）
// 单页模式: 一次显示一页
// 双页模式: 左右并排显示两页
// 四页模式: 2x2 网格显示四页
```

当你的文档页数很多（比如几十页甚至上百页）时，预览对话框的首次渲染可能需要一些时间。这是因为 paintDocument() 需要把所有页面都绘制一遍。如果你的文档超过 50 页，建议在对话框打开时显示一个等待提示，或者在 paintDocument() 中做适当的性能优化——比如避免不必要的字体加载、减少复杂路径的绘制等。

### 3.3 自定义预览工具栏

QPrintPreviewDialog 的工具栏上已经包含了翻页、缩放、布局切换、打印等标准操作。但有些时候你需要添加自定义功能——比如"跳转到第一页/最后一页"按钮、"更改页面设置"按钮、"导出 PDF"按钮。QPrintPreviewDialog 继承自 QDialog，它内部有一个 QToolBar——你可以通过遍历子对象找到它，然后添加自定义的 QAction。

```cpp
void MainWindow::onPrintPreview()
{
    QPrinter printer;
    printer.setPageSize(QPageSize(QPageSize::A4));

    QPrintPreviewDialog dialog(&printer, this);
    dialog.setMinimumSize(900, 700);

    // 查找对话框内的工具栏并添加自定义操作
    auto toolBars = dialog.findChildren<QToolBar*>();
    if (!toolBars.isEmpty()) {
        QToolBar *toolbar = toolBars.first();

        toolbar->addSeparator();

        // 添加"页面设置"按钮
        auto *pageSetupAction = toolbar->addAction(
            "页面设置");
        connect(pageSetupAction, &QAction::triggered,
                this, [&printer, this]() {
                    QPageSetupDialog pageSetup(&printer, this);
                    if (pageSetup.exec() == QDialog::Accepted) {
                        // 页面设置修改后预览会自动刷新
                    }
                });

        // 添加"导出 PDF"按钮
        auto *exportPdfAction = toolbar->addAction(
            "导出 PDF");
        connect(exportPdfAction, &QAction::triggered,
                this, [&printer]() {
                    QString path = QFileDialog::getSaveFileName(
                        nullptr, "导出 PDF", "preview.pdf",
                        "PDF 文件 (*.pdf)");
                    if (!path.isEmpty()) {
                        printer.setOutputFormat(
                            QPrinter::PdfFormat);
                        printer.setOutputFileName(path);
                    }
                });
    }

    connect(&dialog, &QPrintPreviewDialog::paintRequested,
            this, [this](QPrinter *p) {
                paintDocument(p);
            });

    dialog.exec();
}
```

这段代码有几个要点。第一，我们通过 findChildren<QToolBar*>() 获取预览对话框的工具栏。QPrintPreviewDialog 内部使用了一个工具栏来放置标准的预览操作按钮，我们在它的末尾追加自定义按钮。第二，"页面设置"按钮弹出 QPageSetupDialog，用户修改页面参数后，预览对话框会自动检测到 QPrinter 参数变化并重新发射 paintRequested 来刷新预览——这是 QPrintPreviewDialog 和 QPageSetupDialog 之间内置的联动机制。第三，"导出 PDF"按钮把 QPrinter 的输出格式切换为 PdfFormat——但这里有一个微妙之处：这个操作不会立即触发 PDF 输出，它只是改变了 QPrinter 的配置，后续的打印操作才会使用这个配置。

使用 findChildren 来访问预览对话框的内部工具栏属于一种"非正式"的用法——它依赖 QPrintPreviewDialog 的内部实现细节，未来 Qt 版本可能会改变工具栏的组织方式。如果你的项目对 API 稳定性有严格要求，更安全的做法是提供一个独立的"页面设置"按钮放在预览对话框之外，或者在打开预览对话框之前先让用户通过 QPageSetupDialog 配置好页面参数。

### 3.4 QPageSetupDialog：页面参数配置

QPageSetupDialog 是一个独立的对话框，专门用于配置页面参数——纸张尺寸、页面方向、页边距。它和 QPrintDialog 的关系是互补的：QPrintDialog 负责打印机选择和打印参数（份数、范围、单双面），QPageSetupDialog 负责页面物理参数（纸张大小、方向、边距）。在某些平台上（比如 Windows），QPrintDialog 自带页面设置标签页，这时 QPageSetupDialog 就不需要单独使用了。但在 Linux 和 macOS 上，QPageSetupDialog 提供了独立的页面配置界面。

```cpp
QPrinter printer;
printer.setPageSize(QPageSize(QPageSize::A4));

QPageSetupDialog pageSetup(&printer, this);
if (pageSetup.exec() == QDialog::Accepted) {
    // 用户修改了页面参数，printer 已更新
    qDebug() << "纸张尺寸:"
             << printer.pageSize();
    qDebug() << "方向:"
             << (printer.orientation() == QPrinter::Portrait
                     ? "纵向" : "横向");
    qDebug() << "页边距:"
             << printer.pageLayout().margins();
}
```

QPageSetupDialog 和 QPrintDialog 一样，在用户点击"确定"后直接修改传入的 QPrinter 对象。你不需要从 QPageSetupDialog 上读任何属性——它只是一个参数收集器，所有修改都反映在你传入的 QPrinter 上。

在打印预览流程中集成 QPageSetupDialog 的推荐模式是：先让用户通过 QPageSetupDialog 配置页面参数，然后打开 QPrintPreviewDialog 预览效果。如果用户在预览中发现页面参数不对（比如纸张尺寸选错了），可以再次打开 QPageSetupDialog 修改——修改后预览会自动刷新。这种"配置 -> 预览 -> 调整 -> 再预览 -> 打印"的工作流是桌面应用中最常见的打印交互模式。

```cpp
void MainWindow::onPrintWithSetup()
{
    QPrinter printer;

    // 第一步：页面设置
    QPageSetupDialog pageSetup(&printer, this);
    if (pageSetup.exec() != QDialog::Accepted) {
        return;  // 用户取消了页面设置
    }

    // 第二步：打印预览（使用用户配置的页面参数）
    QPrintPreviewDialog preview(&printer, this);
    preview.setMinimumSize(900, 700);

    connect(&preview, &QPrintPreviewDialog::paintRequested,
            this, [this](QPrinter *p) {
                paintDocument(p);
            });

    if (preview.exec() == QDialog::Accepted) {
        // 用户在预览中点击了打印
        statusBar()->showMessage("打印已发送");
    }
}
```

这种组合式的交互流程给了用户充分的控制权：先设置纸张大小和方向，然后预览确认效果，最后才真正发送到打印机。每一步都有"取消"的机会，避免了盲目打印导致的纸张浪费。

QPageSetupDialog 在不同平台上的外观差异很大。在 Windows 上它是一个标准的页面设置对话框，包含纸张选择、方向切换和页边距输入。在 macOS 上它是原生的 Page Setup 面板。在 Linux 上它可能是 Qt 自己绘制的对话框（如果没有 CUPS 集成的话）。不管外观如何变化，核心功能是一致的：让用户配置纸张尺寸、方向和页边距，然后把配置写入 QPrinter。

## 4. 踩坑预防

第一个坑是 paintDocument() 被频繁调用导致性能问题。QPrintPreviewDialog 在初始化时会调用一次 paintDocument() 来渲染所有页面，之后每次用户修改页面设置或者点击"打印"都会再调用一次。如果你的绘制逻辑中包含耗时操作（数据库查询、文件读取、复杂计算），建议把数据预处理放在 paintRequested 之前完成，paintDocument() 中只做纯绘制。对于特别大的文档，可以考虑在 paintDocument() 中使用 qApp->processEvents() 来保持 UI 响应，但要小心不要导致重入问题。

第二个坑是在 paintDocument() 中修改 QPrinter 参数。paintRequested 的槽函数接收的是一个 const 意义上的 QPrinter 指针——你应该只从中读取参数（比如 pageSize），不应该修改它的输出目标或页面配置。如果你在 paintDocument() 中调用了 printer->setOutputFormat(QPrinter::PdfFormat)，后续的打印行为可能会出问题。参数配置应该在打开对话框之前或通过 QPageSetupDialog 完成，paintDocument() 只负责"画"。

第三个坑是 QPageSetupDialog 修改参数后预览不刷新。正常情况下 QPrintPreviewDialog 会监听 QPrinter 的参数变化并自动重新发射 paintRequested。但如果你在 paintDocument() 执行期间修改了 QPrinter 参数，可能导致刷新时序问题。确保所有页面参数修改都发生在 paintRequested 槽函数之外。

第四个坑是预览对话框和 QPrintDialog 的重复弹出。有些开发者先弹出 QPageSetupDialog，再弹出 QPrintPreviewDialog，最后又弹出 QPrintDialog——三个对话框弹一遍，用户操作非常繁琐。合理的流程是：QPageSetupDialog（可选）-> QPrintPreviewDialog（预览 + 打印按钮）。QPrintPreviewDialog 的工具栏上已经有"打印"按钮，用户在预览中确认效果后直接点打印就行，不需要再弹一个 QPrintDialog。

第五个坑是 findChildren<QToolBar*>() 的兼容性。通过 findChildren 访问 QPrintPreviewDialog 的内部工具栏依赖于 Qt 的内部实现。在 Qt 5.x 和 Qt 6.x 之间，工具栏的组织方式有过变化——未来版本可能进一步调整。如果你的代码需要在多个 Qt 版本上运行，建议对 findChildren 的结果做 nullptr 检查，并提供优雅的降级方案。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，模拟一个文档编辑器。主窗口中间放置一个 QTextEdit，预填多页的示例文本。工具栏上有三个按钮——"页面设置"按钮弹出 QPageSetupDialog 让用户配置纸张尺寸、方向和页边距；"打印预览"按钮打开 QPrintPreviewDialog 显示完整的文档预览（支持自动分页），预览对话框的工具栏上额外添加一个"页面设置"快捷按钮，让用户在预览过程中也能调整页面参数；"直接打印"按钮先弹出 QPrintDialog 让用户选择打印机和配置参数，确认后执行打印。三个功能共享同一个 paintDocument() 绘制函数，该函数读取 QPrinter 的页面参数进行布局，通过 QFontMetricsF 逐行测量并自动分页，每页底部绘制页码。

提示：paintDocument() 通过 printer->pageRect(QPrinter::Point) 获取可用区域。预览对话框的工具栏通过 findChildren<QToolBar*>() 获取，在上面添加 QAction 触发 QPageSetupDialog。

## 6. 官方文档参考链接

[Qt 文档 -- QPrintPreviewDialog](https://doc.qt.io/qt-6/qprintpreviewdialog.html) -- 打印预览对话框

[Qt 文档 -- QPageSetupDialog](https://doc.qt.io/qt-6/qpagesetupdialog.html) -- 页面设置对话框

[Qt 文档 -- QPrinter](https://doc.qt.io/qt-6/qprinter.html) -- 打印机抽象类

[Qt 文档 -- QPrintDialog](https://doc.qt.io/qt-6/qprintdialog.html) -- 打印对话框

---

到这里，QPrintPreviewDialog 的核心用法就全部讲完了。paintRequested 信号和 QPagedPaintDevice 的多页绘制机制让我们用一份代码同时服务于屏幕预览和硬拷贝输出，内置的翻页和缩放交互免去了手动实现的成本，自定义工具栏扩展了预览对话框的功能边界，QPageSetupDialog 的集成使得"配置 -> 预览 -> 打印"的完整工作流成为可能。掌握了这些，你的应用的打印功能在用户体验上就和专业的文档编辑器站在了同一个水平线上。

## 进阶：QPrintPreviewDialog 进阶


上一篇的 QPrintDialog 把挑打印机的活交给了用户，本篇的 QPrintPreviewDialog 再往前送一步，纸还没走到打印机，用户就能在屏幕上翻看每一页。它看着像个黑盒，内部组装得其实很朴素，一只 QPrinter，加一只 QPrintPreviewWidget，外面套一层带工具栏的 QMainWindow。预览机制里，每一页都是拿您的绘制代码现打的，点打印那一刻，同一段代码再跑一遍。

引用文件咱们交代清楚。笔者把打印支持模块里的 qprintpreviewdialog.cpp 与 qprintpreviewwidget.cpp 从头读到尾，预览引擎那头又借 qprinter.cpp 与 qpaintengine_preview.cpp 对证，行号全部对着 Qt 6.9.1 标注。入门篇走过的连接 paintRequested、exec 的基本套路不重讲，本篇从内部组装讲到预览生成的真实路径，再落到缩放实现与工具栏定制，配套示例是一只带水印开关的预览对话框，玩法放在结语。

### 内部组装：一只 QPrinter 加一只 QPrintPreviewWidget

构造时传不传 QPrinter，走的分支咱们在 init 里都能看清。传了，QPrintPreviewWidget 直接拿它建出来，指针原样存下（qprintpreviewdialog.cpp 第 199-201 行）。没传，对话框自己 new 一只 QPrinter，默认落在系统默认打印机上，并记下 ownPrinter 标志（第 203-206 行）。析构时只删除自己造的 QPrinter，您传入的打印机由您自己管（第 681-688 行）。

```cpp
if (_printer) {
    preview = new QPrintPreviewWidget(_printer, q);
    printer = _printer;
} else {
    ownPrinter = true;
    printer = new QPrinter;
    preview = new QPrintPreviewWidget(printer, q);
}
QObject::connect(preview, SIGNAL(paintRequested(QPrinter*)), q, SIGNAL(paintRequested(QPrinter*)));
```

（qprintpreviewdialog.cpp 第 199-207 行）末尾那行 connect，值得咱们停一停。您连到对话框上的 paintRequested，源头在内部的预览控件里，对话框只做转发，转发代码就在第 207 行。本篇后面讲的所有触发时机，起点都在 QPrintPreviewWidget 那一侧。

最外层的组装也顺路看清。对话框内部建了一只 QMainWindow 的派生类，它把 createPopupMenu 重载成返回空指针，免得用户右键点出工具栏菜单（第 47-52 行）。工具栏从适应宽度到打印按钮挨个摆好（第 232-282 行），预览控件当中央部件（第 297 行），主窗口随后被强制改成普通子部件挂进对话框（第 298-300 行）。窗口标题会拼上打印机的 docName（第 307-310 行）。还有一处联动咱们实测会碰到，打印机无效时 Page setup 按钮直接禁用，Windows 与 Apple 平台上输出格式不是原生打印时同样禁用，见第 312-317 行。咱们在没有配置打印机的环境里跑示例，这个钮多半是灰的。

### 预览的每一页都是现打的

预览从哪来，咱们从对话框第一次显示跟起。setVisible 里有个只跑一次的分支，头一回显示时调 preview->updatePreview，分支在第 693-702 行。updatePreview 本体在第 758-768 行，它再调 generatePreview，函数体在第 355-377 行。generatePreview 就是预览的主流程，咱们把核心几行原文摆出来。

```cpp
if (printer->d_func()->previewMode())
    return;
printer->d_func()->setPreviewMode(true);
emit q->paintRequested(printer);
printer->d_func()->setPreviewMode(false);
pictures = printer->d_func()->previewPages();
```

（qprintpreviewwidget.cpp 第 365-370 行）这几行得连着 qprinter.cpp 里的 setPreviewMode 一起读。预览模式打开时，QPrinter 的打印引擎与绘制引擎被临时换成一只 QPreviewPaintEngine，真正的引擎被存到一边（qprinter.cpp 第 137-153 行）。您的绘制槽拿 QPainter 往 QPrinter 上画的时候，驱动的其实是预览引擎，它把每一次 draw 调用记录进一只 QPicture。begin 建头一页（qpaintengine_preview.cpp 第 47-62 行），您每调一次 newPage，它就新起一只 QPicture 记下一页（第 111-134 行）。画完，generatePreview 关掉预览模式，把页表要回来（第 369-370 行）。

记录完的 QPicture 接着被摆进图形场景。populateScene 给每页造一只 PageItem（第 298-315 行），显示时 PageItem::paint 画好纸与阴影，再 drawPicture 把记录的绘制命令原样重放（第 87 行），页边距区还会被盖上一层半透明白，您画进边距的内容看起来就被洗淡了（第 89-95 行）。这里笔者要当面驳一条说法，旧稿与网上流传的讲法都称预览在内存里生成 PDF 再栅格化成图像，笔者在源码里找不到支持的代码，真实路径是 QPicture 记录加重放，从头到尾没有一张 PDF。

哪些动作会让 paintRequested 再来一遍，笔者把源头数了一遍。对话框首次显示算一次。翻转 Portrait 与 Landscape 也算一次，工具栏的方向钮没有经过对话框的私有槽，直接接到预览控件的方向函数上（qprintpreviewdialog.cpp 第 374-375 行），一个接 setPortraitOrientation，另一个接 setLandscapeOrientation。它们落到 setOrientation，改完页面方向就调 generatePreview，函数在 qprintpreviewwidget.cpp 第 572-577 行。Page setup 对话框确认后同样走一遍方向更新，出处是第 570-587 行。点打印按钮时还会来一次，咱们下一节单独讲。所以您的绘制槽在一次预览里可能被叫好几回，绘制逻辑必须每次都从零画到尾。槽里要是往文件里追加内容或者累加全局计数，翻一次方向就多记一份，这类副作用得在入口处清干净。页面几何也得每次从参数给出的 QPrinter 上现读，方向刚被用户改过，缓存的旧矩形只会画错。

### 点打印之后：同一段绘制代码再跑一遍

工具栏的 Print 按钮接到 _q_print，咱们跟着它走一遍 Unix 的路径。它按需建一只 QPrintDialog，exec 等用户确认（qprintpreviewdialog.cpp 第 560-561 行）。用户点了接受，它才调 preview->print()，随后把对话框收下（第 562-568 行）。preview->print() 的函数体只有一行，就是再发一次 paintRequested，出处是 qprintpreviewwidget.cpp 第 582-587 行。源码里还留着一句注释，说本该复用生成好的页，实现没做，就在第 585 行。

所以打印与预览共用的就是同一个槽，区别只在 QPrinter 当前装的是哪只引擎。预览时装 QPreviewPaintEngine，打印时预览模式已关，QPainter 直通真正的打印引擎。类文档把这套用法写得很直白，预览用的代码可以原样拿来当实际打印用，包括 newPage（qprintpreviewdialog.cpp 第 632-640 行）。预览与打印的一致性就靠这一点保证，您要是另写一套打印代码，两边的分页迟早分道扬镳。

平台差异咱们也交代一句。Windows 与 Apple 上输出格式不是原生打印时，Print 按钮走的是导出 PDF 的路，弹文件保存框，后缀补上 .pdf，随后照样调 preview->print()。出处 qprintpreviewdialog.cpp 第 542-559 行。预览终究是记录下来的绘制命令在屏幕上重放，几何一致，设备渲染不完全一致，打印机的分辨率与色彩和屏幕有物理差别，版面照预览走，成色以打印机为准。

### fitToWidth 与 fitInView：缩放的实现路径

工具栏的 Fit width 与 Fit page 两个钮都接进 _q_fit，咱们看槽里的转发。Fit page 走 fitInView()，Fit width 走 fitToWidth()，转发逻辑在 qprintpreviewdialog.cpp 第 470-477 行。这一对函数在预览控件那边都是一行的便利函数。

```cpp
void QPrintPreviewWidget::fitToWidth()
{
    setZoomMode(FitToWidth);
}
```

（qprintpreviewwidget.cpp 第 670-673 行）fitInView 同款，只是换成 setZoomMode(FitInView)，位置在第 679-682 行。咱们接着看 setZoomMode，缩放走哪条路由它定。模式是 FitInView 或 FitToWidth 时，fitting 置真并立刻调 _q_fit(true)。是 CustomZoom 时，fitting 置假（第 689-699 行）。

_q_fit 里的活分两条路，咱们对着源码看。FitToWidth 拿视口宽度除以目标页宽得到比例，套上变换矩阵，再把视野对到页顶（第 220-229 行）。另一条路走 graphicsView 的 fitInView，KeepAspectRatio，整页塞进视口（第 231 行）。算完把 zoomFactor 按变换矩阵的 m11 乘上打印机与控件的逻辑 DPI 之比回写（第 239 行），打印页从打印机分辨率缩到屏幕分辨率，靠的就是这一步。

手动缩放那一路咱们顺带看清。zoomIn 与 zoomOut 的默认系数是 1.1（qprintpreviewwidget.h 第 52-53 行）。实现那头把模式切成 CustomZoom，再乘上变换，出处是 qprintpreviewwidget.cpp 第 400-404 与 593-611 行。工具栏上的加减号钮带自动重复，间隔 200 毫秒（qprintpreviewdialog.cpp 第 284-294 行）。缩放下拉框预置了 12.5% 到 800% 的档位（第 224-226 行，表存的是两倍值、显示时再除回）。手输超界的值，验证器在 1 到 1000 的范围上拦（第 222 行），Intermediate 状态回车没反应，焦点移走时打回原值（第 101-105 行），qprintpreviewdialog.cpp 第 596-607 行的夹取只在别的路径兜底。

### 视图模式与当前页

视图模式枚举有三个成员，咱们在 qprintpreviewwidget.h 第 24-28 行里能数全。单页是 SinglePageView。对页是 FacingPagesView。总览是 AllPagesView。私有构造里默认 SinglePageView，缩放模式默认 FitInView，缩放系数 1（qprintpreviewwidget.cpp 第 147-152 行）。对话框工具栏的初始勾选与它对得上，Fit page 与单页显示是选中态，对应 qprintpreviewdialog.cpp 第 403-409 行。三个显示钮接到 _q_setMode，选总览时切 AllPagesView，把适应、翻页与页码框一并禁用（第 515-523 行），切回单页或对页再启用并重新适应（第 529-535 行）。setViewMode 那头，总览分支还会把缩放模式改成 CustomZoom，fitting 关掉（第 546-551 行）。

总览的网格排布写在 layoutPages 里。纵向纸取列数为页数开方向上取整，横向纸向下取整，随后再补成偶数列，注释写明偶数列更好看（第 323-331 行）。对页模式固定两列，位置表多算一格，首页没有对页，注释也写明白了（第 332-345 行）。当前页怎么定，是滚动时算的，calcCurrentPage 拿视口与每页的重叠面积比大小，面积最大的那页胜出，打平取页码小的（第 257-275 行）。滚动条的 valueChanged 就接在这个槽上，连线在第 285-286 行。咱们拖着滚动条翻看，工具栏的页码框跟着变，动力就在这里。

### 给工具栏塞自己的按钮

内部工具栏并没有藏进私有类，它是内部主窗口的子对象，主窗口又挂在对话框底下（qprintpreviewdialog.cpp 第 232-233 与 296-300 行），所以 findChild<QToolBar*>() 能把它找出来，addAction 就能加您自己的按钮。示例加的是一个可勾选的 Add Watermark 开关。

勾选水印的现象值得您亲手试。示例的开关只翻一个 bool，不碰预览，paintRequested 的触发权在预览控件手里，所以勾上 Add Watermark 的那一刻预览纹丝不动。您点一下工具栏的 Portrait 或 Landscape，方向一翻，generatePreview 重跑，斜向的 DRAFT 水印连同新方向一起出现在每页中央。想勾完立刻见效，咱们可以拿 findChild 找到内部预览控件，模板参数写 QPrintPreviewWidget，然后调它的 updatePreview()，这是公开槽（qprintpreviewwidget.cpp 第 758-768 行），语义就是重发生一次 paintRequested，比借方向翻转绕路要体面。

依赖内部控件结构的做法要留余地。findChild 找不到就返回空指针，工具栏与预览控件的组装方式属于实现细节，大版本之间可能挪窝，判空加降级是您工程里该有的姿势，示例里 if (toolBar) 的判空就是这个意思。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 Qt 6.9.1 源码核对过。

[Qt 文档 · QPrintPreviewDialog](https://doc.qt.io/qt-6/qprintpreviewdialog.html) -- 打印预览对话框，paintRequested 信号与内部组装的文档出处

[Qt 文档 · QPrintPreviewWidget](https://doc.qt.io/qt-6/qprintpreviewwidget.html) -- 预览控件，ViewMode 与 ZoomMode 枚举以及缩放便利函数的定义处

[Qt 文档 · QPrinter](https://doc.qt.io/qt-6/qprinter.html) -- 打印机类，预览模式换引擎就发生在它身上

[Qt 文档 · QPageSetupDialog](https://doc.qt.io/qt-6/qpagesetupdialog.html) -- 页面设置对话框，预览工具栏 Page setup 按钮弹出的就是它

---

03-qtwidgets 卷到这里就走完了，从布局与事件一路走到打印预览，控件的家底咱们翻过了一遍。往后的去处，教程线进 [05 其他模块卷的 QtSql 一篇](../../legacy/advanced/05-other-modules/01-qtsql-advanced)，QtSql 与 QtCharts 在那边开卷。实例库那头则是成品级的练手货，widget 与 app 两栏可逛，拿成品对照本卷学过的控件，正好补上从学会到做出的那一段。

想动手的您把示例跑起来（`examples/advanced/03-qtwidgets/74-qprintpreviewdialog-advanced/`，可执行文件与工程同名）。窗口里是一框示例文本加一个 Print Preview 按钮，点开预览，示例文本在 A4 上排出三四页，页码框能看到总数，没有打印机的环境里 Page setup 是灰的。您勾上 Add Watermark，预览没动静，翻转一次 Portrait，水印才在每页中央现身，这正是 paintRequested 只在预览重生成时发生的活证据。缩放框里手输 5000 回车，框里没反应，把焦点移走，它打回原值，超界的输入由验证器在回车那一步就拦下了。再点总览钮，所有页排成偶数列的网格，适应与翻页钮一起变灰，切回单页再拖动滚动条，页码框自己往上走。

完成标准照旧。paintRequested 的源头在哪一行、被谁转发，您说得出。预览页是 QPicture 还是内存 PDF，您答得准。打印那一刻有没有复用预览生成好的页，您讲得清。fitToWidth 最终落到哪个函数、缩放比例怎么算，您能对着源码指出来。
