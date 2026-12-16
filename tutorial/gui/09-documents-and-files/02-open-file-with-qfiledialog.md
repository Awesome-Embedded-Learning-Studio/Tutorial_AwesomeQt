---
title: "从 QFileDialog 选取文件到读取内容：路径、权限和失效的最近文件"
description: "咱们给阅读器装上“打开…”，用 QFileDialog 选出路径、把内容读进正文区，把文件不在、没有权限、最近文件失效的情况挨个提示出来。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 从 QFileDialog 选取文件到读取内容：路径、权限和失效的最近文件

您的阅读器正文里躺着的还是第八卷写死在代码里的样例文字，咱们这一篇让它读真正的文件。咱们给文件菜单加上“打开…”，您在对话框里选出路径，程序把读到的内容放进正文区，文件不在了、没有权限、最近文件失效的情况，咱们挨个给提示。您带着第一卷第 4 篇的多文件工程（[给阅读器摆上预览文字和字号输入框](/gui/01-first-window/04-preview-and-font-size)）和第八卷的 `ReaderWindow` 过来就够了，读文件用到的类只有 `QFile` 一个，它是 Qt 里开文件、读字节的工具。您读完之后，菜单里多了一条能用的“打开…”，而且每种打不开的情形，您都知道该看哪个值、给用户说什么话。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 一条“打开…”命令，把快捷键一起带上

咱们照第八卷的 `QAction` 老办法，把命令挂进了文件菜单：

```cpp
open_action_ = file_menu->addAction(QStringLiteral("打开…"), this, &ReaderWindow::openDocument);
open_action_->setObjectName(QStringLiteral("open_action_"));
open_action_->setShortcut(QKeySequence::Open);
```

`setShortcut` 的参数咱们没有写死 `Ctrl+O`，用的是 `QKeySequence::Open` 这个标准键枚举，它由 Qt 按用户的平台给了默认值。笔者在自己的 Linux 机器上打印过 `QKeySequence::keyBindings(QKeySequence::Open)`，出来的绑定是 `Ctrl+O`，macOS 的读者会看到 `Cmd+O`，这正是标准键的意义，快捷键跟着用户的平台习惯走。

接住命令的槽咱们叫它 `openDocument()`，头一件事就是请出本篇的主角 `QFileDialog`：

```cpp
const QString path = QFileDialog::getOpenFileName(
    this, QStringLiteral("打开文件"), QDir::homePath(),
    QStringLiteral("文本文件 (*.txt);;所有文件 (*)"));
if (path.isEmpty()) {
    statusBar()->showMessage(QStringLiteral("没有选出文件"));
    return;
}
```

`getOpenFileName` 是 `QFileDialog` 的一个静态函数，对话框的创建、显示和销毁它一手包办，咱们拿回来的只有一个路径字符串。四个参数咱们分别填了父窗口、标题、起步目录和过滤器。起步目录给的是 `QDir::homePath()`，也就是当前用户的主目录，用户点开菜单就能从自己熟悉的文件找起。过滤器里的两个分号是固定写法，两个过滤器就是被它们隔开的，用户在对话框右下角的下拉里切换。用户点了取消的话，咱们拿回来的就是空串，空串判断挡的就是取消的情形，取消了就什么也不做，也不算出错的。

> 配图待制作：咱们画您点开“打开…”之后桌面上的对话框，过滤器下拉与取消按钮都指出来（对照：同一对话框换了过滤器的列表变化）

## 读文件分成独立的 loadDocument

选完路径咱们不把读文件的动作塞进槽里，而是分成了独立的 `loadDocument(const QString& path)`，返回的 bool 表示读没读成。分成独立函数有一个立刻的好处，稍后的实验可以绕过对话框直接调它，每种打不开的情形都测得到。日后咱们要让“最近文件”复用同一条路的话，也是现成的：

```cpp
bool ReaderWindow::loadDocument(const QString& path)
{
    QFile file(path);
    if (!file.exists()) {
        statusBar()->showMessage(QStringLiteral("文件不在了，换一个路径试试"));
        return false;
    }
    if (!file.open(QIODevice::ReadOnly | QIODevice::Text)) {
        statusBar()->showMessage(QStringLiteral("打开失败了"));
        return false;
    }
    central_text_->setPlainText(QString::fromUtf8(file.readAll()));
    document_path_ = path;
    setWindowTitle(QStringLiteral("%1 - 阅读器").arg(QFileInfo(path).fileName()));
    return true;
}
```

`QIODevice::Text` 这样的旗子管的是换行符，Windows 的文件里换行是回车加换行两个字节，开着它读进来的字符串统一是单个换行，正文区显示的时候不会多出怪字符。读出来的字节咱们拿 `QString::fromUtf8` 转成了文字，这里头藏着一个编码的题目，文件不是 UTF-8 的话会读出乱码，那一篇[《从磁盘字节到窗口文字》](/gui/09-documents-and-files/04-from-bytes-to-text)会专门收拾它的，今天咱们的样例文件全是 UTF-8，这个前提您记着。读成了就把路径交给 `document_path_`，这是咱们新添的 `QString` 成员，空串表示咱们还没存过档，标题栏也顺手换成了文件名，用户看得见自己开的是哪份文件。

