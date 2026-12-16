---
title: "安装桌面版 Qt，选对编译器和构建工具"
description: "用 Qt 在线安装器装出一套能用的桌面开发环境：镜像加速怎么配，Windows、Linux、WSL2 三个平台各要选什么、补什么，装完用哪几条命令验证。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 安装桌面版 Qt，选对编译器和构建工具

这一篇假定您会用 C++ 写小程序，类、继承和指针对您来说不陌生，命令行您也敲得动。咱们要一起把 Qt 的桌面开发环境装出来，咱们要让编译器、构建工具 CMake 和 Qt 库本体一样一样地就位。装完您用几条命令确认过了，下一篇咱们就能直接建工程了。程序行为咱们以 Qt 6.9.1 为基线核对，安装器里能选到更新的版本也没关系，照着这篇装出来的东西都能干活的。

## 从镜像下载安装器

Qt 的官方安装器是图形界面的，装哪些组件咱们在下一步里挑。国内网络直连 Qt 官方源下载很慢的，咱们就走清华 TUNA 镜像，做法咱们分成两半：安装器本体从镜像的 `official_releases/online_installers/` 目录下载，启动时咱们再加一个 `--mirror` 参数，组件下载也就跟着走镜像了。TUNA 的帮助页上写的就是这个办法：

```bash
qt-unified-linux-x64-online.run --mirror https://mirrors.tuna.tsinghua.edu.cn/qt
```

Windows 上您把文件名换成 `qt-unified-windows-x64-online.exe`，命令您保持原样就行。安装器要求咱们登录 Qt Account（Qt 官方的用户身份），没有的话，您就在登录页当场注册一个的。

## 组件页选哪些

登录完毕、许可协议也点过了，咱们就到了要挑组件的地方，眼前的是一整棵组件树，咱们要勾的东西不多。

版本节点（比如 Qt 6.9.1）底下挂着的 Desktop 分支，桌面开发的库和工具链都在里面的，咱们把它勾上。Windows 的用户在这里要多做一个选择，MinGW 还是 MSVC 的问题，您得挑一个。MinGW 的编译器随安装器一起装好了，装完您就能编译了。MSVC 依赖您机器上已有的 Visual Studio，不过调试器集成更顺一些。机器上没装过 Visual Studio 的话，咱们直接选 MinGW，这一步就省掉了。Linux 和 macOS 没有这样的选择题，Desktop 分支里自带的 GCC 或 Clang，咱们用着就够了。

左边的工具节点里有 CMake、Ninja、Qt Creator，咱们逐个看过去。CMake 是咱们构建工程要用的工具，咱们把它勾上。Qt Creator 在工具节点里默认已经勾上了，咱们留着别取消就行，调试那一篇咱们才用它，不过它是从 CMakeLists.txt 打开工程最顺手的入口，咱们留着备用就好。不同版本的安装器，组件树里各项的位置会略有不同的，您按名字找就好。剩下的 Android、WebAssembly、各个附加库，下载量大的有几十 GB，教程用不到它们的，以后您真要用再回来补装就是了，安装器本身就支持往已有的安装里加组件。

咱们挑安装路径的时候，要挑一个不带空格、不带中文的目录，Windows 上 `C:\Qt` 这样的就合适。路径带了空格，一些构建工具处理起来会出错的，报错还不会指向路径本身的，咱们排查起来就绕远了。

## Windows：确认编译器真的在

您选了 MinGW 的话，安装器把编译器一并装好了，这一段您可以跳过。选 MSVC 的，咱们要对一眼 Visual Studio 那边：咱们打开 VS Installer，找到使用 C++ 的桌面开发这个工作负载，看它装了没有，Windows SDK 您随它一起勾上。只装了 Visual Studio 主体、没勾这个工作负载的机器上，Qt 装得再顺利的，CMake 连 `cl.exe` 都找不到的，构建时报出 `CMake was unable to find a build program` 这样的错，报错里不提工作负载半个字的。您要是正被这句报错拦着，您就到 VS Installer 里把工作负载补上。

装完打开新的命令行窗口，您敲一下 `where qmake`，得到了路径，就说明 PATH 配好了。安装器一般会替咱们配的，没配上的话，您把 Qt 版本目录下的 bin 目录（MinGW 版形如 `C:\Qt\6.9.1\mingw_64\bin`）手动加进环境变量 PATH，重开窗口咱们再试一遍。

## Linux：把系统依赖装齐

