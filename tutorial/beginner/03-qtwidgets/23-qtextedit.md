---
title: "QTextEdit：富文本编辑、粘贴的格式和修改标记"
description: "关掉富文本输入之后粘贴进来的内容是什么格式，setHtml 和 setPlainText 互相覆盖时发生了什么，光标为什么要写回去，modified 标记由谁改、什么时候发信号。行为对照 Qt 6.9.1 源码。"
classes:
  - QTextEdit
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTextEdit：富文本编辑、粘贴的格式和修改标记

QTextEdit 管的是带格式的多行文字，咱们写进去的每个字都住在一份 QTextDocument 里，段落、字体、表格都是文档本身扛着的。量大的纯文本场合您换 QPlainTextEdit，它不带文档树的开销，两个类怎么分工，另见的教程里有。

创建它您只要几行，把初始内容设了进去，信号连好了就能跑起来：

```cpp
auto *editor = new QTextEdit(this);
editor->setHtml("<h2>欢迎</h2><p>一段 <b>富文本</b>。</p>");
editor->document()->setModified(false);
connect(editor, &QTextEdit::textChanged, this, &MainWindow::onTextChanged);
```

## 关掉富文本输入，粘贴进来的格式去哪了

您给编辑器写了 `setAcceptRichText(false)`，想做一个只收纯文本的输入区。用户从浏览器里复制了带格式的文字粘进来，字是进来了，格式还在不在您得看粘贴走的路。

咱们说的这个开关，拦的只是粘贴和拖放进来的内容。带 HTML 的数据要过了 `acceptRichText` 的检查才会按 HTML 解析（`qwidgettextcontrol.cpp:2745–2748`），开关一关就落到纯文本的分支，格式也就剥没了。检查能收哪些类型的也是这个开关（`qwidgettextcontrol.cpp:2711–2721`）。而您在程序里写的 `setHtml()` 不经过这里，它直接把内容交给底下的文档（`qtextedit.cpp:1226–1230`），该有的格式照常渲染出来。

所以这个属性的边界是这样的：用户的键盘和剪贴板归它管，您自己的代码不归它管。您要的是从根上只有纯文本的编辑器，QPlainTextEdit 才是对的工具。

## setHtml 和 setPlainText 谁后到谁说了算

您给编辑器装了演示内容，随后又调了 `setPlainText()` 换成一段普通文字，之前设的标题、加粗、表格一齐不见了。反过来其实也一样，咱们再调 `setHtml()`，整棵文档树就推倒重建了，光标摆好的格式跟着没了。

两个函数做的都是整篇替换而不做追加。想往现有内容里塞一段带格式的文字，您走光标的 `insertText()`，它只动落点所在的位置，周围的内容原样留着。读回来的时候也有一点要留意，`toHtml()` 给出的是带完整文档结构的 HTML，里头还带着一大段内联的样式，跟您手写的简短标记常有出入，Qt 文档自己也说明了出入是这么来的（`qtextedit.cpp:403–413`）。您要存盘和恢复，`toHtml()` 是最可靠的。您要的是人能读的格式，`toMarkdown()` 和 `toPlainText()` 用起来更合适了。

## 光标是值类型，改完要写回去

您拿了 `textCursor()`，调了 `movePosition()` 把光标挪到末尾，界面上的光标纹丝不动。`textCursor()` 返回的是文档光标的一份副本（`qtextedit.cpp:855–859`），副本上怎么改，都碰不到真正的编辑器，要您用 `setTextCursor()` 写回去（`qtextedit.cpp:833–836`），您的改动才能落到界面上。

```cpp
QTextCursor cursor = editor->textCursor();
cursor.movePosition(QTextCursor::End);      // 只动了副本
editor->setTextCursor(cursor);              // 写回才生效
```

改内容的操作是另一回事，`insertText()` 这样的函数是直接落在文档上的，您不写回也看得见效果。要挑的话，您移动光标和设选区的时候要写回，插入和删除就不用了。写回还有个附带的好处，光标的选区、格式跟着界面走，后续的用户输入接的就是您留下的状态。

## modified 标记由谁改，信号什么时候发

窗口标题后面挂着的星号，提示的是未保存，靠的是文档的 modified 标记。您要知道的是，改它的有两件事，内容变化把标记抬了起来，`setModified(false)` 把它放了下去。

内容变化走的是文档内部的比对逻辑，您每改一次内容，它拿撤销状态跟记下的基准比一比，不一样就把标记改了，标记真的变了才发 `modificationChanged`（`qtextdocument_p.cpp:1626–1636`）。所以这个信号只在状态翻面的当口发一次，编辑器已经是已修改的状态时，用户接着打字它也不发了。`textChanged()` 就不同了，内容动了它就发一次（`qtextedit.cpp:145–146`），数字符、数段落的活接它。

