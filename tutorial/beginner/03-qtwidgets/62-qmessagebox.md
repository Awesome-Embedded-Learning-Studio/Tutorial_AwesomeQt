---
title: "QMessageBox：消息对话框"
description: "任何非平凡的桌面应用都需要在运行过程中向用户传递信息或者请求确认。文件保存成功时弹一个提示告诉用户\"已保存\"，网络连接失败时弹一个警告告知用户\"连接超时\"，数据损坏时弹一个严重错误提示让用户知道\"无法恢复\"，"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QMessageBox：消息对话框


## 1. 前言 / 消息对话框是应用与用户沟通的第一道桥梁

任何非平凡的桌面应用都需要在运行过程中向用户传递信息或者请求确认。文件保存成功时弹一个提示告诉用户"已保存"，网络连接失败时弹一个警告告知用户"连接超时"，数据损坏时弹一个严重错误提示让用户知道"无法恢复"，用户点击"删除全部"时弹一个确认对话框问一句"这个操作不可撤销，确定要继续吗"。这些弹窗都有一个共同特征：它们是预定义格式的、短暂的、需要用户点击按钮才会消失的。Qt 中承担这个职责的类就是 QMessageBox。

QMessageBox 继承自 QDialog，但它不需要你手动搭建布局——它封装好了图标区域、文本区域、按钮区域、详细信息折叠区域，你只需要调用静态方法传入标题、文本和按钮组合，Qt 就会弹出一个符合当前平台风格的消息对话框。对于绝大多数"弹一句话问用户"的场景，静态方法一行代码就够了。

但 QMessageBox 远不止"弹个框"这么简单。它支持自定义按钮文字以适应具体的业务语义，支持通过 setDetailedText 添加可折叠的技术细节，支持不同的严重级别（信息、警告、严重、提问）以及对应的系统图标。更关键的是，在工作线程中触发 QMessageBox 是一个需要特别注意线程安全的问题——GUI 操作只能在主线程中执行，QMessageBox 也不例外。

今天我们从四个方面展开。先看四种静态方法 information / warning / critical / question 的用法和区别，然后研究自定义按钮文字的方式，接着讨论 setDetailedText 提供可折叠的技术细节信息，最后解决在工作线程中安全地触发 QMessageBox 这个高频需求。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QMessageBox 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QMessageBox、QApplication、QMainWindow、QPushButton、QVBoxLayout、QTextEdit、QThread、QTimer 和 QMetaObject::invokeMethod。

## 3. 核心概念讲解

### 3.1 四种静态方法：information / warning / critical / question

QMessageBox 提供了四个静态方法，分别对应四种语义级别的消息对话框。它们的使用方式几乎相同——都是传入标题、文本和按钮组合，返回用户点击的按钮——区别在于对话框显示的图标和系统提示音不同。

QMessageBox::information() 用于展示纯信息性质的提示。它的图标是一个蓝色的 "i" 圆圈，表示"告知用户一件事情，不需要紧张"。适用于操作成功提示、版本更新信息、使用提示等场景。

```cpp
QMessageBox::information(this, "保存成功",
                         "文件已保存到 /path/to/file.txt");
```

information() 的默认按钮组合是 QMessageBox::Ok，只有一个"确定"按钮。当然你可以传入其他按钮组合，但对于纯信息提示，一个 Ok 就够了。

QMessageBox::warning() 用于展示警告性质的提示。它的图标是一个黄色的三角形感叹号，表示"有潜在的问题，用户需要注意"。适用于非致命错误、配置冲突、即将过期的证书等场景。

```cpp
auto result = QMessageBox::warning(
    this, "磁盘空间不足",
    "当前磁盘剩余空间不足 500MB，\n"
    "部分功能可能无法正常使用。",
    QMessageBox::Ok | QMessageBox::Abort);
```

warning() 的默认按钮也是 Ok。但警告通常需要用户做出选择（继续或中止），所以经常传入 Ok 和 Cancel / Abort 的组合。

QMessageBox::critical() 用于展示严重错误。它的图标是一个红色的圆圈叉号，表示"出了严重问题，当前操作无法继续"。适用于致命错误、数据损坏、无法恢复的故障等场景。

```cpp
auto result = QMessageBox::critical(
    this, "数据库连接失败",
    "无法连接到数据库服务器。\n"
    "请检查网络连接和数据库配置。",
    QMessageBox::Retry | QMessageBox::Cancel);

if (result == QMessageBox::Retry) {
    reconnectDatabase();
}
```

critical() 的默认按钮是 Ok。对于严重错误，通常需要提供 Retry（重试）和 Cancel（放弃）的组合，让用户选择是重试还是放弃当前操作。

QMessageBox::question() 用于向用户提出一个问题，通常是需要用户确认的操作。它的图标是一个蓝色的问号气泡，表示"需要你做一个决定"。适用于删除确认、覆盖确认、退出确认等场景。

