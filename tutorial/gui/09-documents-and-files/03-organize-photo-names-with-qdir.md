---
title: "用 QDir 和 QFileInfo 整理一批照片的文件名"
description: "咱们拿 QDir 扫描样例目录、用 QFileInfo 拆路径分量，把空格和大小写乱掉的文件名整理成计划、预览一遍再动手改名。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 用 QDir 和 QFileInfo 整理一批照片的文件名

您的相册目录要是见过相机和手机导出来的照片，就知道文件名能乱成什么样，空格夹在名字的中间，扩展名有的大写了有的还小写着。咱们这一篇拿 Qt 把它们理顺，扫描目录用的是 `QDir`，它是 Qt 里管目录列表的类，看清单个文件用的是 `QFileInfo`，它把一个路径的文件名、目录、后缀各个分量拆给您看。改名的计划咱们摆出来预览一遍，您点头之后才动手。您读完之后，手里有一个能把样例目录整批改名的程序，而且改哪些、为什么这样改，每一步都有日志给您对。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 扫描目录，把排序的真相看清楚

样例目录咱们在正文里给您，咱们要建的一共是六个文件，您建一个 `photos` 目录把它们放进去，内容随便写上几字节的就行：

```text
IMG_20210901.jpg
photo (1).jpg
photo (2).jpg
photo (10).jpg
打卡 秀.JPG
notes.tar.gz
```

扫描的入口是 `entryInfoList`，它返回的是一串 `QFileInfo`，咱们的程序跑出来的顺序笔者原样贴在下面：

```text
scan: 6 entries
scan: IMG_20210901.jpg (5 bytes)
scan: notes.tar.gz (5 bytes)
scan: photo (1).jpg (5 bytes)
scan: photo (10).jpg (5 bytes)
scan: photo (2).jpg (5 bytes)
scan: 打卡 秀.JPG (5 bytes)
```

`photo (10)` 排在了 `photo (2)` 的前面，这一点值得您多看一眼。咱们给的排序旗子是 `QDir::Name`，它按名字的字典序排，字符 `1` 在字典里的位置比 `2` 靠前，所以 `(10)` 就排到了 `(2)` 的前头。文件管理器按名称排出来的顺序，您当场拿自己的目录排一遍就能对上它。您想按数字大小排的话，就得咱们自己把编号抽出来比，咱们这一篇不展开，知道陷阱在哪儿就够了。过滤的旗子咱们给的是 `QDir::Files`，它只要文件、把目录滤掉了，`.` 和 `..` 特殊项也没有进咱们的列表：

```cpp
const QFileInfoList entries = photos.entryInfoList(QDir::Files, QDir::Name);
```

头一个参数就是过滤的旗子，您要文件、要目录还是要隐藏文件，都靠它组合了出来。您只要文件名列表的话，`entryList` 给的是名字串，咱们要拿每个文件的分量，所以用带 `Info` 的这个版本，一遍就把对象拿到手了。

## QFileInfo 把一个路径分成几个分量

`notes.tar.gz` 这个文件是咱们特意放进样例里的，它的分量咱们打印了一行：

```text
components: absolutePath=/tmp/gui-snippets-batch5/organize-photo-names-with-qdir/photos, fileName=notes.tar.gz, baseName=notes, completeBaseName=notes.tar, suffix=gz, completeSuffix=tar.gz
```

路径是笔者机器上的，随机器而异，您看的是分量之间的关系。`fileName` 给的是带后缀的整个名字，`absolutePath` 给的是它住着的目录，文件名是没有带的，拼上了 `fileName` 才是 `absoluteFilePath` 的完整路径。真正容易看错的是后缀这一对，`suffix` 给的是最后一个点后面的 `gz`，`completeSuffix` 给的是 `tar.gz` 这样的全部后缀，而 `baseName` 和 `completeBaseName` 跟它们是一对镜像，前者的边界是第一个点，给出了 `notes`，后者给的是 `notes.tar`。您整理文件名的时候要认准自己用的是哪一个，拿错了的话，`.tar.gz` 文件会被您改出奇怪的名字。改名的候选咱们用的是 `completeBaseName`，空格就是在这里头被换掉的：

