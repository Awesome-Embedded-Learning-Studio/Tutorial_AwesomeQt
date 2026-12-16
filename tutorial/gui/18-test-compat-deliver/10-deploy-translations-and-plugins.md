---
title: "把翻译和平台插件带到没有开发环境的电脑上"
description: "咱们用 lrelease 编出 .qm 翻译文件并加载它，再对齐三个部署工具各自拷什么、平台插件和翻译在目标机器上放哪儿，给出一套在干净环境里验证的步骤。"
current_status:
  title: 教材已成稿
  detail: 第 18 章 · 第 10 节
  variant: published
---

# 把翻译和平台插件带到没有开发环境的电脑上

您在开发机上编译的阅读器跑得好好的，拿给另一台没装 Qt 的电脑，程序多半连窗口都出不来了，弹出来的提示说它找不到平台插件，翻译文件也不在它该在的地方。问题不在您的代码，程序在目标机器上要靠随包带过去的 Qt 库、平台插件和翻译文件活着，这些得有人替您摆到合适的位置。咱们这就把翻译文件的编出与加载亲手做一遍，再对齐三个平台的部署工具各自拷什么、插件和翻译放哪儿，末尾给出一套在干净环境里验证的步骤。您读完之后，手上的程序有了能加载的 .qm 文件，您也知道交付的目录树该长什么样。

## 三个部署工具各做什么

咱们把三个平台的家伙什摆在一起看。Windows 的官方工具是 `windeployqt`，文档写明了它在 Qt 安装目录的 bin/ 里，咱们给它一个 .exe，它就扫描可执行文件的依赖，把需要的 Qt 库、插件一起拷进一个能直接运行的目录，默认连编译器的运行库也替咱们准备好了。macOS 的工具是 `macdeployqt`，它面向的是 .app 包，把 Qt 的动态库作为私有框架拷进包内的 Contents/Frameworks，插件也放进包里的对应位置，还能替咱们生成 .dmg 镜像、做代码签名。Linux 这边 Qt 官方没有配套的部署工具，社区里常用的是 linuxdeployqt 这个第三方工具，它把程序依赖的库和插件收进一个自包含的目录，再打成 AppImage 格式的单文件。

本机的实情笔者要交代清楚，笔者的机器是 Linux，Qt 用的是 6.12.0，PATH 上是没有 windeployqt、macdeployqt 和 linuxdeployqt 的，所以三个工具的行为笔者都没有在本机跑过，文中对它们的描述按 Qt 6.12 的部署文档与 linuxdeployqt 仓库的说明核对，版本以您手上的文档为准。还有一点您得心里有数，windeployqt 只在 Windows 的 Qt 安装里存在，macdeployqt 只在 macOS 的安装里，您在哪个平台交付，就得在哪个平台的 Qt 安装里找工具。

## 翻译文件编出来，程序加载它

翻译文件这件事咱们能亲手做全，从 .ts 编到 .qm 再到加载的每一步，笔者都跑过了。第 6 篇[《从 tr() 到翻译文件：复数、快捷键和运行时切换语言》](/gui/18-test-compat-deliver/06-tr-to-translation-files)把界面文案送进了 `tr()` 和翻译文件，lupdate 产出的 .ts 是给人翻译用的 XML，机器读的是编译后的 .qm，干这活的工具是 lrelease。笔者本机的 PATH 上没有 lrelease，它在 Qt 安装目录的 bin/ 里，笔者的机器上它住在 /usr/lib/qt6/bin/lrelease，版本与 Qt 是一致的（6.12.0）。咱们拿一个只有一条译文的 reader_zh.ts 试：

```xml
<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE TS>
<TS version="2.1" language="zh_CN">
<context>
    <name>SettingsWindow</name>
    <message>
        <source>Font size</source>
        <translation>字号</translation>
    </message>
</context>
</TS>
```

咱们把编译的命令敲下去，工具的回应是这样的：

```bash
/usr/lib/qt6/bin/lrelease reader_zh.ts -qm i18n/reader_zh.qm
```

```text
Updating 'i18n/reader_zh.qm'...
    Generated 1 translation(s) (1 finished and 0 unfinished)
```

.qm 出来了，咱们写几行加载代码验证它真能用：

