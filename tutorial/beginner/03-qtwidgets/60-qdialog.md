---
title: "QDialog：模态、返回值和关闭的语义"
description: "exec 把代码停在哪、三种模态各冻住谁、open 借的模态什么时候还、accept 和 reject 最终都汇到哪，按钮盒为什么不替您接线。行为对照 Qt 6.9.1 源码。"
classes:
  - QDialog
  - QDialogButtonBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QDialog：模态、返回值和关闭的语义

QDialog 管的是弹出来问一句、答完就收的窗口，您在它上面摆控件、接按钮。常驻的工作区归 QMainWindow，对话框用完就关了，而 QMessageBox、QFileDialog 这些现成的对话框也都从它继承，所以本页讲的机制，同时是它们的地基。

摆一个最小的，按钮盒的 accepted、rejected 要您自己连到对话框上，原因在下面的“按钮盒不会替您接线”的一节里说清了：

```cpp
#include <QDialog>
#include <QDialogButtonBox>
#include <QVBoxLayout>

auto *dlg = new QDialog(parentWidget);
auto *buttons = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel, dlg);
connect(buttons, &QDialogButtonBox::accepted, dlg, &QDialog::accept);
connect(buttons, &QDialogButtonBox::rejected, dlg, &QDialog::reject);
auto *layout = new QVBoxLayout(dlg);
layout->addWidget(buttons);
```

## exec 停在原地，事件照常分发

您调 `exec()` 想要模态，代码看起来就停在了这一行。它停的不是 QApplication 的主循环，主循环照常在跑的，`exec()` 只是叠了一层局部的循环：

```cpp
// exec 的本体：栈上一只 QEventLoop（qdialog.cpp:573–575，摘录）
QEventLoop eventLoop;
d->eventLoop = &eventLoop;
(void) eventLoop.exec(QEventLoop::DialogExec);
```

定时器、网络回复、排进队列的删除事件，都在这层循环里照常地分发，所以对话框打开的期间界面不会僵。您对同一只对话框连调两次 `exec()`，收到的是一条 qWarning 加返回 -1（`qdialog.cpp:553–556`），递归的循环它进门就拦下了。等待返回的期间它还留了 QPointer 的后手（`qdialog.cpp:569、577–578`），对话框对象要是中途没了，`exec()` 就直接给您返回 Rejected，程序不会崩的。

exec 和 WA_DeleteOnClose 同用也是安全的，删除的时机收归 `exec()` 一手管了：进门时它把该属性临时摘掉（`qdialog.cpp:558–559`），循环结束后再由它自己补上了 delete（`qdialog.cpp:586–587`）。任何让对话框隐藏的路径都能放行 `exec()`，因为对话框藏起来的时候，QDialogPrivate::setVisible 就会替您调 `eventLoop->exit()`（`qdialog.cpp:839–842`），您写 hide() 手动收场，循环也是照放行的。

您拿 `exec()` 写主流程的话，要清楚这层循环里谁都插得了队，对话框的父窗口在其中被删掉是文档写成事故例子的场景。咱们建议的路线是，栈上建您的对话框，让 `exec()` 替您等返回，返回后您把数据读出来，这是省心的写法。

## 三种模态粒度，冻结的范围递进

模态是三档的（`qnamespace.h:1555–1559`）：NonModal 谁都不冻，WindowModal 冻住对话框的父窗口链，ApplicationModal 冻整个应用的窗口。您多数时候要的是最后一档。

“exec 默认冻结全应用”这句话是对的，机制却绕了一道：`exec()` 置的是 WA_ShowModal 属性（`qdialog.cpp:563–564`），属性的处理在 QWidget 源码里，置位时若 windowModality 还没被您显式设过，就自动地提为 ApplicationModal（`qwidget.cpp:11462–11468`）。`exec()` 自己并不看 modal 属性的值，进门一律按模态给您弹（`qdialog.cpp:996–1005`）。

`setModal(true)` 是同一通道的便捷写法，内部就是一行的 setAttribute（`qdialog.cpp:1010–1013`），配 `show()` 用就得到异步的模态：`show()` 立刻返回，您的代码继续跑，用户却动不了别的窗口。您手动 `setWindowModality(Qt::WindowModal)` 再 `show()`，得到的是窗口级模态加非阻塞，主窗口冻着的，而别的顶层窗口照常活着，工具面板要保持可用的多窗口应用选该档。

