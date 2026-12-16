---
title: "QPushButton"
description: "QPushButton 的速查表，外加几件常查的事：对话框里回车为什么会点到按钮，带菜单的按钮点不点得出 clicked，flat 按钮的绘制、焦点框和尺寸。行为对照 Qt 6.9.1 源码，实测环境另标。"
classes:
  - QPushButton
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPushButton

QPushButton 是表单和对话框底部常见的按钮，您按一下，它发出的信号就是 `clicked`。工具栏里的按钮用 QToolButton，表达选中状态的用 QCheckBox 和 QRadioButton，它们的分工写在手册的 [QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base) 一页。

## 速查表

QPushButton 自己的信号列表是空的，四个信号都是从 QAbstractButton 继承来的，笔者把它们列在了下面，它们的声明在 `qabstractbutton.h:88–92`。

| 信号 | 何时发出 | 参数 |
| --- | --- | --- |
| `pressed` | 鼠标按在按钮上，或键盘按下触发键 | 无 |
| `released` | 按下之后松开 | 无 |
| `clicked` | 按下之后在按钮上松开，或 `click()`、`animateClick()` 被调用，或对话框里按回车触发了默认按钮 | `checked`，可检查按钮用它表示是否选中，普通按钮恒为 `false` |
| `toggled` | 可检查按钮的选中状态变了 | `checked` |

QPushButton 自己的三个属性列在下面，它们的声明在 `qpushbutton.h:23–25`，默认值一栏是笔者核对过源码的。

| 属性 | 读 / 写 | 默认值 | 管什么 |
| --- | --- | --- | --- |
| `autoDefault` | `autoDefault()` / `setAutoDefault()` | 父链上有 QDialog 时为 `true`，否则 `false` | 焦点落到按钮上时，要不要自动把自己升为对话框的默认按钮 |
| `default` | `isDefault()` / `setDefault()` | `false` | 这个按钮是不是对话框当前认定的默认按钮 |
| `flat` | `isFlat()` / `setFlat()` | `false` | 平时不画背景和边框，按下或选中时才画 |

从 QAbstractButton 继承的属性里，读者查得最多的几个是 `text`、`icon`、`iconSize`、`shortcut`、`checkable`、`checked`、`autoExclusive`、`autoRepeat`，它们的声明在 `qabstractbutton.h:26–38`。

| 函数 | 作用 |
| --- | --- |
| `setMenu(QMenu *)`、`menu()` | 挂一个弹出菜单。按钮右侧多画一个下拉箭头，建议尺寸随之变宽 |
| `showMenu()` | 弹出挂着的菜单，菜单关掉之后这个函数才返回 |
| `click()` | 程序里模拟一次完整点击，依次发出 `pressed`、`released`、`clicked` |
| `animateClick()` | 立刻按下，一百毫秒后松开 |
| `setAutoRepeat(bool)` | 按住不放时连发 `clicked`，起始延迟和间隔由 `autoRepeatDelay`、`autoRepeatInterval` 定 |

上表的函数声明在 `qpushbutton.h:36–51` 和 `qabstractbutton.h:62–86`，行为的细节请您看页尾的 Qt 文档。

## 最小用法

```cpp
auto *ok = new QPushButton("确定", this);
ok->setIcon(QIcon::fromTheme("dialog-ok"));
ok->setShortcut(QKeySequence("Ctrl+Return"));
ok->setDefault(true);  // 只在 QDialog 里有意义
connect(ok, &QPushButton::clicked, this, &SettingsDialog::accept);
```

笔者把完整工程放在 `src/examples/beginner/03-qtwidgets/17-qpushbutton-beginner/`，构建和运行的命令写在页尾的配套示例里。

## 行为与后果

本节的实测环境是 Qt 6.12.0、GCC 16.2.1、Linux，offscreen 平台（Qt 的离屏平台插件，您在屏幕上看不到它的窗口），样式用的是 Fusion，源码的行号笔者都取自 `qt_src/qt6.9.1/qtbase/src/widgets/`。

### 焦点在输入框里，回车却点了一个按钮

现象：您在对话框里摆了输入框和几个按钮，`setDefault()` 您连一句都没写。焦点停在输入框里的时候，您按了回车，某个按钮的 `clicked` 就响了。