## 打不开的时候，error 值和 errorString 各看一眼

权限不足是咱们要挨个试的头一种坏情况，这里有一个笔者替您试过的事实。咱们把一个文件的读权限拿掉再 `open`，`file.error()` 报回来的是 `OpenError`，权限的专门枚举 `PermissionsError` 它没有给，所以错误值是 5，配套的 `errorString()` 才是给人看的“Permission denied”。笔者核对的是 Qt 6.9.1 的源码，qfsfileengine_unix.cpp 里打开失败的那几条路走的多数是 `QFile::OpenError`，文件句柄耗尽的情形报的是 `ResourceError`，`PermissionsError` 这个枚举值是别的操作在用，`open` 的失败里一般见不着它。所以咱们判断打不开的原因，靠的就是 `errorString()` 的原文，咱们把它原样交给用户：

```cpp
std::fprintf(stderr, "load: error %d, %s, %s\n", int(file.error()),
             file.errorString().toUtf8().constData(), path.toUtf8().constData());
```

文件在不在的判断咱们放在 `exists()` 上，提示里给的是“换一个路径试试”这样的下一句动作，提示要是只说了“失败”，用户就停在了原地。

## 对话框在离屏模式下弹不出来，实验这样绕

咱们的实验程序跑在 offscreen 平台上，咱们面前连屏幕都没有，所以对话框弹不出来，静态函数也就一直等着您不返回。离屏的实验咱们换了路子，咱们建一个 `QFileDialog` 对象，只碰它的可打印部分，起步目录和选中的文件都直接问出来：

```cpp
QFileDialog picker;
picker.setDirectory(QDir::currentPath());
picker.selectFile(QStringLiteral("sample.txt"));
fprintf(stderr, "dialog directory: %s\n", picker.directory().absolutePath().toUtf8().constData());
fprintf(stderr, "selected files: %s\n", picker.selectedFiles().join(QStringLiteral(", ")).toUtf8().constData());
```

样例文件咱们在正文里给您。咱们建一个 `sample.txt`，您在里头随意写两行，咱们再建一个 `locked.txt`，写完了就拿 `f.setPermissions(QFile::WriteOwner)` 把读权限拿掉。装好的程序一跑，日志笔者原样贴在下面：

```text
dialog directory: /tmp/gui-snippets-batch5/open-file-with-qfiledialog
selected files: /tmp/gui-snippets-batch5/open-file-with-qfiledialog/sample.txt
load: ok, sample.txt, 53 bytes
load: missing, missing.txt
load: error 5, Permission denied, locked.txt
recent: none
recent: stale, gone.txt
```

头两行的路径是笔者机器上的，随机器而异，您跑出来的是您自己的目录，`53 bytes` 这个数也是跟着您写进 sample.txt 的内容走的。`setDirectory` 定下了对话框起步的目录，`selectFile` 预选了文件，`selectedFiles()` 返回的是列表，多选本来就是它允许的。中间三行是 `loadDocument` 的三连测，好的文件读了 53 字节进正文区，不存在的被 `exists()` 拦下了，没权限的报了 5 号错误和“Permission denied”。真正的对话框长什么样、双击和取消的手感如何，您在桌面上跑同一份程序就能看到，离屏的日志替咱们验证的只是逻辑，观感还得您亲眼看。

## 最近文件失效了，提示要接得住

选过的文件咱们顺手记进了设置里，键名咱们取的是 `recent/document`，读写用的还是上一卷那套 `QSettings` 写法：

```cpp
QSettings settings(QStringLiteral("AwesomeQt"), QStringLiteral("ReaderWindow"));
settings.setValue(QStringLiteral("recent/document"), path);
```

读的路径是 `loadRecentDocument()`，三种状态它都接住了。设置里还没有键的话，状态栏说的是“还没有最近文件”。键里的文件 `exists()` 查不过了，也就是用户删了它、挪了它或者拔了 U 盘，状态栏说的是“最近文件已经不在了”，咱们不再往下读。文件还在的话，才走 `loadDocument` 的正路。日志的最后两行正是头两种状态，`recent: none` 是清空设置后的第一次询问，`recent: stale, gone.txt` 是键里存了个不存在的路径。失效的路径咱们不替用户清掉，提示一下就够了，用户下一次真开了一个文件，键里的值自然就换新了。

## 官方文档参考

“打开失败一般报 OpenError、报不出 PermissionsError”的事实，笔者对照的是 Qt 6.9.1 源码里 qfsfileengine_unix.cpp 的打开失败分支。`QKeySequence::Open` 的平台默认值笔者实测打印过，Linux 上给的是 `Ctrl+O`。下列文档笔者都打开看过：

- [Qt 文档 · QFileDialog](https://doc.qt.io/qt-6/qfiledialog.html)：getOpenFileName 的参数、过滤器写法与 selectedFiles 列表。
- [Qt 文档 · QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html)：标准键枚举与 keyBindings 的平台差异。
- [Qt 文档 · QFile](https://doc.qt.io/qt-6/qfile.html)：open、exists 与 error、errorString 的分工。
- [Qt 文档 · QIODevice](https://doc.qt.io/qt-6/qiodevice.html)：Text 旗子对换行符的处理。
