---
title: "输入到一半的内容算不算错：QLineEdit、校验器和正则表达式"
description: "把 QIntValidator 的三种状态往深走一层，用正则校验器和自写的校验器看着半截输入在 Acceptable、Intermediate、Invalid 之间来回。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 输入到一半的内容算不算错：QLineEdit、校验器和正则表达式

第三卷《按钮上的动词、输入示例和出错后的下一步》里，咱们在字号框上认识了 QIntValidator，也见过 Invalid 把超范围的数字拦在了框外。这一篇咱们往深处走一步，校验的对象从整数换成了文字的形状，工具也换成了正则和咱们自己写的校验器。等您读完，就知道什么样的输入格式配正则就够用，什么样的得自己写一个校验器，也知道了用户敲到一半的那些半截文字该往哪儿安放。示例代码笔者在 Qt 6.12.0（Linux）上编译运行过，涉及源码行为的说法笔者对着 Qt 6.9.1 的源码核对了，出处也是随文标注的。

## 正则当校验器

三种状态您在第三卷已经见过了，咱们在这里只把名字带上，Acceptable 是能用的意思，Intermediate 是还在打的半路上，Invalid 是要不得的。QValidator 本身是咱们见过的基类，它给的答案一共就三种，具体的判断留给子类去做。Qt 给咱们带了正则版的子类，校验器就选它了。它的判断靠正则，咱们要用的类名是 `QRegularExpressionValidator`。咱们在临时目录里建一个 validators-demo 工程来看它怎么判，`main.cpp` 贴在下面了：

```cpp
// 演示 QRegularExpressionValidator 与自定义校验器的中间状态。
#include <cstdio>

#include <QApplication>
#include <QRegularExpression>
#include <QRegularExpressionValidator>
#include <QValidator>
#include <QWidget>

const char* stateName(QValidator::State state)
{
    switch (state) {
    case QValidator::Acceptable: return "Acceptable";
    case QValidator::Intermediate: return "Intermediate";
    case QValidator::Invalid: return "Invalid";
    }
    return "?";
}

// 端口号 1 到 65535 的自定义校验器
class PortValidator : public QValidator
{
public:
    using QValidator::QValidator;

    State validate(QString& input, int&) const override
    {
        static const QRegularExpression digits(QStringLiteral("\\d{0,5}"));
        if (input.isEmpty())
            return Intermediate;
        if (!digits.match(input).hasMatch())
            return Invalid;
        bool ok = false;
        const int value = input.toInt(&ok);
        if (!ok)
            return Intermediate;
        if (value >= 1 && value <= 65535)
            return Acceptable;
        if (input.size() < 5)
            return Intermediate;
        return Invalid;
    }
};

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    const QRegularExpressionValidator rx(QRegularExpression(QStringLiteral("\\d{1,5}")),
                                         &window);
    std::fprintf(stderr, "-- regex \\d{1,5} --\n");
    for (const char* raw : {"", "1", "12", "12345", "123456", "12a"}) {
        QString text = QString::fromUtf8(raw);
        int pos = text.size();
        std::fprintf(stderr, "  \"%s\" -> %s\n", raw,
                     stateName(rx.validate(text, pos)));
    }

    PortValidator port(&window);
    std::fprintf(stderr, "-- PortValidator (1..65535) --\n");
    for (const char* raw : {"", "0", "1", "6553", "65535", "99999", "1a"}) {
        QString text = QString::fromUtf8(raw);
        int pos = text.size();
        std::fprintf(stderr, "  \"%s\" -> %s\n", raw,
                     stateName(port.validate(text, pos)));
    }
    return 0;
}
```

这个工程的窗口其实没有摆出来用，咱们直接调校验器的 `validate()` 来问答案，这样一组输入的回答就在一张表里了。笔者构建之后用 `QT_QPA_PLATFORM=offscreen` 跑了一遍，输出是这样的：

```text
-- regex \d{1,5} --
  "" -> Intermediate
  "1" -> Acceptable
  "12" -> Acceptable
  "12345" -> Acceptable
  "123456" -> Invalid
  "12a" -> Invalid
```

