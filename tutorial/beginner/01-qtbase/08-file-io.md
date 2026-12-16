---
title: "文件与IO"
description: "说实话，我第一次在 C++ 里写文件读写的时候，满脑子都是 \"为什么不直接用 fopen\"。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# 文件与IO


## 1. 前言：跨平台文件操作的痛

说实话，我第一次在 C++ 里写文件读写的时候，满脑子都是 "为什么不直接用 fopen"。后来真上了项目，在 Windows 和 Linux 之间来回切，才发现标准库的那些东西有多难用——路径分隔符不一样、编码不一样、连文件系统 API 都不一样。

Qt 把这些破事全包了。同样的代码，Windows 上跑完直接扔 Linux，连改都不用改。你不用担心路径是 `/` 还是 `\`，不用管文件名是 GBK 还是 UTF-8，Qt 都帮你处理好了。

这一篇我们要做的是：把 Qt 的文件 IO 体系摸透，从最简单的读写到一个完整的文件浏览器雏形，都能搞定。

## 2. 环境说明

本篇基于 Qt 6.9.1，所有文件 IO 类都在 QtCore 模块里——`QFile`、`QDir`、`QFileInfo`、`QTextStream`、`QDataStream` 都在 `Qt6::Core` 下面，不需要额外链接其他模块。

## 3. 核心概念讲解

### 3.1 QFile —— 文件读写的瑞士军刀

QFile 是 Qt 里最基本的文件操作类，继承自 QIODevice。它可以读写文本文件、二进制文件，还能直接通过路径操作。

先看一个最基本的写文件：

```cpp
// 创建文件对象
QFile file("output.txt");

// 打开文件：只写 | 文本模式
if (file.open(QIODevice::WriteOnly | QIODevice::Text)) {
    // 写入数据
    file.write("Hello, Qt!\n");

    // 记得关闭
    file.close();
}
```

这里有几个细节需要说清楚。`open()` 的参数是标志位（flag）的组合，用 `|` 连接。常用的标志位包括：`QIODevice::ReadOnly` 只读、`QIODevice::WriteOnly` 只写、`QIODevice::ReadWrite` 读写、`QIODevice::Append` 追加模式、`QIODevice::Truncate` 打开时清空文件、以及 `QIODevice::Text` 文本模式。其中 `Text` 标志在跨平台时特别重要——Windows 用 `\r\n` 换行，Linux 用 `\n`，开了 Text 模式 Qt 会自动转换。

你可以想一下：`QIODevice::WriteOnly | QIODevice::Append` 和 `QIODevice::WriteOnly | QIODevice::Truncate` 有什么区别？答案是 `Append` 会在文件末尾追加内容，不删除原有内容，而 `Truncate` 会清空文件后再写入，原有内容全部丢失。这两个模式的行为完全相反，用错了就是一场灾难。

读取文件也很简单：

```cpp
QFile file("input.txt");

if (file.open(QIODevice::ReadOnly | QIODevice::Text)) {
    // 一次性读取全部内容
    QByteArray allData = file.readAll();

    // 或者逐行读取
    while (!file.atEnd()) {
        QByteArray line = file.readLine();
        qDebug() << line.trimmed();  // 去掉末尾的换行符
    }

    file.close();
}
```

`readAll()` 会把整个文件塞进内存，适合小文件。大文件建议用 `readLine()` 或者定长 `read()`。

这里要特别强调一件事：永远检查 `open()` 的返回值，它是 `bool`，不是 void。文件不存在或权限不足的时候 `open()` 会返回 `false`，如果你不检查就直接读，拿到的就是空数据，后面的代码可能一脸懵逼地报错，你还不知道问题出在哪里。正确的做法是在 `open()` 之后判断返回值，失败了就打印 `file.errorString()` 看看到底怎么回事。

### 3.2 QTextStream —— 文本流的优雅

QFile 直接操作 `QByteArray` 有点原始，读写文本文件推荐用 `QTextStream`。它支持流式操作，还能自动处理编码。

```cpp
QFile file("config.txt");

