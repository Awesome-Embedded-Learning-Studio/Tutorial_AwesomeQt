---
title: "QInputDialog：输入对话框"
description: "我们在前一篇讲 QMessageBox 的时候说过，对话框的本质是应用和用户之间的一次短暂交互。QMessageBox 负责的是\"应用告诉用户一些事情\"，而 QInputDialog 负责的是\"应用问用户要一些数据\"。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QInputDialog：输入对话框


## 1. 前言 / 每个应用都需要问用户要一点数据

我们在前一篇讲 QMessageBox 的时候说过，对话框的本质是应用和用户之间的一次短暂交互。QMessageBox 负责的是"应用告诉用户一些事情"，而 QInputDialog 负责的是"应用问用户要一些数据"。这两个类在功能上是互补的：一个向用户输出信息，一个从用户获取输入。

你可能在很多桌面应用中见过这样的场景——点击"重命名"后弹出一个带文本框的小窗口，让你输入新文件名；点击"调整大小"后弹出一个带数字输入框的小窗口，让你输入新的分辨率；点击"选择月份"后弹出一个带下拉列表的小窗口，让你从预定义的选项中选择一个。这些场景的共同特征是：输入单一、交互短暂、不需要复杂的表单布局。Qt 把这类场景抽象成了 QInputDialog，提供了四个静态方法来分别获取文本、整数、浮点数和列表选项。

如果只是弹个框让用户敲几个字或者选一个数字，QInputDialog 的静态方法一行代码就够了。但如果你需要对输入内容做校验——比如 IP 地址格式检查、端口号范围限制——QInputDialog 也支持传入 QRegExpValidator 或者设置 min/max 范围。而当你的对话框需要同时收集多个字段（用户名 + 密码 + 记住密码勾选框）时，QInputDialog 就不够用了，这时候你应该自己写一个 QDialog。

今天我们从四个方面来展开。先看 getText / getInt / getDouble / getItem 四个静态方法的用法和各自适用的场景，然后讨论如何通过验证器和范围限制来阻止用户提交无效输入，接着研究 QInputDialog 在需要定制时的非静态用法，最后谈谈什么情况下该放弃 QInputDialog 改用自定义 QDialog。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QInputDialog 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QInputDialog、QApplication、QMainWindow、QPushButton、QLabel、QVBoxLayout、QHBoxLayout、QIntValidator、QDoubleValidator、QDialog、QLineEdit、QDialogButtonBox、QFormLayout 和 QCheckBox。

## 3. 核心概念讲解

### 3.1 getText：让用户输入一段文本

QInputDialog::getText() 是最常用的静态方法，它弹出一个包含 QLineEdit 的输入对话框，用户输入文本后点"确定"返回输入的内容。返回值是一个 QPair<QString, bool>——准确说是一个 std::pair<QString, bool>，其中第一个元素是用户输入的文本，第二个元素是用户是否点击了 OK（true 表示用户确认了输入，false 表示用户取消了）。

```cpp
bool ok = false;
QString text = QInputDialog::getText(
    this,                           // 父窗口
    "重命名文件",                    // 对话框标题
    "请输入新文件名:",               // 标签文本
    QLineEdit::Normal,              // 输入框模式
    "old_name.txt",                 // 默认文本
    &ok);                           // 接收确认状态

if (ok && !text.isEmpty()) {
    renameFile(text);
}
```

getText 的第四个参数是 QLineEdit::EchoMode，决定了输入框的显示模式。Normal 是正常显示输入内容，Password 是用圆点遮盖输入内容（适合密码输入），NoEcho 是完全不显示输入内容（适合高安全性场景）。绝大多数情况下用 Normal 就够了。

如果你需要对输入文本做格式校验——比如只允许输入合法的 IP 地址——可以通过第六个参数传入 Qt::InputMethodHints 或者干脆放弃静态方法，改用 QInputDialog 的实例化方式手动设置 QRegularExpressionValidator。静态方法本身不直接支持 validator 参数，这是一个需要留意的限制。

