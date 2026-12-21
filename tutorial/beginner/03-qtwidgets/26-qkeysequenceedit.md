---
title: "QKeySequenceEdit：快捷键的录制、收尾与冲突"
description: "录制为什么从第一颗键就把旧值清掉，录到一半点走算不算数，收尾的信号谁早谁晚，多键序列的上限，跨平台的 Ctrl 与 Meta 对调，冲突检测要在设上去之前做。行为对照 Qt 6.9.1 源码。"
classes:
  - QKeySequenceEdit
  - QKeySequence
  - QAction
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QKeySequenceEdit：快捷键的录制、收尾与冲突

QKeySequenceEdit 管的是快捷键的录入，您把组合键按下去，它把您按的组合收成一个 QKeySequence，显示在框里给您看。把序列绑定到动作上的活归 QAction 和 QShortcut，它只负责把值交到您手里。创建它您只要几行：

```cpp
#include <QKeySequenceEdit>

auto *edit = new QKeySequenceEdit(this);
edit->setKeySequence(QKeySequence::Save);
connect(edit, &QKeySequenceEdit::keySequenceChanged,
        this, [this](const QKeySequence &seq) {
    m_saveAction->setShortcut(seq);
});
```

框子的样子像行编辑框，其实外壳是个 QWidget，里面的行编辑框把焦点让给了外壳（`qkeysequenceedit.cpp:40`），按键事件全归控件自己的 `keyPressEvent` 处理（`qkeysequenceedit.cpp:308`）。下面咱们顺着录制、收尾、冲突和跨平台的次序走。

## 第一颗键落下时，旧值就已经没了

您给录入框设了 Ctrl+S，用户点进去按了一下 Ctrl，反悔了，点去了别的控件。这时框里是空的，原来的绑定也跟着没了。

咱们在源码里能看到这样一条路。`keyPressEvent` 见到头一颗键的时候，`prevKey` 的值还是 -1，它在这里调了 `clear()`，把原来的序列清空（`qkeysequenceedit.cpp:319–321`）。修饰键单独按下是不记进序列的，Ctrl、Shift、Alt、Meta 和认不出的键都停在返回的那一段（`qkeysequenceedit.cpp:325–331`），框里的显示连变都不会变。所以按了一下 Ctrl 再离开，序列就只剩空值了。

您的恢复逻辑要写在 `editingFinished` 的槽里，检查到 `keySequence()` 为空的时候，把旧值放了回去。配套示例里的恢复默认按钮是现成的样板，您打开 `shortcut_config_window.cpp` 就能找到。

## 录到一半点走，半截值也算数

您录到一半把焦点移走了，比如 Ctrl+S 已经入了库、框里显示着等待续接的样子，这时候控件照样收尾了。焦点离开走的是 `focusOutEvent`，它调的是 `finishEditing`（`qkeysequenceedit.cpp:412–418`），弹窗引起的切换是唯一的例外，弹窗的原因不算离开（`qkeysequenceedit.cpp:415`）。

收尾是唯一的出口。`finishEditing` 进去做了两件事，把行编辑框的文本按当前的序列重写、占位符也放回了原处，然后又连发了两条信号（`qkeysequenceedit.cpp:74–81`）。咱们看到半截的序列在这里被当成了正式的值提交，您的槽里拿到它，就把它设上了动作。

所以您的弹窗逻辑里等不到 `editingFinished`，录制就一直悬着收不了尾。您想要用户确认之后再生效，确认就得放在您自己的流程里，别指望序列在焦点离开后就作废了。

## 收尾的路有四条，两条信号分了工

能把录制送进 `finishEditing` 的路径，咱们数出来是四条：

| 收尾的路 | 出处 |
| --- | --- |
| 按下收尾键，Tab 和 Backtab 默认在列表里 | `qkeysequenceedit.cpp:312–315` |
| 最后一颗键松开后过了一秒，计时器到点收尾 | `qkeysequenceedit.cpp:386–391`、`qkeysequenceedit.cpp:398–407` |
| 录满上限，立即收尾 | `qkeysequenceedit.cpp:386–391` |
| 焦点离开 | `qkeysequenceedit.cpp:412–418` |

计时是从松开的一刻起算的，用户按住了不放，录制就一直悬着收不了尾。收尾键的列表是公开的属性，`setFinishingKeyCombinations` 改的就是它（`qkeysequenceedit.cpp:217–229`），您想让 Tab 不再收尾，换掉列表里的键就行。

两条信号的发法分了工。`finishEditing` 一进来就把行编辑框重写了，然后发了 `keySequenceChanged`，跟着发了 `editingFinished`（`qkeysequenceedit.cpp:78–80`）。程序里调 `setKeySequence` 的时候，发出的只有 `keySequenceChanged`，`editingFinished` 是不发的（`qkeysequenceedit.cpp:231–257`，发射的位置在 `qkeysequenceedit.cpp:257`）。所以咱们在 `editingFinished` 的槽里调 `setKeySequence` 恢复旧值，它不会把您的槽再触发一遍，恢复逻辑放这里是稳的。反过来的话，“这是用户录完的值”这样的判定挂到 `keySequenceChanged` 上就没有依据了，程序赋值也会过一遍您的槽。

## 多键序列默认能录四段

