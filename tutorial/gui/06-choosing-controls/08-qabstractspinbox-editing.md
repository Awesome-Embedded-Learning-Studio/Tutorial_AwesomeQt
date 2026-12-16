---
title: "拆分一段带前缀的数值输入，认识 QAbstractSpinBox 的编辑过程"
description: "用会打日志的子类看着“12 磅”一步步变成数，看 validate、valueFromText 和 keyboardTracking 在微调框里各自做什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 6 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 拆分一段带前缀的数值输入，认识 QAbstractSpinBox 的编辑过程

咱们前两篇用微调框的时候，框里显示的其实是“12 磅”这样的文字，而 `value()` 给咱们的却是一个整数，您有没有想过这中间发生了什么呢。这一篇咱们就把这个过程分开看：文字得过校验，校验过了才换成数值，数值再变回文字给咱们显示出来。咱们拿一个会打日志的子类到现场看一遍，您读完就能知道自己子类微调框该怎么写，也知道键盘跟踪那个开关关了以后慢了半拍的是什么。示例代码笔者在 Qt 6.12.0（Linux）上编译运行过，涉及源码行为的说法，笔者对着仓库里 Qt 6.9.1 的源码逐条核对了，出处也是随文标注的。

## 一条流水线的三道工序

微调框的一家子您已经见过了。QSpinBox 和 QDoubleSpinBox 都是 QAbstractSpinBox 的孩子，基类自己是不认识整数的，也不认识小数的，它管的只是那行可以编辑的文字，和把文字换成值的三个虚函数。头一道工序是文字的守门员 `validate()`，Qt 每次见文字有了变动都来问它一遍，答案是由它从三个里挑出来的。Acceptable 是这个文字已经能用了，Intermediate 是还在打字的意思，文字就留在了框里不动，Invalid 是要不得的。文字合法了才出场的，是第二道工序 `valueFromText()` 干的活，换成数的是它。第三道工序是反着走的，数值有变动时把值变回文字的是 `textFromValue()`，框里显示的就是它的产出。

咱们前一篇用的前后缀，就是在流水线外面绕的：显示和校验都带着“ 磅”，而数值本身干干净净没有单位。

## 拿一个会打日志的子类看现场

笔者写了一个把三道工序都打印出来的子类，咱们拿它到现场看。咱们在临时目录里建一个 spin-editing 工程，`main.cpp` 贴在下面了：

```cpp
// 演示 QAbstractSpinBox 的编辑过程：validate、valueFromText 与 keyboardTracking。
#include <cstdio>

#include <QApplication>
#include <QLineEdit>
#include <QSpinBox>
#include <QWidget>

class LoggingSpinBox : public QSpinBox
{
public:
    using QSpinBox::QSpinBox;
    // lineEdit() 在 QAbstractSpinBox 里是 protected，子类里提为 public 才能从外面写
    using QAbstractSpinBox::lineEdit;

protected:
    QValidator::State validate(QString& text, int& pos) const override
    {
        const auto state = QSpinBox::validate(text, pos);
        std::fprintf(stderr, "  validate(\"%s\") -> %s\n",
                     text.toUtf8().constData(),
                     state == QValidator::Acceptable ? "Acceptable"
                     : state == QValidator::Intermediate ? "Intermediate"
                                                         : "Invalid");
        return state;
    }

    QString textFromValue(int value) const override
    {
        return QSpinBox::textFromValue(value);
    }

    int valueFromText(const QString& text) const override
    {
        const int value = QSpinBox::valueFromText(text);
        std::fprintf(stderr, "  valueFromText(\"%s\") -> %d\n",
                     text.toUtf8().constData(), value);
        return value;
    }
};

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget window;
    auto* spin = new LoggingSpinBox(&window);
    spin->setRange(8, 48);
    spin->setSuffix(QStringLiteral(" 磅"));
    spin->setValue(12);

    QObject::connect(spin, &QSpinBox::valueChanged, &window, [spin](int value) {
        std::fprintf(stderr, "  valueChanged: value=%d, text=\"%s\"\n",
                     value, spin->text().toUtf8().constData());
    });

    // 往内部 QLineEdit 里写文本，走的路和手敲一模一样
    std::fprintf(stderr, "-- keyboardTracking = true (default) --\n");
    spin->lineEdit()->setText(QStringLiteral("2 磅"));   // 中间状态，数值先不动
    std::fprintf(stderr, "text=\"%s\", value=%d\n",
                 spin->text().toUtf8().constData(), spin->value());
    spin->lineEdit()->setText(QStringLiteral("20 磅"));  // 文本合法，数值当场跟上
    std::fprintf(stderr, "text=\"%s\", value=%d\n",
                 spin->text().toUtf8().constData(), spin->value());

    std::fprintf(stderr, "-- keyboardTracking = false --\n");
    spin->setKeyboardTracking(false);
    spin->lineEdit()->setText(QStringLiteral("30 磅"));  // 文本落了，数值悬着
    std::fprintf(stderr, "text=\"%s\", value=%d\n",
                 spin->text().toUtf8().constData(), spin->value());
    spin->interpretText();  // 相当于回车或失焦那一刻
    std::fprintf(stderr, "after interpretText(): text=\"%s\", value=%d\n",
                 spin->text().toUtf8().constData(), spin->value());
    return 0;
}
```

