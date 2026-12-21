---
title: "QPrintDialog 速查"
description: "QPrintDialog 怎么创建、怎么设选项、怎么读用户的配置、怎么走非阻塞的 accepted 信号，笔者按用法逐个讲。"
classes:
  - QPrintDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPrintDialog 速查

QPrintDialog 弹出的是系统打印对话框，让您挑打印机、定份数、选范围，用户的每个决定都写进您传进去的 QPrinter。本页按用法把它的 API 过一遍，表现为什么会这样、哪一步会出事，都给您写在手册页里，本页您只看怎么用。

## 创建，连同 exec 的标准三步

创建时您传进一只现成的 QPrinter，`exec()` 返回了 Accepted 之后，配置就已经落在您传的该打印机上，您直接拿它去绘制：

```cpp
#include <QPrintDialog>
#include <QPrinter>

QPrinter printer;
QPrintDialog dialog(&printer, this);
dialog.setWindowTitle("打印文档");
if (dialog.exec() == QDialog::Accepted) {
    QPainter painter(&printer);
    // 用户挑的打印机、份数、范围都在 printer 里
}
```

返回 Rejected 意味着用户点了取消，不过也可能是系统没有可用打印机。稳妥的写法是您弹对话框以前查一下 `QPrinterInfo::availablePrinters()`，为空的话就走 PDF 导出。

## 选项开关：setOption 翻一位，setOptions 整组替换

您想让对话框露出或藏起某个配置区的话，用的就是这两把开关：

```cpp
dialog.setOption(QPrintDialog::PrintSelection, true);      // 翻一位
dialog.setOptions(QPrintDialog::PrintPageRange |
                  QPrintDialog::PrintToFile);              // 整组替换
```

出厂默认开着的是四项，咱们数出来是打印到文件、页码范围、逐份打印和页面尺寸面板。`setOptions()` 做的是替换，您只想加一项的话用它会把其余项抹掉，要加一项的话就请改用 `setOption()`。某项开没开的判断，您用 `testOption()` 来测。

## 读用户的配置：范围、页码和份数

用户确认了之后，您从 `printer` 上读出来的就是对话框里的终值：

```cpp
if (printer.printRange() == QPrinter::PageRange) {
    int from = printer.fromPage();   // 1-based，第一页是 1
    int to = printer.toPage();
}
int copies = printer.copyCount();
QString name = printer.printerName();
```

范围是四选一的枚举：`AllPages`、`Selection`、`PageRange`、`CurrentPage`。没有范围的时候 `fromPage()` 和 `toPage()` 返回 0，您的绘制循环对着 1-based 的页码写。选区打印的内容 Qt 是不提供的，输出什么由您自己实现。

## 非阻塞：open 加 accepted(QPrinter*)

您不想让 `exec()` 停住整个流程的话，接带打印机参数的 accepted 信号：

```cpp
auto *dialog = new QPrintDialog(&printer, this);
connect(dialog, &QPrintDialog::accepted,
        this, &MainWindow::doPrint);
dialog->open();
```

对话框关闭了信号就发出一次，槽里拿到的就是您配好的打印机。`open()` 这个重载还会帮您在关闭时自动断开连接。

## 打印到 PDF

对话框里的打印到文件一项只有 Unix 有。Windows 与 macOS 上您要输出 PDF，用 QPrinter 自己的能力：

```cpp
QPrinter printer;
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName("out.pdf");
QPainter painter(&printer);
```

无打印机的环境您也走这一路，判断的条件就是 `QPrinterInfo::availablePrinters()` 为不为空。

## 另见

- [手册：QPrintDialog](/beginner/03-qtwidgets/73-qprintdialog)，对话框不存状态、选项默认值、确认键的两道检查和平台差异。
- [文档：QPrintDialog（Qt 6）](https://doc.qt.io/qt-6/qprintdialog.html)，[QPrinter](https://doc.qt.io/qt-6/qprinter.html)。
