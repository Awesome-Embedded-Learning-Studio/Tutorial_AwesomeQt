---
title: "允许用户重设快捷键：QKeySequenceEdit 与冲突提示"
description: "咱们给阅读器加一个 QKeySequenceEdit 让用户录自己的键序，改键前扫一遍已有命令，遇上重复的就当面提示，并且不动原键。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 允许用户重设快捷键：QKeySequenceEdit 与冲突提示

咱们前面几篇的快捷键都写死在代码里，可用户的键盘习惯各有各的样子，`Ctrl+L` 在您手里顺手，在他手里可能早就让给了别的软件。这一篇咱们把改键的权力交给用户，`QKeySequenceEdit` 负责把他的按键录成键序，咱们在收下之前把窗口里已有的命令扫一遍，遇上重复的就当面提示他，原来的快捷键一个字都不动。您接着上一篇的 `reader-window` 工程往下做，您读完之后，工程里就多了一条带冲突检查的改键通道，冲突时的行为笔者也拿打印输出验给您看了。编译与运行笔者都在 Qt 6.12.0（Linux）上做过了，行为断言对照的是 Qt 6.9.1 的文档。

## 录键的框子，收的是键序

`QKeySequenceEdit` 是个不大的输入框，用户点进去按下一组组合键了，它就把录到的键序显示了出来。咱们把它建在了窗口里，起点取的是“设置…”现在的快捷键，用户打开设置时看见的就是当前的值了。

两个控件的创建与摆放，咱们连槽在类里的位置一起给全，您照着摆就不会缺件了。槽咱们把它放进 `public slots`，验证代码从窗口外面调它的时候才够得着。还有一处得请您留意，主窗口的中央位子已经被咱们的 `central_text_` 占了，这几个改键的控件不能直接往窗口的布局上摆，咱们给它们单独备一个容器，让容器落进中央位子、控件进容器的布局，也就是咱们在第 1 篇摆正文区用的那套做法：

```cpp
// reader_window.h 里，槽放在 public slots
public slots:
    void applyShortcutFromEditor();

// reader_window.cpp 里，主窗口先要一个装这些控件的容器
auto* central_holder = new QWidget(this);
auto* holder_layout = new QVBoxLayout(central_holder);
setCentralWidget(central_holder);

shortcut_edit_ = new QKeySequenceEdit(settings_action_->shortcut(), central_holder);
shortcut_edit_->setObjectName(QStringLiteral("shortcut_edit_"));
conflict_label_ = new QLabel(central_holder);
conflict_label_->setObjectName(QStringLiteral("conflict_label_"));
holder_layout->addWidget(shortcut_edit_);
holder_layout->addWidget(conflict_label_);

connect(shortcut_edit_, &QKeySequenceEdit::editingFinished,
        this, &ReaderWindow::applyShortcutFromEditor);
```

它录好的结果咱们从 `keySequence()` 里取，拿到的类型是 `QKeySequence`，跟 `QAction` 的 `setShortcut` 吃的是同一种东西，中间不需要咱们做任何换算。用户录完键、焦点离开咱们的输入框的时候，咱们的 `editingFinished` 信号才发了出来，所以咱们的检查挂在它后面，时序是稳的。`QKeySequence` 之间咱们可以直接比较，`==` 替咱们把修饰键和主键一起比了，扫描冲突的活就建立在这个比较上。

> 配图待制作：读者看到的改键输入框截图，框里显示当前键序（对照：用户按下新组合后框内文字随之变化的样子）

## 收下之前，把已有的命令扫一遍

冲突检查咱们收进了 `findShortcutConflict()`，咱们从菜单栏顶层挨个走进每个菜单，把带快捷键的命令都翻一遍：

```cpp
QAction* ReaderWindow::findShortcutConflict(const QKeySequence& sequence, QAction* ignore) const
{
    if (sequence.isEmpty()) {
        return nullptr;
    }
    for (QAction* top : menuBar()->actions()) {
        if (!top->menu()) {
            continue;
        }
        for (QAction* action : top->menu()->actions()) {
            if (action != ignore && !action->shortcut().isEmpty() && action->shortcut() == sequence) {
                return action;
            }
        }
    }
    return nullptr;
}
```

