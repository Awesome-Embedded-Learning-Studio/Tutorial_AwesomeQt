---
title: "QErrorMessage：抑制复选框、消息队列和 qtHandler"
description: "“再显示”复选框的方向，抑制记录存在哪、重启后还在不在，showMessage 的两道检查，type 参数怎么换判重的钥匙，消息按富文本渲染，qtHandler 怎么把日志接进对话框。行为对照 Qt 6.9.1 源码。"
classes:
  - QErrorMessage
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QErrorMessage：抑制复选框、消息队列和 qtHandler

QErrorMessage 管的是非致命错误的提示弹窗，您把消息交给它，它弹出一个带复选框的对话框，用户看完点掉它就完事了。致命的错误用 QMessageBox::critical，要用户拿主意的用 question，写日志不弹窗的走 qInstallMessageHandler，几边的分工在手册的 [QMessageBox](/beginner/03-qtwidgets/62-qmessagebox) 和 [QDialog](/beginner/03-qtwidgets/60-qdialog) 两页。

您创建它的时候，和创建别的对话框是一样的，您把父对象传进去，它就归父对象管了：

```cpp
#include <QErrorMessage>

auto *errors = new QErrorMessage(this);
errors->showMessage("无法加载配置文件 config.ini，将使用默认配置。");
```

## 复选框说的是“Show this message again”，勾着才是再显示

您头一回见到它，底部有一个勾着的复选框，上面的文字是“Show this message again”，中文环境里它变成了“再显示此消息”。方向咱们容易读反，它承诺的是再显示，勾着它的消息以后照样弹。构造里它就被勾上了（`qerrormessage.cpp:265`），复选框的文字在 `retranslateStrings()` 里给的是同一句（`qerrormessage.cpp:439`）。

抑制的方向是反的，您取消勾选再关掉对话框，`done()` 检查了复选框的状态，没勾着就把当前的消息记进抑制集合（`qerrormessage.cpp:292–302`）。所以您要跟用户讲清楚，您想让某个错误以后别再弹，所以要去取消勾选再关闭。

咱们还容易漏一处细节，`nextPending()` 每翻出待显的消息，都会把复选框重新拨回勾着的状态（`qerrormessage.cpp:363`）。用户刚对消息甲取消了勾选，乙接着弹出来的时候，复选框又是勾着的。抑制是按条生效的，上一条的选择带不进下一条。

## 抑制记在两只集合里，进程一退就清零

私有类的家底里有两只 `QSet<QString>`（`qerrormessage.cpp:45–46`），咱们挨个看，一只叫 `doNotShow`、按消息的全文记，另一只叫 `doNotShowType`、按消息的 type 记。咱们把整个文件搜过了，连 QSettings 的影子都没有，文件开头的 include 区也不含它。所以抑制记录只活在内存里，用户今天勾掉了一条，明天重新打开了程序，同样的消息还会弹，咱们别指望它替咱们留着。

这一点和 QFileDialog 的做法正好相反，它把上回逛到的目录写进了 QSettings，重启了还能续上。您要跨重启的抑制，就得把判定做在 QErrorMessage 的外面，调它之前咱们用自己的键查一遍 QSettings，查过了才放行给 `showMessage`。键别用消息的全文，用一个消息 ID 这样的稳定字符串，文案改了字，记忆还是完好的。

## showMessage 的两道检查：入队一道，出队一道

咱们从单参数的 `showMessage` 看起，它的身体只有一行，转调了双参的版本（`qerrormessage.cpp:380–383`）。双参的版本开头就把消息交给 `isMessageToBeShown` 过目（`qerrormessage.cpp:398–402`），该函数的一行管了三件事（`qerrormessage.cpp:343–347`），消息非空的检查在头一道，type 为空时查的是 `doNotShow`，type 非空时查的是 `doNotShowType`。但是只要有一件不满足，函数就当场返回了，消息连待显的队列都排不上。过了检查的消息进了 `std::queue` 的待显队列（`qerrormessage.cpp:403`），对话框不可见的时候，显示的就是队头的消息。

出队的时候还有第二道复查，咱们推一个场景给您看。对话框正显示的是消息甲，乙丙接着入了队，用户看完甲时取消了勾选，甲的全文进了 `doNotShow`。`done()` 收尾的时候 `nextPending()` 逐条出队（`qerrormessage.cpp:349–368`），对每条再跑一遍同样的判定（`qerrormessage.cpp:355`），乙要是和甲的全文相同，它在这里就被略过了，直接轮到了丙。

空的消息连头一道检查都过不了（`qerrormessage.cpp:345`），您传了空串进去，它就什么都不做了。您要是纳闷程序里怎么静悄悄的，回头就看一眼传没传空的消息。

## type 参数换的是判重的钥匙

`isMessageToBeShown` 的三元式把 type 的语义写尽了（`qerrormessage.cpp:346`），type 为空时匹配的是全文，type 非空时匹配的是 type，两只集合各管各的。您给三条不同的网络错误挂上同一个 `"NetworkError"`，用户对其中的一条取消了勾选，集合里记下的就是 `"NetworkError"`，另外的两条下次直接不弹了。

反过来看全文匹配的路数，咱们会发现“连接失败”加了句号就成了另一条消息，一个句号之差就是两把不同的钥匙、两条独立的记录。您要是给消息的文案拼上了时间戳或者 IP 地址，每条的全文都不一样，抑制就永远追不上它了。动态的内容要从判重的键里剥出去，要么留在 type 的分类里，要么放到消息的外面自己记。

