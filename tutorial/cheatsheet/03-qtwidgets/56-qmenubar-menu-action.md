---
title: "QMenuBar / QMenu / QAction 速查"
description: "从建菜单栏、加 QAction，到互斥组、分隔线、子菜单和右键菜单，笔者按用法逐个讲。"
classes:
  - QMenuBar
  - QMenu
  - QAction
  - QActionGroup
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMenuBar / QMenu / QAction 速查

桌面应用的菜单是三件套的组合，QMenuBar 摆在窗口的顶上，QMenu 是点开的下拉列表，QAction 是列表里每一项背后的命令对象。笔者在本页按用法把常用写法过一遍，行为背后的机制都在手册页里，本页您只看怎么写。

## 建菜单栏，加顶级菜单

您在 QMainWindow 里调 `menuBar()`，菜单栏就有了，您把标题交给 `addMenu`，返回的 QMenu 直接往上加东西：

```cpp
#include <QMenuBar>

auto *fileMenu = menuBar()->addMenu("文件(&F)");
auto *editMenu = menuBar()->addMenu("编辑(&E)");
```

标题里的 `&F` 是键盘助记符，屏幕上的 F 带着下划线，按 Alt+F 打开的就是该菜单。菜单栏的释放跟着窗口走，您不用管。

## 加菜单项：addAction 和 QAction

您只在本菜单用一次的项，`addAction` 传进去的是文字和回调：

```cpp
#include <QAction>

fileMenu->addAction("清空列表", this, &MainWindow::clearList);
```

要在菜单和工具栏两处共用的命令，您单独建 QAction，加到哪边都是可行的，`enabled` 和 `checked` 改了一次，两处的显示就都跟着变了：

```cpp
auto *openAction = new QAction(
    style()->standardIcon(QStyle::SP_DirOpenIcon), "打开(&O)", this);
openAction->setShortcut(QKeySequence::Open);
openAction->setStatusTip("打开已有文件");
fileMenu->addAction(openAction);
fileToolBar->addAction(openAction);
connect(openAction, &QAction::triggered, this, &MainWindow::openFile);
```

快捷键您用 `QKeySequence::Open`、`QKeySequence::Save` 之类的标准键序，平台差异由 Qt 替您换算好，手写 `Ctrl+O` 到 macOS 上就错了。`setStatusTip` 写的文字，鼠标悬停在菜单项上的时候，出现在状态栏里的就是它。

## 分隔线和子菜单

`addSeparator` 插入的是一条分隔线，返回它的 QAction，您存下指针，菜单要动态调整的时候，您用 `removeAction` 把它移走：

```cpp
fileMenu->addAction(m_newAction);
fileMenu->addSeparator();          // 新建和退出之间隔开
fileMenu->addAction(m_quitAction);
auto *recentMenu = fileMenu->addMenu("最近打开(&R)");  // 子菜单
recentMenu->addAction("清空列表(&L)");
```

您加的子菜单在父菜单里显示为带右箭头的条目，悬停了才展开，嵌套一般两层以内就够用了。

## 勾选与互斥：setCheckable 和 QActionGroup

`setCheckable(true)` 让动作带上了对勾，状态变化的信号是 `toggled`，每次被点都发的信号是 `triggered`，您关心状态就连前者：

```cpp
#include <QActionGroup>

auto *wrapAction = formatMenu->addAction("自动换行(&W)");
wrapAction->setCheckable(true);
connect(wrapAction, &QAction::toggled, editor, &QPlainTextEdit::setLineWrapMode);

auto *sizeGroup = new QActionGroup(this);   // 出厂就是互斥的
for (const QString &name : {"小字体", "中字体", "大字体"}) {
    auto *act = fontSizeMenu->addAction(name);
    act->setCheckable(true);
    sizeGroup->addAction(act);
}
fontSizeMenu->actions().at(1)->setChecked(true);   // 默认选中中字体
connect(sizeGroup, &QActionGroup::triggered, this, &MainWindow::onFontSizeChanged);
```

互斥组挡不住把已选中的项再点一下取消勾选，您不想让组里空着，就得保证有一项是始终选中的。

## 右键菜单：重写 contextMenuEvent

您要在控件里弹右键菜单，重写的是 `contextMenuEvent`，用 `event->globalPos()` 弹到鼠标的位置，`exec` 返回被点中的动作，取消时返回的是空指针：

```cpp
#include <QContextMenuEvent>
#include <QMenu>

void TextEditor::contextMenuEvent(QContextMenuEvent *event) {
    auto *menu = new QMenu(this);
    bool hasSel = textCursor().hasSelection();
    auto *copyAct = menu->addAction("复制(&C)");
    copyAct->setEnabled(hasSel);
    auto *pasteAct = menu->addAction("粘贴(&P)");
    QAction *chosen = menu->exec(event->globalPos());
    if (chosen == copyAct)
        copy();
    else if (chosen == pasteAct)
        paste();
    delete menu;
}
```

菜单在 `exec` 期间是停在局部事件循环里的，您挂的定时器和信号槽照常运转。不想重写虚函数的话，`setContextMenuPolicy(Qt::CustomContextMenu)` 加 `customContextMenuRequested` 信号是等价的写法，注意信号给的坐标是控件内的，弹之前您要 `mapToGlobal` 一下。

## 常用 API 速览

| 想做什么 | 写什么 |
| --- | --- |
| 加顶级菜单 | `menuBar()->addMenu("文件(&F)")` |
| 加命令项 | `menu->addAction(文字, 接收者, 槽)` |
| 菜单和工具栏共用命令 | 建一个 QAction，两边各 `addAction` |
| 配快捷键 | `action->setShortcut(QKeySequence::Open)` |
| 悬停提示 | `action->setStatusTip("打开已有文件")` |
| 勾选项 | `action->setCheckable(true)`，连 `toggled` |
| 多选一 | QActionGroup，`addAction` 进组 |
| 分隔线 | `menu->addSeparator()` |
| 子菜单 | `menu->addMenu("标题")` |
| 右键菜单 | 重写 `contextMenuEvent`，`menu->exec(event->globalPos())` |

## 另见

- [手册：QMenuBar、QMenu 和 QAction](/beginner/03-qtwidgets/56-qmenubar-menu-action)，& 助记符、键盘导航、共享状态和 exec 的事件循环。
- [文档：QMenuBar（Qt 6）](https://doc.qt.io/qt-6/qmenubar.html)，[QMenu（Qt 6）](https://doc.qt.io/qt-6/qmenu.html)，[QAction（Qt 6）](https://doc.qt.io/qt-6/qaction.html)
