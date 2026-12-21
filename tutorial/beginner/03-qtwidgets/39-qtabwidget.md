---
title: "QTabWidget：增删页面、关闭按钮和拖拽重排"
description: "removeTab 为什么不销毁页面，最后一个标签关掉时 currentChanged 带来什么，关闭按钮点了没动静链路停在哪，拖拽重排和溢出滚动是怎么接的。行为对照 Qt 6.9.1 源码。"
classes:
  - QTabWidget
  - QTabBar
  - QStackedWidget
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTabWidget：增删页面、关闭按钮和拖拽重排

您在界面里要摆一组页面的时候，QTabWidget 管的就是这件事，每页只露出的就是一个页签，您点页签它就换页。分工是清楚的，页签的样子和切换归 QTabBar，页面的堆叠归 QStackedWidget，而 QTabWidget 把它们包在一起，您平时打的交道都在它身上。

创建起来只要几行的工夫，您把页面和页名一起传进去就行，关闭和拖拽也是两个开关的事：

```cpp
#include <QTabWidget>

auto *tabs = new QTabWidget(this);
tabs->addTab(new QWidget, "常规(&G)");
tabs->addTab(new QWidget, "网络(&N)");
tabs->setTabsClosable(true);
tabs->setMovable(true);
connect(tabs, &QTabWidget::tabCloseRequested, this, [tabs](int index) {
    QWidget *page = tabs->widget(index);
    tabs->removeTab(index);
    delete page;
});
```

## 关掉最后一个标签，currentChanged 带来的是 -1

您在槽里删页面，删到的恰好是当前页，QTabWidget 就会自动换到相邻的页上去，`currentChanged` 也跟着发了出来。标签被您全删光了，它还发了最后一次，参数成了 -1，您接住了才知道栏已经空了。

信号从哪来的，咱们看切换的路径。QTabBar 的 `currentChanged` 接到私有槽 `showTab`，它在里面把堆叠页换到新的索引，随后发的才是 QTabWidget 自己的 `currentChanged`（`qtabwidget.cpp:755–761`）。所以您的槽跑起来的时候，`currentWidget()` 拿到的已经是新页面了，不用等下一轮的事件循环。全部删光之后没有页可换的了，这个信号就是带着 -1 出来的。

您在槽里守一行就好，`widget(-1)` 和 `tabText(-1)` 返回的是空指针和空串，后面的代码接了它们才会出事：

```cpp
connect(tabs, &QTabWidget::currentChanged, this, [this](int index) {
    if (index < 0) {
        statusLabel->setText("所有标签页已关闭");
        return;
    }
    statusLabel->setText(tabs->tabText(index));
});
```

还有一句时序咱们记下，您在代码里调 `setCurrentIndex()`，请求就落到了 QTabBar，索引没变它就直接返回了，拖拽进行中它也是拒绝切换的（`qtabbar.cpp:1401–1407`），所以拖动半途程序里抢着切页是切不动的。

## removeTab 只摘页面，销毁在您手里

页面是您 `new` 出来的，放进了 QTabWidget，之后您调 `removeTab()` 想把它收走，内存却还挂着的，这是新手最常见的泄漏。

源码里 `removeTab` 的全部工作只有一步，它把页面从堆叠页里摘了出来（`qtabwidget.cpp:627–632`）。标签那一侧是跟着走的，构造的时候堆叠页的 `widgetRemoved` 信号连到了私有槽（`qtabwidget.cpp:199`），页面一摘了，槽里就去删对应的标签（`qtabwidget.cpp:763–769`）。删除控件这件事谁都没做的，页面的归属从头到尾在您手里。

您写的时候次序要摆正，`widget(index)` 要在 `removeTab()` 以前取的，移除之后同一个 index 指向的是下一页，您再取就拿错对象了，删末尾标签时干脆拿回的就是空指针：

```cpp
QWidget *page = tabs->widget(index);   // 以前取，别在 removeTab 之后取
tabs->removeTab(index);
page->deleteLater();
```