## 消息正文按富文本渲染

消息的显示落在了 `QErrorMessageTextView` 里（`qerrormessage.cpp:94–103`），它是 QTextEdit 的子类，构造的时候就成了只读（`qerrormessage.cpp:98`）。`nextPending()` 显示消息调的是 `setHtml`（`qerrormessage.cpp:355–360`），只有编译时定义了 `QT_NO_TEXTHTMLPARSER`，它才退而用 `setPlainText`。您写的消息是当 HTML 解析的，正文里出现了 `<root>` 这样的裸片段，它就被当成标签吃掉了，显示缺了一块。

所以您把含用户输入或者文件内容的字符串交进来之前，咱们用 `QString::toHtmlEscaped()` 转义一遍。想按纯文本的换行和空白排版的，`Qt::convertFromPlainText()` 是现成可用的，qtHandler 的内部就是这么处理日志原文的（`qerrormessage.cpp:205–206`）。

## qtHandler() 把日志接进对话框

`qtHandler()` 是个静态的函数，实例不存在它就当场创建一个全局的，装上退出的清理，把窗口的标题设成 applicationName，再把内部的 `jump` 装成全局的消息处理器（`qerrormessage.cpp:329–338`）。装完了之后，您代码里的日志和 Qt 内部的日志就往这个对话框多走了一条支路。

`jump` 的身体里有几道关卡值得咱们看（`qerrormessage.cpp:190–223`）。出口的地方有一个 `qScopeGuard`，它把消息转发给安装之前的处理器（`qerrormessage.cpp:192–195`），所以装了它不等于丢掉 stderr 的输出。接着是类别的过滤，只有默认类别的消息才上屏（`qerrormessage.cpp:200–203`），您用 QLoggingCategory 自定义的类别照旧走老路。上屏的消息被包成了富文本，前缀按类型取自一张五项的数组（`qerrormessage.cpp:176–185`），从 Debug 到 Information 各占了一项。线程也分了岔，主线程是直接调 `showMessage` 的，别的线程走 `QMetaObject::invokeMethod` 排队送回主线程（`qerrormessage.cpp:212–220`）。qFatal 之后的队列走完了，`done()` 的收尾就走 `exit(1)`（`qerrormessage.cpp:311–312`）。

您要把 qtHandler 装进生产版的话，得想清楚了再动手。默认的类别里会有 Qt 内部的告警，弹给最终的用户看，多半是在打扰他们了，调试期没有控制台的场合它才顺手。发布版里把要紧的错误换成您自己调的 `showMessage`，选择权就留在您的手里了。

## 控件路径和原生路径给的图标不一样

构造里设置图标的动作包在 `QT_CONFIG(messagebox)` 的条件编译里，样式给的是 `SP_MessageBoxInformation`，一个信息级的图标（`qerrormessage.cpp:259–264`）。走原生对话框的平台是另一副样子，`helperPrepareShow` 组装的选项里 `setStandardIcon` 给的是 Critical，主文案换成了“An error occurred”，真消息挪进了 informativeText（`qerrormessage.cpp:79–90`）。两条路径给的图标级别是对不上的，您在几个平台上并排跑一遍，看到的错误对话框模样会不一样，移植测试的时候值得留个心。

## 跑一跑配套的工程

入门示例是一个工具栏加日志区的窗口，您在工具栏上点按钮，就能触发普通错误、重复错误、不同 type 的消息和全局的消息处理器。

```bash
cmake -S src/examples/beginner/03-qtwidgets/68-qerrormessage-beginner -B build/68-qerrormessage-beginner
cmake --build build/68-qerrormessage-beginner
./build/68-qerrormessage-beginner/68-qerrormessage-beginner
```

- 您点“触发错误”，弹出一个错误对话框，正文是加载 config.ini 失败的那句话，底部复选框是勾着的。取消勾选后关掉，再点一次，对话框就不来了。
- 您点“重复错误”，日志区记下三次调用，对话框只弹一次，后两次因为全文相同被队列略过了。
- 您点“不同类型”，两条文字相同的消息都弹出来了，因为它们挂的 type 不同，走的是另一只集合。
- 您点“安装处理器”再点“触发警告”，日志区多一条 `[WARNING]` 开头的行，对话框同时弹出来了。stderr 里也有同一行，这是示例自己写的转发。
- 您点“重置抑制列表”，内存里的抑制集合随实例重建清空了，之前被您勾掉的“触发错误”又能弹。示例里删 `QtErrorMessageList` 键的那句 QSettings 调用是个摆设，Qt 6 的 QErrorMessage 从来不往 QSettings 里写东西，删一个没写过的键什么也改变不了，真正起作用的是后面重建实例的那几行。示例代码咱们不动，读者知道这一点就好。

## 另见

- [速查：QErrorMessage](/cheatsheet/03-qtwidgets/68-qerrormessage)，showMessage、type 参数和 qtHandler 的速查卡。
- [手册：QMessageBox](/beginner/03-qtwidgets/62-qmessagebox)，致命错误和要用户拿主意的提示怎么给。
- [手册：QDialog](/beginner/03-qtwidgets/60-qdialog)，对话框的基类，`done()` 的出处。
- [文档：QErrorMessage（Qt 6）](https://doc.qt.io/qt-6/qerrormessage.html)，[qInstallMessageHandler](https://doc.qt.io/qt-6/qtglobal.html#qInstallMessageHandler)，[QSettings](https://doc.qt.io/qt-6/qsettings.html)。
