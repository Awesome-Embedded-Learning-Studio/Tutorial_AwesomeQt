---
title: "QDialogButtonBox：标准按钮盒"
description: "如果你留心观察桌面应用中各种对话框的底部，会发现一个相当一致的模式：几乎所有的对话框底部都有一排按钮，最常见的就是\"确定\"和\"取消\"。有些对话框还会有\"应用\"、\"重置\"、\"帮助\"这些附加按钮。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QDialogButtonBox：标准按钮盒


## 1. 前言 / 为什么对话框底部需要一个标准化的按钮区域

如果你留心观察桌面应用中各种对话框的底部，会发现一个相当一致的模式：几乎所有的对话框底部都有一排按钮，最常见的就是"确定"和"取消"。有些对话框还会有"应用"、"重置"、"帮助"这些附加按钮。而且这些按钮在不同操作系统上的排列顺序是不同的——Windows 上"确定"在左边、"取消"在右边，而 macOS 上恰好相反。

如果每次写对话框都手动创建 QPushButton 再手动排列，你不仅要处理按钮的布局，还要处理不同平台的按钮顺序差异，还要自己连接每个按钮的 clicked 信号到对话框的 accept / reject 槽函数。这些重复劳动加在一起相当烦人，而且每个开发者排列按钮的方式不同会导致应用内的对话框风格不统一。

QDialogButtonBox 就是 Qt 为解决这个问题提供的标准组件。它封装了一组预定义的标准按钮，自动根据当前平台调整按钮的排列顺序，并且内置了与 QDialog 的 accepted / rejected 信号对接的逻辑。你只需要告诉它"我要一个 OK 按钮和一个 Cancel 按钮"，剩下的布局、排序、信号连接全部自动完成。

今天我们从四个方面展开。先看 StandardButton 枚举中都有哪些预定义按钮以及它们各自的使用场景，然后研究 accepted / rejected / clicked 三个信号的区别和用法，接着通过 button() 方法获取具体的按钮实例来做自定义操作，最后把 QDialogButtonBox 和 QDialog 组合起来形成一套标准化的对话框模板。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QDialogButtonBox 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QDialogButtonBox、QDialog、QLabel、QLineEdit、QComboBox、QSpinBox、QFormLayout、QVBoxLayout、QPushButton 和 QApplication。

## 3. 核心概念讲解

### 3.1 StandardButton 枚举

QDialogButtonBox::StandardButton 是一个枚举，定义了 Qt 认可的所有标准对话框按钮。每个枚举值对应一个特定语义的按钮，Qt 会根据当前平台的风格指南自动为这些按钮设置正确的文字和图标。比如 Ok 在中文环境下显示"确定"(OK)，Cancel 显示"取消"(Cancel)，Save 显示"保存"(Save)，等等——文字的具体内容取决于系统的 locale 和 Qt 的翻译。

最常用的几个按钮是：Ok 表示确认操作并关闭对话框，Cancel 表示取消操作并关闭对话框，Save 表示保存更改，Discard 表示放弃未保存的更改，Apply 表示应用更改但不关闭对话框（适合设置面板），Reset 表示将设置恢复为默认值，Help 表示打开帮助文档，Close 表示关闭对话框（用于非模态的查看型对话框），Yes 和 No 用于二选一的确认，YesToAll 和 NoToAll 用于批量操作中的"全部是/全部否"，Abort 表示中止正在进行的操作，Retry 表示重试失败的操作，Ignore 表示忽略错误继续执行，Open 表示打开文件或项目。

创建 QDialogButtonBox 时，可以在构造函数中通过按位或组合多个 StandardButton 来指定需要的按钮。同时需要指定按钮的排列方向——QDialogButtonBox::Horizontal 表示按钮水平排列（最常见），QDialogButtonBox::Vertical 表示按钮垂直排列。

```cpp
// 最常见的组合：确定 + 取消
auto *buttonBox = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel);

// 保存/放弃/取消组合（用于有未保存更改的对话框）
auto *buttonBox = new QDialogButtonBox(
    QDialogButtonBox::Save |
    QDialogButtonBox::Discard |
    QDialogButtonBox::Cancel);

// 带帮助按钮的设置对话框
auto *buttonBox = new QDialogButtonBox(
    QDialogButtonBox::Ok |
    QDialogButtonBox::Cancel |
    QDialogButtonBox::Help |
    QDialogButtonBox::Apply);
```

你还可以在构造之后通过 addButton(StandardButton) 动态添加标准按钮，或者通过 addButton(const QString &text, ButtonRole role) 添加自定义文字的按钮。后者在你需要"标准语义但非标准文字"的场景中有用——比如你想要一个按钮执行 Ok 的语义（accept），但文字显示为"开始导出"而不是"确定"。

