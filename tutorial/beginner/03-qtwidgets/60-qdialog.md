---
title: "QDialog：自定义对话框"
description: "任何桌面应用都离不开对话框。当用户点击\"新建\"时弹出一个配置窗口让用户填写项目名称和路径，当用户点击\"设置\"时弹出一个面板让用户调整各项参数，当操作需要二次确认时弹出一个窗口问用户\"确定要删除吗\"——这些弹出来的独立窗口就是对话框。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QDialog：自定义对话框


## 1. 前言 / 对话框是桌面应用交互的基本单元

任何桌面应用都离不开对话框。当用户点击"新建"时弹出一个配置窗口让用户填写项目名称和路径，当用户点击"设置"时弹出一个面板让用户调整各项参数，当操作需要二次确认时弹出一个窗口问用户"确定要删除吗"——这些弹出来的独立窗口就是对话框。它们和 QMainWindow 的区别在于：对话框是临时的、有明确目标的、用完即关的交互单元，而主窗口是持久的、承载核心工作流的容器。

Qt 中所有对话框的基类是 QDialog。它继承自 QWidget，在窗口系统层面就是一个独立的顶层窗口，但 QDialog 在此基础上封装了一套专门服务于"对话式交互"的机制：模态阻塞、返回值约定、接受/拒绝语义。理解了这套机制，你就掌握了所有 Qt 弹窗交互的基础——因为 QMessageBox、QInputDialog、QFileDialog 这些常用对话框全部继承自 QDialog。

今天我们从四个方面展开。先看模态 exec 与非模态 show 的区别和各自的适用场景，然后研究 accept / reject / done 的返回值约定以及如何从对话框中把用户输入的数据带出来，接着讨论 setModal 和 setWindowModality 在控制模态范围上的差异。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QDialog 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QDialog、QLabel、QLineEdit、QSpinBox、QComboBox、QPushButton、QVBoxLayout、QFormLayout、QDialogButtonBox 和 QApplication。

## 3. 核心概念讲解

### 3.1 模态 exec vs 非模态 show

QDialog 有两种展示方式，分别对应两种截然不同的交互模式。调用 exec() 会打开一个模态对话框——所谓"模态"，就是这个对话框打开后，它会阻塞调用 exec() 的那行代码，用户无法操作同一应用中的其他窗口，直到对话框被关闭。exec() 的返回值是 int 类型，告诉你用户是点了"确定"还是"取消"。这适用于那些"必须先回答我才能继续"的场景——比如保存文件时弹出的"是否保存更改？"，用户必须做出选择才能继续后续流程。

```cpp
auto *dialog = new QDialog(this);
// ... 配置对话框的布局和控件 ...

int result = dialog->exec();
if (result == QDialog::Accepted) {
    // 用户点击了"确定"
} else {
    // 用户点击了"取消"或关闭了窗口
}
```

调用 show() 则会打开一个非模态对话框。show() 立刻返回，不会阻塞调用者，用户可以同时操作主窗口和对话框。这适用于那些"辅助工具窗口"的场景——比如查找/替换对话框，用户可能一边在编辑器里改代码一边在查找对话框里输入搜索词，两边来回切换。

```cpp
auto *dialog = new QDialog(this);
// ... 配置对话框 ...

dialog->show();
// show() 立刻返回，主窗口继续响应
// 对话框和主窗口可以同时操作
```

这两种模式的选择逻辑其实很直觉：如果用户的回答是后续操作的必要前提（比如"你确定要删除这个文件吗？"），用模态；如果对话框只是一个辅助工具（比如"查找"面板、"属性"面板），用非模态。大多数情况下我们用模态对话框，因为大多数弹窗交互的本质就是"问一个问题，等用户回答，然后根据回答决定下一步"。

这里有一个常见的误解需要澄清：exec() 的"阻塞"并不是忙等待。exec() 内部会启动一个局部的 QEventLoop——也就是说，对话框自己的事件循环仍然在跑，对话框内部的所有交互（点击按钮、输入文字、调整大小）都正常工作，只是同一个应用中其他窗口的事件被过滤掉了（对于 ApplicationModal 而言）。所以不要担心 exec() 会冻结 UI。

