---
title: "QColorDialog 速查"
description: "QColorDialog 怎么弹出来、怎么带透明度、怎么做实时预览、怎么预置自定义色格，笔者按用法逐个讲。"
classes:
  - QColorDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QColorDialog 速查

QColorDialog 是标准对话框里的取色器，您弹一个出来，用户挑完了颜色，您就拿到了一个 QColor。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、哪一步会出事，笔者都放在了手册页里，本页您只看怎么用。

## 弹一个取色器

用户点了“选择颜色”这样的按钮，您就调静态的 `getColor()`，选完了它返回选中的颜色，取消了返回的是无效颜色，您拿 `isValid()` 就能把两种情况分开：

```cpp
#include <QColorDialog>

QColor color = QColorDialog::getColor(
    currentColor, this, "选择颜色");
if (color.isValid()) {
    applyColor(color);   // 取消时这里不进
}
```

初始颜色走的是第一个参数，您传当前的值进去，对话框弹出时就预选了它。标题您传了空字符串，用的就是出厂的默认标题。

## 挑带透明度的颜色

效果要半透明的时候，您就在 options 里带上 `ShowAlphaChannel`，对话框里多出了 alpha 的调节，选完的透明度在 `color.alpha()` 里：

```cpp
QColor color = QColorDialog::getColor(
    QColor(255, 0, 0, 128),
    this, "选择透明颜色",
    QColorDialog::ShowAlphaChannel);
```

初始色带了 alpha 也要您开这枚选项，不开它就被按不透明的处理了。

## 做实时预览的面板

拖动时就要看到效果的场景，您构造一只对话框的实例，把 `currentColorChanged` 连上了，用户拖了色轮它就发：

```cpp
auto *dlg = new QColorDialog(this);
dlg->setOption(QColorDialog::NoButtons);
connect(dlg, &QColorDialog::currentColorChanged,
        this, &MainWindow::onColorChanged);
dlg->show();
```

`NoButtons` 去掉的是 OK 和 Cancel，面板就靠窗口的关闭退出了。面板的产出您读 `currentColor()`，`colorSelected` 在这套玩法里是等不来的。

## 预置自定义色格

常用的颜色想一开就在格子里的，您就在弹框以前调静态的 `setCustomColor()`，索引的合法范围是 0 到 `customCount() - 1`：

```cpp
QColorDialog::setCustomColor(0, QColor("#FF6B6B"));
QColorDialog::setCustomColor(1, QColor("#4ECDC4"));
int n = QColorDialog::customCount();   // 16
```

写进去的色是全进程共享的，应用里所有的取色框都看得见它。索引出了范围，写入就不生效了，您也看不到警告。

## 程序里定对话框的选项

您要在对话框显示以前设选项，`setOptions()` 一次设的是整组，`setOption()` 翻的是一枚，`testOption()` 问的也是一枚：

```cpp
dlg->setOptions(QColorDialog::ShowAlphaChannel
                | QColorDialog::DontUseNativeDialog);
bool on = dlg->testOption(QColorDialog::NoButtons);
```

选项要您在显示以前设好，显示中途再设就不保证立刻见效了。`DontUseNativeDialog` 强制用的是 Qt 自绘的那版，您要用信号或者自定义色格这些特性，带上它是最稳的。

| 选项 | 作用 |
| --- | --- |
| `ShowAlphaChannel` | 亮出 alpha 的调节，允许挑半透明色 |
| `NoButtons` | 去掉 OK 和 Cancel，做实时预览的面板 |
| `NoEyeDropperButton` | 藏掉屏幕取色的吸管按钮 |
| `DontUseNativeDialog` | 强制用 Qt 自绘的对话框 |

## 另见

- [手册：QColorDialog](/beginner/03-qtwidgets/64-qcolordialog)，取消的空颜色、透明度通道和实时预览的机制。
- [文档：QColorDialog（Qt 6）](https://doc.qt.io/qt-6/qcolordialog.html)。
