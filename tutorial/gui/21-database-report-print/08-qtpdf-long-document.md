---
title: "用 Qt PDF 打开长文档，管理缩略图、页码和缩放"
description: "咱们用 QPdfDocument 载入第 6 篇生成的报表，打印页数和页尺寸，算一笔缩放渲染的内存代价，再看 QPdfView 的缩放模式、页码跳转和缩略图的取舍。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt PDF 打开长文档，管理缩略图、页码和缩放

报表生成出来了，用户往往还要在咱们的程序里翻它，这一篇咱们就请 Qt PDF 进来，把第 6 篇生成的 `/tmp/data-lab-report.pdf` 载回界面。您学完的时候，程序能打开一份长文档、报出页数和每页的尺寸，缩放模式和页码跳转咱们都会摆好，而且咱们会把缩略图的内存代价算给您看，让您的侧栏不至于悄悄吃掉几百兆。

模块的现状笔者照例交代：本机装了 Qt 6.12.0 的 Qt6Pdf 和 Qt6PdfWidgets，您在 CMake 里接上 `Pdf` 和 `PdfWidgets` 两个组件就行，文档渲染咱们用前一个，`QPdfView` 控件住在咱们接的后一个组件里头。授权笔者在 doc.qt.io 的 Qt PDF 模块页核对过，它在商业许可之外给的开源选项是 GNU 宽通用公共许可第三版，或者您选 GNU 通用公共许可第二版，官方的模块页在现行文档站上会跳到归档版，笔者核对的是 Qt 6.9 归档页，条款跟您手头版本如有出入以您的许可页为准。行为基线按 Qt 6.9 的文档核对，片段笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上把它编译运行了一遍，界面跑的依然是 offscreen。

## 打开文档，页数和页尺寸都是现成的

`QPdfDocument` 咱们用它把文件装进来，翻页要用的基本信息它都给咱们备好了：

```cpp
QPdfDocument doc;
const auto result = doc.load(QStringLiteral("/tmp/data-lab-report.pdf"));
if (result != QPdfDocument::Error::None)
    return 1;
const int pages = doc.pageCount();
for (int i = 0; i < pages; ++i) {
    const QSizeF pt = doc.pagePointSize(i);
    std::printf("page %d size = %.0f x %.0f pt\n",
                i + 1, pt.width(), pt.height());
}
```

第 6 篇的报表载回来的输出咱们原样贴出来，A4 的纸换算成点正好是 595×842，一英寸有 72 个点的：

```text
pages = 3
page 1 size = 595 x 842 pt
page 2 size = 595 x 842 pt
page 3 size = 595 x 842 pt
```

`pagePointSize()` 给的是点数，后面缩略图和渲染的尺寸都从它乘缩放倍数得来，这一手换算咱们马上就会用到。

## 缩放的内存代价，一算就明白为什么要限制倍数

咱们渲染一页，就是把页面画进咱们给的一张 `QImage` 里，尺寸您给多大它就画多大。片段里的 `scale` 是咱们循环试的 1.0 和 3.0 两个倍数，`options` 咱们用默认构造的就行：

```cpp
const QSize px(static_cast<int>(doc.pagePointSize(0).width() * scale),
               static_cast<int>(doc.pagePointSize(0).height() * scale));
const QImage image = doc.render(0, px, options);
std::printf("scale %.1f -> %d x %d px, %d bytes/page\n",
            scale, image.width(), image.height(), image.sizeInBytes());
```

咱们给第 1 页算了两个倍数，结果是这样的：

```text
scale 1.0 -> 595 x 842 px, 2003960 bytes/page
scale 3.0 -> 1785 x 2526 px, 18035640 bytes/page
```

一倍的时候一页两兆，三倍的时候一页十八兆，放大三倍内存涨了九倍，因为宽和高各乘了三。这个数字对界面的意义很直接：一份几百页的文档，要是把每一页的整页位图都留在内存里当缓存，几十页就到百兆的量级了，您的程序没干别的就被图占满了内存。所以侧栏缩略图的正确做法咱们给您两条：缩略图按它要显示的小尺寸渲染，一百来像素宽的一页不过几十千字节。正文的页面按当前可见的范围现渲染，翻过去的页咱们把位图放掉。`QPdfView` 内部就是这么省着干的，您自己加侧栏的时候照这个原则走。

## QPdfView 的缩放模式和页码跳转

控件这一层 `QPdfView` 是现成的，咱们把常用的三个设置摆出来：

```cpp
QPdfView view;
view.setDocument(&doc);
view.setPageMode(QPdfView::PageMode::MultiPage);
view.setZoomMode(QPdfView::ZoomMode::FitToWidth);
view.pageNavigator()->jump(2, QPointF(0, 0), 0);
std::printf("jumped to page = %d\n",
            view.pageNavigator()->currentPage());
```

`MultiPage` 模式咱们让页面连排滚动，`SinglePage` 是一屏一页的，跟阅读器的习惯对齐。缩放咱们有三个档位可选，咱们常用的搭配是 `Custom` 和 `FitToWidth`，`FitInView` 留给整页预览的场合。`Custom` 档用的是 `zoomFactor()`，它的默认值是一倍的，也就是一个点对一个逻辑像素的换算。咱们用 `FitToWidth` 的时候，页宽贴着咱们的视图宽，窗口一缩放它就自己重排了。跳页咱们走 `pageNavigator()`，它管的是带前进后退功能的导航栈，`jump()` 的页码从零数起，第三个参数传零表示沿用当前的缩放，咱们跳到第三页之后读回来的 `currentPage()` 是 2，`zoomMode()` 读回来的值是 1，对应的正是 `FitToWidth` 这一档。

## 这一卷咱们走到了哪儿

咱们八篇走下来，数据这一路完整走通了。开头三篇咱们把 SQLite 打开，把带参数的写入和事务立起来，再把表的编辑搬上界面，第四篇咱们让查询离开了界面线程，过期的结果用代号丢掉，五到八篇咱们接着把数字画成图，咱们又把报表送进了纸里，页码咱们交给用户来挑，文档咱们再请回屏幕上来翻。这套 `data-lab` 工程您接着往下长的时候，顺序还是这一卷的路子：数据在库里立住之后咱们再考虑界面，界面卡了就把活儿挪进线程，要出门的报表咱们到纸上去验收，显示、计算和输出的几样活儿，您别搅在同一段代码里。您手里的例子是编出来的阅读进度，换成设备的读数或者订单的明细的话，路子也是一模一样的。

## 参考链接

- [Qt PDF 模块（Qt 6.9 归档文档）](https://doc.qt.io/archives/qt-6.9/qtpdf-index.html) -- 模块组成、CMake 接入与授权条款。
- [QPdfDocument（Qt 6 文档）](https://doc.qt.io/qt-6/qpdfdocument.html) -- 载入、`pageCount()`、`pagePointSize()` 与 `render()`。
- [QPdfView（Qt 6 文档）](https://doc.qt.io/qt-6/qpdfview.html) -- 页面模式、缩放模式与 `pageNavigator()`。
