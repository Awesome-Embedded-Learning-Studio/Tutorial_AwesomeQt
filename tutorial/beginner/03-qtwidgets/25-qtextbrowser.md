---
title: "QTextBrowser：链接分流、历史导航和资源装载"
description: "点了一条链接之后 Qt 怎么分流，历史栈怎么进怎么退，setSource 装同一个地址为什么是跳过的，资源装载为什么收在 loadResource 一个函数里。行为对照 Qt 6.9.1 源码。"
classes:
  - QTextBrowser
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTextBrowser：链接分流、历史导航和资源装载

QTextBrowser 是 QTextEdit 的只读子类，渲染的能力它全都继承了，又补上了浏览文档要用的三样东西，链接的点击响应、历史导航和文件装载。您的帮助文档、“关于”页面这类只读的 HTML 展示交给它就合适了，要编辑的话就回到 QTextEdit，纯文本的日志窗口咱们用 QPlainTextEdit。

创建它的代码不长，咱们给一个地址，剩下的它自己把文件读进来：

```cpp
#include <QTextBrowser>
#include <QDesktopServices>

auto *help = new QTextBrowser(this);
help->setSource(QUrl::fromLocalFile("/home/you/help/index.html"));
// http 与 https 的链接交给系统浏览器，其余的它自己导航
connect(help, &QTextBrowser::anchorClicked, this, [help](const QUrl &url) {
    if (url.scheme() == "http" || url.scheme() == "https")
        QDesktopServices::openUrl(url);
});
```

它出厂就是只读的（`qtextbrowser.cpp:656–659`），交互标志设的是 `Qt::TextBrowserInteraction`（`qtextbrowser.cpp:672`），咱们把指针悬到链接上，光标就变成了手型。本页顺着走它和 QTextEdit 不一样的几处机制。

## 同一个地址装第二遍，setSource 是跳过的

您在运行中调 `setSource()` 重装一份文档，地址和当前显示的一样的话，内容是纹丝不动的。装载之前它把新旧 URL 各自去掉锚点（`#` 后面的部分）比了一下（`qtextbrowser.cpp:272–290`），不相等才会真的去读文件。往后的历史维护里还有一道，栈顶的 URL 和新地址相同的话就直接返回了（`qtextbrowser.cpp:825–827`）。两道关卡都是给锚点跳转留的，`index.html#intro` 与 `index.html#usage` 去掉锚点之后就相等了，所以锚点之间的跳转不重新装载，只是滚动了位置（`qtextbrowser.cpp:356–357`）。

您真要重装当前的文档，调一句 `reload()` 就行了，它把记录的当前 URL 暂时清掉，回头再调一次新的 `setSource`（`qtextbrowser.cpp:785–790`），两道关卡就都绕开了。

装载时按什么格式解析，它看的是文件的扩展名，是 `.md`、`.mkd`、`.markdown` 的走 Markdown，其余的按 HTML（`qtextbrowser.cpp:277–287`）。文件读不到的话，出错的时候它不弹窗，异常也是不抛的，您拿到的只是一条 `QTextBrowser: No document for ...` 的警告和一片空白（`qtextbrowser.cpp:307`），所以路径对不对要您自己把关。

## 点了一条链接，它面前有三道关卡

用户点了一条链接，`QWidgetTextControl` 的 `linkActivated` 信号把它送到 `activateAnchor`，那是所有点击的统一入口（`qtextbrowser.cpp:682–683`、`qtextbrowser.cpp:199–205`）。入口里依次站着的是三道关卡，走的哪道，决定了您能收到什么。

头一道是您最常动的 `openLinks` 属性，它默认是开的（`qtextbrowser.cpp:43–44`）。您把它关了，入口就只发出您连的 `anchorClicked`，然后就返回了（`qtextbrowser.cpp:211–213`），导航彻底归您的槽管，想怎么分流都行了。

第二道是默认关着的 `openExternalLinks`（`qtextbrowser.cpp:43`）。您把它打开之后，scheme 不是 `file`、`qrc` 这类本地协议、地址又不是相对路径的链接，就直接交给 `QDesktopServices::openUrl` 打开然后返回了（`qtextbrowser.cpp:219–228`）。该关卡站在 `anchorClicked` 的发射（`qtextbrowser.cpp:232`）前面，所以您写了 `setOpenExternalLinks(true)` 之后，外部链接点击的信号是收不到的，想在打开前记日志、检查地址，全都轮不上了。

第三道站在了信号的后面。`anchorClicked` 发完了之后，它就查一个您动没动文档的标志位，槽里没动过文档的话才替您调 `setSource` 导航过去（`qtextbrowser.cpp:234–237`）。该标志在文档发出 `contentsChanged` 的时候置位（`qtextbrowser.cpp:109–115`、`qtextbrowser.cpp:680–681`），所以您在槽里调了 `setSource` 或者 `setHtml` 接管内容，Qt 就不会再替您导一遍，两边是不打架的。配套工程里拦外部链接用的正是该办法，开完系统浏览器再把当前的页面装回去。

三种组合的效果咱们摆成了表，看的是一条 `http` 链接的下场：

| openLinks | openExternalLinks | 点击 http 链接的结果 |
| --- | --- | --- |
| 开（默认） | 关（默认） | 发 `anchorClicked`，槽没接管就自动导航 |
| 开 | 开 | 交给系统浏览器，`anchorClicked` 不发 |
| 关 | 关 | 只发 `anchorClicked`，导航全归您的槽 |

## 历史栈怎么进怎么退，home 回的是哪一页

