---
title: "QDialog：exec、模态和 QDialogButtonBox"
description: "exec 为什么停在原地不回来，accept、reject、done 三条关闭路各走哪段代码，Esc 和关窗按钮默认走哪，按钮盒的排法和信号按什么分发。行为对照 Qt 6.9.1 源码。"
classes:
  - QDialog
  - QDialogButtonBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QDialog：exec、模态和 QDialogButtonBox

QDialog 管的是“办事用的小窗口”：您把它弹出来，用户填完或者反悔了，它就把一个结果码带了回来，您的主窗口接着办事。普通窗口归的是 QWidget 和 QMainWindow，那一层的窗口没有结果码的概念，咱们在主窗口页能读到它们的分工。

摆一个能用的对话框，您只要一个按钮盒加两句连接：

```cpp
#include <QDialog>
#include <QDialogButtonBox>

auto *box = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel, this);
connect(box, &QDialogButtonBox::accepted, this, &QDialog::accept);
connect(box, &QDialogButtonBox::rejected, this, &QDialog::reject);
if (dlg.exec() == QDialog::Accepted) { /* 用户确认了 */ }
```

## exec 在当前的事件循环里又开了一个

您调 `dialog.exec()`，函数就停在了那一行不回来，对话框关了它才把结果码交出来。停住的原因在源码里是明摆着的：`exec()` 在栈上造了一个 QEventLoop，拿它转了起来（`qdialog.cpp:573–575`），主调函数的栈就压在了这一句上等。窗口的事件处理没停的，界面照画了，定时器也照响了，停的只是您的代码。

同一个对话框被嵌套调了两次 `exec()`，Qt 是当场拦下来的：`d->eventLoop` 已经挂着的话，它就报了警告并返回 -1（`qdialog.cpp:553–556`）。您在模态对话框里再弹一个模态对话框，Qt 是允许的，不过那是两个对话框各转各的循环，您对同一个对象连调两次 `exec()` 才是被拦的那个。

模态的遮挡是 `exec()` 顺手设的：它把 `WA_ShowModal` 打开了（`qdialog.cpp:564`），主窗口在对话框开着期间就收不到您的鼠标和键盘了。您想只要“锁父窗口、放过兄弟窗口”的范围，就得用 `setWindowModality()` 自己定的，`exec()` 不会替您换挡。

## done 是真身，accept 和 reject 是它的两个门面

咱们看三条关闭路，`done(int)` 是干活的那个：它把结果码交给 `QDialogPrivate::close()` 去关窗（`qdialog.cpp:608–611`），然后按结果码决定补发哪个信号的，Accepted 发的是 `accepted()`，Rejected 发的是 `rejected()`，末了再发 `finished(r)`（`qdialog.cpp:618–627`）。`accept()` 和 `reject()` 是咱们各写一行的转调（`qdialog.cpp:634–646`），语义上的差别只有结果码。

自定义结果码您直接调 `done(10)` 这样的就行，返回之后您用 `result()` 读它。您设了 `WA_DeleteOnClose` 的话，`exec()` 在返回以前就把对话框整个删掉了（`qdialog.cpp:585–588`），所以 `exec()` 返回之后您不能再摸那个指针，要的数据您在返回的那一行当场拿走。

## Esc 和右上角的关闭，默认都走 reject

用户按了 Esc 的话，您能在 `keyPressEvent` 里看到 `QKeySequence::Cancel` 命中，它就直接调了 `reject()`（`qdialog.cpp:696–697`）。用户点了标题栏的关闭按钮，`closeEvent` 里的 `reject()` 也是头一句（`qdialog.cpp:727–737`），对话框还看得见的话事件就被标成了 ignore，窗口就留在屏上了。两条路是殊途同归的，走的都是 reject 的结果码。

所以您在 `reject()` 里写了“弹确认框问用户真的要退吗”的话，Esc 和关窗就都会被这一道拦住了，这是把拦截逻辑收拢到一个地方的合法做法。您反过来只想拦关窗按钮、放 Esc 走的话，拦截就得写进 `closeEvent()` 的覆写里的，写在 `reject()` 里会把两条路一起挡掉的。

## 回车点到默认按钮

对话框的 `keyPressEvent` 拿到回车的时候，会去翻全部的子按钮，找到 `isDefault()` 为真并且可见的那个，就调它的 `click()`（`qdialog.cpp:703–713`）。翻不到默认按钮的话，回车就被标成 ignore 放走了。这一段是和 QPushButton 的 `autoDefault` 连着转的，按钮那边谁升谁降的细节，咱们在手册的 [QPushButton](/beginner/03-qtwidgets/17-qpushbutton) 一页讲过了。

要点是它找的 `isDefault()` 是个瞬时值。焦点落到了取消按钮上，取消就临时顶了默认的身份，这时回车点的就是取消。您要回车永远点确定，就得把其他按钮的 `setAutoDefault(false)` 和 `setDefault(false)` 成对写上，两句要一起写的。

## QDialogButtonBox 的排法跟着平台主题走

您写 Ok 和 Cancel 的顺序，和用户屏幕上看到的顺序往往对不上，这不是您的代码错了。按钮盒建布局的时候问样式要 `SH_DialogButtonLayout` 这个提示（`qdialogbuttonbox.cpp:138–142`），通用样式的答案是 Windows 排法打底，平台上有的主题就换成主题自己的排法（`qcommonstyle.cpp:5280–5285`），macOS 的确认在右、Windows 的确认在左，都是主题给的答案。您自己摆 QPushButton 就得自己背这些惯例了，按钮盒替您背的。