有一点值得注意：getText 返回的 QString 可能是空字符串。用户在输入框里什么都不填直接点 OK，ok 为 true 但 text 为空。如果你的业务逻辑不允许空输入，需要手动检查。

### 3.2 getInt / getDouble：让用户输入一个数字

QInputDialog::getInt() 弹出一个包含 QSpinBox 的输入对话框，用于获取整数。getInt 允许你设置最小值、最大值和步长，用户只能在这个范围内输入——这是它比 getText + QIntValidator 更方便的地方，因为 QSpinBox 本身就限制了输入范围，用户根本无法输入越界的值。

```cpp
bool ok = false;
int fontSize = QInputDialog::getInt(
    this,
    "设置字号",
    "字号大小:",
    12,         // 默认值
    1,          // 最小值
    72,         // 最大值
    1,          // 步长
    &ok);

if (ok) {
    setFontSize(fontSize);
}
```

getInt 的参数依次是父窗口、标题、标签文本、默认值、最小值、最大值、步长和确认状态指针。其中步长参数决定了用户点击上下箭头时数值变化的幅度。对于字号设置这种场景，步长为 1 就够了；如果是调整分辨率或者缩放比例，步长可能需要设为 10 或者 100。

QInputDialog::getDouble() 的行为和 getInt 几乎一样，区别在于它弹出一个 QDoubleSpinBox，用于获取浮点数。getDouble 多了一个 decimals 参数，控制小数位数。

```cpp
bool ok = false;
double scale = QInputDialog::getDouble(
    this,
    "缩放比例",
    "请输入缩放比例 (0.1 ~ 5.0):",
    1.0,        // 默认值
    0.1,        // 最小值
    5.0,        // 最大值
    2,          // 小数位数
    &ok);

if (ok) {
    applyScale(scale);
}
```

getDouble 的 decimals 参数默认值是 1。如果你需要更高精度（比如坐标输入需要小数点后 4 位），把这个参数设大就行了。QDoubleSpinBox 会自动处理小数点的输入和显示格式。

 getInt 和 getDouble 的一个共同优势是：它们通过 QSpinBox / QDoubleSpinBox 硬性限制了输入范围，用户不可能输入超出 min ~ max 的值。这比"弹一个文本框让用户随便输，提交后再校验"的用户体验好得多——用户在输入的时候就知道合法范围是什么，不会填了半天提交后才被告知"数值超出范围"。

### 3.3 getItem：让用户从列表中选择

QInputDialog::getItem() 弹出一个包含 QComboBox 的输入对话框，用户只能从预定义的选项中选择一个。返回值是用户选中的那个 QString。

```cpp
const QStringList months = {
    "一月", "二月", "三月", "四月",
    "五月", "六月", "七月", "八月",
    "九月", "十月", "十一月", "十二月"
};

bool ok = false;
QString month = QInputDialog::getItem(
    this,
    "选择月份",
    "请选择一个月份:",
    months,         // 选项列表
    0,              // 默认选中第 0 项
    false,          // 是否允许用户编辑输入
    &ok);

if (ok) {
    setFilterByMonth(month);
}
```

getItem 的第五个参数 editable 是一个容易忽略但非常重要的开关。当 editable 为 true 时，QComboBox 变成可编辑模式——用户既可以从下拉列表中选择，也可以自己输入不在列表中的文本。当 editable 为 false（默认）时，用户只能从列表中选择。

editable 的选择取决于你的业务需求。如果你的选项是枚举性质（月份、性别、国家），editable 应该设为 false，因为用户不应该输入"第十三个月"。如果你的选项是建议性质（邮箱后缀、常用城市），editable 可以设为 true，允许用户输入列表中没有的值。

### 3.4 验证用户输入：阻止无效提交

