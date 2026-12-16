---
title: "屏幕阅读器怎样读出控件的名字、用途和当前值"
description: "咱们用 accessibleName、accessibleDescription 和标签的 buddy 关系补齐读屏的信息，再把它们读回来验证。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 屏幕阅读器怎样读出控件的名字、用途和当前值

读屏软件的眼睛看不见界面，它读的是每个控件递上去的一组信息。咱们把名字、用途和当前的值递全了，读屏软件的嘴里才有得念。按钮上写着字的话，名字可以来自按钮上的文字。图标按钮和输入框就没这么走运了，没有名字的控件在读屏软件嘴里要么被跳过，要么被念成干巴巴的类名。名字、用途和当前的值这三样，咱们得自己补齐了递上去，再用 Qt 自己的查询接口把它们读回来核对。没用真实的读屏软件实测这件事咱们直说，桌面上的试听步骤文末给您列好。

## 两个属性管名字和用途

咱们熟悉的每个 `QWidget` 都带着 `accessibleName` 和 `accessibleDescription` 两个属性，名字回答的是这是哪个控件，描述回答的是它做什么。图标按钮最需要这样的属性，它的可见内容只有一张图，读屏软件没别的可念了：

```cpp
edit->setAccessibleName("查找文件名");
edit->setAccessibleDescription("输入要在相册里找的文件名");
```

名字和描述的分工咱们要守住。其实名字应该短，用户在控件之间快速移动时念的就是它。描述补充的是用法，多半是用户停下来想要更多说明时才念的。把长句塞进了名字，每挪一步的用户都要听一遍，烦躁也就来得快了。

## 标签的 buddy 关系把名字接过去

写好的界面上名字常常已经存在，就在控件旁边的标签文字里。麻烦在于文本标签和输入框在程序里是两个分开的对象，读屏软件并不认识靠位置表达的视觉关系。`QLabel::setBuddy()` 补的就是这一层，它声明了标签在为哪个控件服务，Qt 把这个声明连同无障碍层一起递了出去。咱们核对过 Qt 6.9.1 的源码，`QAccessibleWidget::relations()` 会沿着兄弟控件找 `buddy()` 指向自己的标签，把它登记成一条 `QAccessible::Label` 的关系（`src/widgets/accessible/qaccessiblewidget.cpp`）。

```cpp
auto* label = new QLabel("查找(&F)", this);
label->setBuddy(edit);
```

咱们这样写还有一份顺手的好处，标签里的 `&F` 同时是助记键，第七卷第 2 篇讲过的 Tab 顺序和助记键在这里一起接上了。

## 把信息读回来验证

递上去的信息读屏软件能不能拿到，咱们自己就能查。`QAccessible::queryAccessibleInterface()` 给任何 QObject 换回一个无障碍的接口，名字、描述、当前值和角色都在接口上等着咱们。咱们把窗口里的三个控件查一遍：

```cpp
QAccessibleInterface* iface = QAccessible::queryAccessibleInterface(widget);
std::printf("%-10s role=0x%02X name=\"%s\" description=\"%s\" value=\"%s\"\n",
            widget->objectName().toUtf8().constData(),
            static_cast<unsigned>(iface->role()),
            iface->text(QAccessible::Name).toUtf8().constData(),
            iface->text(QAccessible::Description).toUtf8().constData(),
            iface->text(QAccessible::Value).toUtf8().constData());
```

笔者在 Qt 6.12.0（Linux，offscreen）上编译运行了完整的验证程序，输出是这样的：

```text
search_edit    role=0x2A name="查找文件名" description="输入要在相册里找的文件名" value=""
font_size_spin role=0x34 name="字号" description="" value="16"
search_label   role=0x29 name="查找(F)" description="" value=""
search_edit 的标签关系数=1, 标签文字="查找(F)"
```

四行都值得咱们读一读。输入框的角色代码 0x2A 对应 `QAccessible::EditableText`，数值框的 0x34 对应 `QAccessible::SpinBox`，角色是对的，读屏软件才知道该怎么和它打交道。数值框没设 `accessibleName` 这样的属性，名字的一栏就空着了，可它的当前值 16 念得出来，`text(QAccessible::Value)` 正是读屏软件查询当前值时走的接口。最后一行是 buddy 关系的回执，编辑框名下登记了一条标签的关系，文字正是查找和助记键的组合。

程序验到的是 Qt 自己递出去的信息，键盘用户和读屏用户走的常常是同一条路，咱们在本卷开头那篇[只用键盘调字号](/gui/07-input-and-accessibility/01-font-size-with-keyboard-only)那一篇里垫过的底子，咱们到这里都还用得上。最后一段路要真实的读屏软件走。咱们没用读屏软件实测，这几步留给您：

- Linux 上装好 Orca，按 `Alt+Super+S` 开启，用方向键在控件间移动，听名字念得对不对、描述在什么时候出现。
- Windows 上用 NVDA，Tab 和方向键切换控件，按 `NVDA+Tab` 听当前的焦点。
- macOS 上用 VoiceOver，`Cmd+F5` 开启，`Ctrl+Option+方向键` 移动。

您听的时候专挑两类地方，图标按钮念不念得出它的名字，数值框念不念得出当前的值。

## 参考与延伸

- [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)：`accessibleName` 与 `accessibleDescription` 两个属性的说明。
- [Qt 文档 · QAccessible](https://doc.qt.io/qt-6/qaccessible.html)：`queryAccessibleInterface()`、`Text` 枚举与角色的定义。
- [WCAG 2.2 · 4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html)：名字、角色与值要能让软件程序化地读到，用户能设的状态、属性和值也要能程序化地设置，它们的变化还得通知到用户代理，这条标准把这些都算了进去。