Ctrl+K、Ctrl+C 这样的两段序列，您不设任何属性，控件也把这样的序列录得下来。管上限的是 `maximumSequenceLength` 属性，默认的值是 4，合法的范围是 1 到 4（`qkeysequenceedit.cpp:174–197`），文件头部的一条编译期检查把最大值 4 确定下来（`qkeysequenceedit.cpp:12`）。没录满的时候，框里显示出来的就是“Ctrl+K, ...”这样的等待形态（`qkeysequenceedit.cpp:371–374`），下一颗键续了上来，或者等一秒把已有的段落收尾。

属性的两处边界要留神。越界的值不抛异常，打了一条警告之后旧值保留（`qkeysequenceedit.cpp:188–196`），您传 0 或者 8 都等于白设了。您把上限往小调，已有的超长序列就当场截断了（`qkeysequenceedit.cpp:198–203`）。普通桌面应用的快捷键配置里，单段组合占了绝大多数，您把上限收到 1，设置面板就更可控了。

## 冲突要在设上去之前查，`==` 查不出前缀

您把保存和撤销都设成了 Ctrl+S，两个动作都挂上了同一个键，界面上的提示却一条都没有。Qt 的分发层面有兜底，兜底保证的只是不出乱子，不保证您的键能用，所以面板要在应用新值之前自己查。

查法上有一处是容易漏的。`==` 比的是整条序列的精确相等，Ctrl+S 和两段的 Ctrl+K、Ctrl+C 互不相等，可它们是前缀的关系，快捷键的分发认前缀。`matches()` 才看得见这样的关系，方向上有咱们要留意的细节，短的序列比长的序列才给 PartialMatch，反着比就直接返回 NoMatch 了（`qkeysequence.cpp:1354–1360`），所以您的扫描要两个方向都做。检查的面也要扫全，`shortcut()` 返回的只是列表里的头一个（`qaction.cpp:343–350`），别的动作挂了多个快捷键的时候，全量的比对要用 `shortcuts()`。

配套示例走的是精确相等的检查，前缀的冲突它查不出来，您把比较换成 `matches()` 的判断，面板就能报出来了。

## Ctrl 在 Apple 平台落在 Command 键上

字符串里的修饰键名，解析表认的是 Ctrl、Shift、Alt、Meta 这几个拉丁名（`qkeysequence.cpp:1071–1078`），Cmd 是不在表里的，写了“Cmd+S”的段落解析出来是无效的键。您想让用户按 Command，写的该是 Ctrl。

这是 Apple 平台的对调规则。解析侧建修饰键表的时候会查 `AA_MacDontSwapCtrlAndMeta` 属性（`qkeysequence.cpp:1049–1058`），默认是对调的，“Ctrl”落在键盘的 Command 键上，“Meta”落在了 Control 键上。您写一遍快捷键的描述，到了 macOS 上自动落在对的位置，您把属性设回去，适配也就关了。跨平台的路上还有更省事的一档，`QKeySequence(QKeySequence::Save)` 这样的标准键构造，保存、撤销、复制在各平台都自动落到位了，示例的默认值用的全是它。

存储和显示的格式要分开选。`toString()` 的默认参数是 PortableText（`qkeysequence.h:141`），拿它写进了配置文件，哪台机器读回都认得了。显示给用户看的时候要显式地给 NativeText，菜单栏上出来的是平台的符号组合。字符串构造函数的默认却是 NativeText（`qkeysequence.h:121`），您读回存档的时候，用 `fromString` 带上 PortableText 是最稳的。

## 跑一跑配套的工程

您跑入门示例，见到的是一个快捷键配置面板的窗口，菜单栏里放了三个动作，中间的表单里每个动作配了一个录入框，底部是触发日志的区域。

```bash
cmake -S src/examples/beginner/03-qtwidgets/26-qkeysequenceedit-beginner -B build/26-qkeysequenceedit-beginner
cmake --build build/26-qkeysequenceedit-beginner
./build/26-qkeysequenceedit-beginner/26-qkeysequenceedit-beginner
```

- 您点进“保存”的那一行，按下 Ctrl+Shift+S，框里就显示出新的序列了，日志里也多了一条“保存 快捷键已更新为”的记录。您再按 Ctrl+S 想改回去，面板弹出冲突的提示，框里的值恢复成改过的值。
- 您按菜单里的“关闭”或者它的快捷键，日志里多了一条“[触发] 关闭”的记录。
- 您点“恢复默认快捷键”的按钮，三个录入框回到了出厂的值，日志里也多了一条恢复的记录。

## 另见

- [速查：QKeySequenceEdit](/cheatsheet/03-qtwidgets/26-qkeysequenceedit)，创建、信号和冲突检测的速查卡。
- [手册：QLineEdit](/beginner/03-qtwidgets/22-qlineedit)，单行文本输入框的用法。
- [教程：允许用户重设快捷键：QKeySequenceEdit 与冲突提示](/gui/08-window-commands-dialogs/05-qkeysequenceedit-shortcuts)，改键前扫一遍已有命令的写法。
- [教程：菜单、工具栏和快捷键共用一条 QAction 命令](/gui/08-window-commands-dialogs/02-qaction-shared-commands)，一处改、处处生效的命令组织。
- [文档：QKeySequenceEdit（Qt 6）](https://doc.qt.io/qt-6/qkeysequenceedit.html)，[QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html)，[QAction](https://doc.qt.io/qt-6/qaction.html)。