前面提到，getText 的静态方法不直接支持 validator。如果你需要验证用户的文本输入，有两种方式。第一种是使用 QInputDialog 的实例化方式，手动设置 validator。

```cpp
QInputDialog dialog(this);
dialog.setWindowTitle("设置端口号");
dialog.setLabelText("请输入端口号 (1 ~ 65535):");
dialog.setInputMode(QInputDialog::IntInput);
dialog.setIntRange(1, 65535);
dialog.setIntValue(8080);

if (dialog.exec() == QDialog::Accepted) {
    int port = dialog.intValue();
    setServerPort(port);
}
```

当你把 inputMode 设为 QInputDialog::IntInput 后，QInputDialog 内部会使用 QSpinBox 来限制输入范围——效果和 getInt 一样，但你可以做更多的定制，比如通过 setOkButtonText 和 setCancelButtonText 修改按钮文字。

对于文本输入的格式校验，可以配合 QRegularExpressionValidator 使用。下面是一个 IP 地址输入的例子：

```cpp
QInputDialog dialog(this);
dialog.setWindowTitle("服务器地址");
dialog.setLabelText("请输入 IP 地址:");
dialog.setTextValue("192.168.1.1");

// IP 地址格式校验
QRegularExpression ipRegex(
    "^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.){3}"
    "(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$");
auto *validator = new QRegularExpressionValidator(ipRegex, &dialog);
dialog.setTextEchoMode(QLineEdit::Normal);
// 注意：QInputDialog 没有直接的 setTextInputValidator 方法
// 需要找到内部的 QLineEdit 并设置
```

这里有一个让人比较头疼的限制：QInputDialog 的静态方法 getText 没有提供设置 validator 的参数。实例化方式也没有提供 setTextInputValidator 这样的直接接口。如果你的输入校验需求比较复杂——比如"用户名只能是字母开头、包含字母和数字、长度 4~20 个字符"——直接用 QInputDialog 可能会让你感到力不从心。这时候正确的做法不是硬凑，而是自己写一个 QDialog，里面放一个 QLineEdit 和一个 QDialogButtonBox，然后给 QLineEdit 设置 validator。

### 3.5 多输入字段：改用自定义 QDialog

QInputDialog 最大的局限性在于它只能收集一个输入值。当你的对话框需要同时收集多个字段时——比如"新建用户"对话框需要用户名、密码和"记住密码"三个字段——QInputDialog 就完全无能为力了。这不是 bug，而是设计上的刻意取舍：QInputDialog 追求的是极简的单输入场景，多字段表单本来就不在它的职责范围内。

遇到多字段输入的场景，我们应该直接使用 QDialog 手动搭建表单。QFormLayout 是 Qt 提供的表单布局管理器，非常适合这种"标签 + 输入控件"一行一行的排列方式。

```cpp
class UserLoginDialog : public QDialog
{
public:
    explicit UserLoginDialog(QWidget *parent = nullptr)
        : QDialog(parent)
    {
        setWindowTitle("用户登录");
        setMinimumWidth(320);

        auto *formLayout = new QFormLayout(this);

        m_usernameEdit = new QLineEdit;
        m_usernameEdit->setPlaceholderText("请输入用户名");
        formLayout->addRow("用户名:", m_usernameEdit);

        m_passwordEdit = new QLineEdit;
        m_passwordEdit->setEchoMode(QLineEdit::Password);
        m_passwordEdit->setPlaceholderText("请输入密码");
        formLayout->addRow("密码:", m_passwordEdit);

        m_rememberCheck = new QCheckBox("记住密码");
        formLayout->addRow(m_rememberCheck);

        // 按钮区域
        auto *buttonBox = new QDialogButtonBox(
            QDialogButtonBox::Ok |
            QDialogButtonBox::Cancel);
        formLayout->addRow(buttonBox);

        connect(buttonBox, &QDialogButtonBox::accepted,
                this, &QDialog::accept);
        connect(buttonBox, &QDialogButtonBox::rejected,
                this, &QDialog::reject);
    }

    QString username() const
    {
        return m_usernameEdit->text();
    }

    QString password() const
    {
        return m_passwordEdit->text();
    }

    bool rememberPassword() const
    {
        return m_rememberCheck->isChecked();
    }

private:
    QLineEdit *m_usernameEdit = nullptr;
    QLineEdit *m_passwordEdit = nullptr;
    QCheckBox *m_rememberCheck = nullptr;
};
```