if (file.open(QIODevice::WriteOnly | QIODevice::Text)) {
    QTextStream out(&file);

    // 设置编码（默认是系统编码）
    out.setEncoding(QStringConverter::Utf8);

    // 流式写入
    out << "Server = 192.168.1.1\n";
    out << "Port = " << 8080 << "\n";
    out << "Debug = " << true << "\n";

    // 可以直接写 QString
    QString message = "Hello, 世界";
    out << message << "\n";

    file.close();
}
```

读取同样方便：

```cpp
QFile file("config.txt");

if (file.open(QIODevice::ReadOnly | QIODevice::Text)) {
    QTextStream in(&file);
    in.setEncoding(QStringConverter::Utf8);

    // 逐行读取
    while (!in.atEnd()) {
        QString line = in.readLine();
        qDebug() << line;
    }

    file.close();
}
```

`QTextStream` 的强大之处在于它像 C++ 的 `iostream` 一样支持 `<<` 和 `>>` 操作符，并且能正确处理 Unicode。

这里有个细节要注意：Qt 6 里编码设置用 `setEncoding()`，而 Qt 5 用的是 `setCodec()`。如果你在旧教程里看到 `setCodec()`，那是 Qt 5 的写法。

跨平台开发的时候，换行符混乱是另一个经典坑。在 Windows 下写入 `"Line1\nLine2\n"`，然后到 Linux 下读取，发现多了 `\r`。解决办法就是打开文件时加上 `QIODevice::Text` 标志让 Qt 自动处理换行符，或者写入时用 `Qt::endl` 代替硬编码的 `\n`。别自己硬编码换行符，跨平台一定会出问题。

### 3.3 QDir —— 目录操作的指挥官

QDir 用于目录操作：创建、删除、遍历、过滤。

```cpp
// 创建目录
QDir dir;
if (!dir.exists("data")) {
    dir.mkpath("data/subdir");  // mkpath 会创建所有必要的父目录
}

// 遍历目录
QDir dataDir("data");
dataDir.setFilter(QDir::Files | QDir::NoDotAndDotDot);  // 只要文件，不要 . 和 ..
dataDir.setSorting(QDir::Name | QDir::Reversed);       // 按名称倒序

QFileInfoList fileList = dataDir.entryInfoList();
for (const QFileInfo &fileInfo : fileList) {
    qDebug() << fileInfo.fileName() << fileInfo.size();
}

// 用通配符过滤
dataDir.setNameFilters(QStringList() << "*.txt" << "*.md");
QStringList textFiles = dataDir.entryList();
```

`mkpath()` 和 `mkdir()` 的区别是：`mkpath()` 会递归创建父目录，`mkdir()` 只创建最后一级。所以当你需要创建 `data/subdir/deep` 这种多层目录时，用 `mkpath()` 一步到位，`mkdir()` 只能一级一级创建。

你可以试着想一下：如果要递归删除一个目录及其所有内容，QDir 的哪个方法能做到？提示一下，三个字母——答案是 `removeRecursively()`，比如 `dir.removeRecursively()` 就能把整个 `temp` 目录连带里面的所有文件和子目录一起删掉。

### 3.4 QFileInfo —— 文件元数据的百科全书

QFileInfo 不是一个用来读写的类，而是用来获取文件信息的：大小、修改时间、权限、路径等。

```cpp
QFileInfo fileInfo("data/config.txt");

// 基本信息
qDebug() << "文件名:" << fileInfo.fileName();        // config.txt
qDebug() << "完整路径:" << fileInfo.absoluteFilePath();
qDebug() << "大小:" << fileInfo.size() << "字节";
qDebug() << "是否可读:" << fileInfo.isReadable();
qDebug() << "是否可写:" << fileInfo.isWritable();
qDebug() << "创建时间:" << fileInfo.birthTime().toString();
qDebug() << "修改时间:" << fileInfo.lastModified().toString();

// 路径操作
qDebug() << "目录名:" << fileInfo.path();            // data
qDebug() << "后缀名:" << fileInfo.suffix();          // txt
qDebug() << "完整后缀:" << fileInfo.completeSuffix(); // 对于 tar.gz 会是 tar.gz
```

QFileInfo 会缓存文件信息，如果你需要实时更新的信息，要调用 `refresh()`。

```cpp
QFileInfo fileInfo("data.txt");
qint64 size1 = fileInfo.size();

// ... 文件可能被外部修改 ...

