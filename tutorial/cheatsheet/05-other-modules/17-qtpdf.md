---
title: "QPdfDocument 速查"
description: "QPdfDocument 怎么加载文档、怎么渲染页面、QPdfView 怎么摆、搜索和书签怎么接，笔者按用法逐个讲。"
classes:
  - QPdfDocument
  - QPdfPageRenderer
  - QPdfView
  - QPdfSearchModel
  - QPdfBookmarkModel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPdfDocument 速查

QPdfDocument 是 QtPdf 模块的文档入口，咱们加载 PDF、查页数、渲染页面都从它进，显示配的是 QPdfView，搜索配的是 QPdfSearchModel。笔者在本页按用法把有关的 API 讲了一遍，机制的解释都在手册页里，咱们这里只讲怎么用它们。

## 创建和加载

构造的时候您把父对象带上，`load()` 给一个路径就开了载：

```cpp
#include <QPdfDocument>

auto *doc = new QPdfDocument(this);
QPdfDocument::Error err = doc->load(QStringLiteral("/tmp/report.pdf"));
if (err != QPdfDocument::Error::None) {
    qWarning() << "打开失败" << int(err);
}

int pages = doc->pageCount();
QSizeF size = doc->pagePointSize(0);  // 页面尺寸，单位是磅
```

`load()` 返回的是 Error 枚举，失败的原因都记在里头了，文件不存在、格式不对、需要密码各占了其中一个值。本地文件 `load()` 返回后就能读了，从网络读的话您连 `statusChanged`，等 `status()` 变成了 Ready 再用。`close()` 关掉的就是当前的文档，password 属性给加密的文档配密码。

## 渲染一页成 QImage

您要拿到图自己处理的时候，同步的一步是 QPdfDocument::render()：

```cpp
QImage img = doc->render(0, doc->pagePointSize(0).toSize() * 2);
```

页号是从 0 起数的，尺寸决定了清晰度，翻一倍大约就到了 144 DPI。它在被调用的线程里画完了才返回，批量出图请您挪到工作线程。一次一页的活，render() 就够用了。

## 用渲染器排队渲染

多页的活交给 QPdfPageRenderer，咱们调的入口是 `requestPage()`，结果走的是信号：

```cpp
#include <QPdfPageRenderer>

auto *renderer = new QPdfPageRenderer(this);
renderer->setDocument(doc);
renderer->setRenderMode(QPdfPageRenderer::RenderMode::MultiThreaded);
connect(renderer, &QPdfPageRenderer::pageRendered,
        this, [](int page, QSize imageSize, const QImage &image,
                 QPdfDocumentRenderOptions, quint64) {
    qDebug() << "第" << page << "页画好了" << image.size();
});
quint64 id = renderer->requestPage(0, QSize(595, 842));
```

`requestPage` 返回的是请求编号，图从 `pageRendered` 信号送到您手上，MultiThreaded 的模式画在工作线程。相同参数的重复请求只排了一次队。

## 用 QPdfView 显示

您只要显示、翻页和缩放，QPdfView 一个控件就都包了：

```cpp
#include <QPdfView>

auto *view = new QPdfView(this);
view->setDocument(doc);
view->setPageMode(QPdfView::PageMode::MultiPage);
view->setZoomMode(QPdfView::ZoomMode::FitToWidth);
```

MultiPage 是连续滚动的模式，SinglePage 则把一屏留给了一页。缩放的两条自动路是 FitToWidth 和 FitInView，要么您在 Custom 模式下用 `setZoomFactor(1.0)` 给倍数。渲染是它内部自带的，您不用再建渲染器。

## 跳页和当前页

咱们跳页、报当前页码，走的都是视图自带的导航器：

```cpp
view->pageNavigator()->jump(3, QPointF(0, 0));
connect(view->pageNavigator(), &QPdfPageNavigator::currentPageChanged,
        this, [](int page) { qDebug() << "翻到了" << page; });
```

`jump` 接收您给的页号和页内的位置，`back()` 和 `forward()` 在跳转的历史里来回走。

## 全文搜索

QPdfSearchModel 是个现成的列表模型，您设了关键词它就逐页搜：

```cpp
#include <QPdfSearchModel>

auto *search = new QPdfSearchModel(this);
search->setDocument(doc);
connect(search, &QPdfSearchModel::countChanged, this, [search]() {
    qDebug() << "目前命中" << search->rowCount() << "条";
});
search->setSearchString(QStringLiteral("报表"));
```

咱们调的入口是 `setSearchString()`，Qt 6.9.1 里没有叫 `search()` 的成员。结果是一行一行读的，角色里常用的是 `Role::Page` 和 `Role::Location`，Location 是页内的矩形，画高亮的时候直接用。搜完一份大文档是要花点时间的，您看 `countChanged` 稳定了再报总数，某页的命中还能用 `resultsOnPage(page)` 一次取全。

## 书签树

QPdfBookmarkModel 把文档的大纲装成了树模型，咱们接上 QTreeView 就有了目录树：

```cpp
#include <QPdfBookmarkModel>

auto *bookmarks = new QPdfBookmarkModel(this);
bookmarks->setDocument(doc);
auto *tree = new QTreeView(this);
tree->setModel(bookmarks);
connect(tree, &QTreeView::clicked, this, [bookmarks, view](const QModelIndex &ix) {
    int page = bookmarks->data(ix, QPdfBookmarkModel::Role::Page).toInt();
    view->pageNavigator()->jump(page, QPointF(0, 0));
});
```

条目上可读的角色有 `Role::Title`、`Role::Page`、`Role::Location`，标题撑起了树上的文字，页号拿来给您做跳转。您在文档就绪之后再调 `setDocument()`，树一次就长齐了。

## 常用 API 速览

| API | 用法 | 效果 |
| --- | --- | --- |
| `load(fileName)` | 传入路径 | 打开文档，返回值报告失败原因 |
| `pageCount()` / `pagePointSize(page)` | 读属性 | 总页数和某页的磅尺寸 |
| `render(page, size)` | 同步渲染 | 直接拿到该页的 QImage |
| `requestPage(page, size)` | 排队渲染 | 返回编号，图从 `pageRendered` 信号来 |
| `setPageMode(mode)` | 设显示模式 | MultiPage 连续滚动，SinglePage 逐页 |
| `setZoomFactor(qreal)` | 设倍数 | 1.0 是一磅对一个逻辑像素 |
| `pageNavigator()->jump(page, pos)` | 跳转 | 翻到指定页的指定位置 |
| `setSearchString(text)` | 设关键词 | 逐页搜索，结果进模型 |
| `resultsOnPage(page)` | 取某页命中 | 返回该页全部结果的列表 |

## 另见

- [手册：QPdfDocument](/beginner/05-other-modules/17-qtpdf)，加载的同步异步、渲染的三条路和搜索的推进方式。
- [文档：QPdfDocument（Qt 6）](https://doc.qt.io/qt-6/qpdfdocument.html)，[QPdfView](https://doc.qt.io/qt-6/qpdfview.html)，[QPdfSearchModel](https://doc.qt.io/qt-6/qpdfsearchmodel.html)。
