---
title: "把一次连续拖动合成一步撤销，用 QUndoView 检查结果"
description: "咱们给拖动命令写上 id 与 mergeWith，把一次拖动里的几十次挪动合成一步撤销，再用 QUndoView 把栈里的命令摆出来核对。"
current_status:
  title: 教材已成稿
  detail: 第 10 章 · 第 9 节
  variant: published
---

# 把一次连续拖动合成一步撤销，用 QUndoView 检查结果

咱们把一次拖动录下来看过：手还在画板上走着，`mouseMoveEvent` 一步接一步地来，每来一步就压进了一条“挪了 2 像素”的命令。松手之后按了撤销，照片就一格一格地往回爬，爬了十几次才回到原位，但是用户眼里明明只有一次拖动，撤销却记成了十几步。好在 `QUndoCommand` 给咱们留了合并的路子：给命令报上了 `id`，写好了 `mergeWith`，连续的挪动就能并成一步。这一篇咱们把拖动命令改成会合并的，一次拖动在栈里就只占一个位置了，又拿 `QUndoView` 把栈摆了出来，咱们好亲眼核对。您看过[给每份文档分配独立的撤销历史](/gui/10-text-editing-and-search/08-undo-stack-per-document)里栈与组的分工，`push` 的脾气也认识了，咱们从这里接着往前走。您把实验跑完一遍，工程里的一次拖动就是一步撤销了，栈里有什么也看得见了。

## 会认亲的命令：id 与 mergeWith

合并是 `push` 的时候发生的。咱们把 Qt 6.9.1 的 qundostack.cpp 翻出来看过，`push` 会执行新命令的 `redo()`，然后看栈顶的命令：它的 `id()` 不是 -1、跟新命令的 `id()` 相等，而且当前位置也不在干净状态上，三个条件都满足了，就调栈顶的 `mergeWith`，栈顶接受了，新命令就被丢弃了，栈里也就没有多出位置了。`id()` 默认返回的是 -1，所以普通命令永远不会合并，要不要合并是咱们自己选进来的。咱们给拖动写个 `MoveCommand`，照片从起点被挪到了终点，重做与撤销就是两个方向的搬运了：

```cpp
int MoveCommand::id() const
{
    return 2;
}

bool MoveCommand::mergeWith(const QUndoCommand* other)
{
    if (other->id() != id())
        return false;
    auto* move = static_cast<const MoveCommand*>(other);
    if (move->board_ != board_)
        return false;
    // 连续的挪动合成一步：起点不变，终点改成最新位置
    to_ = move->to_;
    setText(QStringLiteral("移动照片 (%1, %2) → (%3, %4)")
                .arg(from_.x()).arg(from_.y()).arg(to_.x()).arg(to_.y()));
    return true;
}
```

`mergeWith` 是咱们说条件的地方。`id` 不同的就不合并，挪的是别的控件也不合并，都通过了才合并：起点保持不变，终点改成了新命令的终点，命令文字也跟着更新了。真正拖动的时候，`mouseMoveEvent` 里每收到一次鼠标移动就 `push` 一个小步的命令，合并的事栈全替咱们办了。

## 把 12 步拖动压成一步：编译验证

验证程序模拟了一次拖动，咱们压了 12 步，每步挪了 2 像素，每步都执行了 `push`。笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译，offscreen 平台跑出来的输出如下：

```text
after drag: count = 1, index = 1
photo at (84, 60)
undo text = 移动照片 (60, 60) → (84, 60)
```

`count` 是栈里命令的总数，压了 12 次却只有 1，合并真的生效了。`undoText` 报的命令文字是起点 60 到终点 84，一进一出的，这正是合并该有的形状：头一步的起点和末一步的终点，中间的数字都被并没了。咱们此时按一次 `undo()`，照片一步就退回了 60，不会再一格一格地爬。

> 配图待制作：咱们视角下的 QUndoView 面板截图，合并之后咱们的栈里只剩“移动照片 (60, 60) 到 (84, 60)”这一行（对照：不做合并的时候，同一个栈里就排着 12 行的小步命令）

## 干净状态是合并的一道边界

合并还有一道容易忽略的边界：栈顶命令的 `id` 相等了还不够，当前位置也不能正落在干净的状态上。干净状态是咱们用 `setClean()` 做出的记号，它的含义就是“用户保存到了这里”。验证程序在拖完之后调了一次 `setClean()`，接着又拖了 6 步，再撤销了一次，输出是这样的：

```text
after drag past clean state: count = 2
one undo moves photo back to clean x: 84 (clean x = 84)
```

栈里出现了两条命令，新拖的 6 步并成了自己的新命令，没有并进保存前的命令里。一次撤销就把照片送回了保存时的位置 84。您细想这个安排是合理的：保存过的成果不该被后来的拖动吞进同一步里，不然的话用户一按撤销，连保存过的位置都回不去了。保存之后哪里算改过、关窗前要问什么，[关闭改过的文档](/gui/09-documents-and-files/09-close-modified-document)那篇有整套的安排，`QUndoStack` 的 `cleanIndex` 和 `isClean()` 跟它是接得上的一对。

## QUndoView 把栈摆出来核对

栈里到底剩了什么，咱们嘴说不直观，`QUndoView` 把它摆成了一眼可见的列表，每一行就是一条命令的 `text()`：

```cpp
QUndoView view(&stack);
view.setWindowTitle(QStringLiteral("撤销历史"));
```

它也能接 `QUndoGroup` 的，多文档时咱们用 `setGroup`，面板就只显示当前文档的栈。您在桌面上拖一次真的缩略图，一边拖一边看面板：拖动还在进行的时候，栈顶命令文字里的终点坐标就跟着手走了，松手之后整段拖动稳稳落在了一行里。哪一步合并没有生效、干净状态画在了哪里，面板上一眼就现形了，这就是咱们拿它当检查工具的原因。

到了这里，第十卷就走完了。您从[两种编辑控件](/gui/10-text-editing-and-search/01-plaintextedit-versus-textedit)的挑选开始，摸过了[光标与文档结构](/gui/10-text-editing-and-search/02-textcursor-and-document)，数过了[按用户看到的字符移动光标](/gui/10-text-editing-and-search/03-move-by-user-perceived-characters)，也做过了[查找替换和高亮](/gui/10-text-editing-and-search/04-find-replace-highlight)，标过了[跨行的代码](/gui/10-text-editing-and-search/05-highlight-code-blocks)，这一卷的后半程又搭好了[本地帮助页](/gui/10-text-editing-and-search/06-qtextbrowser-local-help)，弄清了[剪贴板上的格式清单](/gui/10-text-editing-and-search/07-copy-paste-formats)，把撤销整理成了按文档分栈、按拖动合并的两层。您手里的 `editor-demo` 和阅读器主窗口已经能接在一起用了，命令挂进[主窗口的菜单](/gui/08-window-commands-dialogs/02-qaction-shared-commands)，保存中途出错有[保护原文档的那一篇](/gui/09-documents-and-files/08-save-file-when-disk-is-full)，关闭前的确认有[关闭改过的文档](/gui/09-documents-and-files/09-close-modified-document)，编辑器就有了完整的骨架。

## 官方文档参考

核对的出处与编译版本的说明，咱们收在“把 12 步拖动压成一步：编译验证”一节里了，咱们在这里只给文档留个入口。

- [Qt 文档 · QUndoCommand](https://doc.qt.io/qt-6/qundocommand.html)：`id` 与 `mergeWith` 的约定。
- [Qt 文档 · QUndoView](https://doc.qt.io/qt-6/qundoview.html)：把撤销栈显示成列表。
