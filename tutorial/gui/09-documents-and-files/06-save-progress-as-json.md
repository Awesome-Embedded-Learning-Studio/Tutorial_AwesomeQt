---
title: "用 JSON 保存阅读进度，遇到旧字段和坏数据时怎样恢复"
description: "咱们把阅读进度写成一份 JSON 文件，读的时候给每个字段备好默认值，旧版程序写的文件和被截断的文件都有各自的去处。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 用 JSON 保存阅读进度，遇到旧字段和坏数据时怎样恢复

字号已经由 `QSettings` 管起来了，这一篇轮到咱们要照顾的另一类数据：阅读进度。您正在读一本书，读到了第 128 页，还存了一枚书签，您当然希望关掉程序再打开，咱们还能把您送回这一页接着读。这样的数据比一个字号要大一点，里头装的是书名、页码和一组书签，咱们把它装进 JSON 格式正好合适，咱们把键值对交给 `QJsonObject` 收，列表的事则交给 `QJsonArray`，而 `QJsonDocument` 负责把整棵结构变成文本，咱们再照本卷第 4 篇的办法用 `QFile` 写进文件。您带着本卷第 1 篇的 `QSettings` 经验过来就够了，写入的思路是相通的。这一篇真正的新问题在恢复上：文件可能是上一版程序写的，字段少了几个，也可能是哪次写入写了一半断掉的，整个文件根本不是合法的 JSON。您读完之后，手里就有了这样一个小程序，它把四种情况都走了一遍，每一种读出什么、退到哪一步，输出里都给了答案。

## 写出一份进度文件

写入这一头没什么意外，咱们把数据一层层码进 `QJsonObject`，交给 `QJsonDocument` 变成了文本，再照本卷第 4 篇的办法用 `QFile` 写出去。演示工程咱们叫它 save-progress-json，建在您自己的工作目录里，写入的函数是这样：

```cpp
bool saveProgress(const QString& path, const QString& book, int page,
                  const QStringList& bookmarks)
{
    QJsonObject root;
    root.insert(QStringLiteral("format"), 1);
    root.insert(QStringLiteral("book"), book);
    root.insert(QStringLiteral("page"), page);
    QJsonArray marks;
    for (const QString& mark : bookmarks) {
        QJsonObject one;
        one.insert(QStringLiteral("title"), mark);
        marks.append(one);
    }
    root.insert(QStringLiteral("bookmarks"), marks);
    QFile file(path);
    if (!file.open(QIODevice::WriteOnly)) {
        report(QFileInfo(path).fileName(), QStringLiteral("写入失败，") + file.errorString());
        return false;
    }
    file.write(QJsonDocument(root).toJson());
    return true;
}
```

里头有一个字段您值得多看一眼：`format`，它是咱们给进度文件自己定的版本编号，值咱们定为 1。哪一天您给进度加了新字段，比如您想给每枚书签加备注，读旧文件的代码还能照常工作，因为读的那一头认得编号 1 该怎么处理。写文件这个动作也可能失败的，磁盘满了、目录没了都算，`open` 返回 false 的时候咱们如实报告，函数也返回了 false，这个返回值调用它的窗口要用，本卷后面的几篇会接上它。

## 读的时候，每一步都可能退

读的那一头才是这一篇的正题。咱们把读文件能遇到的事归成四类，归好了再看：文件压根不在的算头一类。文件在但不是合法 JSON 的算第二类。内容是合法 JSON 但版式不是咱们这个程序写的算第三类。文件没问题但字段缺了的算第四类。咱们让 `loadProgress` 走一条从外往里的检查线，每一步过不了就停下来报告，按没有进度的路子处理，界面也就退回了第一页：

