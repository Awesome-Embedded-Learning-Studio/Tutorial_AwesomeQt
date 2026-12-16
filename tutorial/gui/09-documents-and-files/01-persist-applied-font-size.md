---
title: "用 QSettings 保存已经应用的字号，重新打开窗口核对"
description: "咱们把 applied_size_ 写进 QSettings，开窗时读回来，用 12 应用、改 20、取消的实验线核对重开窗口后的字号，顺手看看设置文件落在哪个位置。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 用 QSettings 保存已经应用的字号，重新打开窗口核对

上一卷的结尾咱们留了一个疙瘩，字号咱们应用过 20，咱们重开窗口之后，输入框起步却回到了 12，刚应用的值跟着旧的窗口一起没了。您要是也觉得一个设置窗口不该这么健忘，咱们这一篇就把它治好。咱们要用的东西叫 `QSettings`，它是 Qt 给的一个键值对存取类，咱们把一小段数据按“键 = 值”的格式交给它，它替咱们写进系统里给应用留的位置，程序下次启动了再按键取回来。您带着第八卷第 9 篇的那个设置窗口过来就够了，`applied_size_` 和三个按钮都还是原来的样子。您读完之后，重开窗口时输入框起步就是上次应用过的字号，12 应用、改 20、取消、关掉重开的实验线，每一步存了什么、读了什么，您都能对着日志答上来。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 应用的时候写一行，开窗的时候读一行

写入的时机咱们挑在 `applyFontSize(int)` 里，这个槽是全窗口唯一能改 `applied_size_` 的入口，咱们前面几卷给它定下的限制到这里正好用上，凡是经过它的值就是已经应用的值，写进设置也不会把预览态的临时数字带出去：

```cpp
void SettingsWindow::applyFontSize(int size)
{
    applied_size_ = size;
    preview_label_->setText(QStringLiteral("预览：字号 %1 磅").arg(size));
    QSettings settings(QStringLiteral("AwesomeQt"), QStringLiteral("ReaderWindow"));
    settings.setValue(QStringLiteral("settings/appliedFontSize"), size);
}
```

`QSettings` 的两个参数是组织名和应用名，咱们填 `QStringLiteral("AwesomeQt")` 和 `QStringLiteral("ReaderWindow")`。它俩拼出了设置数据存放的位置，组织名排在了前面，应用名跟在它的后面，您机器上别的 Qt 程序写的设置跟咱们的互不打扰。键名 `settings/appliedFontSize` 里的斜杠表示分层，读出来会归在 settings 底下的一组里。整个应用共用的是一份设置，窗口开几个、重开几次了，读写的都是同一份。

读的时机放在设置窗口的构造函数里。咱们读不到键的时候，`value` 的第二个参数给了默认值 12，这正是全书从头到尾的基线，第一次启动的窗口跟以前一样从 12 起步：

```cpp
QSettings settings(QStringLiteral("AwesomeQt"), QStringLiteral("ReaderWindow"));
const int stored = settings.value(QStringLiteral("settings/appliedFontSize"), 12).toInt();
font_size_spin_->setValue(stored);
applyFontSize(stored);
```

末尾咱们调的这一次 `applyFontSize(stored)` 把读回来的值提交成了已应用态，又把它原样写了回去。您看着像是重复写，可它省了咱们一套特判，构造出来的窗口永远有完整的已应用态，后面取消、确定走的路跟平时一模一样。这一行笔者实测过开销，也就是多写了键值对里的一次，咱们不值得为它加分支。

## 位置随平台变，打印 fileName 亲眼核对

`QSettings` 把文件放在了哪儿，这件事咱们交给 Qt 按平台定。笔者核对的是 Qt 6.9.1 的源码。qsettings.cpp 的类文档里有一节 Platform-Specific Notes，三个平台的存放位置它都写清了。Linux 这类 Unix 系统在 NativeFormat 下用的文件是 `$HOME/.config/组织名/应用名.conf`，macOS 上的是一份 plist，路径是 `$HOME/Library/Preferences/com.组织名.应用名.plist` 这样的，Windows 上没有对应的文件，键值对写进的是注册表 `HKEY_CURRENT_USER\Software\组织名\应用名`。咱们不用死记这些位置，想知道实际落在哪儿的，拿 `fileName()` 打印一下就行了。笔者在自己机器上打印出来的正是用户配置目录下的 `AwesomeQt/ReaderWindow.conf`，跟源码的口径一致。您打印出来的路径会带着您自己的用户名，Windows 的读者看到的是注册表路径，这是正常的，位置本来就是跟着平台走的。

