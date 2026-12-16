---
title: "QSplitter：可拖动分割容器"
description: "如果你用过任何一款代码编辑器——不管是 Qt Creator、VS Code 还是 Clion——你一定见过这种交互：窗口中间有一条可拖动的分割线，左边是文件树、右边是编辑区，用鼠标拽着那条线就能自由调节两侧的宽度比例。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QSplitter：可拖动分割容器


## 1. 前言 / 那个藏在 IDE 和文件管理器背后的分割手柄

如果你用过任何一款代码编辑器——不管是 Qt Creator、VS Code 还是 Clion——你一定见过这种交互：窗口中间有一条可拖动的分割线，左边是文件树、右边是编辑区，用鼠标拽着那条线就能自由调节两侧的宽度比例。macOS 的 Finder 有它，Windows 的资源管理器有它，Outlook 的邮件列表和预览区之间还是它。这个看似不起眼的交互控件，几乎是所有"左右分栏"或者"上下分区"布局的核心。

Qt 提供的 QSplitter 就是这个功能的标准实现。它是一个容器控件，你往里面塞两三个子控件，QSplitter 会自动在它们之间画出分割线（handle），用户拖动分割线就能重新分配各子控件的空间大小。你可以选择水平分割（子控件从左到右排列）或者垂直分割（子控件从上到下排列），甚至可以嵌套使用——水平分割器里再嵌一个垂直分割器，就能搭出类似 IDE 那种"左上角文件树 + 左下角输出面板 + 右侧编辑区"的三区布局。

今天的内容分四个部分：水平分割和垂直分割的创建方式与嵌套技巧，setSizes/sizes 对各区域宽度进行程序化设置和读取，setCollapsible 禁止特定区域被完全折叠，以及 saveState/restoreState 把分割比例持久化到 QSettings 中。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QSplitter 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。示例代码中用到了 QSplitter、QTextEdit、QTreeWidget、QListWidget、QLabel、QPushButton、QVBoxLayout、QHBoxLayout 和 QSettings。

## 3. 核心概念讲解

### 3.1 水平分割与垂直分割

QSplitter 的构造函数接受一个 Qt::Orientation 参数来决定分割方向。传入 Qt::Horizontal 创建水平分割器——子控件从左到右排列，分割线是垂直的，用户左右拖动来调整宽度；传入 Qt::Vertical 创建垂直分割器——子控件从上到下排列，分割线是水平的，用户上下拖动来调整高度。

```cpp
// 水平分割：左侧文件树 + 右侧编辑区
auto *hSplitter = new QSplitter(Qt::Horizontal);
auto *treeWidget = new QTreeWidget;
auto *textEdit = new QTextEdit;
hSplitter->addWidget(treeWidget);
hSplitter->addWidget(textEdit);

// 垂直分割：上方列表 + 下方详情
auto *vSplitter = new QSplitter(Qt::Vertical);
auto *listWidget = new QListWidget;
auto *detailLabel = new QLabel("详情区域");
vSplitter->addWidget(listWidget);
vSplitter->addWidget(detailLabel);
```

往 QSplitter 中添加子控件有两种方式。第一种是用 addWidget(QWidget *widget)，控件会被追加到末尾。第二种是用 insertWidget(int index, QWidget*widget)，在指定位置插入。如果 QSplitter 已经有了一个子控件 A，你 insertWidget(0, B)，B 会出现在 A 前面。和 QStackedWidget 不同，QSplitter 的子控件在添加时不需要预先设定大小——QSplitter 会根据自身的可用空间和各子控件的 sizeHint 来分配初始比例。

QSplitter 的子控件数量没有硬性上限——你可以往一个水平分割器里塞五六个控件，每个之间都会有一条可拖动的分割线。不过从用户体验角度看，超过三个子控件的分割器操作起来会变得比较局促——分割线太密集，拖动时容易拽错位置。如果你的布局确实需要四五个区域，建议用嵌套分割器来组织：外层分割器把窗口分成两半，每一半内部再用自己的分割器继续细分。

