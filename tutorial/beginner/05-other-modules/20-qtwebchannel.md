---
title: "现代Qt开发教程（新手篇）5.20--QtWebChannel Web 与 Qt 双向互通"
description: "上一篇我们用 QWebSocketServer 搭了个聊天室，客户端用 JavaScript 通过 WebSocket 协议和服务端通信。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# 现代Qt开发教程（新手篇）5.20--QtWebChannel Web 与 Qt 双向互通


## 1. 前言：让浏览器里的 JavaScript 直接调用你的 C++ 对象

上一篇我们用 QWebSocketServer 搭了个聊天室，客户端用 JavaScript 通过 WebSocket 协议和服务端通信。那套方案没问题，但本质上你还是在手动处理消息格式——服务端收到一条 JSON 字符串，解析它，分发到对应的处理函数，再把结果序列化回 JSON 发回去。这个模式写多了你会发现，大量代码都花在"消息路由和序列化"这个胶水层上，真正有价值的业务逻辑反而被淹没了。

QtWebChannel 要解决的就是这个问题。它提供了一种机制，让你把一个 C++ QObject 直接"暴露"给 JavaScript 环境——JavaScript 侧可以直接调用这个 QObject 的属性和方法，可以连接它的信号，就像操作一个本地 JS 对象一样。底层传输可以是 WebSocket，也可以是 QWebEngineView 的内部通信通道，但你的代码完全不需要关心这些细节。

这种能力在什么场景下特别有用？如果你在 Qt 应用里内嵌了一个 QWebEngineView 作为前端界面（比如用 HTML/CSS/JS 写了一个漂亮的仪表盘或者配置面板），你需要让 JS 前端和 C++ 后端双向交互——前端读取设备状态、调用 C++ 方法执行操作、实时接收后端的状态变化通知。QtWebChannel 就是连接这两端的桥梁。

这篇我们要做的是用 QWebChannel 把一个 C++ 后端对象暴露给 JavaScript，实现 JS 调用 Qt 方法和 Qt 发信号到 JS 的双向通信，并和 QWebEngineView 集成构建一个完整的前后端交互示例。

## 2. 环境说明

本篇基于 Qt 6.9.1，需要同时引入 WebChannel 模块和 WebEngineWidgets 模块。WebChannel 负责通信桥接，WebEngineWidgets 提供 QWebEngineView 作为前端容器。CMake 配置如下：

```cmake
find_package(Qt6 REQUIRED COMPONENTS WebChannel WebEngineWidgets)
```

QtWebChannel 从 Qt 5.4 开始提供。它的核心思路是：C++ 侧创建一个 QWebChannel 实例，注册若干 QObject 到 channel 上；JavaScript 侧加载 qwebchannel.js 库，创建一个 QWebChannel 实例连接到传输层，然后就可以访问注册的 C++ 对象了。所有属性读写、方法调用、信号连接都通过这个传输层自动完成，开发者完全不需要手动处理消息格式。

传输层有两种选择。第一种是 QWebSocket——适用于浏览器独立页面连接 Qt 后端的场景，前后端运行在不同的进程中。第二种是 QWebEngineView 的内部传输——适用于 Qt 应用内嵌 WebEngine 作为 UI 的场景，JS 运行在 WebEngine 的 Chromium 渲染进程中，和 C++ 主进程通过 QtWebChannel 的内部管道通信。本篇示例使用第二种方式，因为它是桌面 Qt 应用中最常见的集成模式。

工具链：MSVC 2019+、GCC 11+、Clang 14+，C++17 标准，CMake 3.26+。WebEngineWidgets 模块内嵌了 Chromium 渲染引擎，二进制体积较大（约 200-300MB），编译时间也较长，建议使用预编译的 Qt 安装包而不是从源码编译。WebEngine 目前不支持静态链接。

## 3. 核心概念讲解

### 3.1 QWebChannel 注册 C++ 对象

QWebChannel 的工作原理是在 C++ 侧把 QObject 注册到一个"通道"上，每个注册的对象有一个唯一的标识符字符串。JavaScript 侧连接到这个通道后，通过标识符就可以获取到对应的对象代理——代理上暴露了该 QObject 的所有 Q_PROPERTY 属性、Q_INVOKABLE 方法以及所有信号。

我们先定义一个可以被暴露的后端对象。它需要继承 QObject，使用 Q_PROPERTY 声明可从 JS 访问的属性，使用 Q_INVOKABLE 或 public slots 声明可从 JS 调用的方法：

