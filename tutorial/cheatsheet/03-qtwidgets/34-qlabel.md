---
title: "QLabel 速查"
description: "QLabel 怎么创建、怎么显示图片和动画、怎么对齐换行、怎么配伙伴快捷键、怎么让超链接可点，笔者按用法逐个讲。"
classes:
  - QLabel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QLabel 速查

QLabel 管的是静态的显示，文字、图片和动画的显示都归它，用户的输入是不归它管的。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同最常设的几个属性

创建的时候您把文字和父对象一起传进去，标签就归父对象管了：

```cpp
#include <QLabel>

auto *label = new QLabel("名称：", this);
label->setTextFormat(Qt::PlainText);   // 纯文本，避免尖括号被当成 HTML
label->setWordWrap(true);              // 长文本自动换行
label->setAlignment(Qt::AlignLeft | Qt::AlignVCenter);
```

`setTextFormat` 定的是文字按哪种格式渲染，出厂的 `Qt::AutoText` 会自动认一遍，内容确定的时候您显式指定更稳。`text()` 读的是当前文本。

## 显示图片：setPixmap

给标签一张图的话，您用 `setPixmap`：

```cpp
QPixmap scaled = pixmap.scaled(200, 200,
    Qt::KeepAspectRatio, Qt::SmoothTransformation);
imageLabel->setPixmap(scaled);
```

`setScaledContents(true)` 能让图片拉伸到标签的尺寸，比例就不管了，宽高比的保持交给 `QPixmap::scaled()` 在设值之前做完。换了图之后伙伴的快捷键是会失效的，这是机制定的，要快捷键的话您就别用图片标签。

## 对齐与换行：setAlignment 和 setWordWrap

`setAlignment` 管的是内容在标签矩形里的位置，`setWordWrap` 管的是长文本折不折行，您照下面的写法用：

```cpp
label->setAlignment(Qt::AlignCenter);  // 水平加垂直都居中
label->setWordWrap(true);
label->setFixedWidth(300);
```

固定宽度加 `setWordWrap(true)` 是长文本标签的标准组合，您定好的宽度决定一行放多少字，换行把超出的部分折了下去。

## 伙伴控件：setBuddy

表单里的标签陪着输入框，您把快捷键写在标签文本的 `&` 上：

```cpp
auto *nameLabel = new QLabel("姓名(&N):", form);
auto *nameEdit = new QLineEdit(form);
nameLabel->setBuddy(nameEdit);
```

用户按了 Alt+N，焦点就跳进了 `nameEdit`。要显示一个真正的 `&`，您写成 `&&`。文本里没有 `&` 标记的话，`setBuddy` 建了关联也没有快捷键。

## 超链接：linkActivated 和 setOpenExternalLinks

富文本里的 `<a href>` 默认是只能看的，要能点的话您接信号或者开外部打开：

```cpp
label->setTextFormat(Qt::RichText);
label->setTextInteractionFlags(Qt::TextBrowserInteraction);
label->setText("<a href='https://doc.qt.io'>Qt 文档</a>");

connect(label, &QLabel::linkActivated, this, &MainWindow::openLink);
// 或者 label->setOpenExternalLinks(true); 直接交给系统浏览器
```

不设 `TextBrowserInteraction` 的话，链接点了是没反应的。`linkHovered` 在悬停的时候发，您拿它做状态栏的提示。来源不可控的链接您别开 `openExternalLinks`，接了 `linkActivated` 自己审。

## 动画：setMovie

GIF 动画要配的是 QMovie，您让标签管的只是显示每一帧：

```cpp
auto *movie = new QMovie(":/animations/loading.gif", QByteArray(), label);
label->setMovie(movie);
movie->start();
```

`movie->stop()` 做的是暂停，`setSpeed(50)` 是半速的播放。QLabel 不接管 QMovie 的归属，您创建的时候把父对象写成了标签，释放就跟着走了。换了动画或者图片之后，伙伴的快捷键同样是会断的。

## 另见

- [手册：QLabel](/beginner/03-qtwidgets/34-qlabel)，含尖括号的文字怎么被认格式、伙伴快捷键为什么会断、链接权限的闸门在哪。
- [文档：QLabel（Qt 6）](https://doc.qt.io/qt-6/qlabel.html)，[QMovie](https://doc.qt.io/qt-6/qmovie.html)。
