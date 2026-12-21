---
title: "QUndoView：撤销历史面板与时间线跳转"
description: "QUndoView 怎么把 QUndoStack 的历史摆成列表，第 0 行的空标签、点一行跳转、保存点图标和 setGroup 多栈切换，行为对照 Qt 6.9.1 源码。"
classes:
  - QUndoView
  - QUndoStack
  - QUndoGroup
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QUndoView：撤销历史面板与时间线跳转

QUndoView 是给 QUndoStack 配的历史面板，您把它和栈绑在一起，栈里的每条命令就在列表里各占一行。撤销的活它自己不做，真正干活的是 QUndoStack 和 QUndoCommand，多个栈要并成一组看的时候中间还隔着一个 QUndoGroup，本页咱们把面板这一侧的几处机制走一遍。

创建它您只要一两行，构造函数咱们直接把栈传给它（`qundoview.h:29–32`）：

```cpp
#include <QUndoView>

auto *stack = new QUndoStack(this);
auto *view = new QUndoView(stack, this);
view->setCleanIcon(style()->standardIcon(QStyle::SP_DialogSaveButton));
view->setEmptyLabel(“(无操作)”);
```

## 列表比栈多一行，第 0 行是空标签

您把视图绑到栈上还没做过任何操作，列表里就已经有一行了，写的是 `<empty>`。这行装的东西与命令无关，QUndoModel 的 `rowCount()` 返回的是 `count() + 1`（`qundoview.cpp:161`），多出来的就是第 0 行。文字的分配在 `data()` 里，第 0 行给的是空标签，第 N 行给的是栈里第 N 条命令的文字（`qundoview.cpp:180–184`）：

```cpp
    if (role == Qt::DisplayRole) {
        if (index.row() == 0)
            return m_emty_label;
        return m_stack->text(index.row() - 1);
    }
```

空标签的出厂值是 `tr("<empty>")`（`qundoview.cpp:63`），您用 `setEmptyLabel()` 换成自己的话就行。源码里的该成员变量拼作 `m_emty_label`，empty 少了一个字母（`qundoview.cpp:52`），这是 Qt 原样的笔误，咱们照读不改。

所以列表里每行显示的文字，来自命令的 `QUndoCommand::text()`，也就是您在命令构造函数里 `setText()` 写进去的那句。您忘了给命令设文字，列表里就会出现看不懂的空行，用户看着不知道那一步做了什么。

这一侧还有一处和别的视图不一样的地方，QUndoView 自己的信号一个都没有。头文件 `qundoview.h` 咱们数过了，只有短短的 59 行，里面的 Q_SIGNALS 段一个都没有，界面的每次动静都从 QUndoStack 一侧发。栈的每次变动都会发出信号，模型听到后把整表的显示重建一遍，再把选中行设回栈当前的 index（`qundoview.cpp:105–110`）。

## 点列表里的一行，文档就跳到那一步

您在历史列表中间随便点一行，编辑器的内容直接落到那个时刻，这不需要您写任何代码。走的路是这样的：视图的选中模型是 `QUndoViewPrivate::init()` 自建的，建好之后就直接装给了视图（`qundoview.cpp:257–260`）。您点了一行之后，模型的 `setStackCurrentIndex()` 把行号喂给栈（`qundoview.cpp:112–123`）：

```cpp
void QUndoModel::setStackCurrentIndex(const QModelIndex &index)
{
    if (m_stack == nullptr)
        return;

    if (index == selectedIndex())
        return;

    if (index.column() != 0)
        return;

    m_stack->setIndex(index.row());
}
```

`QUndoStack::setIndex()` 拿到的行号是目标位置，目标的位置比当前靠后的时候，它就一路把 `redo()` 调了下去，跳过的命令就被挨个重放了，靠前的时候就换成 `undo()` 一路回退（`qundostack.cpp:838–876`）。中间的状态虽然每个都被经过了一遍，用户看到的是一步到位。这也意味着您写的 `undo()` 和 `redo()` 必须写对，跳转的时候它们会被成批调用，哪一条的状态管得马虎，所以跳一次就能露出来一次。

您要在跳转前后刷预览、更新状态栏，连 QUndoStack 的 `indexChanged` 就够了，不必去拦视图的点击，那是面板内部的事。

