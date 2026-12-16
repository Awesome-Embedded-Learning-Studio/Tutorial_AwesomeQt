---
title: "QAbstractSpinBox：数字输入基类"
description: "我们在 Qt 开发中处理数值输入的时候，QSpinBox、QDoubleSpinBox、QDateTimeEdit 这三个控件几乎是标配。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QAbstractSpinBox：数字输入基类


## 1. 前言 / 为什么你需要搞懂 QAbstractSpinBox

我们在 Qt 开发中处理数值输入的时候，QSpinBox、QDoubleSpinBox、QDateTimeEdit 这三个控件几乎是标配。它们让用户通过上下箭头按钮或直接键盘输入来调整值，比普通的 QLineEdit 多了一层天然的数值约束。但你知道这三个控件全部继承自同一个基类吗——QAbstractSpinBox。这个基类封装了微调框的核心交互框架：上下箭头按钮、只读模式、输入验证机制、步进控制，以及编辑完成信号。你在 QSpinBox 上调的 `setReadOnly()`、在 QDoubleSpinBox 上连接的 `editingFinished` 信号、在 QDateTimeEdit 上通过子类化重写的 `stepBy()`——这些接口全部定义在 QAbstractSpinBox 上。

说实话，大部分开发者跟 QAbstractSpinBox 的直接接触不多——因为 QSpinBox 和 QDoubleSpinBox 已经覆盖了绝大多数数值输入场景，你很少需要去关心基类提供了什么。但当你需要做一些定制化的数值输入控件——比如一个 16 进制输入框、一个角度选择器、或者一个带有自定义验证逻辑的输入控件——你就必须继承 QAbstractSpinBox，而理解这个基类的内部机制就变成了绕不过去的前置条件。这篇文章我们就把 QAbstractSpinBox 的外观控制、信号与验证、步进机制、以及输入合法性检验这四个方面彻底讲清楚。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QAbstractSpinBox 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QAbstractSpinBox 的交互行为在所有桌面平台上一致——上下箭头按钮的渲染由当前 QStyle 控制（不同平台视觉上会有些许差异，但行为完全相同）。本篇涉及到的 QValidator 也在 QtWidgets 模块内。如果你已经跑通了之前的 QtWidgets 项目，直接编译运行即可。

## 3. 核心概念讲解

### 3.1 setReadOnly / setButtonSymbols：控件外观控制

QAbstractSpinBox 提供了两个直接影响控件外观的接口，它们决定了用户能看到的"输入框长什么样"。

`setReadOnly(bool)` 控制输入框是否只读。设为 true 之后，用户不能通过键盘直接修改文本内容，但上下箭头按钮仍然可以正常使用——也就是说"只读"只锁定了键盘输入，不锁定按钮步进。这个设计初看有点反直觉——你都只读了为什么还能用按钮调值？但仔细想想，它的使用场景很明确：当你希望用户只能通过预定义的步进值来调整参数，而不允许手动输入任意值的时候（比如只能以 0.5 为步长调整透明度），`setReadOnly(true)` 配合 `setSingleStep(0.5)` 就能做到精确的值域控制。

```cpp
auto *spinBox = new QDoubleSpinBox();
spinBox->setRange(0.0, 1.0);
spinBox->setSingleStep(0.1);
spinBox->setDecimals(1);
spinBox->setReadOnly(true);  // 禁止键盘输入，只能通过上下按钮以 0.1 步长调整
```

`setButtonSymbols(QAbstractSpinBox::ButtonSymbols)` 控制上下箭头按钮的显示方式。有两个可选值：`UpDownArrows` 是默认值——显示传统的上下三角箭头；`NoButtons` 隐藏箭头按钮，输入框看起来就像一个普通的 QLineEdit，但仍然可以通过键盘的上下方向键来触发步进。`NoButtons` 在界面空间紧张或者你需要自定义步进按钮位置的场景下特别有用。

```cpp
auto *spinBox = new QSpinBox();
spinBox->setButtonSymbols(QAbstractSpinBox::NoButtons);  // 隐藏箭头按钮
```

还有一个 `PlusMinus` 枚举值——它会显示 "+"和"-"文字按钮而不是箭头。这个值在 Qt 6 中虽然还存在，但在现代界面设计中几乎没人用，视觉上也不太协调。你知道有这个东西就行，实际项目中基本都用 `UpDownArrows`。

