---
title: "选项太多时，比较 QTabWidget、QStackedWidget 与 QToolBox"
description: "咱们把同一叠页面分别装进 QTabWidget、QStackedWidget 和 QToolBox，比较谁自带翻页界面、谁要自己配导航，再用回第三卷那篇的设计判断。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 选项太多时，比较 QTabWidget、QStackedWidget 与 QToolBox

咱们手上的设置项一多了，一屏就摆不下了，咱们就得把页面叠起来，可叠起来的页面用什么容器装，控件层面就有三种现成的选择。这一篇咱们把同一叠相册页面分别装进 `QTabWidget`、`QStackedWidget` 和 `QToolBox`，跑通了再看它们在翻页界面上的分工，谁自带导航、谁要咱们自己配。至于什么时候该选选项卡、什么时候该选逐步引导，那是设计层的判断，[《选项卡、侧边导航和逐步引导的取舍》](/gui/03-task-and-structure/10-tabs-sidebar-or-wizard)那篇已经替咱们讲过了，这一篇咱们只看控件的底细，设计判断请您回那篇取。您会写多文件的 CMake 工程就够了，您读完之后，手里就有了一个编译运行过的对照程序，三种容器的翻页行为笔者都打印在输出里了。代码笔者在 Qt 6.12.0（Linux）上跑过，行为对照的是 Qt 6.9.1 的文档。

## QTabWidget 自带一排标签

`QTabWidget` 是咱们眼里一排标签加一叠页面的合体，页面用 `addTab` 挂了进去，标签上的文字就是入口。`makePage` 造的是一块带一行说明文字的页面，里面站的就是咱们给的一个 `QLabel`：

```cpp
QTabWidget tabs;
tabs.addTab(makePage(QStringLiteral("按拍摄日期整理")), QStringLiteral("按日期"));
tabs.addTab(makePage(QStringLiteral("按人物相册整理")), QStringLiteral("按相册"));
```

用户点了哪个标签，就翻到哪一页去了，翻页的手段是容器自带的，咱们一行导航代码都不用写。`count()` 给咱们报页数，`currentIndex()` 报当前的页码，咱们在程序里切页就用 `setCurrentIndex` 了。笔者跑出来的输出是这样的：

```text
QTabWidget: count = 2, current = 0
QTabWidget: after setCurrentIndex(1), current = 1, page text = "按人物相册整理"
```

您看切换前后，页码从 0 走到了 1，当前页的文字也跟着换成了“按人物相册整理”，页面确实翻过去了。

## QStackedWidget 只管叠，不管翻

`QStackedWidget` 把页面叠了起来，可它自己不带任何翻页的手段，文档里就是这么写的。咱们拿同样的两页挂了进去，切换也就得靠咱们的代码了：

```cpp
QStackedWidget stack;
stack.addWidget(makePage(QStringLiteral("按拍摄日期整理")));
stack.addWidget(makePage(QStringLiteral("按人物相册整理")));
stack.setCurrentIndex(1);
```

```text
QStackedWidget: count = 2, current page text = "按拍摄日期整理"
QStackedWidget: after setCurrentIndex(1), current page text = "按人物相册整理"
```

您看咱们的输出，`count` 还是 2 了，页面照样翻了过去，可用户面对一个光秃秃的 `QStackedWidget` 的时候，界面上就没有任何告诉他别处还有一页的东西了。所以它几乎从不单独住在窗口里，咱们总得给它配一个导航控件，《选项卡、侧边导航和逐步引导的取舍》里咱们配的就是旁边的目录列表，列表的当前行变了，咱们让 `setCurrentIndex` 就跟着走了，翻页的界面是咱们旁边摆着的目录列表，叠页的活才是它的。

> 配图待制作：读者看到的三种容器对照截图，同一叠页面在 QTabWidget、QStackedWidget 加列表、QToolBox 里的样子（对照：QStackedWidget 单独用时只显示一页、没有入口的样子）

## QToolBox 把入口摞成一列抽屉

`QToolBox` 的翻页界面在咱们手里也是自带的，样式跟前两位都不一样了，入口一节一节摞成了一列，用户点开了哪一节，哪一页就摊开在下面了，样子像咱们家里的一排抽屉：

```cpp
QToolBox toolbox;
toolbox.addItem(makePage(QStringLiteral("按拍摄日期整理")), QStringLiteral("按日期"));
toolbox.addItem(makePage(QStringLiteral("按人物相册整理")), QStringLiteral("按相册"));
```

```text
QToolBox: count = 2, current item = "按日期"
QToolBox: after setCurrentIndex(1), current item = "按相册"
```

每一节的标题就是它自己的入口，咱们用 `itemText` 取到的就是标题的文字。您把它跟前两位摆在一起看，分工就清楚了，`QTabWidget` 的入口横着摆成一排，页与页之间是咱们眼里一层平的切换，`QToolBox` 的入口竖着排成一列，一节展开时旁边的几节都收着，占的是咱们窗口纵向的空间，`QStackedWidget` 什么入口都不给咱们，界面长成什么样就全看咱们配的导航了。

咱们在程序里翻页还有一对按对象走的写法，`setCurrentWidget` 直接收下了页面的指针，省得您自己记页码，`currentChanged` 信号在咱们翻页的时候发出来，导航控件的当前行要跟着页面走了，咱们挂它就行。咱们验证时用的都是 `setCurrentIndex`，下标跟页面的顺序绑在一起，页面的数量一多、中途还要插页的时候，按对象走就比按下标走稳当了，这也是您写导航联动时值得挑上的写法。

三种容器装的是同一叠页面，翻出来也同样的快，可用户摸到的样子就差得很远了。控件层面的底细咱们摸完了，什么场景配什么容器，您回第三卷那篇拿任务长度和控制感的判断去定，把界面的决定交还给用户的任务就好。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html)、[Qt 文档 · QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html) 与 [Qt 文档 · QToolBox](https://doc.qt.io/qt-6/qtoolbox.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html)：标签栏加一叠页面的容器。
- [Qt 文档 · QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html)：只管叠页、不管翻页的容器。
- [Qt 文档 · QToolBox](https://doc.qt.io/qt-6/qtoolbox.html)：一列抽屉式的分节容器。
