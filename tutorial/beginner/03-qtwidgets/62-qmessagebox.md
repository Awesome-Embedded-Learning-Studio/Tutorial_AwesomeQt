---
title: "QMessageBox：默认按钮、Esc 和自定义按钮的返回值"
description: "静态函数一行调用时默认按钮是谁挑的，Esc 和关闭钮由谁接住，自定义按钮下 exec 返回什么，详细文本和复选框的所有权归哪边。行为对照 Qt 6.9.1 源码。"
classes:
  - QMessageBox
  - QDialogButtonBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMessageBox：默认按钮、Esc 和自定义按钮的返回值

QMessageBox 是您向用户弹一句话、收回一个答复的对话框，常用的问法它替您包成了四个静态函数。按钮的排布和角色语义，由它内里的一只 QDialogButtonBox 承担，模态和 exec 的底层语义它从 QDialog 继承，手册的 [对话框系统](/beginner/03-qtwidgets/06-dialog-system) 一页讲的是后一层。

最常见的调用您一行就写完了，您问一句，程序照您的返回值走：

```cpp
#include <QMessageBox>

auto ret = QMessageBox::question(this, "确认删除",
    "确定要删除选中的文件吗？",
    QMessageBox::Yes | QMessageBox::No,
    QMessageBox::No);
if (ret == QMessageBox::Yes)
    deleteFiles();
```

## 静态函数一行调用，默认按钮是它替您挑的

您写了 `QMessageBox::question(this, "退出", "确定退出吗？")`，没传默认按钮的话，弹出的对话框里两个按钮哪个都不亮，回车就没了落点。问题出在四个静态函数共同走的路上。它们全进了 `showNewMessageBox`（qmessagebox.cpp:1727–1765），咱们看它里面的挑法：您显式传了 `defaultButton`，匹配的那枚当选，您没传的话，它挑头一枚挂 AcceptRole 的按钮（qmessagebox.cpp:1755–1761）。

麻烦出在 question 的默认按钮组合上，它是 Yes 和 No 的组合（qmessagebox.h:178–180），而 Yes 挂的角色是 YesRole（qmessagebox.cpp:785）。挂 AcceptRole 的按钮（qmessagebox.cpp:768–792），咱们数下来只有 Ok、Save、Retry 这一类。挑默认的循环只认它，YesRole 它是看不上的。所以您不传 `defaultButton` 的话，question 弹出来就没有默认按钮了。另外三个函数是不受影响的，默认的组合都只有一枚 Ok（qmessagebox.h:168–176、188–206），而 Ok 就是 AcceptRole，默认位置落在了它头上。

所以破坏性确认的对话框，`defaultButton` 您要显式传 `QMessageBox::No`，回车的落点才不会替用户做了决定，开头的那段代码就是这么写的。`showNewMessageBox` 末尾跑的是 `exec()`（qmessagebox.cpp:1762），它返回 -1 的话对外报 Cancel（qmessagebox.cpp:1762–1763），您收到的返回值总有交代。

## 按 Esc 或者点了关闭钮，替您表态的是谁

用户按了 Esc，消息盒要把这次的退出折算成点过某枚按钮，咱们把它叫作逃生钮。而在每次显示之前，`setVisible` 都会替咱们把 `detectEscapeButton` 跑上一遍（qmessagebox.cpp:1665），咱们把判定链的顺序数出来。您显式 `setEscapeButton` 过的按钮直接当选（qmessagebox.cpp:1086–1089）。没有的话看有没有 Cancel，有的话就归它（qmessagebox.cpp:1091–1094）。只剩一枚按钮的，那枚就是逃生钮了（qmessagebox.cpp:1096–1101）。两枚按钮里有一枚是详情按钮的，另一枚就接任了（qmessagebox.cpp:1103–1111）。再往后找唯一的 RejectRole（qmessagebox.cpp:1113–1124），然后找唯一的 NoRole（qmessagebox.cpp:1126–1136）。哪一步找到了就停，两枚候选撞在了一起，结果就清空了。

`keyPressEvent` 接到了 Esc，就把逃生钮替您 `click()` 一遍（qmessagebox.cpp:1568–1575），您按 Esc 等于点了它。关闭钮走的也是同一条链，逃生钮存在的话，点关闭钮就等价于点了它（qmessagebox.cpp:1520–1524）。整条链空手而归的话，`closeEvent` 直接把关闭事件 ignore 掉了（qmessagebox.cpp:1515–1518），窗口您就点不动了。

判定链空手的情形是有的，您给了两枚 RejectRole 的自定义按钮，唯一的 RejectRole 找不出来，逃生钮就成了空。咱们想避开它的话，给对话框留一枚 Cancel 或者 No 的话，Esc 和关闭钮就都有了去处。

## 自定义按钮时 exec 的返回值是一串暗号

