---
title: "QSplitter：分割线、尺寸分配和状态保存"
description: "手柄为什么比子件少一根，拖到边上面板为什么会整个收没，setSizes 和 setStretchFactor 的值各自落在哪，restoreState 都存了些什么、恢复的时候认什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QSplitter
  - QSplitterHandle
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSplitter：分割线、尺寸分配和状态保存

QSplitter 是画分割线的容器，您往里面放两三个子件，它就在子件之间摆上可拖动的手柄，用户拽动手柄的时候，各块的地盘就跟着变。栅格布局管的是死的对齐，它管的是用户能改活的分栏，代码编辑器左侧的文件树加上右侧的编辑区，用的就是它。

创建它的时候您只要选好方向，您再把子件一个个放进去：

```cpp
auto *splitter = new QSplitter(Qt::Horizontal, this);
splitter->addWidget(new QTreeWidget);   // 左侧文件树
splitter->addWidget(new QTextEdit);     // 右侧编辑区
setCentralWidget(splitter);
```

方向决定了子件的排法，您传 `Qt::Horizontal` 它就从左到右排，您传 `Qt::Vertical` 它就从上到下排。您想要 IDE 的三区布局，就把一个垂直的分割器当成普通子件放进水平的里头，嵌套就成立了。

## 手柄比子件少一根，handle(index) 取的是左边那根

您调 `handle(1)` 想拿最左边的手柄的时候，拿到手的其实是文件树和编辑区之间的一根，0 号手柄是拿不到也看不见的。手柄和子件是一一配对的，每个子件的身边都带一根，`handle(index)` 返回的是 index 号子件左边或上边的一根，接口文档把配对的规则写得很直白（`qsplitter.cpp:1203–1213`）。0 号子件的左边没有别的子件，它的手柄就藏了起来，重排可见性的时候 `recalc` 用 `setHidden(first || widgetHidden)` 落实（`qsplitter.cpp:368–378`）。

所以可见手柄的数目是子件数减一，子件的数目却一根不少，咱们用 `indexOf` 查的时候它认件也认手柄（`qsplitter.cpp:1180–1188`）。您想换掉手柄的外观，您就得子类化 QSplitter 去重写 `createHandle()`，工厂的本体只有一行 `new QSplitterHandle(d->orient, this)`（`qsplitter.cpp:1197–1201`）。

## 拖到边上面板整个收没，吸附是 40 像素定的

您把手柄往窗口边上甩的时候，面板在中途是不停留的，要么就停在了最小的尺寸，要么干脆整个收没了。这个干脆的手感来自 `adjustPos` 里的吸附判定，阈值 `Threshold` 是定在 40 的（`qsplitter.cpp:631`），拖出的位移过了剩余宽度的一半，又越过了 40 像素和剩余宽度里小的那个，位置就整段地跳到折叠边界（`qsplitter.cpp:642–652`）。

收没的实现咱们多看一眼，它把子件挪到了 `(-w-1, -h-1)` 的负坐标上（`qsplitter.cpp:726–740`），`hide()` 是没有调的，注释写明这样做是为了保住手柄可见。手柄还在原来的地方，面板是随时拖得回来的，对象树里它也一直是可见的状态。拖动的整条链是按下记偏移、移动落位、松手收尾（`qsplitter.cpp:272–280`、`qsplitter.cpp:254–267`、`qsplitter.cpp:285–300`），末尾发出的 `splitterMoved(pos, index)` 带的是吸附调整之后的坐标（`qsplitter.cpp:1423`），您拿它同步状态栏没问题，当鼠标的原始位置用就会差一截。

## setCollapsible(false) 之后，最小宽度还得您自己设

您写了 `setCollapsible(0, false)`，用户还是能把您的文件树拖到只剩一条缝，只是零是拖不到的。折叠的开关有两层，一个是每个子件自己的 `collapsible` 字段，一个是全体共用的 `childrenCollapsible`，单独设置的值落在子件的字段里（`qsplitter.cpp:1035–1044`），没设置的就回落到全体开关（`qsplitter.cpp:660–667`），后者的出厂值是允许折叠（`qsplitter.cpp:1010–1014`）。

真正的机关在拖拽的路上，允许折叠的时候宽度直接归零，最小尺寸的夹子就不参与了（`qsplitter.cpp:772–787`）。所以您要面板既拖不到零又不缩得没法看，下面的两句您要一起写：

```cpp
treeWidget->setMinimumWidth(120);       // 拖动时被夹住的下限
splitter->setCollapsible(0, false);     // 拖不到零
```

您想全体一起关掉折叠的话，一句 `setChildrenCollapsible(false)` 就够用了，逐个子件设置的值就不用再写了。

## setStretchFactor(0, 1) 配 (1, 3)，分出来的远不止一比三

您设了 1 和 3 的伸展因子之后，窗口拉宽了，左右分出来的却不是干净的三比一。`setStretchFactor` 做的只是把因子写进子件的 sizePolicy（`qsplitter.cpp:1750–1761`），真正的分配在窗口重排的时候进行，各块的实际伸展是初始尺寸乘上因子得到的，源码注释的原话是 effective stretch（`qsplitter.cpp:1737–1743`）。初始的尺寸也压在了秤上，因子 1 和 3 是分不出干净的三比一的。