另外一个需要留意的细节是 exec() 和 show() 在对话框生命周期管理上的差异。exec() 返回后对话框仍然是存在的（只是被隐藏了），你可以继续从对话框中读取数据，也可以再次调用 exec() 让它重新弹出。show() 则是"弹出就不管了"，你需要自己处理对话框的关闭和销毁——通常的做法是给对话框设置 WA_DeleteOnClose 属性，让它在关闭时自动 delete。

```cpp
// 模态：exec() 返回后手动 delete
auto *dialog = new QDialog(this);
int result = dialog->exec();
// 读取数据...
dialog->deleteLater();

// 非模态：设置自动删除
auto *dialog = new QDialog(this);
dialog->setAttribute(Qt::WA_DeleteOnClose);
dialog->show();
// show() 后不要再用 dialog 指针——它可能在任何时候被 delete
```

如果你在 exec() 和 show() 之间犹豫不决，问自己一个问题：用户对这个对话框的操作结果是下一步操作的必要输入吗？如果是，exec()；如果不是，show()。这个判断标准在绝大多数场景下都适用。

### 3.2 accept / reject / done 的返回值约定

QDialog 的关闭方式不是简单的"关闭窗口"，而是有一套语义化的返回值机制。当你调用 accept() 时，对话框以"接受"状态关闭，exec() 返回 QDialog::Accepted（值为 1）。当你调用 reject() 时，对话框以"拒绝"状态关闭，exec() 返回 QDialog::Rejected（值为 0）。用户点击窗口标题栏的关闭按钮（X）时，QDialog 默认调用 reject()，所以 exec() 会返回 Rejected。

```cpp
class LoginDialog : public QDialog
{
    Q_OBJECT
public:
    explicit LoginDialog(QWidget *parent = nullptr)
        : QDialog(parent)
    {
        auto *layout = new QVBoxLayout(this);
        // ... 添加用户名、密码输入框 ...

        auto *okBtn = new QPushButton("登录");
        auto *cancelBtn = new QPushButton("取消");

        connect(okBtn, &QPushButton::clicked,
                this, &QDialog::accept);
        connect(cancelBtn, &QPushButton::clicked,
                this, &QDialog::reject);

        // ... 把按钮加入布局 ...
    }
};

// 使用
LoginDialog dlg(this);
if (dlg.exec() == QDialog::Accepted) {
    // 用户点击了"登录"
} else {
    // 用户点击了"取消"或关闭了窗口
}
```

accept() 和 reject() 都会关闭对话框并让 exec() 返回，但它们的语义不同。accept() 表示"用户确认了对话框中的操作"——可以理解为"OK"、"确定"、"保存"、"是"。reject() 表示"用户取消了对话框中的操作"——可以理解为"Cancel"、"取消"、"否"、"关闭"。

如果你需要更细粒度的返回值——比如对话框有多个按钮，每个按钮对应不同的操作——可以使用 done(int result)。done() 接受一个 int 参数，它会关闭对话框并让 exec() 返回这个值。你可以自定义返回值常量来区分不同的退出路径。

```cpp
class ExportDialog : public QDialog
{
    Q_OBJECT
public:
    enum Result {
        kExportPdf = 10,
        kExportHtml = 11,
        kExportMarkdown = 12
    };

    explicit ExportDialog(QWidget *parent = nullptr)
        : QDialog(parent)
    {
        // ...
        auto *pdfBtn = new QPushButton("导出 PDF");
        auto *htmlBtn = new QPushButton("导出 HTML");
        auto *mdBtn = new QPushButton("导出 Markdown");
        auto *cancelBtn = new QPushButton("取消");

        connect(pdfBtn, &QPushButton::clicked,
                this, [this]() { done(kExportPdf); });
        connect(htmlBtn, &QPushButton::clicked,
                this, [this]() { done(kExportHtml); });
        connect(mdBtn, &QPushButton::clicked,
                this, [this]() { done(kExportMarkdown); });
        connect(cancelBtn, &QPushButton::clicked,
                this, &QDialog::reject);
    }
};

// 使用
ExportDialog dlg(this);
int result = dlg.exec();
switch (result) {
    case ExportDialog::kExportPdf:
        exportAsPdf(); break;
    case ExportDialog::kExportHtml:
        exportAsHtml(); break;
    case ExportDialog::kExportMarkdown:
        exportAsMarkdown(); break;
    default:
        break;  // 用户取消
}
```