```cpp
#include <QObject>

class BackendObject : public QObject
{
    Q_OBJECT

    // Q_PROPERTY: JS 可以读写这个属性，也可以监听它的变化信号
    Q_PROPERTY(QString serverStatus READ serverStatus NOTIFY serverStatusChanged)
    Q_PROPERTY(int requestCount READ requestCount NOTIFY requestCountChanged)

public:
    explicit BackendObject(QObject *parent = nullptr)
        : QObject(parent), m_requestCount(0)
    {
        m_serverStatus = QStringLiteral("Running");
    }

    QString serverStatus() const { return m_serverStatus; }
    int requestCount() const { return m_requestCount; }

    // Q_INVOKABLE: JS 可以直接调用这个方法
    Q_INVOKABLE QString greet(const QString &name)
    {
        m_requestCount++;
        emit requestCountChanged(m_requestCount);
        return QStringLiteral("Hello, %1! Request #%2 processed.")
            .arg(name)
            .arg(m_requestCount);
    }

    // public slots 同样可以被 JS 调用
public slots:
    void triggerAlert(const QString &message)
    {
        m_requestCount++;
        emit requestCountChanged(m_requestCount);
        emit alertRequested(message);
    }

signals:
    // 这些信号可以在 JS 侧连接回调函数
    void serverStatusChanged(const QString &status);
    void requestCountChanged(int count);
    void alertRequested(const QString &message);

private:
    QString m_serverStatus;
    int m_requestCount;
};
```

Q_PROPERTY 宏的第三个参数 NOTIFY 很重要——它指定一个信号，当属性值变化时 QWebChannel 会自动通知 JS 侧更新。如果你省略了 NOTIFY，JS 侧就只能在首次获取值时读到属性，后续的属性变化不会被推送。Q_INVOKABLE 标记的方法可以被 JS 当成普通函数调用，返回值会通过 Promise 传递回 JS。public slots 和 Q_INVOKABLE 在"可被外部调用"这一点上效果相同，选择哪种取决于你的代码风格偏好。

注册到 QWebChannel 的方式如下：

```cpp
#include <QWebChannel>

BackendObject backend;
QWebChannel channel;
channel.registerObject(QStringLiteral("backend"), &backend);
```

registerObject 的第一个参数是标识符字符串，JS 侧通过这个名字访问对象。第二个参数是 QObject 指针。注意 backend 对象的生命周期必须覆盖整个 channel 的使用周期——如果 backend 在 channel 还在使用时被销毁，会导致未定义行为。

### 3.2 qwebchannel.js 前端侧配置

JavaScript 侧需要加载 Qt 提供的 qwebchannel.js 库。这个库随 Qt 安装一起发布，通常在 Qt 安装目录的 qtwebchannel 目录下（比如 `QT_INSTALL_PREFIX/resources/qtwebchannel/qwebchannel.js`）。你需要把这个文件复制到你的项目资源中，或者在 HTML 中引用它。

如果使用 QWebEngineView 作为前端容器，你可以通过 QWebChannel 的内部传输直接通信——不需要 WebSocket，不需要额外的传输层配置。JS 侧的初始化代码非常简洁：

```html
<script src="qwebchannel.js"></script>
<script>
// new QWebChannel 的第一个参数是传输对象
// 在 QWebEngineView 内部使用 qt.webChannelTransport
new QWebChannel(qt.webChannelTransport, function(channel) {
    // 通过注册时的标识符获取 C++ 对象
    var backend = channel.objects.backend;

    // 读取属性
    console.log("Server status:", backend.serverStatus);
    console.log("Request count:", backend.requestCount);

    // 调用方法
    backend.greet("Qt Developer", function(result) {
        console.log("C++ returned:", result);
    });

    // 连接信号
    backend.alertRequested.connect(function(message) {
        console.log("Alert from C++:", message);
        alert(message);
    });

    // 监听属性变化（通过 NOTIFY 信号）
    backend.requestCountChanged.connect(function(count) {
        console.log("Request count updated:", count);
    });
});
```

这里有几个细节要搞清楚。QWebChannel 构造函数的第一个参数 qt.webChannelTransport 是 QWebEngineView 自动注入的全局对象——只有当 JS 运行在 QWebEngineView 内部时这个对象才存在。如果你是在独立浏览器中通过 WebSocket 连接，需要传入 WebSocket 对象作为传输层。

方法调用是异步的——backend.greet() 的返回值通过回调函数获取（第二个参数），而不是直接返回。这是因为 C++ 和 JS 之间隔着一个传输层（即使是 QWebEngineView 的内部管道也是进程间通信），所有跨进程调用天然是异步的。

信号的连接使用 .connect() 方法，传入一个回调函数。当 C++ 侧 emit 这个信号时，JS 侧的回调会被触发。这是从 C++ 向 JS 推送数据的主要方式——你不需要 JS 轮询属性值，只需要在 C++ 侧 emit 一个信号，JS 侧自动收到通知。

### 3.3 与 QWebEngineView 集成