有一处笔者的做法要交代给您，`lineEdit()` 在 QAbstractSpinBox 里是 protected 的，外人拿不到里面的输入框，咱们在自己的子类里写一句 `using QAbstractSpinBox::lineEdit;` 把它提到了 public，这样咱们才能在 main 里往框里塞文字。塞文字走的路和手敲是一样的，框的文字一变，Qt 就会来调咱们的 `validate()`。

笔者构建之后用 `QT_QPA_PLATFORM=offscreen` 跑了一遍，输出是这样的：

```text
  validate("8") -> Acceptable
  validate("8 磅") -> Acceptable
  validate("12 磅") -> Acceptable
-- keyboardTracking = true (default) --
  validate("2 磅") -> Intermediate
  validate("2 磅") -> Intermediate
text="2 磅", value=12
  validate("20 磅") -> Acceptable
  validate("20 磅") -> Acceptable
  valueFromText("20 磅") -> 20
  valueChanged: value=20, text="20 磅"
text="20 磅", value=20
-- keyboardTracking = false --
  validate("30 磅") -> Acceptable
text="30 磅", value=20
  validate("30 磅") -> Acceptable
  valueFromText("30 磅") -> 30
  valueChanged: value=30, text="30 磅"
after interpretText(): text="30 磅", value=30
```

咱们把输出对着读。开头的三次 validate 是构造和 setValue 带出来的，数值变了也要变回文字验上一遍的，这是流水线本来就有的一趟。咱们往后看，框里落了“2 磅”的时候，validate 答的是 Intermediate，而 valueFromText 一次也没有出场，value 的读数也还停在 12，所以中间状态活着的只有文字，数值是纹丝不动的。等到文字变成了“20 磅”，validate 答了 Acceptable，valueFromText 当场把文字换成了 20，valueChanged 也跟着来了。

## 键盘跟踪开关了以后的差别

输出里两段的行为差别，就是 keyboardTracking 这个属性的差别，它默认是开着的，这个默认值笔者对着 Qt 6.9.1 的源码核实过，位置就在 `qtbase/src/widgets/widgets/qabstractspinbox.cpp` 的第 1406 行。开着的时候，框里的文字每变了一回，Qt 当场就验了它一遍，验得合法了就把数值跟上，所以用户打字的半路上，您的 valueChanged 就可能已经带着中间值跑了一趟，您接了它去刷预览，预览就会跟着打字的过程一路闪。可是开关关上了以后，文字照样进了框，数值却一直悬着的，要等到回车和失焦来了，或者像笔者在演示里那样调一次 `interpretText()`，才把挂着的文字结算成值。您想让界面安静一点，等用户敲完了再动作，就把这个开关关上了。

## 和第三卷那篇校验的分工

第三卷《按钮上的动词、输入示例和出错后的下一步》讲过 QIntValidator 的中间状态和 Invalid，那里的校验器是咱们挂在 QLineEdit 上的外人。微调框的内部其实自带了一个校验器，它的名字是 QSpinBoxValidator，前后缀就是它在验文字的时候自动补齐的。笔者核对的出处，是 `qabstractspinbox.cpp` 里第 1957 行起的 QSpinBoxValidator::validate，您顺着它就能看到补前后缀的那几行。这也回答了一个您可能想问的问题，为什么咱们重写 `validate()` 的时候拿到的文字总是带着后缀的。下一篇咱们回到 QLineEdit 自己身上，看看挂在普通输入框上的校验器是一番什么景象。

## 官方文档参考

- [Qt 文档 · QAbstractSpinBox](https://doc.qt.io/qt-6/qabstractspinbox.html)：validate、valueFromText、keyboardTracking 与 interpretText 的定义，笔者核对的是 Qt 6 文档当前版本。
- [Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html)：textFromValue 与前后缀行为。

- [按钮上的动词、输入示例和出错后的下一步](/gui/03-task-and-structure/12-verb-on-the-button)：QIntValidator 的三种状态在那一篇里讲过，本篇不再重复。
- [连续调节中的步长、精度和单位：QDoubleSpinBox 与 QDial](/gui/06-choosing-controls/07-doublespinbox-and-qdial)：前后缀的显示行为在那一篇里。
