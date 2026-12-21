---
title: "QGroupBox 速查"
description: "QGroupBox 怎么创建、怎么开勾选开关、怎么对齐标题、怎么切扁平模式，笔者按用法逐个讲。"
classes:
  - QGroupBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QGroupBox 速查

QGroupBox 是带标题边框的分组容器，它把几个相关的控件框在一起，让您的界面分得清哪几个控件是一伙的。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建，把控件框进一个带标题的边框

创建的时候标题由您传进构造，再给它挂上您要的布局，控件就归它框住了，您不用管它的释放：

```cpp
#include <QGroupBox>
#include <QVBoxLayout>

auto *networkGroup = new QGroupBox("网络设置", this);
auto *form = new QVBoxLayout(networkGroup);
form->addWidget(new QLabel("服务器地址:"));
form->addWidget(new QLineEdit);
```

标题您用 `setTitle()` 来设，读的时候用 `title()`，运行时改了标题它会自己重绘的。标题您留空也行，边框是照画的，只是线上没有缺口了。标题您想居中就调 `setAlignment(Qt::AlignHCenter)`，想靠右的就传 `Qt::AlignRight`，默认的对齐是靠左的。

## 可勾选的分组框：setCheckable

您想让整组控件跟着一个开关启停，“使用代理”这样的可选配置就归它管，把分组框设成了 checkable：

```cpp
auto *proxyGroup = new QGroupBox("使用代理服务器", this);
proxyGroup->setCheckable(true);
proxyGroup->setChecked(false);  // 一开始整组是灰的

connect(proxyGroup, &QGroupBox::toggled, this, [this](bool on) {
    m_useProxy = on;
});
```

勾上的时候组内子控件全部启用了，勾掉了全部禁用，这个联动是它自动做的。您要接状态变化，连的是分组框自己的 `toggled(bool)`，组里并没有一个真的 QCheckBox 给您连。您手动 `setEnabled(false)` 过的子控件不会被勾选轮回拉起来，您想单独压住某个控件就自己禁它。

## 扁平模式：setFlat

您不想要整圈的边框、只想要标题和一条分隔线的话，就把它设成 flat 好了：

```cpp
auto *advanced = new QGroupBox("高级选项", this);
advanced->setFlat(true);
```

设完了边框就只剩标题底下的一条线，当前的状态您用 `isFlat()` 读。运行时切 flat 的话内容边距不会自动跟着重算，您自己补一句 `setContentsMargins` 更稳妥。

## 嵌套分组框，边距自己收一收

界面复杂的时候一个分组框里可以再放分组框，每层都带着自己的边框和内边距，叠多了界面就显得空了。内层的边距您收小一点：

```cpp
auto *outer = new QGroupBox("系统设置", this);
auto *outerLayout = new QVBoxLayout(outer);

auto *inner = new QGroupBox("网络配置", this);
inner->setContentsMargins(6, 14, 6, 6);
outerLayout->addWidget(inner);
```

嵌套超过两三层您就该换 QTabWidget 了，层级再深下去用户找不到要填的地方。

## 常用函数一览

| 函数 | 作用 |
| --- | --- |
| `setTitle()` / `title()` | 设、读标题的文字 |
| `setCheckable()` / `isCheckable()` | 开、查勾选的开关 |
| `setChecked()` / `isChecked()` | 设、读勾选的状态 |
| `setAlignment()` | 标题的水平对齐 |
| `setFlat()` / `isFlat()` | 设、查扁平的模式 |
| `toggled(bool)` | 勾选状态变化的信号 |

## 另见

- [手册：QGroupBox](/beginner/03-qtwidgets/38-qgroupbox)，勾选框为什么在对象树上找不到、取消勾选时子控件怎么被禁用、flat 之后边框变成什么样。
- [文档：QGroupBox（Qt 6）](https://doc.qt.io/qt-6/qgroupbox.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)。
