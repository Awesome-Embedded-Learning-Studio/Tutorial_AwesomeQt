---
title: "QPdfDocument：加载、渲染和显示 PDF"
description: "load() 对本地文件是同步的吗，页面渲染成 QImage 走的是哪条路，QPdfView 内部自带什么，全文搜索为什么要等一等。行为对照 Qt 6.9.1 源码。"
classes:
  - QPdfDocument
  - QPdfPageRenderer
  - QPdfView
  - QPdfSearchModel
  - QPdfPageNavigator
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPdfDocument：加载、渲染和显示 PDF

咱们要在 Qt 程序里打开一份 PDF，加载和查询走的是 QPdfDocument，把一页画成 QImage 的活交给 QPdfPageRenderer，窗口里的显示交给 QPdfView。想摆一个能翻页、能缩放的阅读器的话，咱们三个类各拿一段就能拼出来。

咱们从最短的写法起步，加载了一个文件，把文档交给了 QPdfView 显示：

```cpp
#include <QPdfDocument>
#include <QPdfView>

auto *doc = new QPdfDocument(this);
doc->load(QStringLiteral("/tmp/report.pdf"));

auto *view = new QPdfView(this);
view->setDocument(doc);
view->setPageMode(QPdfView::PageMode::MultiPage);
```

咱们在本页把加载、渲染、显示和搜索里容易写错的几处顺一遍，每一处都对着 Qt 6.9.1 的源码说。

## load() 对本地文件其实是同步的

您在别处见过 load() 异步、要等 statusChanged 的说法，它对网络流是对的，不过对本地文件就对不上了。咱们看源码，`load(fileName)` 一进来就把状态置成了 Loading（`qpdfdocument.cpp:587–602`），接着走的才是私有的载入流程。传进来的不是顺序设备的时候（QFile 就不是），载入在同一次调用里就走完了，读出了总大小，解析了文档，数完了页数，状态直接置成了 Ready 或者 Error，然后才把控制权还给您（`qpdfdocument.cpp:240–266`）。所以对本地文件，`load()` 返回之后您马上调 `pageCount()` 就能拿到页数。

真正异步的加载，对应的是顺序设备的分支。传给 `load()` 的 QIODevice 是顺序设备（`isSequential()` 为真）的时候，Qt 只接受来自 QNetworkAccessManager 的应答，数据一段段地到达，解析器一段段地喂入，状态一路从 Loading 走到了 Ready（`qpdfdocument.cpp:210–238`）。咱们读网上的 PDF 用的就是它，所以只有网络来源才需要连上 `statusChanged` 等就绪。

两种来源您都可以统一用 `statusChanged` 来处理，本地文件只是恰好一步到位了。您要判断能不能立刻读文档，看 `status()` 是不是到了 Ready 就够了。`load(fileName)` 返回的是 Error 枚举，文件不存在、格式不对、需要密码各占了其中一个值（`qpdfdocument.cpp:194–201`），您拿它判断失败比拿状态省事。

## 想拿 QImage，requestPage 是排队异步的

您想把某一页画成 QImage 来做自己的处理，比如您要叠水印、生成缩略图，用的类是 QPdfPageRenderer。它的入口只有一个 `requestPage(pageNumber, imageSize, options)`，它给您的是一个请求编号 quint64，图要等 `pageRendered()` 信号送到您的槽里（`qpdfpagerenderer.cpp:281–315`）。

请求是排队的。`requestPage` 把您的请求压进了队列，用 `Qt::QueuedConnection` 丢给内部的工作对象，等事件循环转到它了才真正开始渲染（`qpdfpagerenderer.cpp:110–120`）。队列里已经有页号、尺寸、选项完全相同的请求时，它直接把旧请求的编号还给您，不再加新的（`qpdfpagerenderer.cpp:288–293`），所以同一个页面反复请求也不会堆活。

RenderMode 决定了渲染落在哪个线程上，该枚举的值只有 MultiThreaded 和 SingleThreaded 两个（`qpdfpagerenderer.h:27–31`），出厂的值是 SingleThreaded，也就是画在主线程的下一次事件循环里（`qpdfpagerenderer.cpp:46`）。您要批量出图的话，用 `setRenderMode(RenderMode::MultiThreaded)` 把您的活挪到了工作线程去，主界面就不卡了。

还有一个更直接的入口。QPdfDocument 自己带着同步的 `render(page, imageSize, options)`（`qpdfdocument.cpp:903`），一调就画完了返回，它在被调用的那个线程里画完才交图。您把逐页出缩略图的活放到工作线程里做，比排渲染器的队列省心。不过它不排队也不去重，几百页一次全画的话，节奏要您自己控制。

## QPdfView 内部自带渲染器，您不用再建一个

