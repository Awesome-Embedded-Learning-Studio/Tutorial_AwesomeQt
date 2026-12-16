---
title: "为数据源保留替换入口，用本地记录重放一次设备断连"
description: "咱们给监视屏的数据留出一个抽象接口，配上模拟设备、本地记录回放两个现成实现，断连以后用记录重放一次，重放的次序和记录对得上。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 为数据源保留替换入口，用本地记录重放一次设备断连

做设备监视界面的您，多半遇到过类似的时刻：手边缺了设备，可界面还得接着改的，断连的表现也还得一遍一遍地看。咱们要做的，是给监视屏的数据留出一个替换入口：监视屏只认一个抽象的源，具体的数据从模拟设备来，从本地记录来，从网络来的也可以的。断连发生了，咱们切到本地记录，把断连前的一段原样重放，打印出来的次序要跟记录对得上。您把全篇做完，落在手上的有三样东西：一个监视屏只认的源接口，两个编得过的实现，还有一段能复现的换源实验。信号槽的功底您在本卷前面已经打过了，再把第十六卷的[《取消导入以后，临时文件和迟到的通知归谁处理》](/gui/16-interruptible-long-tasks/10-cancel-import-cleanup)里对异步回调的警惕带上了，就够了。

## 监视屏只认一层接口

接口咱们写在 `telemetry_source.h` 里，它是个纯虚的基类，谁想给监视屏供数据的，谁就继承它好了：

```cpp
class TelemetrySource : public QObject
{
    Q_OBJECT
public:
    explicit TelemetrySource(QObject* parent = nullptr) : QObject(parent) {}
    virtual ~TelemetrySource() = default;
    virtual QString describe() const = 0;
    virtual void start() = 0;
    virtual void stop() = 0;
signals:
    void sampleReceived(int sequence, const QString& payload);
    void connectionLost();
};
```

两个信号是监视屏真正的入口：`sampleReceived` 送的是数据帧，`connectionLost` 报的是断连。监视屏那一侧咱们叫它 `TelemetryMonitor`，`attach()` 一个源就接上了它的信号，`detach()` 就撤了，一进一出的动作，跟咱们在[第二卷《换一份文档，怎样撤掉旧连接又不影响其他窗口》](/gui/02-object-collaboration/07-replace-connection-safely)里换连接的那套是一脉相承的。这样做的好处您马上能看见：换源的时候，监视屏那侧的代码一行也不用改。

`TelemetryMonitor` 的实现咱们也交了出来，它短到不值得藏的：

```cpp
class TelemetryMonitor : public QObject
{
    Q_OBJECT
public:
    explicit TelemetryMonitor(QObject* parent = nullptr) : QObject(parent) {}
    void attach(TelemetrySource* source)
    {
        current_source_ = source;
        connect(current_source_, &TelemetrySource::sampleReceived,
                this, [this](int sequence, const QString& payload) {
                    std::fprintf(stderr, "监视屏收到 %d：%s（来自 %s）\n",
                                 sequence, qPrintable(payload),
                                 qPrintable(current_source_->describe()));
                });
        connect(current_source_, &TelemetrySource::connectionLost,
                this, &TelemetryMonitor::onConnectionLost);
    }
    void detach() { disconnect(current_source_, nullptr, this, nullptr); }
signals:
    void replayRequested();
private slots:
    void onConnectionLost()
    {
        std::fprintf(stderr, "断连：数据来自 %s\n", qPrintable(current_source_->describe()));
        detach();
        emit replayRequested();
    }

private:
    TelemetrySource* current_source_ = nullptr;
};
```

`attach()` 里咱们接了两组连接的，一组把数据帧转成了打印，另一组把断连通到了 `onConnectionLost()`。后者报一声断连的，撤掉旧源的连接，再发出了 `replayRequested`，请外面的代码换一个源进来。

## 三种实现，编得过的两个在这儿

模拟设备源是最省事的一个，三帧数据发完了就报断连的，替您省下了真设备的麻烦：

```cpp
class DeviceSource : public TelemetrySource
{
    Q_OBJECT
public:
    explicit DeviceSource(QObject* parent = nullptr) : TelemetrySource(parent) {}
    QString describe() const override { return QStringLiteral("模拟设备"); }
    void start() override
    {
        emit sampleReceived(1, QStringLiteral("温度 36.5"));
        emit sampleReceived(2, QStringLiteral("温度 36.7"));
        emit sampleReceived(3, QStringLiteral("温度 37.0"));
        emit connectionLost();
    }
    void stop() override {}
};
```

本地记录回放源是这一篇的主角。记录的格式咱们定为每行三段的：序号、内容、距上一条的毫秒数，这些都是咱们编出来的示例数据，代表断连之前的那一段。回放的时候，咱们按每条记录的间隔用 `QTimer::singleShot` 把它们排进了事件循环，收尾再补上一个断连的：

