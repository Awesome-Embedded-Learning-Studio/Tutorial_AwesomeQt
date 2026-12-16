---
title: "从对象名和属性表认识运行时类型，何时需要 qobject_cast"
description: "给设置窗口的控件登记 objectName 与动态属性，实验 findChild 的按名查找与 qobject_cast 的按元对象转换，并把两者与 dynamic_cast 的分工讲清。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 从对象名和属性表认识运行时类型，何时需要 qobject_cast

本篇处理一个调试现场常见的问题：咱们手里只有一个 `QObject*`，它是在事件回调、布局遍历或者别人留下的代码里递过来的，类型信息在编译期已经丢了。您会看到两条辨认的路：给对象登记 `objectName` 和动态属性，然后再用 `findChild` 按名查找了，或者用 `qobject_cast` 按元对象来做类型的转换。本篇读完的时候，设置窗口的三个控件都会有自己的名字，您手里还会多一个能复现的 `runtime-type-experiment` 工程。

Qt 的行为以 6.9.1 的源码与文档为准核对，本篇的片段在笔者机器上用 Qt 6.12.0 编译通过了，输出也照实贴在了正文里。

## 给控件登记名字和属性

咱们都知道每个 `QObject` 都天生带着一个 `objectName` 属性，它的默认值是空串。它并不参与界面的显示，纯粹是给程序自己认对象用的。`findChild` 就按它来查找的，在某个对象的子树里找一个 `objectName` 匹配、且能转换成模板参数类型的子对象。动态属性是咱们手里的另一张登记表，咱们用 `setProperty` 就能在运行时给任何 `QObject` 添加编译期没有声明的属性，再用 `property` 把它读了出来，读到的值是装在 `QVariant` 里的。

咱们把它们接到设置窗口上。`settings_window.cpp` 的构造函数里，三个控件创建好了之后，咱们各加一行登记：

```cpp
preview_label_->setObjectName("preview_label");
font_size_spin_->setObjectName("font_size_spin");
increase_button_->setObjectName("increase_button");
increase_button_->setProperty("group", "appearance");
```

笔者照第一卷用熟的构建命令把工程重新构建、运行了一遍，窗口的外观和行为都没有变化，因为登记不改变任何的显示逻辑。它的回报要到查找的时刻才会兑现。

## 实验按名查找与按元对象转换

笔者建了一个独立的 `runtime-type-experiment` 工程来验证两条路的分辨能力。`main.cpp` 完整地给出：

```cpp
#include <cstdio>

#include <QAbstractButton>
#include <QApplication>
#include <QLabel>
#include <QPushButton>
#include <QSpinBox>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget panel;
    QPushButton* button = new QPushButton("增大字号", &panel);
    button->setObjectName("increase_button");
    button->setProperty("group", "appearance");
    QLabel* preview = new QLabel("窗外下着雨，图书馆里很安静。", &panel);
    preview->setObjectName("preview_label");

    QAbstractButton* asButton = panel.findChild<QAbstractButton*>("increase_button");
    fprintf(stderr, "findChild<QAbstractButton*> by name: %s\n",
            asButton ? asButton->text().toUtf8().constData() : "null");
    QLabel* asLabel = panel.findChild<QLabel*>("increase_button");
    fprintf(stderr, "findChild<QLabel*> by name: %s\n",
            asLabel ? "found" : "null");
    QLabel* foundPreview = panel.findChild<QLabel*>("preview_label");
    fprintf(stderr, "findChild<QLabel*> preview text: %s\n",
            foundPreview ? foundPreview->text().toUtf8().constData() : "null");

    QVariant group = button->property("group");
    fprintf(stderr, "property group = %s\n", group.toString().toUtf8().constData());
    button->setProperty("group", "behavior");
    fprintf(stderr, "property group after set = %s\n",
            button->property("group").toString().toUtf8().constData());

    QAbstractButton* castUp = qobject_cast<QAbstractButton*>(button);
    QSpinBox* castWrong = qobject_cast<QSpinBox*>(button);
    fprintf(stderr, "qobject_cast<QAbstractButton*>: %s\n",
            castUp ? "non-null" : "null");
    fprintf(stderr, "qobject_cast<QSpinBox*>: %s\n",
            castWrong ? "non-null" : "null");

    return 0;
}
```

