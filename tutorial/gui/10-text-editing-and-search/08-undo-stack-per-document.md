---
title: "给每份文档分配独立的撤销历史"
description: "咱们给多标签编辑器的每份文档配一个 QUndoStack，用 QUndoGroup 让一条撤销命令跟着当前标签页走，并把每份文档的历史数打印出来核对。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 给每份文档分配独立的撤销历史

编辑器开了两个标签页，用户在第一章里按了撤销，退回去的却是第二章里的一段话。这样的错位您恐怕也见过，毛病其实出在所有文档共用了一条撤销路径上。撤销该是每份文档自己的历史，切换标签页的时候，撤销和重做也得跟着换到当前文档的栈上。这一篇咱们就把这件事做出来：每份文档一个 `QUndoStack`，再拿 `QUndoGroup` 把当前标签页接进了同一条撤销命令，末了把每份文档的历史数也打印出来核对。您在[从插入点到跨段选区](/gui/10-text-editing-and-search/02-textcursor-and-document)里用过 `QTextCursor` 改文档，工程怎么建也熟了，咱们就从这里起步。您读完这一篇，`editor-demo` 工程里就有两个标签页和两个互不干扰的撤销栈了，菜单上的撤销永远作用于用户正看着的文档。

## QTextEdit 自带的撤销，本来就是按文档分开的

动笔之前咱们该知道一件事：`QTextEdit` 自带的撤销已经是按文档分开的了。它的历史记在 `QTextDocument` 里，两份文档就是两条互不相干的历史。咱们拿两个没有父子的 `QTextEdit` 做个对照实验，往两边各插了几个字，再只撤销其中的一份，看步数怎么变：

```cpp
QTextEdit builtin_a;
QTextEdit builtin_b;
builtin_a.textCursor().insertText(QStringLiteral("甲乙丙"));
builtin_a.textCursor().insertText(QStringLiteral("丁戊"));
builtin_b.textCursor().insertText(QStringLiteral("子丑寅"));
fprintf(stderr, "builtin steps: doc A = %d, doc B = %d\n",
        builtin_a.document()->availableUndoSteps(),
        builtin_b.document()->availableUndoSteps());
builtin_b.document()->undo();
fprintf(stderr, "after undo on doc B: doc A steps = %d, doc B steps = %d\n",
        builtin_a.document()->availableUndoSteps(),
        builtin_b.document()->availableUndoSteps());
```

咱们跑出来的结果是这样的：

```text
builtin steps: doc A = 1, doc B = 1
after undo on doc B: doc A steps = 1, doc B steps = 0
```

两处值得您多看一眼。文档甲里插了两次字，步数却停在了 1，历史其实没有丢，是 `QTextDocument` 有自己的合并办法：同一文本块里的连续插入，官方文档写明了算作一次撤销操作。撤销也只动了文档乙，甲的步数纹丝没动。所以如果您的编辑器只需要“撤销刚才打的字”，文档自带的这一套其实够用了。

## 要命令级的撤销，就一份文档一个 QUndoStack

可是命令名要能在菜单上显示的、几处修改要合成一步的、历史要摆给用户看的，文档自带的撤销就管不了这些了，咱们得请 `QUndoStack` 出场。咱们的思路是把每处修改包成一个命令对象，一份文档配上了一个栈。咱们给插入文字写了个 `InsertTextCommand`，重做的时候插入文字，撤销的时候删掉同一段：

```cpp
void InsertTextCommand::undo()
{
    if (document_.isNull())
        return;
    QTextCursor cursor(document_.data());
    cursor.setPosition(position_);
    cursor.setPosition(position_ + text_.size(), QTextCursor::KeepAnchor);
    cursor.removeSelectedText();
}

void InsertTextCommand::redo()
{
    if (document_.isNull())
        return;
    QTextCursor cursor(document_.data());
    cursor.setPosition(position_);
    cursor.insertText(text_);
}
```

命令的文字也有一处要交代：菜单和 `QUndoView` 显示的是 `text()` 给的文字，咱们在构造里就用 `setText()` 上好：

```cpp
InsertTextCommand::InsertTextCommand(QTextDocument* document, int position,
                                     const QString& text, QUndoCommand* parent)
    : QUndoCommand(parent), document_(document), position_(position), text_(text)
{
    // 命令的文字是给菜单和 QUndoView 看的，在构造里上好
    setText(QStringLiteral("插入“%1”").arg(text));
}
```

