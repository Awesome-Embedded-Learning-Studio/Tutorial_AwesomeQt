---
title: "信号与槽"
description: "Qt 对象间解耦通信的机制：信号是事件声明、槽是可调用目标，新式
函数指针 connect 自带编译期检查，跨线程时 Qt 自动把参数打包排队投递到目标线程。
四个坑各有各的崩法——Lambda 捕获野指针的偶发崩溃、漏 Q_OBJECT 信号连不上、
工作线程直接碰 GUI、重载信号连接歧义。配套可跑示例在
src/examples/beginner/01-qtbase/02-signal-slot-beginner/。"
---


# 信号与槽


一个按钮被点击之后，该让谁知道这件事？最直接的写法：让按钮持有窗口的指针，点击时直接调窗口的函数。能跑，但代价是两头互相知道——按钮得清楚"谁"会响应它，窗口也得知道按钮的类型，换个窗口按钮跟着改，换个按钮窗口跟着改。

Qt 的答案是信号与槽。按钮只说"我被点击了"，谁来听、听完做什么，它一概不知；窗口只说"我关心点击事件"。两边互不相识却能协作，中间的连接交给元对象系统，咱们只要告诉它"把这两个连起来"。

从回调函数过来的朋友可能会问：注册个回调不也能解耦？能，但解耦只是表层收益。信号槽真正值钱的地方是跨线程天生安全——参数打包、投递到目标线程、排队执行，这些 Qt 全包了；再加上自动断开（对象销毁连接跟着断）和一发多收。这些下文都会用到。

其实笔者认为，信号槽的核心在于：发射者不需要知道接收者的存在。上一篇 [1.1 QObject 与元对象系统](01-qobject-meta-system) 把 Q_OBJECT 与对象树备好了课，本篇专心讲通信本身。

## 信号与槽是什么：一个只声明，一个真干活

信号（Signal）是一句"事件声明"——按钮被点击、滑块值变、数据加载完成，声明本身不含任何实现；槽（Slot）是一个可调用目标，成员函数、静态函数、Lambda 都行。信号一响，连到它的槽全部被调用。

```cpp
class Counter : public QObject {
    Q_OBJECT

public:
    Counter(QObject *parent = nullptr) : m_value(0) {}

    void setValue(int value);

signals:
    void valueChanged(int newValue);

public slots:
    void printValue() const {
        qDebug() << "Current value:" << m_value;
    }

private:
    int m_value;
};
```

您在八竿子打不着的另一个类里定义槽、连上这个信号，照样工作——声明和定义完全分开，是这套机制松耦合的根源。signals: 这个关键字本质是 public（moc 预处理时会特殊对待），Qt 用它标记"这一段是信号"，属于约定成俗。

这份约定生效有个前提：moc 真的处理了这个类。图省事不写 Q_OBJECT 的话，约定落空——不少人先写 signals 和 connect，想着"跑起来再补"，结果编译通过、信号永远连不上，因为没被 moc 处理的类，signals: 下面就是一串普通成员函数声明，怎么连都不响。继承 QObject 的第一件事就是加 Q_OBJECT，没有例外；根子（moc 的扫描机制）[1.1 篇](01-qobject-meta-system) 拆过了，这里不重讲。

## connect：让编译器替咱们守门

```cpp
Counter counter;
connect(&counter, &Counter::valueChanged,
        &app,    &QApplication::quit);
```

counter 发射 valueChanged 时，app 的 quit 被调用。注意咱们没写参数类型——新式语法用函数指针，参数匹配检查交给编译器：信号带的参数槽收不下，直接编译失败。这种错在编译期报，比运行期崩友好太多。一次性的小逻辑不必单写槽函数，Lambda 直接上：

```cpp
connect(&counter, &Counter::valueChanged, [](int newValue) {
    qDebug() << "Value changed to:" << newValue;
});
```

今年都 Qt6 了，网上还能刷到大量 SIGNAL/SLOT 宏的老写法：

```cpp
// 请不要这样写了，求你了
connect(sender, SIGNAL(valueChanged(int)),
        receiver, SLOT(onValueChanged(int)));
```

宏语法没有上面那道编译期检查，错误全拖到运行期才爆。比如手一抖把 valueChanged 打成 valuChanged：编译通过，运行不报错，信号发了槽永远不来，排查起来能耗掉一下午，最后发现只是少了个 e。同样的拼写错误放在函数指针语法下，编译期直接报错，定位就在那一行。