`setReadOnly` 和 `setButtonSymbols` 可以组合使用。如果你既设了 `setReadOnly(true)` 又设了 `setButtonSymbols(QAbstractSpinBox::NoButtons)`，那这个输入框就完全不可交互了——用户既不能键盘输入，也不能按钮步进，文本内容只能通过代码的 `setValue()` 来改变。这种组合在某些"只展示数值但想保持微调框外观"的场景下会用到。

### 3.2 editingFinished 信号与输入验证

`editingFinished()` 是 QAbstractSpinBox 最常用的信号。它在用户"完成编辑"时触发——具体来说，触发时机有三种：用户按了 Enter 或 Return 键、输入框失去了键盘焦点、或者用户点击了上下箭头按钮（在 Qt 6 中，点击箭头按钮会先改变值再触发 editingFinished）。

这个信号最大的用途是"在用户确认输入之后执行一次性的业务逻辑"。跟 `valueChanged` 信号的持续触发不同，`editingFinished` 只在编辑动作完成时触发一次——如果用户在输入框里删了又改、改了又删，最后按了 Enter，`valueChanged` 可能已经触发了五六次，但 `editingFinished` 只触发一次。

```cpp
auto *spinBox = new QSpinBox();
spinBox->setRange(1, 100);

// valueChanged: 每次值变化都触发
connect(spinBox, &QSpinBox::valueChanged, [](int value) {
    qDebug() << "值变化:" << value;
});

// editingFinished: 编辑完成时触发一次
connect(spinBox, &QSpinBox::editingFinished, [spinBox]() {
    qDebug() << "编辑完成，最终值:" << spinBox->value();
});
```

这里有一个微妙的地方需要说明：当用户输入了一个超出范围的值然后按 Enter，QAbstractSpinBox 的验证机制会自动把值修正到有效范围内的最近值，然后触发 `editingFinished`。也就是说你不需要在 `editingFinished` 的槽函数里再检查值是否合法——到这个信号触发的时候，值已经被修正过了。比如范围是 [1, 100]，用户输入了 999 然后按 Enter，值会被自动修正为 100，然后 `editingFinished` 触发，此时 `value()` 返回的是 100。

但有一种特殊情况：如果用户输入的内容完全无法解析为数值（比如在一个 QSpinBox 里输入了 "abc"），QAbstractSpinBox 不会触发 `editingFinished`——它会恢复到上一次的有效值，并且不发出信号。这个行为设计的初衷是避免"把无效输入当作合法输入处理"，但在实际开发中你可能会遇到用户困惑——"我按了 Enter 怎么什么都没发生"。如果你需要在这种场景下给用户一个明确的反馈，可以重写 `validate()` 或者用 `QTimer::singleShot` 做延迟检查。

### 3.3 stepBy()：步进值控制

`stepBy(int steps)` 是 QAbstractSpinBox 的核心步进方法。参数 `steps` 可以是正数也可以是负数——正数表示增加，负数表示减少。用户点击上箭头按钮时 Qt 内部调用 `stepBy(1)`，点击下箭头时调用 `stepBy(-1)`，按住 Shift 点击上箭头时调用 `stepBy(10)`（这是 QAbstractSpinBox 内置的加速步进行为，Shift 键会将步进量乘以 10）。

对于 QSpinBox 和 QDoubleSpinBox，`stepBy()` 的默认实现是根据 `singleStep()` 属性来计算新值的——新值等于当前值加上 `steps * singleStep()`，然后被钳位到 [minimum, maximum] 范围内。

```cpp
auto *spinBox = new QSpinBox();
spinBox->setRange(0, 100);
spinBox->setSingleStep(5);
spinBox->setValue(20);

// 等效于点击上箭头按钮
spinBox->stepBy(1);   // 值变为 25
spinBox->stepBy(1);   // 值变为 30
spinBox->stepBy(-2);  // 值变为 20

// 步进超出范围时自动钳位
spinBox->stepBy(100); // 值变为 100（上限）
```

真正有趣的地方在于你可以重写 `stepBy()` 来实现自定义的步进逻辑。比如你想做一个"对数步进"的微调框——当值比较大的时候步进幅度也大，值小的时候步进幅度也小——就可以在子类中重写 `stepBy()`。

```cpp
class LogSpinBox : public QSpinBox
{
    Q_OBJECT

public:
    using QSpinBox::QSpinBox;

protected:
    void stepBy(int steps) override
    {
        int current = value();
        // 对数步进：值的 10% 作为步进量，最小为 1
        int step = qMax(1, current / 10);
        int newValue = current + steps * step;
        newValue = qBound(minimum(), newValue, maximum());
        setValue(newValue);
    }
};
```