嵌套分割器的写法很直观——把内层 QSplitter 当作一个普通的 QWidget 添加到外层 QSplitter 中即可。下面这段代码搭建了一个经典的 IDE 三区布局：左侧是文件树、右上角是代码编辑区、右下角是输出面板。

```cpp
auto *outerSplitter = new QSplitter(Qt::Horizontal);

auto *treeWidget = new QTreeWidget;
treeWidget->setHeaderLabel("项目文件");

// 右侧是一个垂直分割器，内部再分上下
auto *rightSplitter = new QSplitter(Qt::Vertical);
auto *editor = new QTextEdit;
auto *outputPanel = new QTextEdit;
outputPanel->setReadOnly(true);
rightSplitter->addWidget(editor);
rightSplitter->addWidget(rightPanel);

outerSplitter->addWidget(treeWidget);
outerSplitter->addWidget(rightSplitter);
```

这种嵌套方式在复杂布局中非常实用，因为它让每个 QSplitter 只负责一个方向上的分割，逻辑清晰，用户拖动时的行为也是可预测的。

有一个细节值得留意：QSplitter 在计算初始大小时，会按照各子控件的 sizeHint 比例来分配空间。如果你希望某个子控件在一开始就占据更大的比例，可以通过后续要讲的 setSizes 方法来精确控制，也可以给子控件设置 sizePolicy 或者 stretch factor。

### 3.2 setSizes / sizes 程序化控制各区域宽度

QSplitter 提供了 setSizes(const QList<int> &list) 和 sizes() 这对方法来让你精确控制各子控件的大小。setSizes 接受一个 int 列表，列表中第 N 个值对应第 N 个子控件的像素宽度（水平分割器）或高度（垂直分割器）。sizes() 返回当前各子控件的实际像素大小。

```cpp
auto *splitter = new QSplitter(Qt::Horizontal);
auto *left = new QTextEdit;
auto *right = new QTextEdit;
splitter->addWidget(left);
splitter->addWidget(right);

// 设置左侧 250 像素，右侧 550 像素
splitter->setSizes({250, 550});

// 读取当前各区域大小
QList<int> currentSizes = splitter->sizes();
// currentSizes[0] 是左侧宽度，currentSizes[1] 是右侧宽度
```

setSizes 的参数是像素值，但 QSplitter 内部实际上会根据子控件的拉伸因子（stretch factor）来做归一化分配。你可以通过 setStretchFactor(int index, int stretch) 来设置某个子控件的拉伸权重——效果和 QHBoxLayout 的 setStretch 类似。如果 left 的 stretch 是 1、right 的 stretch 是 3，那么无论窗口怎么缩放，右侧始终占据大约四分之三的空间。

```cpp
splitter->setStretchFactor(0, 1);  // 左侧占 1 份
splitter->setStretchFactor(1, 3);  // 右侧占 3 份
```

stretch factor 和 setSizes 的交互方式是：setSizes 设置的是初始大小，之后用户拖动分割线会改变实际大小，但当窗口整体缩放时，QSplitter 会按照 stretch factor 的比例来重新分配空间。如果你没有设置 stretch factor，QSplitter 默认在窗口缩放时保持各子控件的绝对像素大小不变——这意味着缩小窗口时右侧可能被挤到看不见。

一个常见的用法是在窗口初始化时用 setSizes 设置一个合理的初始比例，同时设置 stretch factor 来保证窗口缩放时比例不会跑偏。比如一个文件管理器的左侧目录树你希望初始宽度 200 像素，占总体宽度的四分之一：

```cpp
splitter->setSizes({200, 600});
splitter->setStretchFactor(0, 1);
splitter->setStretchFactor(1, 3);
```

还有一个容易忽略的细节：setSizes 的列表长度不一定非要和子控件数量一致。如果列表比子控件多，多余的值会被忽略；如果列表比子控件少，缺少的子控件会被分配默认大小。但为了代码的清晰性和可维护性，建议始终保持列表长度和子控件数量一致。