```cpp
auto *buttonBox = new QDialogButtonBox(
    QDialogButtonBox::Cancel);

// 添加自定义文字的 AcceptRole 按钮
auto *exportBtn = buttonBox->addButton(
    "开始导出", QDialogButtonBox::AcceptRole);
```

ButtonRole 是 QDialogButtonBox 中控制按钮排列规则的核心概念。每个按钮都有一个角色，决定了它在按钮盒中的位置。AcceptRole 和 RejectRole 是最核心的两个角色——AcceptRole 的按钮放在一侧（Windows 的右侧、macOS 的左侧），RejectRole 的按钮放在另一侧。ActionRole（如 Apply、Reset）放在 AcceptRole 按钮旁边，HelpRole（如 Help）通常放在最远的角落。DestructiveRole（如 Discard）会被特别处理以避免用户误点。QDialogButtonBox 按照角色和平台规则自动排列所有按钮。

### 3.2 accepted / rejected / clicked 信号

QDialogButtonBox 提供了三个信号来响应按钮点击事件，它们各自有不同的用途和触发条件。

accepted() 信号在用户点击了任何 AcceptRole 角色的按钮时发射。Ok、Save、Yes、YesToAll、Open、Retry 这些标准按钮都属于 AcceptRole。如果你添加了自定义按钮并指定了 AcceptRole，点击它也会触发 accepted。这个信号可以直接连接到 QDialog::accept()，让对话框以 Accepted 状态关闭。

rejected() 信号在用户点击了任何 RejectRole 角色的按钮时发射。Cancel、Close、Abort、No、NoToAll、Ignore 这些标准按钮都属于 RejectRole。同样，自定义的 RejectRole 按钮也会触发 rejected。这个信号可以直接连接到 QDialog::reject()。

```cpp
auto *buttonBox = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel);

// 标准连接方式：一行搞定 accept/reject
connect(buttonBox, &QDialogButtonBox::accepted,
        this, &QDialog::accept);
connect(buttonBox, &QDialogButtonBox::rejected,
        this, &QDialog::reject);
```

clicked(QAbstractButton *button) 信号在任何按钮被点击时都会发射，参数是被点击的按钮指针。这个信号在需要对不同按钮做不同处理时使用——比如 Apply 按钮不应该关闭对话框，但需要应用当前的更改；Help 按钮需要打开帮助页面而不是关闭对话框。accepted 和 rejected 信号无法区分这些特殊情况，clicked 信号配合 button() 方法可以精确识别每个按钮。

```cpp
connect(buttonBox, &QDialogButtonBox::clicked,
        this, [this, buttonBox](QAbstractButton *btn) {
    // 判断点击的是哪个标准按钮
    if (buttonBox->standardButton(btn) ==
        QDialogButtonBox::Apply) {
        applySettings();  // 应用但不关闭
    } else if (buttonBox->standardButton(btn) ==
               QDialogButtonBox::Help) {
        openHelpPage();   // 打开帮助页面
    } else if (buttonBox->standardButton(btn) ==
               QDialogButtonBox::Reset) {
        resetToDefaults();  // 恢复默认值
    }
    // Ok/Cancel 由 accepted/rejected 信号处理
});
```

这里有一个需要注意的点：accepted 和 clicked 并不是互斥的。当用户点击 Ok 按钮时，clicked 信号会先发射，然后 accepted 信号也会发射。所以如果你在 clicked 的槽函数中做了某些操作（比如保存数据），而 accepted 的槽函数中也做了同样的操作，要小心重复执行。

推荐的信号连接策略是：对于 AcceptRole 和 RejectRole 的按钮（Ok、Cancel 等），用 accepted / rejected 信号来关闭对话框；对于其他角色的按钮（Apply、Help、Reset 等），用 clicked 信号来做特定处理。这样两类按钮的处理逻辑互不干扰。

```cpp
// Apply 和 Help 通过 clicked 处理
connect(buttonBox, &QDialogButtonBox::clicked,
        this, [this, buttonBox](QAbstractButton *btn) {
    auto standard = buttonBox->standardButton(btn);
    if (standard == QDialogButtonBox::Apply) {
        applyChanges();
    } else if (standard == QDialogButtonBox::Help) {
        showHelp();
    }
});

// Ok/Cancel 通过 accepted/rejected 处理
connect(buttonBox, &QDialogButtonBox::accepted,
        this, &QDialog::accept);
connect(buttonBox, &QDialogButtonBox::rejected,
        this, &QDialog::reject);
```

### 3.3 button(StandardButton) 获取具体按钮做自定义

有时你需要获取 QDialogButtonBox 中某个标准按钮的实例，对它做进一步的自定义操作——比如禁用某个按钮、修改按钮文字、给按钮添加图标、设置 tooltip 等。QDialogButtonBox 提供了 button(StandardButton which) 方法，返回对应标准按钮的 QPushButton 指针。如果按钮盒中没有这个标准按钮，返回 nullptr。

