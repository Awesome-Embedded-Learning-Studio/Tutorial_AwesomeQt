---
title: "配置目录、缓存和临时文件各放在哪里"
description: "咱们用 QStandardPaths 把配置、缓存、临时三类位置的路径打印出来，看看各自默认落在哪，再说说哪类数据进哪类目录、谁来清理它们。"
current_status:
  title: 教材已成稿
  detail: 第 17 章 · 第 9 节
  variant: published
---

# 配置目录、缓存和临时文件各放在哪里

第九卷咱们让 `QSettings` 把字号记进了用户目录，可那个文件到底落在了哪的，跟缓存、临时文件又该隔着多远的，这一篇来给您补上。`QStandardPaths` 是 Qt 给的问路工具，咱们问它三个位置：`AppConfigLocation`（应用的配置目录）、`CacheLocation`（缓存目录）、`TempLocation`（临时文件目录），把答案打印出来看看的，再把每一类该放什么、谁来清理，都说清楚了。您带着第九卷的偏好设置那点记忆来就够了。读完了以后，您手里会有一段能跑的问路代码，外加一张三类数据的去处清单。

## 问一次路，三个位置都到齐

问路的代码咱们写得很短的，`writableLocation()` 一个一个地问过去了：

```cpp
QCoreApplication::setOrganizationName(QStringLiteral("AwesomeQtReader"));
QCoreApplication::setApplicationName(QStringLiteral("reader-window"));
struct Item { QStandardPaths::StandardLocation type; const char* label; };
const Item items[] = {
    { QStandardPaths::AppConfigLocation, "AppConfigLocation（配置）" },
    { QStandardPaths::CacheLocation,     "CacheLocation（缓存）" },
    { QStandardPaths::TempLocation,      "TempLocation（临时文件）" },
};
for (const Item& item : items) {
    const QString path = QStandardPaths::writableLocation(item.type);
    std::fprintf(stderr, "%-28s %s\n", item.label,
                 path.isEmpty() ? "（系统给不出，要自己挑替代位置）" : qPrintable(path));
}
```

组织名和应用名要在问路以前设好了的，`AppConfigLocation` 的路径里有它们，不设的话，问出来的目录就缺了应用的归属。编译本篇工程用的是 Qt 6.12.0（Linux），`writableLocation` 的行为笔者按 Qt 6.9.1 的源码（`qtbase/src/corelib/io/qstandardpaths.cpp`）核对过。咱们机器上跑出来的路径是：

```text
AppConfigLocation（配置） /home/charliechen/.config/AwesomeQtReader/reader-window
CacheLocation（缓存）    /home/charliechen/.cache/AwesomeQtReader/reader-window
TempLocation（临时文件） /tmp
```

随机器而异。您在自己的电脑上跑，用户名那一截换成您的，macOS 和 Windows 上整条路径都会换了样子的。能对上的是结构：配置落在 `.config` 下应用自己的子目录里，缓存在 `.cache` 下同样是带着应用名的，临时文件就干脆是整个系统的 `/tmp` 了。

## 三类数据，三处去处

清单咱们照着路径摆。配置目录放的是用户定下来的东西，字号、窗口位置、上次打开的文件，丢了用户会不高兴的那一类，[第九卷的《用 QSettings 保存已经应用的字号，重新打开窗口核对》](/gui/09-documents-and-files/01-persist-applied-font-size)写进去的文件就住在这一层的（Linux 上 `QSettings` 的默认位置也是 `~/.config`，Qt 6.9.1 的源码 `qtbase/src/corelib/io/qsettings.cpp` 第 3409 行写着对照表，两家的根是一致的）。缓存目录放的是能重新算出来的东西的，缩略图、解析结果都在这一类里的。系统清理工具会动它们的，用户也可能是手动清空的，所以咱们写缓存文件的时候，得当它们是随时会消失的。临时目录放的是当下这会儿要用的东西，写完就该删的中间产物，`TempLocation` 给出的是全机共享的 `/tmp`，别的程序也看得见，敏感的内容就别往里放了。

> 配图待制作：咱们要画三类目录的去处对照图（对照：配置、缓存、临时三类数据各自的默认路径、丢失代价和清理责任）

`writableLocation()` 返回的路径有个文档里写明的特点（笔者核对的是 Qt 文档的 `QStandardPaths` 页），目录本身可能还不存在的，要咱们自己创建。写文件以前的，咱们用 `QDir::mkpath` 把目录建出来，这一步是别省的。

## 清理的分工

清理的责任咱们替您分好了。配置目录里的文件，程序自己是不动它的，升级的时候要迁移，那要等到第十八卷的[《Windows 与 Linux 的安装目录、用户权限和升级后设置迁移》](/gui/18-test-compat-deliver/11-install-dirs-permissions-migration)，讲得细的版本在那一篇里。缓存目录里的东西，程序可以按容量或天数收着清的，系统也是有权来清它的，咱们不能把只此一份的数据放了进去。临时目录里的文件，用完当场删是最稳的，`QTemporaryFile` 的自动删除机制就是为这件事准备的，[第九卷《关闭改过的文档：另存失败和取消退出后保留哪些内容》](/gui/09-documents-and-files/09-close-modified-document)里守着临时文件的功夫，在这里是接着用的。

写测试的时候还有一处要提醒您。`QStandardPaths::setTestModeEnabled(true)` 一调了以后，配置和缓存的路径就挪进了测试专用的目录（Unix 上是 `~/.qttest` 下面的几个子目录），自动测试就不会弄脏您真实的配置了，文档的 `setTestModeEnabled` 一节列了它影响的位置清单，临时目录不在受影响的名单里。

本卷还剩最后一篇要交代的东西，是那些不该进任何目录的凭据和隐私，[《别把凭据写进偏好设置：本地数据、剪贴板和诊断信息中的隐私》](/gui/17-apps-that-change/10-secrets-not-in-preferences)里备好了一份检查表，咱们在那里见。

## 官方文档参考

三类路径的实测来自 Qt 6.12.0（Linux），`QStandardPaths` 的位置表与 `writableLocation` 的行为笔者按 Qt 6.9.1 的源码（`qtbase/src/corelib/io/qstandardpaths.cpp`、`qstandardpaths_unix.cpp`）核对过。下列链接笔者都打开看过：

- [Qt 文档 · QStandardPaths](https://doc.qt.io/qt-6/qstandardpaths.html)：三类位置的各平台对照表与 `setTestModeEnabled` 的影响范围。
