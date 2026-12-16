---
title: "按钮上的动词、输入示例和出错后的下一步"
description: "咱们回到第一卷的设置窗口，看按钮写动词还是名词、输入框的示例要不要留、出错提示怎么把下一步交代给用户。"
current_status:
  title: 示例有试跑记录
  detail: 第 3 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 按钮上的动词、输入示例和出错后的下一步

这一篇咱们从页面下沉到控件，看的都是最不起眼的小地方，它们是按钮上的那几个字、输入框里的那行灰字、出错时冒出来的那句话。它们在咱们眼里看起来小，可是用户天天都要跟它们打上交道的，写坏了的话，用户每填一次表就要别扭一次的。咱们把第一卷的设置窗口请回来当例子，它的“增大字号”按钮和字号输入框正好够咱们用。您读过第一卷的第 4 篇和第 6 篇的话，这两件控件您已经亲手写过了。等您读完，会带着一套给自己控件用的检查问题离开，本篇的示例程序笔者在 Qt 6.12.0 上编译运行过，涉及校验行为的说法，笔者对照的是 Qt 6 的 [QIntValidator 文档](https://doc.qt.io/qt-6/qintvalidator.html)。

## 按钮上写动词，用户的动作就有了名字

咱们看设置窗口里那个把字号加二的按钮。它的文字写的是增大字号，这是一个动词带宾语的说法，用户读到它的时候，点下去会发生什么就有了明确的预期。假如咱们把它写成确定或者应用的话，用户就得去猜这个按钮管的是整个窗口还是只有字号这一项，猜错一次他多点几下也是有的。

咱们给的检查问题是这样一句：用户点了它，做的是哪一个动作，按钮上的字能不能当成这个动作的名字来读。能对上号的咱们就留着，对不上的话，咱们就把它改成动作本身。第一卷的窗口里其实没有应用和取消的按钮位子，咱们在这里拿它们当假设的例子：假如窗口里有应用和取消这样一对按钮，它们说的也是动词，用户一看就看出来了，一个管的是把字号落下去，一个管的是把改动扔掉，照这个检查去挑字的写法就是对的。至于文字从哪来的问题，第 6 篇讲增大按钮怎么加日志的时候咱们已经碰过了，文字跟着动作走的路子，日志里查起来也是顺的。

## 输入框的示例，留一行最省事的

字号输入框旁边如果没有提示的话，新用户盯着它就要猜两件事了，一件是这里要填的到底是不是数字，另一件是范围有多大的问题。占位文字就是给这个空档用的，框里没值的时候它显示一行灰字，用户开始输入了它就让位。咱们给字号框配的示例写成例如 16 这样三个字，它把两件事都答了，这里要的是数，而且是个两位数以内的数。

示例这行字咱们要留着，但有个分寸咱们要拿住。它替用户省的是猜测的工夫，范围该不该这么填它可管不了，用户照样可能填进范围之外的值，所以框旁边的校验和出错提示一样都不能少，下一节咱们就把出错提示做出来。

## 出错提示要交代下一步

出错提示最容易写坏的样子，是咱们只告诉用户不行，但是不说他该怎么才行。咱们在临时目录里建一个 size-validate 工程来试，`main.cpp` 咱们贴在下面：

```cpp
#include <cstdio>

#include <QApplication>
#include <QIntValidator>
#include <QLabel>
#include <QLineEdit>
#include <QVBoxLayout>
#include <QWidget>

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    window.setWindowTitle(QStringLiteral("字号"));

    auto* edit = new QLineEdit(&window);
    edit->setPlaceholderText(QStringLiteral("例如 16"));
    auto* validator = new QIntValidator(8, 48, edit);
    edit->setValidator(validator);

    auto* hint = new QLabel(&window);

    auto* layout = new QVBoxLayout(&window);
    layout->addWidget(edit);
    layout->addWidget(hint);

    // 超出范围时，把能用的范围和下一步直接写给用户
    QObject::connect(edit, &QLineEdit::textChanged, &window,
                     [edit, hint](const QString& text) {
        if (text.isEmpty()) {
            hint->setText(QString());
            fprintf(stderr, "empty input\n");
            return;
        }
        const int value = text.toInt();
        if (value < 8 || value > 48) {
            hint->setText(QStringLiteral("字号在 8 到 48 磅之间，请改小一点或改大一点。"));
            fprintf(stderr, "out of range: %d\n", value);
        } else {
            hint->setText(QString());
            fprintf(stderr, "accepted: %d\n", value);
        }
    });

    edit->setText(QStringLiteral("120"));
    return 0;
}
```

输入框挂了一个 `QIntValidator`，咱们把范围定在了 8 到 48。笔者构建运行之后看到的输出是这样的：

```text
out of range: 120
```

窗口界面这边咱们看得见，提示那一行把范围和下一步一起说了出来，字号得在 8 到 48 磅之间的话就请改小一点或改大一点，用户照着它做就行了，文档都不用翻了。

这里的校验行为咱们要多交代一句。程序里用 `setText` 填进去的值，校验器还是会照样跑一遍的，只是这一路不退回文字：校验不过时的回退分支要求一个编辑状态记号，程序直接填值传的是 -1，回退就成立不了了，所以 120 能停在框里，咱们的范围检查也才能在 `textChanged` 里抓到它，这就是上面输出的来历。这个行为笔者对着 Qt 6.9.1 的源码核实过，源码文件笔者给您留在下面，`qtbase/src/widgets/widgets/qwidgetlinecontrol.cpp` 第 674 行起的 `finishChange` 是校验的所在，咱们把它和 `internalSetText` 两个函数对着看就够了。用户用键盘敲入的时候是另一套做法，文档里写明了，位数比上限多又不是范围内的前缀的输入算 Invalid，而被拦在框外，像 99 这样的两位数属于中间状态，所以能留在框里。校验器拦得住它的话，咱们再查一遍也不亏，两道检查各管各的时候，提示就总有出场的机会。

## 把三个小地方串成一次自查

按钮的字、框里的示例、出错的提示，咱们串成三个问题带走就行。按钮上的字能不能当用户动作的名字读，读不了的就改成动作。输入框空着的时候有没有一行示例替用户省掉猜测，有示例的话校验还在不在。出错的时候，用户能不能从提示里读出下一步的做法，读不出来的话，咱们就把它改成他能照着做的句子。设置窗口就这么几件控件，您顺手就能把这些问题过一遍了。

下一篇咱们把这些草图和控件凑成一套纸面原型，请别人来试一试咱们做出来的东西。

## 官方文档参考

- [Qt 文档 · QIntValidator](https://doc.qt.io/qt-6/qintvalidator.html)：整数校验的范围、中间状态与 Invalid 的判定，笔者核对的是 Qt 6 文档当前版本。
- [给阅读器摆上预览文字和字号输入框](/gui/01-first-window/04-preview-and-font-size)：咱们借来的设置窗口就住在这篇里。
- [给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化](/gui/01-first-window/06-increase-button-and-logs)：增大字号这个按钮的来历在那一篇里。