```cpp
// 返回 false 表示文件不能当进度读，调用方按没有进度处理
bool loadProgress(const QString& path)
{
    const QString name = QFileInfo(path).fileName();
    QFile file(path);
    if (!file.open(QIODevice::ReadOnly)) {
        report(name, QStringLiteral("打不开，按没有进度处理，") + file.errorString());
        return false;
    }
    QJsonParseError parse_error;
    const QJsonDocument doc = QJsonDocument::fromJson(file.readAll(), &parse_error);
    if (parse_error.error != QJsonParseError::NoError || !doc.isObject()) {
        report(name, QStringLiteral("解析失败，位置 ") + QString::number(parse_error.offset)
                         + QStringLiteral("，") + parse_error.errorString()
                         + QStringLiteral("，按没有进度处理"));
        return false;
    }
    const QJsonObject root = doc.object();
    const int format = root.value(QStringLiteral("format")).toInt(0);
    if (format != 1) {
        report(name, QStringLiteral("格式编号是 ") + QString::number(format)
                         + QStringLiteral("，不是本程序写的，按没有进度处理"));
        return false;
    }
    const int page = root.value(QStringLiteral("page")).toInt(1);
    const QString book = root.value(QStringLiteral("book")).toString(QStringLiteral("未命名"));
    QStringList titles;
    const QJsonArray marks = root.value(QStringLiteral("bookmarks")).toArray();
    for (const QJsonValue& value : marks) {
        titles.append(value.toObject().value(QStringLiteral("title")).toString());
    }
    report(name, QStringLiteral("读到《") + book + QStringLiteral("》第 ")
                     + QString::number(page) + QStringLiteral(" 页，书签 ")
                     + (titles.isEmpty() ? QStringLiteral("无") : titles.join(QStringLiteral("、"))));
    return true;
}
```

`fromJson` 接一个 `QJsonParseError` 类型的出参，解析要是失败了，它的 `errorString()` 和 `offset` 会把话说清，前者是错误的文字说明，后者是出错的字节位置，咱们把两个都原样报告给用户，不吞掉它的任何一个字。字段这一层用的是带默认值的取法，`toInt(1)`、`toString(QStringLiteral("未命名"))` 走的都是同一个路数。字段缺了或者类型不对，`QJsonObject::value` 就给回一个 Undefined 的占位值，取数函数认出它不是数的时候，就交给咱们给的默认值。书签列表也是同样的待遇，`toArray()` 拿不到列表的话就给回空列表，咱们一行书签都不会丢。

main 里头备了五份文件，一份好的由 `saveProgress` 写出来，一份旧版程序写的（里头只有书名和页码，缺了 `bookmarks`，而 `format` 字段也没有），一份写到一半断掉的（内容是 `{"book":"红楼梦","page":`，停在冒号就没有了），一份只有 `{"format":1}` 的光杆文件，还有一份不存在的，咱们把它们逐个交给 `loadProgress`。咱们机器上的输出是这样：

```text
progress.json: 读到《三国演义》第 128 页，书签 桃园结义
old.json: 格式编号是 0，不是本程序写的，按没有进度处理
broken.json: 解析失败，位置 27，unterminated object，按没有进度处理
minimal.json: 读到《未命名》第 1 页，书签 无
missing.json: 打不开，按没有进度处理，No such file or directory
```

五行都归了位，咱们带您逐行认一遍。旧版式的处境您想想会发生在谁身上：老用户升级到新程序，进度文件还是老版式的。咱们退回“没有进度”是保底的做法，文件还好好地在磁盘上，进度丢了可以再翻回去。光杆文件的那一行是第四类的实证，`format` 认下了它，缺掉的字段各自退回了咱们给的默认值，页码落回了咱们给的 1，书名落回了“未命名”，书签栏里咱们看到的是空的。您愿意做得更体贴的话，可以在认出旧版式之后写一个兼容的读取函数，把能搬的字段搬进新版式，这个决定权在您手里。要紧的是程序得认得出“这不是程序认得的版式”，而不是拿着默认值悄悄装作一切正常。位置 27 那个数字是出错的字节偏移，跟着文件的内容走，您自己造的坏文件报的位置会是别的数。

## 官方文档参考

行为笔者按 Qt 6.9.1 的文档与源码核对过，代码笔者在 Qt 6.12.0（Linux）上编译并运行过。下列文档笔者都打开看过：

- [Qt 文档 · QJsonDocument](https://doc.qt.io/qt-6/qjsondocument.html)：`fromJson` 的解析流程与 `toJson` 的输出格式。
- [Qt 文档 · QJsonParseError](https://doc.qt.io/qt-6/qjsonparseerror.html)：`errorString()` 与 `offset` 的含义。
- [Qt 文档 · QJsonObject](https://doc.qt.io/qt-6/qjsonobject.html)：`value` 对缺失字段返回 Undefined 的说明。