```cpp
void FileReplaySource::start()
{
    const QStringList lines = {
        QStringLiteral("1|温度 36.5|0"),
        QStringLiteral("2|温度 36.7|40"),
        QStringLiteral("3|温度 37.0|40"),
    };
    int elapsed = 0;
    for (const QString& line : lines) {
        const QStringList parts = line.split(u'|');
        const int delay = parts.last().toInt();
        elapsed += delay;
        const int sequence = parts.first().toInt();
        const QString payload = parts.at(1);
        QTimer::singleShot(elapsed, this, [this, sequence, payload] {
            emit sampleReceived(sequence, payload);
        });
    }
    QTimer::singleShot(elapsed + 50, this, [this] { emit connectionLost(); });
}
```

第三种咱们留给网络源，它在这个接口下的位置是现成的：接口里没有网络特有的东西，要加一个网络实现的时候，继承 `TelemetrySource`、把 `start()` 里的活换成收发数据就是了，本篇的监视屏一行也不用改。

> 配图待制作：咱们要画监视屏与数据源的关系图（对照：监视屏只连抽象接口，模拟设备、本地回放、网络三种实现都从同一组信号进来）

## 断连以后，切到记录重放一遍

换源的动作发生在 `main.cpp` 里，咱们把流程串了起来：

```cpp
TelemetryMonitor monitor;
auto* device = new DeviceSource(&app);
monitor.attach(device);
QTimer::singleShot(0, device, [device] { device->start(); });
// 只换一次源：回放里的断连还会发出 replayRequested，用一个标记拦住它
bool switched = false;
QObject::connect(&monitor, &TelemetryMonitor::replayRequested, &app, [&] {
    if (switched) {
        return;
    }
    switched = true;
    auto* replay = new FileReplaySource(&app);
    monitor.attach(replay);
    std::fprintf(stderr, "换源：%s\n", qPrintable(replay->describe()));
    replay->start();
    QTimer::singleShot(400, &app, [] { QCoreApplication::quit(); });
});
```

这里有个咱们真踩过的弯要交代。收到断连以后的 `TelemetryMonitor` 会发出 `replayRequested`，可回放源自己也会走到断连的，它同样会发出回放的请求，于是回放又触发了换源，程序就一圈一圈地转下去了。咱们拦它的办法是一个布尔标记，换过一次了的，就不再换了。您要是想做多轮重放，把标记换成计数器就是了。

编译本篇工程用的是 Qt 6.12.0（Linux），用的都是第十六卷里验证过的定时器与信号行为。咱们跑了起来，重放的次序跟记录是逐条对得上的：

```text
监视屏收到 1：温度 36.5（来自 模拟设备）
监视屏收到 2：温度 36.7（来自 模拟设备）
监视屏收到 3：温度 37.0（来自 模拟设备）
断连：数据来自 模拟设备
换源：本地记录回放
监视屏收到 1：温度 36.5（来自 本地记录回放）
监视屏收到 2：温度 36.7（来自 本地记录回放）
监视屏收到 3：温度 37.0（来自 本地记录回放）
断连：数据来自 本地记录回放
```

咱们要的正是这样的输出。前半段是模拟设备的现场，后半段是记录的重放，两段的序号和内容是一致的，间隔也照着记录里的毫秒数走了。手边没有设备的您，往后调断连的表现，跑的就是记录里的那一段了。

## CMake 里有一处要记着的写法

带 `Q_OBJECT` 的类写在头文件里的时候，CMake 的自动 moc 得知道这些头文件的存在才行的。咱们第一版把头文件漏在了 `qt_add_executable` 的清单外面，链接的时候就报了未定义的引用，把头文件列了进去，它就好了：

```cmake
qt_add_executable(replay-demo
    main.cpp
    telemetry_source.h
    device_source.h
    file_replay_source.h
    telemetry_monitor.h)
target_link_libraries(replay-demo PRIVATE Qt6::Core)
```

您自己扩展网络源的时候，照这个清单的样子把新的头文件也列上，就不会在链接那一关耽搁了。监视屏的源咱们做成了可替换的，阅读器的导出走的也是替换的思路，讲这个思路的是[《从导出格式设计插件接口：QPluginLoader、版本协商与加载失败》](/gui/17-apps-that-change/08-export-plugin-interface)那篇的，连加载失败的说法都在里面备好了。

## 官方文档参考

本篇的输出来自 Qt 6.12.0（Linux）上编译运行的工程，定时器与信号的行为与 Qt 6.9.1 的源码（qt_src/qt6.9.1/qtbase/src/corelib/kernel/）核对过，没有用到版本敏感的接口。下列链接笔者都打开看过：

- [Qt 文档 · QObject](https://doc.qt.io/qt-6/qobject.html)：`connect` 与 `disconnect` 的语义。
- [Qt 文档 · QTimer](https://doc.qt.io/qt-6/qtimer.html)：`QTimer::singleShot` 的单次定时语义。
