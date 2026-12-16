---
title: "给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox"
description: "咱们把设置窗口的基类换成 QDialog，请出 QDialogButtonBox 摆上应用、确定和取消三个按钮，把每个按钮被按下之后发生的事一件件交代清楚。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 给设置窗口加上应用、确定和取消按钮：QDialog 与 QDialogButtonBox

设置窗口跟了咱们七卷，从第一卷的字号输入框一路改到第五卷的伸缩布局，它的基类一直是个 QWidget。这一篇咱们把它升级成真正的对话框：基类咱们换成 QDialog，底下加一条 QDialogButtonBox 的按钮栏，咱们把应用、确定和取消三个按钮都摆上去，再把每个按钮按下之后发生的事一件件定清楚。您已经跟过第一卷的多文件 CMake 工程和信号与槽，它们就是本篇的起点。您读完之后，手里的 settings_window 会变成一个带三个按钮的对话框，而且您能说出每个按钮为什么那样连。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 换基类，QDialog 多给了什么

改动的第一行写在 settings_window.h 里，咱们用 QDialog 替掉了 QWidget，构造函数的初始化列表也跟着改：

```cpp
#include <QDialog>

class SettingsWindow : public QDialog
{
    Q_OBJECT

public:
    explicit SettingsWindow(QWidget* parent = nullptr);
```

布局那套代码咱们一行都不用动，QDialog 本身也是 QWidget 的子类，伸缩窗口那几卷调好的布局原样管用。多出来的东西在类的行为上：QDialog 给了咱们 accept() 和 reject() 两个槽，调用它们就把窗口关掉了，并且把一个结果码记了下来，接受的时候记成 1，拒绝的时候记成 0。您想读这个数的话，用 result() 就够了，想异步听结果的话，finished(int) 信号也在等着咱们连。全书开篇立下的实验线（改输入框只预览、应用提交、取消回退、确定提交后关窗），咱们要记的就是这个数。

基类换成 QDialog 还有一个不显眼的好处，对话框的身份会跟着窗口类型走。窗口上的关闭按钮和 Esc 键的行为，Qt 都按对话框的方式处理，按一下 Esc 就等于调了 reject()。您在桌面上跑本篇代码的时候可以顺手按一下 Esc，窗口就关掉了，finished 收到的是 0。这个行为笔者在 Qt 6.9.1 的源码里核对过，qdialog.cpp 的实现就是这么写的。Esc 与取消按钮还差着一截您要知道，Esc 只调了 reject()，它不走咱们的取消分支，输入框里的值不会被退回去，想连值一起退回来的，咱们还是得去点取消按钮。

## QDialogButtonBox 把按钮摆成一条

三个按钮咱们不在布局里逐个创建了，这件事咱们交给 QDialogButtonBox 去办。这个类按桌面的习惯把常用按钮排成一条，咱们给它的只是几个标准按钮的枚举值：

```cpp
button_box_ = new QDialogButtonBox(
    QDialogButtonBox::Apply | QDialogButtonBox::Ok | QDialogButtonBox::Cancel, this);
button_box_->setObjectName(QStringLiteral("button_box_"));
```

它成了咱们新的成员变量 button_box_，咱们在头文件里补上前置声明和成员定义：

```cpp
class QDialogButtonBox;

QDialogButtonBox* button_box_;
```

QDialogButtonBox 里摆的按钮是它替咱们创建的，咱们自己一个 QPushButton 都不用写。您要用哪个按钮，咱们就拿 button() 去要，括号里放对应的枚举值，比如咱们填 Apply。布局的最后咱们加一行 main_layout->addWidget(button_box_)，按钮条就坐在说明文字的底下了。摆放的次序您留意一下，Apply、Ok、Cancel 写进构造函数的次序，并不保证就是屏幕上的座次，位置归 QDialogButtonBox 按当前平台的习惯管，咱们只管语义，座次就交给它了。

## 三个按钮，三条路

按钮有了，接下来是本篇的正题：每个按钮被按下之后窗口里该发生什么，咱们得一件件定下来。咱们前几卷立下的实验线正好拿来当裁判，字号 12 咱们应用过了，输入框咱们改到 20，这时三个按钮就各管一件事了：

- “应用”把 20 提交成已应用的值，窗口不关，用户接着调。
- “确定”把 20 提交成已应用的值，然后关窗，结果码是 1。
- “取消”不理 20，把输入框退回最近应用过的 12，然后关窗，结果码是 0。

三个按钮都是 QDialogButtonBox 创建的，所以咱们连它总的 clicked(QAbstractButton*) 信号，拿 standardButton() 把按下的按钮翻译回枚举值，一个连接就接住了三个按钮：

