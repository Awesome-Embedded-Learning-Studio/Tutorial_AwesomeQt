---
title: "Qt 开发环境与工具"
description: "安装 Qt 6，在终端里用 CMake 构建第一个窗口，再按需配置开发工具。"
---

# Qt 开发环境与工具

第一次用 Qt 的朋友，笔者建议您装好 Qt 6 后，先在终端里编译并运行一个小工程。窗口能打开了，咱们再按需配置自己用惯的开发工具。您要是已有一套能用的 Qt 6 开发环境，就跳过安装和配置，直接选个工程动手吧。

<CardGrid>
<CardLink href="/develop/01-install-qt" desc="选好配套的编译器，核对 Qt 和 CMake 的版本">安装桌面版 Qt 6</CardLink>
<CardLink href="/develop/02-cmake-first-project" desc="在终端里编译并运行一个显示 Hello, Qt 6! 的窗口">用 CMake 构建第一个工程</CardLink>
<CardLink href="/develop/04-debug-in-qt-creator" desc="打开同一个工程，打断点看局部变量，再回终端重建">在 Qt Creator 里调试</CardLink>
<CardLink href="/develop/05-ide-setup" desc="在 Qt Creator、VS Code 或 CLion 里构建和调试同一个工程">配置开发工具</CardLink>
</CardGrid>

读[《Qt 使用手册》](/beginner/roadmap)的朋友，请留着显示 `Hello, Qt 6!` 的工程，咱们接着给这行字添个“放大”按钮。

如果您想跟着《Qt 6 图形界面编程》做阅读器，装好 Qt 就可以直接[从给窗口摆上预览文字开始](/gui/01-first-window/01-preview-and-font-size)，在终端里编译 `reader-settings`。还没想好从哪一册读起，可以看看[全站学习路线](/meta/roadmap)。
