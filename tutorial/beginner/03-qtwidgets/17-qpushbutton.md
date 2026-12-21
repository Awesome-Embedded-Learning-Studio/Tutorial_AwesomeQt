---
title: "QPushButton：回车、菜单和扁平按钮"
description: "对话框里按回车为什么响应的是按钮，默认按钮为什么会跟着焦点跑，挂了菜单的按钮 clicked 还来不来，flat 按钮的焦点框和尺寸，样式表接管之后谁管绘制。行为对照 Qt 6.9.1 源码。"
classes:
  - QPushButton
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPushButton：回车、菜单和扁平按钮

QPushButton 是表单和对话框底部常见的按钮，您按一下，它发出的信号就是 `clicked`，您的程序就去做一件事。工具栏里的按钮用 QToolButton，表达选中状态的用 QCheckBox 和 QRadioButton，它们的分工写在手册的 [QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base) 一页。

创建它您只要一行，文字和父对象一起传进去就行了，按钮就归父对象管了：

```cpp
auto *ok = new QPushButton("确定", this);
ok->setIcon(QIcon::fromTheme("dialog-ok"));
ok->setShortcut(QKeySequence("Ctrl+Return"));
ok->setDefault(true);  // 只在 QDialog 里有意义
connect(ok, &QPushButton::clicked, this, &SettingsDialog::accept);
```

它的信号只有四个，自己的属性只有三个，看着是不多的，放进了对话框、挂上了菜单、设成了扁平之后，各有一处会让您愣一下的地方。笔者在本页把这几处顺着走一遍，走完您再看页尾配套的工程。

## 对话框里按回车，响应的却是按钮

您在对话框里摆了输入框和几个按钮，`setDefault()` 您一句都没写过。焦点停在输入框里的时候按回车，某个按钮的 `clicked` 响了，输入框自己的 `returnPressed` 也响了，所以一次回车，两处都收到了。

这事是两层叠出来的。对话框显示的时候，您没有显式设过默认按钮，它就从当时聚焦的控件出发，沿着焦点链（按 Tab 键时焦点依次经过的那一圈）找头一个 `autoDefault` 为真、焦点策略不是 `NoFocus` 的按钮，把它设成默认的（`qdialog.cpp:808–816`）。对话框里的 QPushButton，`autoDefault` 的默认值就是 `true`（`qpushbutton.cpp:316–322`），所以总有一个按钮会被选中。输入框收到了回车之后，头一个发出的是自己的 `returnPressed` 和 `editingFinished`，然后它才把事件标成了 ignore 往上送。对话框的 `keyPressEvent` 接到事件，找出 `isDefault()` 为真并且可见的按钮，调它的 `click()`（`qdialog.cpp:703–713`）。顺序是这样的：

```text
输入可接受时在输入框里按 Return: returnPressed -> editingFinished -> clicked OK
校验不通过时按 Return: clicked OK
```

两处都连了提交逻辑的话，您按一次回车就提交两遍。输入框带着校验器、当前输入不合规的时候，`returnPressed` 是不发的，按钮却照样被点到了。

所以默认按钮您要在对话框里显式写明，`ok->setDefault(true)` 这一句是不能省的。您不让哪个按钮抢回车，对话框显示以前的那一句 `setAutoDefault(false)` 就是给它的。

按回车的时候焦点在哪，结果是不一样的，笔者一共分成了三种：

| 按回车时的状态 | 结果 |
| --- | --- |
| 焦点在某个 `autoDefault` 按钮上 | 这个按钮被点，事件不再交给对话框 |
| 焦点在别处，对话框里有默认按钮 | 默认按钮被点 |
| 焦点在别处，没有按钮是默认 | 没有按钮被点 |

头一行的来历是这样的：按钮的 `keyPressEvent` 比对话框早一步见到回车，`autoDefault()` 和 `defaultButton` 有一个是真的它就调自己的 `click()`（`qpushbutton.cpp:422–428`），笔者对着源码核过。

## 默认按钮跟着焦点跑，autoDefault 在背后做什么