done() 比 accept() / reject() 更灵活，但也会增加复杂度。如果你的对话框只有"确定"和"取消"两个出口，用 accept() / reject() 就够了。只有在确实需要区分多种退出路径时才引入自定义的 done() 返回值——不要为了"灵活性"而过度设计。

还有一个重要的细节：accept() 实际上就是 done(Accepted)，reject() 实际上就是 done(Rejected)。它们是 done() 的语义化封装。所以你也可以统一用 done() 来处理所有关闭逻辑，用 Accepted / Rejected 以及自定义值来区分不同的退出路径。

### 3.3 从对话框返回用户输入数据

模态对话框最典型的用法是：弹出来让用户填一些信息，用户点"确定"后，调用者把用户填写的信息取出来继续处理。这个"从对话框中取出数据"的模式在 Qt 中有几种实现方式，我们逐一来看。

最直接的做法是在对话框类中暴露 getter 方法。对话框的控件作为私有成员，通过 const getter 方法让外部读取用户输入的值。这种方式的好处是简单、类型安全，调用者不需要知道对话框内部用了什么控件。

```cpp
class UserConfigDialog : public QDialog
{
    Q_OBJECT
public:
    explicit UserConfigDialog(QWidget *parent = nullptr);

    /// @brief 获取用户名
    QString username() const { return m_nameEdit->text(); }

    /// @brief 获取年龄
    int age() const { return m_ageSpin->value(); }

    /// @brief 获取角色
    QString role() const { return m_roleCombo->currentText(); }

private:
    QLineEdit *m_nameEdit = nullptr;
    QSpinBox *m_ageSpin = nullptr;
    QComboBox *m_roleCombo = nullptr;
};

// 调用方
UserConfigDialog dlg(this);
if (dlg.exec() == QDialog::Accepted) {
    QString name = dlg.username();
    int age = dlg.age();
    QString role = dlg.role();
    qDebug() << "用户配置:" << name << age << role;
}
```

注意一个关键点：getter 方法必须在对话框关闭之后调用。exec() 返回后对话框只是被隐藏了，控件和数据都还在，所以你可以安全地读取。但如果你用了 WA_DeleteOnClose 或者手动 deleteLater() 了对话框，那在 delete 之后就不能再访问了。所以标准的流程是：先 exec()，然后读取数据，最后再 delete。

有些开发者会在对话框关闭前把数据保存到一个独立的结构体中，而不是依赖控件的生命周期。这种方式更安全，因为它解耦了数据存储和 UI 控件。

```cpp
struct UserInfo {
    QString username;
    int age;
    QString role;
};

class UserConfigDialog : public QDialog
{
    Q_OBJECT
public:
    explicit UserConfigDialog(QWidget *parent = nullptr);

    /// @brief 获取用户填写的信息（在 exec() 返回后调用）
    UserInfo userInfo() const { return m_info; }

private slots:
    void onAccepted()
    {
        m_info.username = m_nameEdit->text();
        m_info.age = m_ageSpin->value();
        m_info.role = m_roleCombo->currentText();
    }

private:
    QLineEdit *m_nameEdit = nullptr;
    QSpinBox *m_ageSpin = nullptr;
    QComboBox *m_roleCombo = nullptr;
    UserInfo m_info;
};

// 在构造函数中连接
UserConfigDialog::UserConfigDialog(QWidget *parent)
    : QDialog(parent)
{
    // ... 创建控件和布局 ...
    connect(this, &QDialog::accepted,
            this, &UserConfigDialog::onAccepted);
}
```

这种"在 accepted 信号中保存数据到结构体"的模式在复杂对话框中更有优势。它保证了即使对话框被提前 delete，你仍然有数据可用。而且在 onAccepted 中你可以做数据校验——如果校验失败，你可以阻止对话框关闭。

