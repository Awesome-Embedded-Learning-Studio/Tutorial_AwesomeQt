---
title: "用 QTextBrowser 做本地帮助页，决定哪些链接允许打开"
description: "咱们用 QTextBrowser 和搜索路径搭一个离线的帮助窗口，把链接分成目录内、外部和目录外三类，各给各的去处。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 用 QTextBrowser 做本地帮助页，决定哪些链接允许打开

咱们要给阅读器配一份帮助的时候，需求听起来是简单的：几页 HTML 跟着软件一起发布，不开网络的时候也照样能翻。麻烦其实出在链接上。帮助页里混着三类链接：帮助目录内部的跳转、指向官方网站的地址、还有写错地方跑出目录的路径，您总不能让“目录之外的文件”也翻得开吧？咱们拿 `QTextBrowser` 来搭这个帮助窗口，把三类链接各指了各的去处：目录内的正常翻页，外部地址交给系统浏览器，目录外的拒绝并告诉用户原因。您跟着前面几卷会建多文件的 CMake 工程了，也在[阅读器主窗口](/gui/08-window-commands-dialogs/01-qmainwindow-areas)里见过菜单怎么挂，这些就是咱们的起点。您把这一篇走完，手里就多一个能编译能运行的 `help-browser` 工程了，帮助页也翻得动了，链接也有了收放。

## 帮助窗口的骨架：搜索路径和 setSource

`QTextBrowser` 是 `QTextEdit` 的只读版本，再带了一层超文本导航。它跟 `QTextEdit` 最大的差别在加载方式上：`QTextEdit` 用 `setHtml` 把整段文字塞进去，而 `QTextBrowser` 用 `setSource` 给一个页面名，页面从哪里找这件事咱们也不用操心了。咱们从窗口的构造代码看起，再解释它怎么找到页面：

```cpp
HelpWindow::HelpWindow(const QString& helpDir, QWidget* parent)
    : QMainWindow(parent), help_dir_(helpDir)
{
    browser_ = new QTextBrowser(this);
    browser_->setSearchPaths({helpDir});

    connect(browser_, &QTextBrowser::anchorClicked,
            this, &HelpWindow::handleAnchor);

    setCentralWidget(browser_);
    statusBar()->showMessage(QStringLiteral("就绪"));

    // 搜索路径只管按名字找文件，绝对地址咱们自己记一份
    current_abs_ = QUrl::fromLocalFile(help_dir_ + QStringLiteral("/index.html"));
    browser_->setSource(QUrl(QStringLiteral("index.html")));
}
```

`setSearchPaths` 给出的目录就是页面名的查找范围，`setSource` 里的名字在这些目录里逐个试，找到了就读进文档。页名的扩展名还决定解析方式：笔者在 Qt 6.9.1 的 qtextbrowser.cpp 里核对过，`setSource` 咱们不指明类型时，`.md`、`.mkd`、`.markdown` 结尾的名字按 Markdown 解析，其余的按 HTML 解析。咱们把帮助首页写成下面这样，页面带上了 `<title>`，四个链接正好对应了三类去向：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head><meta charset="utf-8"><title>阅读器帮助</title></head>
<body>
<h1>阅读器帮助</h1>
<p>这里是阅读器的本地帮助首页。常用的两节：</p>
<ul>
  <li><a href="chapter-1.html">调整字号</a></li>
  <li><a href="chapter-2.html">管理书签</a></li>
  <li><a href="https://doc.qt.io/qt-6/">在线文档（外部链接）</a></li>
  <li><a href="../secret.html">目录之外的文件</a></li>