```cpp
auto *buttonBox = new QDialogButtonBox(
    QDialogButtonBox::Ok | QDialogButtonBox::Cancel |
    QDialogButtonBox::Apply | QDialogButtonBox::Help);

// 获取 OK 按钮并设置初始禁用状态
QPushButton *okBtn = buttonBox->button(QDialogButtonBox::Ok);
if (okBtn) {
    okBtn->setEnabled(false);  // 输入校验通过后才启用
    okBtn->setToolTip("确认并关闭");
}

// 获取 Apply 按钮并修改文字
QPushButton *applyBtn = buttonBox->button(QDialogButtonBox::Apply);
if (applyBtn) {
    applyBtn->setText("应用设置");
    applyBtn->setToolTip("应用当前设置但不关闭对话框");
}

// 获取 Help 按钮并添加图标
QPushButton *helpBtn = buttonBox->button(QDialogButtonBox::Help);
if (helpBtn) {
    helpBtn->setToolTip("打开帮助文档");
}
```

一个典型的用法是根据用户输入状态动态启用或禁用 OK 按钮。比如一个导出对话框，用户必须选择至少一个导出格式才能点击"确定"。初始状态 OK 按钮是禁用的，当用户做出了有效选择后才启用。

```cpp
// 在对话框类中
void ExportDialog::onFormatChanged()
{
    QPushButton *okBtn = m_buttonBox->button(
        QDialogButtonBox::Ok);
    if (okBtn) {
        // 只有选中了至少一个格式才启用 OK
        okBtn->setEnabled(m_formatCombo->currentIndex() >= 0);
    }
}
```

反过来也有 buttons() 方法，返回按钮盒中所有按钮的列表。这在需要批量操作所有按钮时有用——比如统一设置按钮的最小宽度。

```cpp
// 给所有按钮设置统一的最小宽度
for (auto *btn : buttonBox->buttons()) {
    btn->setMinimumWidth(80);
}
```

还有一个相关的判断方法是 standardButton(QAbstractButton *button)，它接受一个按钮指针，返回对应的 StandardButton 枚举值。如果这个按钮不是标准按钮（比如是通过 addButton 添加的自定义按钮），返回 NoButton。这个方法在 clicked 信号的槽函数中用来判断用户点击了哪个按钮。

### 3.4 与 QDialog 布局结合的标准模板

把 QDialogButtonBox 嵌入 QDialog 的布局中有一个约定俗成的标准模式。按钮盒通常放在对话框布局的最底部，内容和按钮盒之间用一个水平分隔线隔开（Qt 风格指南推荐但不强制）。QDialogButtonBox 自动处理按钮的排列和对齐，你只需要把它加到 QVBoxLayout 的末尾即可。

下面是一个完整的标准对话框模板，包含了输入控件、校验逻辑、按钮盒以及正确的信号连接。

```cpp
class SettingsDialog : public QDialog
{
    Q_OBJECT

public:
    explicit SettingsDialog(QWidget *parent = nullptr)
        : QDialog(parent)
    {
        setWindowTitle("设置");
        setMinimumWidth(400);

        auto *mainLayout = new QVBoxLayout(this);

        // ---- 内容区域 ----
        auto *form = new QFormLayout;

        m_nameEdit = new QLineEdit;
        form->addRow("名称:", m_nameEdit);

        m_valueSpin = new QSpinBox;
        m_valueSpin->setRange(0, 100);
        form->addRow("数值:", m_valueSpin);

        mainLayout->addLayout(form);

        // ---- 按钮区域 ----
        m_buttonBox = new QDialogButtonBox(
            QDialogButtonBox::Ok |
            QDialogButtonBox::Cancel |
            QDialogButtonBox::Apply |
            QDialogButtonBox::Reset);

        connect(m_buttonBox, &QDialogButtonBox::accepted,
                this, &SettingsDialog::tryAccept);
        connect(m_buttonBox, &QDialogButtonBox::rejected,
                this, &QDialog::reject);
        connect(m_buttonBox, &QDialogButtonBox::clicked,
                this, &SettingsDialog::onButtonClicked);

        // 初始状态：OK 禁用
        m_buttonBox->button(QDialogButtonBox::Ok)
            ->setEnabled(false);

        // 输入变化时重新校验
        connect(m_nameEdit, &QLineEdit::textChanged,
                this, &SettingsDialog::validate);

        mainLayout->addWidget(m_buttonBox);
    }

    QString name() const { return m_nameEdit->text(); }
    int value() const { return m_valueSpin->value(); }

private:
    void tryAccept()
    {
        if (!validate()) return;
        QDialog::accept();
    }

    void onButtonClicked(QAbstractButton *btn)
    {
        auto standard = m_buttonBox->standardButton(btn);
        switch (standard) {
            case QDialogButtonBox::Apply:
                if (validate()) applySettings();
                break;
            case QDialogButtonBox::Reset:
                resetToDefaults();
                break;
            default:
                break;
        }
    }

    bool validate()
    {
        bool valid = !m_nameEdit->text().isEmpty();
        m_buttonBox->button(QDialogButtonBox::Ok)
            ->setEnabled(valid);
        return valid;
    }

    void applySettings() { /* 保存设置到配置 */ }
    void resetToDefaults()
    {
        m_nameEdit->clear();
        m_valueSpin->setValue(0);
    }

    QLineEdit *m_nameEdit = nullptr;
    QSpinBox *m_valueSpin = nullptr;
    QDialogButtonBox *m_buttonBox = nullptr;
};
```