您在对话框里放了确定和取消两个按钮。焦点落到了取消按钮上，默认按钮的那圈边框就从确定挪到了取消上，焦点回到了输入框，边框又回到了确定上。

您看到的这一来一回，源码里是这样走的：`autoDefault` 按钮获得焦点的时候会把自己升为默认，对话框顺手把其余按钮的默认身份清掉（`qpushbutton.cpp:441–446`、`qdialog.cpp:416–425`）。按钮失去焦点的时候，对话框把记着的主默认按钮恢复回去（`qdialog.cpp:426–427`）。主默认按钮是显式 `setDefault(true)` 的那个，或者是显示时按焦点链选中的那个。

```text
焦点移到 Cancel: ok isDefault=0 cancel isDefault=1
焦点回到输入框: ok isDefault=1 cancel isDefault=0
```

边框是跟着焦点跳的，看上去像您改了默认按钮，其实对话框记着的主默认按钮没变。

知道了这一层，您就明白 `setAutoDefault(false)` 写在显示之后为什么是不管用的。对话框已经显示了，按钮已经顶着默认的身份了，您这时写 `setAutoDefault(false)`，回车照样把它点到了。`setAutoDefault()` 改的只是 `autoDefault` 标志和缓存的建议尺寸，`defaultButton` 它是不动的（`qpushbutton.cpp:310–313`），而按钮和对话框查的都是 `isDefault()`。所以两句要一起写，写了 `setAutoDefault(false)` 之后您要补一句 `setDefault(false)`：

```text
只调 setAutoDefault(false): autoDefault=0 isDefault=1，按 Return 按钮被点
再调 setDefault(false): isDefault=0，按 Return 没有按钮被点
```

笔者对着 `QDialogPrivate::setDefault()` 看过，它每次换默认按钮的时候，会把同一窗口里其余的按钮全部 `setDefault(false)`（`qdialog.cpp:416–425`）。所以两个按钮都写了 `setDefault(true)`，后写的生效，咱们跑出来是 `ok isDefault=0 cancel isDefault=1`，输入框里按回车点到的是 cancel。

## 普通窗口里回车没反应，空格才有

按钮直接放在 QWidget 或 QMainWindow 里的时候，焦点在按钮上的时候按回车，您看不到它有任何的反应。普通窗口里 `autoDefault` 的值是 `false`，按钮也不是默认的按钮。`keyPressEvent` 做的是把回车转交给 `QAbstractButton::keyPressEvent`（`qpushbutton.cpp:429–431`），后者处理的只有触发键和方向键。空格是触发键的一种，按下的时候发出 `pressed`，松开的时候发出 `clicked`（`qabstractbutton.cpp:1013–1021`）。

```text
普通窗口里: autoDefault=0 isDefault=0 focusPolicy=11
焦点在按钮上按 Return: clicked=0
焦点在按钮上按 Space: clicked=1
```

您想让回车触发，可以给窗口加一个回车快捷键的 QAction，或者由您重写 `keyPressEvent()`。输入法选词和回车的冲突，教材的《回车提交与 Esc 退出，和输入法选词冲突时怎么办》讨论过。

## 挂了菜单的按钮，clicked 还来不来

`setMenu()` 之后您点按钮，菜单弹了出来。按下之后您把指针移到菜单项上再松开，触发的是动作，`clicked` 是不发的。按下之后原地松开的结果，6.9.1 的源码和 6.12 的实际表现是不一样的，下面笔者分开说。

按 6.9.1 的源码，`setMenu()` 把按钮自己的 `pressed` 连到了内部槽，按下的一瞬就调了 `menu->popup()`（`qpushbutton.cpp:527–529`、`qpushbutton.cpp:583–586`）。菜单从此抓住了鼠标，弹出菜单打开了以后，鼠标事件一律都交给了菜单（`qwidgetwindow.cpp:540–547`、`qwidgetwindow.cpp:577`）。菜单发现按下并不是发生在自己身上的，就把这次的松开丢掉了（`qmenu.cpp:2923–2926`），它只会把事件转交给 QMenuBar 或者上一级的 QMenu，QPushButton 不在它的转交名单里（`qmenu.cpp:1370–1396`）。笔者这样读下来，松开事件是到不了按钮的，`clicked` 一次也是发不出来的，按钮会停在按下的状态，直到菜单收起的时候才由 `aboutToHide` 复位（`qpushbutton.cpp:584–585`）。

