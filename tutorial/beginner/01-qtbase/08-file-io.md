---
title: "文件与 IO：读写、编码和断电安全的保存"
description: "这一页讲 QFile 打开文件时 Text 标志管的换行，QTextStream 与 QDataStream 两条流的分工，QDataStream 的版本号，QSaveFile 的原子保存，QFileSystemWatcher 丢路径的时刻，QFile::map 的大文件读法，还有 QDir 与 QFileInfo。行为对照 Qt 6.9.1 源码。"
classes:
  - QFile
  - QTextStream
  - QDataStream
  - QSaveFile
  - QFileSystemWatcher
  - QDir
  - QFileInfo
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 文件与 IO：读写、编码和断电安全的保存

QFile 管单个文件的打开和字节的进出，目录的创建与遍历归 QDir，文件的大小和时间这些元信息归 QFileInfo。字节本身不带任何的含义，您把它当文字用的时候架一层 QTextStream，把它当二进制格式用的时候架一层 QDataStream。这些类的声明都在 QtCore 里，您不用多链一个模块。

写日志文件是它们最常见的组合，您照下面这几行就能摆出来：

```cpp
#include <QFile>
#include <QTextStream>

QFile file("log.txt");
if (!file.open(QIODevice::WriteOnly | QIODevice::Append | QIODevice::Text)) {
    qWarning() << "打开失败:" << file.errorString();
    return;
}
QTextStream out(&file);
out << QDateTime::currentDateTime().toString("hh:mm:ss") << " 启动\n";
file.close();
```

## 打开失败时，open 的返回值就是您的第一手线索

`open()` 返回的值是 `bool`，文件不存在、没有写权限、路径里有缺掉的目录，这些情况下的打开都返回 `false`。您不查返回值就往里写，写的数据哪儿去了没人告诉您，程序还在别的分支里接着跑。所以打开之后您就判一次返回值，失败了把 `errorString()` 打出来，失败的原因就写在它的里面。

常用的打开标志也值得您认一遍。`ReadOnly` 是只读的打开，`WriteOnly` 是只写的打开，`ReadWrite` 是读写都要的打开，`Append` 把写入接到文件的末尾，旧的内容保留着，`Truncate` 一打开就把旧的内容清空。`Append` 和 `Truncate` 的结果完全相反，您写配置文件的保存路径时要挑对，挑错了就是整份文件没了。

## 换行符，Text 标志替您管的那一半

Windows 的文本文件用 `\r\n` 换行，Linux 用的是 `\n`。您用记事本打开 Linux 下的文件，行都挤成了一行。用 Linux 的工具读 Windows 下的文件，行尾多出一个看不见的 `\r`。打开的时候带上 `QIODevice::Text`，读的方向 Qt 替您处理了，读的快速通道里遇到 `\r` 就跳过（`qiodevice.cpp:1014–1016`），逐行读的路径里也一样做了（`qiodevice.cpp:1432`）。

写的方向您要留意，转换只在 Windows 的写入路径上做了（`qiodevice.cpp:1774–1776`），Linux 上您写进去的 `\n` 原样就是 `\n`。所以咱们在 Linux 上写的文件拿到 Windows 的记事本里看，还是要靠读的一方开 `Text` 标志。两个平台都能稳的写法，是您打开时带上 `QIODevice::Text`，内容里的换行统一写 `\n`，让读的那一侧自己归一。

## 文本流和二进制流，分工在编码上

QFile 的 `write()` 和 `read()` 收发的都是 `QByteArray`，也就是裸的字节。文字经过了编码才变成字节，这一步 QTextStream 替您做了，它的默认编码就是 UTF-8（`qtextstream.cpp:313`），您想换就调 `setEncoding()`（`qtextstream.cpp:2933`）。读写结构化的值时它还替您做数字到文字的转换，`out << 8080` 写进去的是四个可见的字符，二进制的整数它是不写的。

QDataStream 走的是另一条路，它把值按固定的二进制格式直接搬。整型的默认字节序是大端（`qdatastream.h:229`），本机字节序和它不一致时写入和读出都做了翻转（`qdatastream.cpp:822–823`），所以您在 x86 上写的文件，拿到大端的机器上读回来，数值还是不变的。人类要看的文件您用 QTextStream，程序自己要读回来的记录您用 QDataStream，两边各干各的活。

## QDataStream 的版本号，读写两边要对上

