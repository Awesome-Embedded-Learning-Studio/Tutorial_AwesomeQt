---
title: "QStatusBar：状态栏"
description: "状态栏这个东西，说起来是桌面应用中最不起眼的组件——它永远趴在窗口最底下，默默显示一些辅助信息，用户甚至不会主动注意到它的存在。但恰恰因为它\"一直在那里却不碍事\"，状态栏成了应用向用户传递低优先级信息最自然的地方。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QStatusBar：状态栏


## 1. 前言 / 状态栏是信息分层的第一道门

状态栏这个东西，说起来是桌面应用中最不起眼的组件——它永远趴在窗口最底下，默默显示一些辅助信息，用户甚至不会主动注意到它的存在。但恰恰因为它"一直在那里却不碍事"，状态栏成了应用向用户传递低优先级信息最自然的地方。光标位置、当前操作状态、进度反馈、字符统计、连接状态……这些信息如果用弹窗通知用户，那体验简直是一场灾难；如果完全不显示，用户又会觉得应用对当前状态"一无所知"。状态栏就是解决这个矛盾的方案——它提供一个低干扰的信息展示区域，让需要这些信息的用户随时可以瞥一眼，不需要的时候完全可以无视。

QStatusBar 是 QMainWindow 内置的状态栏组件。和 QToolBar、QMenuBar 一样，它通过 statusBar() 懒创建并获取。QStatusBar 的布局逻辑比较特殊：左侧是临时消息区域（showMessage 显示的文本），中间是通过 addWidget 添加的普通控件，右侧是通过 addPermanentWidget 添加的永久控件。这三块区域的显示优先级和空间分配规则各有不同，理解它们是正确使用状态栏的前提。

今天我们从四个方面展开。先看 showMessage(text, timeout) 的临时消息机制，然后研究 addWidget / addPermanentWidget 嵌入永久控件的方式和区别，接着实现进度条嵌入状态栏的典型模式，最后讨论 clearMessage 与消息优先级的交互行为。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QStatusBar 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QStatusBar、QMainWindow、QLabel、QProgressBar、QPushButton、QPlainTextEdit、QTimer、QTextEdit 和 QAction。

## 3. 核心概念讲解

### 3.1 showMessage(text, timeout)：临时消息机制

showMessage 是 QStatusBar 最基础的功能。调用 showMessage(const QString &text, int timeout = 0) 后，状态栏左侧会显示指定的文本。如果 timeout 大于 0，文本在 timeout 毫秒后自动消失；如果 timeout 为 0（默认值），文本一直显示直到被下一次 showMessage 调用覆盖或者 clearMessage 手动清除。

```cpp
// 显示一条 3 秒后自动消失的临时消息
statusBar()->showMessage("文件已保存", 3000);

// 显示一条持续存在的消息（需要手动清除）
statusBar()->showMessage("正在加载...");

// 手动清除当前消息
statusBar()->clearMessage();
```

临时消息的显示位置在状态栏的最左侧，占据 addWidget 添加的控件之外的所有剩余空间。当 showMessage 被调用时，临时消息会覆盖（而不是挤开）addWidget 添加的控件——准确地说是 addWidget 的控件会被隐藏，只显示临时消息文本。addPermanentWidget 添加的控件不受临时消息影响，它们始终显示在状态栏右侧。

这种行为意味着 showMessage 适合用来显示短暂的、一次性的反馈信息（"文件已保存""操作完成""连接成功"），而需要持续显示的信息（光标位置、字符计数、连接状态指示器）应该用 addWidget 或 addPermanentWidget 来实现。如果你把持续信息也用 showMessage 来显示，当一条临时消息覆盖它时，持续信息就消失了——这不是你想要的效果。

timeout 参数的实现原理是 QStatusBar 内部启动了一个 QTimer，在 timeout 毫秒后自动调用 clearMessage。这意味着 showMessage 的定时器行为和 QTimer 的精度一致——通常足够精确，但在高负载系统中可能有几十毫秒的偏差。对于"显示 3 秒"这种场景，这个偏差完全可以忽略。

```cpp
// 典型的操作反馈模式
void MainWindow::onSaveFile()
{
    // ... 保存逻辑 ...

    if (success) {
        statusBar()->showMessage("已保存: " + filePath, 3000);
    } else {
        statusBar()->showMessage("保存失败: " + errorString, 5000);
    }
}
```