把 QWebChannel 和 QWebEngineView 组合起来就形成了一个完整的前后端交互架构。C++ 侧创建 QWebEngineView 加载 HTML 页面，创建 QWebChannel 注册后端对象，然后把 channel 设置到 QWebEnginePage 上。HTML 页面中的 JS 通过 qt.webChannelTransport 连接到 channel，访问 C++ 对象。

```cpp
#include <QApplication>
#include <QWebChannel>
#include <QWebEngineView>

// 在 QApplication 的基础上
QWebEngineView view;
QWebChannel channel;

// 注册 C++ 对象到 channel
BackendObject backend;
channel.registerObject(QStringLiteral("backend"), &backend);

// 把 channel 关联到 view 的 page
view.webEnginePage()->setWebChannel(&channel);

// 加载本地 HTML 文件
view.load(QUrl(QStringLiteral("qrc:/index.html")));
// 或者加载一个 HTML 字符串
// view.setHtml(htmlString);

view.resize(800, 600);
view.show();
```

setWebChannel() 是关键的一步——它把 QWebChannel 和 QWebEnginePage 绑定起来，使得页面中的 JS 可以通过 qt.webChannelTransport 访问 channel。如果你忘了调用这一步，JS 侧 new QWebChannel(qt.webChannelTransport, ...) 会直接报错，因为 qt.webChannelTransport 这个全局对象是由 setWebChannel 注入的。

HTML 页面通常放在 Qt 资源文件（.qrc）中，通过 qrc:/ 协议加载。这样做的好处是 HTML/CSS/JS 和 C++ 代码打包在一起，部署时不需要额外携带前端文件。缺点是每次修改 HTML 都需要重新编译资源文件——开发阶段可以用 view.load(QUrl::fromLocalFile(...)) 加载本地文件来加快迭代速度。

## 4. 综合示例：Qt 后端 + Web 前端交互面板

我们把前面的内容整合成一个完整的示例。C++ 后端注册一个 BackendObject，提供系统信息查询和时间格式化方法；QWebEngineView 加载一个内嵌的 HTML 页面，页面上的按钮调用 C++ 方法，显示区域实时更新属性值和信号推送。

CMake 配置：

```cmake
find_package(Qt6 REQUIRED COMPONENTS WebChannel WebEngineWidgets)

qt_add_executable(${PROJECT_NAME} main.cpp)

target_link_libraries(${PROJECT_NAME}
    PRIVATE Qt6::WebChannel Qt6::WebEngineWidgets)
```

main.cpp 的完整代码：