还有一个跟步进相关的方法值得了解：`stepEnabled()` 返回一个 `StepEnabledFlags`，指示当前状态下哪些步进按钮是可用的。默认实现会检查当前值是否已经到了范围的边界——如果值等于 maximum，上箭头按钮就会被禁用；如果值等于 minimum，下箭头按钮就会被禁用。如果你重写了 `stepEnabled()` 返回 `StepUpEnabled | StepDownEnabled`，两个按钮就永远可用，不管当前值在哪里。

### 3.4 validate()：输入合法性检验机制

QAbstractSpinBox 的输入验证机制是理解它内部工作方式的关键。当你直接在输入框里键入文字时，Qt 并不是等用户按了 Enter 才去验证——它会在每一次按键后都调用 `validate(QString &input, int &pos)` 方法来实时检查输入内容的合法性。

`validate()` 返回一个 `QValidator::State` 枚举，有三个可能的值。`QValidator::Acceptable` 表示输入完全合法，QAbstractSpinBox 会立即更新内部的值。`QValidator::Intermediate` 表示输入"可能"合法但还不完整——比如范围是 [100, 999]，用户输入了 "5"，这是一个中间状态——"5"本身不在范围内但用户可能还在继续输入"57"然后"572"。`QValidator::Invalid` 表示输入完全不合法，QAbstractSpinBox 会拒绝这次输入（输入框不会显示用户键入的字符）。

```cpp
class HexSpinBox : public QSpinBox
{
    Q_OBJECT

public:
    using QSpinBox::QSpinBox;

protected:
    /// @brief 验证输入是否为合法的 16 进制字符串
    QValidator::State validate(QString &text, int &pos) const override
    {
        // 去掉前缀 "0x" 后验证
        QString hexText = text;
        if (hexText.startsWith("0x", Qt::CaseInsensitive)) {
            hexText = hexText.mid(2);
        }

        if (hexText.isEmpty()) {
            return QValidator::Intermediate;
        }

        // 检查是否全部是 16 进制字符
        for (const QChar &c : hexText) {
            if (!(c.isDigit() || (c >= 'A' && c <= 'F') || (c >= 'a' && c <= 'f'))) {
                return QValidator::Invalid;
            }
        }

        // 检查转换后的值是否在范围内
        bool ok = false;
        int value = hexText.toInt(&ok, 16);
        if (!ok) {
            return QValidator::Invalid;
        }
        if (value >= minimum() && value <= maximum()) {
            return QValidator::Acceptable;
        }
        return QValidator::Intermediate;
    }

    /// @brief 把模型数值转换为显示文本
    QString textFromValue(int val) const override
    {
        return "0x" + QString::number(val, 16).toUpper();
    }

    /// @brief 把显示文本转换为模型数值
    int valueFromText(const QString &text) const override
    {
        QString hexText = text;
        if (hexText.startsWith("0x", Qt::CaseInsensitive)) {
            hexText = hexText.mid(2);
        }
        return hexText.toInt(nullptr, 16);
    }
};
```

这段代码展示了通过重写 `validate()`、`textFromValue()` 和 `valueFromText()` 三个方法来实现一个 16 进制输入框。`validate()` 负责实时验证用户输入的每个字符是否合法，`textFromValue()` 负责把内部整数值转换为显示在输入框里的字符串（带 "0x" 前缀），`valueFromValue()` 负责把用户输入的字符串解析回整数值。这三个方法配合工作，构成了 QAbstractSpinBox 的"输入-验证-显示"循环。

有一点需要特别说明：`validate()` 在每次按键时都会被调用，所以它的执行效率直接影响输入体验。如果你的验证逻辑涉及复杂的计算或外部查询，用户在快速输入时会感到明显的延迟。保持 `validate()` 的逻辑简洁快速——最好只做字符串格式的检查，复杂的业务验证放到 `editingFinished` 的槽函数里做。

## 4. 踩坑预防

第一个坑是 `setReadOnly(true)` 之后还期望键盘输入生效。前面已经说过了，只读模式只允许按钮步进和方向键步进，不允许键盘直接编辑文本。如果你需要"允许键盘输入但限制输入格式"，正确的做法不是 `setReadOnly(true)`，而是重写 `validate()` 或设置 `QValidator`。

第二个坑是 `editingFinished` 在程序化调用 `setValue()` 时不会触发。这个信号只在用户交互完成时触发，你通过代码调用 `setValue()` 不会触发它。如果你需要在值被任何方式改变时都得到通知，应该连接 `valueChanged` 信号。