QDataStream 的二进制格式在不同 Qt 版本之间变过，所以它带一个版本号，默认的值是编译时的 Qt 版本（`qdatastream.h:230`）。6.9.1 里各版本的取值列在 `qdatastream.h:82–92`，6.0 到 6.5 的值都是 20，6.6 升到了 21，6.7 起的值是 22。您用 Qt 6.5 的默认设置写了数据，升级到 6.7 之后再用默认的设置去读，两边的版本号一个是 20 一个是 22，格式就对不上了，读回来的值错得悄无声息。

办法是您从头一版就把版本号定下来，您的程序里读写两边都用 `setVersion()` 写同一个常量（`qdatastream.h:459–460`）：

```cpp
constexpr int kDataVersion = QDataStream::Qt_6_0;

QDataStream out(&file);
out.setVersion(kDataVersion);
out << QString("标题") << 42;

QDataStream in(&file);
in.setVersion(kDataVersion);   // 必须和写入时相同
QString title;
int count;
in >> title >> count;
```

写和读的顺序也要一模一样，写的时候是 `out << a << b`，读的时候就照同一个次序 `in >> a >> b`。咱们只要错了一位，后面的数据就全错位，而且没有任何的报错。咱们给文件的开头写一段自定义的文件头，里面放一个魔数加格式的版本号，读之前咱们校验它，错位的文件在门口就被拦下了。

## 配置文件要断电安全，保存用 QSaveFile

您直接用 QFile 覆盖写配置文件的话，写一半断电或者程序崩了，留下的文件就是残缺的，旧的内容已经被截断，新的内容还没写完，下次启动您读到的就是一份坏掉的配置。QSaveFile 把中间状态去掉了，它的 `write()` 进的是临时文件，您调 `commit()` 的时候它把数据同步到磁盘（`qsavefile.cpp:304`），再用覆盖式的改名换掉旧的文件（`qsavefile.cpp:318–323`），中途出了任何的写入错误它就把临时的文件删掉（`qsavefile.cpp:313–316`），旧的文件一动不动。

```cpp
QSaveFile save(path);
if (!save.open(QIODevice::WriteOnly | QIODevice::Text)) {
    qWarning() << save.errorString();
    return;
}
QTextStream out(&save);
out << content;
save.commit();   // 不调它，旧文件就不会被碰
```

写的过程里您改变了主意，调 `cancelWriting()` 就丢掉新的内容，或者您干脆就不调 `commit()`，析构的时候它自己收拾掉临时的文件。

## 监控外部修改，fileChanged 之后要把路径加回去

QFileSystemWatcher 告诉您某个文件或者目录被外部改了。Linux 上它用的引擎是内核的 inotify，内核不支持的时候退回轮询的引擎（`qfilesystemwatcher.cpp:13–17`、`qfilesystemwatcher.cpp:42–44`）。它的用法看着简单，您用 `addPath()` 加上路径，连上 `fileChanged` 和 `directoryChanged` 两个信号就够了。

有个时刻您会丢监控。很多编辑器保存文件的做法是写一个新文件再改名顶掉旧的文件，文件被这样换掉了之后，QFileSystemWatcher 的内部列表就把该路径移除了（`qfilesystemwatcher.cpp:97–108`），下一次修改您再也收不到信号。Qt 的文档把处理办法写在了 `fileChanged` 的说明里（`qfilesystemwatcher.cpp:407–419`），您在槽里查 `files().contains(path)`，返回 `false` 而文件还在磁盘上时，您再调一次 `addPath()` 把监控加回去。

```cpp
auto *watcher = new QFileSystemWatcher(this);
watcher->addPath(path);
connect(watcher, &QFileSystemWatcher::fileChanged,
        this, [this, watcher](const QString &p) {
    if (!watcher->files().contains(p) && QFile::exists(p))
        watcher->addPath(p);   // 编辑器改名顶替后把监控加回去
    reloadIfChanged(p);
});
```

同一个文件在短时间内变化了好几次的时候，信号就可能来了好几次，您读到的可能是写了一半的内容。咱们在槽里挂一个短延迟的定时器，把几次的通知合并成一次，读到的内容就完整了。

## 大文件映射进地址空间，map 和 unmap

几个 GB 的文件您用 `readAll()` 一次读，内存是装不下的。一行一行地读，又是您不需要的搬运。QFileDevice 的 `map()` 把文件的一段映射进进程的地址空间（`qfiledevice.cpp:715–727`），您拿着返回的指针像访问数组一样访问文件的内容，需要的页面由系统按需搬进来，用完之后您调 `unmap()` 释放（`qfiledevice.cpp:736–745`）。