### 3.3 setCollapsible 禁止折叠

默认情况下，QSplitter 的每条分割线都可以被拖到极端位置——把某个子控件完全折叠成 0 宽度（或 0 高度）。这在某些场景下是合理的，比如一个可折叠的侧边栏。但在大多数应用中，你不希望用户把编辑区或者文件树拖没——一旦折叠了，新用户可能根本不知道那里原来还有个面板。

setCollapsible(int index, bool collapse) 就是用来控制这个行为的。传入 false 可以禁止指定索引的子控件被折叠。

```cpp
auto *splitter = new QSplitter(Qt::Horizontal);
splitter->addWidget(new QTreeWidget);  // 索引 0
splitter->addWidget(new QTextEdit);     // 索引 1

// 禁止两侧被完全折叠
splitter->setCollapsible(0, false);
splitter->setCollapsible(1, false);
```

设为 false 之后，用户拖动分割线时会发现——无论怎么用力拖，那个区域的最小宽度都不会小于该控件的 minimumSizeHint。如果你想进一步控制最小宽度，可以手动给子控件设置 setMinimumWidth。

```cpp
// 确保文件树至少 150 像素宽
treeWidget->setMinimumWidth(150);
splitter->setCollapsible(0, false);
```

collapsible 属性是按子控件索引设置的，你可以只禁止某些区域被折叠、允许其他区域被折叠。比如一个三区分割器中，你允许左侧导航面板折叠（折叠后整个窗口变成纯编辑区），但禁止中间的编辑区和右侧的属性面板折叠——这是很多绘图工具的标准行为。

还有一个和折叠相关的方法是 childrenCollapsible() 属性，通过 setChildrenCollapsible(bool) 统一设置所有子控件是否可折叠。如果你不希望任何子控件被折叠，一行 setChildrenCollapsible(false) 搞定，不需要逐个调用 setCollapsible。

```cpp
splitter->setChildrenCollapsible(false);  // 禁止所有子控件被折叠
```

有一个小坑需要注意：即使你 setCollapsible(index, false)，如果子控件自身的 minimumSize 被设为 0，QSplitter 仍然允许该区域被压缩到非常小的尺寸——只是不会变成完全的 0。所以如果你的意图是"这个区域至少要保持可见的尺寸"，别忘了同时给子控件设置一个合理的 minimumWidth 或 minimumHeight。

### 3.4 saveState / restoreState 持久化分割比例

用户花时间调好的分割比例，下次打开应用时应该被记住——这是桌面应用的基本体验要求。QSplitter 提供了 saveState() 和 restoreState(const QByteArray &state) 这对方法来实现这个功能，操作的对象是一个 QByteArray，你可以把它存到任何你喜欢的持久化介质中——最常见的是 QSettings。

saveState() 返回一个 QByteArray，里面编码了各子控件的相对大小和分割比例。注意这里说的是"相对大小"而不是绝对像素值——QSplitter 内部存储的是比例关系，不是像素数。这意味着你在分辨率为 1920x1080 的屏幕上保存的状态，恢复到 2560x1440 的屏幕上时，分割比例是一致的，而不是死板地还原像素值。

```cpp
// 保存状态到 QSettings
QSettings settings("MyCompany", "MyApp");
settings.setValue("splitterState", splitter->saveState());
```

恢复状态时调用 restoreState，传入之前保存的 QByteArray：

```cpp
// 从 QSettings 恢复状态
QSettings settings("MyCompany", "MyApp");
QByteArray savedState = settings.value("splitterState").toByteArray();
if (!savedState.isEmpty()) {
    splitter->restoreState(savedState);
}
```

restoreState 的返回值是 bool——如果恢复成功返回 true，如果传入的数据无效（比如格式不对、子控件数量不匹配）则返回 false。你可以在恢复失败时 fallback 到 setSizes 设置的默认值。

