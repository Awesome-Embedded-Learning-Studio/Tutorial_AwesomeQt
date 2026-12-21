---
title: "QAbstractButton 速查"
description: "QAbstractButton 怎么开可选中、四个信号各接什么样的活、连发和互斥怎么配，笔者按用法逐个讲。"
classes:
  - QAbstractButton
  - QButtonGroup
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QAbstractButton 速查

QAbstractButton 是各按钮控件的基类，您平时多半碰的是它的子类，不过 `setCheckable`、四个信号、`autoRepeat` 这些用法都是它定的，各子类里是通用的。笔者在本页按用法讲一遍，行为层面的机制放在了手册页里，本页您只看怎么用。

## 可选中：setCheckable 与 setChecked

按钮默认是触发式的，按一下发一个 `clicked` 就完了。您开了可选中，它就有了保持选中的能力，加粗、斜体这样的格式按钮用得着它：

```cpp
#include <QAbstractButton>

auto *btn = new QAbstractButton(this);
btn->setCheckable(true);
btn->setChecked(true);   // 程序里直接设选中态
```

`setChecked` 发的是 `toggled`，`clicked` 它是不发的，所以您在初始化时设默认值是不会误触用户的动作的。`isChecked()` 帮您读当前的状态。

## 四个信号，各接各的活

四个信号都是从基类发出的。您接用户的点击动作用 `clicked`，接选中状态的变化用 `toggled`，要按下那一刻的即时反馈才碰 `pressed` 和 `released`：

```cpp
connect(btn, &QAbstractButton::clicked, this, &Widget::onClicked);
connect(btn, &QAbstractButton::toggled, this, &Widget::onToggled);
```

`toggled` 和 `clicked` 都带了 `bool checked` 的参数。程序里您用 `click()` 模拟一次完整的点击，`animateClick()` 带了按下的动画，发出的也是 `clicked`。

## 按住连发：setAutoRepeat

数值加减的按钮，您开了 `autoRepeat`，用户按住不放它就连发 `clicked` 了：

```cpp
auto *plus = new QAbstractButton("+", this);
plus->setAutoRepeat(true);
plus->setAutoRepeatDelay(500);    // 按住 500 毫秒后开始连发
plus->setAutoRepeatInterval(80);  // 每 80 毫秒发一次
```

延迟和间隔的默认值是 300 毫秒和 100 毫秒。您一松手，连发就停了。

## 互斥：autoExclusive 或 QButtonGroup

一组按钮里您只要一个能选中，摆在您面前的是两条路。轻量的 `autoExclusive` 只取消同一个 parent 下的兄弟，您不用额外建对象：

```cpp
btnA->setAutoExclusive(true);
btnB->setAutoExclusive(true);
```

要跨容器分组、要按编号知道选了谁，您用 QButtonGroup，`addButton(btn, id)` 把按钮收进了组里，`idClicked(int)` 把编号递给您：

```cpp
auto *group = new QButtonGroup(this);
group->addButton(btnA, 0);
group->addButton(btnB, 1);
connect(group, &QButtonGroup::idClicked, this, &Widget::onChoice);
```

`checkedId()` 帮您读当前选中的编号，没有选中的时候它返回 -1。

## 继承它写自定义按钮

您直接继承 QAbstractButton，`paintEvent()` 是必须重写的，`hitButton()` 想把点击区做成圆形之类的形状也一并重写：

```cpp
class CircleButton : public QAbstractButton {
    Q_OBJECT
protected:
    void paintEvent(QPaintEvent *) override;
    bool hitButton(const QPoint &pos) const override;
};
```

绘制里您用 `isDown()`、`isChecked()`、`underMouse()` 读状态。`hitButton()` 不重写的话，命中区就是整个的矩形。

## 另见

- [手册：QAbstractButton](/beginner/03-qtwidgets/12-qabstractbutton-base)，四个信号的到场顺序、连发的机制和互斥的边界。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，对话框默认按钮和带菜单的按钮。
- [文档：QAbstractButton（Qt 6）](https://doc.qt.io/qt-6/qabstractbutton.html)，[QButtonGroup](https://doc.qt.io/qt-6/qbuttongroup.html)。
