---
title: "检测外部修改，保留用户还没保存的内容"
description: "咱们用 QFileSystemWatcher 看着打开的文档，别人改了文件就提示，自己保存不惊动自己，用户还没保存的内容始终有去处。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 检测外部修改，保留用户还没保存的内容

编辑器、同步盘、版本管理工具都会动文件的，磁盘上的文件在文档开着的时候可能就换了内容，咱们在窗口里显示的还是载入时的旧内容，用户要是接着改下去、接着保存下去的话，就把别人的改动悄悄盖掉了。关窗的那一刻上一篇守住了，文档开着的这一段谁来盯着呢，这一篇咱们把眼光放长。咱们要装的是一双眼睛，`QFileSystemWatcher`，它守着 `document_path_` 指向的文件，文件一有什么风吹草动，它就把信号发了过来，咱们在信号里提示用户、保住他还没保存的内容。您带着上一篇的 `maybeSave()` 和 `document_path_` 过来就够了。您读完之后，三段实验输出您都能对上号，外部改动、自己的保存、文件被删三种情况各走什么路，您都能答上来。

## 监视什么，怎么接信号

`QFileSystemWatcher` 的接口小得很，`addPath()` 把文件加进咱们的监视名单，名单上的文件被修改、改名或者删除的时候，它就把 `fileChanged` 信号发了出来，咱们把窗口的响应接在信号上：

监视器咱们在构造函数里建一次，信号接好了就不再动：

```cpp
file_watcher_ = new QFileSystemWatcher(this);
connect(file_watcher_, &QFileSystemWatcher::fileChanged,
        this, &ReaderWindow::onFileChanged);
```

`loadDocument` 咱们对齐了本卷第 2 篇的写法，返回的是 bool，文件不在、打不开的两种失败都接住了，换文档的时候把旧的路径撤出名单再挂新的：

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
    if (!document_path_.isEmpty()) {
        file_watcher_->removePath(document_path_);
    }
    central_text_->setPlainText(QString::fromUtf8(file.readAll()));
    document_path_ = path;
    file_watcher_->addPath(document_path_);
    std::fprintf(stderr, "载入完成，监视名单：%d 项\n", file_watcher_->files().size());
    return true;
}
```

信号槽的处理函数才是这一篇的心思所在。信号来的时候，咱们其实分不清来的是谁，可能真是别的程序改了文件，也可能是咱们自己刚保存过，所以处理函数里咱们备了两道判别：

```cpp
void ReaderWindow::onFileChanged(const QString& path)
{
    QFile file(path);
    if (!file.exists()) {
        std::fprintf(stderr, "外部把文件删了。监视名单：%d 项，路径已经自动掉了出去\n",
                     file_watcher_->files().size());
        return;
    }
    file.open(QIODevice::ReadOnly | QIODevice::Text);
    const QString disk_text = QString::fromUtf8(file.readAll());
    if (disk_text == central_text_->toPlainText()) {
        std::fprintf(stderr, "文件变了但内容和编辑器一致，是自己的改动，不用提示\n");
        return;
    }
    std::fprintf(stderr, "文件被外部程序改了，磁盘上是：%s\n",
                 qPrintable(disk_text.trimmed()));
    // 真程序在这里问用户：重新载入，还是把当前内容另存一份。演示里只标记改动
    central_text_->document()->setModified(true);
}
```

头一道判别查的是文件还在不在。文件被删的话，路径就会从监视名单里自动地掉出去，源码里 `fileChanged` 的函数文档写了这一点，还写了建议的做法：在槽里查 `files().contains(path)`，返回 false 的话您再看文件还在不在，还在的话就 `addPath()` 重新挂上。第二道判别比的是内容。编辑器里的文字跟磁盘上一致的话，来的是咱们自己的改动，咱们就不作提示了。不一致的话才是真的外人来过。真程序里提示之后给用户的路有两条，文件没有被咱们改过的话就直接重新载入，改过的话就把当前的内容另存一份副本，两条路都保得住用户的工作。这一问该不该弹窗的呢，第八卷第 13 篇定的分工正好用得上。

## 自己的保存别惊动自己

还有一个时机要您留心，咱们自己调 `saveDocument()` 写文件的时候，写这个动作本身也会触发一次 `fileChanged` 的，咱们不想为一次自己的保存弹窗去打扰用户。咱们在 `saveDocument()` 里把路径从名单上撤下来，写完了再挂回去：

```cpp
bool ReaderWindow::saveDocument()
{
    // 自己要写这份文件了，把路径撤出监视名单，写完再挂回来
    file_watcher_->removePath(document_path_);
    QFile file(document_path_);
    if (!file.open(QIODevice::WriteOnly | QIODevice::Text)) {
        file_watcher_->addPath(document_path_);
        return false;
    }
    file.write(central_text_->toPlainText().toUtf8());
    file_watcher_->addPath(document_path_);
    central_text_->document()->setModified(false);
    std::fprintf(stderr, "自己保存完成，监视名单：%d 项\n",
                 file_watcher_->files().size());
    return true;
}
```

实验的工程叫 detect-external-modification，定时器替外部程序改了文件、删了文件，也替咱们自己存了一次盘，三段动作的输出咱们贴在下面：

```text
载入完成，监视名单：1 项
文件被外部程序改了，磁盘上是：第二版，别人改的。
自己保存完成，监视名单：1 项
文件变了但内容和编辑器一致，是自己的改动，不用提示
外部把文件删了。监视名单：0 项，路径已经自动掉了出去
```

第四行出现的时机随您的机器和文件系统而异，可能不出现的，事件在写文件的那一刻已经产生了，咱们撤名单也撤不回已经排进队列的事件。

咱们带您读一遍。外部改动的一条呢，处理函数把磁盘上的新内容报了出来，真程序在这时就该把选择递给用户了。自己保存的那一段您多看一眼，撤名单再挂回去的做法生效了，咱们这次的保存本身没有触发提示。有一点要给您交底，第四行那样的信号在笔者的机器上来了，来的是自己刚写的内容，内容比对这道判别把它认了出来。所以内容比对不是多余的保险，它是兜底的那一道，这行信号来不来的，咱们的判别都得留着。文件被删的情形，名单从 1 项掉到了 0 项，处理函数里查过了存在性才走删除的分支。您把三段合起来看，这一篇保住的东西跟上一篇是同一件，用户还没保存的内容，别的程序改文件也好、删文件也好，都动不了它。

## 官方文档参考

行为笔者按 Qt 6.9.1 的文档与源码核对过，`fileChanged` 的触发条件写在 qfilesystemwatcher.cpp 的函数文档里，重新挂回的建议也在同一处。代码笔者在 Qt 6.12.0（Linux）上编译并运行过。下列文档笔者都打开看过：

- [Qt 文档 · QFileSystemWatcher](https://doc.qt.io/qt-6/qfilesystemwatcher.html)：`addPath`、`files()` 与 `fileChanged` 的说明。
- [关闭改过的文档：另存失败和取消退出后保留哪些内容](/gui/09-documents-and-files/09-close-modified-document)：`maybeSave()` 与改动标记是这一篇的地基。