原因有两条是叠在一起的。对话框显示的时候，如果您没有显式设过默认按钮，它会从您当时聚焦的控件出发，沿着焦点链（按 Tab 键时焦点依次经过的那一圈）找第一个 `autoDefault` 为真、焦点策略不是 `NoFocus` 的按钮，把它设成默认的（`dialogs/qdialog.cpp:808–816`）。对话框里的 QPushButton，`autoDefault` 的默认值就是 `true`（`widgets/qpushbutton.cpp:316–322`）。输入框收到了回车之后，笔者看到它头一个发出的是自己的 `returnPressed` 和 `editingFinished`，然后它才把事件标成了 ignore 往上送。对话框的 `keyPressEvent` 收到事件，找出 `isDefault()` 为真并且可见的按钮，调它的 `click()`（`dialogs/qdialog.cpp:703–713`）。

后果是输入框的信号和按钮的 `clicked` 都会到，笔者实测到的顺序如下。

```text
显示后: 焦点=QLineEdit ok isDefault=1 cancel isDefault=0
输入可接受时在输入框里按 Return: returnPressed -> editingFinished -> clicked OK
校验不通过时按 Return: clicked OK
```

两处都连了提交逻辑的话，您按一次回车就提交两遍。输入框带着校验器、当前输入不合规的时候，`returnPressed` 是不发的，按钮却照样被点到了。

处理：您在对话框里显式写明默认按钮，`ok->setDefault(true)`。您不希望哪个按钮抢回车的话，对话框显示以前的那一句 `setAutoDefault(false)` 就是给它的。

笔者把实测的结果按状态归成了下面三类，您按回车的时候可以对着看。

| 按回车时的状态 | 结果 |
| --- | --- |
| 焦点在某个 `autoDefault` 按钮上 | 这个按钮被点，事件不再交给对话框 |
| 焦点在别处，对话框里有默认按钮 | 默认按钮被点 |
| 焦点在别处，没有按钮是默认 | 没有按钮被点 |

第一行的来历笔者核对过源码：焦点在按钮上时，按钮的 `keyPressEvent` 比对话框早一步见到回车，`autoDefault()` 或者 `defaultButton` 有一个是真的，它就调自己的 `click()`（`widgets/qpushbutton.cpp:422–428`）。

### 焦点移到另一个按钮，默认身份跟着挪，移走又还回来

现象：您在对话框里放了确定和取消两个按钮。焦点落到了取消按钮上，之后默认按钮的那圈边框就从确定按钮挪到了取消按钮。焦点再回到输入框的时候，边框又回到了确定按钮上。

原因：笔者核对了这段调用顺序。`autoDefault` 按钮获得焦点的时候把自己升为默认，对话框顺手把其余按钮的默认身份清掉（`widgets/qpushbutton.cpp:441–446`、`dialogs/qdialog.cpp:416–425`）。按钮失去焦点的时候，对话框把记着的主默认按钮恢复回去（`dialogs/qdialog.cpp:426–427`）。主默认按钮是显式 `setDefault(true)` 的按钮，或者是显示时按焦点链选中的按钮。

```text
焦点移到 Cancel: ok isDefault=0 cancel isDefault=1
焦点回到输入框: ok isDefault=1 cancel isDefault=0
```

后果是这样的：边框跟着焦点跳，看起来像您改了默认按钮，其实对话框记着的主默认按钮没变。

### 显示之后才把 autoDefault 关掉，回车还会点到它

现象：对话框已经显示了，按钮已经顶着默认的身份。您这时写 `setAutoDefault(false)`，回车却照样把它点到了。

原因：笔者读了 `setAutoDefault()` 的函数体，它只改了 `autoDefault` 标志，清掉缓存的建议尺寸，`defaultButton` 它是没有动的（`widgets/qpushbutton.cpp:310–313`）。按钮和对话框查的都是 `isDefault()`。

```text
只调 setAutoDefault(false): autoDefault=0 isDefault=1，按 Return 按钮被点
再调 setDefault(false): isDefault=0，按 Return 没有按钮被点
```

处理：两句您要一起写。`setAutoDefault(false)` 写了之后，您要补一句 `setDefault(false)`。

### 两个按钮都写了 setDefault(true)，后写的生效

