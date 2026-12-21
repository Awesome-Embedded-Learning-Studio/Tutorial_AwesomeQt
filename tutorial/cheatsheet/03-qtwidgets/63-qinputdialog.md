---
title: "QInputDialog 速查"
description: "QInputDialog 的四个静态函数怎么写、实例化用法怎么设范围和模式，笔者按用法逐个讲。"
classes:
  - QInputDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QInputDialog 速查

QInputDialog 是问用户要一个值的对话框，您一行静态函数就能把它弹出来。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、取消时回什么，笔者放在了手册页里，本页您只看怎么用。

## 拿一段文本：getText

您要让用户敲一段文字，比如您在重命名文件的时候，用的就是 getText：

```cpp
#include <QInputDialog>

bool ok = false;
QString name = QInputDialog::getText(this, "重命名文件",
                                     "请输入新文件名:", QLineEdit::Normal,
                                     "untitled.txt", &ok);
if (ok && !name.isEmpty())
    renameFile(name);
```

第四个参数是 `QLineEdit::EchoMode` 类型的，密码框您传 `QLineEdit::Password`，输入就换成了圆点遮盖。返回的 `ok` 为 true 不代表文本非空，用户删空了也能点 OK，所以您的判断里 `isEmpty()` 要一起查。

## 拿一个数：getInt 和 getDouble

您要用户给一个数，范围也一起传进去了，用户就输不进越界的值了：

```cpp
int size = QInputDialog::getInt(this, "设置字号", "字号大小:",
                                12, 1, 72, 1, &ok);
double scale = QInputDialog::getDouble(this, "缩放比例",
                                       "请输入缩放比例 (0.1 ~ 5.0):",
                                       1.0, 0.1, 5.0, 2, &ok);
```

getInt 的参数依次是初值、最小值、最大值、步长，getDouble 的对应位置换成了小数位数，您要两位小数就得显式传成 2，默认给到的是一位。范围建议您总是写全，出厂的范围是 0 到 99，端口号这样的数就会被悄悄夹到边界上了。

## 拿一个选项：getItem

您给用户一组固定的选项，弹出的下拉框就是 getItem：

```cpp
const QStringList encodings = {"UTF-8", "GBK", "ISO-8859-1", "ASCII"};
QString enc = QInputDialog::getItem(this, "选择编码", "请选择字符编码:",
                                    encodings, 0, false, &ok);
```

倒数第二个参数管的是 `editable` 开关，它的默认值是 `true`，用户可以敲进列表外的自定义文本，您要的是只能从选项里挑的话，`false` 就得您自己传。选中项的索引越界了也没有关系，对话框照样是打开的，只是默认什么都不选的。

## 要多定制：实例化用法

静态函数装不下的定制，您就手动构造对话框，用 `setInputMode` 换上想要的输入面板：

```cpp
QInputDialog dialog(this);
dialog.setWindowTitle("设置端口号");
dialog.setLabelText("请输入端口号 (1 ~ 65535):");
dialog.setInputMode(QInputDialog::IntInput);
dialog.setIntRange(1024, 65535);
dialog.setIntValue(8080);
if (dialog.exec() == QDialog::Accepted)
    setServerPort(dialog.intValue());
```

范围和初值的顺序您照上面这样排，范围您排在前面，值跟在它的后面，反过来写初值就被夹掉了。文本模式下挂校验器的话，您用 `findChild<QLineEdit *>()` 摸到输入框再把 validator 设上去。模式类的调用您放在最前面排，因为 `setTextValue` 进门就把面板切回了 TextInput。

## 另见

- [手册：QInputDialog](/beginner/03-qtwidgets/63-qinputdialog)，取消时各函数回什么、数字模式的回车拦截、OK 键变灰的机制。
- [文档：QInputDialog（Qt 6）](https://doc.qt.io/qt-6/qinputdialog.html)