</ul>
</body>
</html>
```

两个子页也各带了 `<title>`，`documentTitle()` 读出来的就是页面的标题。另有一处笔者是踩过一次才明白的：`setSearchPaths` 只在按名字找文件时用得上，`source()` 读回来的仍是咱们给的那个名字，所以不会变成绝对路径。而后面的目录检查需要绝对路径，所以构造函数里咱们另外用 `QUrl::fromLocalFile` 记了一份 `current_abs_`，它跟搜索路径各干各的活。

## 点击链接之后，导航权在谁手里

用户点了下一个链接，`anchorClicked` 就会带着链接的地址发出来。这里藏着本篇最要紧的一条机制：默认情况下信号发完它自己就翻页了，可您只要在连接这个信号的槽里调用过 `setSource`，它的默认翻页就让位。笔者把 Qt 6.9.1 的 qtextbrowser.cpp 翻出来看过，发出信号之后咱们还能看到一道判断，槽里改过源（一个内部标记留下了痕迹）就直接返回，不再替咱们导航。导航权是可以接管的，接管的办法就是咱们自己调一次 `setSource`，翻到哪儿由咱们的判断说了算。

那判断怎么写？咱们把策略放在 `canOpen` 里，把链接分成了三类：

```cpp
bool HelpWindow::canOpen(const QUrl& url) const
{
    if (url.scheme() == QStringLiteral("http")
        || url.scheme() == QStringLiteral("https"))
        return false;

    // 相对链接按当前页面的绝对地址解析
    QUrl resolved = current_abs_.resolved(url);
    QString path = QFileInfo(resolved.toLocalFile()).canonicalFilePath();
    if (path.isEmpty())
        return false;
    QString dir = QFileInfo(help_dir_).canonicalFilePath();
    return path.startsWith(dir + QLatin1Char('/')) || path == dir;
}
```

链接只要带了 `http` 或 `https` 方案（scheme，地址开头标明协议的那一段），就算外部的，`canOpen` 对它的回答是不行的，咱们在 `handleAnchor` 的另一步里用 `QDesktopServices::openUrl` 把它交给系统浏览器。剩下的相对链接，咱们拿当前页面的绝对地址把它解析成完整路径，再用 `QFileInfo::canonicalFilePath` 把符号链接和 `..` 走出的弯路全部摊平，摊平之后的路径还落在帮助目录里，咱们才放行。`../secret.html` 的写法就是这样被识破的：字面上它只是个相对地址，摊平以后露出了目录外的事实。

> 配图待制作：咱们视角下的帮助窗口截图，四个链接分别标注去向（目录内翻页、系统浏览器、状态栏提示）（对照：不做拦截时默认导航把目录外页面也翻开的窗口）

## 编译运行，替用户把三种链接都点一遍

验证程序把三类链接各送进了 `canOpen` 一次，又替用户模拟了两次点击，`handleAnchor` 里该翻的翻，该拦的拦。笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译了工程，用 offscreen 平台跑出来的输出如下：

```text
title = 阅读器帮助
canOpen(chapter-1.html) = 1
canOpen(https://doc.qt.io/qt-6/) = 0
canOpen(../secret.html) = 0
title after internal click = 调整字号
title after escape click = 调整字号
status message after escape click = 只允许打开帮助目录里的页面：../secret.html
```

咱们逐行读一遍。`title` 是 `documentTitle()` 读出来的页面标题，首页确实装进来了。`canOpen` 的三个结果对应三类链接：目录内的页面放行，外部地址和目录外的文件都被拦下。目录内那次点击之后标题变成了“调整字号”，说明真的翻过去了。目录外的那次点击之后标题没变过，状态栏给出了原因，页面停在原地。行为笔者按 Qt 6.9.1 的源码核对过，工程笔者在 Qt 6.12.0（Linux）上编译运行过，您在自己机器上的版本未必跟笔者相同，以您的实测为准。

外部链接的处理还有一步要交代：offscreen 平台连不上系统桌面，`QDesktopServices::openUrl` 真正把浏览器拉起来的效果，笔者在这里是验不了的。您在桌面上跑一遍这个工程，您点一下“在线文档”，看看它给您开了没有。这一眼的验证只有桌面能给。

## 接回阅读器

窗口齐了，往阅读器主窗口里挂就顺了。咱们在菜单里加一条“帮助”，咱们在槽函数里懒创建一个 `HelpWindow`，把帮助目录传给了它，再调它的 `show()` 让窗口现出来，做法跟[阅读器主窗口](/gui/08-window-commands-dialogs/01-qmainwindow-areas)里打开设置窗口是一样的。帮助目录的建议是随安装一起打包，您在运行时用 `QCoreApplication::applicationDirPath()` 之类的办法去定位它，别把开发机的绝对路径编进程序里。

## 官方文档参考

核对的出处与编译版本的说明，咱们收在“编译运行”一节里了，咱们在这里只给文档留个入口。

- [Qt 文档 · QTextBrowser](https://doc.qt.io/qt-6/qtextbrowser.html)：`setSource`、`setSearchPaths` 与 `anchorClicked` 的说明。
- [Qt 文档 · QDesktopServices](https://doc.qt.io/qt-6/qdesktopservices.html)：把外部地址交给系统浏览器。