咱们在 Ubuntu 和 Debian 上，跑安装器之前要把系统包装齐的。Qt 编译时要头文件的，运行时要 xcb 系列的库（xcb 是 Linux 上图形程序与 X 窗口系统之间的协议库），两拨东西各管各的时段：

```bash
sudo apt update
sudo apt install -y build-essential libgl1-mesa-dev libxkbcommon-x11-0 \
    libfontconfig1-dev libfreetype6-dev libx11-dev libxext-dev libxfixes-dev \
    libxi-dev libxrender-dev libxcb1-dev libx11-xcb-dev libxcb-glx0-dev \
    libxcb-cursor0-dev libxcb-icccm4-dev libxcb-image0-dev libxcb-keysyms1-dev \
    libxcb-randr0-dev libxcb-render0-dev libxcb-shape0-dev libxcb-shm0-dev \
    libxcb-sync0-dev libxcb-util-dev libxcb-xfixes0-dev libxcb-xinerama0-dev \
    libxcb-xkb-dev
```

依赖齐了，编译就能过了。缺了 xcb 运行库的话，您会见到一种错位的现象：编译一路通过的，程序一启动就退出了，终端里留了一句 `qt.qpa.plugin: Could not load the Qt platform plugin "xcb"`。头文件管编译的，运行库管的是启动，两边咱们都得装上。

笔者手头的 Linux 机器装的是发行版仓库里的 Qt 6.12.0，本篇的验证命令笔者都在它上面跑过了。安装器的流程，笔者按 Qt 官方文档和 TUNA 镜像帮助页核对过，它们描述的是在线安装器当前的行为。

## WSL2：窗口能直接出现在 Windows 桌面上

Windows 11 的 WSL2 自带 WSLg，Linux 侧编译出来的 GUI 程序，窗口直接显示在 Windows 桌面上的，咱们不用再装 X Server 了。确认的办法也简单：终端里 `echo $DISPLAY` 有输出的话，就是 WSLg 在工作的，这个环境变量是 WSL 自动注入的。正因为是自动的，您往 `.bashrc` 里手写 `export DISPLAY=:0` 反而多此一举，环境一变还可能连不上显示的。Windows 10 是没有 WSLg 的，您跑 GUI 要么升级系统，要么您自己搭 X Server，本篇咱们按 Windows 11 走。

WSL2 里就照着上面的 Linux 小节，咱们装原生 Linux 版 Qt。别把 Windows 侧的 Qt 和 WSL 里的 Qt 混进同一条 PATH，两边编出来的二进制格式不同，混了之后出了报错，咱们连从哪边查起都不好定的。

## 装完就验证

咱们把三条命令敲下去，工具链的状态就全在咱们眼前了。笔者在装了 Qt 6.12.0 的 Linux 机器上跑，输出是这样的：

```bash
qmake6 --version
cmake --version
```

```text
QMake version 3.1
Using Qt version 6.12.0 in /usr/lib
cmake version 4.4.4
```

您的输出里版本号不同很正常，您要认的是两个信号：`Using Qt version` 后面有 Qt 6 的版本号，`cmake` 有自己的版本号。装的是安装器版的话，命令名是 `qmake` 的，Qt 库的位置在安装路径底下，Linux 下咱们能在 `~/Qt/6.9.1/gcc_64` 找到它，Windows 的 MinGW 版对应 `C:\Qt\6.9.1\mingw_64\bin`，咱们能列出文件就说明库都在。哪条命令报了找不到，咱们回头对一遍对应平台的 PATH 或依赖清单。

工具链就位了，下一篇咱们把它用起来：在终端里建一个叫 reader-settings 的工程，窗口就编译出来了。

## 官方文档参考

程序行为笔者以 Qt 6.9.1 为基线核对。安装步骤笔者核对过 [Qt 文档 · Get and Install Qt](https://doc.qt.io/qt-6/get-and-install-qt.html) 与 [清华 TUNA 镜像 · Qt 使用帮助](https://mirrors.tuna.tsinghua.edu.cn/help/qt/)，验证命令笔者在 Qt 6.12.0（Linux）上实际执行过了。

- [Qt 文档 · Get and Install Qt](https://doc.qt.io/qt-6/get-and-install-qt.html)：官方安装方式总览，在线安装器、命令行安装、从源码构建的入口。
- [清华 TUNA 镜像 · Qt 使用帮助](https://mirrors.tuna.tsinghua.edu.cn/help/qt/)：镜像下载地址与 `--mirror` 参数的官方说明。
- [Qt 文档 · Supported Platforms](https://doc.qt.io/qt-6/supported-platforms.html)：各平台支持的系统与编译器清单。