## open() 借来的窗口模态，收场还回去

您调 `open()`，它走的是 show 加 WindowModal 的路线（`qdialog.cpp:509–526`）：当前的模态不是 WindowModal 时，它把旧值记下了，随后设成了 WindowModal，顺手把 WA_SetWindowModality 摘掉了，装作模态生来如此的。然后它把结果码清了，`show()` 完了就返回，全程不起事件循环的。

借的模态是要还的。对话框收场时 QDialogPrivate::close 调了 resetModalitySetByOpen（`qdialog.cpp:149`），实现里只要您事后没自己动过模态，旧值就给您原样恢复（`qdialog.cpp:458–471`）。`exec()` 进门也调了它一次（`qdialog.cpp:561`），免得上一场 `open()` 借的模态串了场。您排查“对话框关了，别的窗口还冻着”一类现象的时候，它是必经的检查点。

结果咱们不从返回值拿。信号其实是 accepted、rejected、finished 三个，咱们从它们的身上拿。还有一句得给您带上，`open()` 弹的模态对话框别建在栈上，因为控制权立刻回到了调用方的手里，栈帧散了以后，对话框就成了悬空的对象。

## accept、reject、done：三个信号的老家

accepted、rejected、finished(int) 三个信号的声明在 `qdialog.h:46–48`，发放的现场全在 `done()` 里。`done(int r)` 开头走的是 QDialogPrivate::close，把 r 写进了结果码并隐藏对话框（`qdialog.cpp:608–614`），随后它按结果码分流给您看，Accepted 是发 accepted 的，Rejected 是发 rejected 的（`qdialog.cpp:616–622`），收尾的是 finished(r)，带着原始的参数（`qdialog.cpp:624–625`）。您用 `done(3)` 传自定义码，accepted 与 rejected 都不出声的，只有 finished 应答您。

`accept()` 与 `reject()` 只是 done(Accepted) 与 done(Rejected) 的一行转发（`qdialog.cpp:634–648`），而五个槽在头文件里全是 virtual（`qdialog.h:51–56`）。想在关门前做校验的话，您重写 `accept()` 就够了，因为回车键、代码调用、按钮点击最终都汇到该处了，一处就拦住了全部：

```cpp
void UserConfigDialog::accept()
{
    if (m_nameEdit->text().isEmpty()) {
        m_nameEdit->setFocus();   // 不合规就留在原地
        return;
    }
    QDialog::accept();            // 校验过了才真正关
}
```

另有一条您值得记的信号细节，hide() 或 setVisible(false) 是不发任何信号的，三个信号的文档各自注明了（`qdialog.cpp:1074–1079`），所以信号只认 done 家族的关闭。

## Esc 和标题栏的关闭按钮都走 reject

用户按了 Esc，对话框的 keyPressEvent 里 QKeySequence::Cancel 一命中，它就替您调 reject（`qdialog.cpp:696–698`）。点标题栏的关闭钮走的是 closeEvent，可见的状态下调 reject，拒完还可见就 ignore 掉了关闭事件（`qdialog.cpp:733–737`）。回车走的是另一路，它去找可见的默认按钮，替您 click 一下（`qdialog.cpp:703–714`），所以对话框里的确定按钮，不管您接没接信号，按回车都是能点动它的。

您重写 closeEvent 的话要当心，如果重写的版本既没调 reject 也没调 accept，`exec()` 就可能永远都不返回了，程序停在那的。没有自定义关闭行为的需求，您就不要去碰 closeEvent。

## 按钮盒不会替您接线

有种流传的说法，把 QDialogButtonBox 放进了 QDialog，AcceptRole 的按钮点了会自动调 `accept()`，不用您 connect。咱们打开源码看过，在 qdialogbuttonbox.cpp 里的，没有那层自动的接线。点击走的路径是 handleButtonClicked（`qdialogbuttonbox.cpp:872–904`），头一个发的是 clicked(button)（883 行），随后它按按钮的角色分流给您看。AcceptRole 与 YesRole 的按钮，是发 accepted 的（891 行），而 RejectRole 与 NoRole 的，是发 rejected 的（895 行）。走到该步的时候，信号还停在按钮盒自己的身上。

