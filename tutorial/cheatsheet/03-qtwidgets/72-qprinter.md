---
title: "QPrinter 速查"
description: "QPrinter 怎么创建、怎么配页面、怎么分页、怎么接打印预览和导出 PDF，笔者按用法逐个讲。"
classes:
  - QPrinter
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPrinter 速查

QPrinter 是打印和 PDF 输出的绘制目标，您拿 QPainter 往上面画，内容就去了纸面或者文件。笔者在本页按用法把它的 API 讲了一遍，行为和机制的解释都归手册页管，本页您只看怎么用。

## 创建，CMake 单独引入 PrintSupport

您要在工程里用 QPrinter，CMake 的 `find_package` 就得带上 PrintSupport 组件，`Qt6::PrintSupport` 也要写进链接的目标里，漏了它编译报的就是一排 undefined reference，这是笔者见过最多的一种失败：

```cpp
#include <QPrinter>
#include <QPainter>

QPrinter printer;
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName("report.pdf");
printer.setPageSize(QPageSize(QPageSize::A4));

QPainter painter(&printer);
painter.drawText(100, 100, "Hello, printer");
```

输出格式是有两档的，`PdfFormat` 写的是文件，`NativeFormat` 走的是系统打印。您不设格式直接构造的话，拿到的是哪个要看您的机器上有没有可用的打印机，所以想要确定的行为，您就显式地写 `setOutputFormat()`。

## 页面配置：setPageSize、setPageOrientation、setPageMargins

您把纸张、方向和边距都设好了，可绘制的区域就定了下来，不过它们都得赶在 `QPainter::begin()` 以前：

```cpp
printer.setPageSize(QPageSize(QPageSize::A4));
printer.setPageOrientation(QPageLayout::Portrait);
printer.setPageMargins(QMarginsF(15, 15, 15, 15),
                       QPageLayout::Millimeter);
```

QMarginsF 的四个值是按左、上、右、下的顺序填的，单位的默认值就是毫米，您按磅填的话写 `QPageLayout::Point`。`pageRect(QPrinter::Point)` 读回的是可绘制区域，您排版以前查它一眼，配置对不对当场就知道了。

## 分页：newPage 和 pageRect

QPainter 不会替您换页，空间不够的时候您就调 `printer.newPage()`，它结束当前页、开出一页新的：

```cpp
QRectF page = printer.pageRect(QPrinter::Point);
qreal y = 20;
for (const QString &line : lines) {
    if (y + lineH > page.height() - 20) {
        printer.newPage();
        y = 20;
    }
    painter.drawText(QPointF(20, y), line);
    y += lineH;
}
```

第一页在 `QPainter::begin()` 的时候就已经备好了，您前面不用调 newPage。咱们建议您每页从一个固定的基准起笔，字体也是每个区域重设一遍的，上一页留下的坐标就不要依赖了。

## 打印预览：QPrintPreviewDialog

用户要在打印以前看一眼效果的话，您就连预览对话框的 `paintRequested` 信号，您的槽里照常开 QPainter 画：

```cpp
QPrinter printer;
QPrintPreviewDialog dialog(&printer, this);
connect(&dialog, &QPrintPreviewDialog::paintRequested,
        this, &MainWindow::paintDocument);
dialog.exec();
```

该槽函数是会被调多次的，用户点打印的那一次走的也是它，所以画内容的代码您只写一份，预览和打印就自动共享了。

## 导出 PDF：PdfFormat 加输出文件名

您把输出格式切成了 `PdfFormat`、再给一个文件名，后面的绘制代码就和打印的完全一样了：

```cpp
QPrinter printer(QPrinter::HighResolution);
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName("report.pdf");
```

`HighResolution` 这一档输出的精度更高，而按 point 计的字号不受它影响，这点您可以放心。要打印和导出走同一份绘制函数的话，您把函数签名写成收 `QPrinter*` 的，目的地就交给调用方去定了。

## 速览

| 用法 | 关键调用 | 效果 |
| --- | --- | --- |
| 写 PDF | `setOutputFormat(PdfFormat)` 加 `setOutputFileName` | 绘制内容写进文件 |
| 配页面 | `setPageSize`、`setPageOrientation`、`setPageMargins` | 决定可绘制区域 |
| 查区域 | `pageRect(QPrinter::Point)` | 返回可绘制矩形 |
| 换页 | `newPage()` | 结束当前页，开一页新的 |
| 预览 | `QPrintPreviewDialog` 加 `paintRequested` | 用户打印以前看效果 |

## 另见

- [手册：QPrinter](/beginner/03-qtwidgets/72-qprinter)，默认构造拿到什么格式、newPage 之后画笔的状态、分辨率档位的换算。
- [手册：QPrintDialog](/beginner/03-qtwidgets/73-qprintdialog)，选打印机、份数和页码范围交给用户拍板。
- [文档：QPrinter（Qt 6）](https://doc.qt.io/qt-6/qprinter.html)，[QPageSize](https://doc.qt.io/qt-6/qpagesize.html)、[QPrintPreviewDialog](https://doc.qt.io/qt-6/qprintpreviewdialog.html)。