```cpp
auto result = QMessageBox::question(
    this, "确认删除",
    "确定要删除选中的 5 个文件吗？\n"
    "此操作不可撤销。",
    QMessageBox::Yes | QMessageBox::No,
    QMessageBox::No);  // 默认聚焦 No，防止误操作

if (result == QMessageBox::Yes) {
    deleteFiles();
}
```

question() 的默认按钮是 Yes 和 No。最后一个参数是默认按钮——即对话框弹出时光标所在的按钮。对于破坏性操作的确认对话框，建议把默认按钮设为 No / Cancel，这样用户按 Enter 不会误触发破坏性操作。

四种方法的返回值都是 QMessageBox::StandardButton，表示用户点击了哪个按钮。你可以用 switch 或 if 来区分不同的选择。如果用户通过 Esc 键或者关闭按钮关闭了对话框，返回值是 QMessageBox::Cancel（如果有 Cancel 按钮）或者默认的 Escape 按钮——QMessageBox 会自动把 Close / Cancel / Abort 设为 Escape 按钮。

```cpp
auto result = QMessageBox::question(
    this, "退出应用",
    "有未保存的更改，确定要退出吗？",
    QMessageBox::Save |
    QMessageBox::Discard |
    QMessageBox::Cancel,
    QMessageBox::Save);

switch (result) {
    case QMessageBox::Save:
        saveAndQuit(); break;
    case QMessageBox::Discard:
        quitWithoutSave(); break;
    case QMessageBox::Cancel:
        // 用户取消了退出，什么都不做
        break;
    default:
        break;
}
```

这里可以看到三种按钮同时使用的场景。Save 是 AcceptRole（保存然后退出），Discard 是 DestructiveRole（放弃更改退出），Cancel 是 RejectRole（取消退出操作）。QMessageBox 会根据当前平台的风格指南自动排列这三个按钮的顺序。

### 3.2 自定义按钮文字与详细信息展开

静态方法的按钮文字默认是 Qt 内置的标准文字（"确定"、"取消"、"是"、"否"等）。但有时标准文字不能准确表达你的业务语义——比如"是"改成"覆盖"、"否"改成"跳过"、"取消"改成"保留两者"。QMessageBox 允许你通过静态方法的按钮参数直接指定自定义文字。

每种静态方法都有一个重载版本，接受 QMessageBox::StandardButtons 标准按钮组合。如果你想用自定义文字，需要放弃静态方法，改用 QMessageBox 的构造函数或者属性设置方式来创建。

```cpp
QMessageBox msgBox(this);
msgBox.setIcon(QMessageBox::Warning);
msgBox.setWindowTitle("文件冲突");
msgBox.setText("目标位置已存在同名文件。");

// 自定义按钮文字
auto *overwriteBtn = msgBox.addButton(
    "覆盖", QMessageBox::AcceptRole);
auto *skipBtn = msgBox.addButton(
    "跳过", QMessageBox::RejectRole);
auto *keepBothBtn = msgBox.addButton(
    "保留两者", QMessageBox::ActionRole);

msgBox.exec();

if (msgBox.clickedButton() == overwriteBtn) {
    overwriteFile();
} else if (msgBox.clickedButton() == skipBtn) {
    skipFile();
} else if (msgBox.clickedButton() == keepBothBtn) {
    keepBothFiles();
}
```

这里的关键变化是：我们不再用静态方法，而是手动创建 QMessageBox 实例，通过 addButton(const QString &text, ButtonRole role) 添加自定义文字的按钮。exec() 返回后，通过 clickedButton() 获取用户点击的按钮指针，然后和 addButton 返回的指针做比较来判断用户的选择。

addButton 的第二个参数 ButtonRole 决定了按钮在对话框中的排列位置。AcceptRole 的按钮（对应"确认"语义）和 RejectRole 的按钮（对应"取消"语义）会分别放在对话框按钮区域的两侧。ActionRole 的按钮放在 AcceptRole 旁边，适用于那些既不是确认也不是取消的操作——比如"保留两者"。

还有一种更简单的方式来设置自定义按钮文字：先添加标准按钮，然后通过 button(StandardButton) 获取按钮实例修改文字。

```cpp
QMessageBox msgBox(this);
msgBox.setIcon(QMessageBox::Question);
msgBox.setWindowTitle("确认");
msgBox.setText("确定要执行此操作吗？");
msgBox.setStandardButtons(QMessageBox::Yes | QMessageBox::No);

// 修改标准按钮的显示文字
msgBox.button(QMessageBox::Yes)->setText("执行");
msgBox.button(QMessageBox::No)->setText("算了");

msgBox.exec();
```

这种方式的好处是你仍然可以使用 msgBox.result() 来获取 StandardButton 枚举值，而不需要保存按钮指针做比较。