如果你想在 accept() 之前做校验，可以重写 accept() 虚函数。在这个重写版本中，先检查输入是否合法，合法才调用 QDialog::accept()，不合法就停留着让用户继续修改。

```cpp
void UserConfigDialog::accept()
{
    if (m_nameEdit->text().isEmpty()) {
        m_nameEdit->setFocus();
        // 可以给用户一个提示
        return;
    }
    if (m_ageSpin->value() < 18) {
        m_ageSpin->setFocus();
        return;
    }
    // 校验通过，保存数据并关闭
    m_info.username = m_nameEdit->text();
    m_info.age = m_ageSpin->value();
    m_info.role = m_roleCombo->currentText();
    QDialog::accept();
}
```

这几乎是自定义对话框的标准范式：在 accept() 中做校验，校验通过才真正关闭对话框。用户看到的效果就是——输入不合法时点"确定"没反应，必须修正后才能提交。这种做法比弹出另一个 QMessageBox 来告知"输入有误"要优雅得多，因为用户不需要在两个窗口之间来回切换。

### 3.4 setModal vs setWindowModality

前面我们说的"模态"和"非模态"是通过 exec() 和 show() 来区分的。但实际上 Qt 提供了更精细的模态控制——通过 setWindowModality 和 setModal 两个方法。

setModal(bool modal) 是一个简化的接口。如果设为 true，对话框会变成模态的——即使你是用 show() 打开的。这看起来有点奇怪：show() 本来是非模态的，但 setModal(true) 可以让它变成模态的？是的。区别在于，用 exec() 打开的模态对话框是同步的——exec() 会阻塞直到对话框关闭；而用 show() + setModal(true) 打开的模态对话框是异步的——show() 立刻返回，但用户仍然无法操作其他窗口。后者在你不想阻塞调用流程但又要阻止用户操作其他窗口时有意义。

```cpp
// 方式一：exec() 模态（同步）
dialog->exec();  // 阻塞在这里

// 方式二：show() + setModal(true) 模态（异步）
dialog->setModal(true);
dialog->show();  // 立刻返回，但用户无法操作其他窗口
// 需要通过信号来获取对话框的关闭结果
connect(dialog, &QDialog::finished,
        this, [](int result) {
    // result 就是 exec() 会返回的那个值
});
```

setWindowModality(Qt::WindowModality mode) 提供了三种级别的模态控制。Qt::NonModal 表示非模态，用户可以自由操作所有窗口，这是默认值。Qt::WindowModal 表示窗口级模态，对话框会阻塞它的父窗口以及父窗口的所有兄弟窗口，但不会影响其他独立的顶层窗口。Qt::ApplicationModal 表示应用级模态，对话框会阻塞整个应用中的所有窗口——用户除了操作这个对话框之外什么也做不了。

```cpp
// 应用级模态：用户只能操作这个对话框
dialog->setWindowModality(Qt::ApplicationModal);

// 窗口级模态：用户无法操作父窗口，但可以操作其他独立窗口
dialog->setWindowModality(Qt::WindowModal);
```

窗口级模态在多窗口应用中很有用。想象你有一个主窗口和一个独立的数据监控窗口，主窗口弹出了一个"导出配置"对话框。如果对话框是 ApplicationModal，用户无法操作监控窗口——这不合理，因为导出配置和监控是两个无关的任务。这时用 WindowModal，对话框只阻塞主窗口，监控窗口仍然可以正常交互。

实际开发中的选择建议是：大多数情况下用 exec() 就够了，它的 ApplicationModal 行为是用户预期的弹窗行为。只有在多窗口架构中需要精细控制模态范围时，才考虑 setWindowModality。而 setModal(true) + show() 这种方式比较少用——它介于 exec() 的同步模态和 show() 的非模态之间，容易让人困惑，建议只在确实需要异步模态的场景下使用。

还有一个相关的设置是 setParent。如果你在创建 QDialog 时传入了 parent，那么对话框默认会在 parent 所在的窗口上方居中显示（取决于窗口管理器的行为）。如果你没有设置 parent，对话框就是一个完全独立的窗口，用户可以自由移动它。通常的做法是传入 parent，这样对话框在视觉上和逻辑上都与父窗口关联。

