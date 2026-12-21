---
title: "QDialogButtonBox：按钮角色、点击分发和默认按钮"
description: "对话框底部那排按钮的顺序谁说了算，点下去之后信号按什么顺序发，Retry 点出来的是哪个信号，重复添加 Ok 会怎样，头一只确认按钮怎么自己当上默认。行为对照 Qt 6.9.1 源码。"
classes:
  - QDialogButtonBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QDialogButtonBox：按钮角色、点击分发和默认按钮

QDialogButtonBox 管的是对话框底部的那一排按钮，您告诉它要哪几个标准按钮，排列的顺序和按钮的文案，它都按当前平台的规则替您办好。输入的校验它不管，对话框的关闭它也不代办，关闭的接线要您自己把信号连到 QDialog 上。旁边的 QFileDialog 和 QFontDialog 是封装好的成品对话框，它们底下的按钮盒用的就是它。

您创建它只要两行，标准按钮的事用按位或组合传给构造函数，确认和取消的接线您再接到对话框上：

```cpp
#include <QDialogButtonBox>

auto *box = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel, this);
connect(box, &QDialogButtonBox::accepted, this, &QDialog::accept);
connect(box, &QDialogButtonBox::rejected, this, &QDialog::reject);
```

## 一排按钮的顺序，平台说了算

您拿同一份代码去跑，在 Windows 上看到 Ok 站在 Cancel 的左边，换了 macOS 它就站到右边，这不是谁写错了。按钮盒初始化布局的时候，向样式查询 `SH_DialogButtonLayout` 的提示值（`qdialogbuttonbox.cpp:138–141`），拿回来的值决定用哪一副队列。队列的原文住在 QtGui 一侧的 `buttonRoleLayouts` 数组里（`qplatformdialoghelper.cpp:50`），水平方向备了 Win、Mac、Kde、Gnome、Android 五副，咱们把 Win 和 Kde 两副摆出来对比：

```cpp
// WinLayout（qplatformdialoghelper.cpp:54–57，摘录）
{ ResetRole, Stretch, YesRole, AcceptRole, AlternateRole, DestructiveRole,
  NoRole, ActionRole, RejectRole, ApplyRole, HelpRole, EOL, ... },

// KdeLayout（qplatformdialoghelper.cpp:68–71，摘录）
{ HelpRole, ResetRole, Stretch, YesRole, NoRole, ActionRole, AcceptRole,
  AlternateRole, ApplyRole, DestructiveRole, RejectRole, EOL },
```

Win 队列把确认类角色排在左侧的中段，帮助的按钮压尾，Kde 的队列正相反，帮助和重置的按钮站最左，一道 Stretch 弹簧把剩下的位置留给了确认类。样式不认识这个提示的时候，兜底逻辑按编译目标挑的队列（`qplatformdialoghelper.cpp:991–1000`），Linux 和 Unix 落到的就是 KdeLayout。所以您拿着 Windows 风格的设计稿去验收 Linux 上的成品，帮助按钮的位置对不上，这样的代码并没有错，规格里本来就备了两副队列。设计上咱们把角色给对就行，顺序的事交给平台，咱们真要全平台统一，您用自定义样式重写 `SH_DialogButtonLayout` 就能换队列。

## 点下去之后，clicked 打头，便利信号按角色补发

您在 `clicked` 的槽里删掉了那个按钮，紧接着的 `accepted` 还来不来，答案是看运气的，因为分发函数里有一段专门的防护。点击的分发在 `handleButtonClicked`（`qdialogbuttonbox.cpp:872–903`），咱们把它开头几行摆出来：

```cpp
// qdialogbuttonbox.cpp:880–891，摘录
const QDialogButtonBox::ButtonRole buttonRole = q->buttonRole(button);
QPointer<QDialogButtonBox> guard(q);

emit q->clicked(button);

if (!guard)
    return;

switch (QPlatformDialogHelper::ButtonRole(buttonRole)) {
case QPlatformDialogHelper::AcceptRole:
case QPlatformDialogHelper::YesRole:
    emit q->accepted();
    break;
```

咱们把两头分开看：角色在 `clicked` 发出之前就取好了，上面的注释写明了原因，`clicked` 的槽里可能把按钮删掉或者挪走角色，等补发的时候再查就查不着了。中间的 `QPointer` 守卫防的是另一头，槽里若把按钮盒整个销毁了，后面的补发直接取消。活下来的时候，补发按角色的归宿走：AcceptRole 和 YesRole 的归宿是 accepted（`qdialogbuttonbox.cpp:889–892`），RejectRole 和 NoRole 的归宿是 rejected（893–896），至于 HelpRole 的归宿，发的是 helpRequested（897–898）。

## Retry 点下去，出来的信号是 accepted

咱们的错误处理对话框里摆了一只 Retry，您在信号列表里找“重试信号”，是找不到的，因为标准按钮到角色的映射里没有它。映射的 switch 在 `QPlatformDialogHelper::buttonRole`（`qplatformdialoghelper.cpp:946–987`），Retry 和 Ignore 落进 Ok、Save 的 AcceptRole（949–955），点下去补发的是 accepted。Cancel、Close、Abort 的三个按钮，归了 RejectRole（957–961）。所以 Retry 点下去等于一次确认，对话框也就跟着关闭了，您想让它点了不关窗，就得避开现成的标准按钮，用 `addButton` 配 ActionRole 造一只自己的。Apply、Reset、Discard 这几个角色的身上也没有便利信号，点了只有 `clicked` 一条，处理它们的逻辑您连在 `clicked` 上，拿 `standardButton()` 分辨点了的是哪一只。