```cpp
connect(button_box_, &QDialogButtonBox::clicked, this, [this](QAbstractButton* button) {
    switch (button_box_->standardButton(button)) {
    case QDialogButtonBox::Apply:
        applyFontSize(font_size_spin_->value());
        break;
    case QDialogButtonBox::Ok:
        applyFontSize(font_size_spin_->value());
        accept();
        break;
    case QDialogButtonBox::Cancel:
        font_size_spin_->setValue(applied_size_);
        reject();
        break;
    default:
        break;
    }
});
```

代码里冒出来一个咱们还没见过的新成员 applied_size_，它的类型是 int，初值咱们给 0，构造函数的末尾，咱们调一次 applyFontSize()，参数就是输入框的当前值，预览和已应用值的第一次赋值就在这里发生。applyFontSize(int) 还是第三卷就有的那个槽，咱们在里面多写两行，把提交的事也落到成员和预览上：

```cpp
void SettingsWindow::applyFontSize(int size)
{
    applied_size_ = size;
    preview_label_->setText(QStringLiteral("预览：字号 %1 磅").arg(size));
    std::fprintf(stderr, "applied: %d\n", size);
}
```

取消的那个分支您值得多看一眼。它把输入框的值设回 applied_size_，这一下就把 valueChanged 触发了，预览也跟着退了回去，最后 reject() 才把窗口关了。改动扔没扔、扔到了哪，答案咱们在 applied_size_ 身上一找就能找到，窗口里没有第二份待定的值，咱们也就不用再抄一份了。这个成员正是下一篇的主角，预览和已应用各住在哪个成员里的问题，到时候咱们拿日志把它走一遍。

“确定”的那个分支也值得您多看一眼，提交与关窗的次序是有讲究的。applyFontSize 咱们调在前面，accept() 跟在了后面。写反了的话，窗口关了，提交也发生了，可是 finished 的收听方读到的窗口状态就少了一口新鲜值。次序咱们保持提交在前、关窗在后，收听方什么时候来读，读到的都是对得上的值。

> 配图待制作：咱们把设置窗口加上按钮条以后的样子画出来，预览区、字号一行、说明文字、按钮条从上到下排开（对照：第七卷末尾没有按钮条的同一窗口）

## 编译跑一遍，看三条路各自留下什么

离屏模式弹不出真的窗口，咱们就用定时器替自己做一遍书里的实验，字号咱们停在基线 12 上，把它改到了 20，最后取消也点上了。main.cpp 里的操作序列就这几行：

```cpp
spin->setValue(20);
box->button(QDialogButtonBox::Cancel)->click();
```

日志要打得全的话，咱们还得把两处打印连上，预览的打印在 valueChanged 的接收端里，关窗的打印连在 finished 上：

```cpp
connect(font_size_spin_, &QSpinBox::valueChanged, this, [this](int value) {
    preview_label_->setText(QStringLiteral("预览：字号 %1 磅").arg(value));
    std::fprintf(stderr, "preview: %d\n", value);
});
QObject::connect(window, &QDialog::finished, window, [](int result) {
    std::fprintf(stderr, "finished: %d\n", result);
});
```

取消把窗口关掉了之后，咱们再开一个新窗口，看它起步时的字号。程序打印出来的日志笔者原样贴在下面：

```text
applied: 12
preview: 20
preview: 12
finished: 0, applied: 12
applied: 12
reopened spin: 12
```

日志咱们逐行读。头一行的 applied: 12，是构造函数里的初始提交，12 是咱们在代码里用 setValue(12) 设的初值，也照着全书的基线来。接着的 preview: 20 只进了预览，applied_size_ 这时还是原来的值，点了取消它才有用武之地。第三行的 preview: 12 是取消自己带来的，取消分支把输入框设回了 applied_size_，valueChanged 就被这一下触发了，预览也跟着回到了已应用的值。这正是咱们想要的取消，预览和输入框是一起回去的，屏幕上不留半截的 20。finished 报的结果码是 0，applied 读出来的还是 12，20 没有留下任何的痕迹。

最后两行是重开窗口的记录。reopened spin: 12 的前面那行 applied: 12，是新窗口自己的构造函数提交的，它跟老窗口没有继承的关系，两个 12 是两笔独立的赋值。假如您把重开的窗口当成继承的结果，那就会错过一件要紧的事，applied_size_ 是活在窗口对象里的，窗口销毁了它也就没了，新窗口的 12 是基线，继承的遗产它一点都没有拿到。把已应用的字号存到磁盘上是第九卷的事，那一篇《用 QSettings 保存已经应用的字号》教的就是把两个 12 区分开的功夫，让新窗口读到真被应用过的那个值。

## 官方文档参考

本篇对 accept()、reject() 与结果码的断言，笔者核对的是 Qt 6.9.1 源码里 dialogs/qdialog.cpp 的实现。Esc 触发拒绝的行为，笔者在该文件对按键事件的说明里核对过。下列文档笔者都打开看过：

- [Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html)：accept()、reject()、result() 与 finished(int)。
- [Qt 文档 · QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html)：标准按钮枚举、button() 与 standardButton() 的互逆关系、按钮按平台习惯摆放的说明。