### 3.3 setDetailedText 折叠显示

很多消息对话框的核心文本需要简洁明了——用户不应该在一大段技术信息中寻找"操作成功"这四个字。但同时，当用户需要排查问题时，又需要看到完整的技术细节——比如错误码、堆栈跟踪、请求参数等。QMessageBox 通过 setDetailedText() 提供了一个优雅的解决方案：核心文本正常显示，技术细节被折叠起来，用户点击"显示详细信息"按钮才会展开。

```cpp
QMessageBox msgBox(this);
msgBox.setIcon(QMessageBox::Critical);
msgBox.setWindowTitle("编译失败");
msgBox.setText("项目编译过程中发生错误。");
msgBox.setInformativeText("请检查源代码中的语法错误，"
                          "然后重新编译。");
msgBox.setDetailedText(
    "错误详情:\n"
    "--------\n"
    "main.cpp:42: error: expected ';' after expression\n"
    "    int x = 10\n"
    "            ^\n"
    "widget.cpp:15: warning: unused variable 'temp'\n"
    "    int temp = 0;\n"
    "        ^~~~\n"
    "--------\n"
    "编译器: GCC 13.2.0\n"
    "构建类型: Debug\n"
    "目标平台: Linux x86_64");
msgBox.exec();
```

QMessageBox 的文本区域实际上分三层。setText() 设置主文本，是用户第一眼看到的内容，字号最大。setInformativeText() 设置辅助信息，紧接在主文本下方，字号稍小，用于补充说明。setDetailedText() 设置详细信息，完全隐藏——对话框底部会出现一个"显示详细信息 / Show Details..."按钮（按钮文字取决于系统语言），点击后在对话框底部展开一个 QTextEdit 显示详细文本。

这种三层文本结构的设计理念是：主文本一句话说清楚发生了什么，辅助文本告诉用户应该怎么做，详细信息留给需要深度排查的用户。比如一个网络请求失败的消息框：主文本写"网络请求失败"，辅助文本写"请检查网络连接后重试，如果问题持续存在请联系管理员"，详细信息包含完整的 HTTP 请求头、响应体和错误码。

```cpp
msgBox.setText("网络请求失败");
msgBox.setInformativeText(
    "请检查网络连接后重试。\n"
    "如问题持续存在，请联系系统管理员。");
msgBox.setDetailedText(
    QString("HTTP 请求详情:\n"
            "URL: %1\n"
            "方法: POST\n"
            "状态码: %2\n"
            "响应体:\n%3")
        .arg(url)
        .arg(statusCode)
        .arg(responseBody));
```

setDetailedText 的内容是纯文本——不支持 HTML 或 Markdown 格式。如果你需要格式化的详细信息（比如带颜色的错误高亮），需要放弃 setDetailedText，改用自定义的 QDialog 内嵌 QTextEdit 来实现。

还有一个细节：当 setDetailedText 设置了内容后，QMessageBox 会自动在按钮区域添加一个"显示详细信息"的切换按钮。这个按钮是自动管理的，你不需要手动创建或连接信号。在 Windows 和 Linux 上，详细信息区域在对话框底部展开；在 macOS 上，详细信息会在对话框下方的扩展区域中显示。

### 3.4 工作线程触发 MessageBox 的线程安全方式

Qt 的 GUI 操作有一个铁律：所有涉及 QWidget 的操作都必须在主线程（GUI 线程）中执行。QMessageBox 也不例外——你不能在工作线程中直接调用 QMessageBox::information() 或其他静态方法。如果你这样做，在 Debug 模式下你会看到一个警告："QObject::setParent: Cannot set parent, new parent is in a different thread"，然后对话框可能不显示、显示不正常，或者直接崩溃。

但在实际开发中，工作线程经常需要通知用户一些事情——后台任务完成、下载出错、数据同步冲突等。这时你需要一种线程安全的方式在工作线程中触发 QMessageBox。

最常用的解决方案是使用 QMetaObject::invokeMethod 配合 Qt::QueuedConnection。这个方法可以把一个函数调用投递到目标对象所在的线程的事件循环中——如果目标对象在主线程，那这个函数调用就会在主线程中执行。

```cpp
// 在工作线程中
void WorkerThread::onErrorOccurred(const QString &errorMsg)
{
    // 将 QMessageBox 的显示投递到主线程
    QMetaObject::invokeMethod(
        qApp,  // QApplication 在主线程中
        [errorMsg]() {
            QMessageBox::critical(
                nullptr, "后台任务错误", errorMsg);
        },
        Qt::QueuedConnection);
}
```