这个模板体现了几个重要的实践原则。按钮盒放在布局最底部，不手动调整按钮位置——QDialogButtonBox 根据平台规则自动排列。Ok 和 Cancel 通过 accepted / rejected 信号连接到 QDialog 的 accept / reject，Apply 和 Reset 通过 clicked 信号单独处理。输入校验逻辑集中在 validate() 方法中，校验结果直接影响 OK 按钮的启用状态。

如果你需要给按钮盒上方加一条分隔线，可以在布局中插入一个 QFrame::HLine。

```cpp
auto *separator = new QFrame;
separator->setFrameShape(QFrame::HLine);
separator->setFrameShadow(QFrame::Sunken);
mainLayout->addWidget(separator);
mainLayout->addWidget(m_buttonBox);
```

但在 Qt 的现代风格（如 Fusion、macOS 风格）中，分隔线通常不是必需的——按钮盒自身就有足够的视觉区分度。是否加分隔线取决于你的应用风格指南。

另外要注意按钮盒和对话框边缘的间距。QDialog 通常会在布局外围设置一个 contentsMargins，默认值是 QWidget 的 style 相关值。如果你觉得按钮和对话框边缘贴得太近，可以调整布局的 margins。

```cpp
mainLayout->setContentsMargins(12, 12, 12, 8);
// 底部 margin 稍小一些，让按钮和底部边缘的间距比左右略窄
```

还有一个容易被忽略的细节是 QDialogButtonBox 的 center 按钮。如果你希望按钮在按钮盒中居中排列而不是靠右排列（Windows 默认靠右），可以使用 setCenterButtons(true)。

```cpp
buttonBox->setCenterButtons(true);
```

不过这个设置在大多数桌面应用中不常用——靠右排列是 Windows 的标准，macOS 和 Linux 也各自有默认行为。除非你的设计稿明确要求居中，否则不要改这个默认值。

## 4. 踩坑预防

第一个坑是手动创建 QPushButton 并当作标准按钮来用。QDialogButtonBox::button(StandardButton) 只能获取通过构造函数或 addButton(StandardButton) 添加的标准按钮。如果你自己 new 了一个 QPushButton 然后 addButton(btn, AcceptRole)，那 button(Ok) 不会返回这个按钮——它不是标准按钮。自定义按钮只能通过 buttons() 列表或者保存指针来访问。

第二个坑是在 clicked 信号的槽函数中关闭对话框。如果你在 clicked 的槽函数中调用了 accept() 或 reject()，同时 accepted / rejected 信号也连接了 accept / reject，那对话框可能被关闭两次——虽然 Qt 能处理这种情况（accept 不会重复执行），但代码逻辑上不清晰。建议把"关闭对话框"的职责统一交给 accepted / rejected 信号，clicked 只负责非关闭操作。

第三个坑是忘记连接 accepted / rejected 信号。QDialogButtonBox 不会自动调用 QDialog 的 accept / reject——信号必须手动连接。如果你只创建了按钮盒但没有连接信号，点击 OK 和 Cancel 按钮不会产生任何效果。这是新手最常犯的错误之一。

第四个坑是布局中按钮盒的 stretch。如果你把 QDialogButtonBox 放在 QVBoxLayout 中，而且内容区域没有设置 stretch，按钮盒可能会被拉伸占满垂直空间。通常的做法是让内容区域占据所有 stretch，按钮盒保持自然大小。

```cpp
mainLayout->addLayout(form, 1);     // 内容区域占 stretch
mainLayout->addWidget(buttonBox);   // 按钮盒自然大小
```

## 5. 练习项目

我们来做一个综合练习：创建一个 SettingDialog 对话框，模拟应用的设置面板。对话框使用 QFormLayout 排列三个设置项：应用名称（QLineEdit）、最大连接数（QSpinBox，范围 1-100，默认 10）、日志级别（QComboBox，选项为"调试"、"信息"、"警告"、"错误"）。底部使用 QDialogButtonBox 包含 Ok、Cancel、Apply、Reset 四个标准按钮。Ok 按钮初始状态禁用，只有应用名称不为空时才启用。Apply 按钮点击后应用当前设置但不关闭对话框，在状态栏（用 QLabel 模拟）显示"设置已应用"。Reset 按钮点击后将所有控件恢复为默认值（空字符串、10、"信息"）。Ok 按钮点击后应用设置并关闭对话框，Cancel 按钮点击后直接关闭。在主窗口上添加一个"打开设置"按钮，点击后弹出这个对话框。

