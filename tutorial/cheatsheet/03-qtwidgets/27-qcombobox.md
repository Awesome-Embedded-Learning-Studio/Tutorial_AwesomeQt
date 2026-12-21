---
title: "QComboBox 速查"
description: "QComboBox 怎么加选项、怎么取当前值、怎么开可编辑、怎么挂自己的模型，笔者按用法逐个讲。"
classes:
  - QComboBox
  - QStandardItemModel
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QComboBox 速查

QComboBox 是收起来一行、点开一份列表的下拉选择框，您用它让用户从现成的选项里挑一个。笔者在本页按用法把它的接口讲一遍，开头是创建和加选项的写法，往后是取值、查找、可编辑模式和自定义模型的用法。行为的来龙去脉归手册页管，本页您只看怎么用。

## 创建，连同加选项的几种写法

创建的时候把父对象传进去，选项就可以开始加了。您用 `addItem` 一次加一项，第二份参数是您挂在选项上的用户数据，您用 `addItems` 一次收一个列表，`insertItem` 能把项插到您指定的位置上：

```cpp
#include <QComboBox>

auto *combo = new QComboBox(this);
combo->addItem("北京", "BJ");            // 第二份参数是用户数据
combo->addItems({"上海", "广州", "深圳"});
combo->insertItem(0, "全部", "ALL");     // 插到最上面，数据也是可带的
```

加进头一个选项的时候 `currentIndex` 会自动从 -1 变成 0，您想躲开伴随的那次信号，躲开的办法是您把选项加完之后再连信号，或者用 `blockSignals(true)` 把初始化的整个过程包起来。

## 取当前值和按内容查找

`currentIndex()` 给您的是索引，`currentText()` 给您的是显示文本，`currentData()` 把您存进去的用户数据取回来，默认读的角色是 `Qt::UserRole`：

```cpp
int index = combo->currentIndex();       // 没选中时是 -1
QString city = combo->currentText();
QString code = combo->currentData().toString();
```

反着找的接口也有，您按文本找索引用 `findText("广州")`，按您存的用户数据找索引用 `findData("GZ")`，两者的默认匹配都是大小写敏感的，没找到的时候返回 -1。设当前项您用 `setCurrentIndex(int)`，`setCurrentText` 也是可以的，不过它找不到匹配就什么都不做，设完之后您读一次 `currentIndex()` 核一下比较稳。

## 可编辑模式：setEditable

您调了 `setEditable(true)`，组合框里就装进了一枚行编辑框，用户可以敲列表里没有的文本，`currentText()` 返回的也就是敲进去的内容了。配套的插入策略决定敲下的新文本回车之后要不要变成新选项，您不想让输入混进您的预设列表，就把策略设成了 `NoInsert`：

```cpp
combo->setEditable(true);
combo->setInsertPolicy(QComboBox::NoInsert);
combo->lineEdit()->setPlaceholderText("输入或选择城市...");
```

可编辑的组合框自带一枚大小写不敏感的补全器，补全的方式是行内的。您想改占位文本、配校验器，就从 `lineEdit()` 拿出那枚行编辑框来的，把想要的设置写上去。

## 挂自定义模型：setModel

选项数据多、还要携带多个角色的值的时候，您用 QStandardItemModel 当数据源，`setModel` 挂上去就能用了：

```cpp
auto *model = new QStandardItemModel(this);
QStringList cities{"北京", "上海", "广州"};
QStringList codes{"BJ", "SH", "GZ"};
for (int i = 0; i < cities.size(); ++i) {
    auto *item = new QStandardItem(cities[i]);
    item->setData(codes[i], Qt::UserRole);
    model->appendRow(item);
}
combo->setModel(model);
```

`setModel` 替换的是整个数据源，之前加的项一起没了，模型的父亲写成组合框的话，换模型的时候旧模型是被它删掉的，您自己 new 的模型把父亲交给组合框管最省心。换过了模型之后，加项和清空您都走模型的接口。

## 常用接口速览

| 接口 | 用途 |
| --- | --- |
| `addItem` / `addItems` / `insertItem` | 加选项，可带图标和用户数据 |
| `currentIndex()` / `currentText()` / `currentData()` | 取当前项的索引、文本、用户数据 |
| `setCurrentIndex(int)` / `setCurrentText(QString)` | 设当前项，后者匹配不上就不动 |
| `findText` / `findData` | 按文本或用户数据反查索引 |
| `setEditable(bool)` / `lineEdit()` | 开编辑，拿到里面的行编辑框 |
| `setInsertPolicy(...)` | 敲下的新文本要不要变成选项 |
| `setModel(QAbstractItemModel*)` | 换掉整个数据源 |
| `clear()` | 清空全部选项 |

## 另见

- [手册：QComboBox](/beginner/03-qtwidgets/27-qcombobox)，加头一个选项时信号为什么自己响了、setCurrentText 匹配不上时的下场、可编辑模式的行内补全。
- [文档：QComboBox（Qt 6）](https://doc.qt.io/qt-6/qcombobox.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)。
