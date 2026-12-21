---
title: "QFileDialog：静态函数、原生分岔和保存时的扩展名"
description: "静态函数身后站着一只什么对话框，原生和 Qt 自己画的路在哪儿分岔，保存时扩展名谁补谁不补，确认按钮按下之后 accept 把的是什么关，侧边栏设置为什么会被丢掉，上次的目录为什么还记得。行为对照 Qt 6.9.1 源码。"
classes:
  - QFileDialog
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QFileDialog：静态函数、原生分岔和保存时的扩展名

QFileDialog 管的是让用户在文件系统里挑文件的活：挑一个文件、挑一批文件、给保存起个名字、选一个目录，路径回到了您的代码手里，后面的读写归您。选颜色的事归 QColorDialog，选字体的事归 QFontDialog，要一段输入的时候归 QInputDialog，而选文件的活全归它。

最常用的入口是四个静态函数，您一行就能拿到用户选的路径：

```cpp
#include <QFileDialog>

QString path = QFileDialog::getOpenFileName(
    this, tr("打开文件"), QDir::homePath(),
    tr("文本文件 (*.txt);;所有文件 (*)"));
if (!path.isEmpty())
    openFile(path);
```

四只函数的参数长得差不多，可它们身后各站着一只完整的对话框，原生和 Qt 自己画的路在构造时就分了岔，保存时扩展名也有它自己的脾气。笔者在本页把这几处顺着走一遍，走完您再看页尾配套的工程。

## 静态函数的身后，各站着一只完整的对话框

您调 `getOpenFileName` 的时候，它自己是什么都不画的，转手把活交给了 `getOpenFileUrl`（`qfiledialog.cpp:2085–2099`）。后者把您给的参数装进一只 QFileDialogArgs，把 mode 填成了 ExistingFile，接着 new 出一只完整的 QFileDialog，让它 `exec()` 等待用户的表态，选中路径的第一项就是返回值，函数一返回对话框就销毁了（`qfiledialog.cpp:2128–2153`）。`getSaveFileName` 走的是同一条流水线，只是 mode 换成了 AnyFile，再补一句 AcceptSave 就成了。

所以静态函数与实例化的能力是一样的，静态函数内部造的就是一只完整的实例，您传的选项也原样进了它的 `setOptions()`。所以差别只剩生命周期：`exec()` 一把就销毁了，对话框显示之前类似 `setSidebarUrls()` 的设置机会，静态函数是不留给您的。要抢在显示前做设置的话，您得自己实例化。

## 原生还是 Qt 自己画，构造时就分了岔

在 Windows 和 macOS 上您看到的多半是系统风格的文件选择器，向平台要得到原生助手的时候 Qt 是一只控件都不建的，要不到助手的时候才自己画。私有类初始化一进门要的就是助手，要到了 `nativeDialogInUse` 就是真值，要不到才 `createWidgets()` 把内置的控件当场建起来（`qfiledialog.cpp:2920–2922`）。

显示之前的路子上还有一道复核。`canBeNativeDialog()` 的否决清单上有三项，全局的 `AA_DontUseNativeDialogs`、控件的 `WA_DontShowOnScreen`、选项 `DontUseNativeDialog`，而命中任何一项就回 false（`qfiledialog.cpp:694–703`）。清单末尾还有一道类名的比对，实例的类名与 QFileDialog 不完全一致也回 false（`qfiledialog.cpp:707`）。所以您继承了 QFileDialog 去改外观，原生对话框对您就关上了，类名的比对结果替您做了主。

想在代码里强制走 Qt 自己画的那套，您调一句 `setOption(DontUseNativeDialog, true)` 就成了，选项里含着 `DontUseNativeDialog` 的时候 `nativeDialogInUse` 被置成了 false，内置的控件当场建好（`qfiledialog.cpp:778–780`）。而嵌预览面板的扩展也要以它为前提，因为内部的控件只有内置实现里才有。

## 保存时扩展名不自动补，defaultSuffix 得您自己设

咱们把保存场景单独拎出来说。用户选了下拉里的“文本文件 (*.txt)”，输入框里写的却是 notes，确认之后拿到的路径是不带 `.txt` 的。过滤器决定的只是对话框里显示哪些文件，而最终的名字它是不碰的。名字真正被加工的地方是 `addDefaultSuffixToFiles()`，它只在 defaultSuffix 属性非空、文件名里又不含点的时候补一个点加后缀（`qfiledialog.cpp:1246–1271`），而这个属性默认就是空的，证据在 gui 一侧的 `qplatformdialoghelper.cpp:410`。