函数指针语法自己也有个小门槛：重载信号。QSlider 的 valueChanged 有重载时，`&QSlider::valueChanged` 让编译器犯了难——有好几个重载，您指的是哪个？直接报编译错误。用函数指针变量把地址取出来，或者 QOverload 显式指定，都行：

```cpp
// 错误：编译器无法确定是哪个重载
connect(slider, &QSlider::valueChanged, [](int value) {
    // 编译错误！
});

// 正确方式一：显式指定函数指针类型
void (QSlider::*valueChangedSignal)(int) = &QSlider::valueChanged;
connect(slider, valueChangedSignal, [](int value) {
    qDebug() << value;
});

// 正确方式二：用 QOverload
connect(slider, QOverload<int>::of(&QSlider::valueChanged), [](int value) {
    qDebug() << value;
});
```

## 同步、异步与跨线程：谁来排队，Qt 说了算

发射者和接收者同线程，默认同步——发射处阻塞到槽执行完，跟直接调函数没区别。跨线程时 Qt 自动转异步：发射立即返回，参数打包送到接收者线程排队执行。想显式控制也有：

```cpp
// 强制同步（直接调用）
connect(sender, &Sender::signal,
        receiver, &Receiver::slot,
        Qt::DirectConnection);

// 强制异步（排队执行）
connect(sender, &Sender::signal,
        receiver, &Receiver::slot,
        Qt::QueuedConnection);
```

绝大多数场景让 Qt 自动判断就好。"自动"背后怎么认线程归属，是 [进阶篇 1.02](02-signal-slot) 和 [专家篇 1.02 源码拆解](../../expert/01-qtbase/02-signal-slot-internals-expert) 的主菜，这里只要求会用，机制细节留给上面两篇。

异步这一端有个容易被忽视的前提：排队执行靠的是事件循环在转。空口说不直观，咱们动手看：配套示例在 `src/examples/beginner/01-qtbase/02-signal-slot-beginner/`（`cmake -B build && cmake --build build` 跑起来，七段输出对应七种用法）。做个实验：示例 5 里等定时器的那行 `QCoreApplication::processEvents();` 注释掉再跑，程序卡死在示例 5——事件不派发，`QTimer::singleShot` 的回调永远不来，`timerDone` 永远不翻转，while 循环空转。排队调用能不能落地，取决于事件循环在不在转，这个实验比文字描述直观。

跨线程还有一条 Qt 的硬规定：所有 GUI 操作必须在主线程。您在工作线程里直接 `label->setText("Done")`，可能崩、可能界面诡异、也可能暂时没事然后在某个不可预测的时刻出错——而且崩溃位置常常不在碰 GUI 的那一行，排查难度翻倍。正确做法就是用信号槽：工作线程发信号，主线程的槽更新 UI，跨线程排队 Qt 自动做。

```cpp
// 错误：在工作线程中直接操作 UI
void WorkerThread::run() {
    label->setText("Done");  // 崩！
}

// 正确：使用信号槽让 Qt 自动跨线程
class WorkerThread : public QThread {
    Q_OBJECT
signals:
    void textChanged(const QString &);
};

// 连接到主线程的槽
connect(worker, &WorkerThread::textChanged,
        label, &QLabel::setText);
```

## Lambda 作槽：捕获的对象必须活到信号发射

```cpp
QSlider *slider = new QSlider(Qt::Horizontal);
QLabel *label = new QLabel;

connect(slider, &QSlider::valueChanged, [&](int value) {
    label->setText(QString("Value: %1").arg(value));
});
```

`[&]` 把 label 的引用捕进来，直观好用，但问题也出在捕获上：捕获指针或引用时，得保证信号发射那一刻对象还活着。函数里 new 了个 QLabel、Lambda 捕获它的指针连上信号，函数返回后对象在别处被删，信号再发射时，Lambda 摸到的就是野指针——不然您会收获一个非常漂亮的 segfault。这种崩溃还是偶发的，取决于信号什么时候来、对象什么时候死，排查起来相当磨人。

根子是连接的生命周期没人管，解法两条：connect 时把对象作为 context object 传进去，对象销毁连接自动断；或者用 QPointer 包装，访问前先验活。

```cpp
// 思路一：用 context object
QLabel *label = new QLabel;
connect(slider, &QSlider::valueChanged, label, [label](int value) {
    if (label) label->setText(QString::number(value));
});

// 思路二：用 QPointer
QPointer<QLabel> safeLabel = label;
connect(slider, &QSlider::valueChanged, [safeLabel](int value) {
    if (safeLabel) safeLabel->setText(QString::number(value));
});
```