fileInfo.refresh();  // 刷新缓存
qint64 size2 = fileInfo.size();
```

### 3.5 QDataStream —— 二进制数据的序列化利器

QTextStream 适合人类阅读的文本，QDataStream 适合机器读写二进制数据。它最大的优势是能直接序列化 Qt 的基本类型和容器。

```cpp
// 写入二进制数据
QFile file("data.bin");
if (file.open(QIODevice::WriteOnly)) {
    QDataStream out(&file);

    // 写入各种类型
    out << 42;                    // int
    out << 3.14;                  // double
    out << QString("Hello");      // QString
    out << QByteArray("ABC");     // QByteArray

    // 也可以写容器
    QList<int> numbers = {1, 2, 3, 4, 5};
    out << numbers;

    file.close();
}

// 读取二进制数据
QFile file2("data.bin");
if (file2.open(QIODevice::ReadOnly)) {
    QDataStream in(&file2);

    int intValue;
    double doubleValue;
    QString stringValue;
    QByteArray byteArrayValue;
    QList<int> numbers;

    // 按写入顺序读取
    in >> intValue;
    in >> doubleValue;
    in >> stringValue;
    in >> byteArrayValue;
    in >> numbers;

    qDebug() << intValue << doubleValue << stringValue << numbers;

    file2.close();
}
```

QDataStream 会自动处理字节序（大端/小端），你不用担心跨平台的问题。

但这里有个非常关键的点：QDataStream 的读写顺序必须严格一致。写入时 `out << a << b << c;`，读取时必须一模一样地 `in >> a >> b >> c;`，顺序不能乱。如果顺序搞反了，读出来的数据全是错的，程序可能崩溃或产生莫名其妙的结果。QDataStream 是强类型、强顺序的，写什么读什么，这条规则没有例外。

### 3.6 跨平台路径处理

Qt 6 里已经统一用 `QString` 处理路径，推荐使用以下方式拼接路径：

```cpp
// Qt 6 推荐方式
QString path = QDir::homePath() + "/data/config.txt";

// 或者用 QDir::separator()
QString path2 = "data" + QDir::separator() + "config.txt";

// 最干净的方式 —— 静态函数
QString path3 = QDir::cleanPath("data/../data/config.txt");  // 会变成 data/config.txt
```

获取系统标准路径：

```cpp
qDebug() << "当前工作目录:" << QDir::currentPath();
qDebug() << "用户主目录:" << QDir::homePath();
qDebug() << "临时目录:" << QDir::tempPath();
qDebug() << "根目录:" << QDir::rootPath();
```

来看一段有点意思的代码。下面这段代码假设在 Linux 上运行，你觉得会发生什么？

```cpp
QFile file("C:/data/config.txt");
if (file.open(QIODevice::ReadOnly)) {
    qDebug() << "打开成功";
}
```

问题在于硬编码了 Windows 路径风格。在 Linux 上，`"C:/data/config.txt"` 实际上是一个合法的相对路径文件名——Linux 不认识 `C:` 盘符，所以它会尝试在当前目录下找名为 `C:` 的目录下面的文件。大概率找不到。正确的做法是使用 `QDir::homePath()` 或相对路径，避免硬编码绝对路径，让 Qt 帮你处理跨平台的路径差异。

## 4. 综合示例：简单的日志文件管理

把前面学的串起来，做一个简单的日志文件管理：

```cpp
class LogManager {
public:
    LogManager(const QString &logDir) {
        QDir dir;
        if (!dir.exists(logDir)) {
            dir.mkpath(logDir);
        }
        m_logDir = logDir;
    }

    void writeLog(const QString &message) {
        QString fileName = m_logDir + "/log_" +
                          QDate::currentDate().toString("yyyy-MM-dd") + ".txt";

        QFile file(fileName);
        if (file.open(QIODevice::WriteOnly | QIODevice::Append | QIODevice::Text)) {
            QTextStream out(&file);
            out << QDateTime::currentDateTime().toString("hh:mm:ss")
                << " - " << message << "\n";
            file.close();
        }
    }

