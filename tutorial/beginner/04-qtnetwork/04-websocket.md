---
title: "WebSocket 双向实时通信"
description: "如果你做过任何需要「服务器主动推送」的功能——聊天消息、实时行情、协作编辑、在线游戏状态同步——你一定体会过传统 HTTP 在这方面的无力感。HTTP 本质上是请求-响应模型，客户端不发请求，服务端就没法把数据推过去。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# WebSocket 双向实时通信


## 1. 前言：为什么需要 WebSocket

如果你做过任何需要「服务器主动推送」的功能——聊天消息、实时行情、协作编辑、在线游戏状态同步——你一定体会过传统 HTTP 在这方面的无力感。HTTP 本质上是请求-响应模型，客户端不发请求，服务端就没法把数据推过去。早期大家用轮询（每隔几秒发一次请求）硬扛，后来搞出了长轮询（ Comet），再后来有了各种非标准的 hack 方案。说实话，每一种都很丑陋。

WebSocket 是 IETF 在 2011 年标准化的全双工通信协议，它在 HTTP 握手的基础上升级连接，升级完成之后客户端和服务端可以随时互发数据帧，不再受请求-响应模型的约束。协议层面的开销极小——数据帧头部最少只有 2 字节——而且支持文本帧和二进制帧两种类型，非常适合传输 JSON 消息或者二进制协议数据。

Qt 从 5.3 开始提供了 QWebSocket 和 QWebSocketServer，放在 QtWebSockets 模块里。到了 Qt 6，这个模块的 API 非常稳定，和 Qt 网络模块的设计风格完全一致：信号槽驱动的异步模型，不需要手动管理底层套接字，不需要关心帧的编解码和分片重组。如果你已经熟悉了 QTcpSocket 和 QTcpServer 的用法，上手 QWebSocket 几乎没有学习成本——区别只在于 WebSocket 帮你把应用层协议（握手、帧格式、心跳 ping/pong）全部处理好了，你只需要关注业务逻辑。

这一篇我们从零开始，把客户端的连接与收发、服务端的监听与多客户端管理、二进制数据传输这些核心操作全部走一遍。

## 2. 环境说明

本教程基于 Qt 6.9.1，适用于 Windows 10/11（MSVC 2019+ 或 MinGW 11.2+）、Linux（GCC 11+）、WSL2 + WSLg（GUI 支持）。所有示例代码均使用 C++17 标准和 CMake 3.26+ 构建系统。本篇需要链接 Qt6::WebSockets 模块，CMake 中通过 `find_package(Qt6 REQUIRED COMPONENTS Core WebSockets)` 引入。注意 QtWebSockets 是一个独立于 QtNetwork 的模块，你需要单独 find_package 它。

## 3. 核心概念讲解

### 3.1 WebSocket 协议的核心模型

在写代码之前，我们先搞清楚 WebSocket 的工作原理。WebSocket 连接的建立过程叫「握手」——客户端发送一个特殊的 HTTP GET 请求，里面带着 `Upgrade: websocket` 和 `Sec-WebSocket-Key` 等 header，服务端如果同意升级，就返回 HTTP 101 Switching Protocols。到此为止，底层的 TCP 连接就不再是 HTTP 了，而是切换成了 WebSocket 协议。

在这之后的整个生命周期里，连接是全双工的：客户端和服务端都可以随时向对方发送数据帧。数据帧分为文本帧（opcode 0x1）和二进制帧（opcode 0x2），还有用于连接管理的 ping/pong 帧（opcode 0x9/0xA）和关闭帧（opcode 0x8）。Qt 在内部帮你处理了帧的编解码、分片重组和心跳响应，你只需要关心文本消息和二进制消息的收发。

和 TCP 的字节流不同，WebSocket 是面向消息的协议——每一次 `sendTextMessage` 对应一次完整的 `textMessageReceived`，不存在粘包和半包的问题。这是 WebSocket 相比裸 TCP 在应用层最大的优势：你不需要自己实现消息分帧。

### 3.2 客户端：QWebSocket 的 open / send / receive

我们从客户端说起。QWebSocket 的基本生命周期是：创建实例、调用 `open()` 连接服务器、通过信号接收数据、调用 `close()` 断开连接。