`QDialogPrivate::setDefault()` 每次换默认按钮的时候，会把同一窗口里其余的按钮全部 `setDefault(false)`（`dialogs/qdialog.cpp:416–425`）。笔者实测两个都写了之后 `ok isDefault=0 cancel isDefault=1`，输入框里按回车点到的是 cancel。

### 普通窗口里回车不点按钮，空格才点

现象：您把按钮直接放在 QWidget 或 QMainWindow 里，焦点在按钮上的时候，您按了回车，它没有任何的反应。

原因：笔者看了普通窗口里的默认值，`autoDefault` 的值是 `false`，按钮也不是默认的按钮。`keyPressEvent` 把回车转交给了 `QAbstractButton::keyPressEvent`（`widgets/qpushbutton.cpp:429–431`），后者处理的只有触发键和方向键。空格是触发键里的一种，按下的时候发出 `pressed`，松开的时候发出 `clicked`（`widgets/qabstractbutton.cpp:1013–1021`）。

```text
普通窗口里: autoDefault=0 isDefault=0 focusPolicy=11
焦点在按钮上按 Return: clicked=0
焦点在按钮上按 Space: clicked=1
```

处理：您想让回车触发，可以给窗口加一个回车快捷键的 QAction，或者由您自己重写 `keyPressEvent()`。输入法选词和回车的冲突，教材的《回车提交与 Esc 退出，和输入法选词冲突时怎么办》讨论过。

### 带菜单的按钮：点一下出菜单，clicked 来不来要看松开的位置

现象：`setMenu()` 之后您点了按钮，菜单弹了出来。在 Qt 6.12.0 上按下后原地松开，`clicked` 照样发了出来。按下之后您把指针移到菜单项上再松开，触发的是动作，`clicked` 是不发的。

原因（按 Qt 6.9.1 的源码，笔者逐行读过）：`setMenu()` 把按钮自己的 `pressed` 连到了内部槽，按下的一瞬就调了 `menu->popup()`（`widgets/qpushbutton.cpp:527–529`、`widgets/qpushbutton.cpp:583–586`）。菜单从此抓住了鼠标，弹出菜单打开了以后，鼠标事件一律都交给了菜单（`kernel/qwidgetwindow.cpp:540–547`、`kernel/qwidgetwindow.cpp:577`）。菜单发现按下并不是发生在自己身上的，就把这次的松开丢掉了（`widgets/qmenu.cpp:2923–2926`）。它只会把事件转交给 QMenuBar 或者上一级的 QMenu，QPushButton 并不在它的转交名单里（`widgets/qmenu.cpp:1370–1396`）。按笔者读到的源码，松开事件是到不了按钮的，`clicked` 是一次也发不出来的。按钮会停在按下的状态，直到菜单收起的时候才由 `aboutToHide` 复位（`widgets/qpushbutton.cpp:584–585`）。

笔者在 Qt 6.12.0 上实测的结果，和上面读到的源码在“原地松开”上是对不上的。

```text
按下后原地松开: pressed=1 released=1 clicked=1，菜单仍可见
按下后移到菜单项上松开: pressed=1 released=0 clicked=0，动作被触发，菜单收起
按下后移到别处松开: pressed=1 released=0 clicked=0，菜单仍可见，按钮仍是按下状态
```

后两种和源码是一致的。第一种在 6.12.0 上松开事件被送回了按钮。笔者没有在 6.9.1 上实跑，也没有读 6.12 的源码，所以笔者把两个版本并列写出，并不去断言哪一个才是所谓的“正确行为”。

后果：您把提交逻辑连在带菜单按钮的 `clicked` 上，6.12 上用户快速点一下就提交了一次，按 6.9.1 的源码则不会提交。

处理：您要“点主体做一件事，点箭头出菜单”，用 QToolButton 的 `MenuButtonPopup` 模式。您想在弹菜单之前更新菜单项的话，就连 QMenu 的 `aboutToShow`。

### flat 按钮在 Fusion 样式下不画焦点框

现象：您的 flat 按钮被鼠标点过，或者您用 Tab 把焦点移了进去，边缘都没有任何的焦点提示。

原因：笔者读了 Fusion 画按钮面板的代码，flat 并且未按下的分支直接返回，走不到画焦点框的那一段（`styles/qfusionstyle.cpp:720–743`）。通用样式的做法是，flat 的按钮只有按下或选中的时候才画面板（`styles/qcommonstyle.cpp:1325–1331`）。