    QStringList readTodayLogs() {
        QString fileName = m_logDir + "/log_" +
                          QDate::currentDate().toString("yyyy-MM-dd") + ".txt";

        QFile file(fileName);
        QStringList logs;

        if (file.open(QIODevice::ReadOnly | QIODevice::Text)) {
            QTextStream in(&file);
            while (!in.atEnd()) {
                logs << in.readLine();
            }
            file.close();
        }

        return logs;
    }

private:
    QString m_logDir;
};
```

## 5. 练习项目

练习项目：简易文件浏览器。

我们要做一个命令行文件浏览器，用户输入路径后，程序列出该目录下的所有文件和子目录，并显示每个文件的大小和修改时间。用户可以选择进入子目录或返回上级目录。

完成标准是这样的：程序启动时显示当前目录；支持命令 `cd 目录名` 进入目录、`cd ..` 返回上级、`ls` 列出当前目录、`exit` 退出；列表显示文件名、大小（字节）和修改时间；目录和文件用不同的标识符区分（比如 `[DIR]` 和 `[FILE]`）；同时要处理错误输入，比如目录不存在的情况。

几个实现提示：用 `QDir::entryInfoList()` 获取文件信息列表，用 `QFileInfo::isDir()` 区分目录和文件，用 `QDir::setCurrent()` 改变当前目录，主循环用 `while (true)` 读取用户输入，遇到 `exit` 跳出。

## 6. 官方文档参考

[Qt 文档 · QFile](https://doc.qt.io/qt-6/qfile.html) -- 文件读写的核心类

[Qt 文档 · QTextStream](https://doc.qt.io/qt-6/qtextstream.html) -- 文本流操作

[Qt 文档 · QDataStream](https://doc.qt.io/qt-6/qdatastream.html) -- 二进制序列化

[Qt 文档 · QDir](https://doc.qt.io/qt-6/qdir.html) -- 目录操作与遍历

[Qt 文档 · QFileInfo](https://doc.qt.io/qt-6/qfileinfo.html) -- 文件元信息查询

*（链接已验证，2026-03-17 可访问）*

---

到这里就大功告成了！Qt 的文件 IO 体系其实不复杂，关键是用对工具：文本用 QTextStream，二进制用 QDataStream，目录操作用 QDir，信息查询用 QFileInfo。下一篇我们进入多线程的世界，看看 Qt 是如何优雅地处理并发编程的。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## 进阶：文件IO进阶：序列化与文件监控


### 1. 前言 / 会读写文件只是起点

说实话，入门篇里我们聊了 QFile 读写、QTextStream 文本流、QDir 目录操作这些基本功，日常写个小工具已经够用了。但真正到了正经项目里，光会读写文本文件是远远不够的。你需要把一堆自定义结构体存到磁盘上再读回来——这叫序列化；你需要监控某个配置文件被外部修改了然后自动重载——这叫文件监控；你需要在写入文件时保证哪怕突然断电也不会损坏数据——这叫原子写入；你还需要处理几个 GB 的大文件而内存只有几百 MB——这时候内存映射文件就是救命稻草。这些进阶能力，就是我们今天要啃的骨头。

笔者之前做一个数据分析工具的时候踩了一堆让人血压拉满的坑：用 QDataStream 存了一堆数据，Qt 升级之后格式变了，老数据全读不出来了；用 QFileSystemWatcher 监控日志目录，Windows 上好好的到了 Linux 上疯狂触发重复信号；写文件写一半程序崩了，配置文件变成零字节，下次启动直接读了个寂寞。这些坑，一个比一个阴险，我们今天一个一个填上。

### 2. 环境说明

本篇基于 Qt 6.5+、CMake 3.26+、C++17 标准。所有文件 IO 相关类都在 QtCore 模块中，不需要额外链接其他模块。QDataStream 的版本策略在 Qt 5 到 Qt 6 的迁移中发生了一些变化，如果你的项目还停留在 Qt 5，版本兼容的处理方式有所不同但核心思路相通。

### 3. 核心概念讲解

#### 3.1 QDataStream 二进制序列化——版本兼容策略

入门篇我们演示了 QDataStream 的基本读写，但没展开讨论一个极其关键的问题：你写入的数据格式和你读取的数据格式必须完全匹配，不只是字段顺序，还包括 Qt 内部的序列化编码方式。而 Qt 的序列化编码在不同大版本之间是会变的——比如 Qt 5.6 中 QString 的序列化方式和 Qt 5.15 不一样，Qt 6.x 又有新的调整。如果你的程序用 Qt 5.15 写了数据，升级到 Qt 6 之后用默认设置去读，大概率读到一堆乱码。

解决方案就是 `QDataStream::setVersion()`。这个方法指定序列化时使用的二进制协议版本，确保读写两端使用相同的编码规则。

```cpp
// 写入端
QFile file("data.bin");
file.open(QIODevice::WriteOnly);
QDataStream out(&file);
out.setVersion(QDataStream::Qt_6_0);  // 锁定版本
out << QString("hello") << 42 << 3.14;

