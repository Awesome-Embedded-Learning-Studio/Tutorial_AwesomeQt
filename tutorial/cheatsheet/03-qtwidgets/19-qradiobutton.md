---
title: "QRadioButton 速查"
description: "QRadioButton 怎么创建、怎么分组、信号怎么挑、外观怎么改，笔者按用法逐个讲。"
classes:
  - QRadioButton
  - QButtonGroup
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QRadioButton 速查

QRadioButton 管的是“多个选项里挑一个”，您摆几个在同一个 parent 下它就互斥了。笔者在本页按用法把创建、分组、信号和样式讲一遍，它的表现为什么会这样，细节笔者放在手册页里讲了，本页您只看怎么写。

## 创建和默认选中

创建的时候您把文字和 parent 一起传进去，默认选中您用一句 `setChecked(true)`，读状态您就调 `isChecked()`：

```cpp
#include <QRadioButton>

auto *light = new QRadioButton("浅色主题", this);
auto *dark  = new QRadioButton("深色主题", this);
light->setChecked(true);

if (dark->isChecked()) { applyDarkTheme(); }
```

互斥的范围是同一个 parent，您想让两组各选各的，就给每组一个自己的容器。换文字您用 `setText()`，图标您用 `setIcon()`，这几个属性都是从 QAbstractButton 继承来的。

## 跨容器分组：QButtonGroup 和 addButton

按钮分散在几个容器里要互斥的话，您建一个组把它们收进去，组的 `exclusive` 出厂就是开着的：

```cpp
#include <QButtonGroup>

auto *group = new QButtonGroup(this);
group->addButton(light, 0);
group->addButton(dark, 1);
group->addButton(system, 2);
```

第二个参数是您自己定的整数 ID，用正数就能跟自动发的号错开，自动发号从 -2 起往更小的数走，-1 是保留的值，您不能用。`button(id)` 帮您按 ID 找回按钮，`checkedButton()` 拿当前选中的那个，`checkedId()` 拿它的 ID，一个都没选的时候它报 -1。您调 `removeButton()` 把按钮摘出组，摘的正好是选中项的话 `checkedId()` 就变成 -1 了，您写逻辑时要判它。按钮进了组之后互斥归组管，您 `setExclusive(false)` 之后同 parent 的也不互斥。

## 信号：toggled 接全部，idClicked 只认点击

笔者把两条信号分开说：`toggled(bool)` 在选中状态每次变化的时候都发，用户点的、程序设的、互斥连带熄灭的都算，您的槽里记得写 `if (checked)`。`clicked(bool)` 只在真正的点击之后发，程序设的选中惊动不了它：

```cpp
connect(dark, &QRadioButton::toggled, this, [this](bool checked) {
    if (checked) { applyDarkTheme(); }
});

connect(group, &QButtonGroup::idClicked, this, [this](int id) {
    statusLabel->setText(optionName(id));
});
```

组的信号是成对出现的，`idClicked(int)` 与 `buttonClicked(QAbstractButton*)` 的触发条件相同，参数一个带 ID 一个带指针的差别，`idToggled(int, bool)` 与 `buttonToggled` 的道理也一样。您要在初始化时设默认选中又不想触发业务逻辑的话，您把 `setChecked(true)` 写在 `connect` 之后连 `idClicked`，或者您连 `toggled` 靠 `if (checked)` 过滤也行。

## 选中与取消

选中您写 `setChecked(true)`，取消选中的按钮您点不掉，`setChecked(false)` 也是不管用的，这就是单选按钮的语义本身。您要“允许不选”的话，您加一个表示无的选项让用户自己挑，或者您 `setExclusive(false)` 之后自己管状态：

```cpp
group->setExclusive(false);   // 各按钮可以独立选中与取消
// 您用完记得 setExclusive(true) 切回去，它切回去不清理多余的选中
```

程序里模拟一次点击您调 `click()`，它发出的信号跟用户点的一样，`toggled` 与 `clicked` 一个不落全到您的槽里。

## 外观：::indicator 和 spacing

圆框的尺寸和颜色走 QSS 的 `::indicator` 子控件，圆靠 `border-radius` 等于宽度的一半，您忘了写它就是方的：

```cpp
radio->setStyleSheet(
    "QRadioButton::indicator { width: 18px; height: 18px;"
    "  border-radius: 9px; border: 2px solid #BDBDBD;"
    "  background-color: white; }"
    "QRadioButton::indicator:checked {"
    "  border-color: #1976D2; background-color: #1976D2; }"
    "QRadioButton::indicator:hover { border-color: #64B5F6; }"
    "QRadioButton { spacing: 8px; }");
```

`:checked` 与 `:hover` 两个伪状态管选中与悬停的样子，`spacing` 管圆框与文字的距离。圆里画小点的样式 QSS 是做不出来的，您用 `image:` 属性配两张图最省事。

## 常用 API 速览

| API | 干什么 |
| --- | --- |
| `setChecked(bool)` / `isChecked()` | 设与读选中状态 |
| `setAutoExclusive(bool)` | 同 parent 互斥的开关，QRadioButton 出厂开着 |
| `QButtonGroup::addButton(QAbstractButton*, int)` | 按钮进组并领 ID |
| `QButtonGroup::button(int)` / `checkedButton()` | 按 ID 找按钮 / 拿选中的 |
| `QButtonGroup::checkedId()` | 选中项的 ID，没选中报 -1 |
| `QButtonGroup::setExclusive(bool)` | 组互斥的开关，出厂开着 |
| `QButtonGroup::removeButton(QAbstractButton*)` | 把按钮摘出组 |
| `click()` | 程序里模拟一次完整的点击 |

## 另见

- [手册：QRadioButton](/beginner/03-qtwidgets/19-qradiobutton)，互斥归谁管、选中的按钮为什么点不掉、程序设的选中惊动谁。
- [文档：QRadioButton（Qt 6）](https://doc.qt.io/qt-6/qradiobutton.html)，[QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html)。