还有个总开关值得咱们留意，只要没有任何子件设过自己的伸展因子，全员就按当前尺寸的权重分剩余的空间（`qsplitter.cpp:457–465`）。一旦有人设了，只有设了的块保有伸展的资格，没设的块夹在最小和最大的尺寸之间（`qsplitter.cpp:492–503`）。您只给一边设了因子，另一边就失去了跟着窗口伸缩的资格，这多半和您想的相反，所以您要设就两边都设。

## setSizes 给的是权重，0 值把面板直接收没

窗口还没显示出来的时候您调 `setSizes({200, 700})`，之后读回来的数和您给的并不相等。`setSizes` 传下去的值走的是权重的语义，整体的尺寸是不作数的，多退少补就按相对的比例分（`qsplitter.cpp:1596–1600`）。列表的长度也不必等于子件数，多给的值被循环忽略，给少了的后来的块兜默认零（`qsplitter.cpp:675–685`）。

零值有个专门的去处，块要是允许折叠就整个收没了，不允许折叠才抬回到它的最小建议尺寸（`qsplitter.cpp:686–698`）。所以您想收起一块，`setSizes({0, 800})` 是合法的写法，前提是您没有关掉它的折叠。`sizes()` 读回来的是实占的像素（`qsplitter.cpp:1559–1573`），您设完立刻读的话，值可能已经被重新分配过了，它不是您刚才给的回声。

## restoreState 只认魔数和版本，子件数量它不看

用户调好的分割比例要跨会话记下来，您把 `saveState()` 的字节数组存进 QSettings，启动的时候再喂给 `restoreState()`。保存的不止尺寸一栏，方向、手柄的宽度、折叠的开关全都进了数组（`qsplitter.cpp:1654–1677`），恢复的时候连方向也一起写回去（`qsplitter.cpp:1726–1727`）。

校验其实只有两道，魔数不对或者版本太新的时候，函数是返回假的（`qsplitter.cpp:1696–1712`）。子件的数量它是不核对的，保存三块的字节数组恢复进两块的分割器，多余的值被循环忽略，保存的是两块、恢复的是三块，后来的块兜默认零，可折叠的话就整个收没，函数照样是返回真的（`qsplitter.cpp:675–699`）。您做可选面板的恢复逻辑，返回值是护不住您的，子件的数量您要自己核对一遍。恢复的调用要放在所有子件 `addWidget` 之后，顺序对了索引才对得上。嵌套的分割器每层各存一个键，外层的数组里没有内层的比例，`"splitter/outer"`、`"splitter/inner"` 这样的键名一层一个，漏了哪层哪层就回到出厂的样子。

## 跑一跑配套的工程

您构建入门示例之后，看到的是 IDE 的三区布局，外层的水平分割器管文件树和右侧，内层的垂直分割器管编辑区和输出面板，工具栏上放着重置布局和打印 `sizes()` 的两个按钮。

```bash
cmake -S src/examples/beginner/03-qtwidgets/42-qsplitter-beginner -B build/42-qsplitter-beginner
cmake --build build/42-qsplitter-beginner
./build/42-qsplitter-beginner/42-qsplitter-beginner
```

您启动它，左边摆的是项目文件树，右边被分成了上面的编辑区和下面的输出面板，初始的日志写在输出面板里。您拖动手柄把编辑区压矮了，您点一下“打印当前 sizes()”的按钮，两组实占的像素值出现在输出面板里，您机器上打出来是几就是几。您拖文件树的手柄往左甩，面板是收不到零的，那里的下限是 120 像素的最小宽度。您关掉窗口再启动，分割比例回到了您上次离开时的样子，状态是存在 QSettings 里的。

笔者在进阶示例里给分割器换成了自绘的手柄，手柄上带上了防滑点，三个面板的彩色和最小宽度各不相同：

```bash
cmake -S src/examples/advanced/03-qtwidgets/42-qsplitter-advanced -B build/42-qsplitter-advanced
cmake --build build/42-qsplitter-advanced
./build/42-qsplitter-advanced/42-qsplitter-advanced
```

您拖右边的面板往边上甩，试试吸附的干脆手感，再把窗口拉宽了，看看各块跟着伸缩的比例。

## 另见

- [速查：QSplitter](/cheatsheet/03-qtwidgets/42-qsplitter)，创建、尺寸、折叠和状态保存的速查卡。
- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，对齐归它管、拖动归分割器管的分工。
- [教程：让用户调整两栏比例，重新打开时恢复 QSplitter 的分隔位置](/gui/05-stretchable-window/07-splitter-position-restored)，状态保存的完整做法。
- [教程：把窗口拖到另一块屏幕：高分屏、缩放比例与可用区域](/gui/05-stretchable-window/10-high-dpi-and-available-geometry)，跨屏时的尺寸话题。
- [文档：QSplitter（Qt 6）](https://doc.qt.io/qt-6/qsplitter.html)，[QSplitterHandle](https://doc.qt.io/qt-6/qsplitterhandle.html)，[QSettings](https://doc.qt.io/qt-6/qsettings.html)。