有一个非常重要的时序问题：restoreState 必须在所有子控件都被 addWidget 进去之后才能调用。原因很简单——saveState 编码的是"第 0 个子控件占多少、第 1 个子控件占多少"这样的索引关系，如果你在 restoreState 之前没有把所有子控件添加完毕，索引就对不上了，恢复出来的布局就是乱的。

```cpp
auto *splitter = new QSplitter(Qt::Horizontal);
splitter->addWidget(new QTreeWidget);   // 先添加完所有子控件
splitter->addWidget(new QTextEdit);

// 然后再恢复状态
QSettings settings("MyCompany", "MyApp");
splitter->restoreState(settings.value("splitterState").toByteArray());
```

嵌套分割器的状态也需要分别保存和恢复——外层分割器的 saveState 只编码了外层子控件的比例关系，不包含内层分割器的内部状态。所以如果你有一个两层嵌套的分割器布局，需要分别保存外层和内层的状态。

```cpp
QSettings settings("MyCompany", "MyApp");
settings.setValue("outerSplitter", outerSplitter->saveState());
settings.setValue("innerSplitter", rightSplitter->saveState());
```

还有一个细节是 saveState/restoreState 保存的不仅仅是大小比例，还包括分割线的位置、各子控件是否被折叠的状态。所以当你 restoreState 之后，之前 setCollapsible 的设置仍然有效——如果保存时某个面板是折叠的、恢复后该面板仍然被折叠，前提是你没有在 restoreState 之前把 setCollapsible 改成 false。

## 4. 踩坑预防

第一个坑是 restoreState 的时序问题。这一点前面已经反复强调了，但还是要再说一遍——必须在所有子控件都 addWidget 完毕之后再调用 restoreState。如果你在构造函数中先 restoreState 再 addWidget，恢复操作会静默失败，你看到的还是默认大小。这种 bug 的恶心之处在于不会报错、不会崩溃，就是分割比例不对，排查起来很费劲。

第二个坑是嵌套分割器的状态保存容易遗漏。如果你有三层嵌套的分割器布局，必须对每一层都分别调用 saveState 并存储到不同的 QSettings key 中。如果只保存了最外层，内层分割器的比例在重启后会回到默认值。建议用一个命名约定来管理——比如 key 名字用 "splitter/main"、"splitter/left"、"splitter/right" 这种层级结构，避免 key 冲突和遗漏。

第三个坑是 QSplitter 的分割线在 Fusion 风格下非常细，用户可能不太容易注意到它是可拖动的。默认的 handle 宽度只有几个像素，在高 DPI 屏幕上更是几乎看不见。如果你希望分割线更明显，可以通过 setHandleWidth(int) 设置一个更大的宽度，或者通过 QSS 给分割线的 handle 区域加上背景色。

```cpp
splitter->setHandleWidth(4);  // 把分割手柄加宽到 4 像素
```

QSS 方式：

```css
QSplitter::handle {
    background-color: #C0C0C0;
}
QSplitter::handle:horizontal {
    width: 4px;
}
QSplitter::handle:vertical {
    height: 4px;
}
```

第四个坑是 setSizes 在 QSplitter 尚未显示时调用的效果可能和预期不同。QSplitter 在 show 之前可能还没有正确的几何尺寸信息，setSizes 传入的像素值会被按比例映射到实际的可用空间中。如果你需要在窗口显示后立即设置精确的分割比例，可以考虑在 showEvent 中调用 setSizes，或者直接用 restoreState。

## 5. 练习项目