## addButton 放重复的 Ok，盒里就有两只 Ok

您构造时已经带了 Ok，运行中又调了一次 `addButton(QDialogButtonBox::Ok)`，盒里就会出现两只文案相同的按钮，因为标准按钮版的 `addButton` 直通 `createButton`（`qdialogbuttonbox.cpp:808–813`），这里没有查重的步骤。两只都进 AcceptRole 的队列，您点哪一只都发 accepted，排面上看着像出了毛病，其实是造了两只。指针版的 `addButton(button, role)` 就不一样，它进了门会做一次 `removeButton` 再重新入队（771–782），同一只按钮想换的只是角色，盒子不必拆了重装，角色值越界的请求它会警告然后拒收。想改 Ok 的文案，正确的路是拿 `button(Ok)` 取出现成的按钮再 `setText`，不过尽头还有个空指针，`button()` 对没有的按钮返回 `nullptr`（849–859），您对它直接 `setEnabled` 就是崩溃，判空的一步您省不得。

## removeButton 只摘不删，clear 才整排删

`removeButton` 摘下的按钮还活着，它把按钮从角色队列里取了出来，`setParent(nullptr)`，再把点击和销毁的信号断开（`qdialogbuttonbox.cpp:716–752`），按钮交还给您自己管。`clear` 才是真的整排删除，角色队列里的按钮挨个 delete（644–657）。还有第三种退出的方式是隐藏，按钮盒装了事件过滤器，按钮收到 HideToParent 的时候就退出队列、角色记进备份表（927–928），等 ShowToParent 的时候按记录回队（933–938）。所以您对某只按钮 `setVisible(false)`，它其实只是离队待命，`buttonRole` 照样答得出它的角色（708）。

## 头一只 AcceptRole 按钮，显示时自己升为默认

您没有显式设过默认按钮，对话框一显示了，Ok 的边上就有了默认按钮的那圈框，这是按钮盒替您安排的。按钮盒的 `ensureFirstAcceptIsDefault`（`qdialogbuttonbox.cpp:998–1044`）把头一只 AcceptRole 按钮设为了默认（1029），触发的时机有两个，按钮盒自己的 Show 事件（1062），还有藏起来的确认按钮重新显示（933–938）。它动手之前会查一遍在场的名单，从按钮盒向上找到最近的 QDialog，再遍历整个对话框的按钮，发现已经有别的按钮是默认的就让位不抢（1010–1027）。您想让 Cancel 当默认，自己调一句它的 `setDefault(true)` 就行，这个上位逻辑会给它让路的。

## 跑一跑配套的工程

入门示例是一个应用设置的对话框，您在主窗口点按钮打开它，表单里是应用名称、最大连接数和日志级别的三行，底下的一条分隔线接着一排按钮盒。

```bash
cmake -S src/examples/beginner/03-qtwidgets/61-qdialogbuttonbox-beginner -B build/qdialogbuttonbox-beginner
cmake --build build/qdialogbuttonbox-beginner
./build/qdialogbuttonbox-beginner/61-qdialogbuttonbox-beginner
```

您打开设置对话框，Ok 按钮初始是禁用的，名称框里打了字它才亮起来。您点 Apply，状态行就显示了“设置已应用”，窗口其实不关，您点 Reset 回到默认值，点 Cancel 就回到了主窗口，结果区记下“用户取消了设置”，您点 Ok 保存并关闭，结果区记下保存的内容。

咱们再看进阶示例，它的按钮盒是 Ok、Cancel 加一只自定义的 Help，对话框的底部有一条状态行。

```bash
cmake -S src/examples/advanced/03-qtwidgets/61-qdialogbuttonbox-advanced -B build/qdialogbuttonbox-advanced
cmake --build build/qdialogbuttonbox-advanced
./build/qdialogbuttonbox-advanced/61-qdialogbuttonbox-advanced
```

您点 Help 会弹一只说明框，窗口其实不关，点了 Apply 状态行变蓝，提示的是 Applied，窗其实也不关，您点 Ok 状态行变绿，随后就关了窗，点了 Cancel 状态行变红，提示了 Rejected 随后就关窗。

## 另见

- [速查：QDialogButtonBox](/cheatsheet/03-qtwidgets/61-qdialogbuttonbox)，创建、加按钮、接信号和取按钮实例的速查卡。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，QDialog 的用法和模态的两档。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，回车为什么会点到按钮上，autoDefault 在背后做什么。
- [教程：给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox](/gui/08-window-commands-dialogs/08-apply-ok-cancel-dialog)，三个按钮被按下之后各发生什么。
- [文档：QDialogButtonBox（Qt 6）](https://doc.qt.io/qt-6/qdialogbuttonbox.html)，[QDialog](https://doc.qt.io/qt-6/qdialog.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)。
