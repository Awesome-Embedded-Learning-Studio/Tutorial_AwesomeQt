---
title: "QDialogButtonBox 速查"
description: "QDialogButtonBox 怎么创建、怎么加标准按钮和自定义按钮、信号怎么接、怎么取按钮实例改状态，笔者按用法逐个讲。"
classes:
  - QDialogButtonBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QDialogButtonBox 速查

QDialogButtonBox 是对话框底部的那一排按钮，您报出要哪几个标准按钮，排列和文案它按平台的规则办好。笔者在本页按用法把它的 API 讲一遍，行为和机制的讲解都在手册页里，本页您只看怎么用。

## 创建，带上标准按钮和接线

构造的时候用按位或组合标准按钮，确认和取消的信号分别接到 QDialog 的 `accept` 和 `reject`，这两行的接线您自己写，按钮盒不替您代办：

```cpp
#include <QDialogButtonBox>

auto *box = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel, this);
connect(box, &QDialogButtonBox::accepted, this, &QDialog::accept);
connect(box, &QDialogButtonBox::rejected, this, &QDialog::reject);
```

常用的组合还有 `Save | Discard | Cancel` 询问未保存的更改，设置面板您用 `Ok | Apply | Reset`。按钮的方向默认水平，您用 `setOrientation(Qt::Vertical)` 换成竖排，`setCenterButtons(true)` 让整排的按钮居中，不设的时候靠右。

## addButton，三种加按钮的写法

标准按钮重载直加现成的，文字重载造一只新的按钮归按钮盒所有，指针重载接手您自己建的按钮：

```cpp
box->addButton(QDialogButtonBox::Help);
auto *exportBtn = box->addButton(tr("开始导出"),
                                 QDialogButtonBox::ApplyRole);
auto *custom = new QPushButton(tr("详细信息"), this);
box->addButton(custom, QDialogButtonBox::ActionRole);
```

要确认的语义但想换文案，您就用文字重载配 AcceptRole。指针重载对已在盒里的按钮再调一次，效果其实是换了角色而按钮没换。Apply、Reset、Discard 这些角色点了只有 `clicked` 一条信号，处理它们的逻辑您连在 `clicked` 上。

## 三个信号加一条 helpRequested

您点确认类的按钮，`accepted` 就发出来了，点取消类的，`rejected` 就发出来了，`clicked` 带着被点按钮的指针，您点任何一只它都发。HelpRole 的按钮发的是 `helpRequested`：

| 信号 | 何时发出 |
| --- | --- |
| `accepted()` | AcceptRole、YesRole 的按钮被点 |
| `rejected()` | RejectRole、NoRole 的按钮被点 |
| `helpRequested()` | HelpRole 的按钮被点 |
| `clicked(QAbstractButton*)` | 任何按钮被点，比便利信号早发 |

您在 Retry 上收不到专用的信号，它归的是 AcceptRole，点下去发的是 `accepted`。

## button 与 standardButton，取回实例改状态

您调 `button(StandardButton)` 拿到对应标准按钮的指针，盒里没有时返回的是 `nullptr`，判空之后您再操作：

```cpp
auto *okBtn = box->button(QDialogButtonBox::Ok);
if (okBtn)
    okBtn->setEnabled(!nameEdit->text().isEmpty());
```

您用 `standardButton(QAbstractButton*)` 反过来查枚举值，自定义按钮查出来的是 `NoButton`，`clicked` 的槽里拿它分辨被点的是哪一只。`buttons()` 返回盒里全部按钮的列表，批量设宽度的活您用它。

## 另见

- [手册：QDialogButtonBox](/beginner/03-qtwidgets/61-qdialogbuttonbox)，按钮顺序的平台规则、点击分发和默认按钮的来历。
- [文档：QDialogButtonBox（Qt 6）](https://doc.qt.io/qt-6/qdialogbuttonbox.html)，[QDialog](https://doc.qt.io/qt-6/qdialog.html)。