多次调用 showMessage 会覆盖之前的消息——状态栏同一时刻只能显示一条临时消息。如果你在短时间内连续触发了多个操作（比如批量处理文件），每条操作反馈都会覆盖前一条。这在大多数情况下是期望行为（用户只关心最近的状态），但如果你需要累积显示多条消息，需要自己维护一个消息队列或者用 QLabel 来实现。

### 3.2 addWidget / addPermanentWidget：嵌入永久控件

QStatusBar 有两种嵌入永久控件的方式，它们的布局位置和交互行为截然不同。

addWidget(QWidget *widget, int stretch = 0) 把控件添加到状态栏的左侧区域。这个区域同时也是临时消息的显示区域——当 showMessage 被调用时，addWidget 添加的控件会被隐藏，临时消息文本占据整个左侧区域。当 clearMessage 或消息超时后，控件重新显示。这个"被临时消息隐藏"的行为是 addWidget 的核心特征。

addPermanentWidget(QWidget *widget, int stretch = 0) 把控件添加到状态栏的右侧区域。这个区域的控件永远不会被临时消息隐藏——无论 showMessage 显示什么内容，右侧的永久控件始终可见。stretch 参数控制控件在布局中的拉伸系数，和 QHBoxLayout 的 stretch 行为一致。

```cpp
// 左侧：光标位置（会被临时消息隐藏）
auto *positionLabel = new QLabel("行 1, 列 1");
statusBar()->addWidget(positionLabel);

// 右侧：字符计数（始终可见）
auto *charCountLabel = new QLabel("字符数: 0");
statusBar()->addPermanentWidget(charCountLabel);

// 右侧：编码信息（始终可见）
auto *encodingLabel = new QLabel("UTF-8");
statusBar()->addPermanentWidget(encodingLabel);
```

选择用 addWidget 还是 addPermanentWidget 的原则很简单：如果这个控件的信息可以在某些时刻被临时消息覆盖而不影响使用体验（比如光标位置——用户在执行操作时不一定需要看到它），用 addWidget；如果这个控件的信息在任何时候都需要可见（比如进度指示、连接状态、错误指示灯），用 addPermanentWidget。

一个常见的布局模式是：左侧 addWidget 放一个可拉伸的 QLabel 作为永久信息区（比如当前打开的文件名），右侧 addPermanentWidget 放若干固定宽度的信息标签（编码、光标位置、缩放比例）。这样临时消息出现时会覆盖左侧的文件名显示，但右侧的状态信息始终可见。

```cpp
// 左侧：当前文件名（stretch = 1 拉伸占据剩余空间）
m_fileNameLabel = new QLabel("未命名");
statusBar()->addWidget(m_fileNameLabel, 1);

// 右侧：状态信息（依次排列）
m_positionLabel = new QLabel("行 1, 列 1");
statusBar()->addPermanentWidget(m_positionLabel);

m_encodingLabel = new QLabel("UTF-8");
statusBar()->addPermanentWidget(m_encodingLabel);
```

addPermanentWidget 添加的控件从左到右依次排列在状态栏最右侧。addWidget 添加的控件从左到右依次排列在临时消息区域的右边（但在 addPermanentWidget 控件的左边）。整体布局是：[临时消息 / addWidget 控件] ... [addPermanentWidget 控件]。

控件的移除通过 removeWidget(QWidget *widget) 实现。注意 removeWidget 只是从布局中移除控件，不会 delete 它——如果你确定不再需要这个控件，需要手动 delete。

### 3.3 进度条嵌入状态栏

进度条嵌入状态栏是一个经典的 UI 模式——几乎所有桌面应用都在状态栏中显示文件加载、数据导出、网络请求等长时间操作的进度。在 QStatusBar 中嵌入 QProgressBar 非常直接：创建一个 QProgressBar，通过 addWidget 或 addPermanentWidget 添加到状态栏即可。

```cpp
// 创建进度条
m_progressBar = new QProgressBar;
m_progressBar->setRange(0, 100);
m_progressBar->setValue(0);
m_progressBar->setMaximumWidth(200);
m_progressBar->setTextVisible(true);
m_progressBar->setFormat("%p%");

// 添加到状态栏左侧
statusBar()->addWidget(m_progressBar);
```