QMetaObject::invokeMethod 的第一个参数是目标对象——这里用 qApp（QApplication 实例），它一定在主线程中。第二个参数是你要在主线程中执行的 lambda。第三个参数 Qt::QueuedConnection 表示"把这次调用放到目标线程的事件队列中，等目标线程的事件循环处理到它时再执行"——这是异步的，invokeMethod 立刻返回，不会阻塞工作线程。

如果你需要等待用户在 QMessageBox 中做出选择后再继续工作线程的逻辑，可以用 QMetaObject::invokeMethod 配合 Qt::BlockingQueuedConnection。这个连接类型会让调用线程阻塞，直到目标线程执行完 lambda 并返回结果。

```cpp
// 在工作线程中，需要等待用户确认后才继续
void WorkerThread::onConfirmNeeded(const QString &question)
{
    bool confirmed = false;

    QMetaObject::invokeMethod(
        qApp,
        [&confirmed, question]() {
            auto result = QMessageBox::question(
                nullptr, "确认", question,
                QMessageBox::Yes | QMessageBox::No);
            confirmed = (result == QMessageBox::Yes);
        },
        Qt::BlockingQueuedConnection);

    //BlockingQueuedConnection 会阻塞到这里，
    // 直到用户点击了 Yes 或 No
    if (confirmed) {
        proceedWithOperation();
    } else {
        cancelOperation();
    }
}
```

BlockingQueuedConnection 的行为类似于 QDialog::exec()——它阻塞调用线程（工作线程），但在目标线程（主线程）中正常处理事件循环，所以主线程的 UI 不会被冻结。工作线程会一直等待，直到主线程中的 lambda 执行完毕。

使用 BlockingQueuedConnection 时有一个前提条件：工作线程必须有正在运行的事件循环（或者至少不是在 Qt 的事件循环之外调用）。如果你在 std::thread 中使用 BlockingQueuedConnection，它依赖于 QWaitCondition 的内部实现，通常能正常工作。但如果你在 QThread::run() 的自己的事件循环之外使用它，可能会死锁。

另一种方案是使用信号槽机制。定义一个信号在工作线程中发射，连接到主线程中某个对象的槽函数，在槽函数中弹出 QMessageBox。Qt 的信号槽机制在跨线程时默认使用 Qt::QueuedConnection，所以天然是线程安全的。

```cpp
class Worker : public QObject
{
    Q_OBJECT
signals:
    /// @brief 通知主线程显示错误消息
    void errorOccurred(const QString &title,
                       const QString &message);
};

class MainWindow : public QMainWindow
{
    Q_OBJECT
public:
    MainWindow()
    {
        // Worker 在另一个线程中运行
        m_workerThread = new QThread(this);
        m_worker = new Worker;
        m_worker->moveToThread(m_workerThread);

        // 跨线程信号连接：自动使用 QueuedConnection
        connect(m_worker, &Worker::errorOccurred,
                this, [this](const QString &title,
                             const QString &message) {
            QMessageBox::critical(this, title, message);
        });

        m_workerThread->start();
    }

private:
    QThread *m_workerThread = nullptr;
    Worker *m_worker = nullptr;
};
```

信号槽方式的优点是类型安全、与 Qt 的事件循环深度集成，而且不需要手动处理 QMetaObject::invokeMethod 的细节。缺点是需要定义额外的信号和连接代码。对于简单的"工作线程弹个消息框"场景，QMetaObject::invokeMethod 更直接；对于复杂的多线程通信架构，信号槽更规范。

## 4. 踩坑预防

第一个坑是在工作线程中直接调用 QMessageBox。这是绝对禁止的——虽然有时候它"碰巧"能弹出来（在某些平台和 Qt 版本上），但这是未定义行为，可能在任何时候崩溃或显示异常。养成习惯：凡是涉及 QWidget 的操作，一律在主线程中执行。

第二个坑是 QMessageBox 的父子窗口关系。如果你给 QMessageBox 指定了 parent，它会作为 parent 的模态子窗口弹出——始终在 parent 前方显示，无法操作 parent。如果你传 nullptr，QMessageBox 就是一个独立的顶层窗口。在大多数场景下，传入 this（当前的 QMainWindow 或 QDialog）是正确的做法——消息框和触发它的窗口在视觉上关联。但在工作线程通过 invokeMethod 触发时，你无法直接访问主窗口的 this 指针（跨线程），这时传 nullptr 或者通过 qApp->activeWindow() 获取当前活动窗口。

第三个坑是过多使用 QMessageBox。有些开发者把所有状态变化都弹一个消息框——"加载完成"、"数据已刷新"、"配置已保存"……这会让用户非常烦躁。信息类的消息（操作成功、状态更新）应该通过状态栏或者 toast 提示来展示，只有需要用户做决定或确认的才弹 QMessageBox。如果你的应用一天弹出超过十个 QMessageBox，大概率是交互设计出了问题。

