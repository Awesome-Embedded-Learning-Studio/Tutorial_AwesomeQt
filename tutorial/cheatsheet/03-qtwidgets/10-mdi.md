---
title: "QMdiArea 速查"
description: "QMdiArea 怎么创建子窗口、怎么级联平铺、怎么切标签页模式、怎么跟住活动窗口，笔者按用法逐个讲。"
classes:
  - QMdiArea
  - QMdiSubWindow
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMdiArea 速查

QMdiArea 是主窗口里的多文档区域，您把多个子窗口放在里面拖拽、层叠和排列。笔者在本页按用法把它的 API 讲一遍，开头是创建的写法，往后的顺序是子窗口的用法，再往后是排列、视图模式、活动窗口和列表的用法。它的表现为什么会这样、哪一步会出事，笔者都放在了手册页里，本页您只看怎么用。

## 创建，把区域放进主窗口

创建的时候把父对象传进去，再用 `setCentralWidget` 把区域安进 QMainWindow 的中央，它就铺满了您主窗口的中间：

```cpp
#include <QMdiArea>
#include <QMdiSubWindow>
#include <QTextEdit>

auto *mdiArea = new QMdiArea(this);
setCentralWidget(mdiArea);
```

区域自己是一个 QWidget 的子类，滚动条的策略您用 `setHorizontalScrollBarPolicy` 和 `setVerticalScrollBarPolicy` 来调，子窗口出了边界的时候滚动条就出来了。

## addSubWindow，把控件变成子窗口

您手里只有一个普通控件的时候，`addSubWindow` 替您包好了显示要用的那一层，返回值是包出来的 QMdiSubWindow：

```cpp
auto *editor = new QTextEdit;
auto *subWin = mdiArea->addSubWindow(editor);
subWin->setWindowTitle("文档 1");
subWin->resize(450, 350);
subWin->show();
```

`show()` 要您自己调，没调它的话区域里就是空的。包装器关掉了就销毁，这是 `addSubWindow` 替您挂好的属性（`qmdiarea.cpp:1962–1966`），您不用再补一句 `setAttribute(Qt::WA_DeleteOnClose)`。

## 标题、图标和尺寸

包装器上的窗口属性，您照 QWidget 的接口来设，`setWindowTitle` 的文字显示在子窗口的标题栏上，`setWindowIcon` 的图标显示在标题栏的左侧：

```cpp
subWin->setWindowTitle("README.md");
subWin->setWindowIcon(QIcon::fromTheme("text-x-generic"));
```

内容控件您用 `subWin->widget()` 读回，改的是 `widget()->windowTitle()` 的话，标题栏是不会跟着变的，标题写在包装器上才管用了。

## 级联和平铺，一行排完

子窗口多了您就交给两个函数排，级联的是沿右下方错开的样子，平铺的是一份一块的等分（`qmdiarea.cpp:2471–2487`）：

```cpp
mdiArea->cascadeSubWindows();  // 每份标题栏都露出来
mdiArea->tileSubWindows();     // 等分铺满，适合并排对比
```

调用一返回子窗口就站到了新的位置上，您把两个函数接到菜单项上就行了。

## 视图模式，子窗口和标签页来回切

您用 `setViewMode` 切换子窗口的样子，`SubWindowView` 是自由拖拽的传统样子，`TabbedView` 把子窗口收进顶部的标签栏（`qmdiarea.cpp:1521`）：

```cpp
mdiArea->setViewMode(QMdiArea::TabbedView);    // 标签页样子
mdiArea->setViewMode(QMdiArea::SubWindowView); // 切回传统样子
```

两种模式您随时切，运行当中换过去也不影响子窗口里已经打开的内容。

## 活动窗口和信号

`activeSubWindow()` 读的是当前活动的子窗口，活动的意思是标题栏高亮、键盘的输入归它。变化要跟住的话，您就连 `subWindowActivated`：

```cpp
connect(mdiArea, &QMdiArea::subWindowActivated,
        this, [this](QMdiSubWindow *subWin) {
    if (!subWin) {
        m_statusLabel->setText("没有打开的文档");
        return;
    }
    m_statusLabel->setText("当前文档: " + subWin->windowTitle());
});
```

最后一个子窗口关掉了之后参数是 nullptr，您在入口要判空。程序里激活某个子窗口您用 `setActiveSubWindow(subWin)`，在子窗口之间轮转用的是 `activateNextSubWindow()` 和 `activatePreviousSubWindow()`。

## subWindowList，列出全部子窗口

您要窗口菜单列文档、批量操作子窗口，用的都是 `subWindowList()`，排序的方式是参数给的（`qmdiarea.h:41–44`）：

```cpp
const auto windows = mdiArea->subWindowList(QMdiArea::CreationOrder);
for (auto *subWin : windows) {
    auto *action = m_menu->addAction(subWin->windowTitle());
    action->setCheckable(true);
    action->setChecked(subWin == mdiArea->activeSubWindow());
}
```

`CreationOrder` 按的是创建的顺序，`StackingOrder` 按的是层叠的顺序，`ActivationHistoryOrder` 按的是最近激活的历史，您做窗口菜单用创建的顺序就够。

## 另见

- [手册：QMdiArea](/beginner/03-qtwidgets/10-mdi)，包装器的删除属性、关闭确认的位置、空指针信号和菜单栏接管的来历。
- [文档：QMdiArea（Qt 6）](https://doc.qt.io/qt-6/qmdiarea.html)，[QMdiSubWindow](https://doc.qt.io/qt-6/qmdisubwindow.html)。