我们来做一个综合练习：创建一个模拟 IDE 布局的主窗口，采用三层嵌套的 QSplitter 结构。最外层是水平分割器，左侧放一个 QTreeWidget 充当项目文件树，右侧是一个垂直分割器。右侧垂直分割器的上半部分放一个 QTextEdit 充当代码编辑区，下半部分放一个 QTextEdit（只读）充当输出面板。文件树初始宽度 200 像素，输出面板初始高度 150 像素。三个区域都通过 setCollapsible 禁止折叠，文件树设置 setMinimumWidth(120) 保证最小可用宽度。窗口关闭时通过 saveState 把外层和内层分割器的状态都保存到 QSettings，下次启动时通过 restoreState 恢复。在窗口顶部添加一个按钮，点击后调用 setSizes 把布局重置为默认值（200 像素文件树、150 像素输出面板），覆盖用户之前的手动调整。

提示：重置默认值的按钮点击后，不需要清空 QSettings 中保存的状态——只是在当前会话中临时重置。用户下次关闭窗口时，当前状态（包括重置后的状态）会被重新保存。

## 6. 官方文档参考链接

[Qt 文档 -- QSplitter](https://doc.qt.io/qt-6/qsplitter.html) -- 可拖动分割容器

[Qt 文档 -- QSettings](https://doc.qt.io/qt-6/qsettings.html) -- 持久化存储（配合 saveState/restoreState）

---

到这里，QSplitter 的核心用法就全部讲完了。水平和垂直分割加上嵌套组合可以搭建出几乎所有常见的多区域布局，setSizes 让你有精确的初始大小控制能力，setCollapsible 防止用户把关键面板拖没，saveState/restoreState 配合 QSettings 实现了跨会话的布局持久化。QSplitter 是 Qt 里构建复杂界面布局的基石之一——掌握了它，再加上布局管理器和 QStackedWidget，基本上任何桌面应用的界面骨架你都能搭出来。

## 进阶：QSplitter 进阶


[3.41 QStackedWidget 进阶](41-qstackedwidget) 收尾时咱们把话递到拖杆分尺寸，本篇的 QSplitter 正是管分地盘的。入门篇您搭过左右分栏，addWidget、setSizes、saveState 都摸过，进阶篇把它当一台尺寸谈判机来读，手柄从哪造出来，拖动走哪条链，地盘按什么规则分，状态存了些什么。源稿把重心压在自定义手柄与最小宽度上，机制层几乎空白，还有几处断言与 6.9.1 对不上，本篇按源码重排，改准的地方随文给出行号。

本篇引用以 qsplitter.cpp 为主，类与属性的定义补 qsplitter.h，折叠三态的私有结构补 qsplitter_p.h，样式默认值补 qcommonstyle.cpp 与 qfusionstyle.cpp。配套示例的完整玩法咱们放在结语，正文引用文件名加行号。

### createHandle 是工厂，handle() 按件取左

QSplitterHandle 是公开导出类（qsplitter.h 第 97 行），构造函数摆在明面上谁都能调，官方推荐的路子却是子类化 QSplitter 重写 createHandle，类注释写得很清楚（qsplitter.cpp 第 50-76 行）。工厂本体一行，new QSplitterHandle(d->orient, this)，出处（第 1197-1201 行）。私有链表里每个条目都握着两样东西，一个子件加一根手柄（qsplitter_p.h 第 29-45 行），新件插进来时工厂被调，手柄对象名拼成 qt_splithandle_ 加件名，方便您在对象树里对号（qsplitter.cpp 第 844-847 行）。

手柄与子件同数，handle(index) 取的是 index 号件左侧或上方那根，0 号手柄永远隐藏，recalc 用 setHidden(first || widgetHidden) 落实（第 368-378 行），接口文档把配对规则写得很直白（第 1203-1213 行）。入门材料常把手柄数记成子件数减一，可见手柄确实少一根，对象一根不少，indexOf 认件也认手柄（第 1179-1188 行）。您拿 handle(1) 到手的正是 0 号与 1 号件之间那根。示例里 CustomSplitter 重写 createHandle 返回带防滑点的 CustomHandle，出处（custom_splitter.cpp 第 13-16 行），两根可见手柄全部换成自绘外观。

### 拖杆的一条链：按下、吸附、落位、发信号

拖动咱们从头跟到尾。按下时手柄记下偏移并置 pressed（第 272-280 行），move 时 opaqueResize 为真就直接 moveSplitter，为假只画橡皮筋 setRubberBand（第 254-267 行），松手时收掉橡皮筋，再补一次 moveSplitter（第 285-300 行）。手柄侧的 moveSplitter 做完从右到左语言的坐标映射，转调 QSplitter::moveSplitter，出处（第 160-166 行）。正戏在后者，adjustPos 调位置，doMove 向两侧推，setGeo 落几何，storeSizes 把新尺寸写回 sizer（第 532-538 行），末尾 emit splitterMoved(pos, index)（第 1423 行）。您挂槽同步状态栏，拿到的 pos 是吸附调整之后的值，别当鼠标原始位置用。

吸附值得笔者停半拍。adjustPos 里 Threshold 定在 40（第 631 行），拖出常规极值后，位移超过剩余宽度一半且越过 qMin(40, 宽度)，位置就整段跳到折叠边界，去 farMin 或 farMax（第 629-658 行）。您把手柄往边上甩，面板要么停在最小尺寸要么整个收没，中间不悬停，干脆的手感来自这 40 像素。

### setStretchFactor 落在子件的 sizePolicy 上

笔者把 setStretchFactor 的落点翻出来核过，它把水平垂直两个伸展同时写进子件的 sizePolicy（第 1750-1761 行），离开分割器照样在，存的是子件自己的属性，越界索引静默返回（第 1753-1754 行）。分配在 doResize 里做，手柄与子件交替进 QLayoutStruct 数组，qGeomCalc 一把算完（第 449-530 行）。分地盘的资格有个总开关，咱们看摘录。

```cpp
// stretch 资格的取舍（qsplitter.cpp 第 492-499 行）：
bool stretch = noStretchFactorsSet;
if (!stretch) {
    QSizePolicy p = s->widget->sizePolicy();
    int sf = orient == Qt::Horizontal ? p.horizontalStretch() : p.verticalStretch();
    stretch = (sf != 0);
}
if (stretch) {
    a[j].stretch = s->getWidgetSize(orient);
```

没人设 stretch 时开关为真，全员按伸展对待、expansive 全开，剩余空间按各自当前尺寸的权重分（第 457-465 行）。一旦有人设了，只有设了的件保有资格，没设的按 sizeHint 夹在 min 与 max 之间。权重还带乘法，getWidgetSize 里伸展因子大于 1 时 sizer 乘上因子（第 337-341 行），函数注释写明，有效伸展由初始尺寸乘 stretch 得来，出处（第 1737-1743 行）。所以 setStretchFactor(0, 1) 配 setStretchFactor(1, 3) 分出来的远超 “一比三”，两件的初始尺寸也压在秤上。最小尺寸不靠 stretch 托底，doResize 填表时用 qSmartMinSize（第 488 行），您给面板 setMinimumWidth(200)，自动分配不会给到线下，用户拖拽是另一套规则，归折叠一节交代。

### setSizes 给的是权重，0 值直接收没

setSizes 转 setSizes_helper(list, true)（第 1596-1600 行）。helper 逐件填 sizer，您看摘录。

```cpp
// 0 值的归宿（qsplitter.cpp 第 686-698 行）：
int smartMinSize = pick(qSmartMinSize(s->widget));

// Make sure that we reset the collapsed state.
if (s->sizer == 0) {
    if (collapsible(s) && smartMinSize > 0) {
        s->collapsed = true;
    } else {
        s->sizer = smartMinSize;
    }
} else {
    if (s->sizer < smartMinSize)
        s->sizer = smartMinSize;
}
```

0 值时件可折叠就置 collapsed 收没，不可折叠抬回 hint，低于 hint 的值同样抬回。数组多给的值被循环忽略，给少了后来件兜默认 0 落进折叠分支（第 679-699 行）。函数文档点明整体尺寸不动，多退少补按相对权重分（第 1575-1594 行），您设 {230, 230, 240}，窗口够宽时大致照单收，缩到五百像素就按 23:23:24 重新分，绝对值不作数。sizes() 读的是 s->rect 的实占尺寸（第 1559-1573 行），setSizes 之后立刻读回来，值可能已被 doResize 重分，您别拿它当回声用。

### 折叠三态：Default 回落 childrenCollapsible，收没的件被挪到负坐标

咱们把 collapsible 字段翻出来看，两位宽，Default 值就是 2（qsplitter_p.h 第 27、34-35 行），setCollapsible 只往里写 0 或 1（qsplitter.cpp 第 1043 行），索引越界给一句 qWarning 就返回（第 1039-1042 行）。取值时看到 Default 就回落到 childrenCollapsible（第 660-667 行），后者私有初值真（qsplitter_p.h 第 56 行），要全局关折叠，调 setChildrenCollapsible(false)，出处（qsplitter.cpp 第 1010-1020 行）。

拖拽绕过最小尺寸的机关在 doMove，允许折叠时 ws 直接归 0，不再夹回 qSmartMinSize（第 776-783 行），接口文档也写明，用户能把设了 minimumSize 的件拖到 0，出处（第 1022-1032 行）。您要面板有底又拖不动，setMinimumWidth 与 setCollapsible(index, false) 得两样一起设。收没的实现笔者多看了一眼，它不调 hide，把件挪到 (-w-1, -h-1)，注释写明为了保住手柄可见（第 732-740 行）。手柄在，面板随时拖得回来，对象树里它也始终是可见状态。

### handleWidth 的热区补偿：视觉细与抓取宽解耦

默认宽度走 PM_SplitterWidth 样式度量，私有初值 -1 表示没设过（第 1613-1621 行，qsplitter_p.h 第 56 行），具体几像素随平台与样式走，源码不写死。手柄的 resizeEvent 里有一段补偿，handleMargin 拿 (5-宽)/2 算，宽不超过 3 时 margin 大于 0 进 tiny mode，置 WA_MouseNoMask 并撑开 contentsMargins，让抓取区外扩压到相邻件的地盘（第 203-228 行），属性文档写明，宽设成 0 或 1 时，抓取区会向外多占几像素（第 1609-1611 行）。您给触摸屏做界面，视觉上一根细线也留着 4 到 5 像素的热区（源码注释原话 at least 4 or 5 pixels，宽 0 得 4、宽 1 得 5），两件事互不牵扯。

绘制走 CE_Splitter，悬停与按下经 State_MouseOver 和 State_Sunken 传给样式（第 305-323 行），状态翻转在 event() 里做，HoverEnter 置真、HoverLeave 置假，出处（第 233-249 行）。悬停事件要有 WA_Hover 才会来，Fusion 的 polish 名单明确收了 QSplitterHandle，出处（qfusionstyle.cpp 第 2977-2989 行），别的样式不一定置，您做悬停高亮就在子类构造里自己 setAttribute(Qt::WA_Hover, true)，事件与状态位全都现成。

### opaqueResize 默认随样式，false 时走橡皮筋

私有 opaque 初值真，opaqueResizeSet 初值假，取值时转问样式 SH_Splitter_OpaqueResize，两级出处（qsplitter_p.h 第 55-56 行，qsplitter.cpp 第 1459-1475 行）。QCommonStyle 对该提示一律返回真（qcommonstyle.cpp 第 5393-5395 行），6.9.1 的样式目录里也没有谁改写它，常见平台默认都是拖动实时重排。您调 setOpaqueResize(false) 后，拖动期间只画一条 QRubberBand 线（第 1300-1326 行），松手才一次性落位，面板重排昂贵的大界面改用它更省心。

### saveState 连方向一起存，restoreState 只认魔数和版本

saveState 用 QDataStream 依次写魔数 0xff、版本、sizer 列表、childrenCollapsible、handleWidth、opaqueResize、orientation、opaqueResizeSet（第 1654-1677 行），存的远超尺寸一栏。restoreState 的校验只有魔数与版本两道（第 1709-1712 行），子件数量根本不看。数量对不上时的走向在 setSizes_helper，保存三件恢复两件，多余的值被循环忽略，保存两件恢复三件，后来件兜默认 0，可折叠就整个收没（第 679-699 行），函数照样返回真。源稿说数量不一致时静默失败，6.9.1 里查无此事，您做可选面板的恢复逻辑，返回值护不住，得自己核对 count。

嵌套分割器的恢复次序咱们自己排，内层恢复完再动外层。依据是外层分地盘时拿的是子件现时的 sizer 与 sizeHint，内层没就位，外层就拿旧值谈，落位后再被内层顶一下。Qt 本身没规定顺序，排错的代价也只是一个回合的闪跳，咱们顺手排对就是。

### childEvent 收编散落子件，setOrientation 全家跟着转

拿 QSplitter 当 parent 直接 new 出来的子件，childEvent 会自动收编追加到队尾（第 1262-1273 行），注释标明兼容用途，新代码还是走 addWidget。子件是 QLayout 时直接 qWarning 顶回，分割器不接待布局（第 1267-1268 行）。件被删时条目同步移除并 recalc（第 1280-1290 行）。方向切换在 setOrientation，尺寸策略转置、逐根手柄转方向连带换光标、recalc 重排（第 973-991 行，光标在第 106-113 行），restoreState 里 orientation 也原样写回（第 1726-1727 行），存好的状态跨方向恢复不怕错位。咱们顺带把尺寸聚合记一笔，sizeHint 顺轴求和、横轴取最大（第 1489-1506 行），minimumSizeHint 把手柄的建议尺寸也算进去（第 1513-1540 行），面板越加越多，窗口的最小建议宽度跟着水涨船高。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，全部行为在 6.9.1 源码核对。QSplitter 与 QSplitterHandle 同在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QSplitter](https://doc.qt.io/qt-6/qsplitter.html) -- 分割容器，setSizes 的权重语义与 saveState/restoreState 的定义处

[Qt 文档 · QSplitterHandle](https://doc.qt.io/qt-6/qsplitterhandle.html) -- 分割手柄，paintEvent 与鼠标事件的默认实现

[Qt 文档 · QSplitter::createHandle](https://doc.qt.io/qt-6/qsplitter.html#createHandle) -- 手柄工厂虚函数，自定义外观的官方入口

[Qt 文档 · QSplitter::opaqueResize](https://doc.qt.io/qt-6/qsplitter.html#opaqueResize-prop) -- 拖动是否实时重排的属性，默认值交给样式提示

[Qt 文档 · QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html) -- 伸展因子的存放地，setStretchFactor 的落点

---

分地盘的容器读穿，谈判规则全在 qGeomCalc 一张表里，41 篇递过来的话到这里对上了号。下一程收进一个抽屉里翻页，[3.43 QToolBox 进阶](43-qtoolbox)，标签列配折叠页的机制咱们接着看。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/42-qsplitter-advanced/，可执行文件 42-qsplitter-advanced）。三块彩色面板的最小宽度各不相同（main.cpp 第 76-78 行），setSizes 给了 230、230、240 的初值（第 81 行），您可以拖右边的蓝面板试试，最小宽度 80 挡不住它整个收没，折叠默认开着。防滑点的半径、间距、数量在 custom_handle.cpp 第 50-52 行，改三个数换一版手感。想看热区补偿，给 CustomSplitter 补一句 setHandleWidth(1)，视觉上近乎消失，照样拖得动。

完成标准照旧。handle(1) 在哪两件之间，您说得清 0 号手柄去了哪。拖到边上的干脆吸附从哪来，您指得出 Threshold 在哪一行。setStretchFactor(0, 1) 配 (1, 3) 实际怎么分，您按 getWidgetSize 的乘法推得出来。三件的字节数组恢复进两件的分割器会发生什么，您答得出多余值的归宿。