增删两个方向还是不对称的，您调试索引错位时可以按方向找源头。`insertTab` 是双写的，堆叠页插了一条，标签栏也插了一条（`qtabwidget.cpp:435–446`），`removeTab` 却只写堆叠页的那一侧，标签靠信号的回流才删掉。插入还带一个附赠的行为，栏本来是空的，第一根标签落地时它自动成为了当前项，插到当前项前面则把当前的索引往后顶一格（`qtabbar.cpp:967–972`）。

## 关闭按钮点了没动静，链路停在哪

您开了 `setTabsClosable(true)`，用户点了叉号页面却不动，很多人在这里以为出了故障，其实链路设计就是停在信号上的。

咱们把链路走一遍。`setTabsClosable` 把请求转给了标签栏，再把它中继成 QTabWidget 的同名信号（`qtabwidget.cpp:1023–1036`）。标签栏那侧给每个标签 new 一个内置的关闭按钮，尺寸问的是样式，提示写的就是 Close Tab（`qtabbar.cpp:2860–2878`）。按钮被点了，槽里拿发送者挨个和各标签的左右控件比对，找到了索引，发出的就是 `tabCloseRequested`，到这儿它就停了（`qtabbar.cpp:770–792`）。移除和销毁都在您手里，开头那段 lambda 就是标准的写法。

您想让叉号旁边再放点别的东西，就要小心侧别了。`setTabButton()` 往某一侧放自定义控件的时候，同侧的旧控件只被它藏了起来，销毁是不会发生的（`qtabbar.cpp:2804–2811`）。您把进度条放去了关闭按钮的那一侧，内置的按钮就被藏住了，`closeTab` 靠比对左右控件来找索引的办法失效了，信号从此就断了。自定义件放在另一侧就没事了，进阶示例正是放在左侧的。

还有一处连带的行为您要记得，把 `tabsClosable` 关掉的时候，关闭侧的控件被无条件地 `deleteLater`（`qtabbar.cpp:2568–2584`），代码分不清那里是内置按钮还是您的自定义件。您的进度条放在关闭侧，回头一关了开关，被清掉的就是它了。

## 拖拽重排发生在 QTabBar 里

您开了 `setMovable(true)`，用户就能拖着页签换位置了，QTabWidget 这边做的只有一行转发（`qtabwidget.cpp:1053–1055`），整套的实现都在 QTabBar 手里。

按下的时候它记下了起点（`qtabbar.cpp:2154–2156`），移动的距离超过了 `QApplication::startDragDistance()` 才算拖起来了（`qtabbar.cpp:2172–2177`），拖动中页签跟着您的指针挪，松手了才落位。落位后 QTabBar 发出的就是 `tabMoved`（`qtabbar.cpp:2089`），QTabWidget 这边收到了，在信号阻塞器里对堆叠页做了一次摘除加插入，让页面的顺序跟上了页签（`qtabwidget.cpp:771–777`），屏蔽是为了不给您多绕一层的信号。

有一件事您要知道，顺序只活在内存里的，程序一关就丢了。您要跨会话保住页签的次序，就得靠您自己在退出的时候把索引写进设置里，启动的时候照着重建。

## 标签一多，滚动按钮和省略号

页签的宽度加起来超过了栏，您就得在滚动和省略之间挑一边，两边的行为都接在 `sizeHint` 上。

滚动按钮开着的时候，QTabWidget 的建议尺寸把标签栏的那一维封顶在 200 像素，您关掉它才允许随页签数长到屏幕的大小（`qtabwidget.cpp:862–867`、`929–935`）。所以您把 `setUsesScrollButtons(false)` 一关，窗口就会被很长的标签栏撑着，挤出去的页签要靠箭头找回来。文字放不下的事归 `setElideMode()` 管，您设了 `Qt::ElideRight`，超长的页名就在右侧出省略号了。

## 位置、外形和几个整体开关