QPdfView 显示文档的时候，渲染的活是它自己干的。它一构造就建了一个内部的 QPdfPageRenderer，而且把模式设成了 MultiThreaded（`qpdfview.cpp:50–51`），`setDocument()` 会把您的文档同时交给该渲染器（`qpdfview.cpp:346`）。所以您用 QPdfView 的时候再 new 一个 QPdfPageRenderer 出来，多数时候是多余的，只有在控件显示之外还要单独拿 QImage 的时候才需要自己的渲染器。

缩放您有两条路可走。手动的一条是把 zoomMode 设成 Custom，然后您用 `setZoomFactor()` 给出倍数，1.0 指的就是一磅对一个逻辑像素（`qpdfview.cpp:516–529`）。省心的路是 FitToWidth 或 FitInView，页面会自动贴着视口的宽度走，窗口一变它跟着重算了。QPdfView 没有内置的 Ctrl 加滚轮缩放，您想要的话，就得自己接管了滚轮事件去改 zoomFactor。

翻页和当前的页码，控件交给了一个独立的 QPdfPageNavigator 去记。您调 `view->pageNavigator()->jump(page, location, zoom)` 就跳过去了，它发出的就是 `currentPageChanged` 信号（`qpdfpagenavigator.h:39–40`），视图内部也是靠它来同步当前页的（`qpdfview.cpp:118–121`）。您要给用户显示“第几页”，监听该信号是更稳的做法。

## 全文搜索是逐页定时推进的，不是一次搜完

您给 QPdfSearchModel 设了关键词，它不会立刻给出全文档的结果。setSearchString() 一调就清空了结果，同时启动了一个定时器（`qpdfsearchmodel.cpp:156–166`、`qpdfsearchmodel.cpp:242–249`），它按一百毫秒一次的节奏响起来，响一次就搜掉一页的内容，搜完了最后一页才停（`qpdfsearchmodel.cpp:20`、`qpdfsearchmodel.cpp:219–234`）。所以大文档的头几百毫秒里 `rowCount()` 是持续在涨的，咱们要连它的 `countChanged`，等数字稳定了再展示总数（`qpdfsearchmodel.cpp:67–70`）。

另外它的入口是 searchString 属性和 `setSearchString()`，您在 Qt 6.9.1 里找不到一个叫 `search()` 的成员，有的老示例代码写 `model->search("词")`，那是编不过去的，写成 `setSearchString()` 就对了（`qpdfsearchmodel.h:21`）。

每一行结果能读到的角色有 Page、IndexOnPage、Location、ContextBefore、ContextAfter 五个（`qpdfsearchmodel.h:25–33`），Location 是页面坐标里的矩形，画高亮框的时候正好用得上。您想知道某一页上有哪几处，`resultsOnPage(page)` 一次就给您该页的全部结果（`qpdfsearchmodel.cpp:168–176`）。跳到某个结果就用上面说的 `pageNavigator()->jump()`，页号和位置都从结果里的数据来。

## 书签和大纲交给 QPdfBookmarkModel

正式一点的 PDF 都带大纲，阅读器左侧的目录树就是它。QtPdf 把文档的大纲装在 QPdfBookmarkModel 里，它是 QAbstractItemModel 的子类，直接喂给 QTreeView 就是咱们要的书签树。每个条目可读的角色有 Title、Level、Page、Location、Zoom 五个（`qpdfbookmarkmodel.h:22–32`），Title 是目录的文字，Page 和 Location 告诉您该跳到哪。您把点击信号接上 `pageNavigator()->jump()`，点一条就翻到了对应的地方。

要注意模型的数据是跟着文档状态走的。setDocument() 一调就 rebuild 了一遍，之后文档的 `statusChanged` 每次响起它都再 rebuild 一次（`qpdfbookmarkmodel.cpp:267–286`、`qpdfbookmarkmodel.cpp:202–206`）。文档还在 Loading 的时候您就设了模型，树起头是空的，等到 Ready 它才把内容装了进去，咱们要让代码等状态就绪，别把空树当成了故障。

## 另见

- [速查：QPdfDocument](/cheatsheet/05-other-modules/17-qtpdf)，加载、渲染、搜索和导航的速查卡。
- [教程：用 Qt PDF 打开长文档，管理缩略图、页码和缩放](/gui/21-database-report-print/08-qtpdf-long-document)，报表场景里 QPdfView 的用法。
- [文档：QPdfDocument（Qt 6）](https://doc.qt.io/qt-6/qpdfdocument.html)，[QPdfPageRenderer](https://doc.qt.io/qt-6/qpdfpagerenderer.html)，[QPdfView](https://doc.qt.io/qt-6/qpdfview.html)，[QPdfSearchModel](https://doc.qt.io/qt-6/qpdfsearchmodel.html)，[QPdfBookmarkModel](https://doc.qt.io/qt-6/qpdfbookmarkmodel.html)。