## cleanIcon 只认一行，push 会把保存点冲掉

编辑器类应用都要回答文档存过没有的问题。QUndoStack 用的是 cleanIndex 属性，您保存之后调 `setClean()`，它把当前的 index 记成保存点（`qundostack.cpp:639–644`）。面板这边的入口是 `setCleanIcon()`，它把图标交给了模型（`qundoview.cpp:423–428`），`data()` 的 DecorationRole 只给行号等于 cleanIndex 的行返回图标，您没设过图标的话就什么都不显示。您再存一次，保存点挪走了，旧的保存点图标就没了，列表里永远只标最后一次保存的位置。

更要紧的是 `push()` 的脾气。命令一进来它就调了 `redo()`，没有只存不执行的用法（`qundostack.cpp:567–571`）。接着它把当前 index 之上的命令全部删掉，被删的命令里含着保存点的话，cleanIndex 就被置成了 -1（`qundostack.cpp:583–586`）。您撤销了三步再输入新内容，三步的重做历史当场就销毁了，保存点也一并没了，文档从此一直带着已修改的标记，除非您再存一次。窗口标题上要显示修改标记的话，标题里的 `[*]` 占位符不能省，标记才有落脚的地方。

## setStack 和 setGroup，后设的一方接管

单文档的例子您照开头那段绑一个栈就完了。多文档的时候每个文档都有自己的栈，咱们的做法是把它们全部交给一只 QUndoGroup，面板这边咱们改用 `setGroup()` 来绑组。组里活跃的栈一换，组的 `activeStackChanged` 信号接在模型的 `setStack()` 上，面板自动转照新的栈（`qundoview.cpp:353–374`），您什么都不用管。

两种模式是互斥的，`setStack()` 的第一件事是把组清成空（`qundoview.cpp:333–340`），反过来您设了栈又设组，组的连接也会覆盖掉。后调的一方赢，您记得别两头都写就行。

## 跑一跑配套的工程

您启动的是一只带历史面板的文本编辑器，左边的编辑区是只读的，配了一排操作按钮，右边是操作历史的面板，顶部工具栏里放了撤销和重做。

```bash
cmake -S src/examples/beginner/03-qtwidgets/54-qundoview-beginner -B build/54-qundoview-beginner
cmake --build build/54-qundoview-beginner
./build/54-qundoview-beginner/54-qundoview-beginner
```

跑起来的是 GUI 窗口，终端里看不到它的输出，您在窗口里操作会看到这些：

- 点几次“插入示例文本”和“追加一行”，历史面板逐行增加，每行写的是命令里 `setText()` 的那句，第 0 行始终是“(无操作)”。
- 您点历史列表中间的任意一行，左边的文本就直接跳到那个时刻。您再点另一行，内容跟着跳。
- 您点“保存”，当前行的前面就多出了保存图标。您再点一次编辑按钮，保存图标就没了，右下角的状态标签回到未保存。
- 工具栏的撤销按钮把选中行往上挪一格，重做按钮又把它挪回原来的位置，面板和文档始终是同步的。

## 另见

- [速查：QUndoView](/cheatsheet/03-qtwidgets/54-qundoview)，绑定栈、空标签、保存点图标和多栈切换的速查卡。
- [手册：QListView](/beginner/03-qtwidgets/47-qlistview)，QUndoView 底下就是它，列表视图的用法。
- [手册：模型视图架构](/beginner/03-qtwidgets/03-model-view)，模型、视图和选中模型怎么分工。
- [手册：QMainWindow](/beginner/03-qtwidgets/55-qmainwindow)，历史面板停靠的壳子。
- [教程：给每份文档分配独立的撤销历史](/gui/10-text-editing-and-search/08-undo-stack-per-document)，QUndoGroup 管多只栈。
- [教程：把一次连续拖动合成一步撤销，用 QUndoView 检查结果](/gui/10-text-editing-and-search/09-merge-drag-into-one-undo)，id 和 mergeWith 的用法。
- [文档：QUndoView（Qt 6）](https://doc.qt.io/qt-6/qundoview.html)，[QUndoStack](https://doc.qt.io/qt-6/qundostack.html)，[QUndoCommand](https://doc.qt.io/qt-6/qundocommand.html)，[QUndoGroup](https://doc.qt.io/qt-6/qundogroup.html)。
