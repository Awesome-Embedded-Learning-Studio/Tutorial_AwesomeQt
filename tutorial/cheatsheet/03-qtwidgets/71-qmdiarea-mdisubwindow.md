---
title: "QMdiArea 速查"
description: "QMdiArea 怎么创建区域、怎么添加和排列子窗口、怎么追踪活动窗口、怎么关闭和移除，笔者按用法逐个讲。"
classes:
  - QMdiArea
  - QMdiSubWindow
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMdiArea 速查

QMdiArea 是主窗口中央的多文档区域，里面的每个文档都是一个子窗口。您可以拖动它们、排列它们、切换它们。笔者在本页按用法把它的 API 讲一遍，添加、排列、活动窗口和关闭的用法依次来讲。它们的表现为什么会这样，笔者都放在手册页里，本页您只看怎么用。

## 创建区域，添加子窗口

您把区域摆成主窗口的中央控件，addSubWindow 把内容控件包进一个 QMdiSubWindow 的壳里：

```cpp
#include <QMdiArea>
#include <QMdiSubWindow>

auto *mdiArea = new QMdiArea(this);
setCentralWidget(mdiArea);

auto *sub = mdiArea->addSubWindow(new QTextEdit);
sub->setWindowTitle("未命名 1");
sub->show();
```

addSubWindow 返回的是壳，标题、图标和大小您都设在壳的上面，`show()` 要您自己调。`subWindowList()` 返回全部壳的列表，您做“窗口”菜单的时候，就靠它把您要的文档都列了出来。

## 排列：平铺、层叠和标签页模式

```cpp
mdiArea->tileSubWindows();    // 等分着铺满区域
mdiArea->cascadeSubWindows(); // 一叠一地错开
mdiArea->setViewMode(QMdiArea::TabbedView);    // 切到标签页模式
mdiArea->setViewMode(QMdiArea::SubWindowView); // 切回子窗口模式
```

两个排列函数给您一键整理区域，TabbedView 下子窗口都变成了标签，排列调用就没有东西可摆了。

## 追踪和切换活动窗口

```cpp
connect(mdiArea, &QMdiArea::subWindowActivated,
        this, &MainWindow::onSubWindowActivated);

auto *current = mdiArea->activeSubWindow();
mdiArea->setActiveSubWindow(sub);
```

`subWindowActivated` 在活动窗口变化的时候发出，参数是新活动的壳，全部关掉之后参数就成了 nullptr，槽的开头您要判空。`activeSubWindow()` 读的是当前的壳，`setActiveSubWindow()` 把您指定的壳升到前台。

## 关闭和移除

```cpp
mdiArea->closeActiveSubWindow(); // 关当前活动的
mdiArea->closeAllSubWindows();   // 关全部
mdiArea->removeSubWindow(sub);   // 把壳摘出区域
```

close 系列走的是关闭流程，壳和内容是一起删的，内容控件您不要自己 delete。removeSubWindow 做的只是把壳摘出区域而不删它，参数要传的是 addSubWindow 的返回值。“关闭以前确认保存”的检查写在内容控件的 closeEvent 里，壳关之前会来问它的。

## 常用函数速览

| 函数 | 用途 |
| --- | --- |
| `addSubWindow(widget)` | 把内容控件包成子窗口，返回壳 |
| `subWindowList()` | 全部壳的列表 |
| `tileSubWindows()` / `cascadeSubWindows()` | 平铺、层叠 |
| `setViewMode(QMdiArea::TabbedView)` | 标签页模式 |
| `activeSubWindow()` / `setActiveSubWindow(sub)` | 读、设当前活动的子窗口 |
| `closeActiveSubWindow()` / `closeAllSubWindows()` | 关闭，壳和内容一起删 |
| `removeSubWindow(widget)` | 把壳摘出区域，不删 |

## 另见

- [手册：QMdiArea / QMdiSubWindow](/beginner/03-qtwidgets/71-qmdiarea-mdisubwindow)，看不见的子窗口、removeSubWindow 的传法、关闭的确认和信号时机。
- [文档：QMdiArea（Qt 6）](https://doc.qt.io/qt-6/qmdiarea.html)，[QMdiSubWindow](https://doc.qt.io/qt-6/qmdisubwindow.html)。
