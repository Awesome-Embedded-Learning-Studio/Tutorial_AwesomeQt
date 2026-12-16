---
title: "QErrorMessage：错误消息对话框"
description: "上两节我们聊了 QFileDialog 和 QProgressDialog，一个是文件操作的标准入口，一个是长任务的标准反馈。这一节轮到 QErrorMessage——Qt 提供的一个专门的错误消息展示对话框。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QErrorMessage：错误消息对话框


## 1. 前言 / 不是所有错误都需要弹窗轰炸用户

上两节我们聊了 QFileDialog 和 QProgressDialog，一个是文件操作的标准入口，一个是长任务的标准反馈。这一节轮到 QErrorMessage——Qt 提供的一个专门的错误消息展示对话框。你可能会问：上一节我们已经有了 QMessageBox::critical() 可以弹错误提示，为什么还需要一个专门的 QErrorMessage？这个问题问得好，答案在于两者的定位不同。

QMessageBox::critical() 是一个"一次性"的错误弹窗——每次调用都会弹出一个新的对话框，用户必须点击 OK 才能继续。这种模式适合致命错误——程序遇到了无法继续的情况，必须停下来让用户知道。但不是所有错误都这么严重。有些错误是"非致命的"——某个配置项读取失败但可以用默认值、某个可选模块加载失败但不影响核心功能、某个网络请求超时但可以重试。这类错误如果每次都用 QMessageBox 弹窗，用户会被无休止的弹窗轰炸到崩溃——特别是当同一个错误在短时间内反复出现的时候。

QErrorMessage 就是来解决这个问题的。它的核心特性是内置了一个"不再显示这个消息"的复选框——用户可以勾选"以后别再烦我这个错误"，之后同一个错误消息就不会再弹出了。这种"可抑制的非致命错误通知"机制在很多大型应用中都有——IDE 的警告日志、浏览器的控制台错误、操作系统的系统日志，都是类似的思路：错误发生了系统知道，用户第一次看到也知道了，但如果用户选择忽略，以后就不打扰。

除了基本的 showMessage 方法之外，QErrorMessage 还可以和 Qt 的全局消息处理器 qInstallMessageHandler 结合使用，把 qDebug / qWarning / qCritical / qFatal 的输出重定向到 QErrorMessage 的对话框中。这种组合让你在开发调试阶段可以把所有警告和错误都可视化展示，同时又能通过"不再显示"机制过滤掉重复的噪音。

今天我们从四个方面展开。先看 showMessage 的基本用法，然后讨论"不再显示"复选框的记忆机制，接着研究如何与 qInstallMessageHandler 结合捕获全局错误，最后看看 QErrorMessage 的适用场景和局限性。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QErrorMessage 在 QtWidgets 模块中，qInstallMessageHandler 在 QtCore 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QErrorMessage、QApplication、QMainWindow、QPushButton、QLabel、QVBoxLayout、QTextEdit、QMessageBoxHandler（全局消息处理函数）和 QDebug。

## 3. 核心概念讲解

### 3.1 showMessage：显示错误消息

QErrorMessage 的基本用法非常简单——创建一个 QErrorMessage 实例，调用 showMessage 方法：

```cpp
QErrorMessage *errorMsg = new QErrorMessage(this);
errorMsg->showMessage("无法加载配置文件 config.ini，将使用默认配置");
```

showMessage 接受一个 QString 参数作为错误消息内容。对话框弹出后会显示消息文字、一个"不要再显示"复选框和一个 OK 按钮。用户点击 OK 后对话框关闭，但如果用户勾选了"不要再显示"，下次对同一条消息调用 showMessage 时对话框就不会再弹出了。

QErrorMessage 默认是一个非模态对话框——调用 showMessage 后代码会立即继续执行，不会阻塞等待用户点击 OK。这和 QMessageBox::critical() 的模态行为不同。非模态的设计是合理的：非致命错误不应该阻塞用户的工作流，用户可以在方便的时候再看错误信息。

QErrorMessage 还提供了一个静态方法 qtHandler()，它返回一个全局的 QErrorMessage 实例，专门用于和 qInstallMessageHandler 配合。我们在 3.3 节会详细讨论这个方法。

