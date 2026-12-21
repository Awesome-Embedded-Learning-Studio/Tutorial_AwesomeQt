---
title: "QFileDialog 速查"
description: "QFileDialog 的四个静态方法、过滤器写法、目录设置和不自动补扩展名的保存姿势，笔者按用法逐个讲。"
classes:
  - QFileDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QFileDialog 速查

QFileDialog 是管用户挑文件的对话框，笔者在本页按用法把它的 API 讲一遍：四个静态方法、过滤器、目录设置，还有保存时扩展名的处理。它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 打开一个文件：getOpenFileName

用户要从磁盘上挑一个已有的文件，您调它，路径回来您就能接着干活：

```cpp
#include <QFileDialog>

QString path = QFileDialog::getOpenFileName(
    this, tr("打开文件"), QDir::homePath(),
    tr("文本文件 (*.txt);;所有文件 (*)"));
if (!path.isEmpty())
    openFile(path);
```

四个参数依次是父窗口、标题、起始目录和过滤器的字符串。用户点了取消，回来的就是空字符串，所以您拿到结果的头一件事是判空。

## 打开多个文件：getOpenFileNames

批量导入和批量转换的活您就用它，回来的是 QStringList，装着用户选的全部路径：

```cpp
QStringList paths = QFileDialog::getOpenFileNames(
    this, tr("选择图片"), QDir::homePath(),
    tr("图片文件 (*.png *.jpg *.bmp)"));

for (const QString &p : paths)
    load(p);
```

取消的时候返回的是空列表，`isEmpty()` 一个判断就够您用了。

## 保存文件：getSaveFileName 和 defaultSuffix

保存的活您就调它，用户起的名字还允许是尚不存在的：

```cpp
QString path = QFileDialog::getSaveFileName(
    this, tr("保存"), QString(),
    tr("文本 (*.txt);;JSON (*.json)"));

if (!path.isEmpty() && !path.contains(u'.'))
    path += ".txt";   // defaultSuffix 没设时自己补
```

无论选了哪个过滤器，扩展名都是不自动补的，想让它自动补的话，您就设一句 `setDefaultSuffix("txt")`，或者按上面的写法自己补。目标已存在的时候，对话框会问您一句要不要覆盖。

## 选目录：getExistingDirectory

导出目录、项目根目录的选择您就用它，两个常用的选项是标准搭配：

```cpp
QString dir = QFileDialog::getExistingDirectory(
    this, tr("选择输出目录"), QDir::homePath(),
    QFileDialog::ShowDirsOnly | QFileDialog::DontResolveSymlinks);
```

ShowDirsOnly 的效果是框里只列目录，DontResolveSymlinks 则让符号链接保持为链接的样子，咱们两个都带上就行。

## 过滤器怎么写

一组过滤器的写法咱们来看，是描述加括号里的通配符，多组之间是拿 `;;` 隔开的，通配符走的是 glob 语法，扩展名之间是空格分隔的：

```text
文本文件 (*.txt);;C++ 源文件 (*.cpp *.h);;所有文件 (*)
```

任意文件的写法是 `*`，而 `*.*` 对没有扩展名的文件是会失手的。实例方式设一组的时候用 `setNameFilter()`，要多组切换的时候就用 `setNameFilters()`，您要是嫌手抄扩展名麻烦，也可以用 `setMimeTypeFilters()` 直接给 MIME 类型的名单。过滤器写错了它是不会报错的，效果就是框里显示了所有的文件。

## 起始目录怎么给

您要给静态函数定起点，用的就是第三个参数，实例方式就换成了 `setDirectory()`：

```cpp
QString docDir = QStandardPaths::writableLocation(
    QStandardPaths::DocumentsLocation);
QString path = QFileDialog::getOpenFileName(this, tr("打开"), docDir);
```

您要文档、下载、图片这些系统的目录，就用 QStandardPaths 替您拿，比从程序当前的目录起步靠谱。什么都不传的时候，弹出来的多半是上次逛到的目录，而那是 Qt 自己替您记着的。

## 强制用 Qt 自己画的对话框

默认走的是系统的原生对话框，要统一外观或者要摸内部的控件，您就加一个选项：

```cpp
QString path = QFileDialog::getOpenFileName(
    this, tr("打开"), QString(), QString(),
    nullptr, QFileDialog::DontUseNativeDialog);
```

选项走的还是最后一个参数，实例方式就换成了 `setOption(QFileDialog::DontUseNativeDialog, true)`。侧边栏与预览面板的扩展只有内置实现里做得了，您心里有数就行。

## 另见

- [手册：QFileDialog](/beginner/03-qtwidgets/66-qfiledialog)，静态函数的身世、原生分岔、保存时扩展名的机制。
- [文档：QFileDialog（Qt 6）](https://doc.qt.io/qt-6/qfiledialog.html)。