```cpp
static QString plannedName(const QFileInfo& info)
{
    QString base = info.completeBaseName();
    QString suffix = info.completeSuffix();
    base.replace(u' ', u'_');
    return base + u'.' + suffix.toLower();
}
```

## 计划摆出来预览，点头之后再动手

批量改名的危险在于它一把就动了一整个目录，所以咱们的程序分成两步，第一步咱们只算名字不动文件，把计划打印出来给您看：

```text
plan preview:
plan: IMG_20210901.jpg -> IMG_20210901.jpg
plan: photo (1).jpg -> photo_(1).jpg
plan: photo (10).jpg -> photo_(10).jpg
plan: photo (2).jpg -> photo_(2).jpg
plan: 打卡 秀.JPG -> 打卡_秀.jpg
```

`notes.tar.gz` 咱们跳过了，它是分量演示用的，不在咱们的整理范围里。`IMG_20210901.jpg` 的计划跟原名一样，新名字算出来等于旧名字的文件，动手那一步会被咱们跳掉，白改的一次都没有。真正的改名字段是这个判断加上一次 `QFile::rename`：

```cpp
const QString target = plannedName(info);
if (target == info.fileName())
    continue;
QFile::rename(info.absoluteFilePath(), photos.filePath(target));
```

`rename` 还有一个行为咱们替您试过了，目标名要是已经存在了，它返回的是 false，原来的文件一个字节都没有动，笔者拿两个内容不同的文件互相改名实测过，撞名的那一次返回 0，目标文件的内容还是旧的。撞名的风险就出在批量上，所以预览那一步您别嫌烦，计划的列表里要是出现了两个文件改成同一个名字，动手之前就该发现了。改名之后的列表咱们又扫了一遍：

```text
after rename:
after: IMG_20210901.jpg
after: notes.tar.gz
after: photo_(1).jpg
after: photo_(10).jpg
after: photo_(2).jpg
after: 打卡_秀.jpg
```

空格换成了下划线，大写的 `JPG` 归拢成了小写，整批的名字从目录里读出来干干净净。您想更稳一点的话，改名之前咱们把每个目标名拿 `exists()` 查一遍，遇上了同名目标的计划就在预览里标出来，用户的眼睛比函数的返回值更早看见问题。撞名还有一种藏得更深的形态，两个不同的旧名字算出了同一个新名字，`exists()` 您拿它查不到的，因为目标那时还不存在的，改名这一步动了手，重名才会在文件系统那里冒出来的。这一类咱们在算计划的时候就拦，咱们用一个集合就能办到：

```cpp
QSet<QString> planned;
for (const QFileInfo& info : entries) {
    const QString target = plannedName(info);
    if (planned.contains(target))
        std::fprintf(stderr, "plan: %s 计划里出现了重名\n", target.toUtf8().constData());
    planned.insert(target);
}
```

扫一遍的计划要是报了这行，咱们就停下手，把算新名字的函数改到不再撞为止，比您改完半批再回滚体面得多。过滤这一头还有个顺手的工具您用得上，`setNameFilters` 拿着 `*.jpg` 这样的通配符去筛，样例里 `JPG` 大写的文件在笔者的实测（Qt 6.12.0，Linux）里也一并报了出来，加不加旗子对咱们都是同一份名单，您拿自己的样例目录验过再依赖它就好。`QDir::IgnoreCase` 管的是另一件事，它挂在排序的旗子里，管的是排序比大小写的方式，跟名字过滤不相干的，咱们别把它们混着用。

## 官方文档参考

排序旗子的字典序行为笔者实测过，`photo (10)` 排在了 `photo (2)` 的前面。改名遇上同名目标时返回 false、原来的文件不动，这个行为笔者也实测过。下列文档笔者都打开看过：

- [Qt 文档 · QDir](https://doc.qt.io/qt-6/qdir.html)：entryInfoList 的过滤旗子与排序旗子。
- [Qt 文档 · QFileInfo](https://doc.qt.io/qt-6/qfileinfo.html)：fileName、suffix、completeSuffix 各分量的分工。
- [Qt 文档 · QFile](https://doc.qt.io/qt-6/qfile.html)：rename 的返回值与撞名行为。