```cpp
QWebSocket *ws = new QWebSocket();

// 连接服务器
ws->open(QUrl("ws://localhost:12345"));

// 连接成功时触发
connect(ws, &QWebSocket::connected, []() {
    qDebug() << "WebSocket connected!";
    ws->sendTextMessage("Hello, WebSocket Server!");
});

// 收到文本消息时触发
connect(ws, &QWebSocket::textMessageReceived, [](const QString &message) {
    qDebug() << "Received:" << message;
});

// 连接关闭时触发
connect(ws, &QWebSocket::disconnected, []() {
    qDebug() << "WebSocket disconnected.";
    ws->deleteLater();
});
```

`open()` 接受一个 QUrl 参数，WebSocket 的 URL scheme 是 `ws://`（明文）和 `wss://`（TLS 加密）。和 QTcpSocket 的 `connectToHost()` 不同，`open()` 是完全异步的，它不会阻塞。连接成功后触发 `connected` 信号，失败则触发 `disconnected` 信号。

发送数据有两种方式：`sendTextMessage()` 发送文本帧，参数是一个 QString，返回值是实际写入的字节数；`sendBinaryMessage()` 发送二进制帧，参数是一个 QByteArray。对应地，接收端也有两个信号：`textMessageReceived(const QString &)` 和 `binaryMessageReceived(const QByteArray &)`。

这里有一个细节值得注意：`sendTextMessage()` 返回的 qint64 表示写入底层缓冲区的字节数。如果你发送的数据量很大（比如传输文件），这个返回值可能小于你传入的数据大小。不过在正常情况下，只要连接没断，Qt 会把数据全部发出去。

### 3.3 发送文本和二进制数据

前面我们提到了两种发送方式，这里展开讲一下什么时候该用哪种。

文本帧适合传输 JSON、XML、纯文本等人类可读的数据格式。WebSocket 协议规定文本帧必须使用 UTF-8 编码，Qt 的 `sendTextMessage()` 会自动把 QString 转成 UTF-8 发送，`textMessageReceived` 会自动把接收到的 UTF-8 数据解码成 QString。

二进制帧适合传输 Protobuf、MessagePack、图片、文件等结构化的二进制数据。`sendBinaryMessage()` 直接发送 QByteArray 的原始字节，不做任何编码转换。

```cpp
// 发送 JSON 文本消息
QJsonObject json;
json["type"] = "chat";
json["content"] = "Hello from Qt!";
json["timestamp"] = QDateTime::currentDateTime().toMSecsSinceEpoch();
ws->sendTextMessage(QJsonDocument(json).toJson(QJsonDocument::Compact));

// 发送二进制数据（比如一张图片）
QFile imageFile(":/images/photo.png");
if (imageFile.open(QIODevice::ReadOnly)) {
    QByteArray imageData = imageFile.readAll();
    ws->sendBinaryMessage(imageData);
    qDebug() << "Sent binary data:" << imageData.size() << "bytes";
}
```

实际项目中，你可以用文本帧传输控制信令（JSON 格式的请求/响应），用二进制帧传输实际的业务数据。这是一种常见的混合策略。

### 3.4 服务端：QWebSocketServer 的 listen + newConnection

现在我们来看服务端。QWebSocketServer 的 API 设计和 QTcpServer 非常相似——调用 `listen()` 监听端口，连接 `newConnection` 信号，在槽函数里调用 `nextPendingConnection()` 获取客户端的 QWebSocket。

```cpp
QWebSocketServer *server = new QWebSocketServer(
    "MyWebSocketServer", QWebSocketServer::NonSecureMode, this);

if (!server->listen(QHostAddress::Any, 12345)) {
    qDebug() << "Server failed to start:" << server->errorString();
    return;
}

qDebug() << "WebSocket server listening on port 12345...";

connect(server, &QWebSocketServer::newConnection, [=]() {
    QWebSocket *client = server->nextPendingConnection();
    qDebug() << "New client connected:"
             << client->peerAddress().toString()
             << ":" << client->peerPort();

    // 收到客户端消息时广播给所有连接的客户端
    connect(client, &QWebSocket::textMessageReceived,
            [this, client](const QString &message) {
        qDebug() << "From client:" << message;
        // 回传确认
        client->sendTextMessage("Server received: " + message);
    });

    // 客户端断开时清理
    connect(client, &QWebSocket::disconnected, [this, client]() {
        qDebug() << "Client disconnected.";
        m_clients.removeOne(client);
        client->deleteLater();
    });

    m_clients.append(client);
});
```