## 4. 踩坑预防

第一个坑是在 exec() 内部再次调用 exec()。这是允许的——Qt 支持嵌套的事件循环。比如对话框 A 的按钮槽函数中弹出对话框 B，B 的 exec() 会在 A 的 exec() 内部启动一个新的局部事件循环。但嵌套 exec() 会让代码的执行流变得难以追踪，调试时经常一头雾水。如果你发现自己嵌套了三层以上的 exec()，应该考虑重构交互流程。

第二个坑是在非模态对话框中使用 deleteLater() 的时机。如果你在对话框的按钮槽函数中调用 deleteLater()，然后又访问了对话框的成员——这是未定义行为，因为 deleteLater() 可能在当前事件循环迭代结束后就执行析构。安全的做法是在 finished 信号中调用 deleteLater()，并且之后不再访问对话框的任何成员。

第三个坑是 accept() 和 close() 的区别。close() 只是关闭窗口（隐藏窗口），但不会设置返回值——exec() 仍然会返回，但返回值取决于 close 事件的处理。QDialog 的默认 closeEvent 会调用 reject()，所以 close() 通常等价于 reject()。但如果你重写了 closeEvent 并且没有调用 reject() 或者 accept()，exec() 可能永远不会返回。所以除非你确实需要自定义关闭行为，否则不要重写 closeEvent，直接用 accept() / reject() 来关闭对话框。

第四个坑是 exec() 和 WA_DeleteOnClose 的组合。如果你同时使用了 exec() 和 WA_DeleteOnClose，对话框在关闭时会被 delete，但 exec() 还会尝试访问对话框的数据来返回结果。这会导致未定义行为。exec() 和 WA_DeleteOnClose 是互斥的——用 exec() 就不要设 WA_DeleteOnClose，用 show() 时才需要设。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，主窗口上有一个"新建用户"按钮。点击按钮弹出一个模态对话框 UserConfigDialog，对话框中包含三个输入控件：用户名（QLineEdit）、年龄（QSpinBox，范围 0-150，默认值 25）、角色（QComboBox，选项为"管理员"、"编辑者"、"观察者"）。对话框底部有"确定"和"取消"两个按钮，点击"确定"时校验用户名不为空且年龄不小于 18，校验失败则不关闭对话框并将焦点移到出错的控件。校验通过后 accept() 关闭对话框，主窗口从对话框中读取用户填写的信息并显示在 QTextEdit 中。点击"取消"则 reject() 关闭，主窗口不做任何操作。

同时实现一个"查找"按钮，点击后弹出一个非模态的 FindDialog，包含一个 QLineEdit 输入搜索关键字和一个 QTextEdit 显示搜索结果（模拟即可）。FindDialog 设置 WA_DeleteOnClose，通过 finished 信号监听关闭事件。

提示：UserConfigDialog 使用 exec() 模态方式打开，重写 accept() 做校验。FindDialog 使用 show() 非模态方式打开，注意生命周期管理。

## 6. 官方文档参考链接

