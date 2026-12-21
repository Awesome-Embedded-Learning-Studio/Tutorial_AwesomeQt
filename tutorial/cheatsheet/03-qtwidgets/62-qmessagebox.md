---
title: "QMessageBox 速查"
description: "QMessageBox 的四个静态函数、自定义按钮、详细文本和复选框怎么写，笔者按用法逐个讲。"
classes:
  - QMessageBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMessageBox 速查

QMessageBox 是您向用户弹一句话、收回一个答复的对话框，咱们平时最常写的是四个静态函数，偶尔回答要贴合业务语义的时候才手动构造。笔者在本页按用法把常用的 API 过一遍，机制和行为方面的原委都放在手册页里，本页您只看怎么用。

## 四个静态函数，问法选对图标

四个函数的参数都是父对象加标题加正文，只差图标和默认按钮的组合，您按消息的性质挑。information 管的是纯告知，warning 管需要注意的异常，critical 管的是严重错误，question 管要用户表态的确认：

```cpp
#include <QMessageBox>

QMessageBox::information(this, "保存成功", "文件已保存。");

auto r = QMessageBox::warning(this, "磁盘空间不足", "剩余空间低于 500MB。",
    QMessageBox::Ok | QMessageBox::Abort);
if (r == QMessageBox::Abort)
    stopTask();
```

另外三个的默认组合只有一枚 Ok（qmessagebox.h:168–176、188–206），question 默认的是 Yes 和 No。返回值的类型是 `QMessageBox::StandardButton`，用户点了哪枚就是哪枚，按 Esc 关掉的话按逃生钮折算，您照返回值写分支就是了。

## question 确认，回车落点您要显式指定

question 的默认按钮组合里，Yes 挂的角色不带接受语义，您不传 `defaultButton` 的话弹出来没有默认按钮，回车就没有落点了。危险操作的确认，咱们把默认按钮按在保守的那枚上：

```cpp
auto r = QMessageBox::question(this, "确认删除",
    "确定要删除选中的文件吗？",
    QMessageBox::Yes | QMessageBox::No,
    QMessageBox::No);   // 回车落在 No 上，误按不删
```

返回值跟枚举一比就出了分支，您照上面的样子写就够了。

## 自定义按钮文字，addButton 加 clickedButton

标准文字不合业务语义的时候，您手动构造，用 `addButton` 加自己文字的按钮，`exec()` 返回之后拿 `clickedButton()` 跟存下的指针比：

```cpp
QMessageBox box(this);
box.setIcon(QMessageBox::Warning);
box.setText("目标位置已有同名文件。");
auto *overwrite = box.addButton("覆盖", QMessageBox::AcceptRole);
auto *skip = box.addButton("跳过", QMessageBox::RejectRole);
box.exec();
if (box.clickedButton() == overwrite)
    overwriteFile();
```

走了 `addButton` 的话，`exec()` 的返回值是一串跟按钮序号走的暗号，您不能拿它跟 `QDialog::Accepted` 比，判断点击的活全交给 `clickedButton()`。

## 标准按钮改文字，setText 一句的事

您想保留枚举返回值又要改文字的话，您用 `setStandardButtons` 摆好标准按钮，再取出按钮的实例改一下文字：

```cpp
QMessageBox box(this);
box.setText("确定要执行吗？");
box.setStandardButtons(QMessageBox::Yes | QMessageBox::No);
box.button(QMessageBox::Yes)->setText("执行");
box.button(QMessageBox::No)->setText("算了");
box.exec();
```

`exec()` 的返回值照旧是原来的 `QMessageBox::Yes`，判断逻辑您一行都不用动。

## 详细文本，setDetailedText 折叠长内容

错误码、堆栈、请求参数这些排查用的长文本，您放 `setDetailedText` 里，您的对话框底部就多出一枚 Show Details 按钮，点开了才展开：

```cpp
QMessageBox box(this);
box.setIcon(QMessageBox::Critical);
box.setText("编译失败。");
box.setDetailedText(QString("main.cpp:42: error: expected ';'\n"
                            "compiler: GCC %1").arg(ver));
box.exec();
```

详情文本是纯文本的，HTML 它是不认的。主文本写的是现象，给用户看的建议走 `setInformativeText`，技术细节就归详情文本了，咱们把三层的分工摆顺了用。

## 复选框，setCheckBox 挂一个“不再提示”

“不再提示”这类记忆用户偏好的复选框，您用 `setCheckBox` 一句挂上，消息盒接管它的所有权，释放不用咱们管：

```cpp
QMessageBox box(this);
box.setText("每次打开都要扫描吗？");
auto *cb = new QCheckBox("不再提示");
box.setCheckBox(cb);
box.setStandardButtons(QMessageBox::Yes | QMessageBox::No);
box.exec();
if (cb->isChecked())
    saveSkipPref();   // 偏好写进 QSettings，下次直接跳过
```

`checkBox()` 能读回挂着的复选框，您传 `nullptr` 进 `setCheckBox`，就是把它摘下来了。

## 另见

- [手册：QMessageBox](/beginner/03-qtwidgets/62-qmessagebox)，默认按钮谁挑的、Esc 谁接住、自定义按钮返回值是什么。
- [文档：QMessageBox（Qt 6）](https://doc.qt.io/qt-6/qmessagebox.html)，[QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html)。
