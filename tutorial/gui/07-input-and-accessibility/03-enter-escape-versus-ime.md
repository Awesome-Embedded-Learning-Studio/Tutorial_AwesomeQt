---
title: "回车提交与 Esc 退出，和输入法选词冲突时怎么办"
description: "您给对话框接上回车和 Esc 的日志，看清提交和退出的分派路径，再弄明白输入法组词的时候这一对键为什么归输入法管。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 回车提交与 Esc 退出，和输入法选词冲突时怎么办

咱们的设置窗口以后会有确定和取消两个按钮的（那是第八卷的活儿），可是回车和 Esc 两个键现在就值得看清楚了，因为它们的分派比您想的要绕。这一篇咱们用一个带输入框的小对话框做实验，看回车变成提交的路，也看 Esc 变成退出的路。读完了，您能说出这些键从按下到生效走过的每一站，也能解释输入法选词的时候回车为什么不提交咱们的表单。行为核对咱们用的基线是 Qt 6.9.1 的源码，片段笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。输入法的行为咱们本机没有输入法环境，是照着文档写的，版本笔者会在正文里注明。

## 给对话框装上按键的日志

实验的窗口是一个小对话框，咱们在里面放一根自己的 `QLineEdit`，再加一组确定和取消的按钮，这一组要接上对话框的接受和拒绝，日志里的 `result=1` 和 `accepted` 就是这么来的：

```cpp
auto* buttons = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel, this);
layout->addWidget(buttons);
connect(buttons, &QDialogButtonBox::accepted, this, &QDialog::accept);
connect(buttons, &QDialogButtonBox::rejected, this, &QDialog::reject);
```

咱们给对话框子类重写了 `keyPressEvent`，每一个键到了它这里都会报上一声的，`accepted` 和 `rejected` 两个信号咱们也接上了日志：

```cpp
void SettingsDialog::keyPressEvent(QKeyEvent* event) override
{
    const QByteArray key_name = QKeySequence(event->key()).toString().toUtf8();
    qDebug("dialog keyPressEvent: key=%s", key_name.constData());
    QDialog::keyPressEvent(event);
    qDebug("after QDialog::keyPressEvent: result=%d", result());
}
```

笔者跑了一把，往输入框里敲了 16，然后按了回车，接着按了 Esc，记录是这样的：

```text
---- press Return ----
returnPressed
dialog keyPressEvent: key=Return
accepted
after QDialog::keyPressEvent: result=1
---- press Escape ----
dialog keyPressEvent: key=Esc
rejected
after QDialog::keyPressEvent: result=0
```

咱们把两段分开读。回车的那段有三步，输入框发出了自己的 `returnPressed`，对话框的 `keyPressEvent` 也接到了同一个键，最后对话框的结果变成了 1，也就是接受了。Esc 的那段短一些，对话框直接把结果置成了 0，`rejected` 是跟着发出来的。下面咱们把每一步的来历都说清。

## 回车在输入框里的遭遇

按键到得早的是焦点控件，也就是咱们的输入框。输入框内部的管理类是 `QWidgetLineControl`，咱们到 Qt 6.9.1 的 `qtbase/src/widgets/widgets/qwidgetlinecontrol.cpp` 里看它对回车的处理，`processKeyEvent` 里第 1645 行附近是这样的：内容校验合格或者能被修正的时候，它调了输入法的 `commit()`，然后发出了 `accepted` 和 `editingFinished`，最后把事件 `ignore()` 了。ignore 是把事件放回给父控件的意思，于是这个回车又一路传到了对话框身上。

对话框那边接住了它。`qdialog.cpp` 里的 `QDialog::keyPressEvent` 分派得明确，Esc 匹配的是 `QKeySequence::Cancel`，匹配上了就调 `reject()`。回车找的是对话框里设了 `setDefault(true)` 的默认按钮，找到了就替用户按下它。咱们实验里确定按钮是默认的，所以对话框的结果变成了接受。

您现在能解释日志里的顺序了，`returnPressed` 排在 `accepted` 的前面，是因为输入框自己报了一声，然后把事件放出来给了对话框。这也是一个要留神的接法，如果您同时连了输入框的 `returnPressed` 和默认按钮的 `clicked`，一次回车会触发两边的槽，两个槽里都写提交逻辑的话就会提交两回。

## Esc 只认对话框这一层

Esc 的路径短，因为输入框根本就不接它的。输入框内部对 Esc 的处理是放行给父控件的，所以它一路到了对话框，被 `QDialog::keyPressEvent` 认成取消的指令。咱们想把 Esc 用作别的用途，比如自己的窗口里 Esc 该收起一个弹出的候选列表而不是关窗口，那就在窗口子类的 `keyPressEvent` 里拦下它，处理完自己的活儿再决定要不要把事件交给基类，这一招和咱们打日志用的是同一个口子。

## 组合中的回车归输入法

上面的一切都发生在文字已经落进输入框之后。可是在中文的输入里，按键还得过输入法的这一道。[Qt 文档的 `QInputMethodEvent` 页面](https://doc.qt.io/qt-6/qinputmethodevent.html)（笔者打开核对的是 Qt 6.12.1 的页面，类文档自 6.9 以来没有变化）把过程讲得很细：用户按下键盘的头一个键，输入法就开了一个组词的上下文，之后的每一次按键，输入法都在拼一段预编辑的文字，也就是界面上带下划线、还没有正式落进输入框的那一段。组词进行的时候，这些按键是归输入法处理的，控件收到的不再是按键事件，而是 `QInputMethodEvent`。

这一段咱们本机没法实测，笔者把手头的环境交代清楚了，桌面用的是 Linux，跑的时候没有接中文输入法，所以上面的说法出自 `QInputMethodEvent` 的类文档和 Qt 6.9.1 里 `qevent.cpp` 对这个类的注释，注释把组词的三个阶段分得和文档一致。照文档的说法推下去，选词状态的回车是被输入法拿去确认了候选词的，确认的结果由 `commitString()` 装着送到控件，它不会变成输入框的 `returnPressed`，也就不会提交咱们的表单。您要是自己写编辑类的控件，想接到输入法的事件，文档提醒了两件事，一件是控件要开 `Qt::WA_InputMethodEnabled` 的属性，另一件是把 `inputMethodEvent()` 和 `inputMethodQuery()` 实现了，这两样缺了输入法就够不着您的控件。

## 两键的分工表

回车在输入框里报了一声完成，然后被交给对话框去按它的默认按钮，Esc 是直接在对话框这一层变成取消的，组词的时候这一对键都归输入法调度。咱们的设置窗口现在还没有确定按钮，等第八卷把对话框的按钮排上了，今天看的分派路径就会原样跑起来。下一篇咱们换个输入设备，看滚轮怎样在您没留神的时候改掉了微调框里的数值。