笔者做的实测：笔者把同一个 flat 按钮渲染了三次，分别在初始的时候、鼠标点击后和 Tab 移入后，三张图做了两两的比较，不同的像素数都是 0。点击之后焦点确实落在了按钮上。

后果：只用键盘的您看不出焦点落在了这个按钮上。

处理：flat 用在鼠标和触摸才够得着的地方。您要照顾键盘，样式表里的 `:focus` 就能补上一个背景或边框，写法见手册的 [QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet) 一页。别的样式有没有焦点框，笔者没有测。

### flat 不改变建议尺寸

笔者实测了两个文字相同的按钮，一个是设了 flat 的，另一个是没有设 flat 的，它们的 `sizeHint()` 和 `minimumSizeHint()` 都是 80×26。`sizeHint()` 的计算里没有 flat 这一项（`widgets/qpushbutton.cpp:354–396`）。

后果：您以为 flat 更紧凑，它和别的控件对齐时留白一样多。

处理：想紧凑的话，您可以用 `setFixedSize()`，或者用样式表的 `padding` 压内边距。

### 样式表接管绘制之后 flat 不再起作用，圆角也不依赖 background-color

现象一：flat 按钮加了 `background`，看上去和没设 flat 的按钮一样。原因是样式表写了 `border` 或 `background` 之后，面板就归样式表来绘制了。笔者实测 `setFlat(true)` 加上 `background: blue; border: 1px solid red;` 的按钮，整块都是蓝底红框的样子，左上角也是红的。

现象二：您只写了 `border: 1px solid red; border-radius: 8px;`，`background-color` 是没写的。笔者把整个窗口渲染到一张白底图上取样，顶边和左列的前五个像素是窗口底色，红色的边框从第七个像素开始。圆角是生效的。旧文说不写 `background-color` 的圆角就不生效，实测的结果是相反的。别的样式笔者没有测。

## 机制

回车和默认按钮的调用顺序，行为一节已经对着源码走过一遍了，笔者在这里只补绘制和焦点策略。

### 默认按钮的那圈边框由样式画

笔者从绘制选项里找到了按钮当前的几个状态（`widgets/qpushbutton.cpp:281–290`）：

```cpp
    if (d->flat)
        option->features |= QStyleOptionButton::Flat;
    if (d->menu)
        option->features |= QStyleOptionButton::HasMenu;
    if (autoDefault())
        option->features |= QStyleOptionButton::AutoDefaultButton;
    if (d->defaultButton)
        option->features |= QStyleOptionButton::DefaultButton;
```

笔者接着查了通用样式，它见到 `DefaultButton` 就画默认的边框，见到 `HasMenu` 就画下拉的箭头（`styles/qcommonstyle.cpp:1321–1322`、`styles/qcommonstyle.cpp:1332–1338`）：

```cpp
            if (btn->features & QStyleOptionButton::DefaultButton)
                proxy()->drawPrimitive(PE_FrameDefaultButton, opt, p, widget);
```

样式表里给按钮写了 `border` 的话，这圈边框就有被盖住的可能，您的用户就看不出哪个按钮是默认的，您自己也一样。

### flat 在绘制里只是一个开关

笔者看的是通用样式画按钮斜面的地方，flat 并且没有按下或选中的按钮会跳过面板的绘制（`styles/qcommonstyle.cpp:1325–1327`）：

```cpp
            if (!(btn->features & (QStyleOptionButton::Flat | QStyleOptionButton::CommandLinkButton))
                || btn->state & (State_Sunken | State_On)
                || (btn->features & QStyleOptionButton::CommandLinkButton && btn->state & State_MouseOver)) {
```

笔者发现 Fusion 的面板更干脆，flat 并且未按下的按钮直接就返回了（`styles/qfusionstyle.cpp:720–721`，它的 `return` 写在 743 行里）：

```cpp
        if (isFlat && !isDown) {
            if (isDefault) {
```

所以在笔者测的 Fusion 下，flat 按钮连悬停的背景都没有。

### 焦点策略来自样式