第四个坑是 question() 对话框的默认按钮。默认情况下 QMessageBox::question() 的默认按钮（对话框弹出时获得焦点的按钮）是 Yes。对于破坏性操作的确认（删除、覆盖、放弃更改），这很危险——用户可能习惯性地按 Enter 结果触发了删除。务必在 question() 的最后一个参数指定 QMessageBox::No 或 QMessageBox::Cancel 作为默认按钮。

第五个坑是 BlockingQueuedConnection 的死锁风险。如果你在主线程中使用 BlockingQueuedConnection 投递到主线程自身——这就是死锁，因为主线程在等待自己执行完毕。BlockingQueuedConnection 只能用于跨线程调用，而且调用线程不能是目标线程。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，主窗口上有一组按钮分别触发不同类型的消息对话框。"信息提示"按钮弹出一个 information 对话框，告知"操作已完成"。"警告提示"按钮弹出一个 warning 对话框，告知"磁盘空间低于阈值"，提供"继续"和"中止"两个按钮。"严重错误"按钮弹出一个 critical 对话框，告知"数据库连接失败"，包含 setDetailedText 展示错误码和连接参数，提供"重试"和"取消"按钮。"确认操作"按钮弹出一个 question 对话框，询问"确定要删除选中的文件吗？"，自定义按钮文字为"删除"和"保留"，默认焦点在"保留"上。

另外实现一个"模拟后台任务"按钮，点击后启动一个 QTimer 模拟工作线程，2 秒后通过 QMetaObject::invokeMethod 在主线程中弹出一个 QMessageBox::information，告知"后台任务已完成"。所有消息对话框的结果（用户点击了哪个按钮）显示在主窗口的 QTextEdit 中。

提示：后台任务使用 QTimer::singleShot 模拟，在 timeout 回调中通过 QMetaObject::invokeMethod(qApp, lambda, Qt::QueuedConnection) 弹出消息框。

## 6. 官方文档参考链接