历史在私有类里存的是两根栈，`stack` 存了浏览过的页面，`forwardStack` 存的是后退之后待前进的页面（`qtextbrowser.cpp:87–88`）。您每次 `setSource` 装载成功，当前页的快照就换进了栈顶，新页面压进了 `stack`（`qtextbrowser.cpp:829–838`），快照里记着的是 URL、文档类型、标题和滚动位置。前进栈的处理紧跟在后面，新地址恰好等于前进栈顶的话就只弹出该顶（`qtextbrowser.cpp:842–844`），其余的情况整个清空（`qtextbrowser.cpp:845–847`），所以您从中间的页面点开新链接，身后的分支就没了，和您熟悉的浏览器是一个做法。

三个导航方法都带着各自的保险。`backward()` 查的是栈里多于一条才动（`qtextbrowser.cpp:915–919`），首页本身占了一条，栈非空了也不代表能退，`isBackwardAvailable()` 的实现就是该式子（`qtextbrowser.cpp:1165–1169`）。`forward()` 查的是前进栈空不空（`qtextbrowser.cpp:940–941`）。`home()` 查的是装载时记下的首页地址，有效的才跳（`qtextbrowser.cpp:957–962`、`qtextbrowser.cpp:326–327`）。空栈上您直接调它们是不会崩的，返回的条数可以用 `backwardHistoryCount()` 和 `forwardHistoryCount()` 查（`qtextbrowser.cpp:1263–1266`、`qtextbrowser.cpp:1252–1255`）。

两个可达性信号也是跟着栈走的。每当栈压了新的条目、弹掉了旧的，`backwardAvailable` 和 `forwardAvailable` 两个信号就发出了（`qtextbrowser.cpp:840–847`、`qtextbrowser.cpp:925–926`），咱们把它们连到按钮的 `setEnabled` 上，按钮就永远和栈对得齐了。键盘上也有现成的快捷键，Alt+左箭头对应的是后退，Alt+右箭头对应的是前进，Alt+上箭头对应的是首页（`qtextbrowser.cpp:1011–1025`），您自己不用接。

有一处您容易想岔。用 `setHtml()` 设置的内容是不进历史的，QTextBrowser 是没有重载它的，QTextEdit 的 `setHtml` 也不是虚函数（`qtextedit.h:201`），改文档就绕开了历史的入口，栈和两个信号都是不动的。您想让历史活起来，装载就要走 `setSource` 了，文档的内容照样可以出自您覆写的 `loadResource`。

## 图片和相对路径，资源装载走的是 loadResource

文档里引用了外面的东西，`<img>` 的图片、相对路径的链接都算，默认的实现把地址当文件名处理（`qtextbrowser.cpp:1138–1155`）。绝对路径它是直接读的，相对路径去 `searchPaths` 列的目录里挨个找（`qtextbrowser.cpp:141–172`），找到的头一个可读的就用。装载文档的时候，文档所在的目录被设成了 base URL（`qtextbrowser.cpp:333–335`），文档内部的相对引用照它解析，所以多页面的文档放在一个目录里，链接互相跳是不用您操心的。

资源不在文件系统里的话，比如图片存在了数据库里，您就覆写 `loadResource(int type, const QUrl &name)`，按 `type` 返回对应的东西，没命中的请求回退基类：

```cpp
QVariant loadResource(int type, const QUrl &name) override
{
    if (type == QTextDocument::ImageResource
        && name.scheme() == QLatin1String("dbimg")) {
        QImage img = loadFromDatabase(name.host(), name.path());
        if (!img.isNull())
            return img;
    }
    return QTextBrowser::loadResource(type, name);  // 本地与 qrc 照旧
}
```

它是同步调用的，排版就等在该调用的返回上，您必须立刻返回结果。网络图片要做异步回填的话，占位图顶在了前面，真图到了您用 `document()->addResource()` 塞回去，再触发一次重绘就好了。默认的实现连 `type` 参数都不看，注释里是写明了的（`qtextbrowser.cpp:1119–1124`）。

## 跑一跑配套的工程

入门示例是咱们准备的一个“迷你帮助文档浏览器”，窗口顶上有一排导航按钮和当前页的标签，中间摆的是浏览器，五页 HTML 写在了运行时的临时目录里，装载走的是 `setSource`。

```bash
cmake -S src/examples/beginner/03-qtwidgets/25-qtextbrowser-beginner -B build/25-qtextbrowser-beginner
cmake --build build/25-qtextbrowser-beginner
./build/25-qtextbrowser-beginner/25-qtextbrowser-beginner
```

它是图形界面的程序，终端里没有输出给您看，您看的是窗口本身。启动之后目录页就装好了，后退和前进的按钮是灰的，因为栈里记着的只有首页。您点目录里的链接跳进对应的章节，当前页的标签跟着换成了该页的文件名，后退按钮也亮了。您来回跳两页再按后退，前进按钮也亮了，按首页就回到了目录。页面上有一条指向 Qt 官方文档的外部链接，您点它，系统默认浏览器就把该页打开了，示例窗口里原来的页面还留着，那是槽里开完浏览器又把当前的页面装了回去的效果。

## 另见

- [速查：QTextBrowser](/cheatsheet/03-qtwidgets/25-qtextbrowser)，装载、导航和链接相关的 API 速查卡。
- [手册：QTextEdit](/beginner/03-qtwidgets/23-qtextedit)，父类的编辑、格式和修改标记。
- [手册：QPlainTextEdit](/beginner/03-qtwidgets/24-qplaintextedit)，纯文本日志窗口的做法。
- [教程：用 QTextBrowser 做本地帮助页，决定哪些链接允许打开](/gui/10-text-editing-and-search/06-qtextbrowser-local-help)，搜索路径和链接分流的实操。
- [文档：QTextBrowser（Qt 6）](https://doc.qt.io/qt-6/qtextbrowser.html)，[QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)，[QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)，[QDesktopServices](https://doc.qt.io/qt-6/qdesktopservices.html)。