[Qt 文档 -- QDialog](https://doc.qt.io/qt-6/qdialog.html) -- 对话框基类

[Qt 文档 -- QDialog::exec](https://doc.qt.io/qt-6/qdialog.html#exec) -- 模态显示方法

[Qt 文档 -- Qt::WindowModality](https://doc.qt.io/qt-6/qt.html#WindowModality-enum) -- 窗口模态枚举

[Qt 文档 -- Dialog Examples](https://doc.qt.io/qt-6/examples-dialogs.html) -- 对话框示例集

---

到这里，QDialog 的核心用法就全部讲完了。exec() 和 show() 分别对应模态和非模态两种交互模式，accept() / reject() / done() 提供了语义化的返回值约定，getter 方法和 accepted 信号是从对话框中取出用户数据的标准手段，setWindowModality 在多窗口架构中提供精细的模态控制。掌握了这些，后续的 QMessageBox、QFileDialog、QInputDialog 等内置对话框的行为对你来说就是透明的——它们全部建立在这套机制之上。

## 进阶：QDialog 进阶


59 篇收队时咱们约好，从常驻窗口转入对话框，exec 的模态循环与三种模态粒度在这边等咱们。本篇兑现这句话。笔者把 Qt 6.9.1 的 QDialog 源码（qdialog.cpp）从头读到尾，exec 的嵌套事件循环、模态三档、open() 的异步路线、三个结果信号的发放次序，全在 qdialog.cpp 一份文件里有据可查。中间还要纠正一个流传很广的说法，那个得到按钮盒那边对证。

主战场是 qdialog.cpp 与 qdialog.h（src/widgets/dialogs），私有结构下探到 qdialog_p.h，咱们引用文件交代清楚。模态属性的本体在 QWidget 一侧，咱们要借 QWidget 源码（qwidget.cpp）的两段代码作证。配套示例是 examples/advanced/03-qtwidgets/60-qdialog-advanced/ 的一只双按钮演示窗，完整玩法放结语。

### exec：代码停在原地，事件照常分发

入门篇咱们写过那样的代码，new 一只对话框，exec 等返回值，按返回值分流。它到底停在哪。咱们去读 Qt 6.9.1 的 QDialog 源码（qdialog.cpp 第 549-589 行）。进门头一件事是查递归，同一只对话框 exec 两次，收到的是 qWarning 加 -1（第 553-556 行）。随后两行有点意外，exec 把 WA_DeleteOnClose 临时摘掉了（第 558-559 行），循环结束后再由它自己补 delete（第 586-587 行），删除时机收归 exec 一手管。

咱们接着看，模态与结果码的准备各一句（第 563-565 行），show（第 567 行），然后是本篇的主角：

```cpp
// exec 的本体：栈上一只 QEventLoop（qdialog.cpp 第 573-575 行，摘录）
QEventLoop eventLoop;
d->eventLoop = &eventLoop;
(void) eventLoop.exec(QEventLoop::DialogExec);
```

栈上的局部循环。您的代码停在 eventLoop.exec 那一行等它返回，可 QApplication 的主循环没有停，它只是被叠了一层。定时器超时、网络回复、排在队列里的删除事件，都在这一层里照常分发。这正是类文档第 539-544 行劝咱们少用 exec 的理由，原文把 “deleting the dialog's parent while the dialog is open via exec()” 写成事故例子，对话框还开着，父窗口已经没了。

循环怎么退出。QDialogPrivate::setVisible 在对话框藏起来的分支里调 eventLoop->exit()（第 839-842 行），所以任何让对话框 hide 的路径都能放行 exec。返回值 rescode 在私有类构造时是 0（qdialog_p.h 第 49 行），DialogCode 枚举 Rejected 打头（qdialog.h 第 30 行），没走到 accept 的关闭一律算拒收。用户按 Esc 是一条，keyPressEvent 里 QKeySequence::Cancel 一命中，就调 reject（第 696-698 行）。点标题栏关闭钮是另一条，closeEvent 在可见状态下调 reject，拒完还可见就 ignore 掉关闭事件（第 733-737 行）。Enter 键另有一路，它去找可见的 default 按钮，替您 click 一下（第 703-714 行）。

您若拿 exec 写主流程，得清楚这一层循环里谁都能插队。exec 自己有 QPointer guard 兜底（第 569、577-578 行，对象没了直接返回 Rejected），业务对象可没这层保险，等待 exec 返回的调用方握着裸指针，就赌上运气了。文档把它列成劝退语，咱们没有理由不当真。

### 三种模态粒度：谁被冻结，谁还活着

咱们把枚举数一遍，qnamespace.h 第 1556-1560 行，NonModal、WindowModal、ApplicationModal 三档，冻结范围递进。NonModal 谁都不冻，WindowModal 冻父窗口链，ApplicationModal 冻整个应用的窗口。类文档第 226-230 行讲窗口级模态，只挡住对话框一系的父窗口，其余顶层窗口照常用，工具面板要保持可用的多窗口应用，选这一档。

有种说法是 exec 内部调了 setWindowModality(Qt::ApplicationModal)，源码里没有这一句。exec 置的是 WA_ShowModal 属性（qdialog.cpp 第 563-564 行），属性的本体处理在 QWidget 源码（qwidget.cpp 第 11462-11476 行），置位时若 windowModality 还没被显式设过，属性分支自动把它提为 ApplicationModal。“exec 默认冻结全应用”这话对，机制却绕了一道，咱们报出处要报准。

setModal(true) 是同一条通道的便捷写法（qdialog.cpp 第 1010-1013 行，一行 setAttribute），文档注明它等价于把 windowModality 设为 ApplicationModal（第 996-1008 行），而且 exec 不看 modal 属性，进门一律按模态弹（第 1004-1005 行）。您手动 setWindowModality(Qt::WindowModal) 再 show()，得到窗口级模态加非阻塞，主窗口冻着，代码继续跑。open() 内部走的就是这一档，下一节咱们看它怎么走。

### open()：借来的窗口模态，收场还回去

open() 的实现在 qdialog.cpp 第 509-526 行，咱们逐行看。当前模态不是 WindowModal 时，记下旧值（第 515-516 行），随后 setWindowModality(Qt::WindowModal)，顺手把 WA_SetWindowModality 摘掉（第 517-518 行），装作模态生来如此。然后 setResult(0) 清结果码（第 524 行），show() 完就返回（第 525 行），全程不起事件循环。

借的模态要还。对话框收场时 QDialogPrivate::close 调 resetModalitySetByOpen（第 149 行），实现（第 458-471 行）里只要您事后没自己动过模态，旧值原样恢复。exec 进门也调一次它（第 561 行），免得上一场 open() 借的模态串场。借了要还的设计平时感知不到，您排查“对话框关了别的窗口还冻着”一类现象时，它是必经的检查点。

结果不再从返回值拿，从信号拿。`open(QObject *receiver, const char *member)` 这个一次性回调重载，6.9 的 qdialog.h 里已经没有了，槽清单（第 51-56 行）仅剩无参 open，Qt 5 迁移过来的代码见着它，换成 connect 加 lambda 是正路。另有一句警告咱们要带上，qdialog.cpp 类文档第 249-251 行写着，open() 或 show() 弹的模态对话框别建在栈上，控制权立刻回到调用方，栈帧一散对话框就成了悬空对象。

### accept、reject、done：三个信号的老家

咱们看三个信号，accepted、rejected、finished(int)，声明在 qdialog.h 第 46-49 行，发放现场全在 done()。done(int r)（qdialog.cpp 第 608-626 行）开头走 QDialogPrivate::close，把 r 写进 rescode（第 122 行 setResult）并隐藏对话框，随后按 dialogCode() 分流（qdialog_p.h 第 93 行，它就是 rescode 的内联读法），Accepted 发 accepted，Rejected 发 rejected（第 618-622 行），收尾的是 finished(r)，带着原始参数（第 624-625 行）。您要是 done(3) 传自定义码，accepted 与 rejected 都不出声，只有 finished 应答。

咱们再看 accept() 与 reject()，它们只是 done(Accepted) 与 done(Rejected) 的一行转发（第 634-648 行），而且五个槽在头文件里全是 virtual（qdialog.h 第 51-56 行），类文档（qdialog.cpp 第 314-318 行）也写明，可以重写 accept、reject、done 改关闭行为。想在关门前做校验，重写 accept() 是一条路，Enter 键、代码调用、按钮点击最终都汇到这里，一处拦住全部。另有一条信号细节值得记，hide() 或 setVisible(false) 不发任何信号，三个信号的文档各自注明了（第 1074-1085 行起），信号只认 done 家族的关闭。

关闭时的删除也讲究顺序。WA_DeleteOnClose 的 delete 走 deleteLater，出处 qwidget.cpp 第 8594-8600 行，排进事件循环稍后执行，所以 accepted 槽跑的时候对话框对象还活着，取数据来得及。但排队终究要执行，您在槽里再开一只模态对话框或再跑一轮事件处理，删除就可能插进来。要跨过这段时间用数据，把数据拷出来，别攥对话框指针。

### 按钮盒不会替您接线

有种流传的说法是，QDialogButtonBox 放进 QDialog，AcceptRole 的按钮点了自动调 accept()，不用 connect。笔者翻过 QDialogButtonBox 的源码，文件是 qdialogbuttonbox.cpp，没有那层自动接线。点击的路径在 handleButtonClicked（第 872-904 行），头一个发的是 clicked(button)（第 883 行），随后按按钮角色分流，AcceptRole 与 YesRole 发 accepted（第 891 行），RejectRole 与 NoRole 发 rejected（第 895 行），HelpRole 发 helpRequested（第 898 行）。到这一步，信号还停在按钮盒自己身上。

那 QDialog 那头谁接。Qt 自家对话框全是手动连的，QFontDialog 与 QInputDialog 都写了 connect(buttonBox, &QDialogButtonBox::accepted, q, &QDialog::accept)，出处分别在 qfontdialog.cpp 第 283 行与 qinputdialog.cpp 第 216 行，QMessageBox 则走 clicked 逐钮分发，出处 qmessagebox.cpp 第 274 行。按钮盒的 show 事件里确实有事发生，但那是 ensureFirstAcceptIsDefault，出处 qdialogbuttonbox.cpp 第 1061-1062 行，实现在第 998-1043 行，把第一只 AcceptRole 按钮设为默认钮，与 accept 调用无关。所以您写自己的对话框，connect(buttons, &QDialogButtonBox::accepted, dlg, &QDialog::accept) 这一行得自己敲，忘了它，按钮点了对话框纹丝不动。按钮角色的整套系统，61 篇展开。

### 示例：同一只对话框，两条取结果的路径

示例咱们走一遍（examples/advanced/03-qtwidgets/60-qdialog-advanced/，主窗口两只按钮加一块日志区）。阻塞的一路（main_window.cpp 第 57-77 行）里对话框是栈对象（第 63 行），exec 返回（第 64 行）后还要读 name() 与 email()（第 68-69 行），栈对象此刻还活着，取数安全，这是 exec 顺手的地方。非阻塞的一路（第 79-112 行）换成 new（第 88 行）配 WA_DeleteOnClose（第 89 行），accepted 的 lambda 用 QPointer 捕获（第 94 行），槽里判了空再取数（第 96-103 行），最后 show() 立即返回（第 111 行）。

咱们再看校验，它长在按钮转发上。UserInputDialog 把 OK 钮连到 validateAndAccept，出处 user_input_dialog.cpp 第 74-75 行，两栏输入有一栏空着就原样 return，对话框不关（第 83-88 行），两栏都有内容 accept 才被调到（第 90 行）。示例没有重写 accept()，靠的是按钮转发，与前面重写 accept() 的路线互为印证，两条都拦得住空输入。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html) -- 对话框基类，exec、open、done 与模态行为的定义处

[Qt 文档 · QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html) -- 按钮盒类，ButtonRole 与 accepted、rejected 信号的出处

[Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html) -- setWindowModality 与 WA_DeleteOnClose 的属性文档

[Qt 文档 · QEventLoop](https://doc.qt.io/qt-6/qeventloop.html) -- 事件循环类，exec 嵌套的本体

---

主窗口一家讲完，对话框这边刚开门。下一站 [3.61 QDialogButtonBox 进阶](61-qdialogbuttonbox)，按钮角色的跨平台布局差异、自定义按钮的角色分配都在那边，本篇“按钮盒不会替您接线”的判断，到 61 篇还能看到更多手动接线的现成范本。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/60-qdialog-advanced/，可执行文件 60-qdialog-advanced）。点 Open Non-Blocking (show)，对话框开着时主窗口按钮照样点得动，日志区持续追加，谁都没被冻结，这就是 NonModal 配 show() 的现场。再点 Open Blocking (exec)，对话框关掉之前您点主窗口任何地方都没反应，日志停在打开那一行，您的代码停在 exec 那一行等返回。两栏空着点 OK，对话框不动，填一栏还是不动，两栏都填了才收下。按 Esc 与点关闭钮走同一条 reject 路，日志都记 Rejected。

完成标准照旧。exec 停的是谁的代码、不停的是谁，您说得出。WindowModal 与 ApplicationModal 冻结范围差在哪，您讲得明。open() 借的模态什么时候还，您答得上。按钮盒的 accept 要不要自己连，您手里现在有源码出处了。
