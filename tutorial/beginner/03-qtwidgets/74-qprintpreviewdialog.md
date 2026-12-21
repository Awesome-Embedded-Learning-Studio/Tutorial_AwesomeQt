---
title: "QPrintPreviewDialog：预览的生成时机和点打印之后"
description: "paintRequested 什么时候发出、预览的每一页怎么来的、点打印那一刻绘制槽为什么再跑一遍、工具栏上怎么加自己的按钮。行为对照 Qt 6.9.1 源码。"
classes:
  - QPrintPreviewDialog
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPrintPreviewDialog：预览的生成时机和点打印之后

QPrintPreviewDialog 是打印前给用户看效果的预览对话框，您把绘制逻辑连到它的 `paintRequested` 信号上，翻页和缩放的活它都替您做好。挑打印机配份数的事归 QPrintDialog，纸张方向和边距的配置归 QPageSetupDialog，这些分工的细节教材里有专篇讨论。

创建它的路数是这样的，您把一只 QPrinter 交给对话框，再把绘制槽也连上了：

```cpp
QPrinter printer;
printer.setPageSize(QPageSize(QPageSize::A4));

QPrintPreviewDialog dialog(&printer, this);
connect(&dialog, &QPrintPreviewDialog::paintRequested,
        this, &MainWindow::paintDocument);
dialog.exec();
```

## 对话框只转发信号，源头在内部的预览控件里

您连到对话框上的 `paintRequested`，其实并不是对话框自己发的。构造的时候它建了一只内部的 QPrintPreviewWidget，把预览控件的信号原样接到了自己的同名信号上（`qprintpreviewdialog.cpp:199–207`），转发就只有这一行了。所以您在槽里读 `sender()` 的话，拿到的其实是预览控件。

头一回显示的时候对话框才让预览生成，`setVisible` 里有个只走一次的分支，它调了 `updatePreview()` 并记下初始化标志（`qprintpreviewdialog.cpp:697–700`）。您在构造之后写的重活，要等对话框真的弹出来才跑。

## 预览的每一页是绘制命令的记录

您在槽里拿 QPainter 往 QPrinter 上画的时候，驱动的其实是一只预览引擎。生成预览的函数把 QPrinter 的绘制引擎临时换成了 QPreviewPaintEngine，跟着发出了 `paintRequested`，画完了再换回去，页表也从打印机里取了回来（`qprintpreviewwidget.cpp:363–368`）。换引擎的实现住在 QPrinter 的私有类里，真正的引擎被存到了一边（`qprinter.cpp:137–153`）。

预览引擎把您的每一次 draw 调用记进了一只 QPicture，也就是屏幕上可重放的绘制命令清单，您每调一次 `newPage()`，它就新起了一只 QPicture，把后面的内容归作新的一页（`qpaintengine_preview.cpp:111–130`）。所以页数是您的 `newPage()` 调用次数定的，预览组件不用您额外告知。

页边距区还有一处您能看见的效果，画进去的内容会被洗淡。每页重放的时候，纸和页之间的区域盖了一层半透明白（`qprintpreviewwidget.cpp:90–95`），您画在边距里的东西还在，只是看着发了白。

## 哪些动作会让 paintRequested 再来一遍

您的绘制槽在一次预览里可能被叫好几回，咱们把触发源数清楚了，副作用才有了着落。首次显示的时候算一回，前面说过了。翻转方向的时候也算一回，`setOrientation` 改完页面方向就调了生成（`qprintpreviewwidget.cpp:572–577`），工具栏的方向钮直接接在这里。点打印的时候又算一回，下一节咱们单独讲它。

所以槽里要是累加全局计数或者往文件里追加内容的话，翻一次方向就多记一份了，这类副作用咱们得在入口处清干净。页面几何也要您每次从参数给的 QPrinter 上现读，方向刚被用户改过的话，缓存的旧矩形只会画错。

槽里改不了触发时机，可您能主动要一次刷新。`updatePreview()` 是公开的槽（`qprintpreviewwidget.cpp:762–767`），您调它就重发一回 `paintRequested`，外部状态变了想让预览跟上，您走它就是正路。

## 点打印那一刻，同一段绘制代码再跑一遍

咱们跟着打印按钮走一遍。用户在预览里点了打印，您的槽就被再调一次。`print()` 的函数体就是一句重发信号（`qprintpreviewwidget.cpp:583–586`），源码里还留了一句注释，说本该复用生成好的页，不过实现没有做。预览时装的是预览引擎，打印时预览模式已经关了，QPainter 直通真正的打印引擎，两边的一致性就靠共用同一个槽来保。

您要是另写一套打印代码绕开这个槽，两边的分页迟早对不上。官方文档给的也是同样的口径，预览用的代码可以原样拿来当实际打印用。

