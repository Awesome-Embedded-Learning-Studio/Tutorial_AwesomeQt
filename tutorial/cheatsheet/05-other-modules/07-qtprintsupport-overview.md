---
title: "QPrinter 速查"
description: "怎么导出 PDF、怎么弹打印对话框、怎么做打印预览、怎么设纸张边距和翻页，笔者按用法逐个讲。"
classes:
  - QPrinter
  - QPrintDialog
  - QPrintPreviewDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPrinter 速查

QPrinter 是 QtPrintSupport 里的输出目标，您往它上面用 QPainter 画，画的东西去了纸还是去了 PDF 文件，取决于它的输出格式。笔者在本页按用法把 API 讲一遍，行为背后的机制和会出的事，笔者都放在手册页里了，本页您只看怎么写。

## 导出一份 PDF

您把格式和文件名设好了，QPainter 往上一画就成了：

```cpp
#include <QPrinter>
#include <QPainter>

QPrinter printer(QPrinter::HighResolution);
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName("report.pdf");
printer.setPageSize(QPageSize(QPageSize::A4));

QPainter painter(&printer);
painter.drawText(100, 100, "你好，纸面");
painter.end();
```

`setOutputFormat` 的另一个值是 `NativeFormat`，它走的是真打印机。构造参数 `QPrinter::HighResolution` 让分辨率跟着设备走而变，导 PDF 时它也是较高的精度，打印和导出咱们都建议您带上它。文件在 `painter.end()` 之后才算写完了，end 以前 `QPainter::isActive()` 是真的。

## 弹出打印对话框，交给用户挑打印机

```cpp
#include <QPrintDialog>

QPrinter printer(QPrinter::HighResolution);
QPrintDialog dialog(&printer, this);
dialog.setWindowTitle("打印报表");
if (dialog.exec() == QDialog::Accepted) {
    QPainter painter(&printer);   // printer 已经带着用户的选择
    drawReport(painter);
    painter.end();
}
```

`exec()` 返回 `QDialog::Accepted` 表示用户按了打印，用户选的打印机、份数和页码范围那时已经写进了 printer，咱们只管开画笔。返回 `Rejected` 的话就什么都不做。机器上没有打印机时列表是空的，用户点不了打印，您想兜底就退到上面的导 PDF。

## 打印之前看一眼：QPrintPreviewDialog

预览靠的是 `paintRequested` 信号，您把渲染函数连上去：

```cpp
#include <QPrintPreviewDialog>

QPrinter printer(QPrinter::HighResolution);
printer.setPageSize(QPageSize(QPageSize::A4));
QPrintPreviewDialog preview(&printer, this);
connect(&preview, &QPrintPreviewDialog::paintRequested, this,
        [](QPrinter *p) { renderDocument(p); });
preview.exec();
```

预览要出画面时它就发一次 `paintRequested` 给您，用户在预览里按了打印按钮，它又发了一次给您，这一次画的内容才是真送出去的。所以渲染函数咱们要写成独立的一份，打印和预览咱们都调它，效果就天然一致了。用户点预览里的打印按钮，您不用再弹 QPrintDialog。

## 纸张、方向和页边距

这几个设置走的都是 QPageLayout 那一套，咱们建议尺寸用毫米来说，这样写最不容易出错了：

```cpp
#include <QPageLayout>

printer.setPageSize(QPageSize(QPageSize::A4));
printer.setPageOrientation(QPageLayout::Landscape);
printer.setPageMargins(QMarginsF(20, 20, 20, 20), QPageLayout::Millimeter);
QRectF page = printer.pageRect(QPrinter::DevicePixel);   // 可绘制区域
```

`pageRect(QPrinter::DevicePixel)` 给您的是扣掉了边距的可绘制矩形，它的单位是设备像素，数值是跟着分辨率走的。您想知道毫米数的话，用 `pageRect(QPrinter::Millimeter)` 这个重载就好办了。这些设置其实用户也能在对话框里改，您代码里写的值是初始值而已。

## 内容超过一页：newPage

画满了一页之后您调 `newPage()`，后面的内容就去了下一页：

```cpp
QPainter painter(&printer);
painter.drawText(100, 100, "第一页的内容");
printer.newPage();
painter.drawText(100, 100, "第二页的内容");
painter.end();
```

`newPage()` 返回的是 `bool`，`QPainter` 还没在这个 QPrinter 上开始画的时候它返回 `false`，所以翻页您要写在 `begin()` 和 `end()` 之间。每一页画到了哪里算满，得您自己拿绘制的坐标和 `pageRect()` 比。

## 常用函数速览

| 函数 | 干什么 |
| --- | --- |
| `setOutputFormat(PdfFormat)` | 切到导出 PDF，配合 `setOutputFileName()` |
| `setPageSize(QPageSize::A4)` | 定纸张，常配 `QPageSize::A4` |
| `setPageMargins(..., Millimeter)` | 定边距，毫米单位 |
| `pageRect(QPrinter::DevicePixel)` | 读可绘制区域 |
| `newPage()` | 翻到下一页，任务没激活时返回 `false` |
| `printerState()` | 读任务状态，`Active` 表示正在输出 |

## 另见

- [手册：QtPrintSupport](/beginner/05-other-modules/07-qtprintsupport-overview)，默认分辨率、引擎切换、预览反复调 paintRequested 的来历。
- [文档：QPrinter（Qt 6）](https://doc.qt.io/qt-6/qprinter.html)，[QPrintDialog](https://doc.qt.io/qt-6/qprintdialog.html)，[QPrintPreviewDialog](https://doc.qt.io/qt-6/qprintpreviewdialog.html)。
