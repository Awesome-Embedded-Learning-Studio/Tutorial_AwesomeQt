---
title: "QTextBrowser 速查"
description: "QTextBrowser 怎么创建、怎么装载文档、怎么做历史导航、怎么接管链接点击，笔者按用法逐个讲。"
classes:
  - QTextBrowser
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTextBrowser 速查

QTextBrowser 是只读的富文本浏览器，也是 QTextEdit 的子类，链接点击、历史导航和文件装载是它比父类多出来的部分。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、哪一步会出事，都放在了手册页里，本页您只看怎么用。

## 创建与装载文档

创建之后咱们给它一个地址，文件是它自己读的，格式的挑选按的是扩展名，是 `.md`、`.mkd`、`.markdown` 的走 Markdown，其余的按 HTML：

```cpp
#include <QTextBrowser>

auto *help = new QTextBrowser(this);
help->setSource(QUrl::fromLocalFile("/home/you/help/index.html"));
help->setSearchPaths({"/home/you/help/images"});  // 相对路径的查找目录
```

您不装文件也可以，`setHtml()` 和 `setMarkdown()` 给的是直接的内容，跟 QTextEdit 是一样用的。`source()` 读回当前的地址，`reload()` 把当前的文档重装一遍。文件读不到的时候，页面上留给您的只是一片空白，路径对不对要您自己把关。

## 导航：backward、forward 和 home

三个方法在历史栈上前后的移动，`home()` 回的是装载过的头一个地址。栈的可达性由两个信号广播，咱们把它们连到按钮的 `setEnabled` 上，按钮就和栈对得齐了：

```cpp
connect(backBtn, &QPushButton::clicked, help, &QTextBrowser::backward);
connect(fwdBtn, &QPushButton::clicked, help, &QTextBrowser::forward);
connect(homeBtn, &QPushButton::clicked, help, &QTextBrowser::home);
connect(help, &QTextBrowser::backwardAvailable, backBtn, &QPushButton::setEnabled);
connect(help, &QTextBrowser::forwardAvailable, fwdBtn, &QPushButton::setEnabled);
```

键盘上也有现成的快捷键，Alt+左箭头对应的是后退，Alt+右箭头对应的是前进，Alt+上箭头对应的是首页，您自己不用接。要列历史面板的话，`backwardHistoryCount()`、`forwardHistoryCount()` 报的是两侧的条数，`historyTitle(int)` 和 `historyUrl(int)` 按相对索引取的是条目，0 指的是当前页，负数就是往回数的。

## 接管链接点击：anchorClicked 与两个属性

用户点了一条链接，它就发出您要接的 `anchorClicked(const QUrl &)`，随后的导航是它自己做的。您想在槽里分流的话，把 `openLinks` 关掉就行了，导航就全归您的槽了：

```cpp
help->setOpenLinks(false);
connect(help, &QTextBrowser::anchorClicked, this, [help](const QUrl &url) {
    if (url.scheme() == "http" || url.scheme() == "https")
        QDesktopServices::openUrl(url);  // 外部链接交系统浏览器
    else
        help->setSource(url);            // 内部链接自己装
});
```

笔者要提醒的是，`setOpenExternalLinks(true)` 走的是另一条路，外部的 `http` 链接直接交给系统浏览器，该路上 `anchorClicked` 是收不到的。两个属性都开着的话，`openLinks` 关的那道站得靠前，生效的也只有它，外部链接的点击是收不到信号了。

## 相关信号一览

| 信号 | 何时发出 |
| --- | --- |
| `anchorClicked(const QUrl &)` | 用户点了一条链接，能否发出取决于上面两个属性 |
| `sourceChanged(const QUrl &)` | 当前显示的文档地址变了，装载和导航都算 |
| `backwardAvailable(bool)` | 历史栈上能不能后退变了 |
| `forwardAvailable(bool)` | 历史栈上能不能前进变了 |
| `highlighted(const QUrl &)` | 链接的悬停进入或离开，地址传进来做提示用 |

装载之后您想让地址栏和窗口标题跟着变，接 `sourceChanged` 就够了。

## 另见

- [手册：QTextBrowser](/beginner/03-qtwidgets/25-qtextbrowser)，链接点击的三道关卡、历史栈的进出和资源装载的机制。
- [手册：QTextEdit](/beginner/03-qtwidgets/23-qtextedit)，父类的编辑与格式。
- [文档：QTextBrowser（Qt 6）](https://doc.qt.io/qt-6/qtextbrowser.html)，[QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)。