笔者查到 `SH_Button_FocusPolicy` 在通用样式里的值是 `StrongFocus`（`styles/qcommonstyle.cpp:5207–5209`），按钮初始化的时候照它来设置（`widgets/qabstractbutton.cpp:329`）。StrongFocus 是 TabFocus 和 ClickFocus 的组合，鼠标点了一下，焦点就落在了按钮上。笔者实测按钮的 `focusPolicy()` 是 11。

## 配套示例

两个工程笔者都单独构建过，构建目录放在工程目录的外面。

入门示例是笔者跑过的一个“文件操作对话框”，它的三个分组框各演示了一类按钮，分别是有下拉菜单按钮的分组框、有图标与默认按钮的分组框，还有放 flat 按钮的分组框。窗口底部的标签记录的是最近的一次点击。

```bash
cmake -S src/examples/beginner/03-qtwidgets/17-qpushbutton-beginner -B build/qpushbutton-beginner
cmake --build build/qpushbutton-beginner
./build/qpushbutton-beginner/17-qpushbutton-beginner
```

您启动它的时候，终端会出两条布局相关的警告，笔者把它们原样抄在下面。

```text
QLayout::addChildLayout: layout QHBoxLayout "" already has a parent
QWidget::setLayout: Attempting to set QLayout "" on QGroupBox "", which already has a layout
```

笔者查过它们的来历，示例自己给同一个分组框挂了两次布局，并不影响按钮的演示，详情见手册的 [布局系统](/beginner/03-qtwidgets/01-layout-system) 一页。

进阶示例的窗口分成三个分区，笔者看到日志区的每行都带时间戳。

```bash
cmake -S src/examples/advanced/03-qtwidgets/17-qpushbutton-advanced -B build/qpushbutton-advanced
cmake --build build/qpushbutton-advanced
./build/qpushbutton-advanced/17-qpushbutton-advanced
```

- 第一块：您把焦点放进输入框按 Enter，日志里 `[returnPressed]` 在前，`[clicked] 提交按钮触发` 在后。勾掉“autoDefault = true”复选框再按，只剩 `[returnPressed]`。
- 第二块：您按住带菜单的按钮，手别松开，菜单已经弹了出来，日志里出现了 `[pressed]`。在菜单项上松开，日志记下 `[menu]`。按上面的实测结果，Qt 6.12.0 上原地快速点一下还会出一条 `[clicked]`，日志的标签里写着“这条不会出现”，那句话是按 6.9.1 的源码写的。
- 第三块：两个 flat 按钮，右边那个的焦点策略出厂就是 `NoFocus`。两个按钮的 `clicked` 都会进日志，外观上的差别要用眼睛看。Fusion 下两个都没有焦点框。

两个工程笔者各编译通过了一次，逐个按钮的点击笔者没有做。上面的每一条预期都对应行为一节的一次实测，哪一条您点出来对不上，请告诉笔者。

## 另见

- [手册：QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base)，几种按钮的分工。
- [手册：QToolButton](/beginner/03-qtwidgets/18-qtoolbutton)，工具栏里的按钮。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，QDialog 的用法。
- [手册：QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet)，选择器与状态的写法。
- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，入门示例启动时那两条警告的来历。
- [教程：工具栏里的 QToolButton 和表单底部的 QPushButton](/gui/06-choosing-controls/02-qtoolbutton-versus-qpushbutton)，两种按钮各放在哪。
- [教程：回车提交与 Esc 退出，和输入法选词冲突时怎么办](/gui/07-input-and-accessibility/03-enter-escape-versus-ime)，回车键和输入法。
- [教程：从鼠标按下到预览更新](/gui/02-object-collaboration/03-from-mouse-press-to-preview)，`pressed` 和 `clicked` 谁早谁晚。
- [教程：给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox](/gui/08-window-commands-dialogs/08-apply-ok-cancel-dialog)，默认按钮的用法。
- [教程：一份 Qt 样式表（QSS）影响了哪些子控件：选择器与状态组合](/gui/13-style-and-custom-widgets/02-qss-selectors-and-states)，样式表接管绘制之后的选择器。
- [文档：QPushButton（Qt 6）](https://doc.qt.io/qt-6/qpushbutton.html)，[QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)，[QDialog](https://doc.qt.io/qt-6/qdialog.html)，[QMenu](https://doc.qt.io/qt-6/qmenu.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)。