```cpp
#include <QApplication>
#include <QDebug>
#include <QDateTime>
#include <QHostInfo>
#include <QJsonArray>
#include <QJsonObject>
#include <QSysInfo>
#include <QWebChannel>
#include <QWebEngineView>

/// @brief 暴露给 JavaScript 的后端交互对象
/// 演示 Q_PROPERTY 属性暴露、Q_INVOKABLE 方法调用、信号推送
class BackendObject : public QObject
{
    Q_OBJECT
    Q_PROPERTY(QString platformInfo READ platformInfo CONSTANT)
    Q_PROPERTY(int callCount READ callCount NOTIFY callCountChanged)

public:
    explicit BackendObject(QObject *parent = nullptr)
        : QObject(parent), m_callCount(0)
    {
    }

    QString platformInfo() const
    {
        return QStringLiteral("%1 / %2 / %3")
            .arg(QSysInfo::prettyProductName())
            .arg(QSysInfo::currentCpuArchitecture())
            .arg(QSysInfo::kernelVersion());
    }

    int callCount() const { return m_callCount; }

    /// @brief 获取当前时间字符串
    Q_INVOKABLE QString getCurrentTime()
    {
        incrementCount();
        return QDateTime::currentDateTime().toString(Qt::ISODate);
    }

    /// @brief 获取主机名
    Q_INVOKABLE QString getHostName()
    {
        incrementCount();
        return QHostInfo::localHostName();
    }

    /// @brief 获取系统信息 JSON
    Q_INVOKABLE QString getSystemInfo()
    {
        incrementCount();
        QJsonObject info;
        info[QStringLiteral("hostname")] = QHostInfo::localHostName();
        info[QStringLiteral("platform")] = QSysInfo::prettyProductName();
        info[QStringLiteral("arch")] = QSysInfo::currentCpuArchitecture();
        info[QStringLiteral("kernel")] = QSysInfo::kernelVersion();
        info[QStringLiteral("machineId")] = QSysInfo::machineUniqueId();
        info[QStringLiteral("timestamp")]
            = QDateTime::currentDateTime().toString(Qt::ISODate);
        return QJsonDocument(info).toJson(QJsonDocument::Compact);
    }

    /// @brief 从 C++ 向 JS 推送消息
    Q_INVOKABLE void sendNotification(const QString &text)
    {
        incrementCount();
        emit notificationPushed(text);
    }

signals:
    void callCountChanged(int count);
    void notificationPushed(const QString &message);

private:
    void incrementCount()
    {
        m_callCount++;
        emit callCountChanged(m_callCount);
    }

    int m_callCount;
};

// 内嵌的 HTML 页面
static const char* kHtmlPage = R"(
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>QtWebChannel Demo</title>
<style>
body {
    font-family: 'Segoe UI', Arial, sans-serif;
    max-width: 700px;
    margin: 30px auto;
    padding: 0 20px;
    background: #f8f9fa;
    color: #212529;
}
h1 { color: #2c3e50; font-size: 1.6em; }
.panel {
    background: white;
    border: 1px solid #dee2e6;
    border-radius: 8px;
    padding: 20px;
    margin-bottom: 16px;
}
button {
    padding: 8px 16px;
    margin: 4px;
    border: 1px solid #007bff;
    background: #007bff;
    color: white;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
}
button:hover { background: #0056b3; }
#log {
    background: #1e1e1e;
    color: #d4d4d4;
    padding: 16px;
    border-radius: 4px;
    font-family: 'Consolas', monospace;
    font-size: 13px;
    white-space: pre-wrap;
    max-height: 300px;
    overflow-y: auto;
}
.status { color: #6c757d; font-size: 0.9em; margin-top: 8px; }
</style>
</head>
<body>
<h1>QtWebChannel 交互面板</h1>

<div class="panel">
    <strong>平台信息:</strong>
    <span id="platform">加载中...</span>
    <div class="status">调用次数: <span id="calls">0</span></div>
</div>

<div class="panel">
    <button onclick="callGetTime()">获取时间</button>
    <button onclick="callGetHost()">获取主机名</button>
    <button onclick="callGetSystemInfo()">系统信息</button>
    <button onclick="callNotify()">推送通知</button>
</div>

<div class="panel">
    <div id="log"></div>
</div>

<!-- qwebchannel.js 需要在运行时可用 -->
<!-- 在 QWebEngineView 中通过 qt.webChannelTransport 自动注入 -->
<script src="qrc:///qtwebchannel/qwebchannel.js"></script>
<script>
var backend = null;

// 初始化 QWebChannel
new QWebChannel(qt.webChannelTransport, function(channel) {
    backend = channel.objects.backend;

    // 读取初始属性
    document.getElementById('platform').textContent = backend.platformInfo;
    document.getElementById('calls').textContent = backend.callCount;

    // 监听属性变化
    backend.callCountChanged.connect(function(count) {
        document.getElementById('calls').textContent = count;
    });

    // 监听 C++ 推送的通知
    backend.notificationPushed.connect(function(message) {
        appendLog('[通知] ' + message);
    });

    appendLog('QWebChannel 已连接');
    appendLog('平台: ' + backend.platformInfo);
});

function callGetTime() {
    if (!backend) return;
    backend.getCurrentTime(function(result) {
        appendLog('[时间] ' + result);
    });
}

function callGetHost() {
    if (!backend) return;
    backend.getHostName(function(result) {
        appendLog('[主机名] ' + result);
    });
}

function callGetSystemInfo() {
    if (!backend) return;
    backend.getSystemInfo(function(result) {
        appendLog('[系统信息] ' + result);
    });
}

function callNotify() {
    if (!backend) return;
    backend.sendNotification('来自按钮的测试通知 @ ' + new Date().toLocaleTimeString());
}

function appendLog(text) {
    var log = document.getElementById('log');
    var time = new Date().toLocaleTimeString();
    log.textContent += '[' + time + '] ' + text + '\\n';
    log.scrollTop = log.scrollHeight;
}
</script>
</body>
</html>
)";

#include "main.moc"

int main(int argc, char *argv[])
{
    QApplication app(argc, argv);

    qDebug() << "QtWebChannel 交互面板示例";
    qDebug() << "本示例演示 QWebChannel + QWebEngineView 双向通信";

    BackendObject backend;

    QWebChannel channel;
    channel.registerObject(QStringLiteral("backend"), &backend);

    QWebEngineView view;
    view.page()->setWebChannel(&channel);
    view.setHtml(QString::fromUtf8(kHtmlPage));
    view.resize(800, 600);
    view.setWindowTitle(QStringLiteral("QtWebChannel Demo"));
    view.show();

    qDebug() << "窗口已打开";
    qDebug() << "点击页面上的按钮测试 JS 调用 C++ 方法";

    return app.exec();
}
```