`setTabPosition()` 看着管的是方向，实现里做的只有两步，存下您的位置，再折算成标签栏的形状（`qtabwidget.cpp:1001–1008`、`960–982`），East 和 West 的竖排文字由样式旋转出来，呈现随样式走的。`setTabShape()` 是在圆角和三角之间挑的，咱们日常见到的都是圆角。

`setDocumentMode(true)` 一口气拨了几个开关，标签栏恢复了自然的宽度，外框也不画整圈了（`qtabwidget.cpp:1370–1377`），栏和页面就容易糊成一片了，您可以用样式表给 `QTabWidget::pane` 补一条顶线，进阶示例就是这么做的。`setTabBarAutoHide(true)` 开着的时候，栏在只剩一页的时候就自己藏掉了（`qtabbar.cpp:765–769`），您做单文档界面时开着它正合适。

键盘上还有一组您可能没用过的快捷键，Ctrl 加 Tab 是让焦点在页面间轮换的，Shift 反着轮回来的，实现里挨个跳过了禁用和隐藏的页（`qtabwidget.cpp:1110–1152`）。页名里的 `&` 记号配出的助记键也在，您写“常规(&G)”，Alt 加 G 就落到对应的页签上了（`qtabbar.cpp:964–966`）。`setTabEnabled()` 是双写的，页签那侧管的是能不能点，页面那侧把整页的控件挨个禁用（`qtabwidget.cpp:524–530`），所以禁用的页点不进去，页里的控件也动不了。

## 跑一跑配套的工程

入门示例是咱们准备的 QTabWidget 综合演示窗口，四个页签各演示的是一类用法，底部还留了一排控制项：

```bash
cmake -S src/examples/beginner/03-qtwidgets/39-qtabwidget-beginner -B build/qtabwidget-beginner
cmake --build build/qtabwidget-beginner
./build/qtabwidget-beginner/39-qtabwidget-beginner
```

- 您在位置下拉里挑“左侧”或“右侧”，标签栏就竖了过去，挑回“上方”它又横回来了。
- 您勾掉“可关闭”，叉号就从每个页签上消失了，勾回来它们又出现。
- “高级”页签出厂是禁用的，灰色点不进去，您勾上“解锁高级选项”它就活了，底部的状态栏实时记着当前的页名和索引。
- 您点几回“新增标签页”，动态页面挨个追加到末尾并自动成为了当前页，您用叉号关掉它们时会有确认框拦一下。

进阶示例是咱们准备的另一个窗口，演示的是在页签上放自定义控件的做法：

```bash
cmake -S src/examples/advanced/03-qtwidgets/39-qtabwidget-advanced -B build/qtabwidget-advanced
cmake --build build/qtabwidget-advanced
./build/qtabwidget-advanced/39-qtabwidget-advanced
```

您点“当前标签加进度条”，进度条就落在页签的左侧，叉号照常工作了。您往某个页签的输入框里敲几个字再点叉号，确认框会拦您一下，您确认了才真删。

## 另见

- [速查：QTabWidget](/cheatsheet/03-qtwidgets/39-qtabwidget)，增删页面、切换信号和常用开关的速查卡。
- [手册：QTabBar](/beginner/03-qtwidgets/40-qtabbar)，脱离 QTabWidget 之后的独立标签栏。
- [手册：QStackedWidget](/beginner/03-qtwidgets/41-qstackedwidget)，不带页签的堆叠页面控件。
- [教程：选项太多时，比较 QTabWidget、QStackedWidget 与 QToolBox](/gui/08-window-commands-dialogs/07-tabs-versus-stack-versus-toolbox)，多页容器怎么挑。
- [教程：选项卡、侧边导航和逐步引导的取舍](/gui/03-task-and-structure/10-tabs-sidebar-or-wizard)，页面组织方式的取舍。
- [文档：QTabWidget（Qt 6）](https://doc.qt.io/qt-6/qtabwidget.html)，[QTabBar](https://doc.qt.io/qt-6/qtabbar.html)，[QStackedWidget](https://doc.qt.io/qt-6/qstackedwidget.html)。
