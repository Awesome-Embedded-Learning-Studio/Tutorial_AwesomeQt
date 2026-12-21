---
title: "QPushButton 速查"
description: "QPushButton 怎么创建、怎么设成对话框的默认按钮、怎么挂菜单、怎么改图标和外观，笔者按用法逐个讲。"
classes:
  - QPushButton
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPushButton 速查

QPushButton 是表单和对话框底部常见的按钮，您按一下，它发出的信号就是 `clicked`，您就让程序去做一件事。笔者在本页按用法把它的 API 讲一遍，开头是创建和几个最常改的属性，往后依次是信号、默认按钮、菜单和外观的用法。它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同最常改的几个属性

创建的时候把文字和父对象一起传进去，按钮就交给了父对象管，您不用管它的释放：

```cpp
#include <QPushButton>

auto *ok = new QPushButton("确定", this);
ok->setIcon(QIcon::fromTheme("dialog-ok"));
ok->setIconSize(QSize(20, 20));
ok->setShortcut(QKeySequence("Ctrl+Return"));
```

`setIcon` 挂的图标画在文字左边，图标的大小由 `setIconSize` 来定。`setShortcut` 给按钮配的是快捷键，用户按了它，按钮发出的就是 `clicked`（`qabstractbutton.cpp:119–121`），和您用鼠标点一下是同一个信号。您在上面改到的文字、图标、图标尺寸和快捷键，四个属性都是从 QAbstractButton 继承来的（`qabstractbutton.h:26–38`），读的时候您用 `text()`、`icon()`、`iconSize()`、`shortcut()`。

## 四个信号，平时连的是 clicked

QPushButton 自己是没有声明信号的，您能连的四个都是从 QAbstractButton 继承来的（`qabstractbutton.h:89–92`）。`pressed` 在鼠标按下去的那一刻发出，`released` 在松开的时候发出，`clicked` 要等到按下和松开都落在了按钮上才发出，程序里调 `click()` 和 `animateClick()` 发出的也是它。您平时接用户的操作，连的是 `clicked`：

```cpp
connect(ok, &QPushButton::clicked, this, &SettingsDialog::accept);
```

`toggled` 只对设了 `setCheckable(true)` 的按钮才有意义，它带的参数告诉您选中了没有。`clicked` 也带了一个 `bool checked` 参数，不过普通按钮上它恒为 `false`，您不接就是了。

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `pressed` | 鼠标按在按钮上，或键盘按下触发键 | 无 |
| `released` | 按下之后松开 | 无 |
| `clicked` | 按下之后在按钮上松开，或按了快捷键，或 `click()`、`animateClick()` 被调用，或对话框里按回车触发了默认按钮 | `checked` |
| `toggled` | 可检查按钮的选中状态变了 | `checked` |

## 对话框里的默认按钮：setDefault 和 setAutoDefault

在对话框里按回车的时候，Qt 会去找当前的默认按钮，找到了就点它。您用 `setDefault(true)` 指定哪一个：

```cpp
auto *okBtn = new QPushButton("确定", dialog);
auto *cancelBtn = new QPushButton("取消", dialog);
okBtn->setDefault(true);   // 按回车等于点确定
```

只写了 `setDefault(true)` 还不够。QPushButton 另有一个 `autoDefault` 的属性（`qpushbutton.h:23`），按钮的父链上有 QDialog 时它默认是 `true`，意思是焦点落在了哪个按钮上，哪个按钮就临时升为那个对话框的默认按钮，焦点移走了再还回去。您想让默认按钮固定住不随焦点变，就把其他按钮的 `autoDefault` 关掉：

```cpp
cancelBtn->setAutoDefault(false);
```

两个属性都是只在 QDialog 里起作用的，普通窗口里的回车是不点按钮的，您按空格才点。

## 带菜单的按钮：setMenu

`setMenu` 给按钮挂的是一个 QMenu，按钮的右边会多画一个下拉箭头，用户点一下按钮弹的是菜单（`qpushbutton.cpp:510–511`）。`setMenu` 不接管菜单的归属（`qpushbutton.cpp:513`），您创建菜单的时候把父对象写成按钮，菜单的释放就跟着按钮走：

```cpp
auto *menu = new QMenu(ok);
menu->addAction("保存", this, &MainWindow::saveFile);
menu->addAction("另存为", this, &MainWindow::saveAs);
ok->setMenu(menu);
```

`menu()` 读回挂着的菜单。`showMenu()` 让您在代码里把菜单弹出来，菜单关掉了之后这个函数才返回。

## 扁平按钮：setFlat

您调了 `setFlat(true)`，按钮平时就不画背景和边框了，按下或选中的时候才画，工具栏风格的界面常用它：

```cpp
auto *copy = new QPushButton(QIcon::fromTheme("edit-copy"), this);
copy->setFlat(true);
copy->setToolTip("复制");
```

`flat` 只影响的是绘制，不改变按钮的建议尺寸。您要是给按钮设了样式表，绘制就归样式表管了，`flat` 就不再起作用了。

## 其他常用函数

`click()` 在程序里模拟的是一次完整点击，依次发出的信号是 `pressed`、`released`、`clicked`。`animateClick()` 做的是同一件事，只是松开的时刻晚了一百毫秒，界面上能看到按下去的过程。`setAutoRepeat(true)` 让按钮按住不放的时候连发 `clicked`，起始延迟和间隔是两个属性定的，`autoRepeatDelay` 管的是起始延迟，`autoRepeatInterval` 管的是间隔，默认的值是 300 毫秒和 100 毫秒（`qabstractbutton.cpp:30–31`），您拿它做长按连续加的输入框按钮就够用了。这些函数的声明在 `qpushbutton.h:36–51` 和 `qabstractbutton.h:62–86`。

## 另见

- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，显示之后才关 autoDefault 会怎样、带菜单的按钮点不点得出 clicked、flat 在 Fusion 和样式表下怎么画。
- [文档：QPushButton（Qt 6）](https://doc.qt.io/qt-6/qpushbutton.html)，[QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)。