运行程序后会弹出一个 WebEngineView 窗口，显示一个简单的交互面板。页面顶部显示平台信息和调用计数，中间是四个功能按钮，底部是日志输出区域。点击"获取时间"按钮，JS 调用 C++ 的 getCurrentTime() 方法，返回值显示在日志中。点击"推送通知"按钮，JS 调用 sendNotification()，C++ 侧触发 notificationPushed 信号，JS 通过信号回调在日志中显示通知内容。

几个关键实现点要解释一下。HTML 中引用 qwebchannel.js 的路径是 `qrc:///qtwebchannel/qwebchannel.js`——这是 Qt 内部自动将 qwebchannel.js 注册到的资源路径，不需要你手动添加到 .qrc 文件中。`#include "main.moc"` 这行不能少——因为 BackendObject 定义在 .cpp 文件中且包含 Q_OBJECT 宏，MOC 需要为它生成元对象代码。如果 BackendObject 声明在头文件中就不需要这行。setHtml() 直接传入 HTML 字符串而不是加载文件——这避免了资源文件管理，适合小型演示页面。生产项目中建议把 HTML 放在 .qrc 资源文件中。

## 5. 练习项目

练习项目：实时系统监控面板。

在示例基础上扩展为一个更完整的前后端交互面板：C++ 后端使用 QTimer 每秒采集一次系统数据（可以用 QProcess 读取 /proc/stat 或调用系统命令获取 CPU 使用率、内存占用），通过 Q_PROPERTY 暴露实时数据；HTML 前端用纯 CSS/JS 绘制简单的进度条或折线图显示历史趋势；添加一个"执行命令"输入框，用户在页面上输入命令字符串，JS 调用 C++ 的 QProcess 执行命令并返回输出结果。

完成标准是这样的：页面打开后 CPU 和内存使用率每秒自动更新（通过 NOTIFY 信号推送），进度条平滑过渡；历史趋势显示最近 60 秒的数据，用 CSS 绘制的简单柱状图即可；在命令输入框输入 `uname -a` 并点击执行，页面显示出命令的完整输出；连续快速点击按钮时调用计数器准确递增，不出现计数跳跃或丢失。

几个实现提示：QProcess 可以用 execute() 静态方法执行简单命令并获取输出，如果需要异步执行就用 start() + waitForFinished()。CPU 使用率的计算需要两次采样，第一次读取总时间和空闲时间，一秒后再读一次，差值除以总时间差就是使用率。历史数据在 C++ 侧维护一个 QJsonArray 或者 QList，通过 Q_PROPERTY 暴露为 JSON 字符串给 JS 解析。

## 6. 官方文档参考