第三个坑是重写 `validate()` 时忘记处理 `Intermediate` 状态。如果你对所有不在最终范围内的输入都返回 `Invalid`，用户在输入过程中会体验到"明明在打字但输入框不接受我的输入"的困惑——比如范围是 [100, 200]，用户想输入 150，当他输入 "1" 时你的验证逻辑返回了 `Invalid`，"1" 就不会被显示出来。正确做法是对"有可能变成合法值的中间输入"返回 `Intermediate`。

第四个坑是 `textFromValue()` 和 `valueFromText()` 不匹配。如果你重写了 `textFromValue()` 让它显示 "0xFF" 格式的文本，就必须同时重写 `valueFromText()` 让它能解析 "0xFF" 格式的文本。如果两个方法不对称，QAbstractSpinBox 内部的"显示-解析-显示"循环会出错——轻则显示不正确，重则导致无限递归或崩溃。

第五个坑是在 `stepBy()` 里忘记调用基类的范围钳位逻辑。如果你完全重写了 `stepBy()` 但没有自己做 `qBound(minimum(), newValue, maximum())` 的范围检查，步进后的值可能超出有效范围。QSpinBox 的默认 `stepBy()` 里面包含了范围钳位，你的重写版本也必须包含。

## 5. 练习项目

我们来做一个综合练习：创建一个窗口，展示 QAbstractSpinBox 的各种能力。窗口分为三个区域。顶部区域是一个 HexSpinBox（16 进制微调框），范围 0x00 到 0xFF，支持直接输入 16 进制字符串或通过上下按钮步进，下方有一个标签实时显示当前值的十进制、十六进制和二进制表示。中部区域是一个 QDoubleSpinBox 演示区，包含一个普通的 QDoubleSpinBox 和一个"锁定步进"版本的 QDoubleSpinBox（setReadOnly + NoButtons 的组合），后者只能通过外部的两个 QPushButton 来调用 stepBy(1) 和 stepBy(-1)。底部区域展示 editingFinished 和 valueChanged 的触发对比——一个 QSpinBox 的两种信号分别连接到两个 QLabel 计数器上，用户操作时可以实时看到两个信号各自的触发次数。

几个提示：HexSpinBox 继承 QSpinBox，重写 validate/textFromValue/valueFromText 三个方法；锁定步进的 QDoubleSpinBox 用 setReadOnly(true) + setButtonSymbols(NoButtons) 配合外部按钮的 stepBy()；信号对比区用两个 int 计数器变量分别累加 valueChanged 和 editingFinished 的触发次数，显示在 QLabel 上。

## 6. 官方文档参考链接