另一个需要注意的地方是 QErrorMessage 的复用。你可以对同一个 QErrorMessage 实例多次调用 showMessage 来显示不同的错误消息——每次调用都会在对话框中追加一条消息。但如果前一条消息还没被用户确认就调用了 showMessage，新的消息会排队等待——QErrorMessage 内部有一个消息队列，逐条展示给用户。如果用户对某条消息勾选了"不再显示"，这条消息的后续 showMessage 调用会被静默跳过。

showMessage 有两个重载版本。第一个版本接受一个 QString 参数，就是上面演示的基本用法。第二个版本额外接受一个 QString 类型的 type 参数，用于消息分类：

```cpp
errorMsg->showMessage("网络连接超时", "NetworkError");
errorMsg->showMessage("磁盘空间不足", "DiskError");
```

type 参数和消息文字一起构成了"不再显示"的判重键——即使两条消息的文字完全相同但 type 不同，它们也会被视为两条独立的消息，用户可以分别选择是否抑制。如果你不传 type（使用第一个重载版本），默认的 type 是空字符串，所有没有 type 的消息共享同一个命名空间。

### 3.2 "不再显示"复选框的记忆机制

QErrorMessage 的"不再显示"功能是通过 QSettings 实现持久化的。当用户勾选了复选框并点击 OK 后，QErrorMessage 会把这条消息的内容（以及 type，如果有的话）写入 QSettings。下次再对同一条消息调用 showMessage 时，QErrorMessage 会先检查 QSettings 中是否已经标记了"不再显示"，如果是就跳过弹窗直接返回。

这个持久化机制意味着"不再显示"的选择在应用重启后依然有效——用户今天勾选了"不再显示：网络连接超时"，明天重新打开应用，同样的错误不会再弹出。这既是优点也是潜在的问题。优点是用户体验连贯——他不需要每次打开应用都重新设置一遍。问题在于如果用户误勾选了"不再显示"（或者错误的情况发生了变化），他需要手动清除 QSettings 中的记录才能重新看到那条消息。

QErrorMessage 使用的是应用默认的 QSettings（组织名和应用名由 QCoreApplication::setOrganizationName 和 QCoreApplication::setApplicationName 设置）。存储的键值格式是 Qt 内部实现细节，文档中没有明确说明。如果你想清除所有"不再显示"的记录，最直接的方式是删除 QSettings 中对应的键组：

```cpp
QSettings settings;
settings.remove("QtErrorMessageList");
```

QtErrorMessageList 是 QErrorMessage 在 QSettings 中使用的键名。删除这个键后，所有之前被抑制的消息都会恢复弹出。你也可以通过 QSettings 的 API 来查看哪些消息被抑制了——但这依赖于 Qt 的内部实现细节，不推荐在生产代码中这样做。

一个常见的需求是提供"重置所有被抑制的错误消息"的功能——比如在设置界面中加一个按钮"重置错误提示"。上面的 QSettings::remove 调用就是实现这个功能的核心代码。但需要注意：如果你有一个正在显示的 QErrorMessage 实例，它在内存中也维护了一份被抑制消息的缓存。QSettings 中删除了记录不会影响内存中的缓存——你需要重新创建 QErrorMessage 实例或者调用它的某些内部方法来刷新缓存。最简单的做法是 delete 掉旧的 QErrorMessage 再 new 一个新的。

另一个需要注意的地方是"不再显示"复选框的文案。在 Qt 6 中这个复选框的默认文字是 "Do not show again" 或者"不再显示这个消息"（取决于系统语言）。这个文案不可自定义——QErrorMessage 没有提供设置复选框文字的接口。如果你需要自定义文案或者自定义"不再显示"的行为（比如只在本次会话中抑制而不是持久化），你需要自己用 QDialog + QCheckBox + QTextBrowser 来实现。

### 3.3 与 qInstallMessageHandler 结合捕获全局错误

qInstallMessageHandler 是 Qt 提供的全局消息处理机制。Qt 内部（以及你的代码中）所有通过 qDebug()、qWarning()、qCritical()、qFatal() 输出的消息都会经过这个消息处理器。默认的消息处理器只是把消息打印到 stderr，但你可以安装自定义的处理器来改变消息的目的地——比如写入日志文件、发送到远程服务器、或者弹出一个 QErrorMessage。

QErrorMessage 提供了一个静态方法 qtHandler() 来方便这种集成。qtHandler() 返回一个全局的 QErrorMessage 实例，同时安装一个全局消息处理器，把 qWarning 和 qCritical 的消息转发到这个 QErrorMessage 实例上：