两个标签页的初始文字都是空的，所以输出里的 `tab0 text` 与 `tab1 text` 那两行，装的正是咱们这些命令插进去的文字。

命令推进栈里的动作用的是 `push`，栈会替咱们调用它的 `redo()`，所以推进去的那一刻修改就生效了。文档指针咱们用的是 `QPointer`，标签页被关掉之后命令里留下的只是空指针，撤销的时候判一下空，空的就跳过去了，是不会踩着悬空指针崩掉的。文档自己的撤销，这时反而成了干扰：咱们用 `document()->setUndoRedoEnabled(false)` 把它关掉。开着不管的话，同一次插入就会被记进两套历史里了，用户按一次撤销退了半步，再按一次又退了半步，界面上看到的和栈里记的对不上，这类症状排查起来是很费神的。

## QUndoGroup 把当前标签页接到菜单上

一条撤销命令要服务两份文档的活，`QUndoGroup` 干的就是它：咱们把每个栈都 `addStack` 进组，切标签页的时候把当前的栈 `setActiveStack` 进去，组的 `undo()` 和 `redo()` 就转交给当前的栈，`undoText` 报的也是当前栈顶命令的名字。菜单上的撤销动作，接组的信号就够了，[共用命令](/gui/08-window-commands-dialogs/02-qaction-shared-commands)那篇的做法原样适用：

```cpp
void EditorWindow::switchDocument(int index)
{
    if (index >= 0 && index < stacks_.size())
        undo_group_->setActiveStack(stacks_.at(index));
}
```

这里有一处笔者是调试时才发现的：`addStack` 并不会让加进去的栈自动成为当前栈，组的当前栈在没人调用 `setActiveStack` 之前是空的。而构造窗口的时候，第一个标签页的 `currentChanged` 信号早就放完了，`setCurrentIndex(0)` 因为本来就是 0 也不再发信号了，咱们的切换槽函数从头到尾没跑过。后果是菜单上的撤销一直是灰的，组的 `undo()` 调了也不动，而且没有任何报错。所以构造的末尾要自己补一句 `switchDocument(tabs_->currentIndex())`，把第一份文档的栈激活了。

> 配图待制作：咱们视角下的双标签页与两个撤销栈的对应关系图，组的撤销命令指向当前激活的栈（对照：所有标签页共用一条撤销路径时的错位示意）

## 编译运行，把每份文档的历史数打印出来

验证程序往第一章里插了两段、第二章里插了一段，把两个栈的位置打印出来，咱们切到第二章之后再撤销一次，看动的究竟是哪个栈。笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译，offscreen 平台跑出来的输出如下：

```text
builtin steps: doc A = 1, doc B = 1
after undo on doc B: doc A steps = 1, doc B steps = 0
before undo: tab0 index = 2, tab1 index = 1
active stack is tab0: 1
group canUndo = 1, undoText = 插入“古人学问无遗力，”
after undo on tab1: tab0 index = 2, tab1 index = 0
tab0 text = 冬夜读书示子聿。古人学问无遗力，
tab1 text = []
```

咱们从上往下读。前两行是文档自带撤销的对照，乙撤了甲没事。中间三行是栈的状态：第一章的栈走到了 2，第二章走到了 1，激活的是第一章，组的 `undoText` 报的正是第一章栈顶命令的名字。切换之后组的撤销落在了第二章上，它的栈从 1 退到 0，第一章的文字一个字没少，第二章退成了空的。`index` 是栈当前走到的位置，`count` 是栈里命令的总数，退了步的栈两者会不一样，您打印核对时拿 `index` 对步数更直观。多份文档要放进别的容器里，比如咱们把它开成独立窗口或搬进 `QMdiArea` 里去，栈与组的这套分工也是不变的，[标签页、独立窗口还是 MDI 子窗口](/gui/09-documents-and-files/11-tabs-windows-or-mdi)那篇讲了怎么挑容器。把连续的一串修改合成一步，咱们放在下一篇里用 `QUndoCommand::mergeWith` 来做。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 qundostack.cpp、qundogroup.cpp 源码与 [Qt 文档 · QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QUndoStack](https://doc.qt.io/qt-6/qundostack.html)：`push`、`index` 与 `setActiveStack` 的行为。
- [Qt 文档 · QUndoGroup](https://doc.qt.io/qt-6/qundogroup.html)：把多个栈汇成一条命令入口。