## 连接的生命周期

连接不是永生的。发送者或接收者销毁，连接自动断——对象都没了，连接留着也没用。要手动管理时，connect 返回的句柄就是把手：

```cpp
QMetaObject::Connection conn = connect(sender, &Sender::someSignal, [](int value) {
    // 一次性处理
});

// 处理完后断开
disconnect(conn);
```

重构代码、临时屏蔽某条连接时用得上，其余时候交给自动断开就好。

## 官方文档参考

文中代码与行为均在 Qt 6.2+ / C++11 验证；Qt 5 迁移对照表见[环境搭建篇](../00-environment-setup/00-qt6-install)。

[Qt 文档 · Signals & Slots](https://doc.qt.io/qt-6/signalsandslots.html) · 信号槽的官方完整说明，包含所有连接类型和高级用法

[Qt 文档 · QObject::connect](https://doc.qt.io/qt-6/qobject.html#connect) · connect 函数的详细重载列表和参数说明

[Qt 文档 · QMetaObject::Connection](https://doc.qt.io/qt-6/qmetaobject-connection.html) · 连接对象的生命周期管理

[Qt 文档 · Qt::ConnectionType](https://doc.qt.io/qt-6/qt.html#ConnectionType-enum) · 所有连接类型的枚举定义和说明

---

日常开发里八成的信号槽场景，本篇的内容够用了。想动手的，跑配套示例：把某条 connect 的参数改错，看编译器报什么；或按上文的实验把事件循环掐断，看程序卡在哪。下一篇 [1.3 字符串与编码](03-string-encoding)，讲 QString 和编码的常见陷阱。

## 进阶：信号与槽：工程级深度剖析


## 1. 前言 / 从「能用」到「用对」

入门篇里我们一起搞定了信号槽的基本连接姿势——新式函数指针语法、Lambda 槽函数、多槽连接、基础断开，这些够我们把代码跑起来了。说实话，单线程、UI 逻辑简单的项目，入门篇确实覆盖了 80% 的场景。但工程项目和 Demo 之间的差距就藏在剩下那 20% 里——多线程 BlockingQueuedConnection 死锁、Lambda 捕获已 deleteLater 的对象导致偶发崩溃、单元测试里信号验证不可靠……光知道 connect 和 emit 远远不够。

这篇我们一起来把 Qt::ConnectionType 每一个枚举值拆干净，搞清楚 Lambda 捕获在信号槽语境下的真实陷阱，学会用 QMetaObject::Connection 做精确的连接生命周期管理，最后聊聊不同 connect 语法的性能差异。

## 2. 环境说明

本文档基于 Qt 6.2+ 编写，使用 C++17 标准。默认你已经理解 QThread 基本用法和 Qt 事件循环机制，因为接下来我们会反复提到「事件循环是否在运行」这件事。示例只依赖 QtCore 模块，控制台程序即可验证。

## 3. 核心概念讲解

### 3.1 Qt::ConnectionType——五种连接方式的全部真相

入门篇简单提过 AutoConnection 和手动指定连接类型的写法，现在我们把 `Qt::ConnectionType` 枚举的五个值全部拆开来看。搞错任何一个都可能导致难以排查的线程问题。

Qt::AutoConnection 是默认值。信号发射时 Qt 检查发送者和接收者的线程亲和性（thread affinity），同线程则同步调用，不同线程则把调用打包成事件投递到接收者的事件队列。同一段代码在不同线程配置下行为完全不同——这是 Qt 信号槽最强大也最让人困惑的地方。

Qt::DirectConnection 强制同步调用，无视线程差异。性能最高也最危险——发射者在工作线程而槽操作 GUI，可能崩溃或画面错乱。除非你非常清楚自己在做什么，否则别碰它。

Qt::QueuedConnection 强制异步。信号发射后立刻返回，槽在接收者线程事件循环中被调度。两个隐含要求：接收者线程事件循环必须在运行，且信号参数必须被 Qt 元类型系统识别（Q_DECLARE_METATYPE 注册），否则你会看到 "Cannot queue arguments of type xxx" 警告，槽永远不会被调用。

Qt::BlockingQueuedConnection 和 QueuedConnection 一样投递到接收者队列，但发送者线程会阻塞等待直到槽执行完毕。让你像调用普通函数一样获取跨线程结果。但这个「等」字背后藏着致命陷阱，我们下一节专门讲。

Qt::UniqueConnection 防止重复连接。正常情况下同一对信号槽 connect 两次，槽会被调用两次。UniqueConnection 连接前检查是否已存在相同连接，有则跳过。大型项目初始化代码可能多次注册同一连接，不加 UniqueConnection 就会出现功能「正常」但槽被调用 N 次的诡异行为。注意 UniqueConnection 只对新式函数指针语法有效，旧式 SIGNAL/SLOT 宏中行为不可靠。

现在有一道思考题。用自己的话说说，BlockingQueuedConnection 和 QueuedConnection 的核心区别是什么？什么场景下你会选择 BlockingQueuedConnection 而不是 QueuedConnection？

### 3.2 BlockingQueuedConnection 的正确打开方式与死锁陷阱

BlockingQueuedConnection 最典型的场景是：工作线程需要主线程执行操作并拿到返回值，比如弹出 QDialog 让用户确认。工作线程 emit 后阻塞，主线程处理完槽函数后工作线程解除阻塞继续。但如果你在同一个线程里使用它，结果就是死锁——发送者阻塞等待接收者处理事件，但接收者就是发送者自己，它在阻塞，根本没机会处理事件队列。死锁没有错误提示，没有超时机制，只能 kill 进程。

```cpp
// 同一线程中——必死锁
connect(sender, &Sender::signal,
        receiver, &Receiver::slot,
        Qt::BlockingQueuedConnection);
```

变体坑更阴险：你设计了跨线程使用，但对象被 moveToThread 或父对象线程变更，运行时 sender 和 receiver 实际处于同一线程，死锁静悄悄发生。每次用 BlockingQueuedConnection，脑子里必须过一遍：`sender->thread() != receiver->thread()` 真的成立吗？

### 3.3 Lambda 捕获的深水区

入门篇提过 Lambda 捕获野指针和 QPointer 的基本解法。进阶篇要把这个问题讲透，因为工程中 Lambda 捕获引发的崩溃远比你想的频繁。

最常见的陷阱：捕获裸指针。函数里 new 了一个 QObject，裸指针捕获到 Lambda 里连到长期存在的信号上。函数返回后对象被对象树析构或其他原因 delete，信号下次发射时 Lambda 访问的就是野指针。特点：开发机上好好的，到了客户那边偶发出现，因为信号发射时机和对象 delete 时机在不同环境下不一样。

更深的陷阱是捕获引用。`[&]` 捕获栈上变量引用，Lambda 在函数返回后才被调用（异步信号、QTimer 延迟触发等），引用已指向被销毁的栈变量。Debug 模式可能不崩溃（编译器还没覆盖那块栈内存），Release 一优化栈空间复用，立刻随机值或崩溃。笔者在这里血压拉满过不止一次。

```cpp
void setup_connection()
{
    QString config = load_config();  // 栈上局部变量

    // 危险：捕获了 config 的引用
    connect(worker, &Worker::done, [&](const QString& result) {
        qDebug() << config << result;  // config 已被销毁！
    });
}
```

解决方案有两个路径。第一个是用值捕获 `[config]` 而不是引用捕获 `[&config]`——QString 隐式共享，拷贝代价很低。第二个是使用四参数 connect，让 context 对象管理 Lambda 的生命周期：

```cpp
// 四参数 connect：this 析构时自动断开连接
connect(worker, &Worker::done, this, [this](const QString& result) {
    // this 被析构后连接自动断开，Lambda 不会再被调用
});
```

四参数 connect 是工程实践中最推荐的方式。第三个参数是 context 对象，当 context 被销毁时，这条连接自动断开。这比手动 disconnect 安全得多，因为它不会遗漏。

### 3.4 QMetaObject::Connection——精确管理连接生命周期

connect 返回一个 QMetaObject::Connection 对象。如果你保存了这个对象，就可以在任意时刻精确断开这条连接，而不影响同一信号上的其他连接。

```cpp
QMetaObject::Connection conn = connect(src, &Src::signal, &dst, &Dst::slot);
// ... 稍后 ...
disconnect(conn);  // 只断这一条，其他连接不受影响
```

这个能力在需要动态管理信号监听的场景中很有用——比如一个数据监控面板，用户可以选择关注哪些指标，关注时 connect，取消关注时 disconnect(conn)。如果没有保存 Connection 对象，你只能用 `disconnect(src, nullptr, nullptr)` 这种暴力方式断开 src 上的所有连接，或者用 sender/receiver/signal/slot 四参数的重载——但后者对 Lambda 槽无效。

### 3.5 性能真相——不同 connect 语法的开销

说实话，在 99% 的应用场景下你不需要关心信号槽的性能。但在高频信号（比如每秒触发数万次的传感器数据信号）场景下，不同连接方式的性能差异就值得知道了。

直接函数调用最快，没有额外开销。新式函数指针 connect（AutoConnection 同线程）次之，大约有 1-2 个间接寻址的开销。Lambda 槽和函数指针槽性能基本一致。旧式 SIGNAL/SLOT 宏语法最慢，因为需要在运行时做字符串匹配查找连接。UniqueConnection 检查重复也会引入额外开销，但只在 connect 时发生，不影响信号发射性能。

跨线程连接（QueuedConnection）的开销主要来自事件投递和参数序列化。信号参数必须被 QMetaType 识别，Qt 内部会做一次深拷贝（对于隐式共享类型如 QString 来说实际拷贝代价很低）。BlockingQueuedConnection 在 QueuedConnection 基础上增加了线程阻塞和唤醒的开销。

## 4. 踩坑预防

第一个坑是 BlockingQueuedConnection 同线程死锁。前面详细讲过了，但这个坑实在太常见太致命，值得在踩坑预防里再强调一次。后果是程序永久死锁，无错误提示，无超时恢复，只能 kill 进程。每次使用 BlockingQueuedConnection 前必须验证 `sender->thread() != receiver->thread()` 在整个对象生命周期内都成立——不只是 connect 时成立，还要考虑 moveToThread 和父对象线程变更的情况。如果你的 API 需要暴露 BlockingQueuedConnection 能力，建议在 connect 后立刻做一次线程检查断言。

第二个坑是 QueuedConnection 的元类型注册遗漏。跨线程信号如果参数类型没有被 QMetaType 识别，connect 本身不会报错（因为它不知道运行时参数是什么类型），但信号发射时你会看到 "Cannot queue arguments of type xxx" 警告，槽永远不会被调用。更阴险的是，如果信号有时在同线程发射（走 DirectConnection，正常工作），有时跨线程发射（走 QueuedConnection，静默失败），你会得到一个间歇性 bug。解决方案是：自定义类型作为跨线程信号参数时，始终用 `Q_DECLARE_METATYPE(MyType)` 在头文件中注册，并在使用前调用 `qRegisterMetaType<MyType>()`。

第三个坑是 Lambda 捕获 this 指针后对象被销毁。这在 Qt 开发中是最常见的崩溃来源之一。三参数 connect 的 Lambda 没有 context 对象，sender 被销毁时连接自动断开，但如果 Lambda 里捕获了其他对象的 this 指针，那个对象被 delete 后 Lambda 仍然会被调用。解决方案是用四参数 connect 并把被捕获对象的指针作为 context，或者用 QPointer 包裹捕获的 this 指针并在 Lambda 内判空。

## 5. 练习项目

练习项目：线程安全的事件总线。我们要实现一个简单的进程内事件总线，支持跨线程发布和订阅事件。

具体要求是：EventBus 类提供 subscribe(eventType, handler) 和 publish(eventType, data) 两个接口，subscribe 返回一个 Connection 对象支持取消订阅。handler 在订阅者所在线程执行（利用 QueuedConnection 的线程亲和性保证）。publish 可以从任意线程调用。完成标准是：主线程发布事件后工作线程的 handler 正确执行、handler 执行时所在线程与订阅时所在线程一致、取消订阅后 publish 不再触发 handler、多线程高频 publish 不崩溃。

提示几个关键点：用 QEvent::Type 或自定义事件类型区分不同事件，handler 用 Lambda + 四参数 connect 确保生命周期安全，内部用 QMetaObject::Connection 管理订阅关系。

## 6. 官方文档参考链接

[Qt 文档 · Signals & Slots](https://doc.qt.io/qt-6/signalsandslots.html) -- Qt 信号槽系统完整说明

[Qt 文档 · Qt::ConnectionType](https://doc.qt.io/qt-6/qt.html#ConnectionType-enum) -- 连接类型枚举参考

[Qt 文档 · QMetaObject::Connection](https://doc.qt.io/qt-6/qmetaobject-connection.html) -- 连接对象生命周期管理

[Qt 文档 · QPointer](https://doc.qt.io/qt-6/qpointer.html) -- Qt 弱引用智能指针

---

到这里，信号槽的工程级用法我们就拆完了。五种连接方式各自的线程行为、Lambda 捕获的三层陷阱、Connection 对象的精确管理——这些知识在多线程 Qt 项目中会天天用到。下一篇我们来看 QVariant 和 QMetaType 的类型系统，搞清楚自定义类型如何安全地穿越信号槽和序列化。