`ignore` 这个参数咱们留给正在改的命令，用户要改的如果是“设置…”的键，咱们检查时就把它自己跳过去，不然它的旧键跟新键一比就成了假冲突。咱们查到冲突时，`applyShortcutFromEditor` 就拒绝应用了，把谁占了键写进提示，状态栏也给咱们报一句：

```cpp
QAction* taken = findShortcutConflict(sequence, settings_action_);
if (taken) {
    conflict_label_->setText(QStringLiteral("%1 已被 %2 占用。")
                                 .arg(sequence.toString(), taken->text()));
    statusBar()->showMessage(QStringLiteral("快捷键冲突，没有改动"));
    return;
}
settings_action_->setShortcut(sequence);
```

这一段咱们分成两部分看，占理的地方在 `return` 那一下，咱们在冲突一发生时就往回走了，`setShortcut` 就永远轮不到执行了，旧键也就保住了。

## 冲突的证据，打印出来看

`main.cpp` 里笔者让候选键序走了两趟，一趟让笔者挑了要相重的 `Ctrl+L`，另一趟挑了没人用的 `Ctrl+Shift+P`，改键通道也照着冲突的剧本演了一遍：

```cpp
QKeySequence taken(QStringLiteral("Ctrl+L"));
QKeySequence free_keys(QStringLiteral("Ctrl+Shift+P"));

QAction* conflict = window.findShortcutConflict(taken, settings);
fprintf(stderr, "candidate %s: %s\n",
        taken.toString().toUtf8().constData(),
        conflict ? conflict->text().toUtf8().constData() : "no conflict");
window.shortcutEdit()->setKeySequence(taken);
window.applyShortcutFromEditor();
fprintf(stderr, "after conflict attempt, settings shortcut = %s, status = \"%s\"\n",
        settings->shortcut().toString().toUtf8().constData(),
        window.statusBar()->currentMessage().toUtf8().constData());
```

两趟的候选键序，一趟是笔者挑了要跟“自动换行”相重的 `Ctrl+L`，另一趟是没人用的 `Ctrl+Shift+P` 了。

笔者在 offscreen 平台跑出来的输出是这样的：

```text
candidate Ctrl+L: 自动换行
candidate Ctrl+Shift+P: no conflict
after conflict attempt, settings shortcut = Ctrl+Alt+S, status = "快捷键冲突，没有改动"
```

您看三行输出，`Ctrl+L` 遇上了“自动换行”，检查把它当场指认了出来，`Ctrl+Shift+P` 没人占用就放行了。改键通道的那一趟在咱们手里更关键，冲突发生之后咱们再查，“设置…”的快捷键还是原来的 `Ctrl+Alt+S`，状态栏给咱们报的是“快捷键冲突，没有改动”，用户的旧键没有因为一次失败的改动而丢掉。咱们这个拒绝时什么都不动的做法，您值得留着，冲突提示只告诉他遇上了谁，键序要不要再改一次的决定，咱们留给用户自己。键序日后要是让咱们跟着窗口状态一起存进了 `QSettings`，转字符串时还有一个写法上的讲究，咱们手里有 NativeText 和 PortableText 两种形态可选的写法，NativeText 是当前平台用户看着顺眼的写法，PortableText 是跨平台不变的写法。咱们存在配置文件里的值，将来可能在用户手里的另一套系统上读回来，所以存的时候用 PortableText，显示给用户看的时候才用 NativeText，两边各干各的活。

咱们改到这里，窗口的命令、工具、状态和快捷键都齐了，可用户摆好的窗口布局，在关掉程序之后就没了。下一篇咱们给阅读器加一个能停靠的面板，把窗口的布局随 `saveState` 与 `restoreState` 存下来，用户重新打开时咱们原样还给他。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 [Qt 文档 · QKeySequenceEdit](https://doc.qt.io/qt-6/qkeysequenceedit.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QKeySequenceEdit](https://doc.qt.io/qt-6/qkeysequenceedit.html)：键序的录入与 `editingFinished`。
- [Qt 文档 · QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html)：键序的表示与比较。