`setModified(false)` 的脾气咱们也得知道，标记已经是 false 的时候，它直接就返回了，但是它什么都不发（`qtextdocument_p.cpp:1674–1678`），所以重复调用是安全的。

要躲的错有一个，`setHtml()` 和 `setPlainText()` 也算内容的变化，标记就被它们抬成了 true。程序启动时装了初始内容，之后的标记没清，用户一个字没打的情况下，标题上已经挂着星号了。装完初始内容您加一句 `document()->setModified(false)`，星号就消了：

```cpp
connect(doc, &QTextDocument::modificationChanged, this, [this](bool modified) {
    setWindowTitle(modified ? tr("未命名 *") : tr("未命名"));
});
```

关窗口前的确认框也接咱们说的同一个标记，`isModified()` 为真的时候问一句保存没有，示例里就是这么写的。

## 不动文档给文字上色：ExtraSelection 和 find

您做查找高亮，心里想的是高亮别进撤销栈，文档本身的内容也别动。QTextEdit 的 `setExtraSelections()` 收一组带格式的光标，它是只画在界面上的，文档的内容一个字节也不改（`qtextedit.cpp:2158–2161`）：

```cpp
QList<QTextEdit::ExtraSelection> highlights;
QTextCursor cursor(doc);
while (!cursor.isNull() && !cursor.atEnd()) {
    cursor = doc->find(keyword, cursor);        // keyword 来自搜索框
    if (!cursor.isNull()) {
        QTextEdit::ExtraSelection sel;
        sel.cursor = cursor;
        sel.format.setBackground(QColor("#FFF176"));
        highlights.append(sel);
    }
}
editor->setExtraSelections(highlights);
```

循环停得下来靠 `find()` 的返回值，它给回一个已经选好匹配的光标，下一轮就从匹配的末尾接着走，找不到给一枚 `isNull()` 为真的光标。您要是给了能匹配空串的正则，比如 `Q*` 这样的写法，光标就会在原地踏步了，循环就出不去了，模式您得写成不可能零宽匹配的，或者您每轮检查位置推没推进。

## 跑一跑配套的工程

咱们跑的入门示例是一个迷你编辑器窗口，顶上摆了一排格式按钮，中间是装了演示内容的 QTextEdit，底部还摆了一行状态栏，显示的是字符数、行数和修改状态。

```bash
cmake -S src/examples/beginner/03-qtwidgets/23-qtextedit-beginner -B build/23-qtextedit-beginner
cmake --build build/23-qtextedit-beginner
./build/23-qtextedit-beginner/23-qtextedit-beginner
```

您选中几个字点“B 加粗”，选中的文字变粗，再点旁边的“清除所有格式”，整篇就退回了纯文本，状态栏的字符数跟着变。您随手打一个字，修改状态就变成了“已修改”，窗口标题后面也挂上了星号。您这时候直接关窗口，会弹一个问您保存没有的确认框，选了取消窗口就不关，选了放弃窗口就关掉了。刚启动的时候状态显示的是“未修改”，那是初始化内容之后清过标记的样子，把这句清标记的调用遮掉再跑，星号启动的时候就挂着了，正是上面说的那个错。

## 另见

- [速查：QTextEdit](/cheatsheet/03-qtwidgets/23-qtextedit)，创建、三种格式的读写和光标常用函数的速查卡。
- [手册：QPlainTextEdit](/beginner/03-qtwidgets/24-qplaintextedit)，纯文本编辑器，大文本和日志区用。
- [手册：QTextBrowser](/beginner/03-qtwidgets/25-qtextbrowser)，只读富文本展示，带链接跳转。
- [教程：便笺、日志和富文本编辑器：QPlainTextEdit 与 QTextEdit](/gui/10-text-editing-and-search/01-plaintextedit-versus-textedit)，两个编辑器怎么分工。
- [教程：从插入点到跨段选区：QTextCursor 和文档结构](/gui/10-text-editing-and-search/02-textcursor-and-document)，光标和文档树的关系。
- [教程：查找、替换和高亮：给 QRegularExpression 准备一组反例](/gui/10-text-editing-and-search/04-find-replace-highlight)，find 配合高亮的完整做法。
- [教程：复制一段带格式的文字，粘贴时保留哪些内容](/gui/10-text-editing-and-search/07-copy-paste-formats)，剪贴板里的格式走什么路。
- [文档：QTextEdit（Qt 6）](https://doc.qt.io/qt-6/qtextedit.html)，[QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)，[QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html)。