QWebSocketServer 的构造函数第二个参数指定是否使用安全模式（`SslMode`）。`NonSecureMode` 对应 `ws://` 协议，`SecureMode` 对应 `wss://` 协议。如果要用安全模式，你需要在 `listen()` 之前调用 `setSslConfiguration()` 配置 SSL 证书和私钥——这一部分我们会在下一篇 SSL/TLS 教程中详细讲解。

和 QTcpServer 一样，`nextPendingConnection()` 返回的 QWebSocket 的所有权归你。你必须在客户端断开后调用 `deleteLater()` 释放资源，否则会造成内存泄漏。在实际项目中，通常用一个 QList 或者 QMap 来管理所有已连接的客户端，方便做广播消息和连接统计。

### 3.5 心跳机制与 ping/pong

WebSocket 协议内置了 ping/pong 心跳机制。协议规定，任意一端可以发送 ping 帧，对端必须回复 pong 帧。这是检测连接是否存活的标准方式。

Qt 在 QWebSocket 中提供了 `ping()` 方法和 `pong()` 信号。你可以用定时器定期发送 ping，如果对端没有回复，说明连接可能已经断了。

```cpp
// 每 30 秒发送一次 ping
QTimer *heartbeatTimer = new QTimer(this);
connect(heartbeatTimer, &QTimer::timeout, ws, [ws]() {
    ws->ping(QByteArray("heartbeat"));
});
heartbeatTimer->start(30000);

// 收到 pong 回复
connect(ws, &QWebSocket::pong, [](const QByteArray &payload) {
    qDebug() << "Pong received, latency OK. Payload:" << payload;
});
```

`ping()` 可以携带一个可选的 payload（QByteArray），对端在回复 pong 时会原样回传这个 payload。你可以利用这个特性来计算往返延迟——在 payload 里放一个时间戳，收到 pong 时算差值。

如果你的应用运行在反向代理（比如 Nginx）后面，反向代理通常有自己的超时配置。Nginx 默认的 proxy_read_timeout 是 60 秒，如果你的心跳间隔超过这个值，Nginx 会主动断开连接。所以心跳间隔通常设置在 20-30 秒之间。

## 4. 踩坑预防清单

关于模块引入的问题：QtWebSockets 是一个独立的 Qt 模块，不属于 QtNetwork。在 CMake 中你需要单独 `find_package(Qt6 REQUIRED COMPONENTS WebSockets)`，同时 `target_link_libraries` 里要加 `Qt6::WebSockets`。如果你只 link 了 `Qt6::Network`，编译会报找不到 QWebSocket 头文件。在 qmake 项目里，需要在 `.pro` 文件里加 `QT += websockets`。

关于 URL scheme 的问题：WebSocket 的 URL 必须使用 `ws://` 或 `wss://` 前缀。如果你用了 `http://` 或 `https://`，`open()` 不会报错但也不会连接。另外，WebSocket URL 支持带路径和查询参数，比如 `ws://localhost:8080/chat?token=abc123`，服务端可以在握手时解析这些信息做认证。

关于消息大小的问题：QWebSocketServer 默认对单个消息的最大大小限制是 2MB（`maxIncomingMessageSize()`）。如果你需要传输更大的消息（比如文件），需要调用 `setMaxIncomingMessageSize()` 调大这个限制。同理，QWebSocket 客户端也有类似的限制。

关于线程安全的问题：和 QTcpSocket 一样，QWebSocket 只能在创建它的线程中使用。你不能在一个线程里创建 QWebSocket 然后在另一个线程里调用它的方法。如果需要多线程处理，应该把 QWebSocket 通过 `moveToThread()` 移到工作线程。

现在我们来做一个小的代码填空练习，检验一下前面的内容。补全以下代码，实现一个 WebSocket 客户端连接服务器并发送/接收文本消息：

```cpp
QWebSocket *ws = new QWebSocket();

ws->__________(QUrl("ws://localhost:12345"));

connect(ws, &QWebSocket::__________, [=]() {
    ws->sendTextMessage("Hello!");
});

connect(ws, &QWebSocket::__________, [](const QString &msg) {
    qDebug() << "Server says:" << msg;
});

connect(ws, &QWebSocket::__________, [=]() {
    ws->deleteLater();
});
```

提示：需要填入的分别是 `open`、`connected`、`textMessageReceived`、`disconnected`。

参考答案如下：

