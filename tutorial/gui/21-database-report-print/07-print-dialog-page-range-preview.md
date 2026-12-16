---
title: "QPrintDialog 选定的页码范围与 QPrintPreviewDialog 里的预览"
description: "咱们把页码范围和份数设置进 QPrinter 再读回来对证，讲清对话框与预览各自的分工，并给一份在桌面环境亲手验证对话框的步骤。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# QPrintDialog 选定的页码范围与 QPrintPreviewDialog 里的预览

上一篇咱们自己划页、自己画表，报表已经能落到文件里了。不过真实程序里，用户在打印前还会向咱们要两样东西：一样是挑页码、定份数的 `QPrintDialog`，另一样是打印之前看一眼的 `QPrintPreviewDialog`。咱们这一篇把两样各自的分工摆清楚，页码范围和份数的读写用程序打印出来对证，因为笔者的开发电脑上没有接打印机，对话框在 offscreen 的环境里也弹不出来，所以桌面环境里的验证步骤咱们单独给您写了一份。

实验依赖的模块跟上一篇相同，本机的 Qt Print Support 是 6.12.0，授权条款也在上一篇交代过了，您要核对的话回上一篇末尾的链接就行，开源这边给的是 GNU 宽通用公共许可的第三版或者第二版。行为基线按 Qt 6.9 的文档核对，片段笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上把它们逐个编译运行了一遍，跑的依然是 offscreen。`QPageRanges` 这个类是 Qt 6.0 引入的，doc.qt.io 的类页面把 since 标注写得明白。

## 页码范围和份数，落在打印机对象上

`QPrintDialog` 的本质是替用户改 `QPrinter` 对象的设置，对话框自己不打印的，收工的时候把页码范围、份数、打印机选择都写进传给它的那个 `QPrinter` 里。咱们不用弹对话框，直接把用户会填的值设置进去，读回来给咱们对证：

```cpp
QPrinter printer(QPrinter::HighResolution);
printer.setOutputFormat(QPrinter::PdfFormat);

const QPageRanges ranges = QPageRanges::fromString(QStringLiteral("2-4,7"));
printer.setPageRanges(ranges);
std::printf("ranges = %s\n",
            printer.pageRanges().toString().toUtf8().constData());
std::printf("first = %d, last = %d\n",
            printer.pageRanges().firstPage(),
            printer.pageRanges().lastPage());
std::printf("contains 3 = %s, contains 5 = %s\n",
            printer.pageRanges().contains(3) ? "true" : "false",
            printer.pageRanges().contains(5) ? "true" : "false");

printer.setPrintRange(QPrinter::PageRange);
printer.setCopyCount(3);
std::printf("copyCount = %d\n", printer.copyCount());
```

运行输出咱们原样贴出来：

```text
ranges = 2-4,7
first = 2, last = 7
contains 3 = true, contains 5 = false
copyCount = 3
```

`QPageRanges` 拿的是字符串“2-4,7”，范围查询的回答都对上了的：第 3 页在范围里，咱们查第 5 页就不在了，页码咱们从 1 数起，`firstPage()` 和 `lastPage()` 给的是 2 和 7。您拿到这些值之后干什么用，上一篇的分页循环接得上：画页的时候问一句 `printer.pageRanges().contains(page)`，不在范围内的页就跳过不画，PDF 的页数和用户挑的范围就对上了。顺带把坏输入也试了一遍，“abc”解析出来是空的：

```text
bad ranges isEmpty = true
```

对话框真的弹出来的时候，读写走的就是同一批接口，用户在范围框里填了什么，`printer.pageRanges()` 里就是什么，您不必再碰对话框的内部。

## 预览怎么配合，paintRequested 是全部的秘密

`QPrintPreviewDialog` 的用法跟打印对话框不一样，它不直接改设置的，而是向您要一个画报表的函数。您把画报表的代码连到它的 `paintRequested(QPrinter*)` 信号上，预览要显示第几页的话，它就把您的画笔引到一张临时的 `QPrinter` 上，画出来的内容直接进了预览的画布：

```cpp
auto* preview = new QPrintPreviewDialog(printer_, this);
connect(preview, &QPrintPreviewDialog::paintRequested,
        this, [this](QPrinter* previewPrinter) {
    paintReport(previewPrinter);   // 上一篇的分页画表代码原样复用
});
preview->exec();
```

咱们要留意的是画报表的函数得写成“给一支笔就画”的形状，上一版的代码正好就是这个样子的：参数是 `QPrinter*`，函数里咱们既不 `new` 打印机，也不去关心输出的去向，打印到纸和画进预览用的是同一个函数。用户在预览里改了纸张方向、改了边距的话，改动落在传进来的打印机对象上，下一遍 `paintRequested` 就用新设置重画了，预览跟着就变了。`connect` 咱们用的是带接收者的四参数写法，窗口销毁的时候连接跟着断掉。

## 桌面环境的验证步骤

对话框的行为咱们在 offscreen 里验证不了，笔者把能在桌面环境亲手走的步骤写给您，装了桌面 Qt 的机器上都走得通。走完一遍您就确认了三件事。对话框确实把设置写进了打印机对象，预览真的复用了画报表的函数，份数对打印到文件的输出也没有副作用。

您在 `data-lab` 的窗口上加两个菜单项，咱们让一个接 `QPrintDialog`，另一个接上面的预览对话框，然后照下面的顺序走一遍。

- 点开打印对话框，打印机随便选一个，范围填 2-4，份数填 3，点确定，回到代码里把 `printer_->pageRanges().toString()` 和 `copyCount()` 打到日志，看到的应该是 2-4 和 3。
- 点开预览对话框，翻到第二页，确认列名还在，跟上一篇的表头行为对上。
- 在预览里把方向改成横向，页面重新排布之后行数变密，说明 `paintRequested` 拿到的确实是改过设置的打印机对象。

## 参考链接

- [QPrintDialog（Qt 6 文档）](https://doc.qt.io/qt-6/qprintdialog.html) -- 对话框选项与 `QPrinter` 设置的读写。
- [QPrintPreviewDialog（Qt 6 文档）](https://doc.qt.io/qt-6/qprintpreviewdialog.html) -- `paintRequested` 信号的官方说明。
- [QPageRanges（Qt 6 文档）](https://doc.qt.io/qt-6/qpageranges.html) -- 范围字符串的解析与查询，Qt 6.0 起提供。

挑页和预览都在用户手里了，卷子的最后一篇咱们请来 Qt PDF，把生成的长文档摆回界面上翻。