```cpp
#include <QLocale>

QTranslator translator;
const bool loaded = translator.load(QLocale::Chinese, QStringLiteral("reader"),
                                    QStringLiteral("_"), QStringLiteral("i18n"));
out << "loaded: " << loaded << "\n";
if (loaded) {
    QCoreApplication::installTranslator(&translator);
    out << "tr: " << QCoreApplication::translate("SettingsWindow", "Font size") << "\n";
}
```

```text
loaded: 1
tr: 字号
```

加载成功了，咱们取出来的文案是“字号”。`load()` 的四个参数咱们过一遍，地区决定挑哪个语言的后缀，“reader”是文件的基名，“_”是语言名和基名之间的分隔符，最后的 i18n 是目录。放哪儿合适呢？笔者建议您把翻译目录放在程序自己的目录底下，路径咱们从 `QCoreApplication::applicationDirPath()` 拼出来，比如程序目录加上 translations/ 这样的子目录，这样用户的程序不管装到哪个盘符、哪个前缀下，它找的都是自己身边的文件。开发机上那个相对路径 i18n 是跟着工作目录走的，交付之后用户双击启动时工作目录是谁也说不准的，绝对拼出来的路径才稳。

## 平台插件放哪儿

平台插件是另一件缺了就起不来的东西。文档的说法很直接，每个 Qt 图形程序都要一个实现平台抽象层的插件，Windows 上咱们管它叫 qwindows.dll，在 macOS 上它的名字是 libqcocoa.dylib，它必须待在分发目录下名为 platforms/ 的子目录里，别的 Qt 插件也是一样的摆法，imageformats/、sqldrivers/ 这样的子目录各归各类，插件是不能跟可执行文件混放在一层的。windeployqt 和 macdeployqt 会替您把插件拷到位，这也是它们存在的意义，您要是手工拷贝，目录树就得自己对着文档摆好了。

插件找不到的程序，Qt 会弹一个对话框把找过的路径列给您看，那串路径就是排错的起点。目录的搜索规则还有一层可以调，文档推荐的办法是在程序旁边放一个 qt.conf，咱们把 Plugins 的路径改写到自己的目录树上去，咱们要多个程序共享一套插件时，用它是最合适的。Windows 与 macOS 的行为笔者都没有实测过，因为本机没有装它们中的任何一个，给读者的一段亲手核对的步骤放在下面。

## 在干净环境里验证一遍

验证的步骤咱们写成清单，您照着走一遍就知道包齐不齐。您准备一台没装 Qt、没装编译器的机器，或者一个干净的虚拟机，把交付目录整个拷过去就行了。您双击启动程序（命令行下运行也行），窗口正常地出来了，界面文字换成了译文，图标也画得出来了，这就过了大半。出了问题的话，您把弹出的插件提示读一遍，它列出的搜索路径能告诉您插件目录摆错到了哪儿。再往下走一步的话，您把交付目录树逐层列出来对着文档查，看平台的插件在不在 platforms/ 里，看 .qm 文件在不在程序自己目录下的翻译目录里。最后一步您换个目录启动，从开始菜单和桌面的快捷方式各来一次，工作目录变了程序还活着，路径的功夫才算做足了。

## 官方文档参考

三个部署工具的行为与插件目录的规则，笔者按 [Qt 文档 · Qt for Windows - Deployment](https://doc.qt.io/qt-6/windows-deployment.html) 与 [Qt 文档 · Qt for macOS - Deployment](https://doc.qt.io/qt-6/macos-deployment.html) 核对（两页笔者都打开看过），文档的版本是 Qt 6.12，工具与插件的行为随您安装的 Qt 版本走。lrelease 的编出与加载实验，笔者在 Qt 6.12.0（Linux）上完成。

- [Qt 文档 · Qt for Windows - Deployment](https://doc.qt.io/qt-6/windows-deployment.html)：windeployqt 的用法、platforms/qwindows.dll 的位置。
- [Qt 文档 · Qt for macOS - Deployment](https://doc.qt.io/qt-6/macos-deployment.html)：macdeployqt 的选项、插件部署的规则。
- [linuxdeployqt 仓库](https://github.com/probonopd/linuxdeployqt)：Linux 上第三方部署工具与 AppImage 的产出。
