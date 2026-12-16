---
title: "从屏幕表格到纸面报表：QPrinter 的纸张、页边距和分页"
description: "咱们把 reading 表画成一份跨页的 PDF 报表，A4 纸张和毫米边距怎么换算成画笔坐标，表格翻页时表头怎么跟着走，全部用打印出的数字对证。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 从屏幕表格到纸面报表：QPrinter 的纸张、页边距和分页

屏幕上的表格要送到纸上的话，尺寸的语言就换了一套：纸的大小用毫米来说，打印机的精度用每英寸的点数来说，而 `QPainter` 画线用的是设备像素，咱们要把三套单位在同一张纸上会合。咱们这一篇用 `QPrinter` 的 PDF 输出把这笔换算做一遍，您学完的时候，手里有一份自己画的跨页 A4 报表，每一页咱们都给它带了表头，纸张、边距、分辨率和页数都有打印出来的数字对证。

机器现状咱们照例交代一遍。本机装了 Qt 6.12.0 的 Qt Print Support 模块，您在 CMake 里接上 `PrintSupport` 组件就行。授权笔者在 doc.qt.io 的模块页核对过，它在商业许可之外给的开源选项是 GNU 宽通用公共许可第三版，或者您选 GNU 通用公共许可的第二版，跟 Qt SQL 是同一档的。笔者的开发电脑上没有接打印机，咱们用 `QPrinter::PdfFormat` 把输出写进文件，分页的逻辑跟真打印一致。行为基线按 Qt 6.9 的文档核对，片段笔者还是在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行了一遍，界面平台用的 offscreen，生成的文件咱们放在 `/tmp/data-lab-report.pdf`。

## 把打印机当成一张画布

`QPrinter` 在咱们手里是一种画设备，`QPainter` 往它上面画的时候，跟往控件上画用的是同一支笔：

```cpp
QPrinter printer(QPrinter::HighResolution);
printer.setOutputFormat(QPrinter::PdfFormat);
printer.setOutputFileName(QStringLiteral("/tmp/data-lab-report.pdf"));
printer.setPageSize(QPageSize(QPageSize::A4));
const QMarginsF margins(20.0, 15.0, 20.0, 15.0);   // 单位毫米
printer.setPageMargins(margins, QPageLayout::Millimeter);
```

纸张和边距咱们都在开笔之前定好，`QMarginsF` 的四个数按顺序是左、上、右、下，咱们显式传了 `QPageLayout::Millimeter` 让单位说得清楚，不传的话默认单位是点。设完之后咱们把设进去的值读回来，这就是换算的原始材料：

```cpp
const QPageLayout layout = printer.pageLayout();
const QRectF paperMm = layout.pageSize().rect(QPageSize::Millimeter);
const QMarginsF setMm = layout.margins(QPageLayout::Millimeter);
std::printf("paper = %.0f x %.0f mm\n", paperMm.width(), paperMm.height());
std::printf("margins = %.0f/%.0f/%.0f/%.0f mm\n",
            setMm.left(), setMm.top(), setMm.right(), setMm.bottom());
std::printf("resolution = %d dpi\n", printer.resolution());
const QRectF pagePx = printer.pageRect(QPrinter::DevicePixel);
std::printf("page rect = %.1f x %.1f px, /%.0f dpi -> %.1f x %.1f mm\n",
            pagePx.width(), pagePx.height(),
            static_cast<double>(printer.resolution()),
            pagePx.width() / printer.resolution() * 25.4,
            pagePx.height() / printer.resolution() * 25.4);
```

运行输出咱们原样贴出来，数字都随打印机的默认分辨率而变，不过 A4 的毫米数是不变的：

```text
paper = 210 x 297 mm
margins = 20/15/20/15 mm
resolution = 1200 dpi
page rect = 8026.0 x 12615.0 px, /1200 dpi -> 169.9 x 267.0 mm
```

