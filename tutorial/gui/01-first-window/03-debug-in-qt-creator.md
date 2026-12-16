---
title: "在 Qt Creator 里调试，回到终端重建同一个工程"
description: "用 Qt Creator 打开 CMake 工程，打断点看局部变量，再回终端重建，解释 Creator 和终端各自的构建目录为什么并存、互不打架。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 在 Qt Creator 里调试，回到终端重建同一个工程

前两篇咱们在终端里把 reader-settings 构建出来了，这一篇咱们换一个入口：咱们用 Qt Creator 打开同一个工程，在调试器里打上断点看看窗口对象在运行时是什么样子的。试完之后咱们再回终端把工程重新构建一遍，您会看到两处构建目录各管各的，咱们互不干扰的。这一篇假定您已经装了 Qt Creator（第 1 篇装 Qt 时工具节点里默认勾上的），前两篇的 reader-settings 工程还能构建通过的。调试器界面的细节笔者按 Qt Creator 的官方文档核对，构建行为笔者在自己的 Linux 机器上验证过。

## 用 Creator 打开 CMake 工程

咱们启动 Qt Creator，走 File 菜单里的 Open File or Project。咱们在文件对话框里进到 reader-settings 目录，选中里面的 CMakeLists.txt。咱们点开它，Creator 看到 CMakeLists.txt 就知道这是一个 CMake 工程的，它接着就弹出配置页面了，让您挑构建这个工程用的套件（kit 是编译器、Qt 版本和调试器的一组配置，Creator 靠它来定整个构建环境的）。

笔者按官方文档核对的描述是：Creator 会替检测到的套件自动配好调试器的，一般不用您手动管。咱们选中机器上装好的那个套件，您点了 Configure Project 之后，Creator 就开始跑 CMake 配置了。配置页面里还有一个构建目录的选择，Creator 默认在工程目录下给它自己建一个目录的，名字里带着套件和构建类型的信息。您看一眼这个名字就行，它跟咱们终端用的 build 目录不是同一个，这个差别后面要用到的。

配置完成了，Creator 就进了编辑模式，左侧的项目树里就能看到 main.cpp 了，咱们双击打开它，跟上一篇写的代码一模一样的。Creator 界面左边那一竖排按钮咱们看着眼熟，它就是模式选择器的，右下角的输出面板会显示构建和运行的消息，这些部件的说明笔者核对的是官方文档的界面导览页。

## 打断点，启动调试

咱们在 main.cpp 里给 `window.show();` 这一行打断点：您在这一行左边的行号旁点一下，行号前就多出一个红点了。断点的意思是程序跑到这一行就停下来，把控制权交给您。

断点打好了，咱们点左下角的调试按钮（图标是一只绿色的虫子，快捷键就是 F5 了），Creator 会替咱们把工程构建一遍，然后它带着调试器把程序启动了起来。程序在 `window.show();` 这一行停住了，编辑器把这行高亮了出来，下方的局部变量面板里列出当前作用域的变量。咱们能看到 `app` 和 `window` 两个变量，您把 `window` 展开往下翻就能看到一长串内部成员了。Creator 自带的调试辅助（debugging helpers 是 Creator 用来显示 Qt 对象的脚本）会把 `QObject` 的内部结构整理成人能读的样子，所以咱们能在这个面板里看到窗口对象里的成员，这一点官方文档的调试页写得明白的。

此刻窗口还没显示出来的，因为断点停在 `show()` 执行之前的。咱们按 F5 让程序继续跑，窗口就出来了。您想再看一遍停下来的样子，您可以在 `return app.exec();` 那一行再打一个断点，调试器走到那里会再停一次的。试完咱们点调试按钮旁边的停止按钮，程序就退出了。

Creator 还能给断点加条件的，比如变量等于某个值的时候它才停下，这个功能在循环里最有用的，眼下咱们这个程序用不上，您知道有它就行，细节您在官方文档的断点页面里能找到。

## 回到终端重建

调试试完了，咱们回到终端。咱们进到 reader-settings 目录，把上一篇的两条命令再敲一遍：

```bash
cmake -B build
cmake --build build
```

第二句跑完了，末尾的还是那一句 `[100%] Built target reader-settings`，程序照常构建了出来，咱们跑 `./build/reader-settings` 照常能起来。您可能要问：Creator 不是刚构建过同一个工程吗，怎么终端还要再构建一遍？

原因是构建目录没共用的。CMake 每次配置的时候，都会把编译器路径、Qt 路径、编译选项这些探测结果写进构建目录里的缓存文件，之后的构建就照着缓存办事。Creator 用的是它自己在配置页面里建的那个目录，缓存里记的是 Creator 挑的配置。咱们终端用的 build 目录，缓存是咱们自己配出来的。两个目录各自存一份缓存的，各管各的，所以 Creator 构建过不代表终端的 build 目录是最新的，咱们回终端时得重新构建一遍。反过来的话，您要是让两个入口共用一个构建目录，两边的配置又不完全一样的，缓存就得反复作废重建了，谁都用不安稳的。

源码是共享的，这一点两边都占便宜的。不管您是在 Creator 里改代码，还是在终端里改的，改动都进的是同一份 main.cpp，两边下次构建都会把它编进去的。平时咱们写代码、调界面在 Creator 里做，出问题要细看编译命令或者写脚本的时候回终端，两边靠的是同一份源码，靠不同的构建目录互不打架的。

## 官方文档参考

本篇的调试器行为与界面描述，笔者核对的是 Qt Creator 官方文档当前的相关页面。构建行为笔者在自己的 Linux 机器（Qt 6.12.0、CMake 4.4.4）上验证过。

- [Qt Creator 文档 · Debugging](https://doc.qt.io/qtcreator/creator-debugging.html)：调试器的启动方式、局部变量与调用栈的查看说明。
- [Qt Creator 文档 · Setting breakpoints](https://doc.qt.io/qtcreator/creator-breakpoints-view.html)：断点的种类与条件断点的用法。
- [Qt Creator 文档 · Adapting the UI](https://doc.qt.io/qtcreator/creator-quick-tour.html)：模式选择器、输出面板等界面部件的导览。

调试和构建您都走过了。下一篇咱们把裸窗口改造成真正的设置窗口：咱们把 SettingsWindow 类拆出来，预览文字和字号输入框咱们也一并摆进去。