[Qt 文档 · QWebChannel](https://doc.qt.io/qt-6/qwebchannel.html) -- Web 通道类，注册 C++ 对象供 JavaScript 访问

[Qt 文档 · QtWebChannel 模块](https://doc.qt.io/qt-6/qtwebchannel-index.html) -- WebChannel 模块总览与集成指南

[Qt 文档 · QWebEngineView](https://doc.qt.io/qt-6/qwebengineview.html) -- WebEngine 视图类，用于嵌入 Web 内容

[Qt 文档 · QWebEnginePage::setWebChannel](https://doc.qt.io/qt-6/qwebenginepage.html#setWebChannel) -- 将 WebChannel 关联到 WebEngine 页面

---

到这里就大功告成了。QtWebChannel 在 C++ 和 JavaScript 之间搭了一座透明的桥梁——C++ 的 QObject 通过 registerObject() 暴露出去，JS 通过 channel.objects 拿到对象代理后就能直接读写属性、调用方法、连接信号。整个交互过程不需要你手动定义消息格式或者实现路由逻辑，QWebChannel 在传输层自动处理序列化和反序列化。对于 Qt 应用内嵌 Web UI 的场景，这套方案比手搓 WebSocket 协议不知道省了多少胶水代码。

## 进阶：WebChannel 进阶：自定义传输层（非 WebEngine）


### 1. 前言

入门篇我们让 Qt WebChannel 跑起来了——用 `QWebChannel` 把 C++ 对象暴露给 `QWebEngineView` 中的 JavaScript，实现双向调用。但这有一个前提条件：你必须用 `QtWebEngine`。问题来了——`QtWebEngine` 是 Chromium 内核，编译时间巨长，二进制体积巨大（上百 MB），在某些嵌入式平台上根本跑不动。那能不能不用 `QtWebEngine`，直接用 `QWebChannel` 做跨进程甚至跨网络的 C++-JS 通信？

答案是肯定的。`QWebChannel` 的传输层是可插拔的。它不关心消息怎么传输，只关心消息能到达就行。默认的 `QWebEngineView` 集成只是其中一种传输方式。你完全可以自己实现一个基于 WebSocket 的传输层，让任何浏览器（不限于 Qt 内嵌的 WebEngine）都能和 C++ 后端通信。

这在实际项目中的应用场景很广：Qt 后端提供业务逻辑，前端用任意 Web 框架（React、Vue）开发 UI，通过 WebSocket + WebChannel 通信。后端不需要嵌入浏览器引擎，前端也不需要限制在 Qt 的 WebEngine 里。

### 2. 环境说明

本文档基于 Qt 6.2+ 编写，需要 Qt6::WebChannel 和 Qt6::WebSockets 模块。CMake 中通过 `find_package(Qt6 REQUIRED COMPONENTS WebChannel WebSockets)` 引入。本篇不依赖 QtWebEngine。客户端可以是任何支持 WebSocket 的浏览器或运行时。

### 3. 核心概念讲解

#### 3.1 传输抽象层——QWebChannelAbstractTransport

`QWebChannel` 的所有通信都通过 `QWebChannelAbstractTransport` 抽象类完成。这个类定义了两个核心接口：`sendMessage()` 用于发送消息到对端，`messageReceived` 信号用于接收来自对端的消息。

要实现自定义传输层，我们需要继承 `QWebChannelAbstractTransport`，用 `QWebSocket` 作为底层的传输通道。

```cpp
/// @brief 基于 WebSocket 的 WebChannel 传输层。
/// @note 不依赖 QtWebEngine，可与任何 WebSocket 客户端通信。
class WebSocketTransport : public QWebChannelAbstractTransport
{
    Q_OBJECT

public:
    /// @brief 构造函数。
    /// @param[in] socket 已建立的 WebSocket 连接。
    /// @param[in parent 父对象。
    explicit WebSocketTransport(QWebSocket* socket, QObject* parent = nullptr)
        : QWebChannelAbstractTransport(parent)
        , m_socket(socket)
    {
        connect(m_socket, &QWebSocket::textMessageReceived,
                this, &WebSocketTransport::on_text_message);
        connect(m_socket, &QWebSocket::disconnected,
                this, &WebSocketTransport::deleteLater);
    }

    /// @brief 向客户端发送 JSON 消息。
    /// @param[in] data 要发送的 JSON 消息。
    void sendMessage(const QJsonObject& data) override
    {
        QJsonDocument kDoc(data);
        m_socket->sendTextMessage(QString::fromUtf8(kDoc.toJson(QJsonDocument::Compact)));
    }

private slots:
    /// @brief 处理从客户端收到的文本消息。
    /// @param[in] message JSON 文本消息。
    void on_text_message(const QString& message)
    {
        QJsonObject kData = QJsonDocument::fromJson(message.toUtf8()).object();
        emit messageReceived(kData, this);
    }

private:
    QWebSocket* m_socket;  // WebSocket 连接（不拥有所有权，由 deleteLater 管理）
};
```

关键点在于 `sendMessage` 和 `messageReceived` 的配合。`QWebChannel` 内部会调用 `sendMessage` 把 C++ 端的消息（属性变化、信号触发、方法返回值）序列化为 JSON 发给客户端。反过来，客户端发来的 JSON 消息通过 `messageReceived` 信号传递给 `QWebChannel` 处理。整个传输层就是 JSON 消息的收发管道。

接下来需要一个 `WebSocketTransportServer` 来管理连接和创建传输对象：

```cpp
/// @brief WebSocket 传输服务器——管理客户端连接并为每个连接创建传输对象。
class WebSocketTransportServer : public QObject
{
    Q_OBJECT

public:
    /// @brief 构造函数。
    /// @param[in] channel 要绑定的 WebChannel 实例。
    /// @param[in] port 监听端口。
    /// @param[in] parent 父对象。
    WebSocketTransportServer(QWebChannel* channel, quint16 port,
                             QObject* parent = nullptr)
        : QObject(parent)
        , m_channel(channel)
        , m_server("WebChannelServer", QWebSocketServer::NonSecureMode)
    {
        m_server.listen(QHostAddress::Any, port);
        connect(&m_server, &QWebSocketServer::newConnection,
                this, &WebSocketTransportServer::on_new_connection);
    }

private slots:
    /// @brief 处理新的 WebSocket 连接。
    void on_new_connection()
    {
        QWebSocket* kSocket = m_server.nextPendingConnection();
        auto* kTransport = new WebSocketTransport(kSocket, this);

        // 将传输对象注册到 WebChannel
        m_channel->connectTo(kTransport);

        // 连接断开时清理
        connect(kSocket, &QWebSocket::disconnected,
                kTransport, &WebSocketTransport::deleteLater);
    }

private:
    QWebChannel* m_channel;
    QWebSocketServer m_server;
};
```

`m_channel->connectTo(kTransport)` 是核心调用——它告诉 `QWebChannel`：「有一个新的客户端通过这个传输层连接上来了，请开始通信」。`QWebChannel` 会自动通过这个传输层发送初始化消息，把所有注册的 C++ 对象的信息同步给客户端。

#### 3.2 C++ 对象暴露到 JavaScript

自定义传输层搭建好后，暴露 C++ 对象到 JavaScript 的方式和入门篇完全一样——用 `Q_PROPERTY` 暴露属性，`Q_INVOKABLE` 暴露方法，信号自动暴露。

```cpp
/// @brief 示例后端对象——暴露给 JavaScript 的业务逻辑。
class BackendService : public QObject
{
    Q_OBJECT
    /// @brief 当前计数器值，暴露为可读可写的属性。
    Q_PROPERTY(int counter READ get_counter WRITE set_counter NOTIFY counter_changed)
    /// @brief 服务状态文本。
    Q_PROPERTY(QString status READ get_status NOTIFY status_changed)

public:
    explicit BackendService(QObject* parent = nullptr)
        : QObject(parent)
        , m_counter(0)
    {}

    /// @brief 获取计数器值。
    int get_counter() const { return m_counter; }

    /// @brief 设置计数器值。
    /// @param[in] value 新值。
    void set_counter(int value)
    {
        if (m_counter != value) {
            m_counter = value;
            emit counter_changed(m_counter);
        }
    }

    /// @brief 获取状态文本。
    QString get_status() const { return m_status; }

    /// @brief 可被 JavaScript 直接调用的方法。
    /// @param[in] name 用户名。
    /// @return 欢迎消息。
    Q_INVOKABLE QString greet(const QString& name) const
    {
        return "Hello, " + name + "! Count is " + QString::number(m_counter);
    }

    /// @brief 异步操作——模拟耗时任务后发信号通知结果。
    /// @param[in] task_id 任务 ID。
    Q_INVOKABLE void start_task(int task_id)
    {
        // 模拟异步操作
        QTimer::singleShot(1000, this, [this, task_id]() {
            m_status = "Task " + QString::number(task_id) + " completed";
            emit status_changed(m_status);
            emit task_finished(task_id, true);
        });
    }

signals:
    /// @brief 计数器值变化信号。
    /// @param[in] new_value 新值。
    void counter_changed(int new_value);

    /// @brief 状态变化信号。
    /// @param[in] new_status 新状态文本。
    void status_changed(const QString& new_status);

    /// @brief 异步任务完成信号。
    /// @param[in] task_id 任务 ID。
    /// @param[in] success 是否成功。
    void task_finished(int task_id, bool success);

private:
    int m_counter;
    QString m_status;
};
```

注册到 `QWebChannel`：

```cpp
/// @brief 初始化 WebChannel 和后端服务。
void setup_webchannel()
{
    auto* channel = new QWebChannel(this);
    auto* backend = new BackendService(this);

    // 注册对象，"backend" 是 JavaScript 端访问时用的名字
    channel->registerObject("backend", backend);

    // 启动 WebSocket 传输服务器
    auto* transport_server = new WebSocketTransportServer(channel, 12345, this);
}
```

JavaScript 端使用 `qwebchannel.js` 连接：

```javascript
// 在浏览器中加载 qwebchannel.js 后
var socket = new WebSocket("ws://localhost:12345");
socket.onopen = function() {
    new QWebChannel(socket, function(channel) {
        var backend = channel.objects.backend;

        // 读取属性
        console.log("Counter:", backend.counter);
        console.log("Status:", backend.status);

        // 调用方法
        var greeting = backend.greet("World");
        console.log(greeting);

        // 修改属性
        backend.counter = 42;

        // 监听信号
        backend.counterChanged.connect(function(newValue) {
            console.log("Counter changed to:", newValue);
        });

        backend.taskFinished.connect(function(taskId, success) {
            console.log("Task", taskId, "finished:", success);
        });

        // 触发异步操作
        backend.start_task(1);
    });
};
```

注意 JavaScript 端需要加载 `qwebchannel.js`——这个文件在 Qt 的安装目录中可以找到（通常在 `qtbase/src/webchannel/` 或者 Qt 资源中），需要复制到前端项目中。

#### 3.3 双向信号/属性绑定

`QWebChannel` 的强大之处在于双向绑定——C++ 端的属性变化自动推送到 JavaScript，JavaScript 端设置属性自动同步回 C++。

属性绑定的机制是这样的：C++ 端用 `Q_PROPERTY` 声明属性时指定了 `NOTIFY` 信号，当 C++ 端修改属性并 emit 对应的 NOTIFY 信号后，`QWebChannel` 会自动把新值推送给所有连接的 JavaScript 客户端。反过来，JavaScript 端设置 `backend.counter = 42` 时，`QWebChannel` 会调用 C++ 端的 `WRITE` 方法（`set_counter`），触发 C++ 端的逻辑。

信号绑定也是双向的。C++ 端的 `taskFinished` 信号会在 JavaScript 端触发对应的回调。而 JavaScript 端也可以定义信号，通过 `QWebChannel` 传递到 C++ 端——不过这需要在注册对象时做额外配置，通常更简单的做法是 JavaScript 端直接调用 C++ 的 `Q_INVOKABLE` 方法来「通知」C++ 端。

现在有个调试题给大家。你发现 JavaScript 端调用 `backend.greet("World")` 返回了 `undefined`，而不是预期的欢迎消息。可能是什么原因？

最可能的原因是 `QWebChannel` 的方法调用是异步的——调用返回的并不是方法返回值，而是一个 `Promise`（在某些版本中）。如果你需要获取返回值，需要通过信号来传递结果。另一个可能的原因是忘记在 `QWebChannel` 的回调函数内访问对象——在 `new QWebChannel(socket, function(channel) { ... })` 的回调之外，`channel.objects` 还没初始化。

### 4. 踩坑预防

第一个坑是 `qwebchannel.js` 文件版本不匹配。`QWebChannel` 的通信协议在 Qt 不同版本之间有细微差异。如果你用 Qt 6.4 编译的后端，但前端加载的是 Qt 5.15 版本的 `qwebchannel.js`，可能会出现属性同步不工作、信号丢失等问题。解决方案是使用和后端 Qt 版本完全一致的 `qwebchannel.js`，从 Qt 安装目录中复制。

第二个坑是 `QWebChannel` 的方法调用不是同步的。JavaScript 端调用 `backend.greet("World")` 并不会阻塞等待 C++ 端的返回值——它在 `QWebChannel` 的实现中是通过消息传递来模拟的。在 Qt 6 的 `qwebchannel.js` 中，返回值通过 Promise 获取。如果你按同步调用的思路写代码，会发现拿到的都是 `undefined`。对于需要返回值的场景，建议用信号来传递结果：JavaScript 调用方法，C++ 端处理完后 emit 一个信号，JavaScript 端监听这个信号获取结果。

第三个坑是 WebSocket 传输层的消息格式必须是严格的 JSON。`QWebChannel` 的通信协议是基于 JSON 的，如果你的传输层在 JSON 外面包了一层格式（比如 `{"type":"webchannel", "data":{...}}`），`QWebChannel` 会解析失败。传输层的 `sendMessage` 必须直接发送 `QWebChannel` 传入的 `QJsonObject` 的 JSON 文本，`messageReceived` 也必须直接 emit 原始 JSON 对象，不能做任何格式转换。

### 5. 练习项目

练习项目是一个基于 WebSocket + WebChannel 的远程控制面板。后端用 Qt 实现，前端用浏览器打开 HTML 页面。

后端提供三个可控制的对象：一个温度传感器（只读属性，每隔 2 秒更新随机温度值，通过信号推送到前端）、一个 LED 控制器（可读可写属性，前端点击按钮切换开关状态，后端打印日志）、一个日志查看器（后端实时推送日志消息到前端，前端用滚动列表显示最新 50 条）。前端是一个单页面 HTML 文件（不需要框架，原生 JS 就行），通过 WebSocket 连接后端，用 `qwebchannel.js` 访问后端对象。页面上显示当前温度（带数值动画）、LED 开关按钮、日志滚动列表。

完成标准是温度实时更新到前端显示、LED 开关双向同步（前端点击后端有反应，后端改变前端也同步）、日志实时滚动。不需要做精美的 UI，功能正确即可。

提示几个关键点：温度传感器用 `QTimer` 定时更新 `Q_PROPERTY`；LED 状态变化通过 `WRITE` 方法的 NOTIFY 信号推送；日志查看器用一个 `Q_INVOKABLE` 方法让前端请求历史日志，新的日志通过信号推送。

### 6. 官方文档参考链接

[Qt 文档 · QWebChannel](https://doc.qt.io/qt-6/qwebchannel.html) -- WebChannel 核心类

[Qt 文档 · QWebChannelAbstractTransport](https://doc.qt.io/qt-6/qwebchannelabstracttransport.html) -- 传输层抽象接口

[Qt 文档 · QWebSocketServer](https://doc.qt.io/qt-6/qwebsocketserver.html) -- WebSocket 服务器

---

到这里 WebChannel 的自定义传输层就拆完了。核心思路就一个：`QWebChannel` 不关心消息怎么传，只关心消息格式是 JSON。你可以用 WebSocket、HTTP、甚至蓝牙串口来传输，只要实现 `QWebChannelAbstractTransport` 的两个接口就行。这种架构特别适合「Qt 后端 + Web 前端」的混合应用。
