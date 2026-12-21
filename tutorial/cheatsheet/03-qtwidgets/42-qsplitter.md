---
title: "QSplitter 速查"
description: "QSplitter 怎么创建和嵌套、怎么设尺寸和折叠、怎么把分割比例存进 QSettings，笔者按用法逐个讲。"
classes:
  - QSplitter
  - QSplitterHandle
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSplitter 速查

QSplitter 是画分割线的容器，用户拽着手柄就能重新分配各块的地盘。笔者在本页按用法把它的 API 讲一遍，依次是创建和嵌套、尺寸的分配、折叠的控制、外观的调整，还有状态的保存和恢复。它的表现为什么会这样，笔者都放在手册页里，本页您只看怎么用。

## 创建，方向定了排法

构造的时候您传入方向，您再把子件一个个加进去，头文件的话就一个 `<QSplitter>`：

```cpp
#include <QSplitter>

auto *splitter = new QSplitter(Qt::Horizontal, this);
splitter->addWidget(new QTreeWidget);   // 索引 0
splitter->addWidget(new QTextEdit);     // 索引 1
```

您传 `Qt::Horizontal` 它就从左到右排，您传 `Qt::Vertical` 它就从上到下排。`insertWidget(index, widget)` 能在指定的位置插入，`widget(index)` 和 `indexOf(widget)` 是负责查找的。您想要三区布局，就把一个垂直的分割器当子件放进水平的里头，嵌套就成立了。

## setSizes 和 sizes，程序化控制各块大小

您想在窗口初始化的时候摆好各块的宽度，就请您用 `setSizes` 给一个整数列表，第 N 个值对应的是索引 N 的子件：

```cpp
splitter->setSizes({200, 700});         // 给的是相对权重
QList<int> cur = splitter->sizes();     // 读回实占的像素
```

列表的长度不必等于子件数，多给的值被忽略，给少的兜默认。零值会把允许折叠的块直接收没了，这是收起面板的合法写法。`sizes()` 读回的是实占的像素，您设完立刻读的话，值可能已经被重新分配过了。

## setStretchFactor，窗口缩放时的伸缩比例

`setSizes` 给您定的是初始的值，窗口拉宽了之后怎么分，归伸展因子管的：

```cpp
splitter->setStretchFactor(0, 1);
splitter->setStretchFactor(1, 3);
```

它把因子写进子件的 sizePolicy，实际的伸展是初始尺寸乘上因子，所以 1 配 3 分出来的不是干净的三比一。所以您要设就每块都设，只给一边设的话，另一块就失去跟着窗口伸缩的资格了。

## setCollapsible，禁止面板被拖到零

默认的话每块都能被拖到零，您不给关键的面板关掉折叠，用户一拖它就没了：

```cpp
splitter->setCollapsible(0, false);      // 只关索引 0 的
splitter->setChildrenCollapsible(false); // 或全体一起关
```

关了折叠面板仍然能被压得很窄，想给它一个看得见的下限，您再补一句 `setMinimumWidth(120)`，两句是要一起写的。

## setHandleWidth 和 setOpaqueResize，手柄的外观和手感

手柄细得不好抓的时候，您把它加宽：

```cpp
splitter->setHandleWidth(6);
splitter->setOpaqueResize(false);       // 拖动时只画一条橡皮筋线
```

`setHandleWidth` 定的是手柄的宽度，宽度小的时候抓取区会向外多占几像素，细线也是照样好抓的。`setOpaqueResize(false)` 让拖动期间的面板不跟着重排，松手了才落位，面板重排昂贵的大界面用它更顺。您想换手柄的外观，您就得子类化 QSplitter 去重写 `createHandle()`。

## saveState 和 restoreState，把分割比例存下来

用户调好的比例跨会话要记着，您把字节数组存进 QSettings，启动的时候再恢复：

```cpp
QSettings settings("MyCompany", "MyApp");
settings.setValue("splitter/outer", splitter->saveState());
splitter->restoreState(settings.value("splitter/outer").toByteArray());
```

保存的不止尺寸，方向和手柄的宽度都在数组里。恢复的调用要放在所有子件 `addWidget` 之后，嵌套的分割器一层存一个键。函数返回真不代表数量也对上了，可选面板的场景您自己核对子件数。

## 另见

- [手册：QSplitter](/beginner/03-qtwidgets/42-qsplitter)，吸附、权重分配和恢复校验的机制。
- [文档：QSplitter（Qt 6）](https://doc.qt.io/qt-6/qsplitter.html)，[QSplitterHandle](https://doc.qt.io/qt-6/qsplitterhandle.html)。
