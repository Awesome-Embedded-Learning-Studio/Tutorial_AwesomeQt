---
title: "QStatusBar 速查"
description: "QStatusBar 怎么拿、怎么发临时消息、怎么往左区和右区摆控件、怎么移除和插回、怎么开关尺寸把手，笔者按用法逐个讲。"
classes:
  - QStatusBar
  - QSizeGrip
  - QProgressBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QStatusBar 速查

QStatusBar 是主窗口底部的状态栏，您拿它发操作反馈的短消息，也往里面摆常驻的小控件。笔者在本页按用法把它的 API 讲了一遍，行为为什么会这样、哪一步会出事，笔者都放在手册页里了，本页您只看怎么用。

## 拿到状态栏，发一条临时消息

`statusBar()` 是您从 QMainWindow 身上拿状态栏的入口，窗口里还没有的话它会替您建一个，所以您不用自己 new。`showMessage` 发的是左区的临时消息，您把 `timeout` 传 0 或者不传，消息就常驻到您清它为止：

```cpp
#include <QStatusBar>

statusBar()->showMessage("文件已保存", 3000); // 3 秒后自动消失
statusBar()->showMessage("正在加载...");      // 常驻，等您来清
statusBar()->clearMessage();                  // 手动清掉当前消息
```

`currentMessage()` 读回的是当前显示的消息文本，没有消息的时候返回的是空串，您拿它判断状态栏现在是不是亮着消息。

## 左区和右区：addWidget 与 addPermanentWidget

偶尔可以消失的信息您放 `addWidget`，任何时刻都得看见的信息放 `addPermanentWidget`，`stretch` 参数是给布局算尺寸用的，和水平布局里的 stretch 是一个意思：

```cpp
auto *posLabel = new QLabel("行 1, 列 1");
statusBar()->addWidget(posLabel);            // 左区，临时消息来了要暂时让位

auto *countLabel = new QLabel("字符数: 0");
statusBar()->addPermanentWidget(countLabel); // 右区，始终可见
```

您在屏幕上看到的效果是这样的：左区的控件排得再满，中间也留了一段弹性的空档，右区的控件和把手贴在了最右边。

## 插到指定位置：insertWidget

`insertWidget` 让您把控件插到左区指定的索引上，越界了它会发一条警告，然后回落到合法的位置：

```cpp
statusBar()->insertWidget(0, new QLabel("编辑模式")); // 插到左区最前
```

## 移除和加回来：removeWidget

`removeWidget` 把您放进去的控件从布局里摘了出来，控件本身是没有销毁的，释放的事归父子关系管，您随时可以再处置它：

```cpp
statusBar()->removeWidget(posLabel);
// 想加回来要两句一起调，只调 addWidget 控件还是躲着的
statusBar()->addWidget(posLabel);
posLabel->show();
```

频繁显隐的话您换个路子更省事，add 一次就交差了，之后就全靠 `show()` 与 `hide()` 来回地切换。

## 嵌一只进度条

您把进度条往左区一放，长任务的反馈就有了，平时是藏着的，干活的时候才现身：

```cpp
auto *progress = new QProgressBar;
progress->setRange(0, 100);
progress->setMaximumWidth(200); // 不限宽度会占满左区
progress->hide();
statusBar()->addWidget(progress);

// 任务开始: progress->show();
// 进度更新: progress->setValue(value);
// 任务收尾: progress->hide();
```

## 开关右下角的把手

状态栏右下角默认带着一只拖窗口用的斜纹把手，窗口最大化的时候它自己藏了起来。窗口尺寸固定的话您把它关掉：

```cpp
statusBar()->setSizeGripEnabled(false);
```

`isSizeGripEnabled()` 读回的是开关的状态，您用它确认把手还在不在。

## 另见

- [手册：QStatusBar](/beginner/03-qtwidgets/58-qstatusbar)，消息定时器怎么走、左区控件去了哪、高度被谁撑起来。
- [文档：QStatusBar（Qt 6）](https://doc.qt.io/qt-6/qstatusbar.html)，[QSizeGrip](https://doc.qt.io/qt-6/qsizegrip.html)。