```cpp
QFile file("large.bin");
file.open(QIODevice::ReadOnly);
uchar *data = file.map(0, file.size());
if (data) {
    quint32 magic = qFromBigEndian<quint32>(data);
    file.unmap(data);
}
```

映射存在期间文件被其他的进程改动，您指针里看到的内容就没有统一的保证，只读的场景您就按只读打开。映射不需要留在磁盘上的句柄，文件关了映射照样有效（`qfiledevice.cpp:700–703`）。

## 目录和文件信息，QDir 与 QFileInfo

`QDir::mkpath()` 会把缺的父目录一层层都建出来（`qdir.cpp:1606–1618`），`mkdir()` 只建最后的一级（`qdir.cpp:1519`）。您要建像 `logs/2026/12` 这样的多层路径，`mkpath()` 一句就够用了，父目录已存在时它安静地返回成功，您不用自己判。

QFileInfo 查的是单个文件的大小、时间、权限和路径的各个部分。它把查询的结果缓存起来了，文件在您查询之后被外部改动，您再查到的还是旧的值，需要新鲜的结果时您调一次 `refresh()`（`qfileinfo.cpp:764`）。一个要留意的边界是 `suffix()`，`archive.tar.gz` 的 `suffix()` 是 `gz`，连着最后两段的是 `completeSuffix()`。

## 跑一跑配套的工程

配套的进阶工程把本页的四处机制各演示了一段，咱们启动之后按着顺序能看到版本化的序列化，QSaveFile 的原子写入，`map()` 的内存映射，还有 QFileSystemWatcher 的监控。

```bash
cmake -S src/examples/advanced/01-qtbase/08-file-io-advanced -B build/08-file-io-advanced
cmake --build build/08-file-io-advanced
./build/08-file-io-advanced/08-file-io-advanced
```

您启动它之后，终端里按着顺序打出四段的演示，每段的末尾有一条要点小结：

- 第一段写两本书的记录再读回来，书名、评分和出版日期都对上了，验证的是 `setVersion()` 两边一致的写法。
- 第二段用 QSaveFile 成功保存了一次，又演示了不调 `commit()` 的取消路径，取消之后旧的文件内容原样还在。
- 第三段创建一个 256 字节的文件，映射之后打出头 16 字节和末 16 字节的十六进制，`unmap()` 释放成功了。
- 第四段监控一个目录和一个文件，修改文件之后 `directoryChanged` 和 `fileChanged` 各来了一次。

## 另见

- [速查：文件与 IO](/cheatsheet/01-qtbase/08-file-io)，本页这些类的创建、打开模式和常用函数的速查卡。
- [手册：QString：字面量编码、字符串视图和编码转换](/beginner/01-qtbase/03-string-encoding)，文字和字节之间转换的细节。
- [教程：大文本按行读，二进制按格式读：QFile 与两种数据流](/gui/09-documents-and-files/05-read-lines-and-binary)，两条数据流在一个程序里各走了一遍。
- [教程：保存中途磁盘满了：用 QSaveFile 保护原来的文档](/gui/09-documents-and-files/08-save-file-when-disk-is-full)，磁盘写满时 QSaveFile 的表现。
- [教程：检测外部修改，保留用户还没保存的内容](/gui/09-documents-and-files/10-detect-external-modification)，文件监控在编辑器里的用法。
- [教程：用 QDir 和 QFileInfo 整理一批照片的文件名](/gui/09-documents-and-files/03-organize-photo-names-with-qdir)，目录遍历和改名的一个完整例子。
- [源码分析：QIODevice 与 QFile 源码拆解](/expert/01-qtbase/08-file-io-iodevice-expert)，打开、读写和缓冲的底层调用链。
- [文档：QFile（Qt 6）](https://doc.qt.io/qt-6/qfile.html)，[QTextStream](https://doc.qt.io/qt-6/qtextstream.html)，[QDataStream](https://doc.qt.io/qt-6/qdatastream.html)，[QSaveFile](https://doc.qt.io/qt-6/qsavefile.html)，[QFileSystemWatcher](https://doc.qt.io/qt-6/qfilesystemwatcher.html)，[QDir](https://doc.qt.io/qt-6/qdir.html)，[QFileInfo](https://doc.qt.io/qt-6/qfileinfo.html)。