这里有几个细节值得展开。setMaximumWidth(200) 限制了进度条的宽度——如果不限制，进度条会拉伸占据整个状态栏左侧的可用空间，把其他控件挤到看不见的地方。setFormat("%p%") 设置进度条上显示的文本格式，%p 会被替换为当前百分比。setTextVisible(true) 让这个文本显示在进度条上。

进度条的显示/隐藏控制是一个需要仔细处理的问题。通常的做法是：平时隐藏进度条（m_progressBar->hide()），在需要显示进度时才让它可见，操作完成后再次隐藏。

```cpp
void MainWindow::startLongOperation()
{
    m_progressBar->setValue(0);
    m_progressBar->show();
    statusBar()->showMessage("正在处理...", 0);

    // 模拟长时间操作
    m_operationTimer = new QTimer(this);
    m_operationProgress = 0;
    connect(m_operationTimer, &QTimer::timeout, this, [this]() {
        m_operationProgress += 5;
        m_progressBar->setValue(m_operationProgress);

        if (m_operationProgress >= 100) {
            m_operationTimer->stop();
            m_operationTimer->deleteLater();
            m_progressBar->hide();
            statusBar()->showMessage("操作完成", 3000);
        }
    });
    m_operationTimer->start(50);
}
```

这个例子用 QTimer 模拟了一个分步推进的操作。在实际项目中，进度更新通常来自工作线程（通过信号槽跨线程传递进度值）或者 QProcess / QNetworkReply 等异步操作的进度信号。无论进度来源是什么，核心模式都是一样的：更新 QProgressBar 的 value，操作完成后隐藏进度条。

一个值得注意的细节是进度条应该用 addWidget 还是 addPermanentWidget。大多数应用选择 addWidget——这样当 showMessage 显示临时消息时，进度条被隐藏、消息文本显示出来，不会出现进度条和消息文本挤在一起的尴尬布局。如果你的进度指示是一个"一直可见的状态指示器"（比如 IDE 底部常驻的构建进度条），可以用 addPermanentWidget 让它始终可见。

还有一种更轻量的进度指示方式：QStatusBar 本身不提供内置的进度指示，但你可以用一个小型 QLabel 显示旋转动画（通过 QMovie 加载 GIF）或者简单的"正在加载..."文本，这比完整的 QProgressBar 更节省空间。

### 3.4 clearMessage 与消息优先级

QStatusBar 内部维护了一个消息栈。每次调用 showMessage 时，新消息被推入栈顶；clearMessage 弹出栈顶消息，恢复到栈中的下一条消息（如果有的话）。这意味着 showMessage 的调用是可以嵌套的——这在一个操作触发了另一个需要显示状态的操作时非常有用。

```cpp
// 场景：保存文件时先显示"正在保存..."，完成后显示"已保存"
void MainWindow::onSave()
{
    statusBar()->showMessage("正在保存...", 0);

    // ... 执行保存操作 ...

    statusBar()->showMessage("已保存", 3000);
    // "已保存" 3 秒后消失，恢复到之前的消息状态
}
```

但实际上 QStatusBar 的消息栈只有一层——当前消息。clearMessage 之后恢复的不是"上一条消息"，而是恢复到 addWidget 控件的显示状态。所以消息的优先级逻辑是：临时消息 > addWidget 控件 > addPermanentWidget 控件。showMessage 会隐藏 addWidget 的控件来显示消息文本，clearMessage 或超时后控件恢复显示，addPermanentWidget 的控件始终不受影响。

如果你需要在 clearMessage 之后立即显示另一条消息，只需要再次调用 showMessage——不需要等 clearMessage 完成后再调用。

```cpp
// 错误理解：以为需要先 clearMessage 再 showMessage
statusBar()->clearMessage();
statusBar()->showMessage("新消息", 3000);

// 正确理解：showMessage 直接覆盖，不需要先 clear
statusBar()->showMessage("新消息", 3000);
```

当一条带 timeout 的消息正在显示时，如果你又调用了 showMessage 显示一条新消息，新消息会覆盖旧消息，但旧消息的定时器不会被取消——它仍然会在原来的 timeout 时间后触发 clearMessage，把你刚显示的新消息给清掉。这看起来像是一个 bug，但实际上是 QStatusBar 的设计行为。

```cpp
// 可能的问题场景
statusBar()->showMessage("消息 A", 5000);  // 5 秒后清除

// 1 秒后，用户执行了另一个操作
statusBar()->showMessage("消息 B", 3000);  // 3 秒后清除

// 问题：消息 A 的 5 秒定时器仍然在运行
// 在显示消息 B 的第 4 秒（距离消息 A 已经过去了 5 秒），
// 消息 A 的定时器触发 clearMessage，消息 B 被提前清除了
```