使用时就像使用 QDialog 一样：

```cpp
UserLoginDialog dialog(this);
if (dialog.exec() == QDialog::Accepted) {
    qDebug() << "用户名:" << dialog.username()
             << "记住密码:" << dialog.rememberPassword();
}
```

这种自定义对话框的优势在于完全可控：你可以给每个输入控件设置独立的 validator，可以在 accept() 中做跨字段校验（比如"确认密码"必须和"密码"一致），可以在输入不符合要求时阻止对话框关闭——通过重写 QDialog::accept() 方法，在条件不满足时不调用 QDialog::accept() 就行了。

```cpp
void accept() override
{
    if (m_usernameEdit->text().length() < 4) {
        m_usernameEdit->setStyleSheet(
            "border: 1px solid red;");
        return;  // 阻止关闭
    }
    if (m_passwordEdit->text().length() < 6) {
        m_passwordEdit->setStyleSheet(
            "border: 1px solid red;");
        return;
    }
    QDialog::accept();
}
```

这就是我们说的"验证用户输入并阻止无效提交"的核心思路：在 accept() 里做校验，不通过就不调用基类的 accept()，对话框就不会关闭。用户被"困"在对话框里，必须修正输入才能继续操作。这种模式比"先关闭对话框，校验失败再重新弹出来"的用户体验好太多了。

## 4. 踩坑预防

第一个坑是忽略 getText 返回空字符串的情况。用户在输入框里什么都不填直接点 OK，ok 变量为 true，text 为空字符串。如果你的业务不允许空输入——比如文件名不能为空——必须同时检查 ok 和 text.isEmpty()。

第二个坑是 getItem 的 editable 参数。默认为 false，用户只能从列表中选择。如果你不小心把它设成了 true，用户可能会输入你列表中根本不存在的值，后续代码拿到这个值可能会出问题。反过来，如果你的场景确实需要用户自由输入，别忘了把 editable 设为 true。

第三个坑是在 getInt / getDouble 中设置了过于狭窄的范围。min 和 max 的默认值分别是 0 和 99（getInt），如果你的业务需要的值超出这个范围（比如端口号最大 65535，文件大小可能上 GB），务必手动设置合理的范围，不然用户输入不了正确的值。

第四个坑是在 QInputDialog 的实例化方式中试图访问内部的 QLineEdit 或 QSpinBox。QInputDialog 没有提供公开的接口来获取这些内部控件——它们是实现细节，不是 API 的一部分。如果你需要对 QLineEdit 设置 validator 或 placeholderText，正确的做法是放弃 QInputDialog，改用自定义 QDialog。

第五个坑是在自定义 QDialog 的 accept() 中忘记调用 QDialog::accept()。如果你在子类中重写了 accept() 做校验，校验通过后一定要调用 QDialog::accept()，否则对话框不会关闭，result() 也不会变成 QDialog::Accepted。这是一个很容易犯的低级错误——校验逻辑写完了，忘了一行 QDialog::accept()，结果对话框怎么都关不掉。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，主窗口上有四个按钮和一个结果显示区域。"输入文件名"按钮调用 getText 弹出文本输入对话框，让用户输入文件名，默认文本为 "untitled.txt"，用户确认后将输入的文件名显示在结果区域。"设置字号"按钮调用 getInt 弹出整数输入对话框，范围 1~72，默认 12，步长 1，用户确认后显示选择的字号。"输入缩放比例"按钮调用 getDouble 弹出浮点数输入对话框，范围 0.1~5.0，默认 1.0，保留 2 位小数，用户确认后显示缩放比例。"选择编码"按钮调用 getItem 弹出列表选择对话框，选项为 "UTF-8 / GBK / ISO-8859-1 / ASCII"，默认选中 "UTF-8"，不可编辑，用户确认后显示选择的编码。