想自动补的话，您就设一句 `setDefaultSuffix("txt")`，别赌过滤器的默认行为。倒是有一个动作真的存在：保存模式下切换过滤器的时候，名字里已有的扩展名会被新过滤器的头一个扩展名替换掉（`qfiledialog.cpp:3841–3851`），notes.txt 切到 `*.json` 就成了 notes.json。而它的前提是名字里本来有点，没有点的名字它是不碰的。

## 确认按钮按下之后，accept 把的关

内置实现里用户按下了确认之后，把关是 `accept()` 按 FileMode 分段做的，咱们一段一段看。打开的段落在 ExistingFile 与 ExistingFiles 上，它挨个查文件的存在，查不到的时候就弹一条提示并且直接 return，对话框是不关的（`qfiledialog.cpp:2780–2790`），用户输错了文件名想蒙混过去，窗是关不上的。选中一个目录的时候它是不报错的，而是当成导航钻了进去（`qfiledialog.cpp:2791–2794`）。

保存的段落管的是覆盖。目标已存在、又没开 DontConfirmOverwrite 的话，它就向您弹一条问话出来，而默认落在了 No 上（`qfiledialog.cpp:2768–2776`），替换要的是用户一次明确的确认，您要让覆盖不问人就得开上 DontConfirmOverwrite。这些把关全是内置实现的代码，而原生对话框的确认行为归平台管，`qfiledialog.cpp` 是够不着它的，跨平台测试的时候它就排在差异清单的前几行。

## 侧边栏的设置，原生路上会被静默丢掉

您给对话框 `setSidebarUrls()` 想加几条快捷入口，弹出来的框里却什么都没有，而且一行警告也没有。该函数的函数体只有一句判断，`nativeDialogInUse` 为真时整个函数是什么都不做的（`qfiledialog.cpp:401–406`），`sidebarUrls()` 就更干脆了，原生在用的时候返回的就是一张空表（`qfiledialog.cpp:411–415`）。

侧边栏是内置实现私有的东西，而原生路径根本不读这些设置。所以您要把侧边栏和预览面板的扩展做起来，都得把 `setOption(DontUseNativeDialog, true)` 摆在头一句的位置，后面的设置才有落点。

## 上次逛到的目录，Qt 自己记着

有种说法是静态函数每次都从默认的目录起步，想留下上次的目录得实例化自己存。咱们翻开源码看，实情是相反的。私有类初始化的时候会读一份 QSettings，把 lastVisited、viewMode 一并恢复了进来（`qfiledialog.cpp:2935`，恢复的逻辑从 `qfiledialog.cpp:2826` 起），析构函数再调 `saveSettings()` 写了回去（`qfiledialog.cpp:378`，写回的逻辑从 `qfiledialog.cpp:2803` 起）。lastVisitedDir 还是一只进程级的静态 QUrl（`qfiledialog.cpp:57`），同一进程里的几只对话框共享它，跨进程重启靠 QSettings 续上了。

所以您什么都不传，弹出来的多半就是上次逛到的目录，程序重启了也是一样的。想让每次都从固定的目录起步，办法是把静态函数的 dir 实参传足，或者实例化之后您自己 `setDirectory()`。还有一点您该知道，Qt 是把这些记在组织名 QtProject 名下的，并不在您应用的 QSettings 里。

## 跑一跑配套的工程

配套的工程在 src/examples/beginner/03-qtwidgets/66-qfiledialog-beginner 里，您想跑它，构建和运行用的是下面三条命令：

```text
cmake -S src/examples/beginner/03-qtwidgets/66-qfiledialog-beginner -B build/66-qfiledialog-beginner
cmake --build build/66-qfiledialog-beginner
./build/66-qfiledialog-beginner/66-qfiledialog-beginner
```

您把它跑起来，窗口打开的是一条工具栏加左右两栏的布局，左边的栏是文件列表，右边是只读的文本区。打开文件按钮弹的是文件选择对话框，选中一个文本文件后内容就进了右栏，窗口的标题也换成了文件名。批量打开选中的文件名全落进了左边的列表，点列表里的名字，右栏的内容就跟着切换了。保存文件把右栏的内容写进用户给的名字，而选择目录弹的框里只列目录，选定之后状态栏会报出该目录下的统计。

## 另见

- [速查：QFileDialog](/cheatsheet/03-qtwidgets/66-qfiledialog)，四个静态方法、过滤器和目录设置的速查卡。
- [教程：从 QFileDialog 选取文件到读取内容](/gui/09-documents-and-files/02-open-file-with-qfiledialog)，选出来的路径、权限和最近文件失效的处理。
- [文档：QFileDialog（Qt 6）](https://doc.qt.io/qt-6/qfiledialog.html)
- [文档：QStandardPaths（Qt 6）](https://doc.qt.io/qt-6/qstandardpaths.html)