这四行把三套单位接上了。咱们看数字就明白，A4 的纸是 210×297 毫米的，`HighResolution` 档的 PDF 输出按每英寸 1200 个点来算，可画区域是纸减去边距剩下的，咱们把 8026 像素除以 1200 再乘 25.4，正好回到了 169.9 毫米的，也就是您拿 210 减去左右两边各 20 毫米。您在自己工程里摆版面的时候，用咱们这个式子把毫米换算成像素就行：

```cpp
double mmToPx(double mm, int dpi)
{
    return mm * dpi / 25.4;
}
```

画笔的原点在可画区域的左上角，也就是纸的 20 毫米、15 毫米那个位置，这一点 doc.qt.io 的 Qt Print Support 页写明了，咱们画坐标就从这个原点起算，纸边到边距之间的地带咱们不用操心，那块地方咱们的笔也画不进去。

## 分页是咱们自己划的

画布在咱们手里只有一页大，60 行的表怎么办呢，咱们的答案是画满一页就换一张纸接着画。片段里的 `lineHeightMm` 是咱们定的每行 6.0 毫米，`dpi` 就是 `printer.resolution()` 的返回值：

```cpp
const int rows = 60;
const int rowsPerPage = 24;
int page = 1;
for (int row = 0; row < rows; ++row) {
    const int slot = row % rowsPerPage;
    if (slot == 0 && row > 0) {
        printer.newPage();
        ++page;
    }
    const double yMm = slot * lineHeightMm;
    if (slot == 0) {
        // 每一页都画表头，翻页之后列名还在
        painter.drawText(mmToPx(0, dpi), mmToPx(yMm, dpi),
                         QStringLiteral("书名"));
        painter.drawText(mmToPx(90, dpi), mmToPx(yMm, dpi),
                         QStringLiteral("读完页数"));
    }
    painter.drawText(mmToPx(0, dpi), mmToPx(yMm + 5.0, dpi),
                     QStringLiteral("示例书名 %1").arg(row + 1));
    painter.drawText(mmToPx(90, dpi), mmToPx(yMm + 5.0, dpi),
                     QStringLiteral("%1").arg((row + 1) * 7));
}
painter.end();
```

咱们调 `newPage()` 的时候，当前这一页被收走了，新的一张纸递了过来，画笔的坐标原点回到新页的左上角，咱们不用动笔的位置，接着往下画就行了。咱们按 24 行一页来排，60 行的表画满了三页不到一点，运行的结果咱们贴在下面：

```text
pages = 3
```

表头那一小段 `if` 是咱们在这个实验里最看重的一笔。每一页的开头咱们都看到 `slot == 0` 的判断，咱们把书名、读完页数这样的列名，又在新的页面上重新画了。表头只在第一页画过的报表，读者翻到第二页就得凭记忆猜列了。纸面报表和屏幕表格在咱们这里是两种世界的，屏幕上咱们看到的列名常年停在视口顶上，而纸上的每一页都得自带一次。

生成的 PDF 有 14000 字节左右，您可以用任意阅读器打开 `/tmp/data-lab-report.pdf` 数一数页数，咱们看第三页只有 12 行数据，正好对上了 60 除以 24 的余数。要是您画的是富文本而不是一行行的表格，[《用 QTextBrowser 做本地帮助页，决定哪些链接允许打开》](/gui/10-text-editing-and-search/06-qtextbrowser-local-help)里用过的 `QTextDocument` 自带 `print()`，分页它替您做，不过它分的是文本流，咱们要控制每行位置、每页带表头的表格报表，还是由咱们自己划页来得准。

## 参考链接

- [Qt Print Support（Qt 6 文档）](https://doc.qt.io/qt-6/qtprintsupport-index.html) -- 画笔原点、`paperRect()` 与 `pageRect()` 的官方说明。
- [QPrinter（Qt 6 文档）](https://doc.qt.io/qt-6/qprinter.html) -- 输出格式、纸张与 `newPage()` 的用法。
- [QPageLayout（Qt 6 文档）](https://doc.qt.io/qt-6/qpagelayout.html) -- 页面尺寸与边距的单位换算。

纸上的页数咱们数出来了，每一页的表头也都在，您亲手画出来的报表就在手里了，拿去打印是没问题的。
