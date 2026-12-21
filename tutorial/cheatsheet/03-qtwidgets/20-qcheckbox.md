---
title: "QCheckBox 速查"
description: "QCheckBox 怎么创建、怎么开三态、程序里怎么设和读状态、信号连哪个，笔者按用法逐个讲。"
classes:
  - QCheckBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QCheckBox 速查

QCheckBox 是互不牵连的开关框，您勾上哪个，程序就收到哪个的通知。本页按用法把它的 API 过一遍，表现为什么这样、哪一步会出事，都收在了手册页里，您在本页只看怎么用。

## 创建，连同三态开关

您创建的时候把文字和父对象一起传进去，释放就跟着父对象走了：

```cpp
#include <QCheckBox>

auto *wrap = new QCheckBox("自动换行", this);
wrap->setTristate(true);   // 要半选才写
connect(wrap, &QCheckBox::checkStateChanged, this,
        &SettingsDialog::setWrap);
```

setTristate(true) 打开的是第三态半选，不写的话框是两态的，您点它只在选中和未选中之间翻。

## 设状态和读状态

程序里写状态您用 setCheckState()，读的时候用 checkState()。可取的值是 Qt::Unchecked、Qt::PartiallyChecked、Qt::Checked，您要半选就写 setCheckState(Qt::PartiallyChecked)，setChecked(bool) 走的只有两端，半选是保不住的。

没开 tristate 的框，半选也是设得进去的，设完它就进了三态模式，不想要的话您补一句 setTristate(false)。

## 信号连哪个

框的状态变了，checkStateChanged(Qt::CheckState) 和 toggled(bool) 都会给您发一遍，旧信号 stateChanged(int) 自 6.9 起标了废弃，新代码您别用它。两态的框您连 toggled(bool) 就够了，三态的连 checkStateChanged(Qt::CheckState)，靠它您分得清半选。

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `checkStateChanged` | 状态变了就发，三态才用得上 | `Qt::CheckState` |
| `toggled` | 和 `checkStateChanged` 同时发 | `checked` |
| `stateChanged` | 旧的伴生信号，6.9 起废弃 | `int` |

## 程序里模拟一次点击

`click()` 在代码里替您模拟一次完整的点击，信号照按下松开的次序走，您用 `animateClick()` 还能看到按下去的过程。`toggle()` 做的是翻转，它的效果和 `setChecked(!isChecked())` 是一样的。

## 另见

- [手册：QCheckBox](/beginner/03-qtwidgets/20-qcheckbox)，点一下状态怎么走、半选和 isChecked 的关系、setChecked 为什么保不住半选。
- [文档：QCheckBox（Qt 6）](https://doc.qt.io/qt-6/qcheckbox.html)，[QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)。