[Qt 文档 -- QMessageBox](https://doc.qt.io/qt-6/qmessagebox.html) -- 消息对话框类

[Qt 文档 -- QMessageBox::StandardButton](https://doc.qt.io/qt-6/qmessagebox.html#StandardButton-enum) -- 标准按钮枚举

[Qt 文档 -- QMetaObject::invokeMethod](https://doc.qt.io/qt-6/qmetaobject.html#invokeMethod) -- 跨线程方法调用

[Qt 文档 -- Synthesizing Mouse Events Example](https://doc.qt.io/qt-6/qtwidgets-widgets-tetrix-example.html) -- 多线程与 UI 交互示例

---

到这里，QMessageBox 的核心用法就全部讲完了。四种静态方法 information / warning / critical / question 覆盖了从信息提示到严重错误到用户确认的全部场景，自定义按钮文字让消息框的语义更贴合具体业务，setDetailedText 的折叠机制在简洁和详尽之间取得了优雅的平衡，QMetaObject::invokeMethod 和信号槽机制解决了工作线程中触发 GUI 的线程安全问题。掌握了这些，你的应用就能在合适的时机、用合适的语气、向用户传达合适的信息。

## 进阶：QMessageBox 进阶


61 篇咱们把 QDialogButtonBox 的角色制读了一遍，这一篇的主角 QMessageBox，内部就带着一只那样的按钮盒，构造那天就造好了。笔者把 qmessagebox.cpp 从头读到尾，发现这个类的多数行为都能顺着按钮盒讲清楚：静态函数怎么挑默认按钮，Esc 谁来接，关闭钮什么时候点不动，全在角色表上打转。

引用文件咱们交代清楚。主战场是 qmessagebox.cpp 与 qmessagebox.h（src/widgets/dialogs），61 篇读过的角色制细节本篇挂链不重讲，入门篇走过的四个静态函数基本用法也不重讲。配套示例是一只四按钮演示窗口，完整玩法放结语。

### 按钮盒是标配：您加的每一枚按钮最后都进同一只盒子

咱们去看出生记录。私有类的 `init`（qmessagebox.cpp 第 258-288 行）造完主文本与图标两块标签才轮到按钮盒，new QDialogButtonBox 落在第 271 行，objectName 叫 qt_msgbox_buttonbox，按钮居中与否听样式的 SH_MessageBox_CenterButtons 提示，按钮盒的 clicked 信号，直接接到私有类的 `buttonClicked` 上（第 271-275 行）。头文件更是直接把 `qdialogbuttonbox.h` 给 include 了，出处 qmessagebox.h 第 9 行，这层关系是明写的。

角色制也是同一套。您调 addButton(QAbstractButton*, ButtonRole)，实现里一行强转就把按钮塞给按钮盒（qmessagebox.cpp 第 906 行），Qt 还在文件头放了两条 static_assert，要求 ButtonRole 与 StandardButton 和 QDialogButtonBox 的枚举值保持同步（第 59-71 行），编译期就管住了。所以 61 篇的角色表在 QMessageBox 里照用，差别只在消息盒替您把关闭也一并办了：任何一枚非详情按钮被点，都走 setClickedButton，发出 buttonClicked 信号，接着调 done（第 516-525 行），对话框当场关闭，包括挂 ActionRole 和 ApplyRole 的按钮，点了都收场。

角色的差事咱们列一张表，出处是 `standardButtonForRole` 的映射（qmessagebox.cpp 第 911-924 行）与 `dialogCode` 的折算（第 478-487 行）。

| 角色 | 消息盒怎么对待它 |
|------|------|
| AcceptRole | 空文字时主题补 Ok，点击折算成接受 |
| RejectRole | 空文字时主题补 Cancel，点击折算成拒绝 |
| DestructiveRole | 空文字时主题补 Discard，危险动作走这里 |
| ActionRole | 详情按钮自己也挂这个角色，点击照样关闭对话框 |
| YesRole 与 NoRole | 肯定与否定的回答，点击分别折算成接受与拒绝 |
| HelpRole | 帮助入口，空文字时主题补 Help |
| ResetRole 与 ApplyRole | 重置与应用，空文字时主题补 Reset 与 Apply |

### 静态函数：一行调用的代价是别人替您挑默认按钮

四个返回 StandardButton 的静态函数（question、information、warning、critical）全走同一个门口，showNewMessageBox（qmessagebox.cpp 第 1727-1765 行）。咱们进去看它干什么：构造一只 QMessageBox，用 findChild 把按钮盒摸出来（第 1745 行），然后拿位掩码把您要的标准按钮挨个 addButton，默认按钮没人指定时就挑第一枚 AcceptRole 的（第 1755-1760 行），最后 exec（第 1762 行），exec 返回 -1 时对外报 Cancel（第 1763 行）。

默认参数咱们在头文件数过（qmessagebox.h 第 168-170、178-180、188-190、198-200 行），information、warning、critical 的按钮默认就是一枚 Ok，question 默认 Yes 与 No，四家的 defaultButton 实参都默认 NoButton。这里有个值得您注意的缝：question 的 Yes 挂的是 YesRole，不是 AcceptRole，所以挑默认按钮那个循环看不上它，默认位置空着。做删除确认这类破坏性操作，咱们把 defaultButton 实参显式传 No，回车落点才稳妥。模态方面，init 里调了 `setModal(true)`（qmessagebox.cpp 第 281 行），类文档也写明静态函数弹的是应用级模态（第 1781-1782 行）。

静态函数的局限入门篇就点过，进阶篇补一条实底的：它内部跑 exec，嵌套事件循环开起来，您没有异步的选法。想要 open 的异步路线就手动构造，QMessageBox 还额外给了一个字符串式便捷重载 open(QObject*, const char*)（qmessagebox.cpp 第 1646-1656 行），槽签名第一个参数带指针就连 buttonClicked，否则连 finished，关闭时自动断开（第 1649-1654 行）。顺手提一句 about 一家，它不在四函数里，返回 void，内部是 WA_DeleteOnClose 加自己的窗口图标当 pixmap，非 macOS 平台照样 exec（第 1910-1946 行）。

### exec 的返回值：标准按钮给枚举，自定义按钮给暗号

execReturnCode（qmessagebox.cpp 第 448-469 行）分两截。您用的是标准按钮，返回值就是那枚 StandardButton 的枚举值，Ok 是 0x400，Yes 是 0x4000，头文件里的值表（qmessagebox.h 第 70-102 行）就是返回值表。您用的是自定义按钮，返回值是一串暗号，Accepted 加上按钮在 customButtonList 里的序号再加一（第 463-465 行），注释写明刻意避开 QDialog::DialogCode 的取值范围。所以自定义按钮的场景里，拿 exec 的返回值跟 QDialog::Accepted 比是没意义的，Accepted 的值是 1，这串值最小从 2 起，两边永远对不上，判断点击用 clickedButton()（第 1151-1155 行），跟 addButton 存下的指针做相等比较。

clickedButton 还有两处时序您记一下。showEvent 一进门就把它清成 nullptr（第 1710 行），所以同一个实例弹第二次，上一次的点击记录不作数。再就是用户按 Esc 而整盒按钮找不出逃生钮时，clickedButton 返回的就是 nullptr，类文档在第 1138-1143 行有明文。

### Esc 与关闭钮：detectEscapeButton 一条链说了算

每次显示前，`setVisible` 都会跑一遍 `detectEscapeButton`（qmessagebox.cpp 第 1665 行），咱们把判定链的顺序数出来（第 1084-1136 行）。您显式 setEscapeButton 过的，直接采用（第 1086-1089 行）。没设过就看有没有 Cancel，有就归它（第 1091-1094 行）。只剩一枚按钮的，那枚就是逃生钮（第 1096-1101 行）。两枚按钮里有一枚是详情按钮的，另一枚接任（第 1103-1111 行）。再往后找唯一的 RejectRole（第 1113-1124 行），然后找唯一的 NoRole（第 1126-1135 行），两类都凑出两枚候选就把结果清空（第 1116-1119 行），整条链空手而归，Esc 就成了废键。

关闭钮的行为也归判定链管。`keyPressEvent` 接到 Esc，就把 `detectedEscapeButton` 点击一遍（qmessagebox.cpp 第 1568-1575 行）。closeEvent 更硬气，逃生钮压根没检出来时它直接把关闭事件 ignore 掉（第 1516-1518 行），窗口点不动。您在 Windows 上跑，`showEvent` 还会顺手把系统菜单里的关闭项灰掉（第 1717-1722 行）。逃生钮在呢，用户点关闭钮就等价于点它，`clickedButton` 与 `result` 都按它填（第 1521-1524 行）。

有种流传的说法是 setDetailedText 会把标题栏关闭钮弄灰，理由是 Qt 要强迫用户用按钮表态。笔者拿源码对过，说法不成立。详情按钮挂的是 ActionRole（第 2632-2633 行），detectEscapeButton 还专门给它开了两按钮特例（第 1103-1111 行），一枚 Ok 加一枚详情按钮的组合照样拿 Ok 当逃生钮，关闭钮照常能用。让关闭钮点不动的条件是整条链找不出逃生钮，比如您给了两枚 RejectRole 按钮，判定链就把结果清空（第 1116-1119 行）。这时候改 windowFlags 也没用，事件在 closeEvent 那一行就被拦下了（第 1517 行）。

### addButton：空文字按钮会被主题补字，removeButton 只摘不删

addButton(QAbstractButton*, ButtonRole) 进门就查文字（qmessagebox.cpp 第 894-904 行）。按钮文字是空的，它就拿角色去 standardButtonForRole 查一枚对应的标准按钮，让平台主题把标准文字填上，比如空文字的 AcceptRole 按钮出来就写着 OK。主题也填不上，才 qWarning 拒收（第 900-903 行）。所以您想造一枚无字按钮走捷径，得到的是一枚挂着标准文字的按钮，表意完全反着来。

removeButton 是只摘不删的好脾气，从按钮盒移除，顺手把 escapeButton 与 defaultButton 里对它的引用清掉，本体一直活着（qmessagebox.cpp 第 963-973 行）。setStandardButtons 换整组时也一样，新列表里不存在的旧默认钮与旧逃生钮引用会被清空（第 990-994 行），您换完按钮组，记得把默认钮与逃生钮重新指定一遍。

### informativeText 与 detailedText：两块按需创建的区域

informativeText 是懒创建的。`setInformativeText` 传了非空字符串，才会去造 informativeLabel（qmessagebox.cpp 第 2677-2690 行），创建时就开自动换行（第 2687 行），文字格式直接跟主文本共用（第 2688 行）。它的字号并不总比主文本小，笔者翻到的小字号只在 macOS 分支里，拿 QTipLabel 的字体给贴标签式的小字（第 2683-2685 行），其他平台两块字号一样，差别只在换行。主文本那头 textFormat 默认 Qt::AutoText（第 1438 行），AutoText 下要不要换行由 Qt::mightBeRichText 说了算（第 1341-1342 行），您的纯文本里恰好含 XML 元字符，就可能被当成富文本排版，类文档在第 631-638 行给的建议，是显式调 `setTextFormat(Qt::PlainText)`。

detailedText 的文字永远是纯文本，属性文档一句写明（qmessagebox.cpp 第 2598 行）。设置时同样懒创建两样东西（第 2626-2635 行）：一块 QMessageBoxDetailsText，内部是只读 QTextEdit，定高一百像素，还不抢焦点（第 108-111 行），顶上一道下陷的横线做分隔（第 104-106 行），选中复制随您，Ctrl+A 全选的快捷键也在 `keyPressEvent` 里备着（第 1583-1592 行）。一枚 DetailButton，文字是 tr 出来的 Show Details 与 Hide Details（第 158-159 行），挂 ActionRole 塞进按钮盒（第 2632-2633 行），点击时在 `buttonClicked` 里翻转详情区显隐，再重算尺寸（第 497-500 行）。

addButton 会把 autoAddOkButton 标志清掉，`setDetailedText` 特意存下来再恢复（qmessagebox.cpp 第 2631-2634 行），注释里写明这是 QTBUG-39334 的修复。效果是您设完详情文本再 exec，一枚按钮都没加，显示前 setVisible 照样把 Ok 自动补上（第 1663-1664 行），盒子不会只剩一枚孤零零的详情按钮。至于整体尺寸，updateSize 最后 setFixedSize（第 418 行），宽度软上限五百像素，硬上限是屏宽减四百八与一千取小（第 357、365 行），超了就给主文本开自动换行（第 374-376 行），所以消息盒不能拖大，多长它自己算。

### setCheckBox：所有权消息盒收走，您别再自己管

文档写得直白，`The message box takes ownership of the checkbox`（qmessagebox.cpp 第 1200 行），这接口 Qt 5.2 就有了，接管语义一直没变。实现里换复选框时旧的藏起来，从布局摘出，父是消息盒才 deleteLater（第 1213-1220 行），新的进网格，摆到按钮盒上方（setupLayout 第 313-319 行）。复选框的生命周期不必咱们自己管，那样叮嘱的旧说法源码不支持，是把别的控件的经验搬过来了。“不再提示”的骨架咱们伪代码给一段。

```cpp
// 伪代码：勾上不再提示并确认后，下次直接执行默认动作
auto* box = new QMessageBox(this);
auto* cb = new QCheckBox(tr("不再提示"), box);   // 挂不挂父都行，setCheckBox 后归消息盒
box->setCheckBox(cb);
box->setStandardButtons(QMessageBox::Yes | QMessageBox::No);
box->exec();
if (box->clickedButton() == box->button(QMessageBox::Yes) && cb->isChecked())
    saveNoConfirmPref();                          // 偏好写进 QSettings，下次跳过弹框
```

### 原生对话框：这条路 Qt 6 还留着，开关比您想的多

canBeNativeDialog（qmessagebox.cpp 第 2802-2829 行）决定走不走原生，咱们把它的否决清单数一遍。全局属性 AA_DontUseNativeDialogs，控件属性 WA_DontShowOnScreen，样式表在场，以及 Option::DontUseNativeDialog（第 2809-2813 行），任一条命中就不走原生。QMessageBox 的子类直接被排除，它拿类名比对识别子类（第 2815-2816 行）。带菜单的按钮也被排除（第 2820-2827 行）。setOption 这对接口是 Qt 6.6 才加的（第 1244-1247 行），所以咱们想所见即所得，老项目还可以用样式表或属性开关间接达成。

真走原生时，标题、主文本一块，informativeText、detailedText 也一块，`helperPrepareShow` 全都转发过去（qmessagebox.cpp 第 2832-2839 行），被您改过文字的标准按钮，会降级成自定义按钮送过去（第 2855-2864 行）。点击回来由 helperClicked 映射到真实按钮再补一次 click（第 534-543 行），注释写明这是为了让外面的行为不管哪条路都一致。不过 button() 的文档提醒在案，您改它返回的那枚按钮的属性，原生实现不一定反映（第 1021-1025 行），深度定制时干脆把原生路径关掉最省心。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QMessageBox](https://doc.qt.io/qt-6/qmessagebox.html) -- 消息盒类，静态函数族与属性 API 的定义处

[Qt 文档 · QDialogButtonBox](https://doc.qt.io/qt-6/qdialogbuttonbox.html) -- 61 篇的主角，角色制与标准按钮的老家

[Qt 文档 · QDialog](https://doc.qt.io/qt-6/qdialog.html) -- exec 与 open 的模态语义，消息盒的父类

[Qt 文档 · QCheckBox](https://doc.qt.io/qt-6/qcheckbox.html) -- 复选框状态读取，不再提示模式的搭档

---

对话框一家走到第三站，下一站 [3.63 QInputDialog 进阶](63-qinputdialog)，它的 getText、getInt、getDouble、getItem 一组静态函数与本篇同款路子，范围控制与输入验证在那边等咱们。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/62-qmessagebox-advanced/，可执行文件 62-qmessagebox-advanced）。点 Information，图标是一枚蓝底白字的 i，setIconPixmap 亲手画的（main_window.cpp 第 76 行），标准图标被它顶掉。点 Warning，按钮区多出一枚 Show Details 按钮，示例没装翻译，按钮文字就是英文原文，展开后详情区定高一百像素，文字可选中复制，Ctrl+A 全选也行。点 Critical，三枚自定义按钮点谁日志记谁（第 147-158 行），咱们再按一次 Esc 试试，Quit Application 会接下这次退出，因为整盒按钮里只有它一枚 RejectRole，判定链挑了它。点 Question，回车与 Esc 都落在 No 上，示例把默认钮设成 No（第 181 行），逃生钮也是判定链挑中的那枚 No，破坏性确认的两道保险它都上齐了。

完成标准照旧。静态函数挑默认按钮挑的是哪个角色，您说得出。自定义按钮下 exec 的返回值为什么不能跟 QDialog::Accepted 比，您讲得明。关闭钮什么时候点不动，链上哪一步拦的，您数得清。setCheckBox 的所有权归谁，您答得上。