咱们在 6.12 上跑出来的是这样的：

```text
按下后原地松开: pressed=1 released=1 clicked=1，菜单仍可见
按下后移到菜单项上松开: pressed=1 released=0 clicked=0，动作被触发，菜单收起
按下后移到别处松开: pressed=1 released=0 clicked=0，菜单仍可见，按钮仍是按下状态
```

后两行和源码是一致的。头一行是对不上的，6.12 上松开事件被送回了按钮。笔者没有在 6.9.1 上实跑，6.12 的源码笔者也没有读，所以两边的说法并列在这里，笔者不说哪个才是对的。

您要是把提交逻辑连在带菜单按钮的 `clicked` 上，在 6.12 上用户快速点一下就提交了一次，按 6.9.1 的源码则不会提交。您想要点主体做一件事、点箭头出菜单的效果，用 QToolButton 的 `MenuButtonPopup` 模式。您想在弹菜单之前更新菜单项的话，就连 QMenu 的 `aboutToShow`。

## flat 按钮的焦点框去哪了

您的 flat 按钮被鼠标点过，或者您用 Tab 把焦点移了进去，边缘没有任何的焦点提示。Fusion 画按钮面板的时候，flat 并且未按下的分支直接返回，走不到画焦点框的那一段（`qfusionstyle.cpp:720–743`）。通用样式的做法是，flat 的按钮只有按下或选中时才画面板（`qcommonstyle.cpp:1325–1331`）。同一个 flat 按钮笔者渲染了三次，初始的时候、鼠标点击后和 Tab 移入后，三张图笔者两两比较了，不同的像素数都是 0，而点击之后焦点确实落在了按钮上。只用键盘的您，看不出焦点落在了这个按钮上。

flat 用在鼠标和触摸才够得着的地方。您要照顾键盘，样式表里的 `:focus` 就能补上一个背景或边框，写法见手册的 [QSS 样式表](/beginner/03-qtwidgets/04-qss-stylesheet) 一页。别的样式有没有焦点框，笔者没有测。

## flat 不省地方，样式表一上它也不再管绘制

两个文字相同的按钮，一个设了 flat，另一个是没有设的，它们的 `sizeHint()` 和 `minimumSizeHint()` 都是 80×26。`sizeHint()` 的计算里没有 flat 这一项（`qpushbutton.cpp:354–396`）。您以为 flat 更紧凑，它和别的控件对齐时留白一样多。您想紧凑的话，您可以用 `setFixedSize()`，或者用样式表的 `padding` 压内边距。

您给 flat 按钮加了 `background`，看上去和没设 flat 的按钮一样，因为样式表写了 `border` 或 `background` 之后，面板就归样式表绘制了。`setFlat(true)` 加上 `background: blue; border: 1px solid red;` 的按钮，整块都是蓝底红框的样子，左上角也是红的。

您只写了 `border: 1px solid red; border-radius: 8px;`、没写 `background-color` 的话，圆角是生效的。笔者把整个窗口渲染到一张白底图上取样，顶边和左列的头五个像素是窗口底色，红色的边框从第七个像素开始，所以不写 `background-color` 圆角照样生效。别的样式笔者没有测。

## 边框和焦点策略都出自样式

上面几处的现象，根子都在样式怎么读按钮的状态。咱们看按钮当前的几个状态是怎么装进绘制选项里的（`qpushbutton.cpp:281–290`），笔者照原文贴出来：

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

笔者接着看通用样式，它见到 `DefaultButton` 就画默认的边框，见到 `HasMenu` 就画下拉的箭头（`qcommonstyle.cpp:1321–1322`、`qcommonstyle.cpp:1332–1338`）：

