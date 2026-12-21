---
title: "QTabBar：独立标签栏"
description: "删掉当前标签后谁接替、拖拽换位跟手的是什么、关闭按钮和自定义按钮的地盘怎么分、空栏时信号带什么值，行为对照 Qt 6.9.1 源码。"
classes:
  - QTabBar
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTabBar：独立标签栏

QTabBar 管的只有标签条本身，标签的显示、选中、增删、拖动排序都在它身上，标签背后放什么内容，它一概不管的。QTabWidget 是标签条加页面的打包，它内部养着的 QTabBar，您用 `tabBar()` 就能拿到。咱们想要标签条和内容区各归各的布局，就单用 QTabBar 来配您自己的 QStackedWidget，同步的活儿自己做。

创建它的代码只要几行，您加上标签，接好切换的信号：

```cpp
auto *bar = new QTabBar;
bar->addTab("README.md");
bar->addTab("main.cpp");
connect(bar, &QTabBar::currentChanged, this, &DocWindow::switchDoc);
```

标签条的信号有 `currentChanged`、`tabCloseRequested`、`tabMoved` 这几个，每一个都藏着值得读的细节，笔者在本页把它们顺着走一遍。

## 删掉当前标签，谁接替它的位置

咱们关掉用户正看着的那个标签，旁边哪个标签顶了上来，管的属性是 `selectionBehaviorOnRemove`，默认档 `SelectRightTab` 写在私有的数据里（`qtabbar_p.h:80`）。名字里的 Right 容易被您读成“选中原来右边那个”，实际上它做的是保位：`removeTab` 走到私有数据的那个 switch（`qtabbar.cpp:1050–1064`），该档拿 `qBound(d->firstVisible, index, d->lastVisible)` 把原索引钳在可见的范围里，后面的标签前移补位，选中的位置没动过，站进去的已经是原来右边的那个了。

```cpp
// 标签顺序 0、1、2、3，当前选中 2
bar->removeTab(2);
// 顺序变成 0、1、3，currentIndex 还是 2，指向原来的 3 号
```

您想要原来的左边那个上位，用的就是 `SelectLeftTab`，它拿的是 `index` 减一去钳（`qtabbar.cpp:1061`）。`SelectPreviousTab` 走的是另一条路，回到当前标签上次在位以前的那个，来源是每个标签各自记下的 `lastTab`，`setCurrentIndex` 换人的时候把旧索引写在新标签身上（`qtabbar.cpp:1425`），删除时就地取用（`qtabbar.cpp:1032`）。它没有全局的历史栈，所以这个“上次”只记得了一层，再往前它就不知道了。

## 拖拽换位，跟手的是一张截图，过半才换位

`setMovable(true)` 之后标签能拖了，咱们拖动的过程中按住的其实不是标签本体。鼠标移动的曼哈顿距离超过 `QApplication::startDragDistance()`，拖拽才算真的开始（`qtabbar.cpp:2173`），被拖的标签画成图片交给跟随控件，屏幕上跟着指针跑的只是画出来的图。真正换位的门槛是重叠过半，被压住的相邻标签宽度的一半是判定线（`qtabbar.cpp:2215–2216`），过了线才调 `moveTab` 重排，随后发出的才是 `tabMoved`（`qtabbar.cpp:2089`）。

所以 `tabMoved` 是逐次发出的，您拖过一整个邻居它才发一次，带的 from 和 to 就是那次交换的两端。您拿 QTabBar 配 QStackedWidget 的话，标签的位置变了，页面的顺序也要跟着搬，配套示例里是这么写的：

```cpp
connect(bar, &QTabBar::tabMoved, this, [this](int from, int to) {
    QWidget *page = m_stack->widget(from);
    m_stack->removeWidget(page);
    m_stack->insertWidget(to, page);
    m_stack->setCurrentIndex(bar->currentIndex());
});
```

标签的顺序只活在栏内存里的列表上，程序一重启就没了，想留住就得您自己写进 QSettings。

## 关闭按钮，栏里不持有任何页面

您调 `setTabsClosable(true)`，每个标签就配上了关闭按钮，用户点了它，发出来的是 `tabCloseRequested(int index)`，删标签的活儿归您的槽来做。这里有个和 QTabWidget 不一样的地方咱们要说清：QTabBar 里没有页面控件，`removeTab` 删掉的只是标签自己，您不需要也没有什么东西可 delete。标签两侧挂的按钮，`removeTab` 会顺手把两侧的按钮 `hide` 加 `deleteLater`（`qtabbar.cpp:1022–1028`），它们也就随标签一起销毁了，您在外面留着的指针别再用了就行。

```cpp
connect(bar, &QTabBar::tabCloseRequested, this, [this](int index) {
    if (docAt(index)->isModified() &&
        QMessageBox::question(this, "关闭", "有未保存的修改，确定关闭吗？")
            != QMessageBox::Yes) {
        return;
    }
    bar->removeTab(index);
    QWidget *w = m_stack->widget(index);
    m_stack->removeWidget(w);
    delete w;
});
```