// 读取端（即使 Qt 版本升级，只要 setVersion 相同就能正确读取）
QFile file("data.bin");
file.open(QIODevice::ReadOnly);
QDataStream in(&file);
in.setVersion(QDataStream::Qt_6_0);  // 必须与写入时相同
QString s;
int i;
double d;
in >> s >> i >> d;
```

工程实践中的最佳做法是：在程序的第一版就确定 QDataStream 版本号，然后用常量定义它。后续版本即使 Qt 升级了，只要 setVersion 不变，旧数据永远能正确读取。如果确实需要变更数据格式，可以新增一个文件头标识来区分新旧格式。

更进一步，建议在文件开头写入一个自定义的魔数和版本号，这样即使文件被误用其他程序打开，也能在读取前检测出来。

#### 3.2 QFileSystemWatcher——文件监控的跨平台陷阱

QFileSystemWatcher 提供了跨平台的文件和目录变更监控能力。它的 API 非常简单：`addPath()` 添加监控路径，`fileChanged()` 和 `directoryChanged()` 信号通知变更。但这个看似简单的接口背后藏着大量的跨平台差异。

在 Linux 上，QFileSystemWatcher 底层使用 inotify。inotify 的事件粒度很细，一个文件的修改可能触发多次 fileChanged 信号（写入数据是一次，更新文件元数据是一次，关闭文件又是一次）。如果你在槽函数里直接重新读取文件内容，可能会读到写入了一半的不完整数据。

在 Windows 上，底层使用 ReadDirectoryChangesW。Windows 对文件修改通常只触发一次通知，但如果修改是由某些编辑器（比如 Vim）完成的，Vim 可能采用「写入新文件 + 删除旧文件 + 重命名」的策略，这会导致 QFileSystemWatcher 认为旧文件被删除了，停止监控——然后你再修改文件就收不到通知了。

在 macOS 上，底层使用 kqueue。kqueue 的行为和 inotify 类似，但对某些文件系统（特别是网络挂载的卷）可能不触发通知。

解决方案是：收到 fileChanged 信号后，不要立即处理，而是启动一个短延迟定时器（比如 300ms），把同一文件的多次通知合并为一次处理。处理完后重新调用 `addPath()` 确保监控没有被取消。

#### 3.3 原子写入——断电安全的数据保存

当你用普通的 QFile 写入文件时，如果在写入过程中程序崩溃或断电，文件可能处于不一致的状态——旧数据已经被截断但新数据还没写完。对于配置文件来说，这意味着下次启动时读到的是一个损坏的文件，程序无法正常工作。

原子写入的核心思路是：不直接写入目标文件，而是先写入一个临时文件，写入完成后用 rename 操作替换目标文件。rename 在 POSIX 系统上是原子的——要么成功替换，要么保持原样，不存在中间状态。

```cpp
bool atomic_write(const QString& targetPath, const QByteArray& data)
{
    QString tempPath = targetPath + ".tmp";

    // 第一步：写入临时文件
    QFile tempFile(tempPath);
    if (!tempFile.open(QIODevice::WriteOnly)) {
        return false;
    }
    if (tempFile.write(data) != data.size()) {
        tempFile.remove();
        return false;
    }
    tempFile.close();

    // 第二步：确保数据刷到磁盘
    // fsync 保证即使断电，临时文件的数据也不会丢失
    #ifdef Q_OS_UNIX
    int fd = open(tempPath.toUtf8().constData(), O_RDONLY);
    if (fd >= 0) {
        fsync(fd);
        close(fd);
    }
    #endif

    // 第三步：原子替换
    QFile::remove(targetPath);
    return QFile::rename(tempPath, targetPath);
}
```

现在有一道思考题。上面的代码在 Windows 上有什么问题？提示：Windows 上如果目标文件正在被其他进程使用，`QFile::remove()` 会失败。如何改进？

答案是：Windows 上需要用 `MoveFileEx` 配合 `MOVEFILE_REPLACE_EXISTING` 标志来原子替换文件。Qt 6 的 `QFile::rename()` 在 Windows 上已经使用了这个标志，所以如果你用的是 Qt 6，直接用 `QFile::rename()` 即可。但 Qt 5 的行为不同，需要手动处理。

#### 3.4 内存映射文件——大文件处理的利器

当你需要处理几个 GB 的大文件时，逐行读取可能太慢，一次性 readAll 内存又撑不住。这时候内存映射文件（mmap）就是最佳选择。QFile 提供了 `map()` 和 `unmap()` 方法，直接把文件内容映射到进程的虚拟地址空间中。映射后你就可以像访问内存数组一样访问文件内容，操作系统负责按需加载页面，不需要你手动管理缓冲区。

```cpp
QFile file("large_data.bin");
file.open(QIODevice::ReadOnly);