解决这个问题的方法是在每次 showMessage 之前先调用 clearMessage 来清除之前的定时器，或者在应用层面自己管理消息的显示逻辑。如果你确实需要多条消息按顺序显示（比如"步骤 1/3 完成" -> "步骤 2/3 完成" -> "全部完成"），建议自己实现一个消息队列而不是依赖 QStatusBar 内部的消息管理。

currentMessage() 返回当前正在显示的临时消息文本，如果没有临时消息则返回空字符串。你可以用这个方法来判断状态栏当前是否正在显示临时消息。

```cpp
if (statusBar()->currentMessage().isEmpty()) {
    // 状态栏没有显示临时消息，addWidget 的控件应该是可见的
    positionLabel->setText("行 5, 列 12");
}
```

isSizeGripEnabled() 控制状态栏右下角是否显示一个尺寸调整把手（Size Grip）。默认是启用的——在非最大化窗口中，用户可以拖拽这个把手来调整窗口大小。如果你不需要这个功能（比如窗口大小是固定的），可以禁用它：statusBar()->setSizeGripEnabled(false)。

## 4. 踩坑预防

第一个坑是 addWidget 的控件在 showMessage 时被隐藏这个问题。很多新手不知道这个行为，把关键的状态指示器（比如"未保存"提示、连接状态灯）通过 addWidget 添加，结果当一条临时消息出现时这些指示器就不见了。如果你的控件需要在任何时候都可见，务必使用 addPermanentWidget。

第二个坑是进度条的宽度管理。如果不给 QProgressBar 设置 maximumWidth，它会无限制地拉伸，把状态栏中其他控件的空间全部吃掉。建议给嵌入状态栏的进度条设置一个合理的 maximumWidth（通常 150-250 像素），或者在不需要时 hide() 掉。

第三个坑是 showMessage 的 timeout 定时器覆盖问题。连续调用多次 showMessage 时，旧消息的定时器不会被新消息取消——多个定时器可能同时存在，导致消息被意外清除。解决方法是在 showMessage 之前先 clearMessage，或者自己管理消息显示逻辑。

第四个坑是状态栏的高度。QStatusBar 的高度由其内部控件的 sizeHint 决定。如果你添加了一个很高的控件（比如一个没设固定高度的 QFrame），状态栏会被撑高，挤压中央区域的可用空间。建议所有嵌入状态栏的控件都设置合理的 fixedHeight 或 maximumHeight（通常 20-24 像素）。

第五个坑是 QStatusBar 在 QMainWindow 之外的使用。虽然 QStatusBar 可以脱离 QMainWindow 单独使用（它本质上就是一个 QWidget），但如果你把 QStatusBar 放到普通的 QWidget 布局中，它不会有 QMainWindow 中那样的自动管理行为（比如 statusBar() 的懒创建、状态栏自动占据底部等）。如果你不需要 QMainWindow 的完整功能但需要状态栏，可以手动 new QStatusBar 并用 QVBoxLayout 把它放到布局底部。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，中央区域使用 QPlainTextEdit 作为文本编辑器。状态栏布局分为三个部分：左侧通过 addWidget 放置一个 QLabel 显示当前光标位置（行号、列号），中间通过 addWidget 放置一个 QProgressBar（平时隐藏，点击工具栏的"模拟加载"按钮时显示并推进到 100%），右侧通过 addPermanentWidget 放置两个 QLabel 分别显示字符总数和文件编码。工具栏包含"新建""保存""模拟加载"三个按钮。"新建"按钮清空编辑器并 showMessage("已新建文件", 2000)，"保存"按钮 showMessage("已保存", 3000)，"模拟加载"按钮启动 QTimer 模拟进度推进。编辑器的 cursorPositionChanged 信号更新光标位置标签，textChanged 信号更新字符计数。

提示：QPlainTextEdit 的 textCursor(). blockNumber() 返回从 0 开始的行号，positionInBlock() 返回从 0 开始的列号。使用时各加 1 转换为用户友好的显示。

## 6. 官方文档参考链接