和栏配着的页面容器要同步删，上面代码的后半段干的就是这个，忘了同步的话，您剩下的标签和页面对不上号。

## setTabButton 抢同一边，旧按钮被藏起来

标签的左右两侧各留了一块空地，内置关闭按钮占哪边由样式的 `SH_TabBar_CloseButtonPosition` 提示决定，您想放自己的控件就用 `setTabButton(index, QTabBar::LeftSide, widget)`。地盘的争抢只往一个方向使劲：`setTabsClosable(true)` 遍历标签的时候，关闭侧已经有人占的就跳过（`qtabbar.cpp:2585`），内置按钮不发给您占过的标签，您的控件原样保留。反过来的方向就不一样了，您往已占的侧别塞新件，旧件只被 `hide` 掉了，删是没有的（`qtabbar.cpp:2806`、`qtabbar.cpp:2810`）。

被藏起来的如果是内置关闭按钮，关闭的功能就跟着停了，因为关闭信号靠的是按钮自己的 clicked，按钮藏了您就点不到它了。所以稳妥的摆法是自定义件放 `LeftSide`，关闭侧就让给内置的按钮。

## 关到最后一个标签，currentChanged 带着 -1 来

咱们把标签一个个关光，栏变空了，`currentChanged` 还会发出参数为 -1 的最后一次（`qtabbar.cpp:1074`、`qtabbar.cpp:1077`）。您的槽里要是有 `tabText(index)`、`widget(index)` 这类按索引取东西的调用，负值进来您面对的就是越界，所以要在入口处接住：

```cpp
connect(bar, &QTabBar::currentChanged, this, [this](int index) {
    if (index < 0) {
        m_status->setText("所有文档已关闭");
        return;
    }
    m_stack->setCurrentIndex(index);
});
```

配套示例就是这么防的，您关完全部的标签，界面显示的是提示文字，活的程序照常跑着。

## expanding 和标签栏的最小尺寸怎么谈

单用 QTabBar 的时候您会看到标签自动摊满整行，这是 `expanding` 默认为真的效果，布局代码的注释把它明写成有意为之，独立使用时标签就撑开占满空位了（`qtabbar.cpp:433–441`）。在 QTabWidget 里您感觉不到它，因为页面容器对标签条的几何卡得严。`setExpanding(false)` 之后每个标签收回自己的建议尺寸，多余的空间留白。

您关掉滚动按钮（`setUsesScrollButtons(false)`）之后，尺寸谈判的底牌也变了。这时 `minimumSizeHint()` 返回的是全部可见标签最小矩形的并集（`qtabbar.cpp:1508–1515`），标签越多整条栏索要的宽度越大，窗口给不够的话就有标签被裁掉了。按钮开着的时候，同一个函数只答两个按钮的宽加 75 像素，被裁掉的标签靠滚动按钮找回来。您把标签条嵌进工具栏或者自己的布局里，栏的地盘有多宽就是它俩决定的。

## 滚轮切标签，和滚动按钮是两个开关

咱们容易把关掉滚动按钮理解成“改用滚轮滚动”，实际上管它们的并不是一个开关。滚轮切不切您手边的标签，决定它的是样式的 `SH_TabBar_AllowWheelScrolling` 提示（`qtabbar.cpp:2383`），QCommonStyle 对它答的是允许（`qcommonstyle.cpp:5416–5417`），所以 `usesScrollButtons` 设成假，滚轮照样能切换当前的标签。您想让滚轮别动标签条，改的就得是样式的这个提示，比如换一个答假的自定义样式，或者在事件到达以前由您接管滚轮事件。

## 跑一跑配套的工程

咱们要跑的入门示例在 `src/examples/beginner/03-qtwidgets/40-qtabbar-beginner/`，它是图形界面的程序，构建和运行的命令照下面来：

```text
cmake -S src/examples/beginner/03-qtwidgets/40-qtabbar-beginner -B build/40-qtabbar-beginner
cmake --build build/40-qtabbar-beginner
./build/40-qtabbar-beginner/40-qtabbar-beginner
```

窗口的顶部是标签条，下面的区域左右分栏，左边是您的编辑器，右边是预览的面板。您拖动一个标签越过邻居的一半，位置就换过去了，两个栏的内容跟着 `tabMoved` 一起搬。您点关闭按钮，弹出来的就是确认框，您确认了之后，标签和两侧的页面一起清掉。您把标签全关了，工具栏右侧的状态提示变成“所有文档已关闭”，程序其实没有退出，您点“新建文档”，就又能接着用了。

## 另见

- [速查：QTabBar](/cheatsheet/03-qtwidgets/40-qtabbar)，创建、增删、关闭、拖动这些用法的速查卡。
- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，标签条和页面打包在一起的容器。
- [手册：QStackedWidget](/beginner/03-qtwidgets/41-qstackedwidget)，和标签条配对的页面容器。
- [文档：QTabBar（Qt 6）](https://doc.qt.io/qt-6/qtabbar.html)，[QTabWidget（Qt 6）](https://doc.qt.io/qt-6/qtabwidget.html)。