表里的结果咱们读给您听。正则要的是 1 到 5 位的数字，空的文字它答的 Intermediate，因为零位还在往 1 位长的半路上。到了 123456，位数已经顶出了正则的上限，后面的路走不通了，它答的就是 Invalid。字母 a 混进来的时候也是 Invalid，数字里是长不出字母来的。您在这里能看出正则校验器的脾气，它判中间状态的办法，是看现在的文字还能不能长成一条合法的，所以正则写得越宽，留给用户的半截字就越宽松。

## 自定义校验器管范围

正则管的是形状，范围它管不了，端口号是 1 到 65535 的数，1 到 65535 的界线是正则画不出来的，所以咱们自己写了 PortValidator，代码放在上面同一个文件里了。笔者跑出来的输出是这样的：

```text
-- PortValidator (1..65535) --
  "" -> Intermediate
  "0" -> Intermediate
  "1" -> Acceptable
  "6553" -> Acceptable
  "65535" -> Acceptable
  "99999" -> Invalid
  "1a" -> Intermediate
```

有意思的几行咱们挑出来说。6553 答的是 Acceptable，它已经是合法的端口了，虽然用户还可能想接着打的。99999 答的是 Invalid，五位数已经满了，每一位又都填的是 9，再怎么改也到不了 65535 以内的。最值得您琢磨的是 1a，它答 Intermediate 而不是 Invalid，这是咱们写校验器时留的退路，长度还没满 5 位的，用户把 a 删了还能回来，路就不该给封死的。咱们在开头判空文字返回 Intermediate，也是同一层心思了，空着的框不算错，只是还没写完的。

## 回车和失焦时刻的修复

校验器还有一个帮用户收拾局面的机会，它的名字是 `fixup()`。按回车或者焦点离开输入框的时候，Qt 会拿校验器的 fixup 试一下，能把文字修成合法的就修了再收下，笔者核对的出处是 `qtbase/src/widgets/widgets/qwidgetlinecontrol.cpp` 第 1646 行，还有 `qlineedit.cpp` 第 1961 行的失焦分支。比如端口框里落了个 007，fixup 就能把前导零剥掉变成合法的 7。咱们上面的 PortValidator 没有重写 fixup，基类的默认是不修，所以 99999 就原样留在框里了，您要给用户多递一级台阶的话，就在自己的校验器里把它写上。

## 什么格式配什么工具

咱们给您的选择其实就一句话的分量。形状定死了、范围又不大的格式，比如日期和编号这样的，正则校验器一行就配好了。要管数值范围、要跟别的字段搭着判断、或者想给修复建议的，就自己写一个校验器的子类，咱们把三种状态安放好了，中间状态尤其是要给用户留退路的。正则本身的写法是个大话题，第十卷里《查找、替换和高亮》那一篇会系统地讲它，这一篇咱们就不展开了。状态本身咱们拿 `hasAcceptableInput()` 就能问得到了，可框的边框和提示默认是不跟着变的，想给用户一个看得见的提醒，还得咱们接上样式或提示文字自己画，这个实验值得您亲手做一遍。

## 官方文档参考

- [Qt 文档 · QValidator](https://doc.qt.io/qt-6/qvalidator.html)：三种状态与 fixup 的约定，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QRegularExpressionValidator](https://doc.qt.io/qt-6/qregularexpressionvalidator.html)：正则校验器的用法与中间状态判定。
- [Qt 文档 · QLineEdit](https://doc.qt.io/qt-6/qlineedit.html)：setValidator、hasAcceptableInput 与 editingFinished。

- [按钮上的动词、输入示例和出错后的下一步](/gui/03-task-and-structure/12-verb-on-the-button)：QIntValidator 的三种状态在那一篇里讲过，本篇不再重复。
- [拆分一段带前缀的数值输入，认识 QAbstractSpinBox 的编辑过程](/gui/06-choosing-controls/08-qabstractspinbox-editing)：微调框里那道校验的来历在这一篇里。