提示：通过 button(QDialogButtonBox::Ok) 获取 OK 按钮来控制启用状态。Apply 和 Reset 的处理逻辑放在 clicked 信号的槽函数中，通过 standardButton() 判断点击了哪个按钮。Ok 和 Cancel 的关闭逻辑通过 accepted / rejected 信号处理。

## 6. 官方文档参考链接

[Qt 文档 -- QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html) -- 标准按钮盒类

[Qt 文档 -- QDialogButtonBox::StandardButton](https://doc.qt.io/qt-6/qdialogbuttonbox.html#StandardButton-enum) -- 标准按钮枚举

[Qt 文档 -- QDialogButtonBox::ButtonRole](https://doc.qt.io/qt-6/qdialogbuttonbox.html#ButtonRole-enum) -- 按钮角色枚举

[Qt 文档 -- QDialog](https://doc.qt.io/qt-6/qdialog.html) -- 对话框基类

---

到这里，QDialogButtonBox 的核心用法就全部讲完了。StandardButton 枚举提供了一套语义丰富的预定义按钮，accepted / rejected / clicked 三个信号分别处理关闭类和非关闭类按钮的点击事件，button() 方法让你获取按钮实例做动态控制，和 QDialog 组合形成的标准模板可以直接复用到项目中。从现在开始，你写的每一个自定义对话框底部都应该用 QDialogButtonBox 而不是手动排列 QPushButton——这不是偷懒，而是遵循平台一致性。

## 进阶：QDialogButtonBox 进阶


60 篇收尾时留了一句话，按钮盒不会替咱们接线，本篇就顺着这句话把 QDialogButtonBox 本体读完。咱们关心三件事，一排按钮的左右顺序谁说了算，点下去的信号从哪发出来，默认按钮怎么悄悄上位。笔者的读法照旧，把 Qt 6.9.1 的 QDialogButtonBox 源码，也就是 qdialogbuttonbox.cpp，共 1077 行，从头读到尾，再摸到 QtGui 一侧的角色映射表。

引用文件咱们交代清楚。主战场是 qdialogbuttonbox.cpp 与 qdialogbuttonbox.h（src/widgets/widgets），私有结构下探到 qdialogbuttonbox_p.h。标准按钮到角色的映射表不在本文件里，它住在 QtGui 一侧的 QPlatformDialogHelper 源码里，文件名 qplatformdialoghelper.cpp。配套示例是一只设置对话框，Ok 与 Cancel 两只标准按钮加 Help 与 Apply 两只自定义按钮，完整玩法放结语。

### 角色表是按钮盒的户口，标准按钮只是快捷方式

咱们从户口数起。ButtonRole 在 qdialogbuttonbox.h 第 27-41 行，一共十个值。第 28 行有条注释，要求它与 QMessageBox 的同名枚举，以及 QPlatformDialogHelper 的同名枚举，保持同步。每个角色点击后拿到什么信号，咱们整理成表，判定出处是点击分发函数的 switch，qdialogbuttonbox.cpp 第 888-901 行。

| 角色 | 点击后的便利信号 | 语义 |
|------|------|------|
| InvalidRole（-1） | 无 | 查不到角色时的返回值 |
| AcceptRole | accepted | 确认并收下结果 |
| RejectRole | rejected | 拒绝并放弃结果 |
| DestructiveRole | 无，只有 clicked | 破坏性操作，如放弃更改 |
| ActionRole | 无，只有 clicked | 不改变对话框状态的业务动作 |
| HelpRole | helpRequested | 请求帮助 |
| YesRole | accepted | 肯定回答 |
| NoRole | rejected | 否定回答 |
| ResetRole | 无，只有 clicked | 重置表单到初始值 |
| ApplyRole | 无，只有 clicked | 应用当前设置但不关窗 |

标准按钮是角色表的快捷方式。十八个值定义在 qdialogbuttonbox.h 第 43-69 行，每个值落到哪个角色，由 QtGui 一侧的 switch 决定，函数名 QPlatformDialogHelper::buttonRole，出处 qplatformdialoghelper.cpp 第 946-987 行。咱们逐行核对后按角色归堆列出。

| 标准按钮 | 值 | 所属角色 |
|------|------|------|
| Ok | 0x00000400 | AcceptRole |
| Save | 0x00000800 | AcceptRole |
| SaveAll | 0x00001000 | AcceptRole |
| Open | 0x00002000 | AcceptRole |
| Retry | 0x00080000 | AcceptRole |
| Ignore | 0x00100000 | AcceptRole |
| Yes | 0x00004000 | YesRole |
| YesToAll | 0x00008000 | YesRole |
| No | 0x00010000 | NoRole |
| NoToAll | 0x00020000 | NoRole |
| Cancel | 0x00400000 | RejectRole |
| Close | 0x00200000 | RejectRole |
| Abort | 0x00040000 | RejectRole |
| Discard | 0x00800000 | DestructiveRole |
| Help | 0x01000000 | HelpRole |
| Apply | 0x02000000 | ApplyRole |
| Reset | 0x04000000 | ResetRole |
| RestoreDefaults | 0x08000000 | ResetRole |

表里有两处反直觉，咱们停下多看一眼。Retry 与 Ignore 是确认类，和 Ok 同住 AcceptRole，出处 qplatformdialoghelper.cpp 第 949-955 行。Abort 是拒绝类，和 Cancel 同住 RejectRole，出处第 957-960 行。您给错误处理对话框配一只 Retry，用户点下去拿到的是 accepted，不存在专用的重试信号，别在信号列表里找。

标准按钮的文案也不是写死的字符串。createButton 造按钮时，qdialogbuttonbox.cpp 第 306-389 行，文字取自平台主题的 standardButtonText，第 371 行，图标看样式开关 SH_DialogButtonBox_ButtonsHaveIcons，第 373-374 行。连快捷键，都向平台主题要一份 standardButtonShortcut，出处第 384-386 行。所以同一只 Ok 在中文环境跑出来就是中文文案，语言切换事件到来时 retranslateStrings 挨个重取，出处第 427-434 行，触发点在 event 的 LanguageChange 分支，第 1065-1067 行。构造函数有四个，咱们数过，qdialogbuttonbox.h 第 83-87 行，带 StandardButtons 的重载最终都汇到 createStandardButtons，按位从 FirstButton 扫到 LastButton 逐个造，出处 qdialogbuttonbox.cpp 第 417-425 行。

### 顺序是平台说了算，角色只管排队

同一份代码，Ok 在 Windows 上站在 Cancel 左边，到 macOS 上就站到右边，这不是谁的失误。按钮盒初始化布局时，向样式要一个 SH_DialogButtonLayout，initLayout 里，qdialogbuttonbox.cpp 第 141 行。拿到的是五选一，WinLayout、MacLayout、KdeLayout、GnomeLayout、AndroidLayout，枚举在 qdialogbuttonbox.h 第 74-81 行。真正用来排队的角色顺序数组住在 QtGui 一侧，qplatformdialoghelper.cpp 第 50-85 行的 buttonRoleLayouts。咱们把水平方向的两副队列原文摆出来对比。

```cpp
// WinLayout（qplatformdialoghelper.cpp 第 55-58 行，摘录）
{ QPlatformDialogHelper::ResetRole, QPlatformDialogHelper::Stretch, QPlatformDialogHelper::YesRole, QPlatformDialogHelper::AcceptRole,
  QPlatformDialogHelper::AlternateRole, QPlatformDialogHelper::DestructiveRole, QPlatformDialogHelper::NoRole,
  QPlatformDialogHelper::ActionRole, QPlatformDialogHelper::RejectRole, QPlatformDialogHelper::ApplyRole,
  QPlatformDialogHelper::HelpRole, QPlatformDialogHelper::EOL, QPlatformDialogHelper::EOL, QPlatformDialogHelper::EOL },

// KdeLayout（qplatformdialoghelper.cpp 第 68-70 行，摘录）
{ QPlatformDialogHelper::HelpRole, QPlatformDialogHelper::ResetRole, QPlatformDialogHelper::Stretch, QPlatformDialogHelper::YesRole,
  QPlatformDialogHelper::NoRole, QPlatformDialogHelper::ActionRole, QPlatformDialogHelper::AcceptRole, QPlatformDialogHelper::AlternateRole,
  QPlatformDialogHelper::ApplyRole, QPlatformDialogHelper::DestructiveRole, QPlatformDialogHelper::RejectRole, QPlatformDialogHelper::EOL },
```

Win 队列把 Reset 打头，Accept 后面紧跟着 Alternate，Help 压尾。Kde 队列正相反，Help 与 Reset 站最左，中间一道 Stretch 弹簧，后面的角色从 Yes 到 Reject 依次向右排开，完整名单在上面的代码块里。样式提示返回 UnknownLayout 时，兜底逻辑按编译目标选队列，Unix 落 KdeLayout，出处 qplatformdialoghelper.cpp 第 991-1000 行，咱们在 Linux 桌面看到的按钮位置走的就是它。您若拿着 Windows 风格的设计稿验收 Linux 成品，Help 的位置就对不上，代码没写错，队列本来就有两副。

layoutButtons 负责照队列逐格摆按钮，出处 qdialogbuttonbox.cpp 第 187-304 行。咱们摆的过程中有三处细节值得停一下。

AcceptRole 格位只摆头一只，第二只起进 AlternateRole 格，出处第 234-245 行。您把 Ok 与 Save 放进同一个按钮盒，两只都是 AcceptRole，排队时 Ok 进正槽，Save 落在 Alternate 的位置。Win 队列里 Accept 与 Alternate 两格相邻，正是为 Ok 加 Save 的搭配准备的。

AcceptRole 一只都没有时，格位空着直接跳过，出处第 234-236 行的 isEmpty 检查。咱们只配 Help 与 Cancel 时，版面不会留出空位。

MacLayout 还有个变档，咱们接着看。layoutButtons 开头检查 Accept、Reject、Destructive、Yes、No 五类模态角色是否全部缺席，全不在场时队列临时换成第 4 号，也就是 Mac 的 modeless 排法，出处第 195-218 行，tmpPolicy 赋值 4。同一副 Mac 队列还自带间距常量，36 减 8，防止 Discard 这类破坏性按钮贴上邻居，出处第 190、246-271 行。

设计上咱们把角色给对就行，顺序交给平台。真要全平台统一顺序，SH_DialogButtonLayout 是从 style() 取的样式提示，第 141 行，自定义样式重写它就能换队列。笔者没在生产环境验证过，只告诉您机制存在，不敢替您下断言。

### 点击分发：clicked 打头，便利信号按角色补发

点击分发的源码，咱们直接摆出来。函数名 handleButtonClicked，出处 qdialogbuttonbox.cpp 第 872-903 行。

```cpp
// 点击分发（qdialogbuttonbox.cpp 第 880-891 行，摘录）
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

clicked 打头发出，便利信号随后按角色补发。YesRole 与 AcceptRole 一起走 accepted，出处第 888-892 行，NoRole 与 RejectRole 一起走 rejected，第 893-896 行，HelpRole 走 helpRequested，第 897-898 行。switch 的 default 分支什么都不补，出处第 900-901 行。所以 DestructiveRole、ActionRole、ApplyRole、ResetRole 四类按钮点下去只有 clicked 一个信号，您想接住 Apply 就必须连 clicked，再拿 buttonRole 或 standardButton 分辨，看被点的到底是哪一只。

有一段注释咱们别滑过去，第 876-879 行。角色必须在发 clicked 前取好，因为 clicked 的槽里可能把按钮删掉或者挪走角色，等补发便利信号时就查不着了。中间的 QPointer 守卫同理，第 881-885 行，槽里若把按钮盒整个销毁，后面的补发直接取消。

60 篇留下一句判断，说按钮盒不替任何人接线，咱们在这里把证据补齐。按钮盒不会调用 QDialog 的 accept 或 reject，它只发自己的三个便利信号，对话框那头的接线要您自己连。配套示例里点 Ok 能关窗，走的是示例在 clicked 槽的 AcceptRole 分支里自己调用的 accept()，没有按钮盒代劳。想少写代码，您拿 connect 把 accepted 接到 QDialog::accept，两行完事，但接线这步仍归您写。

buttonRole 的实现朴素，第 698-709 行，挨个角色队列扫过去，扫到就返回，藏起来的按钮去 hiddenButtons 备份表里查。咱们接着就讲藏起来是怎么回事。

### addButton 与 removeButton：接手、换队、只摘不删

addButton 有三个重载，各管一摊，出处 qdialogbuttonbox.h 第 93-95 行。文字版 addButton(text, role) 造一只新 QPushButton 归按钮盒所有，指针还给您，图标与提示随您设置，出处 qdialogbuttonbox.cpp 第 790-802 行。指针版 addButton(button, role) 接手现成按钮，进门做一次 removeButton 再重新入队，同一只按钮想换角色不必拆盒重装，出处第 771-781 行。角色值越界时，文字版与指针版都会 qWarning 然后拒收，出处第 774-777、793-796 行。

标准按钮版 addButton(StandardButton) 直通 createButton，出处第 808-813 行，这里没有查重。构造时已带 Ok，再调一次 addButton(Ok)，盒里就有两只文案相同的按钮，都进 AcceptRole 队列，点哪只都发 accepted。您想改 Ok 的文案，正确姿势是拿 button(Ok) 取出现成按钮，再 setText，出处第 849-858 行。button() 取不到时返回 `nullptr`，对没造过的按钮直接 setEnabled 就是空指针崩溃，您判空的一步省不得。传 NoButton 也走 `nullptr` 返回，出处 createButton 第 367-369 行。

removeButton 与 clear 一个只摘不删，一个整排删。removeButton 手动移除，按钮不删，setParent(nullptr) 加断开信号，按钮交还给您自己管，出处第 712、733-750 行。clear 才整排 delete，出处第 644-658 行。还有第三种退出方式是隐藏，构造函数装了一只事件过滤器，第 119-135 行，按钮收到 HideToParent 时退出角色队列，角色记进 hiddenButtons，ShowToParent 时按记录回队，出处第 923-938 行。所以 setVisible(false) 只让按钮离队待命，buttonRole 照样答得出它的角色，出处第 708 行。

### 默认按钮：头一只 AcceptRole 自动上位

类文档写明了规则，qdialogbuttonbox.cpp 第 108-113 行。您没设默认按钮时，按钮盒显示时会把头一只 AcceptRole 按钮设为默认，这么做是为了跨平台保住同一个默认身份。实现在 ensureFirstAcceptIsDefault，出处第 998-1044 行。咱们找到两个触发点，一个是按钮盒自己的 Show 事件，第 1061-1063 行，另一个是藏起来的 AcceptRole 按钮重新显示，出处第 936-938 行。

它动手前还查一遍在场名单。从按钮盒向上找到最近的 QDialog，出处第 1011-1016 行，再遍历整个对话框的 QPushButton，发现已有别的按钮被设了 default，就让位不抢，出处第 1021-1027 行。您想让 Cancel 当默认，您自己动手调它的 setDefault(true)，上位逻辑会让路。设置只有一行。

```cpp
// 头一只 AcceptRole 按钮设为默认（qdialogbuttonbox.cpp 第 1029 行，摘录）
firstAcceptButton->setDefault(true);
```

后面第 1031-1043 行的注释解释了一段焦点公案。对话框里的 QPushButton 默认 autoDefault 为真，焦点一进按钮盒就会被头一只按钮抢走默认身份，源码的对策是连 setFocus 一起安排。咱们读这段注释能带走的是，autoDefault 抢焦点是真的，遇到焦点莫名跳到按钮上的现象，到这里找答案。排版收尾还有一条链子，layoutButtons 按版面顺序挨个 setTabOrder，并把默认按钮设为按钮盒的焦点代理，出处第 285-299 行。

### 方向、居中与换装

setOrientation 传同方向直接返回，换方向才 resetLayout 重建布局对象，QHBoxLayout 与 QVBoxLayout 就地互换，出处第 629-637 行，initLayout 第 142-150 行。垂直按钮盒咱们平时少用，向导侧栏这类场景才出场，排队逻辑不变，数组换垂直那副，qplatformdialoghelper.cpp 第 88 行起。

居中开关咱们翻过来看。centerButtons 默认 false，构造函数里 center(false)，第 118 行，文档第 949-952 行说消息框才常居中。开了之后版面首尾各加一道 stretch，出处第 220-221、302-303 行，setCenterButtons 值没变不动作，变了就重排，出处第 957-964 行。

setStandardButtons 是推倒重来，旧的整排销毁，新的从头造，出处第 823-832 行。运行时换按钮组前，您手里存的旧 button(Ok) 指针全部作废，要重新取。样式变化走 changeEvent 的 StyleChange 分支，新样式传播给每只标准按钮并重排，出处第 973-991 行。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html) -- 按钮盒类，StandardButton 与 ButtonRole 的定义处

[Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html) -- accept 与 reject，60 篇的主战场

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- SH_DialogButtonLayout 等样式提示的查询入口

[Qt 文档 · QMessageBox](https://doc.qt.io/qt-6/qmessagebox.html) -- 消息框类，下一站的主角

---

对话框三件套还差消息框，下一站 [3.62 QMessageBox 进阶](62-qmessagebox)。它家的自定义按钮用的还是这套 ButtonRole，qdialogbuttonbox.h 第 28 行的同步注释就是两边关系的凭证，那边咱们看消息框把这套角色用出什么花样。

想动手的您把示例跑起来，examples/advanced/03-qtwidgets/61-qdialogbuttonbox-advanced/，可执行文件 61-qdialogbuttonbox-advanced。点 Help 弹一只说明框，对话框不关，点 Apply 底部状态行变蓝提示 Applied，窗也不关，点 Ok 状态行变绿随即关窗。再做两个实验。把 settings_dialog.cpp 里 `addButton(tr("&Help"), HelpRole)` 的角色改成 ActionRole 重编，按钮位置基本不动，Windows 队列下也只是从最右挪进中段，点它说明框不弹了，状态行提示 Unknown button role，因为示例的 switch 里，ActionRole 落进了 default 分支。再把 connect clicked 那句注释掉重编，四只按钮点下去全无反应，便利信号之外没有别的通道，接线要您自己动手。

完成标准照旧。Retry 按钮点下去发哪个信号，您答得出。DestructiveRole 点下去有没有便利信号，您说得出没有。removeButton 与 clear 对按钮分别做了什么，您分得清。头一只 AcceptRole 按钮凭什么当默认，您讲得明。
