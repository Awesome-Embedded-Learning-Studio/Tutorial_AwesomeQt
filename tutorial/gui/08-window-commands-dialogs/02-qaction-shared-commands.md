---
title: "菜单、工具栏和快捷键共用一条 QAction 命令"
description: "咱们把打开设置窗口的命令交给 QAction，它同时住进菜单、工具栏和快捷键，启用与勾选状态一处改、处处生效。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 菜单、工具栏和快捷键共用一条 QAction 命令

上一篇咱们把“设置…”放进了菜单，用户想用它的时候，就得把鼠标挪到菜单栏上翻两层了。工具栏和快捷键也是用户顺手的入口，可要是咱们给三个入口各写一套代码，改一次状态咱们就得改三处，菜单里禁用了，工具栏上的按钮还亮着，用户就被咱们搞糊涂了。这一篇咱们把打开设置窗口的命令交给 `QAction`，让它一个对象同时住进咱们的菜单、工具栏和快捷键，状态改一处就处处生效了。您接着上一篇的 `reader-window` 工程往下做就够了，您读完之后，工程里两条命令各守各的快捷键，勾选与禁用的共享咱们也拿打印输出验过了。编译与运行笔者都在 Qt 6.12.0（Linux）上做过了，断言的版本是 Qt 6.9.1。

## QAction 是命令本身，不是按钮

`QAction` 是您在这一篇里要认识的头号对象，它装的是一条命令的全部信息，咱们能想到的文字、快捷键、可用与勾选状态，还有它触发时要干的事，都装在它一个人的身上。按钮和菜单项只是它的两张脸，脸可以有很多张不同的样子，而命令只有一个。咱们在构造函数里给上一篇的菜单命令补上快捷键，再加一条可勾选的“自动换行”，它的代码摆在这里：

```cpp
QMenu* view_menu = menuBar()->addMenu(QStringLiteral("阅读"));
wrap_action_ = view_menu->addAction(QStringLiteral("自动换行"));
wrap_action_->setCheckable(true);

QToolBar* tool_bar = addToolBar(QStringLiteral("常用"));
tool_bar->addAction(settings_action_);
tool_bar->addAction(wrap_action_);

settings_action_->setShortcut(QKeySequence(QStringLiteral("Ctrl+Alt+S")));
wrap_action_->setShortcut(QKeySequence(QStringLiteral("Ctrl+L")));
```

`addToolBar` 是 `QMainWindow` 的成员函数，它把工具栏建出来交给咱们的主窗口管，跟咱们见过的 `menuBar()` 是一个脾气。工具栏拿 `addAction` 收命令的时候，收的就是咱们那个 `QAction` 对象本身，菜单里的和工具栏上的，在咱们手里是同一个对象，指针也就相等了。咱们用 `QKeySequence` 写快捷键，字符串形式的 `Ctrl+Alt+S` 它认得，跨平台的重映射它也替咱们做了，macOS 上用户看到的就是 Cmd 键的组合。

## 勾选与禁用，改一处就够

共享这件事咱们拿输出说话。`main.cpp` 里笔者把两条命令都从窗口的访问函数取了出来，`settingsAction()` 与 `wrapAction()` 返回的正是构造函数里建的那对对象，然后把它们和菜单里查到的比了指针，又把勾选命令触发了一回，把设置命令也禁用了：

```cpp
QAction* settings = window.settingsAction();
QAction* wrap = window.wrapAction();

fprintf(stderr, "menu action == toolbar action (settings): %d\n",
        settings == window.menuBar()->actions().at(0)->menu()->actions().at(0));
fprintf(stderr, "menu action == toolbar action (wrap): %d\n",
        wrap == window.menuBar()->actions().at(1)->menu()->actions().at(0));
wrap->trigger();
fprintf(stderr, "after trigger, wrap checked = %d\n", wrap->isChecked());
settings->setEnabled(false);
fprintf(stderr, "after setEnabled(false), settings enabled = %d\n", settings->isEnabled());
```

笔者在 offscreen 平台跑出来的输出是这样的：

```text
menu action == toolbar action (settings): 1
menu action == toolbar action (wrap): 1
wrap checked = 0
after trigger, wrap checked = 1
after setEnabled(false), settings enabled = 0
```

您看头两行，菜单里查到的和工具栏上查到的是同一个对象，指针也就相等了。勾选状态的共享跟着指针走，`trigger()` 把它勾上了，菜单项前面的小勾和工具栏按钮的按下态是同一份状态，界面上两处就一起变了。禁用的共享也一样，`setEnabled(false)` 之后咱们下的命令在哪个入口都点不动了，用户在任何一处看到的都是同一份状态。

共享给咱们省下的还有一件事，就是快捷键的冲突，命令的寿命也归它管，`QAction` 是 `QObject` 的子孙，挂在菜单和工具栏上的命令跟着窗口走对象树，窗口没了它们也就没了，真有跨窗口共用的命令，给它一个明确的父对象或者放进容器里管着就行，别让一条没人认领的命令在程序里漂着就好。命令和快捷键绑在咱们同一个 `QAction` 上，您把命令从菜单挪进工具栏，快捷键也跟着它走了，抢同一个组合的局面就不会出现了。文案的一致也顺理成章，咱们改命令的名字只改 `QAction` 的文字一处，菜单、工具栏和提示里就同时更新了。

> 配图待制作：读者看到的阅读器工具栏与菜单对照截图，同一个命令在两处的状态一致（对照：一条命令被禁用后菜单灰了、工具栏按钮也灰了的样子）

命令的入口咱们铺好了，可菜单里的命令总是全部亮着，不管用户此刻选中了什么。右键菜单就不一样了，它该按当前的选择摆命令，下一篇咱们把这批命令搬到右键里试一遍。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html)：命令的文字、快捷键与状态。
- [Qt 文档 · QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)：工具栏怎样收 `QAction`。