[Qt 文档 -- QStatusBar](https://doc.qt.io/qt-6/qstatusbar.html) -- 状态栏类

[Qt 文档 -- QProgressBar](https://doc.qt.io/qt-6/qprogressbar.html) -- 进度条控件

[Qt 文档 -- QLabel](https://doc.qt.io/qt-6/qlabel.html) -- 标签控件

[Qt 文档 -- QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html) -- 主窗口类

[Qt 文档 -- QTimer](https://doc.qt.io/qt-6/qtimer.html) -- 定时器

---

到这里，QStatusBar 的核心用法就全部讲完了。showMessage 显示临时反馈消息，addWidget 嵌入可被临时消息覆盖的信息控件，addPermanentWidget 嵌入始终可见的永久状态控件，进度条嵌入状态栏是长时间操作反馈的标准模式，clearMessage 与消息优先级决定了状态栏的信息显示策略。把这些组合起来，就能搭建出一个信息丰富、层次分明的状态栏系统。

## 进阶：QStatusBar 进阶


窗口三件套——菜单栏、工具栏、状态栏——走到最后一件。55 篇咱们读 QMainWindow 时见过 setStatusBar，旧栏被藏起来排队销毁，那一篇把状态栏当成一只普通部件对待。本篇咱们进 QStatusBar 自己的内部。笔者把 qstatusbar.cpp 从头读到尾，统共 686 行，公开接口背后只有一个私有类撑着，家当少得意外，咱们挨样清点。

引用文件交代清楚。咱们把主战场定在 qstatusbar.cpp 与 qstatusbar.h（qtbase/src/widgets/widgets），sizegrip 的显隐逻辑下探到 qsizegrip.cpp，菜单悬停的转发链路到 qmainwindow.cpp 里核对。配套示例是 examples/advanced/03-qtwidgets/58-qstatusbar-advanced/ 的多区域状态栏，完整玩法放结语。

### 家当只有三样：一张列表、一个字符串、一只定时器

QStatusBarPrivate 在文件开头（第 30-88 行），成员咱们数得过来。items 是一张 QList，每枚 SBItem 装着控件指针、stretch 因子和一枚类别（第 42-47 行），类别只有 Normal 与 Permanent 两个值。tempItem 是一枚 QString，装的正是临时消息（第 50 行）。timer 惰性创建，resizer 指着右下角的 QSizeGrip，出处第 53-57 行。

您在类文档里读到的三类状态指示（第 130-141 行），落进实现只剩两个户口：Temporary 在 items 里没有席位，它就是 tempItem 这枚字符串本身，Normal 与 Permanent 才是列表住户。咱们往下看这枚字符串怎么变成屏幕上的字。

### showMessage：控件被藏起来，文字直接画上去

showMessage 全文在第 490-509 行，咱们把主干摘出来：

```cpp
// 定时器惰性创建，同文本早退（qstatusbar.cpp 第 490-509 行，摘录）
void QStatusBar::showMessage(const QString &message, int timeout)
{
    Q_D(QStatusBar);

    if (timeout > 0) {
        if (!d->timer) {
            d->timer = new QTimer(this);
            connect(d->timer, &QTimer::timeout, this, &QStatusBar::clearMessage);
        }
        d->timer->start(timeout);
    } else if (d->timer) {
        delete d->timer;
        d->timer = nullptr;
    }
    if (d->tempItem == message)
        return;
    d->tempItem = message;

    hideOrShow();
}
```

timeout 大于 0 时定时器头一回才建，timeout 信号直连 clearMessage，start(timeout) 把旧倒计时作废重走，出处第 494-499 行。timeout 传 0 就删定时器，消息常驻，等 clearMessage 或下一条消息来接班。这里有个细节值得停一停：您发了一条与当前文本一模一样的消息，函数在第 504-505 行早退，messageChanged 不发，hideOrShow 也不调，但定时器已经重启。倒计时重新走，界面一个字不动，靠 messageChanged 统计消息条数的代码在这里会漏。

笔者把消息露出界面的链路追完了，分两步。第一步 hideOrShow（第 558-584 行）遍历 items，走到第一枚永久项就 break（第 563-565 行），这就是“永久件永不被打断”的实现级保证，藏的动作压根轮不到它们。非永久件被 hide，同时清掉 WA_WState_ExplicitShowHide 标记（第 566-568 行），标记清了，消息过场的 show 分支（第 569-571 行）才把它们放回来。随后 emit messageChanged（第 574 行），update 只刷 messageRect 一块（第 583 行）。第二步在 paintEvent（第 605-631 行）：给整条栏画 PE_PanelStatusBar 底子，给可见件逐个画 PE_FrameStatusBarItem 小框（第 613-626 行），消息在场时，drawText 把 tempItem 画进 messageRect，出处第 627-630 行。所以入门篇说临时消息会“覆盖” addWidget 的控件，控件确实会被藏起来，入门篇也自注了这半截，本篇补上的是另外半截：腾出来的地方由 drawText 画上文字，没有谁盖在谁上面。

messageRect 的边界在私有类里算（第 91-118 行）。左起 6 像素，右界取第一枚可见永久件左缘减 2，取不到就退到宽度减 12，可见的 sizegrip 也会把右界往左推，RTL 布局整面镜像。currentMessage 把 tempItem 原样奉还（第 536-540 行），咱们拿它配合 messageChanged 就能跟踪消息的完整生命周期。

还有一条白送的通道顺路看。菜单或工具栏动作悬停时的状态提示，QMainWindow::event 收到 QEvent::StatusTip 直接转给 statusBar()->showMessage(tip)，不带超时（qmainwindow.cpp 第 1270-1276 行），QApplication 沿父链上传事件，直到有人接住为止，出处 qapplication.cpp 第 2994-3002 行。您给 QAction 的 setStatusTip 填了文字，状态栏就自动亮，一行连接代码都不用写。

### 两区就是一张列表：addWidget 插队，永久件押尾

addWidget（第 229-234 行）一行转手，落点交给 indexToLastNonPermanentWidget() 决定，返回值加一就是插入位。这个私有函数从列表尾部往前找第一枚非永久件（第 62-71 行），所以您每次 addWidget，新件都落在已有非永久件之后、全部永久件之前，与添加时机无关。addPermanentWidget 反着来，插到 items.size()，永远押尾（第 294-299 行）。

咱们再看 insertWidget（第 255-278 行），里面还有一处贴心：临时消息在场时，新进的 Normal 件当场 hide（第 270-271 行），免得它闪一下又被藏。索引越界时，qWarning 提示一句，回落到合法位置，出处第 264-267 行。

分区落进几何要靠 reformat（第 417-474 行），它每次都把旧布局整只 delete 再重建。有 sizegrip 时外层是 QHBoxLayout 套一只 QVBoxLayout（第 425-429 行），没有就单只 QVBoxLayout（第 433 行）。内层再起一只水平布局，间距 6（第 440 行），咱们看入列的顺序：

```cpp
// 非永久件入列，弹性占位，永久件随后（qstatusbar.cpp 第 444-461 行，摘录）
    for (i = 0; i < d->items.size(); ++i) {
        const auto &item = d->items.at(i);
        if (item.isPermanent())
            break;
        l->addWidget(item.widget, item.stretch);
        int itemH = qMin(qSmartMinSize(item.widget).height(), item.widget->maximumHeight());
        maxH = qMax(maxH, itemH);
    }

    l->addStretch(0);
```

非永久件依次入列，中间 addStretch(0) 弹性占位（第 454 行），永久件排在 stretch 之后（第 456-461 行），sizegrip 挂在外层行布局最右，底对齐（第 463-467 行）。您在屏幕上看到的左边普通件、中间弹性空档、右边永久件加把手，几何来源就是这几行。

嵌入什么控件它都不挑，您塞 QLabel、QProgressBar、QCheckBox，是 QWidget 子类就收。示例把四枚永久件摆进右区：坐标标签（status_bar_demo.cpp 第 54 行）、建好即 hide 的进度条（第 57-62 行）、编辑模式复选框（第 65-66 行）、模式标签（第 69-71 行），复选框一勾，模式标签跟着换字（第 73-75 行）。

### removeWidget：只藏不删，回来要 addWidget 加 show

removeWidget（第 351-365 行）用 removeIf 把项摘出列表，widget->hide()，然后 reformat()。它不 delete，父子关系原样保留，控件您随时可以收回自己处置。查无此件时，debug 构建里补一句 qDebug，出处第 361-364 行。

想把它加回去有个机关。removeWidget 里的 hide 给控件打上了显式隐藏标记，insertWidget 结尾的复活检查 isExplicitlyHidden 会把 show 拦下（第 274-275 行），所以文档叮嘱重新入列要 addWidget 加 show 两句一起调。另一条路也通：您直接 delete 掉子控件，event() 的 ChildRemoved 分支会把列表里的残项清干净（第 670-676 行），不留野项。

频繁显隐的场景咱们换工具。add 一次，之后全靠 show 与 hide 切换，布局自动收缩。示例的进度条就是这么干的：建好时 hide（第 61 行），任务启动 show（第 96 行），收尾再 hide（第 111 行），从头到尾没碰过 removeWidget。

### 高度由 strut 说了算，reformat 整删整建

咱们逐行看 reformat 里算高度那段。maxH 起步于字体行高 fontMetrics().height()（第 442 行），随后每枚件取 qSmartMinSize 高度与控件 maximumHeight 的较小值来比较（第 450-451、459-460 行），sizegrip 的 sizeHint 高度也来比一场（第 464 行），末尾 addStrut(maxH) 把这个高度定成内层布局的最低高，出处第 469 行。状态栏莫名偏高时，赢家常常是 sizegrip，把它关掉或者给子控件设 maximumHeight，strut 就降下来了。

窗口尺寸变化走哪条路？resizeEvent 只有转给基类的一行（第 636-639 行），布局归 QLayout 管。重活在 event() 的 LayoutRequest 分支（第 650-668 行）：重算一遍 maxH，与 savedStrut 不同才重建布局，相同就只 update 一把。您 addWidget 之后高度没变的场景，走的正是省事的短路。

### sizegrip：建房归状态栏，显隐归它自己

咱们从构造函数看起。setSizeGripEnabled(true) 是默认动作，注释里写明它带出一次 reformat，出处第 198-203 行。开它时 new 一只 QSizeGrip 挂给自己，藏起来，installEventFilter，再立一个 showSizeGrip 待办标志（第 393-397 行）。关它时直接 delete（第 399-401 行）。isSizeGripEnabled 只问 resizer 指针在不在（第 376-384 行），不管它此刻可见与否。

显隐的裁判权在 QSizeGrip 自己手里。状态栏这边的 tryToShowSizeGrip 经 invokeMethod 调它的 _q_showIfNotHidden 槽，两处出处分别在 qstatusbar.cpp 第 74-84 行与 qsizegrip.cpp 第 73-88 行，这个槽多问一句：顶层窗口最大化或全屏就不出场。showEvent 也会再试一次（第 589-596 行）。窗口运行中切换状态时，QSizeGrip::eventFilter 过滤顶层的 WindowStateChange，最大化或全屏把自己藏起来，恢复普通状态再现身，出处 qsizegrip.cpp 第 451-464 行。笔者特意去 qsizegrip.cpp 核对了整段链路，看过之后可以放心：咱们不用在最大化切换的代码里伺候它，Qt 替咱们看着。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QStatusBar](https://doc.qt.io/qt-6/qstatusbar.html) -- 状态栏类，showMessage 与两区添加接口的定义处

[Qt 文档 · QSizeGrip](https://doc.qt.io/qt-6/qsizegrip.html) -- 右下角调整把手，最大化与全屏下的显隐规则

[Qt 文档 · QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html) -- 主窗口类，statusBar 懒创建与 StatusTip 的转发处

[Qt 文档 · QProgressBar](https://doc.qt.io/qt-6/qprogressbar.html) -- 进度条控件，状态栏里最常见的嵌入件

---

三件套读完，下一站轮到停靠部件。[3.59 QDockWidget 进阶](59-qdockwidget) 咱们去读多文档布局的持久化，正好接上 55 篇 saveState 埋下的伏笔。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/58-qstatusbar-advanced/，可执行文件 58-qstatusbar-advanced）。在中央区域移动鼠标，右区坐标标签跟着走（status_bar_demo.cpp 第 86-90 行）。点 Start Task，进度条现身推进，期间 “Task running...” 常驻左区（无超时，第 118 行），任务收尾 500 毫秒后进度条退场，“Task completed!” 亮 3 秒（第 110-113 行），四枚永久件全程纹丝不动。再把第 54 行的 addPermanentWidget 改成 addWidget 编译一遍，随便触发一条临时消息，坐标标签当场消失，消息清掉又回来，这就是 Normal 件的待遇。

完成标准照旧。临时消息上屏分哪两步，您指得出。hideOrShow 的循环遇到谁就 break，您说得出。removeWidget 之后想加回控件要补哪一句，您讲得明。状态栏偏高时 strut 里谁在撑，您数得清。