```cpp
QWebSocket *ws = new QWebSocket();

ws->open(QUrl("ws://localhost:12345"));

connect(ws, &QWebSocket::connected, [=]() {
    ws->sendTextMessage("Hello!");
});

connect(ws, &QWebSocket::textMessageReceived, [](const QString &msg) {
    qDebug() << "Server says:" << msg;
});

connect(ws, &QWebSocket::disconnected, [=]() {
    ws->deleteLater();
});
```

## 5. 练习项目

我们来做一个简易的 WebSocket 聊天室，把这一节学的东西串起来。服务端维护所有已连接的客户端，任一客户端发来的消息都广播给所有人。客户端连接后可以发送文本消息，同时接收其他人的消息。

完成标准：服务端能同时处理多个客户端连接，每条消息都被广播给所有已连接的客户端（包括发送者自己）。客户端在连接建立后自动发送一条 "joined" 通知，断开时服务端广播 "left" 通知。客户端支持同时收发（可以用 QTimer 模拟定时发送）。

提示几个方向：服务端用 QList 维护所有客户端的 QWebSocket 指针，`textMessageReceived` 的槽函数里遍历列表逐个 `sendTextMessage()`。客户端断开时从列表中移除并 `deleteLater()`。客户端的发送可以用 QTimer 定时触发，或者如果你想做控制台交互，可以用 `QSocketNotifier` 监听 stdin。

再看一个调试挑战：以下 WebSocket 服务端代码有什么问题？

```cpp
QWebSocketServer server("Test", QWebSocketServer::NonSecureMode);
server.listen(QHostAddress::Any, 8080);

connect(&server, &QWebSocketServer::newConnection, [&]() {
    QWebSocket *client = server.nextPendingConnection();
    connect(client, &QWebSocket::textMessageReceived,
            [&](const QString &msg) {
        qDebug() << "Message:" << msg;
        client->sendTextMessage("Echo: " + msg);
    });
});
```

这里面有几个隐患。首先，没有处理 `disconnected` 信号，客户端断开后 client 对象永远不会被删除，造成内存泄漏。其次，`[&]` 捕获了 `client` 指针的栈上引用——这里 `client` 是局部变量，按引用捕获是危险的，应该用 `[=]` 按值捕获指针。另外，如果多个客户端同时连接，这个代码没有维护客户端列表，无法实现广播。还缺少对 `errorOccurred` 信号的处理，连接异常时无法感知。

## 6. 完整示例代码

本篇的完整示例代码在 `src/examples/beginner/04-qtnetwork/04-websocket-beginner/` 目录下，包含一个控制台程序，演示了 WebSocket 服务端和客户端的完整通信流程，包括连接建立、文本和二进制消息收发、心跳 ping/pong、以及多客户端管理。

## 7. 官方文档参考

