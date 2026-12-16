---
title: "Windows 与 Linux 的安装目录、用户权限和升级后设置迁移"
description: "咱们核对两种平台的安装位置与普通用户的写权限，看 QSettings 在各家把设置写到了哪儿，再亲手做一次升级后的设置迁移实验。"
current_status:
  title: 教材已成稿
  detail: 第 18 章 · 第 11 节
  variant: published
---

# Windows 与 Linux 的安装目录、用户权限和升级后设置迁移

您的阅读器要是只在自己机器上跑，文件想放哪儿都是您说了算的，可程序一旦交付出去了，它要装进受管的目录，用户写文件要过的是权限的关，旧设置还得经得起升级的折腾，咱们全都要按各平台的规范来办。咱们这就把 Windows 与 Linux 的安装位置和写权限对齐一遍，看 `QSettings` 在两家各把设置写到了哪儿，然后亲手做一次升级后的设置迁移实验。您读完之后，交付的文件知道该放进哪些目录，升级后的旧设置您也有办法接过来。

## 安装位置与写权限

两个平台的安装习惯咱们对着看。Linux 的惯例是程序文件进 `/usr` 或 `/opt` 下的目录，个人的程序也可以只装进自己的家目录。Windows 的惯例是程序文件进 Program Files 下的目录，安装器写这些目录时走的是管理员的权限。权限上的分界线笔者照着平台规范写在这儿，Windows 的 Program Files 对普通用户是只读的，普通用户要写它得走提权的手续，Linux 的 `/usr` 同样归 root 管，普通用户想写它就得走提权的路，至于验证的事，笔者在本机没有实测过任何一条，本机只有 Linux 的普通用户环境，Windows 的行为以您手头的系统为准，给读者的核对步骤放在本篇的末尾。

咱们从分界线上能领到的实际影响只有一条，程序自己的安装目录不能拿来当用户数据的存放处。设置要写给用户自己的地盘，Windows 上是用户目录里的 AppData 文件夹，Linux 上是家目录下的 `.config`，这些位置用户天然就有写权限的，`QSettings` 的默认行为恰好就把设置写到那里去了，咱们下面就去它的默认位置看看。

## QSettings 把设置写到了哪儿

`QSettings` 的默认位置文档写得很全，咱们在 6.9.1 的源码里也能找到同款的说明，出处是 qsettings.cpp（住在 qtbase 的 corelib/io/ 目录里），平台路径的表格列在该文件对类说明的部分。三家各有各的一套写法，Windows 的原生格式写进注册表，用户级的键在 HKEY_CURRENT_USER 的 Software 下面，机器级的在 HKEY_LOCAL_MACHINE 下面，macOS 写进用户资源目录下的 .plist 文件，Linux 写进家目录 `.config` 下的 .conf 文件，路径是由组织名和应用名拼起来的。咱们本机是 Linux，那就亲手验证一下源码的说法：

```cpp
QCoreApplication::setOrganizationName(QStringLiteral("ReaderWorkshop"));
QCoreApplication::setApplicationName(QStringLiteral("Reader"));
QSettings settings;
settings.setValue(QStringLiteral("preview/appliedSize"), 20);
```

咱们把 `fileName()` 打出来看（笔者设了 `XDG_CONFIG_HOME` 指到实验目录，您不设的话它就是家目录下的 `.config`）：

```text
native file: /tmp/gui-snippets-batch9/settings-demo/home/ReaderWorkshop/Reader.conf
```

组织名和应用名各占了一层目录，`Reader.conf` 就坐在目录的最里头，跟源码里写的路径规则对上了。路径的前半段随机器而异，您不设 `XDG_CONFIG_HOME` 的话，它就是您家目录下的 `.config`。本篇与设置相关的实验笔者都在 Qt 6.12.0（Linux）上完成，行为基线按 Qt 6.9.1 的源码核对。

## 升级之后，把旧设置接过来

升级的场景咱们现在摆出来。用户的老版本和您的版本都调了 `setOrganizationName` 与 `setApplicationName`，名字没变的话，新旧两版读写的位置就是同一处，旧设置自动就接上了，这件事您什么都不用做。麻烦出在名字变了的时候，应用改了名、组织合了并，新版本去读的是新的位置，旧位置里的设置就成了没人认领的遗产，咱们得写代码把它们搬过来。`QSettings` 支持咱们指定格式和位置去开一个旧文件，所以咱们做个实验，老版本的设置按 IniFormat 存在 `ReaderOld.ini` 里，新版本把值搬进自己的原生位置：

```cpp
QSettings oldSettings(QSettings::IniFormat, QSettings::UserScope,
                      QStringLiteral("ReaderWorkshop"), QStringLiteral("ReaderOld"));
if (settings.value(QStringLiteral("preview/appliedSize"), -1).toInt() == -1
        && oldSettings.contains(QStringLiteral("preview/appliedSize")))
    settings.setValue(QStringLiteral("preview/appliedSize"),
                      oldSettings.value(QStringLiteral("preview/appliedSize")));
```

实验的输出咱们接在下面（示例的路径与数值是笔者构造的，下面的打印是本机原样）：

```text
old ini file: /tmp/gui-snippets-batch9/settings-demo/home/ReaderWorkshop/ReaderOld.ini
native before migration: 20
native after migration: 20
```

这轮打印里有个值得咱们看一眼的细节，原生位置在迁移之前已经存着 20 了，`value()` 的默认值 -1 没有露面，搬家的代码就没有执行，原值也就原样保留了。还有个口径咱们补一句，before migration 这个标签打的是守门判断之后的数，正文这一轮里搬家是没有发生的，它就是搬之前的值，您自己改着玩时看见的永远是搬完之后的数。守门的条件就是迁移代码该有的样子，新位置里有值的键咱们不去碰，只搬新位置里没有的键，用户在新版本里改过的设置才不会被旧值冲掉。您想看见搬迁真正发生时的输出，就把原生位置里的那笔 20 删掉再跑一遍，旧 INI 里的 16 就会搬进来，搬家的路笔者也走过了。

## 给读者的核对步骤

Windows 的一侧留给您亲手核对。您在一台 Windows 机器上装好程序，用普通用户的身份试着往安装目录里写一个文件，被系统拒绝的话，只读的分界线您就亲眼看见了。接着您按 Win+R 打开 regedit，到 HKEY_CURRENT_USER 的 Software 下面找您设置过的组织名，`QSettings` 写的键就摆在里面，您改一个设置再回来看，键的值跟着就变了，默认位置的说明也就核对完了。

## 官方文档参考

`QSettings` 三家平台的默认位置与用户级、机器级的分野，笔者按 Qt 6.9.1 的源码核对过，出处是 qsettings.cpp（住在 qtbase 的 corelib/io/ 目录里）对类说明的平台路径部分，Windows 与 Linux 的权限行为笔者按平台规范陈述并在文中标明了未实测，设置与迁移的实验笔者在 Qt 6.12.0（Linux）上完成。

- Windows 的注册表路径与 macOS 的 .plist 路径，出处是上述 6.9.1 源码里 QSettings 类说明的位置表格。
- `QSettings` 的组织名、应用名与 `fileName()` 的对应关系，笔者用本篇的实验打印核对过。