```cpp
            if (btn->features & QStyleOptionButton::DefaultButton)
                proxy()->drawPrimitive(PE_FrameDefaultButton, opt, p, widget);
```

样式表里给按钮写了 `border` 的话，这圈边框就有被盖住的可能，您的用户看不出哪个按钮是默认的，您自己也一样。

flat 到了绘制里也只是一个开关。笔者看的是通用样式画按钮面板的地方，flat 并且没有按下或选中的按钮会跳过面板的绘制（`qcommonstyle.cpp:1325–1327`）：

```cpp
            if (!(btn->features & (QStyleOptionButton::Flat | QStyleOptionButton::CommandLinkButton))
                || btn->state & (State_Sunken | State_On)
                || (btn->features & QStyleOptionButton::CommandLinkButton && btn->state & State_MouseOver)) {
```

笔者发现 Fusion 的面板更干脆，flat 并且未按下的按钮直接就返回了（`qfusionstyle.cpp:720–721`，它的 `return` 写在 743 行里）：

```cpp
        if (isFlat && !isDown) {
            if (isDefault) {
```

所以在笔者测的 Fusion 下，flat 按钮连悬停的背景都没有。

焦点策略也是样式给的。笔者查到 `SH_Button_FocusPolicy` 在通用样式里的值是 `StrongFocus`（`qcommonstyle.cpp:5207–5209`），按钮初始化的时候照它来设置（`qabstractbutton.cpp:329`）。StrongFocus 是 TabFocus 和 ClickFocus 的组合，鼠标点了一下，焦点就落在了按钮上，`focusPolicy()` 读出来的是 11。

## 跑一跑配套的工程

入门示例笔者跑的是一个“文件操作对话框”，它的三个分组框各演示了一类按钮，分别是有下拉菜单按钮的分组框、有图标与默认按钮的分组框，还有放 flat 按钮的分组框。窗口底部的标签记录的是最近的一次点击。

```bash
cmake -S src/examples/beginner/03-qtwidgets/17-qpushbutton-beginner -B build/qpushbutton-beginner
cmake --build build/qpushbutton-beginner
./build/qpushbutton-beginner/17-qpushbutton-beginner
```

您启动它的时候，终端会出两条布局相关的警告：

```text
QLayout::addChildLayout: layout QHBoxLayout "" already has a parent
QWidget::setLayout: Attempting to set QLayout "" on QGroupBox "", which already has a layout
```

笔者查过它们的来历，示例自己给同一个分组框挂了两次布局，不影响按钮的演示，详情见手册的 [布局系统](/beginner/03-qtwidgets/01-layout-system) 一页。

进阶示例的窗口分成三个分区，日志区的每行笔者看到都带时间戳。

```bash
cmake -S src/examples/advanced/03-qtwidgets/17-qpushbutton-advanced -B build/qpushbutton-advanced
cmake --build build/qpushbutton-advanced
./build/qpushbutton-advanced/17-qpushbutton-advanced
```

- 第一块：您把焦点放进输入框按 Enter，日志里 `[returnPressed]` 在前，`[clicked] 提交按钮触发` 在后。勾掉“autoDefault = true”复选框再按，只剩 `[returnPressed]`。
- 第二块：您按住带菜单的按钮，手别松开，菜单已经弹了出来，日志里出现了 `[pressed]`。在菜单项上松开，日志记下 `[menu]`。在 6.12 上原地快速点一下还会出一条 `[clicked]`，日志的标签里写着“这条不会出现”，那句话是按 6.9.1 的源码写的。
- 第三块：两个 flat 按钮，右边那个的焦点策略出厂就是 `NoFocus`。两个按钮的 `clicked` 都会进日志，外观上的差别要用眼睛看。Fusion 下两个都没有焦点框。

## 另见

- [速查：QPushButton](/cheatsheet/03-qtwidgets/17-qpushbutton)，信号、属性和常用函数的速查卡。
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
