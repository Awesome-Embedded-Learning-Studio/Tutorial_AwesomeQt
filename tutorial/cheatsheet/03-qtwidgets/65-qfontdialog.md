---
title: "QFontDialog 速查"
description: "QFontDialog 怎么一行代码选字体、怎么用对话框对象细调、怎么接实时预览、怎么用选项过滤，笔者按用法逐个讲。"
classes:
  - QFontDialog
  - QFont
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QFontDialog 速查

QFontDialog 是挑字体的标准对话框，您把字族、字号、粗体斜体在一个界面里调完，它就交回一只完整的 QFont 了。笔者在本页按用法把它的 API 讲一遍，开头是静态函数的一行选字体，往后依次讲的是对话框对象、实时预览和选项过滤的用法。行为和机制的来历，笔者都放在手册页里了，本页您只看怎么用。

## 一行代码选字体：getFont

要弹一只模态的字体对话框，`getFont()` 一行就够了，`ok` 告诉您用户点的是确定还是取消：

```cpp
#include <QFontDialog>

bool ok = false;
QFont font = QFontDialog::getFont(&ok, m_edit->font(), this,
                                  QStringLiteral("选择正文字体"));
if (ok)
    m_edit->setFont(font);
```

初始字体有它的参数位，对话框弹出的时候就预选了它。标题也有自己的参数位，您不传的话 Qt 给的是默认的。`ok` 为假时交回的是初始字体，所以这句 `if (ok)` 是不能省的，省了它的话，用户点取消也会改掉字体了。

## 用对话框对象细调：setCurrentFont 与 selectedFont

要设选项、连信号、自己控制模态的话，您就实例化一只 QFontDialog，初始字体的事交给 `setCurrentFont()` 来设：

```cpp
QFontDialog dialog(this);
dialog.setWindowTitle("选择正文字体");
dialog.setCurrentFont(m_edit->font());

if (dialog.exec() == QDialog::Accepted)
    m_edit->setFont(dialog.selectedFont());
```

`selectedFont()` 返回的是用户点确定时的字体，`currentFont()` 返回的是对话框里此刻显示的字体，它开着的时候就能读，配 `currentFontChanged` 用的就是它。咱们平时接实时刷新，连的就是后者。

## 实时预览：NoButtons 加 currentFontChanged

浮动面板式的预览靠三样拼出来，NoButtons 选项藏掉了按钮，`show()` 而不是 `exec()` 保持非模态，`currentFontChanged` 一发您就刷预览：

```cpp
auto *dlg = new QFontDialog(this);
dlg->setOption(QFontDialog::NoButtons);
connect(dlg, &QFontDialog::currentFontChanged, this,
        [this](const QFont &f) { m_edit->setFont(f); });
dlg->show();
```

只接定稿不用预览的话，您连 `fontSelected`，用户点确定的时候它发一次。`open(receiver, member)` 是个便捷的口子，它替您把槽接在的正是 `fontSelected` 上，对话框关掉时就自动断开了。

## 用选项过滤列表：ScalableFonts 与 MonospacedFonts

想只留等宽字体的话，您用 `setOption()` 亮 MonospacedFonts，想只留可平滑缩放的字体就亮 ScalableFonts：

```cpp
QFontDialog dialog(this);
dialog.setOption(QFontDialog::MonospacedFonts);
```

六个选项组成的是两对掩码，NoButtons 与 DontUseNativeDialog 凑成了一对，ScalableFonts 与 NonScalableFonts 凑成了另一对，MonospacedFonts 与 ProportionalFonts 凑成了最后一对，每一对的两位同亮时过滤就不起作用了。选项要在显示以前就设好了，显示中途改的话，Qt 是不保证当场生效的。支持哪种书写系统的字体不用您筛，对话框左下角的 Writing System 下拉框选一项，字族列表就当场收窄了。

## 另见

- [手册：QFontDialog](/beginner/03-qtwidgets/65-qfontdialog)，取消时交回什么、两对掩码怎么过滤、NoButtons 混进 getFont 出什么怪结果。
- [文档：QFontDialog（Qt 6）](https://doc.qt.io/qt-6/qfontdialog.html)，[QFont](https://doc.qt.io/qt-6/qfont.html)。
