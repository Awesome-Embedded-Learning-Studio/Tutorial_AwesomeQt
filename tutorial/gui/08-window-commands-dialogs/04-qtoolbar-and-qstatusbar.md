---
title: "把常用操作留在 QToolBar，把短时反馈放到 QStatusBar"
description: "咱们给阅读器摆上工具栏和状态栏，工具栏用图标加文字摆常用的命令，状态栏的消息带超时自己退场。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 把常用操作留在 QToolBar，把短时反馈放到 QStatusBar

菜单在咱们手里能装下全部命令，可常用的就那么几条，用户天天为它们开菜单了，咱们得替他把这几步省下来。这一篇咱们把上一篇的工具栏补全，给它配图标、定文字的摆法，也把可拖动的把手交还给用户。状态栏那边咱们把短消息的寿命量了出来，`showMessage` 带上咱们的超时参数之后，消息到点就自己退场了。您接着上一篇的 `reader-window` 工程往下做，您读完之后，窗口顶上多了一排能拖动、带图标的按钮，底下的消息会自己消失，笔者把量到的时刻都打印在输出里。笔者把编译与运行都放在 Qt 6.12.0（Linux）上做了，行为对照的是 Qt 6.9.1 的文档。

## 工具栏挑命令，也定它们的摆法

工具栏的资格咱们上一篇就办好了，这一篇咱们给它补上图标和文字样式两件事。命令的图标跟着 `QAction` 走，咱们给“设置…”配的是现成的样式图标，您有自己素材的时候换成 `QIcon` 加文件路径就行：

```cpp
settings_action_->setIcon(style()->standardIcon(QStyle::SP_ComputerIcon));

tool_bar_ = addToolBar(QStringLiteral("常用"));
tool_bar_->setObjectName(QStringLiteral("tool_bar_"));
tool_bar_->addAction(settings_action_);
tool_bar_->setToolButtonStyle(Qt::ToolButtonTextUnderIcon);
tool_bar_->setMovable(true);
```

`setObjectName` 这一行您别省，咱们给工具栏起的名字，到了本卷第 6 篇《QDockWidget 浮动、停靠和工作区恢复》里就是恢复工作区的钥匙，Qt 认的是名字。

`setToolButtonStyle` 定的是按钮上图标与文字的摆法，`Qt::ToolButtonTextUnderIcon` 摆出来的样子是图标在上、文字在下，旁边剩下的选择还有文字在侧和只显文字的样子，咱们照自己界面的密度挑，用户读起来就都顺了。工具栏的把手咱们也要交代一下，`QToolBar` 生出来就带着可拖动的资格，`isMovable()` 默认给的是 true，用户抓着咱们左端的竖纹，能把它拖进别的停靠区，也能让它浮成咱们眼前的一个小窗。咱们设 `setMovable(true)` 是把这件事写明了，您要是不想被用户拖乱，您把它设成 false 就行了。

> 配图待制作：读者看到的阅读器工具栏截图，文字在图标下方的按钮与左端可拖动的把手（对照：同一工具栏改成 ToolButtonTextBesideIcon 后的样子）

## 短消息的寿命，咱们量出来了

状态栏咱们第一篇就摆出来了，这一篇咱们把超时参数用上，让消息到点自己退了场：

```cpp
window.statusBar()->showMessage(QStringLiteral("文档已打开"), 2000);
fprintf(stderr, "status message = \"%s\"\n",
        window.statusBar()->currentMessage().toUtf8().constData());

QTimer::singleShot(2100, [&window]() {
    fprintf(stderr, "after timeout, status message = \"%s\"\n",
            window.statusBar()->currentMessage().toUtf8().constData());
    QApplication::quit();
});
```

笔者用 `currentMessage()` 查了两次，一次在消息刚亮出来的时候，一次在两秒之后了，跑出来的输出是这样的：

```text
settings has icon = 1
toolButtonStyle = 3 (3 是 Qt::ToolButtonTextUnderIcon)
toolbar movable = 1
status message = "文档已打开"
after timeout, status message = ""
```

您看最后两行，还是同一句消息的两次查询，咱们亮着的时候查得到，过了超时就查不到了，状态栏自己把它收走了。它的寿命默认是一直挂着，`showMessage` 不给超时的话，下一条消息来之前它一直占着地方，所以咱们给每条临时消息都标个时长，别让它变成常驻的横幅了。消息亮起来、收回去的时刻还有一个 `messageChanged` 信号会发出来，您想做消息出现时顺便打个日志这类事，挂它就行了，不用像笔者验证时那样拿计时器去量。要一直显示的内容另有去处，`addPermanentWidget` 把常驻的小控件安在咱们状态栏的右端，光标位置、字数统计这类活交给它了，咱们的临时消息跟它互不打扰。

工具栏把常用的操作留在了用户手边，状态栏把干完活的回执送到用户眼前，窗口的骨架到这里就齐了。快捷键这层咱们还欠着，快捷键如今都被咱们写死在代码里了，下一篇咱们把改键的权力交给用户，用 `QKeySequenceEdit` 收他的键序，有冲突也当场提醒他了。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QToolBar](https://doc.qt.io/qt-6/qtoolbar.html) 与 [Qt 文档 · QStatusBar](https://doc.qt.io/qt-6/qstatusbar.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QToolBar](https://doc.qt.io/qt-6/qtoolbar.html)：工具栏的按钮样式与可拖动属性。
- [Qt 文档 · QStatusBar](https://doc.qt.io/qt-6/qstatusbar.html)：临时消息、超时与常驻控件。
- [Qt 文档 · Qt::ToolButtonStyle](https://doc.qt.io/qt-6/qt.html#ToolButtonStyle-enum)：图标与文字的几种摆法。