咱们构建并运行，笔者机器上的输出是：

```text
findChild<QAbstractButton*> by name: 增大字号
findChild<QLabel*> by name: null
findChild<QLabel*> preview text: 窗外下着雨，图书馆里很安静。
property group = appearance
property group after set = behavior
qobject_cast<QAbstractButton*>: non-null
qobject_cast<QSpinBox*>: null
```

咱们把输出读一遍，两条路都被它照亮了。按名查找的这一路，名字匹配了还不够，模板参数的类型也得对得上，`increase_button` 这个名字按 `QLabel*` 去找就落了空，按 `QAbstractButton*` 去找就拿到了按钮。类型转换的这一路，`QPushButton` 转上溯到基类 `QAbstractButton` 是成功的，转到不相干的 `QSpinBox` 则返回了 null，错误的转换不会让程序崩溃，只给一个能检查的空值。动态属性的登记表也如期工作了，`group` 的值被咱们从 `appearance` 改到了 `behavior`。

咱们再补两个查找时用得上的细节。`findChild` 默认是递归查找的，孙控件与曾孙控件也都能被咱们找出来，想只看直接子级的话，给它的第二个参数传 `Qt::FindDirectChildrenOnly` 就行。配套的 `findChildren` 返回的是一串同类的对象，咱们按名字筛或按正则筛都是可行的，遍历一层布局里的所有按钮时，它比咱们手写的循环省事。名字还有另一个登记的入口：在 Qt Widgets Designer 里选中控件，属性表顶部的 objectName 就是同一个属性，用 .ui 文件生成的界面对象，名字在设计阶段就登记好了。

`QObject` 上还有几个轻量的运行时判断可以用。`isWidgetType()` 告诉咱们对象是不是控件，官方文档说它比 `qobject_cast<QWidget*>` 要快得多的。`inherits("QPushButton")` 则是按类名查继承关系的，适合日志和调试的场合。这几个是布尔式的快速判断，要拿回可用的指针，还是得靠 `findChild` 和 `qobject_cast` 的组合。

## 与 dynamic_cast 的分工

咱们把 `qobject_cast` 的形状跟 C++ 的 `dynamic_cast` 摆在一起看，两者都是在运行时检查类型的，类型不对时给的都是空指针。官方给 `qobject_cast` 的定位（跨动态库边界也能工作的动态转换）写在 [Qt 对象模型总览](https://doc.qt.io/qt-6/object.html)里，咱们引用的就是这个说法。分工上的差别有三处，咱们逐一来看。

咱们来看 `qobject_cast` 走的元对象这一套。它要求目标类型声明了 `Q_OBJECT` 宏，由 moc 生成的元对象代码提供运行时的类型信息，`dynamic_cast` 依赖的则是编译器内建的 RTTI。官方文档对它的定位是：一个跨动态库边界也能工作的动态转换，`dynamic_cast` 在跨共享库、且各库 RTTI 配置不一致的场合反而可能失灵。

咱们要知道 `qobject_cast` 只在 `QObject` 的家族里活动，转 `std::string`、转自家的非 Qt 类，它是一概不接的。`dynamic_cast` 则是 C++ 语言的一部分，任何多态类型咱们都能转。所以咱们的判断很直接：在 `QObject` 的继承树里上下转的时候，咱们用 `qobject_cast`。出了这棵树之后，才轮得到 `dynamic_cast` 的出场。

## 收尾

现在您的设置窗口里，三个控件都有了 `objectName`，按钮上多了一个 `group` 属性。将来咱们调试的时候，在断点或日志里用 `findChild` 就能把它们从对象树里拎出来了，不必再顺着构造函数的记忆去找。下一篇是咱们的[《两个控件互相改值，怎样避免一轮又一轮通知》](/gui/02-object-collaboration/10-avoid-notification-loops)的那一篇，咱们看信号通知的另一种意外：两个控件互相改值的时候，怎样避免一轮又一轮的通知在中间打转。

- [Qt 文档 · QObject](https://doc.qt.io/qt-6/qobject.html)：findChild、qobject_cast 与动态属性的接口说明。
- [Qt 文档 · Object Model](https://doc.qt.io/qt-6/object.html)：Qt 对象模型与跨库动态转换的定位。
