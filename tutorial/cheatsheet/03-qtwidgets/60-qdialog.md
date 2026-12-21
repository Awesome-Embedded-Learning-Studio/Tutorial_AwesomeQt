---
title: "QDialog 速查"
description: "QDialog 怎么建、模态与非模态怎么开、返回值怎么拿、数据怎么从对话框里带出来，笔者按用法逐个讲。"
classes:
  - QDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QDialog 速查

QDialog 是弹出来问一句、答完就收的窗口，您在它上面摆控件、接按钮，用 accept 或 reject 收场的。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样，笔者都放在手册页里，本页您只看怎么用。

## 创建，连同底部的按钮盒

对话框创建起来和普通窗口是一样的，底部常用 QDialogButtonBox 摆确定和取消的按钮，而那两句 connect 要您自己敲：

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

您忘掉那两句 connect 的话，按钮点了对话框是不会有反应的，因为按钮盒只发信号给您，不替您关对话框。

## 模态打开：exec

回答是后续操作的前提时，您用 `exec()`，代码就停在这一行等用户收场了，返回值告诉您结果：

```cpp
UserConfigDialog dlg(this);
if (dlg.exec() == QDialog::Accepted) {
    use(dlg.username(), dlg.age());   // 返回以后读，对象还在
} else {
    // 取消、Esc、点关闭钮，都落到该分支
}
```

返回值其实只有两个，`QDialog::Accepted` 的值是 1，`QDialog::Rejected` 的值是 0。`exec()` 返回后对话框只是被隐藏了，控件和数据都还在的，所以您在栈对象上直接读是安全的。

## 非模态打开：show 配 WA_DeleteOnClose

辅助工具窗口您用 `show()`，它立刻返回了，用户是可以同时操作主窗口和对话框的。堆上建、关闭时自删的写法是这样的：

```cpp
auto *findDlg = new FindDialog(this);
findDlg->setAttribute(Qt::WA_DeleteOnClose);
findDlg->show();
```

结果您从信号拿，`finished(int)` 带的就是 `exec()` 会返回的那个值。

## 收场的三个函数：accept、reject、done

笔者把三个收场的函数列给您，`accept()` 是以接受收场的，`reject()` 是以拒收收场的，`done(int r)` 收的是您的自定义码：

```cpp
connect(okBtn, &QPushButton::clicked, this, &QDialog::accept);
connect(cancelBtn, &QPushButton::clicked, this, &QDialog::reject);
connect(pdfBtn, &QPushButton::clicked, this, [this]() { done(kExportPdf); });
```

自定义码您要取大于 2 的值，而 accepted 和 rejected 只对 Accepted 与 Rejected 出声，别的码只有 `finished(int)` 应答您。

## 关门前的校验：重写 accept

输入不合规时您不想关对话框，您就重写 `accept()`，校验过了再调基类的：

```cpp
void UserConfigDialog::accept()
{
    if (m_nameEdit->text().isEmpty()) {
        m_nameEdit->setFocus();   // 留在原地让用户改
        return;
    }
    QDialog::accept();
}
```

回车、Esc、代码调用的路径最终都汇到该处，所以您重写一处就拦住了全部。

## 异步模态：setModal 或 setWindowModality

您不想阻塞代码又要冻住别的窗口，就用 `setModal(true)` 配 `show()` 的组合。多窗口应用里您只想冻父窗口链的话，就请您用 `setWindowModality(Qt::WindowModal)`：

```cpp
progress->setWindowModality(Qt::WindowModal);
progress->show();   // 立刻返回，主窗口冻住，别的顶层窗口照常
```

笔者提醒一句，`setModal(true)` 冻的是全应用的窗口，而两个 API 都要配 `show()` 用，配 `exec()` 时 modal 属性是不被看的。

## 常用函数速览

| 函数 | 作用 |
| --- | --- |
| `exec()` | 模态打开，阻塞到收场，返回结果码 |
| `open()` | 非阻塞按窗口级模态打开，收场把模态还回去 |
| `show()` | 非模态打开，立刻返回 |
| `accept()` / `reject()` | 以接受、拒收收场 |
| `done(int)` | 按给定结果码收场，发对应信号 |
| `result()` | 读最近一次的结果码 |
| `setModal(bool)` | show 时按模态弹的开关 |
| `setWindowModality(Qt::WindowModality)` | 三档模态，NonModal、WindowModal、ApplicationModal |

## 另见

- [手册：QDialog](/beginner/03-qtwidgets/60-qdialog)，exec 停在哪、模态怎么冻、按钮盒为什么不替您接线。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，对话框在程序里的整体用法。
- [文档：QDialog（Qt 6）](https://doc.qt.io/qt-6/qdialog.html)