您用 `addButton("覆盖", QMessageBox::AcceptRole)` 加了自定义按钮，然后拿 `exec()` 的返回值跟 `QDialog::Accepted` 比，两边是永远对不上的。返回值出自 `execReturnCode`（qmessagebox.cpp:448–470）：标准按钮返回它自己的枚举值，Yes 返回的就是 `QMessageBox::Yes`。自定义按钮返回的是一串暗号，值是 `QDialog::Accepted` 加上它在列表里的序号再加一（qmessagebox.cpp:462–466），注释写明了这是刻意避开 `QDialog::DialogCode` 的取值范围。Accepted 的值是 1，暗号最小是从 2 起的，您拿 Accepted 去比的话，什么也匹配不到。

自定义按钮的点击，您用 `clickedButton()` 来判断（qmessagebox.cpp:458–460 的注释也是这个意思），跟 `addButton` 存下来的指针做相等比较：

```cpp
auto *overwrite = box.addButton("覆盖", QMessageBox::AcceptRole);
auto *skip = box.addButton("跳过", QMessageBox::RejectRole);
box.exec();
if (box.clickedButton() == overwrite)
    overwriteFile();
else if (box.clickedButton() == skip)
    skipFile();
```

您要枚举值的话就走标准按钮的路，用 `button(QMessageBox::Yes)->setText("删除")` 改一下它的文字，返回值照旧是原来的 `QMessageBox::Yes`，两头的好处您都拿得到。

## 详细文本和复选框，都是懒创建的，所有权归消息盒

您调了 `setDetailedText`，您的对话框底部才多出一枚 Show Details 按钮和一块详情区，不调的话就没有了。设置的时候它懒创建两样东西（qmessagebox.cpp:2626–2635），一块是只读的 QTextEdit，另一块就是 DetailButton 了。详情文本永远是纯文本的，属性文档一句写明了（qmessagebox.cpp:2598），HTML 它是不认的。

有个细节您要留意。DetailButton 是用 `addButton` 挂进去的，挂的角色是 ActionRole（qmessagebox.cpp:2632–2633），而 `addButton` 会把自动补 Ok 的标志清掉。`setDetailedText` 特意把这个标志存下来又恢复了（qmessagebox.cpp:2631–2634），修复的记录是 QTBUG-39334。效果是您设完详情文本、一枚按钮都没加，显示的时候 Ok 照样自动补上了（qmessagebox.cpp:1663–1664），盒子不会只剩一枚孤零零的详情按钮。

复选框也是同样的归属。`setCheckBox` 的文档一句写明了，消息盒接管复选框的所有权（qmessagebox.cpp:1200），换进去的时候旧的复选框被藏起来、摘出布局，父对象是消息盒的话就地销毁（qmessagebox.cpp:1213–1220）。您创建完 `new QCheckBox` 就直接交给它，生命周期不用咱们管，也别再自己 delete 它了。

## 跑一跑配套的工程

入门示例的窗口顶上一排五个按钮，下面一块只读的文本区，咱们每次的答复它都记下来：

```bash
cmake -S src/examples/beginner/03-qtwidgets/62-qmessagebox-beginner -B build/62-qmessagebox-beginner
cmake --build build/62-qmessagebox-beginner
./build/62-qmessagebox-beginner/62-qmessagebox-beginner
```

它是窗口程序的，跑起来终端里是没有输出的，您按下面的顺序点一遍，答复都落在了文本区里：

- 信息提示：您看到一枚带蓝色 i 图标的提示框，只有一枚 Ok，点了它，文本区记一条已确认。
- 警告提示：您在 Ok 和 Abort 两枚按钮里挑，点哪枚，文本区记的就是哪枚。
- 严重错误：按钮区多出一枚 Show Details，您点开它，底部展开一块只读的详情区，文字可以选中复制。Retry 和 Cancel 里默认在 Cancel 上，回车落点是保守的。
- 确认操作：两枚标准按钮被改成了文字，删除和保留，默认按钮显式设在了保留上（MainWindow.cpp 第 128 行），您按回车也删不掉东西。
- 模拟后台任务：按钮禁用两秒，示例用 QTimer 模拟后台完成，再经 `QMetaObject::invokeMethod` 配 `Qt::QueuedConnection` 把弹窗投递回主线程（MainWindow.cpp 第 150 行附近），文本区记了启动，又记了完成。

## 另见

- [速查：QMessageBox](/cheatsheet/03-qtwidgets/62-qmessagebox)，四个静态函数、自定义按钮和详细文本的速查卡。
- [手册：QDialog](/beginner/03-qtwidgets/60-qdialog)，模态、exec 和对话框基类的用法。
- [手册：QDialogButtonBox](/beginner/03-qtwidgets/61-qdialogbuttonbox)，按钮角色制的老家，QMessageBox 内里那只按钮盒。
- [教程：少打断一次操作：行内提示、QMessageBox 与重复报错的处理](/gui/08-window-commands-dialogs/13-inline-hint-versus-messagebox)，什么时候该弹框、什么时候用行内提示。
- [文档：QMessageBox（Qt 6）](https://doc.qt.io/qt-6/qmessagebox.html)，[QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html)，[QCheckBox](https://doc.qt.io/qt-6/qcheckbox.html)。
