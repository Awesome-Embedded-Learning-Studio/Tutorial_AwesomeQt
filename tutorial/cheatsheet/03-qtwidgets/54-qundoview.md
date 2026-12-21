---
title: "QUndoView 速查"
description: "QUndoView 怎么绑栈、怎么换空标签、怎么标保存点、怎么照一组多栈显示，笔者按用法逐个讲。"
classes:
  - QUndoView
  - QUndoStack
  - QUndoGroup
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QUndoView 速查

QUndoView 是 QUndoStack 的历史面板，栈里的每条命令在列表里各占一行，用户点了哪一行，文档就跟着回到了哪一步。笔者在本页按用法把它的 API 讲一遍，行为和机制的细节您去手册页里看。

## 创建和绑定栈

构造函数咱们直接把栈传给它，绑完之后栈里已有的命令立刻就出现在列表里：

```cpp
#include <QUndoView>

auto *stack = new QUndoStack(this);
auto *view = new QUndoView(stack, this);
// 或者分两步：
// auto *view = new QUndoView(this);
// view->setStack(stack);
```

`stack()` 读回绑着的栈。列表的选中模型是视图自己建的，您不用另外配。

## 空标签：setEmptyLabel

第 0 行的位子留给的是空标签，出厂的文字是 `<empty>`。您给它换成看得懂的话：

```cpp
view->setEmptyLabel(“(无操作)”);
```

列表里各命令行的文字来自 `QUndoCommand::setText()`，所以描述文本您要在命令的构造函数里写好，忘了设的话该行就是空的。

## 保存点图标：setCleanIcon

文档保存之后您在栈上调 `setClean()`，面板就会在保存点所在行的前面画出图标：

```cpp
view->setCleanIcon(style()->standardIcon(QStyle::SP_DialogSaveButton));
// 保存完成后：
stack->setClean();
```

列表里只标最后一次保存的位置，您再存一次，图标就挪到新的保存点。您不设图标的话，面板上就看不到任何保存点的标记。

## 一组多栈：setGroup

您做多文档的时候每份文档都有自己的 QUndoStack，咱们的做法是把它们全交给一只 QUndoGroup，面板改用绑组的写法。活跃的文档一换，面板就自动跟着换了栈：

```cpp
auto *group = new QUndoGroup(this);
auto *docStack = new QUndoStack(group);
view->setGroup(group);
```

`setStack()` 和 `setGroup()` 是互斥的，您两头都调的话后调的一方接管面板。`group()` 读回绑着的组。

## 常用函数速览

| 函数 | 干什么 |
| --- | --- |
| `setStack(QUndoStack *)` | 绑定单只栈 |
| `setGroup(QUndoGroup *)` | 绑定一组栈，跟着活跃栈走 |
| `setEmptyLabel(const QString &)` | 换第 0 行的空标签文字 |
| `setCleanIcon(const QIcon &)` | 在保存点所在行画图标 |
| `stack()` / `group()` | 读回绑着的栈或组 |

## 另见

- [手册：QUndoView](/beginner/03-qtwidgets/54-qundoview)，第 0 行空标签、点行跳转和保存点被 push 冲掉的机制。
- [文档：QUndoView（Qt 6）](https://doc.qt.io/qt-6/qundoview.html)，[QUndoStack](https://doc.qt.io/qt-6/qundostack.html)，[QUndoGroup](https://doc.qt.io/qt-6/qundogroup.html)。
