---
title: "QKeySequenceEdit 速查"
description: "QKeySequenceEdit 怎么创建、怎么连信号拿值、怎么设默认值、怎么和 QAction 联动并查冲突，笔者按用法逐个讲。"
classes:
  - QKeySequenceEdit
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QKeySequenceEdit 速查

QKeySequenceEdit 是让用户录快捷键的录入框，用户把组合键按了下去，它把录到的序列显示出来，您拿值去设 QAction。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、冲突和跨平台的细节，都放在手册页里了，本页您只看怎么用。

## 创建，读取当前的值

您创建的时候把父对象传进去，读当前的序列用 `keySequence()`：

```cpp
#include <QKeySequenceEdit>

auto *edit = new QKeySequenceEdit(this);
QKeySequence current = edit->keySequence();
edit->setClearButtonEnabled(true);  // 框尾出现清除按钮
```

`setClearButtonEnabled(true)` 打开的清除按钮一点，文本就变空了，整条序列也跟着清空了。您在程序里调 `clear()`，做的是同一件事，它的效果等同于 `setKeySequence(QKeySequence())`。

## 用户录完，keySequenceChanged 把值送来

用户录完了一次，`keySequenceChanged` 就把新的 QKeySequence 送进您的槽，您拿它去更新 QAction：

```cpp
connect(edit, &QKeySequenceEdit::keySequenceChanged,
        this, [this](const QKeySequence &seq) {
    if (seq.isEmpty()) {
        qDebug() << "快捷键已清除";
    } else {
        m_saveAction->setShortcut(seq);
        qDebug() << seq.toString(QKeySequence::NativeText);
    }
});
```

用户按 Escape 或 Backspace 清除的时候，送来的是空序列，您接住空值，把动作的快捷键撤掉就行。判断空不空的活用 `isEmpty()` 来做。

## 设默认值，setKeySequence

打开设置页面的时候，您把动作当前的快捷键设进框里给用户看：

```cpp
edit->setKeySequence(QKeySequence::Save);   // 标准键，跨平台自动适配
edit->setKeySequence(QKeySequence("Ctrl+Shift+S"));
```

两条路都是通的，标准键的写法在各平台自动落对位置，字符串的写法适合自定义的组合。您要注意 `setKeySequence()` 也会发出 `keySequenceChanged`，初始化的赋值会过一遍您的槽，您想让初始化安静，就在设完了值之后再连接信号，或者用您的标志位过滤。

## 联动 QAction，冲突自己查

完整的配置流程是三步，您从动作的 `shortcut()` 里读出值设进框，用户改了之后拿新值，查过了冲突再设回动作：

```cpp
bool conflict = false;
for (auto *other : m_allActions) {
    if (other != action && !seq.isEmpty()
            && other->shortcut() == seq) {
        conflict = true;
    }
}
if (conflict) {
    QMessageBox::warning(this, "快捷键冲突", "已被其他操作使用。");
    edit->setKeySequence(action->shortcut());
} else {
    action->setShortcut(seq);
}
```

咱们查冲突的时候，`==` 比的是整条序列的精确相等，前缀的关系它查不出来，全量的比对要用 `matches()`，多快捷键的动作要用 `shortcuts()` 扫全。

## 常用项速览

常用的项咱们列成表，您照着查：

| 函数或属性 | 干什么 | 效果 |
| --- | --- | --- |
| `keySequence()` | 读当前的序列 | 返回用户录入或您设置的值 |
| `setKeySequence()` | 设序列 | 框里刷新，发出 `keySequenceChanged` |
| `clear()` | 清空 | 序列变空，等同于设空序列 |
| `keySequenceChanged` | 录入变化的信号 | 每次值变，把新序列送进槽 |
| `editingFinished` | 录制收尾的信号 | 只有用户录完才发，程序赋值不发 |
| `setMaximumSequenceLength()` | 调序列上限 | 默认 4，范围 1 到 4，收到 1 只录单段 |
| `setFinishingKeyCombinations()` | 换收尾键 | 默认 Tab 和 Backtab 收尾 |
| `setClearButtonEnabled()` | 开清除按钮 | 点一下整条序列清空 |

## 另见

- [手册：QKeySequenceEdit](/beginner/03-qtwidgets/26-qkeysequenceedit)，录制收尾的时序、前缀冲突和跨平台对调。
- [文档：QKeySequenceEdit（Qt 6）](https://doc.qt.io/qt-6/qkeysequenceedit.html)，[QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html)。