那 QDialog 那头谁接得了。Qt 自家的对话框全是手动连的，QFontDialog 与 QInputDialog 都写了 `connect(buttonBox, &QDialogButtonBox::accepted, q, &QDialog::accept)`，出处分别在 `qfontdialog.cpp:283` 与 `qinputdialog.cpp:216` 的两行里。所以您写自己的对话框，开头示例里的两句 connect 得您自己敲，忘了它，按钮点了对话框纹丝不动。按钮盒的 show 事件里确实有事发生（`qdialogbuttonbox.cpp:1061–1062`），但那是把头一只 AcceptRole 按钮设成了默认钮，与 accept 的调用无关。

## 从对话框里取数据，读的时机在 exec 返回以后

`exec()` 返回后对话框只是被隐藏了，控件和数据都还在的，所以您在栈对象上直接读是安全的：

```cpp
UserConfigDialog dlg(this);
if (dlg.exec() == QDialog::Accepted) {
    use(dlg.username(), dlg.age());   // 对话框还活着，读得到
}
```

对象什么时候真的没了，看的 WA_DeleteOnClose：该属性触发的 delete 走 deleteLater（`qwidget.cpp:8594–8600`），排进了事件循环稍后执行，所以 accepted 的槽跑的时候对象还活着，您取数据来得及。但排队终究是要执行的，您在槽里再开一只模态对话框，删除的事件就可能插进来。要跨过该段时间用数据的话，您就把数据拷出来，别攥着对话框的指针。复杂对话框还有一个稳的办法，accepted 信号里把数据存进自己的结构体，控件删了，数据还在的。

## 跑一跑配套的工程

入门示例是笔者跑的一个“新建用户加查找”的演示窗，主窗口上摆了模态、非模态、窗口级模态三只按钮和一块结果区，您跑起来照着下面的清单看：

```bash
cmake -S src/examples/beginner/03-qtwidgets/60-qdialog-beginner -B build/qdialog-beginner
cmake --build build/qdialog-beginner
./build/qdialog-beginner/60-qdialog-beginner
```

- 您点“新建用户”，对话框开成了模态，关掉它以前主窗口上别的按钮都点不动。用户名您留空了再点 OK，对话框是不关的，焦点回到了输入框。填齐了再点 OK，结果区里多出刚填的用户名、年龄和角色。点的是取消或按 Esc，结果区记的是取消。
- 您点“查找”，查找对话框开成了非模态，它开着的时候您照样能点主窗口上的别的按钮，两边来回切换都是行的。
- 您点“弹出窗口级模态对话框”，主窗口冻住了，代码是没有停的，结果区立刻追加了一行说明，窗口级模态配 show 的现场就是该现象。

笔者在进阶示例里放了同一只对话框的两条取结果的路径，阻塞的一路用栈对象加 `exec()`，非阻塞的一路用 new 加 WA_DeleteOnClose，accepted 的 lambda 用 QPointer 捕获再判空：

```bash
cmake -S src/examples/advanced/03-qtwidgets/60-qdialog-advanced -B build/qdialog-advanced
cmake --build build/qdialog-advanced
./build/qdialog-advanced/60-qdialog-advanced
```

非阻塞的一路您点开对话框后，主窗口的按钮照样点得动，日志区在持续地追加。阻塞的一路，对话框关掉以前您点主窗口任何地方都没反应，日志停在打开的那一行。

## 另见

- [速查：QDialog](/cheatsheet/03-qtwidgets/60-qdialog)，模态、返回值和取数据写法的速查卡。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，对话框在程序里的整体用法。
- [手册：QPushButton：回车、菜单和扁平按钮](/beginner/03-qtwidgets/17-qpushbutton)，默认按钮与回车的分工。
- [手册：QDialogButtonBox](/beginner/03-qtwidgets/61-qdialogbuttonbox)，按钮角色与跨平台布局。
- [文档：QDialog（Qt 6）](https://doc.qt.io/qt-6/qdialog.html)