// 映射前 1GB（或者全部）
uchar* data = file.map(0, qMin(file.size(), qint64(1024 * 1024 * 1024)));
if (data) {
    // 直接用指针访问文件内容，零拷贝
    // 操作系统按需加载页面，不需要手动 read()
    quint32 value = *reinterpret_cast<quint32*>(data + offset);

    file.unmap(data);
}
```

内存映射的限制是：32 位进程的地址空间只有 2-3 GB，无法映射超过这个大小的文件。64 位进程没有这个限制，但映射过大的文件可能导致虚拟内存耗尽。工程实践中的建议是：按区域映射（每次映射几百 MB），处理完后 unmap 再映射下一个区域。

### 4. 踩坑预防

第一个坑是 QDataStream 版本号不一致导致数据损坏。前面详细讲过了，但后果必须强调——不是读到乱码那么简单，而是可能读到「看起来正常但实际是错误的数据」。比如一个 double 值的字节序被错误解析，你可能得到一个「合理」的数值但完全不正确。解决方案是在文件头写入魔数和版本号，读取时先校验再解析。

第二个坑是 QFileSystemWatcher 在某些编辑器下丢失监控。前面也讲过了。后果是配置文件被修改了但程序没有收到通知，用户以为配置已生效但实际还是旧值。解决方案是收到 fileChanged 后总是重新 addPath，并用延迟合并策略避免处理不完整的写入。

第三个坑是内存映射文件忘记 unmap 导致文件被锁定。在 Windows 上，被映射的文件无法被其他进程删除或修改。如果你的程序映射了一个文件但忘记 unmap，这个文件就会一直被锁定，直到程序退出。后果是用户无法删除或替换该文件，程序也无法再次写入同一个文件。解决方案是用 RAII 模式管理映射——构造时 map，析构时 unmap，或者使用 `std::unique_ptr` 配合自定义 deleter。

### 5. 练习项目

练习项目：断电安全的配置管理器。我们要实现一个配置文件管理类，支持原子写入、版本化序列化和文件变更监控。

具体要求是：ConfigManager 类提供 load() 和 save() 方法，内部使用 QDataStream 序列化，文件头包含魔数和版本号。save() 使用原子写入策略（写临时文件 + rename）。启动 QFileSystemWatcher 监控配置文件，外部修改时自动重载并用信号通知调用方。完成标准是：写入过程中 kill 程序后配置文件不损坏、Qt 升级后旧配置文件仍可正确读取、外部编辑器修改配置后程序自动检测到变更。

提示几个关键点：魔数用自定义的 4 字节标记（比如 "ACFG"），QDataStream 版本用常量定义，原子写入用临时文件 + rename，文件监控用延迟合并策略。

### 6. 官方文档参考链接

[Qt 文档 · QDataStream](https://doc.qt.io/qt-6/qdatastream.html) -- 二进制序列化类参考

[Qt 文档 · QFileSystemWatcher](https://doc.qt.io/qt-6/qfilesystemwatcher.html) -- 文件系统监控

[Qt 文档 · QFile](https://doc.qt.io/qt-6/qfile.html) -- 文件操作类（含 map/unmap）

---

到这里，文件 IO 的进阶知识就全部拆完了。版本化序列化、跨平台文件监控、原子写入、内存映射——这些是处理工程级文件操作的必备技能。下一篇我们来看 JSON 和 XML 的进阶处理：流式解析大文件和 CBOR 二进制格式。
