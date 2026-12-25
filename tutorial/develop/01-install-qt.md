---
title: "安装桌面版 Qt，选对编译器和构建工具"
description: "用 Qt 在线安装器准备桌面开发环境，在 Windows、Linux 或 WSL2 里选好与 Qt 6 配套的编译器，核对 Qt 和 CMake 的版本，再动手编译第一个窗口。"
---

# 安装桌面版 Qt，选对编译器和构建工具

您打开 Qt 安装器，光是桌面版 Qt，同一个版本底下就可能有好几项。咱们要写的是 C++ 程序，选哪一项，得看您打算用哪个编译器。比如在 Windows 上，您选了用 MinGW 编译的 Qt 库，还得有配套的 MinGW 编译器，才能拿这套库来编自己的程序。

咱们用 Qt 6 写桌面程序，用 CMake 构建工程。下文拿 Qt 6.9.1 举例，您选了别的 Qt 6 版本，记得把命令里的版本号和目录换成您机器上的。已经装过 Qt 的朋友，可以直接看“核对 Qt 和 CMake 的版本”这一节。

## 从哪儿下载安装器

打开 [Qt 官方安装指南](https://doc.qt.io/qt-6/get-and-install-qt.html)，选 **Qt Online Installer (GUI)**，按您使用的系统[下载安装器](https://download.qt.io/official_releases/online_installers/)。下面的命令以 Windows 和 Linux 的 x86-64 版为例。要是拿不准您的系统和编译器能用哪个版本，请对照相应版本的 [Qt 支持平台清单](https://doc.qt.io/qt-6/supported-platforms.html)。

如果从官方站点下载得慢，您可以打开[清华 TUNA 的 Qt 镜像帮助页](https://mirrors.tuna.tsinghua.edu.cn/help/qt/)，按页上的地址进入 `official_releases/online_installers/` 目录。这里下载的只是安装器，稍后启动时加上 `--mirror`，它才会从镜像下载您选的组件。直接用官方源的朋友，把命令里的 `--mirror` 和后面的网址一起去掉就好。

## 在自己的系统上启动安装器

### Windows

请您在保存安装器的文件夹里打开 PowerShell。下面的 `.\` 表示从当前目录运行程序，文件名以您下载的为准：

```powershell
.\qt-online-installer-windows-x64-online.exe --mirror https://mirrors.tuna.tsinghua.edu.cn/qt
```

安装窗口出来以后，您就可以往下看“组件页怎么选”了。

### Linux 和 WSL2

您要是在 WSL2 里编译 Linux 程序，咱们就在 Linux 里装 Linux 版 Qt。别把 Windows 版 Qt 的 `bin` 目录也加进这边的 `PATH`，否则您在 Linux 终端里调用的可能是 Windows 的工具。

WSL2 里的图形安装器也得能打开窗口。用 WSLg 的朋友，可以先试着打开一个已装好的 Linux 图形程序，看看窗口能不能出现在 Windows 桌面上。`echo "$DISPLAY"` 有输出，只能说明这个变量有值。要是终端报 `could not connect to display`，请先检查 WSLg 是否可用，以及您有没有在 `.bashrc` 里手动改过 `DISPLAY`。WSLg 会设置显示地址，咱们不用自己写 `export DISPLAY=:0`。

用 Ubuntu 或 Debian 的朋友，运行安装器之前，咱们先装好编译器和图形界面用到的系统库。不同版本的发行版里，软件包的名字可能略有不同：

```bash
sudo apt update
sudo apt install build-essential libgl1-mesa-dev libxkbcommon-x11-0 \
    libfontconfig1-dev libfreetype6-dev libx11-dev libxext-dev libxfixes-dev \
    libxi-dev libxrender-dev libxcb1-dev libx11-xcb-dev libxcb-glx0-dev \
    libxcb-cursor0 libxcb-icccm4-dev libxcb-image0-dev libxcb-keysyms1-dev \
    libxcb-randr0-dev libxcb-render0-dev libxcb-shape0-dev libxcb-shm0-dev \
    libxcb-sync0-dev libxcb-util-dev libxcb-xfixes0-dev libxcb-xinerama0-dev \
    libxcb-xkb-dev
```

`build-essential` 会装上 C++ 编译器 `g++`，您敲 `g++ --version` 就能看见版本。名字以 `-dev` 结尾的包里有编译时用的头文件，安装这些包时，包管理器还会把它们依赖的运行库装上。

为什么编译已经过了，打开窗口时还会报 `Could not load the Qt platform plugin "xcb"` 呢？因为在 X11 下，Qt 要靠 xcb 插件显示窗口。要是插件依赖的某个运行库没装，程序就可能在启动时退出。您可以在启动命令前加上 `QT_DEBUG_PLUGINS=1` 和一个空格，看看日志里有没有指出缺哪个库，再按库名补装。

现在请您在下载目录里打开终端，给安装器加上执行权限，再从当前目录启动它。要是下载的文件名和下面不同，两行都得改：

```bash
chmod +x qt-online-installer-linux-x64-online.run
./qt-online-installer-linux-x64-online.run --mirror https://mirrors.tuna.tsinghua.edu.cn/qt
```

## 组件页怎么选

您按提示登录 Qt Account，还没注册的话可以从登录页注册。阅读并接受适用的许可协议后，选择自定义安装，展开您要装的 Qt 6 版本。不同版本的安装器把组件放的位置略有不同，咱们按名字找桌面版（Desktop）。

- **Windows，选 MinGW。** 如果您没装过 Visual Studio，笔者建议选这一套。在 Qt 版本下面勾选 MinGW 64-bit，这一项是 Qt 库。记下它标的 MinGW 版本，再展开“工具”这一项，确认相同版本、相同位数的 MinGW 编译器也勾上了。
- **Windows，选 MSVC。** 如果您平时就用 Visual Studio 写 C++，可以选和手头编译工具配套的 MSVC 64-bit 版 Qt。请再打开 Visual Studio Installer，点“修改”，确认选了“使用 C++ 的桌面开发”，里面的 MSVC C++ 生成工具和 Windows SDK 也要装上。
- **Linux 和 WSL2。** 咱们选 Desktop GCC 64-bit。这里的 GCC 说明这套 Qt 库用什么编译，您写的 C++ 程序还要用前面装好的 `g++` 来编译。
- **macOS。** 您选 macOS 桌面版 Qt，编译器用 Xcode 提供的 Apple Clang。请对照前面的平台清单，确认 Xcode 和 macOS 的版本符合要求。

接着咱们看工具这一栏。没有现成的构建工具，您就把 **CMake** 和 **Ninja** 一起勾上。CMake 读工程里的 `CMakeLists.txt`，生成构建规则，选用 Ninja 时就由它按规则调用编译器。您要跟着教程打断点调试，或者想可视化编辑 `.ui` 文件，也把 **Qt Creator** 勾上。

咱们做第一个窗口用不到 Android、WebAssembly 和 Qt 3D。以后需要了，您打开安装目录里的 Qt Maintenance Tool 就能补装。安装目录笔者建议 Windows 用 `C:\Qt`，Linux 用 `~/Qt`。目录名尽量避开空格和中文，省得有些构建脚本没处理好引号或字符编码，找不到明明已经装好的库。

## 终端里找到的是哪套工具？

安装完请您新开一个终端。咱们接下来要从终端编译工程，得知道它能找到哪些工具。`PATH` 就是终端查找命令时依次搜索的目录。

### Windows 上分别查 Qt 和编译器

用 MinGW 的朋友，在 PowerShell 里敲：

```powershell
where.exe qmake
where.exe g++
g++ --version
```

您会发现这两个程序放在不同的地方。比如 `qmake.exe` 在 `C:\Qt\6.9.1\mingw_64\bin` 里，`g++.exe` 则在 `C:\Qt\Tools` 下对应的 MinGW 目录的 `bin` 里。要是能找到 `qmake` 却找不到 `g++`，咱们先去后一个目录看。文件在，就把它所在的目录加进 `Path`，文件不在，再用维护工具补装编译器。

用 MSVC 的朋友，请从开始菜单打开 Visual Studio 的 **x64 Native Tools Command Prompt**，在里面执行 `where.exe cl` 和 `where.exe qmake`，接下来也在这个窗口里构建。开发人员命令提示符会替您设置编译器、头文件和库的搜索路径。普通终端里找不到 `cl.exe`，先换到这个窗口试试，再决定要不要补装 C++ 工具。

如果 `where.exe qmake` 没列出路径，您可以在开始菜单搜索“环境变量”，打开环境变量设置。在用户变量中编辑 `Path`，点“新建”，填入自己那套 Qt 的 `bin` 目录。用 MSVC 的朋友请找版本目录下以 `msvc` 开头的那一项。

用安装器装的 CMake 和 Ninja 也可以这样加，常见目录是 `C:\Qt\Tools\CMake_64\bin` 和 `C:\Qt\Tools\Ninja`。改完重新打开终端，若 `where.exe` 列出好几个路径，请核对排在最前面的是不是您刚选的那一套。

要是程序启动时提示缺少 DLL，请您看一眼文件名。缺的是 `Qt6Widgets.dll`，就查这套 Qt 的 `bin` 目录是否在 `Path` 里。缺的是 `VCRUNTIME140.dll` 这类 MSVC 运行库，再检查是否安装了与程序位数匹配的 Microsoft Visual C++ 可再发行程序包。

### 核对 Qt 和 CMake 的版本

用在线安装器的朋友，可以在刚才的终端里执行：

```text
qmake --version
cmake --version
```

Linux 上如果找不到 `qmake`，您可以直接用 `~/Qt/6.9.1/gcc_64/bin/qmake --version` 试试。完整路径能用的话，把这个 `bin` 目录加进当前终端的 `PATH` 就行。假如 CMake 和 Ninja 也装在 `~/Qt/Tools` 下，您可以按实际目录改下面这行：

```bash
export PATH="$HOME/Qt/6.9.1/gcc_64/bin:$HOME/Qt/Tools/CMake/bin:$HOME/Qt/Tools/Ninja:$PATH"
```

有些 Linux 发行版把 Qt 6 的这个工具叫作 `qmake6`。笔者手头的 Linux 机器用的是发行版仓库里的 Qt 6.12.0，下面这两条命令和输出就是在这台机器上记录的：

```bash
qmake6 --version
cmake --version
```

```text
QMake version 3.1
Using Qt version 6.12.0 in /usr/lib
cmake version 4.4.4
```

第一行的 3.1 是 qmake 自己的版本。咱们要找的是第二行 `Using Qt version` 后面的 6.12.0 和 Qt 库的位置。第三行的 4.4.4 是 CMake 的版本，和 Qt 的版本号不用相同。两个入门工程在 `CMakeLists.txt` 里要求的 CMake 最低版本都是 3.16，您可以对着 [Qt 官方的 CMake 入门示例](https://doc.qt.io/qt-6/cmake-get-started.html)看第一行。

要是您装了 Ninja，再敲一下 `ninja --version`。以后配置工程时，若 CMake 报 `CMake was unable to find a build program`，请看后面点名的是哪一种构建工具。比如您选了 Ninja，就查这个终端能不能找到 `ninja`。这条报错本身看不出您装没装 C++ 编译器。

## 编译一个窗口试试

刚才咱们用 qmake 查了版本，真正构建工程用的是 CMake。比如您选了 MinGW 和 Ninja，等写好工程里的 `CMakeLists.txt`，第一次配置时就可以在工程目录里这样指定构建工具和 Qt 的位置：

```powershell
cmake -S . -B build -G Ninja -DCMAKE_PREFIX_PATH=C:/Qt/6.9.1/mingw_64
```

您留意一下，`CMAKE_PREFIX_PATH` 填的是这套 Qt 的 `bin` 的上一级目录。Linux 上用在线安装器装的 Qt，路径就换成 `$HOME/Qt/6.9.1/gcc_64`。如果 CMake 报找不到 Qt 6，咱们先核对这个目录。

第一次用 Qt 的朋友，笔者建议您在终端里[用 CMake 建个小工程](/develop/02-cmake-first-project)。窗口里出现 `Hello, Qt 6!`，咱们就知道这套工具能编译、运行 Qt 桌面程序了。您还可以按自己的习惯[配置 Qt Creator、VS Code 或 CLion](/develop/05-ide-setup)。

如果您正在读《Qt 6 图形界面编程》，也可以直接[从摆预览文字开始](/gui/01-first-window/01-preview-and-font-size)。咱们在一个空目录里建 `reader-settings`，运行后会看到一个标题为“阅读器设置”的空窗口。还没选好从哪一册开始的朋友，可以看看[全站学习路线](/meta/roadmap)。