[Qt 文档 · QAbstractSpinBox](https://doc.qt.io/qt-6/qabstractspinbox.html) -- 微调框基类

[Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html) -- 整数微调框

[Qt 文档 · QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html) -- 浮点数微调框

[Qt 文档 · QValidator](https://doc.qt.io/qt-6/qvalidator.html) -- 输入验证器基类

---

到这里，QAbstractSpinBox 的核心机制你就搞定了。setReadOnly 和 setButtonSymbols 控制控件的外观和交互边界，editingFinished 信号给你"编辑完成"这个关键时刻的入口，stepBy 是步进逻辑的核心方法可被重写来实现自定义步进策略，而 validate 配合 textFromValue/valueFromText 构成了完整的"输入-验证-显示"循环。理解了这些，无论是使用 QSpinBox/QDoubleSpinBox 还是自己继承 QAbstractSpinBox，你都能做到心中有数。

## 进阶：QAbstractSpinBox 基类进阶


入门篇 QAbstractSpinBox 基础 把 setReadOnly、setButtonSymbols、editingFinished、stepBy 和 validate 的三态返回值过了一遍，拿 QSpinBox、QDoubleSpinBox 做常规数值输入，入门篇的内容够用。控件基类部分走到第六篇收官，咱们看 QSpinBox、QDoubleSpinBox、QDateTimeEdit 共同的祖先 QAbstractSpinBox。它不从 QFrame、QAbstractScrollArea 那条链下来，直接站在 QWidget 上。上下箭头按钮、内嵌的 QLineEdit、键盘与滚轮的步进入口、编辑结束时的解释与收尾，全由它统管，咱们在子类里重写的 validate、fixup、stepBy，全都声明在它名下。

平时拖现成控件，数值越界有钳位，箭头顶到头自己变灰，咱们不必过问。一旦要定制输入，细节就都摆到眼前了。咱们把最容易把人问住的几个场面摆出来。fixup 重写了，却一次也没被调用过。角度选择器做成了循环步进，359 度时上箭头却灰了。textFromValue 里加了单位后缀，控件的值莫名其妙归了零。按键按下去没反应，也没有任何提示。场面各不相同，病根也各不相同，本篇把四件事讲明白：validate 与 fixup 在编辑收尾时怎么接力，stepBy 的边界行为与 stepEnabled 的箭头状态怎么配，wrapping 把循环步进包成了什么样，textFromValue 与 valueFromText 的双向一致性怎么守。讲完循环、进显示与解析之前，键盘、滚轮与 setAccelerated 的步进入口顺路数一遍，那一层全在基类手里。

### validate 与 fixup：编辑收尾时的两段接力

入门篇见过 validate 的三个返回值，Acceptable、Intermediate、Invalid。咱们拿一张表把三态在编辑收尾时的待遇放回桌上：

| 返回值 | 判定 | 编辑收尾时的走向 |
| -------- | -------- | -------- |
| Acceptable | 文本已经是合法值 | 直接采用 |
| Intermediate | 文本暂不合法，但有修正的余地 | 调用 fixup 修正后再验证一次 |
| Invalid | 文本完全无法解析 | 同样会调 fixup 修正，修不好则恢复旧值 |

当用户完成输入（按 Enter 或焦点离开）时，咱们跟着 QAbstractSpinBox 的内部逻辑走一遍：收尾先跑 interpret()，内部拿 validate 检查当前文本。返回 Acceptable，一切正常。返回 Intermediate 或 Invalid，fixup 都会被请出来尝试把文本修正为合法值，然后再验证一次，过了就采用修正后的值，不过就恢复到上一次的有效值。

editingFinished 这里有两个同名信号，得分开说。lineEdit() 里那个是 QLineEdit::editingFinished，带条件门，文本要过验证器确认 Acceptable 才发。QAbstractSpinBox 自己声明的这个没有门：keyPressEvent 的 Enter 分支和 focusOutEvent 里，都是先 interpret() 再无条件发射，值被恢复成旧值它也照发。接信号的时候咱们要分清来源，QAbstractSpinBox 这个不能拿来当“验证已通过”的凭据。

咱们拿角度输入框当练习场，0 到 359 度，敲进去 400 要在收尾时钳回 359，不能当场把数字拒掉：

```cpp
class DegreeSpinBox : public QSpinBox
{
    Q_OBJECT

public:
    using QSpinBox::QSpinBox;

protected:
    QValidator::State validate(QString &text, int &pos) const override
    {
        // 允许空输入（用户正在清空准备重新输入）
        if (text.isEmpty()) return QValidator::Intermediate;

        bool ok = false;
        int val = text.toInt(&ok);
        if (!ok) return QValidator::Invalid;

        // 0-359 范围内合法，负数或 360+ 是中间状态
        if (val >= 0 && val < 360) return QValidator::Acceptable;
        return QValidator::Intermediate;
    }

    void fixup(QString &text) const override
    {
        bool ok = false;
        int val = text.toInt(&ok);
        if (!ok) {
            text = "0";
            return;
        }
        // 把超出范围的值钳位到 0-359
        val = qBound(0, val, 359);
        text = QString::number(val);
    }
};
```

fixup 的到场时机有讲究，也是本节最要紧的细节。它并不是只在 Intermediate 时被请出来：收尾这条链里，validate 没给出 Acceptable，fixup 就会跑，Intermediate 和 Invalid 都轮得着。咱们平时见到的却总是 Intermediate 触发它，因为 Invalid 的文本根本进不了输入框，收尾时自然碰不着，拦截发生在哪，下一段就看。所以想让 fixup 真有机会干活，关键在 validate 对“可以被修正的输入”返回 Intermediate：写成 Invalid 的字符连框都进不去，修正的机会只能留给 Intermediate 这一支。程序里 setText 直接塞进去的文本不走按键那道闸，真带着 Invalid 状态走到收尾，fixup 一样会跑，机制上它对两种非 Acceptable 一视同仁。

Invalid 的输入其实在更早的环节就被拦下了。基类构造时给内嵌的 QLineEdit 装了内部验证器，按键造成的文本变化要过 validate，返回 Invalid 的按键被直接拒绝，输入框不会显示用户键入的字符，也没有任何提示，用户只觉得“我按了键但什么都没发生”。笔者翻了 qlineedit 侧的实现，被拒的按键其实发了 QLineEdit::inputRejected 信号，只是默认没人监听。要在非法输入时给反馈，接上这个信号弹个提示、临时变个样式都行，更舒服的做法还是尽量拿 Intermediate 代替 Invalid，让输入过程宽容一些，收尾时再用 fixup 收拢。

配套示例正是照分工写的，HexSpinBox 的源文件是 hex_spin_box.h 与 hex_spin_box.cpp，在 examples/advanced/03-qtwidgets/16-qabstractspinbox-base-advanced/ 下，可执行文件 16-qabstractspinbox-base-advanced。HexSpinBox 继承 QAbstractSpinBox 而不是 QSpinBox，自己拿 quintptr 存值。它的 validate 里，空输入与超出范围的数返回 Intermediate（用户正在清空、越界可钳位），混进非十六进制字符才返回 Invalid。咱们跑一个实验：程序启动值 0x00FF00A0，范围顶到 0x00FFFFFF。把光标点到文本末尾，按一个 F，文本变成 0xFF00A0F，越界了，Intermediate 放它进去。按 Enter，fixup 把它钳到 0xFFFFFF，下方标签同步成十进制 16777215。再把 validate 里越界那支 Intermediate 改成 Invalid，重新编译按同一个 F，字符进不去了，按键无声无息。Intermediate 与 Invalid 的分界，亲手按一遍就有体感。看完把改动改回去。

### stepBy 的边界：钳位归自己，箭头听 stepEnabled

入门篇重写 stepBy 做过对数步进，进阶要回答的是边界问题，步进后的值超出 [minimum, maximum] 范围会怎样。这件事只在一个地方处理：QAbstractSpinBox::stepBy 把候选值交给私有函数 bound()，由它钳回 [minimum, maximum]，步进量再大，值也不会越界。QSpinBox 连 stepBy 都没有重写，用的就是基类这一份。一旦咱们重写了 stepBy，bound() 那套钳位就被整个绕开，范围处理落到自己手里。角度选择器要的还不是钳位，是循环，359 再往上回 0，0 再往下到 359：

```cpp
class AngleSpinBox : public QSpinBox
{
    Q_OBJECT

public:
    using QSpinBox::QSpinBox;
    // 用前先 setRange(0, 359)：范围若停在默认的 0-99，
    // 取模得到的 359 会被 setValue 自己的钳位压回 99，循环到不了顶

protected:
    void stepBy(int steps) override
    {
        int newVal = value() + steps * singleStep();

        // 不做钳位，而是循环：359 + 1 -> 0，0 - 1 -> 359
        while (newVal >= 360) newVal -= 360;
        while (newVal < 0) newVal += 360;

        setValue(newVal);
    }

    // 永远允许上下步进（不因为到达边界而禁用按钮）
    StepEnabled stepEnabled() const override
    {
        return StepUpEnabled | StepDownEnabled;
    }
};
```

重写时忘了处理范围，症状比较隐蔽。咱们继承 QSpinBox 又完全重写了 stepBy，等于把基类的钳位整个绕开，实现里就必须自己处理范围，要么钳位到 [minimum, maximum]，要么取模做循环。忘了处理，越界值传给 setValue，会被它内部的范围检查压回边界，程序不崩，但循环转不起来，359 永远到不了。越界的分支在 stepBy 里就地钳位或取模，比指望下游的 setValue 兜底踏实。

箭头按钮的状态由另一个虚函数管。stepEnabled 决定上下箭头可用还是变灰，默认实现在值等于 maximum 时禁用上箭头按钮，在值等于 minimum 时禁用下箭头按钮。它管的不只是灰不灰，是整个步进入口：鼠标点箭头、键盘方向键、滚轮，动手前都要先查 stepEnabled，禁用的方向一律不放行。角度选择器是循环的，不存在到达边界的概念，所以要重写 stepEnabled 让两个按钮永远可用。咱们要是只重写了 stepBy、实现了循环，却忘了 stepEnabled，用户会看到上箭头在 359 度时变灰，此时点它、按方向键都走不动，循环逻辑写得再好也轮不到执行，控件到顶就停了。

配套示例把两件活都自己扛了。HexSpinBox 的步进不看 singleStep，看光标位置，光标落在哪个十六进制数位上，一步就走那一位的权重，个位 ±0x1，十位 ±0x10，光标停在 0x 前缀上则走最高位。值与范围都是自己存的 quintptr，所以 stepBy 里防溢出钳位、stepEnabled 里拿 m_value 与 m_min、m_max 比大小禁箭头，全没依赖基类。咱们再跑一个实验：把 main.cpp 里的 setHexValue(0x00FF00A0) 改成 setHexValue(0x00FFFFFF)，重新编译，窗口一出来上箭头就是灰的，值正好顶在边界上，下箭头照常可用。看完把值改回去。

### wrapping：官方给的循环步进开关

循环未必要咱们自己写。QAbstractSpinBox 一直带着 setWrapping(bool) 属性，Qt 4 时代就有，比 Qt 4.2 才引入的 setAccelerated 资历还老。wrapping 为 true 时，步进到最大值再步进会回到最小值，反过来也一样。前面手动重写 stepBy 实现循环的做法就未必必要了，直接设置 wrapping：

```cpp
auto *spinBox = new QSpinBox();
spinBox->setRange(0, 359);
spinBox->setWrapping(true);  // 359 + 1 = 0，0 - 1 = 359
```

wrapping 的底层就在 QAbstractSpinBox::stepBy 那条链上：候选值交给私有函数 bound()，没开 wrapping 时它做钳位，开了之后换成回绕，大于 maximum 设为 minimum，小于 minimum 设为 maximum。开 wrapping 还顺带改了 stepEnabled 的默认行为，两个方向永远放行，箭头不再因顶格变灰，上一步手写 stepEnabled 的活儿也省了。但它的管辖范围值得咱们看清，wrapping 只影响通过步进按钮、键盘方向键或滚轮触发的值变化，不影响用户在输入框中直接键入的数字。键入的路径归 validate 与 fixup 管，validate 给不出 Acceptable 时 fixup 就会来修正，与 wrapping 无关。步进与键入两套机制各管各的，互不打架。

#### 一道行为分析题：wrapping 开着，键入 100 落到几

咱们把边界串起来做一道题。一个 QSpinBox，范围 [0, 59]，wrapping 为 true，singleStep 为 1，当前值 58，validate 按 DegreeSpinBox 的写法自定义过了，可解析但越界的文本返回 Intermediate。点一次上箭头，值变成 59。再点一次，值变成 0。此时用户直接在输入框中输入 100 然后按 Enter，最终值是多少？您先自己想一遍再往下读。答案是 fixup 会被调用，100 超出范围，validate 返回 Intermediate，fixup 把 100 钳位到 maximum 即 59，最终值是 59。wrapping 只影响 stepBy，不影响 validate 与 fixup 的钳位逻辑，步进的循环与键入的收拢是两条独立的路。自定义 validate 是必要前提，这里得点明：内置的 validate 对 [0, 59] 里的 100 返回 Invalid，第三个 0 根本敲不进框，题目里那个 100，只有在本篇这种自定义写法下才会出现。

咱们翻配套示例的构造函数，里面有一行 setWrapping(false)，注释写着不使用 wrapping，靠 stepEnabled 控制箭头状态。示例的范围顶在 0x00FFFFFF，要的是值到顶就禁掉上箭头，循环跳回 0 不是这套界面要的行为。要不要 wrapping 由业务定，基类把两条路都留好了。

### 键盘、滚轮与加速：步进入口全在基类手里

stepBy 的 steps 参数从哪来，咱们平时未必细想。笔者翻了 qabstractspinbox.cpp 的 keyPressEvent 与 wheelEvent，入口全部由基类接好，子类一步都不用操心：

| 操作 | stepBy 收到的步数 |
| -------- | -------- |
| 上、下方向键 | +1、-1 |
| PageUp、PageDown | +10、-10 |
| 步进修饰键配合上、下方向键 | ±10，修饰键默认 Ctrl，来自样式提示 SH_SpinBox_StepModifier |
| 滚轮 | 每攒够 120 个 angleDelta 单位计一步，余数记下来下次续上 |
| 步进修饰键配合滚轮 | 步数乘 10 |

子类拿到的 steps 就是按这张表算好的。配套示例给咱们演示了一种换算参数的方式，光标位步进，steps 的绝对值乘上光标所在数位的权重，上箭头加、下箭头减。基类把入口统一，步进量怎么解释，主动权在子类的 stepBy 手里。

按住不放的体验另有一个开关。setAccelerated(true) 开启加速，按住上箭头或下箭头不放，按住方向键等它自动重复也一样，步进的频率会越来越快。笔者在 timerEvent 里看到算法：重复定时器每走一次，间隔按当前重复率的 5% 缩短，最短压到 10 毫秒。注意加速改变的是步进密度，每一步的步长不变，别指望 singleStep 越滚越大。在大范围里翻数值时开着它很省手指，这个属性从 Qt 4.2 就有。

### textFromValue 与 valueFromText：显示与解析必须互逆

显示与解析是另一对搭档，textFromValue 把内部值转成显示文本，valueFromText 把显示文本解析回内部值。咱们把归属说清，两个虚函数不在 QAbstractSpinBox 上，QSpinBox 持有 int 版本，QDoubleSpinBox 持有 double 版本，基类自己没有。直接子类化 QAbstractSpinBox 的控件想用同样的思路，就得像配套示例那样自己写一对私有函数，在 lineEdit() 的 editingFinished 里手工同步。

双向一致性是硬要求，咱们把它写成两条式子。对任何合法值 v，valueFromText(textFromValue(v)) 必须等于 v。对任何合法文本 t，textFromValue(valueFromText(t)) 必须等价于 t，格式上允许微小差异，比如大小写，数值必须相同。

```cpp
// textFromValue：内部值 → 显示文本
QString textFromValue(double val) const override
{
    return QString("%1°C").arg(val, 0, 'f', 1);
}

// valueFromText：显示文本 → 内部值（必须去掉后缀再解析）
double valueFromText(const QString &text) const override
{
    QString cleaned = text;
    cleaned.remove("°C").remove("°").remove("C");
    return cleaned.trimmed().toDouble();
}
```

最容易犯的错是在 textFromValue 里加了单位后缀，valueFromText 里忘了去掉。咱们顺着控件内部的显示、解析、显示循环走一遍。第一次 textFromValue 返回 “36.5°C”，用户编辑后 valueFromText 解析出 36.5，textFromValue 再把 “°C” 接回去，看着没问题。可要是 valueFromText 没把 “°C” 去干净，整个字符串传给 toDouble 会返回 0.0，textFromValue 再把 0.0 格式化成 “0.0°C”，原来的值就丢了。加后缀与去后缀必须成对写，写了一个，另一个就得回头核对。

调用频率咱们也得掂量。valueFromText 的频率跟着键盘跟踪走：跟踪开着时每敲一键，编辑框的 editorTextChanged 都会拿着当前文本跑一次 valueFromText，所以它有轻量的 O(1) 硬要求，别在里头做复杂的格式化或查询。它的时机不在 validate 里：QSpinBox::validate 走 validateAndInterpret，拿 locale().toInt() 解析文本，从头到尾不碰 valueFromText。textFromValue 的节奏反而慢，逐键编辑时一次都不跑，等编辑收尾重新设值时才把显示文本更新出来。

多单位温度转换是这两个函数的典型用武之地，咱们把设计要点摆出来：内部始终以摄氏度存值，textFromValue 按当前单位换算并格式化，valueFromText 按当前单位反向换算，单位切换时 setValue 重新设值触发显示更新，步进与验证再按当前单位各自生效。textFromValue 的花式格式化，动态单位、度数符号这类 suffix 做不到的玩法，连同自定义 valueFromText 时 prefix/suffix 的剥离边界，[3.29 QSpinBox 进阶](../../legacy/advanced/03-qtwidgets/29-qspinbox-advanced) 里展开。QDateTimeEdit 的日期时间编辑归 [3.30 QDateTimeEdit 进阶](../../legacy/advanced/03-qtwidgets/30-qdatetimeedit-advanced)。各有分工，本篇不重复。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QAbstractSpinBox 在 QtWidgets 模块，验证部分涉及 QValidator 的三个状态与 QAbstractSpinBox 的保护方法，自定义子类化需要重写 stepBy、validate、fixup 等虚函数，所有内容在桌面平台上行为一致。

[Qt 文档 · QAbstractSpinBox](https://doc.qt.io/qt-6/qabstractspinbox.html) -- 微调框基类，stepBy/validate/fixup/wrapping 接口

[Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html) -- 整数微调框，textFromValue/valueFromText 接口

[Qt 文档 · QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html) -- 浮点数微调框

[Qt 文档 · QValidator](https://doc.qt.io/qt-6/qvalidator.html) -- 验证器基类，Acceptable/Intermediate/Invalid 三种状态

---

控件基类六篇到这里收官，QAbstractSpinBox 交出的是交互框架，验证的接力、步进的入口、显示与解析的换算，数值语义留给子类填。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/16-qabstractspinbox-base-advanced/，可执行文件 16-qabstractspinbox-base-advanced）完整玩一轮。光标在不同数位间点来点去，上下箭头一步跨的幅度跟着变。把值推到 0x00FFFFFF，看上箭头变灰。再按正文里的实验把 Intermediate 改成 Invalid，体会按键被无声拒回的差别。下一篇 [3.17 QPushButton 进阶](17-qpushbutton) 从基类转到具体按钮，QPushButton 在 QDialog 里的键盘拦截与 autoDefault，正是 [3.12 QAbstractButton 基类进阶](12-qabstractbutton-base) 里留下的那个 Enter 话题。