```cpp
int main(int argc, char *argv[])
{
    QApplication app(argc, argv);

    // 安装 QErrorMessage 作为全局消息处理器
    QErrorMessage::qtHandler();

    // 之后所有的 qWarning 和 qCritical 都会弹窗
    qWarning() << "这是一条警告消息";
    qCritical() << "这是一条严重错误";

    return app.exec();
}
```

qtHandler() 做了两件事：首先创建一个全局的 QErrorMessage 实例（如果还没创建的话），然后调用 qInstallMessageHandler 安装一个内部的消息处理器。这个处理器会检查消息的类型——QtDebugMsg 被忽略（调试消息太多了，全部弹窗会疯掉），QtWarningMsg 和 QtCriticalMsg 通过 showMessage 弹窗展示，QtFatalMsg 会调用 abort() 终止程序（这是 qFatal 的默认行为，QErrorMessage 不会改变它）。

安装了 qtHandler() 之后，你的代码中所有通过 qWarning() 和 qCritical() 输出的消息都会自动弹窗——包括 Qt 内部的警告。这意味着你可能会看到一些你之前不知道的 Qt 内部警告弹出来——比如某个属性名拼写错误、某个信号连接失败、某个图像格式不支持。这些警告在没安装 qtHandler() 的时候只是默默打印到 stderr，很容易被忽略。安装之后它们就变得"可见"了，帮你发现代码中潜伏的问题。

但这里有一个权衡需要考虑。qtHandler() 把所有警告都弹窗展示，在生产环境中可能会让用户感到困惑——用户看到了一堆他看不懂的内部警告，不知道该怎么办。所以 qtHandler() 更适合用在开发和调试阶段。在生产环境中，你可以安装自定义的消息处理器，只把你认为用户需要知道的错误转发给 QErrorMessage，其他消息走日志系统：

```cpp
QErrorMessage *errorDialog = nullptr;

void customMessageHandler(
    QtMsgType type,
    const QMessageLogContext &context,
    const QString &msg)
{
    // 所有消息都写入日志文件
    writeToFile(type, context, msg);

    // 只有严重错误才弹窗
    if (type == QtCriticalMsg && errorDialog) {
        errorDialog->showMessage(msg);
    }
}
```

这种自定义处理器给了你完全的控制权——你可以根据消息类型、来源文件、函数名等条件决定哪些消息弹窗、哪些消息只写日志、哪些消息完全忽略。context 参数包含了消息的来源信息（文件名、行号、函数名），你可以用它来实现更精细的过滤策略。

还有一个需要注意的点：qInstallMessageHandler 返回的是上一个消息处理器的函数指针。你可以保存这个返回值，在自定义处理器中调用它来形成处理链——先做你的自定义处理，然后调用原来的处理器保持默认行为（打印到 stderr）。这样你的日志系统和 Qt 的默认输出都正常工作：

```cpp
QtMessageHandler previousHandler = nullptr;

void chainedMessageHandler(
    QtMsgType type,
    const QMessageLogContext &context,
    const QString &msg)
{
    // 自定义处理：写入日志
    writeToFile(type, context, msg);

    // 对特定错误弹 QErrorMessage
    if (type == QtCriticalMsg && errorDialog) {
        errorDialog->showMessage(msg);
    }

    // 调用上一个处理器（保持默认的 stderr 输出）
    if (previousHandler) {
        previousHandler(type, context, msg);
    }
}

// 安装
previousHandler = qInstallMessageHandler(
    chainedMessageHandler);
```

### 3.4 适用场景与局限性

QErrorMessage 适合的场景是"可抑制的非致命错误通知"。拆开来看这三个限定词。"可抑制"意味着用户有权选择不再看到这条错误——如果你有一个错误用户必须每次都看到（比如"密码错误"），那不应该用 QErrorMessage 而应该用 QMessageBox::warning。"非致命"意味着程序可以继续运行——如果错误导致程序无法继续（比如关键配置文件损坏、数据库连接失败且没有 fallback），用 QMessageBox::critical 更合适。"错误通知"意味着这是告诉用户"出了点问题"，而不是请求用户做决策——如果需要用户选择"重试还是取消"，QMessageBox::question 是正确的选择。

具体的应用场景包括：配置文件解析错误（用默认值继续运行）、可选插件加载失败（核心功能不受影响）、非关键网络请求失败（可以后台重试）、文件格式兼容性警告（可以降级处理）、第三方服务调用失败（有本地缓存可用）。

