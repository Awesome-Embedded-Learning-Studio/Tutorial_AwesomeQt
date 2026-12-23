---
title: "只用键盘调字号，观察预览文字的变化"
description: "您把鼠标放到一边，用 Tab 和方向键把字号从 12 磅调到 16 磅，看着焦点在窗口里走动，弄清默认 Tab 顺序由什么决定。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 只用键盘调字号，观察预览文字的变化

您照第五卷的[能伸缩的窗口](/gui/05-stretchable-window/01-preview-gets-the-extra-space)把阅读器的设置窗口改完之后，它已经能靠拖边框、靠按钮和输入框干活了。这一篇咱们给自己加一个新条件，您全程都碰不到鼠标。起点是窗口刚打开的样子，您要只用 Tab 键和方向键把字号从 12 磅调到 16 磅，亲眼看见预览的文字跟着变。读完了，您不但能完成这次操作，还能说出两件事的道理，就是焦点为什么只在两个控件里转圈，以及默认的 Tab 顺序由谁定的。行为核对咱们用的基线是 Qt 6.9.1 的源码，文中的片段笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。

## 把焦点的行踪记录下来

窗口在屏幕上画的只有焦点框，焦点走到了哪里，程序自己是不知道说出来的。咱们给它装一个记录员。`QApplication` 有一个现成的信号 `focusChanged(QWidget* old, QWidget* now)`，焦点的每一次挪动它都会跟着响一声，咱们把它接到 `qDebug` 上：

```cpp
QObject::connect(qApp, &QApplication::focusChanged, &window,
                 [](QWidget* old_widget, QWidget* now_widget) {
                     const QByteArray old_name =
                         old_widget ? old_widget->objectName().toUtf8()
                                    : QByteArray("(none)");
                     const QByteArray now_name =
                         now_widget ? now_widget->objectName().toUtf8()
                                    : QByteArray("(none)");
                     qDebug("focus: %s -> %s", old_name.constData(), now_name.constData());
                 });
```

每个控件咱们在构造之后都调了 `setObjectName()`，名字用的就是变量名本身，所以日志里报的名字和咱们代码里认得的控件是一一对应的。顺手咱们再给 `font_size_spin_` 的 `valueChanged(int)` 也接一条日志，这样焦点走到了哪、数值在哪一步变了，两边的记录就能对上了。

## 手上的操作，笔者的记录

窗口跑起来了之后，您照下面的顺序做，每一步都只用到了键盘，做完了一步就去看一眼日志。

您按一下 Tab，焦点落在了字号输入框上。您再按一次 Tab，焦点挪到了增大按钮。接着您按两次向上方向键，预览的文字涨了两磅。您又按一次 Tab，焦点回到了字号输入框上。

日志是笔者在桌面会话里操作时的记录，也就是窗口被激活、能正常接键盘的环境。您要在这样的桌面环境里做这一步，无头的平台（比如 `offscreen`）激活不了窗口，焦点的那几行不会出现：

```text
valueChanged: 12
focus: (none) -> font_size_spin
focus: font_size_spin -> increase_button
valueChanged: 13
valueChanged: 14
focus: increase_button -> font_size_spin
```

日志值得您停下来数一数。窗口里的控件一共有五个，焦点却只在两个能接键盘的控件之间转来转去，预览的文字和说明的文字从头到尾没进过圈。方向键您每按一次，日志里就多出了一条 `valueChanged`，预览文字的字号跟着走，第一卷连好的[信号与槽](/gui/01-first-window/02-first-signal-slot)在纯键盘的操作下一样工作。

## 默认的 Tab 顺序由什么决定

焦点为什么跳过了预览的文字，顺序又为什么偏偏是输入框在前面。咱们把答案分成两处来说。

第一处是每个控件自己的 `focusPolicy`。这个属性声明了控件愿不愿意接住键盘焦点，取值里带 `Qt::NoFocus` 的控件永远不进焦点链，Tab 走到它跟前的时候会直接越过去。`QLabel` 默认的取值就是 `NoFocus`，所以预览和说明两个标签都占不到 Tab 的一站。笔者把自己窗口里几个控件的策略值打了出来：

```text
policy: spin=15 button=11 label=0 window=0
```

`15` 对应的是 `Qt::WheelFocus`，`QSpinBox` 默认的取值就是它，键盘焦点和滚轮都要（滚轮的事第四篇再细说）。`11` 对应的取值是 `Qt::StrongFocus`，`QPushButton` 从样式里拿到这样的值。`0` 说的就是 `Qt::NoFocus`，所以两个标签都停在这一档里。咱们往下讲的次序，就照上面打出来的数值来。

第二处是顺序本身的来历。默认的次序 Qt 文档没有白纸黑字写成一条，咱们就用上面的日志把它对了出来：控件进焦点链的位置，跟着的是它们被创建出来的那一步。咱们窗口里的创建次序是预览文字、字号标签、字号输入框、增大按钮，于是能接焦点的两个控件排出来就是输入框在前、按钮在后。您把两个 `new` 的次序对调一下再跑一遍，日志里的圈就反着转了，这是最直接的核对办法。

要看清链上的次序还有个写代码的口子：在窗口子类里重写 `bool focusNextPrevChild(bool next)`，Tab 和 Shift+Tab 每次找下一站的时候都会经过它，咱们在里面打一条日志，链上的每一步就都有了名字。咱们下一篇改顺序的时候还要用它，到那一步再细讲它的行为。

## 现在您手里有什么

字号从 12 磅走到了 16 磅，您一下鼠标都没碰。纯键盘的这一趟也照出了界面里看不见的那一半操作顺序。标签是接不上焦点的，输入框被排在了按钮前面，这些都是写代码时的创建次序悄悄定好的。下一篇咱们接着问，默认的顺序不合您心意时该怎么改，还有标签旁边那个 `&` 号又是怎么一回事。
