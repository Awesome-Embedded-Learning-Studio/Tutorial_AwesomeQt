---
title: "QToolButton 速查"
description: "QToolButton 怎么创建、怎么挂菜单、三种弹出模式怎么选、怎么画箭头、怎么绑定动作，笔者按用法逐个讲。"
classes:
  - QToolButton
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QToolButton 速查

QToolButton 是工具栏里的按钮，它把点击和弹菜单分成了两件事。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同图标和文字

创建的时候您把父对象传进去，图标是用 `setIcon` 挂上的，工具栏的按钮大多只靠图标说话，提示是用 `setToolTip` 补的：

```cpp
#include <QToolButton>

auto *btn = new QToolButton(this);
btn->setIcon(QIcon::fromTheme("document-save"));
btn->setToolTip("保存");
btn->setToolButtonStyle(Qt::ToolButtonTextBesideIcon);
```

`setToolButtonStyle` 定的是显示模式，四个值您可以换着用：`ToolButtonIconOnly` 是只显图标的，`ToolButtonTextBesideIcon` 是图标在左、文字在右的，`ToolButtonTextUnderIcon` 是图标在上、文字在下的，`ToolButtonTextOnly` 是只显文字的。运行时您随时可以换，按钮就立即重排了。

## 挂菜单：setMenu

您用 `setMenu` 给按钮挂的是一个 QMenu，菜单的父对象写成按钮，释放也就跟着按钮走了：

```cpp
auto *menu = new QMenu(btn);
menu->addAction("另存为", this, &MainWindow::saveAs);
menu->addAction("保存全部", this, &MainWindow::saveAll);
btn->setMenu(menu);
```

`showMenu()` 让您在代码里把菜单弹出来，菜单关掉了之后这个函数才返回。菜单每次将弹未弹的时候 QMenu 会发 `aboutToShow`，动态更新菜单项的话就挂它。

## 三种弹出模式：setPopupMode

菜单挂上了之后，弹出时机由您用 `setPopupMode` 来定，不设的话默认是 `DelayedPopup`：

| 模式 | 快速点击 | 按住不放 | 适合 |
| --- | --- | --- | --- |
| `DelayedPopup` | 触发 `clicked` | 约 600 毫秒后弹菜单 | 主体有默认操作的按钮 |
| `InstantPopup` | 菜单立刻弹出 | 菜单已在屏上 | 纯粹弹菜单的按钮 |
| `MenuButtonPopup` | 触发 `clicked` | 主体按住不弹菜单 | 主体加箭头两个入口 |

```cpp
btn->setPopupMode(QToolButton::MenuButtonPopup);
```

`MenuButtonPopup` 把按钮分成了主体和箭头两个区，您点主体执行的是默认操作，点箭头弹出来的是菜单，保存、导出按钮常用的是它。没挂菜单的时候，三个模式的行为是完全一样的，都成了普通的点击。

## 画方向箭头：setArrowType

您用 `setArrowType` 让按钮画一个标准的箭头，方向是上、下、左、右四选一的，滚动区两端的调节按钮靠它：

```cpp
auto *up = new QToolButton(this);
up->setArrowType(Qt::UpArrow);
up->setAutoRaise(true);   // 扁平外观，更像滚动箭头
up->setFixedSize(32, 32);
```

箭头和图标是只能活一个的，两个都设了按钮上就只剩箭头，您想让图标回来，就把 `arrowType` 设回了 `Qt::NoArrow`。

## 绑定动作：setDefaultAction

`setDefaultAction` 把一个 QAction 绑在了按钮上，文字、图标、提示、可用状态都是从动作同步过来的，您点击主体，触发的还有这个动作：

```cpp
auto *save = new QAction(QIcon::fromTheme("document-save"), "保存", this);
connect(save, &QAction::triggered, this, &MainWindow::saveFile);

auto *btn = new QToolButton(this);
btn->setDefaultAction(save);
```

绑定了动作之后您想改外观，改动作的 `setText`、`setIcon`，改按钮自己的会被同步拉回去。动作自带菜单而按钮此前没挂菜单的时候，弹出模式就被切到了 `MenuButtonPopup`，主体加箭头的组合用一个动作就配齐了。

## 扁平外观：setAutoRaise

`setAutoRaise(true)` 让按钮平时不画自己的边框和背景，悬停时浮出的才是一层高亮。放进 QToolBar 的时候它自动就是 `true`，您手动设主要用在工具栏外面想要同款观感的场合：

```cpp
btn->setAutoRaise(true);
```

各样式画出来的悬停效果不一样，咱们想跨样式统一的话就自己补样式表。

## 另见

- [手册：QToolButton](/beginner/03-qtwidgets/18-qtoolbutton)，三种弹出模式下信号各走哪条路、箭头和图标谁压过谁、工具栏里的样式跟随。
- [文档：QToolButton（Qt 6）](https://doc.qt.io/qt-6/qtoolbutton.html)，[QMenu](https://doc.qt.io/qt-6/qmenu.html)，[QAction](https://doc.qt.io/qt-6/qaction.html)。