跑完了实验之后，咱们把配置文件打开看了一眼，里面的全部内容就下面这几行：

```ini
[settings]
appliedFontSize=12
```

咱们写进 `setValue` 的键名是 `settings/appliedFontSize`，落到文件里变成了组名加键名，您日后翻到它的时候按上面的格式对回去就好。

## 把实验线走一遍，逐行对日志

书里的实验咱们已经替您跑过了。为了给每一步留出处，咱们在 `applyFontSize` 和构造函数里各加了一行打印，main 函数的开头把旧的设置清掉了，咱们从空白状态起跑。操作序列跟上一卷的一样，咱们把字号 12 应用过，把输入框改到了 20，点了取消，关掉了窗口，再开一个新的。程序打印出来的日志笔者原样贴在下面：

```text
read: settings/appliedFontSize = 12
preview: 12
applied: 12
preview: 20
preview: 12
finished: 0, applied: 12
read: settings/appliedFontSize = 12
preview: 12
applied: 12
applied after reopen: 12
finished: 0, applied: 12
```

头三行是新设置窗口出生时的记录。read 那一行是构造函数读到的值，文件被咱们清空过，键读不到的时候，默认值 12 顶了上来。跟着的 preview: 12 是 `setValue(12)` 触发 `valueChanged` 的结果，applied: 12 是构造函数末尾的初始提交。中间四行您在上一卷见过一样的形状，preview: 20 只进了预览，取消把输入框退了回去，finished 报的结果码是 0，退出时的已应用值还是 12。这一回跟上一卷的差别在底下，改到 20 的数字这回虽然没有被应用，可它也没有把存着的 12 冲掉，取消之后设置里的键仍然是 12。

后四行是重开窗口的记录，本篇要治的病在这儿见分晓。read 那一行读回来的是 12，它这回可不是默认值顶上来的，文件里真存着的 12 被咱们读到了。上一卷的窗口重开时只能回到代码里写死的基线，咱们这一卷的窗口重开时读到的是上次应用过的值。applied after reopen: 12 这一行的打印，印证了窗口里的已应用态已经接上了设置里的值。您要核对的分工是“取消不写设置、应用才写”，把实验改成应用了 20 再重开，read 那一行就会跟着变成了 20。笔者照这个改法又跑了一遍，操作的次序是咱们把 12 应用过，把输入框改到了 20，这次点的是应用，关掉了窗口再重开。输出笔者原样贴在下面：

```text
read: settings/appliedFontSize = 12
preview: 12
applied: 12
preview: 20
applied: 20
finished: 1, applied: 20
read: settings/appliedFontSize = 20
preview: 20
applied: 20
finished: 1, applied: 20
```

applied: 20 把点应用的提交记了下来，finished 报的结果码是 1，重开窗口的 read 读到的就是 20。日志里随机器而异的只有您自己加的打印，键值本身是谁跑都一样的。

## 写文件的时机，比您想的晚一点

咱们调完了 `setValue`，文件里的那行字还没落上去，这一点笔者实测过，`setValue` 返回了之后马上读文件，读到的它还不存在。`QSettings` 的写是攒着的，源码里 `sync()` 的函数文档写了，这个函数会把没存的变化写进存储，析构函数会自动调它的，事件循环也会隔一阵调一次的。平时咱们不用管它，程序正常退出的时候一定写得上去，笔者的 conf 文件就是进程退出之后才出现的。您想立刻写进去的话，比如写完了马上有别的进程要读，咱们就自己再调一次 `settings.sync()`。还有一条边界您记一下，进程要是被系统直接杀了，攒着没写的那部分就丢了，设置这么小的数据每次写完就 sync 一次，多花的是一次小写入，换来的是马上就能见到的文件，权衡在您手里。

字号保住了，可窗口缺的那样东西咱们还没有补，阅读器到现在没有打开过一个真正的文档。下一篇咱们给文件菜单加上“打开…”，咱们从 `QFileDialog` 选出路径，把内容读进了正文区，再看路径失效和没有权限的时候，读不到的情况该怎么提示。

## 官方文档参考

设置存放位置的三个平台口径，笔者对照的是 Qt 6.9.1 源码里 qsettings.cpp 类文档的 Platform-Specific Notes 一节。`sync()` 的触发时机笔者在同一个文件的 sync() 函数文档里核对过。下列文档笔者都打开看过：

- [Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html)：组织名与应用名、键的分层写法、各平台存放位置的说明。
