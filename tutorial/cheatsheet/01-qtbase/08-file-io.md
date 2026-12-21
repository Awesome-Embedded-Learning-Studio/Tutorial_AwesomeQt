---
title: "文件与 IO 速查"
description: "QFile 怎么打开和读写，两条数据流怎么选，目录和信息查询怎么写，QSaveFile 与 QFileSystemWatcher 的用法，笔者按用法逐个讲。"
classes:
  - QFile
  - QTextStream
  - QDataStream
  - QSaveFile
  - QFileSystemWatcher
  - QDir
  - QFileInfo
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 文件与 IO 速查

QFile 管单个文件的打开和字节的进出，QTextStream 和 QDataStream 是架在它上面的两条流，QDir 管目录的创建与遍历，QFileInfo 管单个文件的信息。它们为什么会这样、哪一步会出事，笔者都写在手册页里了，本页您只看怎么写。

## 创建，连同打开模式和错误检查

打开文件用的是一组标志的组合，您用 `|` 把它们连起来传给 `open()`，返回值是 `false` 的时候文件就没打开，`errorString()` 里写着失败的原因：

```cpp
#include <QFile>
#include <QTextStream>

QFile file("config.txt");
if (!file.open(QIODevice::WriteOnly | QIODevice::Text)) {
    qWarning() << "打开失败:" << file.errorString();
    return;
}
```

| 标志 | 效果 |
| --- | --- |
| `QIODevice::ReadOnly` | 只读打开 |
| `QIODevice::WriteOnly` | 只写打开 |
| `QIODevice::ReadWrite` | 读写都开 |
| `QIODevice::Append` | 写入接到文件末尾，旧内容保留 |
| `QIODevice::Truncate` | 打开时清空旧内容 |
| `QIODevice::Text` | 读的时候把 `\r\n` 归一成 `\n` |

裸字节的进出您用 `file.write(bytes)` 和 `file.readAll()`，大文件的读写您就用 `readLine()` 或者定长的 `read()`。

## 按行读写文本，用 QTextStream

QTextStream 架在打开的 QFile 上，`<<` 和 `>>` 收的是 QString 和数字，编码的默认值就是 UTF-8，您想换就调 `setEncoding()`：

```cpp
QTextStream out(&file);
out << "Port = " << 8080 << "\n";

QTextStream in(&file);
while (!in.atEnd())
    qDebug() << in.readLine();
```

`readLine()` 每次给您一行不带换行符的 QString，读到末尾的时候 `atEnd()` 为真，循环就停了。

## 写读一份二进制记录，用 QDataStream

QDataStream 把值按二进制的格式搬进文件，QString、QByteArray 和容器您都能直接 `<<` 进去 `>>` 出来，整型的数值和浮点的数值也一样。版本号您要两头都写上同一个值，读写次序您也要照得一模一样：

```cpp
constexpr int kDataVersion = QDataStream::Qt_6_0;

QDataStream out(&file);
out.setVersion(kDataVersion);
out << QString("标题") << 42 << QList<int>{1, 2, 3};

QDataStream in(&file);
in.setVersion(kDataVersion);
QString title;
int count;
QList<int> nums;
in >> title >> count >> nums;
```

写进去的值有几个，咱们读出来就要照同一样的次序，错了一位之后后面的全错。

## 断电安全的保存，用 QSaveFile

QSaveFile 的用法和 QFile 一样，只是结束时您调的是 `commit()`，它把内容写进临时的文件再原子地换掉旧的文件：

```cpp
#include <QSaveFile>

QSaveFile save("config.txt");
save.open(QIODevice::WriteOnly);
QTextStream out(&save);
out << content;
save.commit();
```

中途出了任何的写入错误，或者您根本没调 `commit()`，旧的文件就一动不动，您想主动放弃就调 `cancelWriting()`。

## 目录：创建、遍历和过滤

`mkpath()` 建的是多层目录，父目录已存在的时候也不算错。遍历用的是 `entryInfoList()`，您配上过滤器就只要您要的那部分：

```cpp
QDir().mkpath("logs/2026/12");

QDir dir("logs");
dir.setFilter(QDir::Files | QDir::NoDotAndDotDot);
dir.setNameFilters(QStringList{"*.txt"});
for (const QFileInfo &info : dir.entryInfoList())
    qDebug() << info.fileName() << info.size();
```

`mkdir()` 只建最后的一级。`removeRecursively()` 删的是整个目录连带的内容，删除是没有回收站的，您调之前要确认过了。

## 文件信息查询，用 QFileInfo

QFileInfo 从一个路径给您文件名、大小、时间和权限的各个部分：

```cpp
QFileInfo info("logs/app.txt");
qDebug() << info.absoluteFilePath() << info.size();
qDebug() << info.suffix() << info.completeSuffix();  // txt 对 tar.gz 的区别
qDebug() << info.lastModified();
```

查询的结果是缓存的，文件被外部改过之后您调 `refresh()` 再查，拿到的才是新的。

## 监控文件变化，用 QFileSystemWatcher

您用 `addPath()` 加上路径，两个信号就告诉您文件和目录的变化：

```cpp
#include <QFileSystemWatcher>

auto *watcher = new QFileSystemWatcher(this);
watcher->addPath("config.txt");
connect(watcher, &QFileSystemWatcher::fileChanged,
        this, &MainWindow::onConfigChanged);
```

`fileChanged` 在文件被修改、改名或者删除的时候发出，文件被编辑器改名顶替之后监控就掉了，您在槽里调 `addPath()` 把它加回去，其中的细节手册页里讲得细。

## 另见

- [手册：文件与 IO](/beginner/01-qtbase/08-file-io)，Text 标志和换行、QDataStream 的版本号、QSaveFile 与文件监控的行为。
- [文档：QFile（Qt 6）](https://doc.qt.io/qt-6/qfile.html)，[QTextStream](https://doc.qt.io/qt-6/qtextstream.html)，[QDataStream](https://doc.qt.io/qt-6/qdatastream.html)，[QSaveFile](https://doc.qt.io/qt-6/qsavefile.html)，[QFileSystemWatcher](https://doc.qt.io/qt-6/qfilesystemwatcher.html)，[QDir](https://doc.qt.io/qt-6/qdir.html)，[QFileInfo](https://doc.qt.io/qt-6/qfileinfo.html)。