一个推论值得您记着：想微调按钮位置去写死坐标，是和主题对着干的，正确的路子是换 `ButtonRole` 或者用 `setOrientation()` 换横竖的。

## accepted 和 rejected 按角色发，不按按钮发

您给按钮盒加了一个自定义按钮，点它之后盒子里响的是哪个信号，答案是按 `ButtonRole` 查表的：点击刚进来就进 `handleButtonClicked()`，按钮的角色是 AcceptRole 或 YesRole 就发 `accepted()`，落到了 RejectRole 或 NoRole 就发的是 `rejected()`（`qdialogbuttonbox.cpp:872–899`）。您用 `addButton("导入", QDialogButtonBox::AcceptRole)` 加的按钮，用户点了它，对话框的 `accept()` 就被连接牵着走了，按钮的文字里连“确定”两个字都没有的，它也是一样被点的。

所以拿自定义按钮当“既有动作又不动结果”的开关时，角色您要选 ActionRole 的，选了 AcceptRole 它就会顺带关掉对话框了。

## 头一个 AcceptRole 按钮会自己升为默认

按钮盒显示的时候会做一件您没交代的事：它翻出角色列表里头一个 AcceptRole 的 QPushButton，对话框里没有任何默认按钮的话，就把它设成了默认（`qdialogbuttonbox.cpp:998–1043`），这段逻辑是在 QEvent::Show 到来时执行的（`qdialogbuttonbox.cpp:1058–1060`）。“按钮盒一摆，回车就有点”，来历就在这里的。

您想指定别的按钮当默认，就在自己的按钮上显式调 `setDefault(true)`，它的判断见到已经有一个默认按钮，就判了真，升迁也就不再发生了。您只把 `autoDefault` 关掉是拦不住这段的，它查的是 `isDefault()`，上一节说过怎么成对地关了。

## show 立刻回来，exec 才会等

`show()` 走的是 QWidget 的显示路径，调进去就马上返回了，调用方的代码接着往下跑，主窗口还是照常响应用户的。您想让对话框“挡住用户但挡不住代码”，用 `show()` 就对了，不过这时对话框对象不能是栈上的局部变量，您的函数一返回它就析构了，用户连一眼都看不到它的。咱们常见的做法是 `new` 出来挂着，配一个 `WA_DeleteOnClose` 让它关闭时自动删掉的，访问之前您要检查指针还在不在。

第三条路是咱们要说的 `open()`，它把您的对话框按窗口级模态显示了出来，`finished()` 信号一响您就能收数据，指针都不用自己持的。三类入口怎么挑，就看您想让调用方停不停了。停的话您用 `exec()`，不停的话用 `show()` 或 `open()`。

## 跑一跑配套的工程

入门示例是咱们准备的一个个人信息编辑窗口，它的两个按钮各开一种对话框：模态的编辑窗用 `exec()` 等结果码回来，非模态的查找面板用 `show()` 立刻返回。您点确定，主窗口的文本区就换成刚填的信息，点取消则什么也不改。

```bash
cmake -S src/examples/beginner/03-qtwidgets/06-dialog-system-beginner -B build/06-dialog-system-beginner
cmake --build build/06-dialog-system-beginner
./build/06-dialog-system-beginner/06-dialog-system-beginner
```

它是纯图形界面的，终端里是不出东西的，结果都画在窗口上了。您开两个查找面板也不会被挡，那是非模态的效果。编辑窗开着的时候主窗口点不动，那是 `exec()` 的模态在起作用。

进阶示例演示的是模态范围的选择：咱们在主窗口旁边摆了一个没有父子关系的独立工具窗口，窗口级模态的对话框锁不住它，应用级模态的能把它一起冻住。

```bash
cmake -S src/examples/advanced/03-qtwidgets/06-dialog-advanced -B build/06-dialog-advanced
cmake --build build/06-dialog-advanced
./build/06-dialog-advanced/06-dialog-advanced
```

您点窗口级那颗按钮，弹出的对话框挡不住工具窗口，您还能点它。您点应用级那颗，整个界面里只有对话框接得住您的鼠标，关掉才还给您。

## 另见

- [速查：QDialog 与 QDialogButtonBox](/cheatsheet/03-qtwidgets/06-dialog-system)，创建、连接按钮盒和三种显示方式的速查卡。
- [手册：QDialog](/beginner/03-qtwidgets/60-qdialog)，QDialog 类本身的信号与属性。
- [手册：QDialogButtonBox](/beginner/03-qtwidgets/61-qdialogbuttonbox)，标准按钮枚举与角色的参考。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，autoDefault 与默认按钮跟焦点走的细节。
- [手册：QMessageBox](/beginner/03-qtwidgets/62-qmessagebox)，现成的问答与小提醒对话框。
- [手册：QWizard](/beginner/03-qtwidgets/69-qwizard)，多步流程比嵌套对话框更合适的场合。
- [教程：给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox](/gui/08-window-commands-dialogs/08-apply-ok-cancel-dialog)，按钮盒在真实窗口里的用法。
- [教程：回车提交与 Esc 退出，和输入法选词冲突时怎么办](/gui/07-input-and-accessibility/03-enter-escape-versus-ime)，回车和 Esc 撞上输入法时怎么办。
- [文档：QDialog（Qt 6）](https://doc.qt.io/qt-6/qdialog.html)，[QDialogButtonBox（Qt 6）](https://doc.qt.io/qt-6/qdialogbuttonbox.html)。
