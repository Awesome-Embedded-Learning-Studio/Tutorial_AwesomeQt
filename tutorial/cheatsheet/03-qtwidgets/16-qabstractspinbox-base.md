---
title: "QAbstractSpinBox 速查"
description: "QAbstractSpinBox 怎么设范围、步长和前后缀，怎么开只读、回绕和加速，两个信号接哪个，子类里能重写哪些函数，笔者按用法逐个讲。"
classes:
  - QAbstractSpinBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QAbstractSpinBox 速查

QAbstractSpinBox 是 QSpinBox、QDoubleSpinBox、QDateTimeEdit 共同的基类，范围、步长、只读和回绕的属性都声明在它的名下，您在哪个子类上调都一样。笔者在本页按用法把常用的 API 讲了一遍，表现为什么会这样的话，手册页里已经讲过了，本页您只看怎么用。

## 创建，连同数值框的基本属性

创建的时候您照子类来摆，基类本身是很少直接实例化的：

```cpp
#include <QSpinBox>

auto *spin = new QSpinBox(this);
spin->setRange(0, 100);        // 上下限一起定
spin->setSingleStep(5);        // 一步走多少
spin->setPrefix("$ ");         // 显示时挂在数字前面
spin->setSuffix(" 分");
spin->setValue(20);
```

`setPrefix` 和 `setSuffix` 挂的是显示文本，内部的值是不带它们的，您读值的时候用 `value()`。小数框多写了一句 `setDecimals(2)`，小数位就定下来了。特殊值您想显示成一句文案的话，用的是 `setSpecialValueText("自动")`，值等于最小值的时候它就顶替数字出现在框里。

## 只读、回绕和加速

只读、回绕和加速的开关都在基类上，您按场景挑着用：

```cpp
spin->setReadOnly(true);           // 用户敲不了键盘，步进也一起停
spin->setWrapping(true);           // 顶到最大回最小，循环步进
spin->setAccelerated(true);        // 按住箭头不放，步进越来越快
spin->setButtonSymbols(QAbstractSpinBox::NoButtons);  // 藏掉箭头，只留输入框
```

`NoButtons` 藏掉了箭头以后，方向键和滚轮照旧是能步进的，您界面紧凑的时候用它。

## 两个信号，接哪个看您要什么

valueChanged 跟着每一次值的变化走。editingFinished 响的时机您数得过来，用户按了 Enter，或者焦点离开了，各给您响一次（`qabstractspinbox.cpp:1055`、`qabstractspinbox.cpp:1200`）。您接哪个，看的是要实时跟变还是收尾确认：

```cpp
connect(spin, &QSpinBox::valueChanged, this, &SettingsDialog::onValueChanged);
connect(spin, &QDoubleSpinBox::editingFinished, this, &SettingsDialog::onEditDone);
```

您要在用户确认之后才提交，接的就是 editingFinished，槽里读 `value()` 拿到的是解释过了的值。您要实时跟着变的话，接的是 valueChanged，QSpinBox 上连的是带 `int` 参数的重载。

## 程序里动值

`setValue()` 设的是任意合法值，`stepUp()` 和 `stepDown()` 一次走的都是一步，多步的话您就调 `stepBy(int)`，正数是向上走的，负数是向下走的：

```cpp
spin->stepBy(3);        // 等于点三下上箭头
spin->interpretText();  // 框里的文本还没收尾，现在就解释一遍
```

`interpretText()` 在用户还没按 Enter 的时候就能把框里的文本收进值里，您在别的按钮的槽里要用框里的最新值，调的就是它。

## 子类里能重写的函数

您要做自定义数值框的话，扩展点是基类和子类各一层都有的：

```cpp
class HexSpinBox : public QSpinBox {
protected:
    QValidator::State validate(QString &text, int &pos) const override;
    void fixup(QString &text) const override;      // 收尾时修正非法文本
    void stepBy(int steps) override;               // 自定义一步走多少
    QString textFromValue(int val) const override; // 值转显示文本
    int valueFromText(const QString &text) const override;
};
```

`textFromValue` 和 `valueFromText` 的声明在 QSpinBox、QDoubleSpinBox 各自的层里，基类上是没有的，您直接继承 QAbstractSpinBox 的话要自己配一对。重写了 `stepBy()` 之后，范围钳位就归您管了，您别忘了自己处理边界。

## 另见

- [手册：QAbstractSpinBox](/beginner/03-qtwidgets/16-qabstractspinbox-base)，只读挡住了什么、editingFinished 在哪发出、步进值怎么算。
- [手册：QSpinBox 与 QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox)，整数与浮点微调框的用法。
- [文档：QAbstractSpinBox（Qt 6）](https://doc.qt.io/qt-6/qabstractspinbox.html)，[QSpinBox](https://doc.qt.io/qt-6/qspinbox.html)，[QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html)。
