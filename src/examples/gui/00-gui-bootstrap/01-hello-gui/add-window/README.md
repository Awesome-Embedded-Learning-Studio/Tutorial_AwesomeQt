# add-window：按下按钮才重算的加法窗口

这个示例写给刚从终端 C++ 转到 GUI 的学习者，默认你已经装好 Qt 6。本文只讲怎么把它构建起来、跑起来。

## 示例做什么

运行程序后弹出来的窗口标题是“加法”。你在窗口里能看到两个输入框、一个按钮和一个显示结果的标签，按钮上写的是“计算”。刚打开的时候，两个输入框里已经填好了 `3` 和 `5`，标签上显示的是 `8`。

改一下输入框里的数，你会看到标签还停在 `8`。只有按下了那个写着“计算”的按钮，程序才会重新读一遍输入的数、算出它们的和，再把算出来的结果写到标签上。输入框留空了，或者只打了半个负号，按下按钮以后标签上显示的就是“请输入两个整数”。

## 构建并运行

要生成的可执行文件叫 `add-window`，CMake 里给它起了个名字叫目标，后面输出里的 target 就是指它。你在 `CMakeLists.txt` 里能看到，它只链接 Qt6 的 Widgets 模块（窗口控件的库），按 C++17 的标准编译，里面写的最低 CMake 版本是 3.26。

### 构建

在终端里进到你克隆下来的仓库根目录，就是里面有 `src` 和 `tutorial` 两个文件夹的那一层，再执行下面的命令：

```bash
cd src/examples/gui/00-gui-bootstrap/01-hello-gui/add-window
```

接下来该运行 `cmake -B build` 了，这一步在 CMake 里的名字是配置，你会看到 CMake 找到装好的 Qt，并把构建需要的文件写进 `build` 目录：

```bash
cmake -B build
```

你会在输出末尾看到下面几行，其中的秒数每台机器都不一样，`<工程目录>` 是这个目录的实际路径：

```text
-- Configuring done (0.7s)
-- Generating done (0.0s)
-- Build files have been written to: <工程目录>/build
```

你看到最后那一行，配置就成功了。

配置的时候可能还会出现下面这一行，你可以不去管它。这一行是 CMake 探测 Qt 时找 Vulkan 头文件留下的，没找到就记了一笔。本示例不用 Vulkan 的功能，所以配置照样能完成。

```text
-- Could NOT find WrapVulkanHeaders (missing: Vulkan_INCLUDE_DIR)
```

配置成功了以后运行构建命令，输出的末尾三行是你在 Unix Makefiles 下会看到的：

```bash
cmake --build build
```

```text
[ 80%] Building CXX object CMakeFiles/add-window.dir/main.cpp.o
[100%] Linking CXX executable add-window
[100%] Built target add-window
```

你会看到 `Built target add-window` 这一行，这时可执行文件已经生成在 `build/add-window` 里了。如果用的是 Ninja，最后一行会是下面这样的：`[5/5] Linking CXX executable add-window`。

### 运行

```bash
./build/add-window
```

你会看到一个标题是“加法”的窗口，和前面说的那个一样，两个输入框里已经填好了 `3` 和 `5`，标签上显示的是 `8`。Windows 上生成的可执行文件名是 `add-window.exe`。

改掉其中一个输入框里的整数，你会看到标签上的结果还是旧的 `8`。只有按下了按钮，标签才变成新的和。把输入框清空了再按按钮，标签上显示的就是“请输入两个整数”。窗口关掉了，程序也就结束了。

## CMake 找不到 Qt 时

配置的时候如果你看到报错说找不到 Qt，多半是 CMake 不知道 Qt 装在了哪里。配置的时候加上 `-DCMAKE_PREFIX_PATH=<Qt 目录>`，`<Qt 目录>` 是装好的那套 Qt 所在的目录：

```bash
cmake -B build -DCMAKE_PREFIX_PATH=<Qt 目录>
```

Windows 上的步骤是没有实测过的。例如官方安装器装出来的目录长这样：`C:/Qt/<版本>/mingw_64`。其中 `<版本>` 换成你装的那套 Qt 的版本号，例如 `6.9.1` 这样的版本号，而 `mingw_64` 那一段原样保留，它表示用 MinGW 64 位编译器编译的那套 Qt。`CMAKE_PREFIX_PATH` 在 CMake 里起什么作用，具体的写法见[第一个 CMake Qt 6 工程](../../../../../../tutorial/develop/02-cmake-first-project.md)。

## 接下来看什么

和这个目录并排的还有两个示例：[add-once](../add-once) 是终端里只算一次的加法，[add-window-live](../add-window-live) 的窗口边输入边算。讲这个窗口的文章是[从终端里的一次加法，到一个能反复输入的窗口](../../../../../../tutorial/gui/00-gui-bootstrap/01-hello-gui.md)，你在里面会看到“窗口里多了几样东西”一节讲的是搬进窗口以后多了什么，“什么时候重新算”一节讲的是结果什么时候更新。