QErrorMessage 也有明显的局限性需要了解。第一个局限性是消息内容的格式——showMessage 只接受纯文本，不支持 HTML 或者富文本格式。如果你需要显示格式化的错误信息（比如带颜色的日志、可点击的链接、嵌入的代码块），需要自己用 QTextBrowser 或者 QLabel 来实现。

第二个局限性是缺乏消息分级。QErrorMessage 不区分"警告"和"严重错误"——所有消息都是同一级别。如果你需要让用户对不同级别的错误有不同的"不再显示"策略（比如警告可以抑制但严重错误不能），需要自己实现。

第三个局限性是"不再显示"的粒度太粗。它只按消息文字和 type 来判重——如果你的错误消息包含动态内容（比如"无法连接到 192.168.1.100:8080"），每次 IP 和端口不同都被视为不同的消息，"不再显示"就失效了。解决方案是把动态内容从消息中剥离出来，只保留固定的模板部分作为判重键，或者使用 type 参数来分类。

## 4. 踩坑预防

第一个坑是在多线程中调用 showMessage。QErrorMessage 是一个 QWidget，所有 QWidget 的操作都必须在主线程中执行。如果你的后台线程检测到错误需要通过 QErrorMessage 通知用户，不能直接调用 showMessage——需要通过信号槽（自动队列连接）把错误消息从后台线程传递到主线程，在主线程中调用 showMessage。

第二个坑是 qtHandler() 的全局影响。安装了 qtHandler() 后，所有 qWarning 和 qCritical 都会弹窗——包括 Qt 内部的、第三方库的、你自己的。Qt 内部的警告有时候非常啰嗦（比如 QStyleSheet 解析错误，一次能弹十几条），这些弹窗在调试阶段有用但在正常运行时会严重干扰用户。所以在生产环境中不要直接用 qtHandler()，而是安装自定义的消息处理器做过滤。

第三个坑是"不再显示"状态的清除。QErrorMessage 把被抑制的消息列表存在 QSettings 中，如果你的应用没有正确设置 QCoreApplication::setOrganizationName 和 setApplicationName，QSettings 可能使用了默认值，导致不同应用之间的"不再显示"记录互相干扰。确保在创建 QErrorMessage 之前就设置好了组织名和应用名。

第四个坑是 QErrorMessage 实例的生命周期。如果你用 new 创建了一个 QErrorMessage 并传了 parent，它会在 parent 销毁时自动销毁。但如果你用了 qtHandler() 返回的全局实例，它的生命周期由 Qt 内部管理——它在 QApplication 销毁时被清理。不要手动 delete qtHandler() 返回的实例。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，中央是一个 QTextEdit 用于显示日志输出，上方是工具栏按钮。"触发错误"按钮调用 QErrorMessage::showMessage 显示一条非致命错误。"重复错误"按钮连续三次调用 showMessage 显示同一条消息——第一次会弹出，用户勾选"不再显示"后，后续两次调用被静默跳过。"不同类型"按钮调用 showMessage 的重载版本，分别显示两条文字相同但 type 不同的消息，验证它们被视为独立的错误。"安装全局处理器"按钮调用 qInstallMessageHandler 安装自定义处理器——qDebug 只写日志不弹窗、qWarning 写日志并弹 QErrorMessage、qCritical 写日志并弹 QErrorMessage。"重置抑制列表"按钮清除 QSettings 中的 QtErrorMessageList 键，恢复所有被抑制的错误消息。

QTextEdit 用于显示所有通过自定义消息处理器处理的消息，充当一个简易的日志查看器。QErrorMessage 实例作为主窗口的成员变量，在整个生命周期内复用。

提示：自定义消息处理器中用 QMetaObject::invokeMethod 把错误消息投递到主线程的 QErrorMessage。重置抑制列表后需要 delete 旧的 QErrorMessage 实例并创建新实例，因为旧实例的内存缓存中还有被抑制消息的记录。

## 6. 官方文档参考链接

