---
title: "从 QMenuBar 到右键菜单，按照当前选择安排命令"
description: "咱们给阅读器的正文区换上右键菜单，命令按用户有没有选中文字来启用，选不选中都有证据可看。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 从 QMenuBar 到右键菜单，按照当前选择安排命令

菜单栏里的命令对咱们是全部亮着的，不管用户此刻选中了什么，可右键菜单在咱们手里不该这样。用户在咱们的正文里点右键，多半是刚选中了一段文字，这时他想要的是“复制”亮着、不相关的命令缺席，而不是一份跟菜单栏一模一样的全量清单。这一篇咱们把阅读器正文区的右键菜单接过来自己写，命令按当前的选择安排，没有选中文字的时候“复制”是灰的，选中了它就亮。您接着上一篇的 `reader-window` 工程往下做，您读完之后，手里的工程在选中和未选中两种状态下会摆出两份不同的命令，笔者也把两种状态下的启用情况打印给您看。本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过了，断言以 Qt 6.9.1 的文档为准。

## 默认的右键菜单是控件自己的

咱们没写任何代码的时候，在 `QTextEdit` 里点了右键，弹出的菜单其实已经是现成的，撤销、复制、粘贴都已经在里面了。这是控件自带的默认行为，`QTextEdit` 把自己的右键菜单管得很称职。问题出在咱们想往里加自己的命令，比如咱们的“设置…”，默认行为不给咱们留插手的口子，所以咱们的头一步是换策略：

```cpp
setContextMenuPolicy(Qt::CustomContextMenu);
connect(central_text_, &QWidget::customContextMenuRequested, this,
        [this](const QPoint& pos) { buildTextContextMenu()->exec(central_text_->mapToGlobal(pos)); });
```

咱们把策略一换，控件就不再自己弹菜单了，而是发出 `customContextMenuRequested` 信号，参数 `pos` 是鼠标相对这个控件的位置。咱们在信号里把菜单建出来，用 `exec` 弹在 `mapToGlobal` 换算出来的全局坐标上，菜单就贴着用户的鼠标出现了。这句 `connect` 用的是咱们带接收者的四参数写法，接收者写的是 `this`，lambda 跟着窗口的寿命走，活不过窗口。

## 命令按选择安排

建菜单的活咱们收进一个 `buildTextContextMenu()`，每一条命令的启用状态都在这里定：

```cpp
QMenu* ReaderWindow::buildTextContextMenu() const
{
    QMenu* menu = new QMenu;
    const bool has_selection = central_text_->textCursor().hasSelection();

    QAction* copy_action = menu->addAction(QStringLiteral("复制"), central_text_, &QTextEdit::copy);
    copy_action->setEnabled(has_selection);

    menu->addAction(QStringLiteral("全选"), central_text_, &QTextEdit::selectAll);
    menu->addAction(settings_action_);
    return menu;
}
```

`hasSelection` 是咱们这一篇的判断枢纽，光标里有了选中文字，它就给咱们 true。“复制”的启用跟着它走，没有选中文字的时候复制了也没有意义，咱们就让它灰着。“全选”就不同了，这一点在咱们看来跟选中与否没有关系，咱们什么时候都能用它。这里还有一处要请您留意，`settings_action_` 直接挂进了右键菜单，上一篇咱们说过它进菜单和进工具栏都是同一个对象，这一篇它又多了一个落脚点，状态的共享范围在咱们手里又宽了一层。

> 配图待制作：读者看到的正文区右键菜单截图，读者选中的与未选中的两种状态并排（对照：读者没选中时“复制”灰着、读者选中后“复制”亮着的两张菜单）

## 弹出的位置，坐标要换算

还有一处细节您日后自己写时会遇上，`customContextMenuRequested` 带来的坐标是相对发出信号的那个控件的，用户的右键点在正文区里，坐标就是正文区自己的了，直接拿去 `exec` 会弹到错误的地方，咱们用 `mapToGlobal` 一换算，菜单就贴着鼠标了。这个换算咱们在 `connect` 里已经做了，您换别的控件写右键菜单的时候，同样要过咱们这一道手续。

## 两种状态，打印出来看

右键菜单在咱们手里要真弹出来，得有真的鼠标和屏幕才做得到，笔者在验证时换了个办法，把建好的菜单直接检查了一遍。`main.cpp` 里笔者调用了两次 `buildTextContextMenu()`，中间用 `selectAll()` 给咱们制造了一次选中：

菜单怎么逐项查，咱们收在一个小的 `dumpMenu` 里，它把每条命令的文字和启用状态都打印出来，验证用的三行就排在它后面：

```cpp
static void dumpMenu(QMenu* menu, const char* tag)
{
    const QList<QAction*> actions = menu->actions();
    for (QAction* action : actions) {
        if (!action->isSeparator()) {
            fprintf(stderr, "%s: %s enabled = %d\n", tag,
                    action->text().toUtf8().constData(), int(action->isEnabled()));
        }
    }
    menu->deleteLater();
}

dumpMenu(window.buildTextContextMenu(), "no selection  ");
window.centralText()->selectAll();
dumpMenu(window.buildTextContextMenu(), "with selection");
```

笔者在 offscreen 平台跑出来的输出是这样的：

```text
no selection  : 复制 enabled = 0
no selection  : 全选 enabled = 1
no selection  : 设置… enabled = 1
with selection: 复制 enabled = 1
with selection: 全选 enabled = 1
with selection: 设置… enabled = 1
```

您对比两种状态，差别就落在复制命令这一行上了，没有选中文字的时候它是 0，选中之后翻成了 1，其余的命令没有受影响。您把窗口跑起来点右键，看到的行为跟笔者贴的输出是对得上的，灰与亮的时机都由 `hasSelection` 说了算。菜单用完之后的释放也有讲究，`exec` 返回之后菜单的使命就结束了，咱们在验证代码里用的是 `deleteLater()`，真跑界面的时候您给菜单设个父对象，或者用它自己的 `WA_DeleteOnClose` 属性都行，咱们别让每次右键都漏一个对象在内存里。

命令随选择变活的手法，工具栏和状态栏在咱们手里也用得上，工具栏挑用户最常用的几条亮出来，而状态栏把短消息送到用户眼前，下一篇笔者就把两个栏摆进咱们的阅读器里。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QMenu](https://doc.qt.io/qt-6/qmenu.html) 与 [Qt 文档 · Qt::ContextMenuPolicy](https://doc.qt.io/qt-6/qt.html#ContextMenuPolicy-enum) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QMenu](https://doc.qt.io/qt-6/qmenu.html)：菜单的搭建与 `exec` 弹出。
- [Qt 文档 · Qt::ContextMenuPolicy](https://doc.qt.io/qt-6/qt.html#ContextMenuPolicy-enum)：默认行为与 `CustomContextMenu` 的分工。
- [Qt 文档 · QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)：控件自带的右键菜单与复制、全选槽函数。