另外实现一个"用户登录"按钮，点击后弹出一个自定义的 QDialog，包含用户名输入框、密码输入框和"记住密码"复选框。用户名校验规则为至少 4 个字符，密码校验规则为至少 6 个字符。校验不通过时输入框边框变红，对话框不关闭；校验通过后关闭对话框，在结果区域显示用户名和是否勾选了记住密码。

提示：自定义登录对话框使用 QFormLayout 布局，通过重写 accept() 方法做校验，校验不通过时不调用 QDialog::accept()。

## 6. 官方文档参考链接

[Qt 文档 -- QInputDialog](https://doc.qt.io/qt-6/qinputdialog.html) -- 输入对话框类

[Qt 文档 -- QInputDialog::getText](https://doc.qt.io/qt-6/qinputdialog.html#getText) -- 文本输入静态方法

[Qt 文档 -- QInputDialog::getInt](https://doc.qt.io/qt-6/qinputdialog.html#getInt) -- 整数输入静态方法

[Qt 文档 -- QInputDialog::getDouble](https://doc.qt.io/qt-6/qinputdialog.html#getDouble) -- 浮点数输入静态方法

[Qt 文档 -- QInputDialog::getItem](https://doc.qt.io/qt-6/qinputdialog.html#getItem) -- 列表选择静态方法

[Qt 文档 -- QFormLayout](https://doc.qt.io/qt-6/qformlayout.html) -- 表单布局管理器

---

到这里，QInputDialog 的全部用法就讲完了。四个静态方法 getText / getInt / getDouble / getItem 覆盖了文本、整数、浮点数和列表选择四种最常见的单值输入场景，实例化方式提供了更多的定制空间，而自定义 QDialog 则是多字段输入和复杂校验的终极方案。掌握这三层递进——静态方法解决简单场景、实例化解决中等复杂度场景、自定义 QDialog 解决复杂场景——你就能在任何输入需求面前选择最合适的工具。

## 进阶：QInputDialog 进阶


62 篇咱们读过消息框的静态便捷函数族，QMessageBox::question 一行问个是非。输入对话框把同一套思路推到头，“问一句拿一个值”打包成了五只静态函数，排在头文件里（qinputdialog.h 第 125-146 行），getText 管文本，getInt、getDouble 管数字，getItem 管选择，getMultiLineText 管多行，连返回类型都替您分好了。本篇咱们把每只静态函数进门之后对话框内部做的事看个遍，再把笔者在 Qt 6.9.1 的 QInputDialog 源码（qinputdialog.cpp）里核出的几处与直觉相反的行为摆开。

引用文件咱们交代清楚。主战场是 qinputdialog.cpp 与 qinputdialog.h（src/widgets/dialogs），数字输入那头的夹紧算法下探到 qspinbox.cpp 与 qabstractspinbox.cpp（src/widgets/widgets）。配套示例是四只按钮各开一种输入模式的演示窗口，完整玩法放结语。

### 五只静态函数取消时回什么，各有各的脾气

有一件最容易想当然的事，咱们当场定下来。用户点了 Cancel，函数返回什么？答案不统一。getText 与 getMultiLineText 回一个空 QString，出处第 1152-1156 行。getInt 回初值，也就是调用方传进来的默认数，出处第 1245-1249 行。getDouble 同款回初值（第 1294-1298 行），getItem 回打开时选中的条目（第 1350 行）。这就带来一个共同点，用户取消与用户原样确认初值，回的东西一模一样，所以判断到底确认没有，ok 指针是唯一靠得住的凭据。另有一处小分寸，getItem 的 current 传越界了，items.value(current) 回空串（第 1334 行），对话框还能正常开，只是默认什么都不选。

五只函数的骨架一模一样。咱们看 getText 的实现（第 1138-1157 行），QAutoPointer 抱着一只新构造的 QInputDialog，设好标题、标签与默认值，exec 跑一圈按返回码回值，对话框随后自动销毁。静态函数没有藏魔法，它做的事您手动构造全做得出来，还能做得更细。

签名咱们逐个参数过一遍，有两处值得停。getDouble 的 decimals 默认值是 1，出处 qinputdialog.h 第 145 行。您要输两位小数，比如 3.14，decimals 得显式传成 2，默认只给到一位。更别扭的是 step，它挤在参数表末尾、排在 flags 后面（第 146 行），想给 getDouble 调步长，中间的 ok 与 flags 得一齐显式给出，参数摆在这个位置是历史演进留下的。getItem 那边，editable 的默认值是 true（第 135 行）。笔者手头的旧笔记就把它记成了 false，核对头文件才改过来。您要的效果是只能从列表里选，false 必须自己传。getText 的签名里另带了 echo 模式（第 126 行），拿密码的场景一行就够。

### setInputMode：五只输入控件按需创建，换模式只是一次布局换位

InputMode 枚举只有三个值，TextInput、IntInput、DoubleInput，出处 qinputdialog.h 第 51-54 行。那列表选择算什么模式？咱们看私有实现的判据，useComboBoxOrListView() 只问一句，combo 里有没有条目，出处 qinputdialog.cpp 第 169 行。您调 setComboBoxItems 塞进条目，chooseRightTextInputWidget 就把输入件换成下拉框或列表（第 744-745 行），inputMode() 报回来的仍是 TextInput。列表选择没有独立枚举，它是 TextInput 模式的一个分支。

私有类里的输入控件咱们挨个数，lineEdit、plainTextEdit、intSpinBox、doubleSpinBox、comboBox，外加一只 listView（第 174-183 行），出生时全是 nullptr（第 190-194 行），您用到哪只，内部才造哪只。布局在 ensureLayout 里搭起来（第 196-226 行），标签默认文案 “Enter a value:”（第 209 行），按钮排是 Ok 加 Cancel 的 QDialogButtonBox（第 215 行），输入件的位置默认由 lineEdit 占着（第 203-206 行）。

换模式的事，咱们跟 setInputWidget 走一遍（第 320-359 行）。布局里旧的输入件摘下来藏好，新的插进同一格亮出来，textValue 同步过去。您调 setInputMode(IntInput)（第 509-537 行），出现的是带校验的子类 QInputDialogSpinBox（第 66 行），QDoubleSpinBox 那边同样有子类接上，出处第 101 行。子类多做了什么，正是下一节的主角。

### 数字模式：Enter 会被拦下，OK 键跟着合法性变灰

QInputDialogSpinBox 给 QSpinBox 补了一层校验逻辑，类注释把意图写在了明处（第 60-65 行）。咱们看 keyPressEvent（第 86-93 行），用户按 Return 或 Enter 时，若当前输入不合法，事件不再往下传，一句 `setProperty("value", property("value"))` 把显示值拉回上一个合法值。您在整数框里手输越界数字再敲回车，看到数字被顶回去，就是这一句在干活。

第二个机关管 OK 键。子类把 textChanged(bool) 信号连到按钮排的 OK 上（第 312-318 行），输入不合法 OK 当场变灰，合法了再亮回来。您留意这套联动只接在两只 spinbox 上，lineEdit 没份，所以文本模式里 OK 永远亮着，合法性得您自己用 validator 或事后校验把关。

确认那一下还有一层讲究。done(int result)（第 1086-1110 行）里，三种带 Selected 后缀的信号只在 result 非零时发出，用户确认了才发，取消不发。Changed 与 Selected 两族信号的分工在这儿划清，咱们做非模态用法时，收尾靠 Selected 最稳。

### 范围与精度：setValue 一律被夹紧，小心的是调用顺序

有一种流传的说法，程序里 setIntValue 塞一个越界值，对话框会原样显示。笔者拿源码核了一遍，不成立。setIntValue 转给 QSpinBox 的 setValue，出处 qinputdialog.cpp 第 768-773 行。干活的一句在 QAbstractSpinBoxPrivate::setValue 里，头一句就是 value = bound(val)，咱们在 qabstractspinbox.cpp 第 1755-1761 行核对过，越界值在入口被夹到范围内。

顺序误判在另一处。QSpinBox 出生范围是 0 到 99（qspinbox.cpp 第 1023-1027 行），您手动构造时把 setIntValue(8080) 排在 setIntRange(1024, 65535) 前面，8080 在前一步就被夹成 99，范围后放宽也回不来，面板上显示的是 99。getInt 内部把顺序做对了，范围在前、值在后（qinputdialog.cpp 第 1238-1239 行），代价是您给静态函数传的初值越了界，会被悄悄夹到边界，函数不给任何提示。

精度那头，setDoubleDecimals 直通 QDoubleSpinBox 的 setDecimals，出处第 960-965 行。decimals 是显示与取值共用的精度，设 2 的话 value() 回的就是四舍五入到两位的数，qspinbox.cpp 第 573 行的文档注释拿 setValue(2.555) 举例，回 2.56。您要收更高精度的值，decimals 得开大，没有显示两位、内部存全精度这回事。

属性函数还有个顺手的小动作容易绊人。setTextValue 进门头一件事就是 setInputMode(TextInput)，出处第 657-671 行，setIntValue 与 setDoubleValue 也各自切回自己的模式，出处第 771、879 行。您前一句 setIntValue(8080)，后一句 setTextValue 给文本，模式已经被切回 TextInput，整数面板根本没上过场。咱们排代码时把模式类调用放在最前面，这些小动作就影响不到结果。

### TextInput 的定制：validator 走 findChild，看清它摸到的是谁

静态 getText 暴露的参数里有 echo 模式与输入法提示，没有 validator 的位置。想要正则校验，您得手动构造，再自己摸到内部的 QLineEdit。示例走的正是同一条路（examples/advanced/03-qtwidgets/63-qinputdialog-advanced/，input_dialog_demo.cpp 的 openTextDialog），设好模式与默认值之后，findChild<QLineEdit*>() 把验证器挂上去。

findChild 的一步您得知道它在摸谁。ensureLayout 保证对话框自家的 lineEdit 总是最早出生（第 203-206 行），所以哪怕当前是别的模式在场，findChild<QLineEdit*>() 摸到的也是藏起来的自家 lineEdit，验证器设上去不起作用。纯文本模式下没这个问题，但拿 findChild 摸内部控件，Qt 没给跨版本承诺，笔者的底线是能用属性接口就不摸内部，前缀后缀这类需求，直接继承 QDialog 自己搭面板更踏实。

多行文本咱们顺带收进来。UsePlainTextEditForTextInput 选项，出处 qinputdialog.h 第 46 行，把输入件换成 QPlainTextEdit，getMultiLineText 的实现靠的就是设它，出处 qinputdialog.cpp 第 1190-1191 行，没有为多行单开模式。选项集里另有一只 NoButtons，文档注明可以拿来做“活对话框”（第 582 行），按钮排藏起来，值一变就发 Changed 信号，配后文的 open 正好成套。

### getItem：可编辑下拉与列表视图，谁上场由一处分支决定

下拉与列表共用一份数据。咱们看 ensureListView，造列表时直接 setModel(comboBox->model())，出处第 282 行，单选、禁编辑（第 280-281 行）。您不选任何条目，OK 是灰的（第 356-357 行），选中一行后，currentRowChanged 把 OK 点亮，出处第 438-443 行。

谁上场，chooseRightTextInputWidget 里一个分支说了算，出处第 361-387 行。第 366 行的条件咱们原样看，UseListViewForComboBoxItems 开着且下拉框不可编辑，才轮到列表上场，否则一律下拉框。两样同时设置时，赢的是可编辑下拉框，被跳过的是列表视图。文档把行为写明白了，枚举说明原文就是 “rather than a non-editable QComboBox”（第 583-584 行），列表视图天生只服务不可编辑的场景。

可编辑模式还带出返回值上的一处细节。setComboBoxText 找不到列表里的对应项时，只有可编辑才 setEditText（第 389-397 行），用户敲进来的自定义文本原样进了 textValue。您拿返回值去 indexOf 查索引，列表外的值查回来是 -1，后续拿 -1 当索引用就出事了。咱们老实用字符串本身，或者查到 -1 就单走一条自定义分支。

### open()：按槽函数签名自动挑信号，关窗自动断连

静态函数用 exec 堵着等结果，QInputDialog 另备了一条非模态的路。open(receiver, member)（第 1028-1035 行）连接前要拿 signalForMember 挑信号（第 46-56 行），槽的第一个参数是 QString 就接 textValueSelected，是 int 接 intValueSelected，是 double 接 doubleValueSelected，没有参数就接 accepted。对话框关闭时，done 会自动拆掉连接（第 1104-1109 行）。咱们做工具栏上点一下弹窗改一个值的交互，挑信号与断连两件手工活，全都省了。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QInputDialog](https://doc.qt.io/qt-6/qinputdialog.html) -- 输入对话框类，五只静态函数与属性接口的定义处

[Qt 文档 · QValidator](https://doc.qt.io/qt-6/qvalidator.html) -- 输入校验基类，三种校验状态的定义

[Qt 文档 · QRegularExpressionValidator](https://doc.qt.io/qt-6/qregularexpressionvalidator.html) -- 正则校验器，示例文本面板用的验证器

[Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html) -- 整数输入框，范围与步长接口

[Qt 文档 · QDoubleSpinBox](https://doc.qt.io/qt-6/qdoublespinbox.html) -- 浮点输入框，decimals 精度语义

---

标准对话框的取值部分到这里收队，下一站 [3.64 QColorDialog 进阶](64-qcolordialog)，从取值转入取色，静态函数族与自定义选项在那边等咱们。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/63-qinputdialog-advanced/，可执行文件 63-qinputdialog-advanced）。第一只按钮开邮箱面板，咱们试着敲一个空格，输入框根本不收，验证器把非法字符拦在按键这一层，把地址删到只剩半截再点 OK，半截照样进了结果标签，文本模式没有 OK 联动。第二只按钮是静态 getInt 的端口面板，范围 1024 到 65535，手输 80，OK 当场变灰，敲回车数字被顶回上一个合法值。第三只是对象式构造的浮点面板，范围 -273.15 到 1000，精度两位，输 -300 敲回车，看着它被顶回 36.5。第四只列表面板给 getItem 传了 false，您想打字也打不进去，只能从五个模块里选，把 false 改成 true 重编，自定义模块名敲得进去，indexOf 查不到的细节当场能试。再动一处代码，把 openTextDialog 里的 setInputMode 那行注释掉，面板一模一样，因为 setTextValue 进门就替您把模式切好了。

完成标准照旧。五只静态函数取消时各回什么，您说得出。getInt 内部范围在前还是值在前，顺序反了会怎样，您讲得明。数字模式下 OK 键的亮灰由哪根连接决定，您数得清。可编辑与列表视图同时设置时谁上场，判定条件在哪一行，您答得上。