[Qt 文档 -- QErrorMessage](https://doc.qt.io/qt-6/qerrormessage.html) -- 错误消息对话框类

[Qt 文档 -- QErrorMessage::showMessage](https://doc.qt.io/qt-6/qerrormessage.html#showMessage) -- 显示错误消息方法

[Qt 文档 -- QErrorMessage::qtHandler](https://doc.qt.io/qt-6/qerrormessage.html#qtHandler) -- 全局消息处理器安装

[Qt 文档 -- qInstallMessageHandler](https://doc.qt.io/qt-6/qtglobal.html#qInstallMessageHandler) -- 全局消息处理函数

[Qt 文档 -- QSettings](https://doc.qt.io/qt-6/qsettings.html) -- 持久化设置类

---

到这里，QErrorMessage 的核心用法就全部讲完了。showMessage 提供了带"不再显示"复选框的错误消息展示，QSettings 持久化确保抑制记录在应用重启后依然有效，qInstallMessageHandler 配合自定义处理器让你可以全局捕获并分类处理 Qt 的调试消息，而"可抑制的非致命错误通知"的定位让 QErrorMessage 在错误处理工具箱中占据了一个不可替代的位置——它填补了"致命错误弹 QMessageBox"和"静默写日志"之间的空白地带。

## 进阶：QErrorMessage 进阶


上一篇 QProgressDialog 收尾时咱们约好，错误消息的抑制机制与 QSettings 持久化在这边碰头。QErrorMessage 正好把两个话题都占全了。它与 [3.66 QFileDialog 进阶](66-qfiledialog) 有一处相像，两者都记用户的偏好，也都靠记忆省掉重复打扰。差别在记忆放在哪，QFileDialog 把上回逛到的目录私底下写进 QtProject 名下的 QSettings，重启还能续上，QErrorMessage 则把用户勾掉的消息全放在内存里，进程一退就清零。为什么待遇差这么多，咱们把 Qt 6.9.1 的 QErrorMessage 源码（qerrormessage.cpp）从头翻到尾，答案就在里面。

引用文件咱们交代清楚。主战场是 qerrormessage.cpp 与 qerrormessage.h（src/widgets/dialogs），全部行为拿这对文件就能对证。入门篇走过的构造与基本用法本篇不重讲，配套示例是拿 QSettings 在外面包了一层的持久化演示窗口，完整玩法放结语。

### 抑制记在哪：两只 QSet 与一次 done()

私有类的家底，咱们列得出九样（qerrormessage.cpp 第 40-48 行）。控件有四件，一枚 QPushButton，一只 QCheckBox，一块 QTextEdit，一块 QLabel。状态也有几样，一只 std::queue<Message> 的待显队列，两只 QSet<QString>，名字分别是 doNotShow 与 doNotShowType，另有 currentMessage 与 currentType，一对 QString。有些资料把它讲成单个集合装消息文本，源码里是两只集合分工，一只按消息全文记，一只按 type 记，后面咱们挨个看它们的写入时机。

复选框的方向笔者要当场摆正。构造里 again->setChecked(true)（第 265 行），文案是 “&Show this message again”（第 439 行），意思是“把消息再显示一遍”，默认是勾着的。抑制发生在反方向，用户取消勾选后关闭对话框，done() 里检查（第 292-302 行）：复选框没勾着时，type 为空就把 currentMessage 插进 doNotShow，否则把 currentType 插进 doNotShowType。有些资料把复选框写成“不再显示”，方向反了，勾上它反而保证消息还会弹。

还有一处细节咱们容易忽略，nextPending 每次翻出待显消息，都会把复选框重新勾回去（第 363 行）。用户刚对消息甲取消了勾选，乙再弹出来时，复选框又是勾着的。抑制只对当时显示的消息生效，您把它理解成按条记忆就好。

### showMessage 的两道检查：入队一遍，出队一遍

咱们从单参数的 showMessage(const QString&) 看起，它只有一行身体，转调双参版本（第 380-383 行）。双参版本（第 398-406 行）开头就把消息交给 isMessageToBeShown 过目（第 343-347 行），该函数一行管三件事，消息非空，type 为空时查 doNotShow，type 非空时查 doNotShowType。任何一件不满足，函数当场返回，消息连队都排不上。过了检查的消息 push 进 pending（第 403 行），对话框不可见时 nextPending 翻出队头再显示。

出队时的复查另有用处，笔者给您推一个场景。对话框正显示消息甲，乙丙接着入队，用户看完甲时取消了勾选，甲的全文进了 doNotShow。done() 收尾时 nextPending 逐条出队（第 349-368 行），对每条再跑一遍 isMessageToBeShown（第 355 行），如果乙与甲全文相同，乙在这一步被略过，直接轮到丙。类文档把行为写得很直白，消息排队按顺序显示，被抑制的自动跳过（第 140-144 行）。空消息连头一道关都过不了（第 345 行），您传空串它什么都不做，也不报错。

待显消息的结构也有旧说法，有些资料称 QErrorMessage 内部用链表挂待显消息。Qt 6.9.1 的源码里是 std::queue（第 44 行），文件顶上的 struct Message 也只有 content 与 type 两个 QString（第 35-38 行），咱们按眼前的代码讲，链表是老版本留下的说法。

### type 参数：另一只集合，另一把钥匙

type 的语义，isMessageToBeShown 一行写尽（第 346 行）：type 为空按消息全文匹配，type 非空按 type 匹配。两只集合各管各的（第 45-46 行），互不串门。您给三条不同的网络错误挂上同一个 type，用户取消勾选其中一条，doNotShowType 里进的是那个 type 字符串，另外两条下次直接不弹。反过来全文匹配意味着“连接失败”与“连接失败。”是两把不同的钥匙，一个句号之差就是两条独立记忆，您要是给消息文案自动拼上时间戳，抑制永远追不上它。

粒度的取舍咱们当场想清楚。type 太粗，语义不相关的错误共享一把钥匙，用户按掉一个，其余全被略过，太细则退化成全文匹配。按错误类别分 type 是比较稳的落点，示例与多数工程实践都这么干。混用会不会乱，结构上放心，两只集合各存各的，互不干扰，但哪条调用走了哪只集合要您自己心里有数，工程里统一策略比两头都用好维护。

### 富文本载体：一块只读 QTextEdit

消息显示在 QErrorMessageTextView 里（第 93-113 行），它是 QTextEdit 的子类，构造即 setReadOnly(true)（第 98 行），尺寸提示 250 乘 75（第 110-113 行）。有些资料称 QErrorMessage 用 QLabel 显示消息、靠 QLabel 自动识别富文本，源码不这么写，nextPending 直接调 setHtml，行号在第 356-360 行。只有编译时定义了 QT_NO_TEXTHTMLPARSER，它才退到 setPlainText。消息一律按富文本渲染，您要是写了 <root> 这类裸片段，它会被当成标签吃掉，显示缺一块。不想吃富文本这亏，您就在组装消息时用 toHtmlEscaped() 转义后再交进来。

qtHandler 的日志路径上倒有现成范本可学，jump 把日志原文经 Qt::convertFromPlainText 转成段落再拼富文本（第 205-206 行），换行与空白它替您料理好了。

### qtHandler()：全局实例接住 qDebug 一家

静态指针 qtMessageHandler 挂在文件里（第 154 行），咱们调 qtHandler() 时，实例还不存在就当场创建，挂上退出清理例程，把窗口标题设成 applicationName，再把 jump 装成消息处理器（第 329-338 行）。

jump 的身体值得咱们逐行看（第 190-223 行）。入口是一只 qScopeGuard，把消息转发给安装之前的处理器（第 192-195 行），文档也写明会转发（第 324 行），所以装了 qtHandler 不等于丢掉控制台输出。接着是类别过滤，只有默认类别的消息才上屏（第 200-203 行），QLoggingCategory 里自定义类别的日志照旧走老路。上屏的消息被包成富文本，前缀按消息类型取自一张五项数组（第 176-185 行），从 Debug 到 Information 共五种类型，各占一项。线程也分了岔，主线程直接调 showMessage，别的线程走 QMetaObject::invokeMethod，排队送回主线程（第 212-220 行）。Fatal 之后 metFatal 置起（第 221 行），队列走完且实例正是全局实例时，done() 收尾走 exit(1)（第 311-312 行）。析构函数另有交代，全局实例销毁时处理器被还原回原样（第 276-287 行）。

生产环境用不用它，咱们想清楚再动手。类别过滤已经替您挡掉自定义类别，可默认类别里仍会有 Qt 内部的告警，弹给最终用户看多半是打扰。调试期没有控制台的场合它很顺手，发布版里把要紧的错误换成您自己调 showMessage，选择权留在手里。

### 持久化：源码里一行 QSettings 都没有

笔者把 qerrormessage.cpp 的 include 区与全文检索过，QSettings 根本没进场（第 4-25 行），两只集合随进程消亡。66 篇的 QFileDialog 是另一副做派，构造时读 QSettings、析构时写回，目录记忆由 Qt 代劳。QErrorMessage 把整件事留给咱们，公开接口咱们数得完，构造、析构、qtHandler，加上两个 showMessage（qerrormessage.h 第 21-33 行）。抑制集合读不出来，设置入口也没有。子类化也够不着，复选框藏在私有类里，done() 虽是虚函数（qerrormessage.h 第 32 行），您重写它同样拿不到勾选状态。

所以跨重启的抑制，咱们把判定做在门外，调 showMessage 之前，用自己的键查一遍 QSettings，查过了才放行。键用什么，示例给出了答案，不用消息全文，用 err_file_not_found 这样的消息 ID 当键，文案改字不影响记忆。示例同时暴露了一个诚实的简化，它在弹出后立刻标记抑制（error_message_demo.cpp 第 121-126 行），没有等用户表态，真正的产品里您会把标记动作挪到用户明确选择之后。QErrorMessage 自带的复选框在这套方案里只是摆设，抑制判定全走外层，Qt 内部的集合与您的 QSettings 各记各的，互不打扰，外层说了算。

### 图标与原生路径：QT_CONFIG(messagebox) 分支

构造里设置图标的动作，包在 QT_CONFIG(messagebox) 的条件编译里，出处是 qerrormessage.cpp 第 259-264 行，样式给的是 SP_MessageBoxInformation，信息级图标。私有类里另有原生对话框的走法（第 62-91 行），helperPrepareShow 组装 QMessageDialogOptions 时 setStandardIcon 给的却是 Critical（第 86-88 行），主文案换成 “An error occurred”（第 86 行），真消息挪进 informativeText（第 87 行），复选框状态也一并传给平台（第 89 行）。控件路径与原生路径给的图标级别不一致，您在不同平台看到的错误对话框，模样可能对不上，移植测试时值得留个心眼。模态默认值也交给平台，构造文档写明默认 window modality 依平台而定（第 229-233 行），macOS 上构造里直接设了模态，带父窗口就 WindowModal，没带就 ApplicationModal（第 240-242 行）。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QErrorMessage](https://doc.qt.io/qt-6/qerrormessage.html) -- 错误消息对话框类，showMessage 与 qtHandler 的定义处

[Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html) -- 持久化设置类，抑制列表的存放方案

[Qt 文档 · QLoggingCategory](https://doc.qt.io/qt-6/qloggingcategory.html) -- 日志类别，qtHandler 只放行默认类别

[Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html) -- 对话框基类，done() 虚函数的出处

---

标准对话框家族走到收尾，下一站 [3.69 QWizard 进阶](69-qwizard)。这一篇咱们看到 QErrorMessage 靠重写 QDialog 的 done() 挂住关闭时机，向导那边换成页面重写流转的虚函数，nextId 与 validatePage 承担的跳转判定在那边等咱们，同样是以虚函数拦截流程的路数。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/68-qerrormessage-advanced/，可执行文件 68-qerrormessage-advanced）。窗口里横着三枚错误按钮加一枚 Reset Suppressed Messages，底下一条状态标签。点 File Not Found Error，错误对话框弹出来，标题是 File Error，正文是两行英文。弹出用的实例来自 qtHandler()，也就是全局单例（error_message_demo.cpp 第 118-121 行）。您再点同一枚按钮，对话框不来了，状态标签提示消息已被抑制，因为示例在弹出后立刻把 err_file_not_found 标记进集合并写回 QSettings（第 121-126 行），判定全在外层。把程序关掉重开再点，对话框仍然不来，抑制列表从 QSettings 读回来了（第 21-25 行），这正是 QErrorMessage 自己做不到的那一半。点 Reset Suppressed Messages，集合清空、键删除（第 98-105 行），三枚错误按钮全部恢复弹窗。还有个小实验留给您，重置之后弹出对话框时看一眼底部的复选框，它又是勾着的，因为 nextPending 每次都把它拨回勾选，行号在 qerrormessage.cpp 第 363 行。

完成标准照旧。两只集合各记什么、抑制写在 done() 的哪几行，您说得出。showMessage 入队与出队两道检查各挡什么，您讲得清。qtHandler 放行哪些类别、转发给谁、Fatal 之后走哪一步，您答得准。跨重启的抑制为什么必须做在门外，您有源码撑腰。