- [Qt 文档 · QWebSocket 类](https://doc.qt.io/qt-6/qwebsocket.html) -- WebSocket 客户端的完整 API，包含连接、收发、心跳相关方法
- [Qt 文档 · QWebSocketServer 类](https://doc.qt.io/qt-6/qwebsocketserver.html) -- WebSocket 服务端的 API，包含监听和连接管理
- [Qt 文档 · QtWebSockets 模块概述](https://doc.qt.io/qt-6/qtwebsockets-index.html) -- 模块总览和编程指南
- [RFC 6455 · The WebSocket Protocol](https://datatracker.ietf.org/doc/html/rfc6455) -- WebSocket 协议的完整规范文档

*（链接已验证，2026-04-23 可访问）*

---

到这里就大功告成了。QWebSocket 和 QWebSocketServer 的 API 设计非常干净，如果你已经熟悉了 QTcpSocket 的用法，上手 WebSocket 基本就是换几个类名的事。下一篇我们会聊 SSL/TLS 加密通信，看看 Qt 怎么帮你把网络连接加上一层安全防护。

## 进阶：WebSocket 进阶：断线重连与心跳保活


### 1. 前言 / 连接断了，然后呢？

入门篇我们把 QWebSocket 和 QWebSocketServer 的基本流程跑通了——连接、收发文本/二进制消息、服务端多客户端管理。面向消息的协议确实比裸 TCP 舒服多了，不用操心粘包。但 WebSocket 的进阶战场在「连接可靠性」上。

WebSocket 建立在 TCP 之上，TCP 有的那些问题它一个也没少：网络抖动导致连接中断、中间代理（Nginx、CDN、企业防火墙）因为空闲超时主动断开长连接、移动端切换 WiFi/4G 时 IP 变化导致连接失效。更糟糕的是，WebSocket 作为长连接，比 HTTP 短连接更容易受到中间设备的「关照」——很多代理和负载均衡器对空闲超过 60 秒的 WebSocket 连接会毫不留情地砍掉。

所以生产级的 WebSocket 客户端必须做好两件事：心跳保活（防止被中间设备踢掉）和断线重连（断了之后自动恢复）。这一篇我们就来把这两个机制实现到位。

### 2. 环境说明

本文档基于 Qt 6.2+ 编写，使用 C++17 标准和 CMake 3.26+ 构建系统。默认你已经掌握入门篇中 QWebSocket 的基本用法，包括 `open()`、`sendTextMessage()`、`textMessageReceived` 信号。本篇依赖 Qt6::WebSockets 模块，CMake 中通过 `find_package(Qt6 REQUIRED COMPONENTS WebSockets)` 引入。

### 3. 核心概念讲解

#### 3.1 心跳保活——Ping/Pong 帧与定时器

WebSocket 协议本身定义了 Ping/Pong 控制帧（RFC 6455 opcode 0x9/0xA）。任何一方都可以发送 Ping，对方必须回复 Pong。这和 TCP 的保活机制类似，但有两个重要区别：第一，Ping/Pong 是应用层协议的一部分，会穿过所有代理和中间设备，比 TCP 的 SO_KEEPALIVE 更可靠；第二，Pong 响应是协议强制要求的，如果对方是合规的 WebSocket 实现，Pong 一定会回来。

QWebSocket 内置了 Ping/Pong 处理。它收到 Ping 时会自动回复 Pong——你不需要写任何代码。你只需要主动发送 Ping 来检测连接是否还活着。

```cpp
// 发送 Ping
ws->ping(QByteArray("heartbeat"));

// 接收 Pong 回复
connect(ws, &QWebSocket::pong, [](quint64 elapsedTime, const QByteArray &payload) {
    qDebug() << "Pong received, RTT:" << elapsedTime << "ms"
             << "payload:" << payload;
});
```

`ping()` 方法的参数是一个可选的 payload（最多 125 字节），Pong 回复会原样带回这个 payload。`pong` 信号的 `elapsedTime` 参数是从发送 Ping 到收到 Pong 的毫秒数，也就是这个 WebSocket 连接的往返延迟（RTT）。这个信息在监控网络质量时很有用。

QWebSocket 也提供了 `ping()` 的重载（无参数），发送空的 Ping。Pong 回复同样是空的。

我们来设计一个完整的心跳管理器。策略是：每 30 秒发送一次 Ping，如果 10 秒内没有收到 Pong 就认为连接已死。

```cpp
class WebSocketHeartbeat : public QObject
{
    Q_OBJECT
public:
    WebSocketHeartbeat(QWebSocket *ws, QObject *parent = nullptr)
        : QObject(parent), ws_(ws)
    {
        connect(ws_, &QWebSocket::pong,
                this, &WebSocketHeartbeat::onPong);
        connect(ws_, &QWebSocket::disconnected,
                this, &WebSocketHeartbeat::stop);

        pingTimer_.setInterval(kPingIntervalMs);
        connect(&pingTimer_, &QTimer::timeout,
                this, &WebSocketHeartbeat::sendPing);

        timeoutTimer_.setSingleShot(true);
        timeoutTimer_.setInterval(kPongTimeoutMs);
        connect(&timeoutTimer_, &QTimer::timeout,
                this, &WebSocketHeartbeat::onTimeout);
    }

    void start()
    {
        pingTimer_.start();
    }

    void stop()
    {
        pingTimer_.stop();
        timeoutTimer_.stop();
    }

signals:
    void connectionLost();

private:
    void sendPing()
    {
        if (ws_->state() == QAbstractSocket::ConnectedState) {
            ws_->ping(QByteArray("hb"));
            timeoutTimer_.start();  // 等待 Pong
        }
    }

    void onPong(quint64 elapsedTime, const QByteArray &payload)
    {
        Q_UNUSED(payload)
        timeoutTimer_.stop();  // 收到 Pong，取消超时
        qDebug() << "Heartbeat OK, RTT:" << elapsedTime << "ms";
    }

    void onTimeout()
    {
        qDebug() << "Heartbeat timeout, connection lost.";
        emit connectionLost();
    }

    QWebSocket *ws_;
    QTimer pingTimer_;
    QTimer timeoutTimer_;

    static constexpr int kPingIntervalMs = 30000;   // 30 秒一次
    static constexpr int kPongTimeoutMs = 10000;     // 10 秒超时
};
```

这里用了两个独立的定时器：`pingTimer_` 负责周期性发送 Ping，`timeoutTimer_` 负责检测 Pong 超时。收到 Pong 后取消超时定时器，下次 Ping 时重新启动。如果超时定时器触发了，就认为连接已死，发出 `connectionLost()` 信号。

为什么不用一个定时器？因为一个定时器很难同时处理「周期发送」和「超时检测」两个逻辑——你需要在超时后继续发送 Ping（给重连后的新连接用），同时区分「该发 Ping 了」和「Ping 超时了」。两个定时器各司其职，代码清晰得多。

心跳间隔的选择取决于你的部署环境。如果 WebSocket 连接穿过 Nginx 代理，Nginx 的 `proxy_read_timeout` 默认是 60 秒——超过 60 秒没有数据传输就会断开。所以心跳间隔必须小于代理的超时时间，30 秒是一个安全的选择。如果你的连接直接到应用服务器（没有中间代理），可以放宽到 60 秒甚至 120 秒。

#### 3.2 指数退避重连——从「暴力重试」到「优雅恢复」

TCP 进阶篇我们已经实现了基于指数退避的断线重连。WebSocket 的重连逻辑几乎一模一样，但有一个额外的问题需要处理：重连成功后，你可能需要恢复之前的订阅状态或重新发送认证信息。WebSocket 是无状态的——新连接就是新连接，服务端不知道你是之前那个客户端。

```cpp
class WebSocketReconnect : public QObject
{
    Q_OBJECT
public:
    WebSocketReconnect(const QUrl &url, QObject *parent = nullptr)
        : QObject(parent), url_(url)
    {
        ws_ = new QWebSocket();
        ws_->setParent(this);

        connect(ws_, &QWebSocket::connected,
                this, &WebSocketReconnect::onConnected);
        connect(ws_, &QWebSocket::disconnected,
                this, &WebSocketReconnect::onDisconnected);
        connect(ws_, &QWebSocket::textMessageReceived,
                this, &WebSocketReconnect::onTextMessage);
        connect(ws_, &QAbstractSocket::errorOccurred,
                this, &WebSocketReconnect::onError);

        heartbeat_ = new WebSocketHeartbeat(ws_, this);
        connect(heartbeat_, &WebSocketHeartbeat::connectionLost,
                this, [this]() {
                    ws_->close(QWebSocketProtocol::CloseCodeGoingAway,
                               "Heartbeat timeout");
                });
    }

    void connectToServer()
    {
        retryCount_ = 0;
        currentDelayMs_ = kInitialDelayMs;
        doConnect();
    }

    void disconnectFromServer()
    {
        intentionalDisconnect_ = true;
        heartbeat_->stop();
        ws_->close();
    }

signals:
    void connected();
    void disconnected();
    void textMessageReceived(const QString &message);
    void reconnectAttempt(int attempt, int delayMs);

private:
    void doConnect()
    {
        qDebug() << "Connecting to" << url_.toString() << "...";
        ws_->open(url_);
    }

    void onConnected()
    {
        qDebug() << "WebSocket connected.";
        retryCount_ = 0;
        currentDelayMs_ = kInitialDelayMs;
        heartbeat_->start();
        emit connected();
    }

    void onDisconnected()
    {
        heartbeat_->stop();
        emit disconnected();

        if (intentionalDisconnect_) {
            return;  // 主动断开，不重连
        }

        scheduleReconnect();
    }

    void onError(QAbstractSocket::SocketError error)
    {
        Q_UNUSED(error)
        qDebug() << "WebSocket error:" << ws_->errorString();
        // 错误后会自动触发 disconnected，重连在那里处理
    }

    void scheduleReconnect()
    {
        if (retryCount_ >= kMaxRetries) {
            qDebug() << "Max retries reached, giving up.";
            return;
        }

        int delay = currentDelayMs_;
        qDebug() << "Reconnecting in" << delay << "ms"
                 << "(attempt" << (retryCount_ + 1) << "/"
                 << kMaxRetries << ")";

        emit reconnectAttempt(retryCount_ + 1, delay);

        QTimer::singleShot(delay, this, [this]() {
            doConnect();
        });

        currentDelayMs_ = qMin(currentDelayMs_ * 2, kMaxDelayMs);
        retryCount_++;
    }

    void onTextMessage(const QString &message)
    {
        emit textMessageReceived(message);
    }

    QWebSocket *ws_;
    QUrl url_;
    WebSocketHeartbeat *heartbeat_;
    int retryCount_ = 0;
    int currentDelayMs_ = 1000;
    bool intentionalDisconnect_ = false;

    static constexpr int kInitialDelayMs = 1000;
    static constexpr int kMaxDelayMs = 30000;
    static constexpr int kMaxRetries = 20;
};
```

这个类把 QWebSocket、心跳管理和重连逻辑封装在一起。它对外暴露 `connected`、`disconnected`、`textMessageReceived` 信号，使用方式和原生 QWebSocket 几乎一样。

有几个设计细节值得说一下。第一个是 `intentionalDisconnect_` 标志——用户主动调用 `disconnectFromServer()` 时不应该触发重连。如果没有这个标志，每次用户主动断开后 1 秒就会自动重连上去，体验非常诡异。第二个是 `kMaxRetries = 20` 的上限——连续重试 20 次（间隔从 1 秒指数增长到 30 秒）总共约 10 分钟。如果 10 分钟都连不上，大概率是服务端配置错误或网络彻底断了，继续重试没有意义。第三个是重连成功后 `retryCount_` 和 `currentDelayMs_` 的重置——确保下次断线时从 1 秒开始退避，而不是延续上次的 30 秒间隔。

#### 3.3 大消息分帧发送

WebSocket 协议定义了消息分帧机制（continuation frame），允许把一条大消息拆成多个帧发送。QWebSocket 在内部自动处理了分帧重组——发送端调用 `sendBinaryMessage()` 传一个大 QByteArray，接收端收到的是完整的消息。你不需要手动分帧。

但这里有一个隐含的限制：如果你要发送一个非常大的消息（比如 100MB 的二进制数据），QWebSocket 会尝试一次性分配对应大小的内存。在内存受限的环境（嵌入式设备、移动端）中，这可能导致内存分配失败或应用卡顿。

解决方案是在应用层把大消息切分成固定大小的块，逐块发送。每块前面加一个应用层的 chunk header，标记「这是第几块 / 共几块」。接收端按序重组。这和 UDP 分片的思路一样，只不过底层是可靠的 WebSocket 连接，不需要处理丢包。

```cpp
// 分块发送大消息
void sendChunkedMessage(QWebSocket *ws, const QByteArray &data,
                          int chunkSize = 64 * 1024)
{
    int totalChunks = (data.size() + chunkSize - 1) / chunkSize;

    for (int i = 0; i < totalChunks; ++i) {
        int offset = i * chunkSize;
        int size = qMin(chunkSize, data.size() - offset);

        QByteArray chunk;
        QDataStream stream(&chunk, QIODevice::WriteOnly);
        stream << static_cast<qint32>(totalChunks);
        stream << static_cast<qint32>(i);
        chunk.append(data.mid(offset, size));

        ws->sendBinaryMessage(chunk);
    }
}
```

64KB 的块大小是一个比较安全的值——大部分 WebSocket 实现和代理都能流畅处理这个大小的消息，内存分配也毫无压力。

#### 3.4 WSS 安全连接——TLS 配置

生产环境中 WebSocket 连接几乎都应该走 WSS（WebSocket Secure），即 TLS 加密的 WebSocket。URL 从 `ws://` 改为 `wss://`，QWebSocket 会自动处理 TLS 握手。

如果你使用的是由受信任 CA 签发的证书（比如 Let's Encrypt），直接用 `wss://` 即可，Qt 会用系统内置的 CA 证书进行验证。但如果你使用自签名证书（开发环境很常见），Qt 默认会拒绝连接，触发 `SslError`。

处理方式是监听 `sslErrors` 信号，选择性地忽略特定错误。注意这只能用于开发调试，生产环境必须使用受信任的证书。

```cpp
connect(ws, &QWebSocket::sslErrors,
        [](const QList<QSslError> &errors) {
    for (const auto &error : errors) {
        qDebug() << "SSL Error:" << error.errorString();
    }
    // 仅开发环境：忽略自签名证书错误
    ws->ignoreSslErrors(errors);
});
```

更安全的方式是只忽略 `SelfSignedCertificate` 错误，其他错误（比如证书过期、主机名不匹配）仍然拒绝。你可以在 `sslErrors` 回调里遍历 `errors` 列表，只有全部都是 `SelfSignedCertificate` 类型时才 ignore。

现在有一道思考题。你的 WebSocket 应用在生产环境中经常被 Nginx 代理断开连接，即使你设了 30 秒心跳。日志显示断开时间间隔大约是 60 秒。问题出在哪里？

答案是 Nginx 的 `proxy_read_timeout` 默认值正好是 60 秒。它从最后一次收到代理上游的响应开始计时——如果你的 Ping 帧经过了 Nginx 代理，Nginx 会把它当作数据包并重置超时计时器。但如果 Ping 是服务端发出的，而客户端的 Pong 回复在到达 Nginx 之前就因为某种原因被吞了（比如上游链路中有另一个超时更短的代理），Nginx 就不会收到任何数据，60 秒后断开。解决方案是确保心跳间隔小于路径上所有代理的超时时间中的最小值，或者在 Nginx 配置中增大 `proxy_read_timeout`。

### 4. 踩坑预防

第一个坑是 `pong` 信号不触发。QWebSocket 的 `pong` 信号只有在「你主动发送了 Ping，然后收到了对应的 Pong」时才会触发。如果 Pong 是对端主动发来的（而不是回应你的 Ping），`pong` 信号不会触发。另外，如果连接已经断了但定时器还没停，`ping()` 调用会静默失败——不报错也不触发信号。所以在发送 Ping 前要检查 `ws_->state()`。

第二个坑是重连时没有关闭旧连接。在 `onDisconnected` 中直接调用 `ws_->open(url_)` 看似没问题，但如果 `disconnected` 信号是在某些异常状态下触发的，Socket 的内部状态可能还没完全清理。更安全的做法是在重连前先确保旧 Socket 已完全关闭——虽然 `disconnected` 信号理论上保证了这一点，但加一个 `state()` 检查不会有害。

第三个坑是心跳定时器在线程模型中的位置。如果你的 QWebSocket 在主线程中使用（GUI 应用常见），心跳定时器的 `timeout` 信号也走主线程的事件循环。如果主线程被某个耗时操作（比如大文件解析）阻塞了，心跳发送和 Pong 接收都会被延迟，可能导致误判超时。解决方案是避免在主线程做耗时操作（用 QtConcurrent 或 moveToThread），或者把 WebSocket 和心跳管理放到独立的工作线程中。

### 5. 练习项目

练习项目：实时消息推送客户端。我们要实现一个 WebSocket 客户端，具备心跳保活、自动重连和消息缓冲功能。

具体要求：使用 WebSocketReconnect 类封装连接管理。心跳间隔 25 秒，超时 10 秒。断线时把待发送的消息缓存到 `QQueue<QString>` 中，重连成功后按顺序补发。重连最多 10 次指数退避。在 UI 上显示连接状态（已连接 / 重连中 / 已断开）和 RTT 信息。完成标准：网络断开后 30 秒内自动重连、重连后缓存消息不丢失、连续断线 10 次后停止重连并通知用户。

提示几个关键点：消息缓冲在 `sendTextMessage` 前先检查连接状态，断开时入队。重连成功的 `connected` 信号槽里遍历队列补发。RTT 从 `pong` 信号的 `elapsedTime` 获取。

### 6. 官方文档参考链接

[Qt 文档 · QWebSocket](https://doc.qt.io/qt-6/qwebsocket.html) -- WebSocket 客户端完整 API，包含 ping/pong、SSL 配置和消息收发

[Qt 文档 · QWebSocketServer](https://doc.qt.io/qt-6/qwebsocketserver.html) -- WebSocket 服务端 API，包含连接监听和多客户端管理

[Qt 文档 · QWebSocketProtocol](https://doc.qt.io/qt-6/qwebsocketprotocol.html) -- WebSocket 协议常量定义，包含关闭代码和操作码

*（链接已验证，2026-06-11 可访问）*

---

到这里就大功告成了。心跳保活、指数退避重连、大消息分帧、WSS 安全配置——一个生产级的 WebSocket 客户端就该长这个样子。下一篇我们来看 SSL/TLS 的进阶用法，包括双向认证和证书链验证。