## 预览里改页面设置，走的是方向刷新这条路

示例代码的注释常写“对话框会自动检测 QPrinter 参数变化并刷新预览”，咱们对着源码看，刷新走的其实是一条具体的路。预览工具栏的 Page setup 钮接到了私有槽 `_q_pageSetup` 上，它替您弹出 QPageSetupDialog，用户确认之后就调预览控件的方向函数，而方向函数再调生成（`qprintpreviewdialog.cpp:570–587`）。

对上号之后您要留意的是，刷新的时机挂在方向更新上，用户只改了边距也照样触发一回重新绘制，重活多的话这里是笔开销。槽外的代码自己再起一个 QPageSetupDialog 的话，它确认之后没有任何机制替您刷新预览，得您自己调 `updatePreview()`。

还有一处和没有打印机的机器有关。打印机无效的时候 Page setup 按钮就直接被禁用了，Windows 和 Apple 平台上要是输出格式不是原生打印的，咱们看到的也是同样的禁用（`qprintpreviewdialog.cpp:312–317`）。您的开发电脑上没接打印机的话，这个钮多半是灰的。

## 给工具栏加自己的按钮

预览对话框内部的工具栏是内部主窗口的子对象，主窗口又被改成了普通控件挂在对话框底下（`qprintpreviewdialog.cpp:232–233、296–300`），所以您的 `findChild<QToolBar*>()` 能把它找出来，`addAction` 就能加您自己的按钮：

```cpp
QToolBar *toolBar = dialog.findChild<QToolBar*>();
if (toolBar) {
    auto *watermark = toolBar->addAction("Add Watermark");
    watermark->setCheckable(true);
    connect(watermark, &QAction::toggled, this,
            [this](bool on) { m_watermark = on; });
}
```

勾上开关的那一刻预览不会动，因为 `paintRequested` 的触发权在预览控件手里，示例里那个 bool 只翻了自己。想立刻见效的话，您接着调 `updatePreview()`，走的还是上面说过的正路。工具栏的组装方式属于实现细节，大版本之间可能就挪了位置，判空和降级是您工程里该留的余地。

## 跑一跑配套的工程

入门示例是一个带文本编辑区的窗口，顶上的标签显示了当前的纸张、方向和边距，底下的三个按钮分别是页面设置、打印预览和直接打印，咱们可以挨个点过去：

```bash
cmake -S src/examples/beginner/03-qtwidgets/74-qprintpreviewdialog-beginner -B build/74-qprintpreviewdialog-beginner
cmake --build build/74-qprintpreviewdialog-beginner
./build/74-qprintpreviewdialog-beginner/74-qprintpreviewdialog-beginner
```

您点打印预览，示例文本在 A4 上排出了几页，页面底部有居中的页码，工具栏的末尾还多出了一个示例加的按钮，名字里就写着页面设置的字样。在没有打印机的机器上，预览工具栏自带的 Page setup 是灰的，示例加的那个倒能用。您改完页面设置关掉预览再开一次，页脚的总页数就跟着纸张和方向变了。

进阶示例演示的是水印开关，咱们也跑一遍：

```bash
cmake -S src/examples/advanced/03-qtwidgets/74-qprintpreviewdialog-advanced -B build/74-qprintpreviewdialog-advanced
cmake --build build/74-qprintpreviewdialog-advanced
./build/74-qprintpreviewdialog-advanced/74-qprintpreviewdialog-advanced
```

窗口里摆了一框示例文本，底下一个 Print Preview 按钮等着咱们点。您勾上 Add Watermark，预览还是纹丝不动的，这正是触发权在预览控件手里的活证据。咱们翻一下方向，斜向的水印就连同新方向一起出现在了每页中央。

## 另见

- [速查：QPrintPreviewDialog](/cheatsheet/03-qtwidgets/74-qprintpreviewdialog)，创建、刷新预览和工具栏定制怎么写的速查卡。
- [手册：QPrinter](/beginner/03-qtwidgets/72-qprinter)，打印目标、纸张和边距的载体。
- [手册：QPrintDialog](/beginner/03-qtwidgets/73-qprintdialog)，挑打印机和配份数的对话框。
- [教程：QPrintDialog 选定的页码范围与 QPrintPreviewDialog 里的预览](/gui/21-database-report-print/07-print-dialog-page-range-preview)，两个对话框各自的分工。
- [文档：QPrintPreviewDialog（Qt 6）](https://doc.qt.io/qt-6/qprintpreviewdialog.html)，[QPrintPreviewWidget](https://doc.qt.io/qt-6/qprintpreviewwidget.html)，[QPageSetupDialog](https://doc.qt.io/qt-6/qpagesetupdialog.html)，[QPrinter](https://doc.qt.io/qt-6/qprinter.html)。
