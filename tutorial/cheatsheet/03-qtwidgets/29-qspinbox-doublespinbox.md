---
title: "QSpinBox / QDoubleSpinBox 速查"
description: "QSpinBox 和 QDoubleSpinBox 怎么创建、怎么设范围步进、怎么配前缀后缀和小数位、怎么接信号，咱们按用法逐个讲。"
classes:
  - QSpinBox
  - QDoubleSpinBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSpinBox / QDoubleSpinBox 速查

QSpinBox 管的是整数，QDoubleSpinBox 管的是小数，两个类都是带上下箭头的数字输入框、API 也是同一套。笔者在本页按用法把它们过一遍，行为和机制都写在了手册页里，本页您只看怎么用。

## 创建，设好范围和显示

```cpp
#include <QSpinBox>

auto *widthSpin = new QSpinBox(this);
widthSpin->setRange(1, 4096);   // 出厂范围只有 (0, 99)
widthSpin->setSingleStep(10);   // 每点一次箭头 ±10，出厂是 1
widthSpin->setSuffix(" px");    // 显示成 "1024 px"
widthSpin->setValue(1920);
```

您写 `setRange(min, max)` 一句就顶了两句，范围不设的话用户敲进去的 1000 也只存得下 99。范围之外还有一道自动的收回，超出边界的值会被压回最近的边界。

## 前缀后缀和 cleanText

您用 `setPrefix()` 和 `setSuffix()` 在数值前后挂固定的文本、改的只是显示，`value()` 返回的数不带它们：

```cpp
auto *priceSpin = new QDoubleSpinBox(this);
priceSpin->setRange(0.0, 99999.99);
priceSpin->setPrefix("$ ");
priceSpin->setDecimals(2);      // 显示成 "$ 29.99"
```

您要看显示出来的完整文本用 `text()`，`cleanText()` 返回的是剥掉前后的纯数值文本。

## setValue 和 value

您用 `setValue()` 设值、`value()` 读值，类型是跟着控件走的，QSpinBox 用的是 int，QDoubleSpinBox 用的是 double：

```cpp
scaleSpin->setRange(0.1, 5.0);
scaleSpin->setValue(8.0);
scaleSpin->value();   // 拿到的是 5.0，被收回上界
```

传进去的数超出范围会被静默压回边界、也不报错，您设完以后要用 `value()` 复核。QDoubleSpinBox 还会按 `decimals` 把您传入的数四舍五入，咱们把 `decimals` 设成 3，`setValue(3.14159)` 之后拿到的是 3.142。

## setDecimals 控制小数位

您用 `setDecimals(int)` 定显示和解释的小数位数，不足的补零、超出的舍去，出厂的值是 2：

```cpp
auto *scaleSpin = new QDoubleSpinBox(this);
scaleSpin->setDecimals(1);
scaleSpin->setSingleStep(0.1);
```

参数的上限是 323。您改了位数，范围和已存的值会跟着一起重新舍入，所以位数的设置要放在设初值以前。`setGroupSeparatorShown(true)` 能把大数显示成千位分隔的样子，显示了 `12,345.67` 这样带分隔的数。

## 步进和大步进

您点箭头和按上下键走的是 `singleStep()`，按 PageUp 和 PageDown 的话一次走十格：

```cpp
spin->setSingleStep(10);
spin->setStepType(QAbstractSpinBox::AdaptiveDecimalStepType);
// 实际步长按当前值的量级取 10 的幂，千位附近一格就是 100
```

范围大而步进小的场合用自适应步型，或者您按业务含义自己定。

## 信号：valueChanged、textChanged、editingFinished

接用户的输入，咱们平时连的是 `valueChanged(int)` 或 `valueChanged(double)`：

```cpp
connect(widthSpin, &QSpinBox::valueChanged, this, &PreviewWidget::refresh);
```

`textChanged(QString)` 和它是一起发的，带的是前后缀都在的显示文本。`keyboardTracking` 出厂是开着的，每敲一个合法的字符信号就发一次，您要改完才生效就写 `setKeyboardTracking(false)`。`editingFinished()` 在回车或者失去焦点、编辑收尾的时候发，收尾要做校验的话就连它。

## 另见

- [手册：QSpinBox / QDoubleSpinBox](/beginner/03-qtwidgets/29-qspinbox-doublespinbox)，每敲一个字信号就发的原因、超范围的值怎么被收回、输入到一半的文本什么时候生效。
- [手册：QAbstractSpinBox](/beginner/03-qtwidgets/16-qabstractspinbox-base)，只读、步进和编辑收尾这些共享行为。
- 文档：[QSpinBox（Qt 6）](https://doc.qt.io/qt-6/qspinbox.html)，[QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html)。
