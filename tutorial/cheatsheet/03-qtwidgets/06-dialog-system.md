---
title: "QDialog 与 QDialogButtonBox 速查"
description: "对话框怎么创建、怎么接按钮盒的信号、三种显示方式怎么挑、怎么收数据，咱们按用法逐个讲。"
classes:
  - QDialog
  - QDialogButtonBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QDialog 与 QDialogButtonBox 速查

QDialog 是带结果码的窗口，您用 `exec()` 把它弹出来，等一个 Accepted 或者 Rejected 的码回来。本页按用法把创建、连接按钮盒、显示方式和收数据的 API 讲一遍，行为背后的机制都放在手册页里了，您在这页只管怎么写。

## 创建，加一个按钮盒

对话框的布局咱们照普通窗口搭，底部放上咱们的 QDialogButtonBox，把它的两个信号连到 accept 和 reject：

```cpp
#include <QDialog>
#include <QDialogButtonBox>
#include <QFormLayout>
#include <QLineEdit>

class LoginDialog : public QDialog {
    Q_OBJECT
public:
    explicit LoginDialog(QWidget *parent = nullptr) : QDialog(parent) {
        auto *form = new QFormLayout(this);
        m_user = new QLineEdit;
        form->addRow("用户名", m_user);
        auto *box = new QDialogButtonBox(
            QDialogButtonBox::Ok | QDialogButtonBox::Cancel, this);
        form->addRow(box);
        connect(box, &QDialogButtonBox::accepted, this, &QDialog::accept);
        connect(box, &QDialogButtonBox::rejected, this, &QDialog::reject);
    }
    QString userName() const { return m_user->text(); }
private:
    QLineEdit *m_user = nullptr;
};
```

按钮盒上连的这两句您是必须写的，盒子自己只管发信号的事，关窗的活要您接上 accept 和 reject 之后它才会动。

## exec，等一个结果码

```cpp
LoginDialog dlg(this);
if (dlg.exec() == QDialog::Accepted) {
    use(dlg.userName());   // 返回的这一行当场拿数据
} else {
    // 用户取消或者按了 Esc，什么都不做
}
```

`exec()` 停在您的那一行直到对话框关闭，返回值就是结果码了。对话框开着期间主窗口收不到您的鼠标和键盘，这是应用级模态的效果。您设了 `WA_DeleteOnClose` 的话对话框会在返回以前被删掉，数据您要当场拿。

## show 和 open，不停住的两条路

```cpp
auto *finder = new FindDialog(this);
finder->setAttribute(Qt::WA_DeleteOnClose);
connect(finder, &FindDialog::findNext, this, &MainWindow::doFind);
finder->show();   // 立刻返回，主窗口照常响应用户
```

`show()` 适合查找面板这类长期开着的东西，对象得 new 到堆上的，不然您的函数一返回它就析构了。`open()` 是窗口级模态的显示，锁的是父窗口，不锁您的兄弟窗口，收结果靠您连 `finished()` 信号：

```cpp
connect(dlg, &QDialog::finished, this, [this](int result) {
    if (result == QDialog::Accepted) { /* 收数据 */ }
});
dlg->open();
```

## 三种关闭方式和自定义结果码

`accept()` 是 `done(QDialog::Accepted)` 的简写，`reject()` 是 `done(QDialog::Rejected)` 的简写，要第三个结果码的话您直接调 `done(10)`，回来您用 `result()` 读它。Esc 和标题栏的关闭按钮默认都走 reject，您想让用户确认再退，就把确认逻辑写进 `reject()` 的覆写里，两条路就一起被拦住了。

## 按钮盒的自定义按钮和角色

标准按钮不够用的时候，您用 `addButton` 加自定义按钮，它的角色决定了发哪个信号、排在哪一片：

```cpp
auto *box = new QDialogButtonBox(QDialogButtonBox::Cancel, this);
auto *apply = box->addButton("应用", QDialogButtonBox::ApplyRole);
connect(apply, &QPushButton::clicked, this, &SettingsDialog::applyOnly);
```

AcceptRole 和 YesRole 的按钮会跟着发 `accepted()`，RejectRole 和 NoRole 发的是 `rejected()`，您只想干点事不动结果的话就用 ActionRole。要单个按钮的指针，您用 `box->button(QDialogButtonBox::Ok)` 直接取它。

| 想做的事 | 用什么 |
| --- | --- |
| 弹出并等结果 | `exec()`，返回值是 `Accepted` 或 `Rejected` |
| 开着不挡主窗口 | `show()`，配 `WA_DeleteOnClose` |
| 只锁父窗口 | `open()` 或 `setWindowModality(Qt::WindowModal)` |
| 确定取消两颗按钮 | `QDialogButtonBox::Ok \| Cancel` 接两个信号 |
| 第三种结果码 | `done(自定义值)`，回读 `result()` |
| 用户想退时再确认 | 覆写 `reject()`，Esc 和关窗一起被拦 |

## 另见

- [手册：QDialog](/beginner/03-qtwidgets/06-dialog-system)，exec 的嵌套循环、关闭方式和按钮盒信号分发的机制。
- [文档：QDialog（Qt 6）](https://doc.qt.io/qt-6/qdialog.html)，[QDialogButtonBox（Qt 6）](https://doc.qt.io/qt-6/qdialogbuttonbox.html)。
