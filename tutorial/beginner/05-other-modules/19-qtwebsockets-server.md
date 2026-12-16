---
title: "现代Qt开发教程（新手篇）5.19--QtWebSockets 服务端实战"
description: "上一篇文章我们用 QtHttpServer 搭了一个 REST API，那套东西处理请求-响应模型绰绰有余。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# 现代Qt开发教程（新手篇）5.19--QtWebSockets 服务端实战


## 1. 前言：为什么要在 Qt 里直接起一个 WebSocket 服务

上一篇文章我们用 QtHttpServer 搭了一个 REST API，那套东西处理请求-响应模型绰绰有余。但如果你要做一个实时双向通信的场景——比如聊天室、实时数据推送、多人协作白板、设备状态监控面板——HTTP 的请求-响应模式就显得笨拙了。你得用轮询（polling）或者长轮询（long polling），前者浪费带宽，后者阻塞连接，两种方案都不优雅。WebSocket 协议就是为这种全双工通信场景设计的：客户端和服务端建立一次 TCP 连接后，双方随时可以主动发消息，直到连接关闭。

Qt 的 WebSockets 模块提供了完整的 WebSocket 协议实现——QWebSocketServer 在服务端监听端口、接受连接，QWebSocket 在客户端或服务端代表一个单独的 WebSocket 连接。这套 API 的设计风格和 QTcpServer / QTcpSocket 非常类似，如果你熟悉 Qt 的网络编程，上手基本没有门槛。

这篇我们要做的是用 QWebSocketServer 搭建一个 WebSocket 服务端，管理多个客户端连接，实现广播消息，并配置 SSL 加密的 WSS 服务。

## 2. 环境说明

本篇基于 Qt 6.9.1，需要引入 WebSockets 模块。CMake 配置如下：

```cmake
find_package(Qt6 REQUIRED COMPONENTS WebSockets)
```

QtWebSockets 从 Qt 5.3 开始提供，在 Qt 6 中属于附加模块（Qt Add-On）。它在协议层面完整实现了 RFC 6455（WebSocket 协议）和 RFC 7692（permessage-deflate 压缩扩展），支持文本帧和二进制帧，支持 ping/pong 心跳检测。底层传输层可以选择普通的 ws://（明文 TCP）或加密的 wss://（TLS over TCP）。

工具链方面没有特殊要求：MSVC 2019+、GCC 11+、Clang 14+，C++17 标准，CMake 3.26+。纯 CPU 运算，不依赖 GPU 或其他硬件。唯一要留意的是 WSS 模式需要 SSL 证书文件，开发阶段可以用自签名证书，生产环境需要正规 CA 签发的证书。

## 3. 核心概念讲解

### 3.1 QWebSocketServer 监听端口与接受连接

QWebSocketServer 的用法和 QTcpServer 几乎一模一样：构造时指定服务器名称和加密模式，调用 listen() 绑定地址和端口，然后通过 newConnection 信号接收新连接。每来一个客户端连接，QWebSocketServer 会自动完成 WebSocket 握手协议（包括 Sec-WebSocket-Key / Sec-WebSocket-Accept 的计算），握手成功后发出 newConnection 信号，你通过 nextPendingConnection() 拿到一个已经就绪的 QWebSocket 指针。

```cpp
#include <QWebSocketServer>
#include <QWebSocket>

// 构造 WebSocket 服务器
// QWebSocketServer::NonSecureMode 表示不使用 SSL
QWebSocketServer server(
    QStringLiteral("MyWsServer"), QWebSocketServer::NonSecureMode);

// 监听所有网卡的 12345 端口
if (!server.listen(QHostAddress::Any, 12345)) {
    qCritical() << "监听失败:" << server.errorString();
    return -1;
}

// 有新连接时触发
QObject::connect(&server, &QWebSocketServer::newConnection, [&]() {
    QWebSocket* client = server.nextPendingConnection();
    qDebug() << "新客户端连接:" << client->peerAddress().toString()
             << "port:" << client->peerPort();

    // 处理这个客户端的消息和断开事件
    // ...
});
```

这里有几个细节值得展开说一下。listen() 的第一个参数是 QHostAddress::Any，表示监听所有网络接口——如果你只想本机访问，可以用 QHostAddress::LocalHost。第二个参数是端口号，选一个 1024 以上的非保留端口就行，记得确认端口没被其他程序占用。server 的构造函数第二个参数 QWebSocketServer::NonSecureMode 表示使用明文的 ws:// 协议，后面讲 WSS 的时候会切换到 SecureMode。

### 3.2 管理多个客户端连接

一个 WebSocket 服务端通常要同时管理多个客户端连接。你需要用一个容器把所有活跃的 QWebSocket 指针保存起来，在连接建立时加入容器，在连接断开时从容器中移除。QWebSocket 在断开连接时会发出 disconnected 信号，你需要连接这个信号做清理工作。另一个很关键的信号是 errorOccurred，客户端异常断开（网络中断、超时等）时会触发——这时候 disconnected 信号也会随后触发，但 errorOccurred 能让你区分正常关闭和异常断开。

```cpp
QList<QWebSocket*> clients;

QObject::connect(&server, &QWebSocketServer::newConnection, [&]() {
    QWebSocket* client = server.nextPendingConnection();

    // 将新客户端加入列表
    clients.append(client);
    qDebug() << "客户端已连接，当前连接数:" << clients.size();

    // 接收消息
    QObject::connect(client, &QWebSocket::textMessageReceived,
        [client](const QString &message) {
            qDebug() << "收到消息:" << message
                     << "来自:" << client->peerAddress().toString();
        });

    // 客户端断开连接时清理
    QObject::connect(client, &QWebSocket::disconnected,
        [client, &clients]() {
            clients.removeOne(client);
            client->deleteLater();
            qDebug() << "客户端已断开，剩余连接数:" << clients.size();
        });
});
```

这里面最容易踩的坑是内存管理。nextPendingConnection() 返回的 QWebSocket 指针所有权转移给了调用者——也就是说你必须负责在适当的时候删除它。最稳妥的做法是在 disconnected 信号的槽函数里调用 deleteLater()，让 Qt 事件循环在安全时机销毁对象。千万不要在 disconnected 槽里直接 delete，因为此时可能还有待处理的事件在队列中，直接删除会导致未定义行为。

另一个需要注意的点是 clients 容器的生命周期。这里用了一个局部变量 clients，server 对象和 clients 必须在同一个作用域内存活——如果你的 server 是堆分配的或者 clients 是成员变量，就不存在这个问题。在示例代码中我们把它放在 main() 函数里，server 和 clients 都在栈上，app.exec() 返回之前它们一直有效。

### 3.3 广播消息给所有客户端

广播是 WebSocket 服务端最核心的能力之一。实现方式很简单：遍历客户端列表，对每个 QWebSocket 调用 sendTextMessage() 或 sendBinaryMessage()。sendTextMessage() 接受一个 QString 参数，用于发送 UTF-8 文本帧；sendBinaryMessage() 接受一个 QByteArray 参数，用于发送二进制帧。两个方法都返回 qint64 表示实际发送的字节数。

```cpp
/// @brief 向所有已连接的客户端广播文本消息
void broadcast_message(const QList<QWebSocket*> &clients,
                       const QString &message)
{
    for (QWebSocket* client : clients) {
        if (client->state() == QAbstractSocket::ConnectedState) {
            client->sendTextMessage(message);
        }
    }
    qDebug() << "广播消息给" << clients.size() << "个客户端:"
             << message.left(50);
}
```

广播之前检查 client->state() 是一个好习惯。虽然 disconnected 信号理论上会在客户端断开后触发清理，但信号传递有延迟——在清理完成之前的极短窗口内，列表中可能还存在已经断开但尚未 deleteLater 的连接。检查 state 可以避免向已断开的 socket 写数据（这会产生警告但不至于崩溃）。

如果你需要一个聊天室的效果——某个客户端发消息，服务端收到后广播给所有其他客户端——只需要在 textMessageReceived 的槽函数里把收到的消息转发出去：

```cpp
QObject::connect(client, &QWebSocket::textMessageReceived,
    [client, &clients](const QString &message) {
        QString formatted = QStringLiteral("[%1:%2] %3")
            .arg(client->peerAddress().toString())
            .arg(client->peerPort())
            .arg(message);

        // 广播给所有客户端（包括发送者）
        for (QWebSocket* c : clients) {
            if (c->state() == QAbstractSocket::ConnectedState) {
                c->sendTextMessage(formatted);
            }
        }
    });
```

如果不想把消息回发给发送者，加一个 `c != client` 的判断就行。这个设计选择取决于你的业务需求——聊天室通常会回发给所有人（包括发送者，作为消息确认），而推送通知场景可能只需要发给其他人。

### 3.4 SSL WebSocket（WSS）服务端配置

如果你的 WebSocket 服务需要安全传输——比如客户端是浏览器页面，而页面是 HTTPS 的，浏览器会拒绝 ws:// 的混合内容，强制要求 wss://——那么就需要配置 SSL。QWebSocketServer 的 WSS 配置和 QSslSocket 的配置方式一致：构造时传入 QWebSocketServer::SecureMode，然后设置 QSslConfiguration。

```cpp
#include <QSslCertificate>
#include <QSslConfiguration>
#include <QSslKey>

// 构造 SSL 模式的 WebSocket 服务器
QWebSocketServer secureServer(
    QStringLiteral("MySecureWsServer"), QWebSocketServer::SecureMode);

// 加载 SSL 证书和私钥
QFile certFile(QStringLiteral("/path/to/server.crt"));
QFile keyFile(QStringLiteral("/path/to/server.key"));

if (!certFile.open(QIODevice::ReadOnly)
    || !keyFile.open(QIODevice::ReadOnly)) {
    qCritical() << "无法打开证书或密钥文件";
    return -1;
}

QSslCertificate certificate(&certFile, QSsl::Pem);
QSslKey sslKey(&keyFile, QSsl::Rsa, QSsl::Pem);

// 配置 SSL
QSslConfiguration sslConfig = secureServer.sslConfiguration();
sslConfig.setLocalCertificate(certificate);
sslConfig.setPrivateKey(sslKey);
secureServer.setSslConfiguration(sslConfig);

// 监听端口
if (!secureServer.listen(QHostAddress::Any, 8443)) {
    qCritical() << "WSS 监听失败:" << secureServer.errorString();
    return -1;
}

qDebug() << "WSS 服务已启动，监听端口 8443";
```

这里有个重要的事情要说清楚：开发阶段你可以用 OpenSSL 生成自签名证书来测试 WSS，命令是 `openssl req -x509 -newkey rsa:2048 -keyout server.key -out server.crt -days 365 -nodes`。但自签名证书在浏览器中会报安全警告，生产环境必须用 Let's Encrypt 或者商业 CA 签发的证书。另外 QSslKey 的第二个参数要和你证书的密钥类型匹配——RSA 证书用 QSsl::Rsa，EC 证书用 QSsl::Ec。

还有一点，SSL 配置完成后，QWebSocketServer 会在每个新连接的 TLS 握手阶段自动使用你设置的证书和密钥。如果握手失败（客户端不信任你的证书、协议版本不匹配等），会发出 sslErrors 信号，你可以连接这个信号来记录错误信息。

## 4. 综合示例：WebSocket 聊天室服务端

把前面的内容整合起来，我们写一个基于 QWebSocketServer 的聊天室服务端。它监听 12345 端口（明文 ws://），管理所有客户端连接，实现消息广播，并在控制台输出连接日志和消息日志。这是一个纯控制台程序（QCoreApplication），不需要 GUI。

CMake 配置：

```cmake
find_package(Qt6 REQUIRED COMPONENTS WebSockets)

qt_add_executable(${PROJECT_NAME} main.cpp)

target_link_libraries(${PROJECT_NAME}
    PRIVATE Qt6::WebSockets)
```

main.cpp 的完整代码：

```cpp
#include <QCoreApplication>
#include <QDebug>
#include <QHostAddress>
#include <QList>
#include <QWebSocket>
#include <QWebSocketServer>

/// @brief 向所有已连接的客户端广播文本消息
static void broadcast_message(const QList<QWebSocket*> &clients,
                              const QString &message)
{
    for (QWebSocket* client : clients) {
        if (client->state() == QAbstractSocket::ConnectedState) {
            client->sendTextMessage(message);
        }
    }
}

int main(int argc, char *argv[])
{
    QCoreApplication app(argc, argv);

    qDebug() << "QtWebSockets 聊天室服务端示例";
    qDebug() << "本示例演示 QWebSocketServer + 多客户端管理 + 广播消息";

    QWebSocketServer server(
        QStringLiteral("ChatServer"), QWebSocketServer::NonSecureMode);

    if (!server.listen(QHostAddress::Any, 12345)) {
        qCritical() << "监听失败:" << server.errorString();
        return -1;
    }

    QList<QWebSocket*> clients;

    // 新客户端连接
    QObject::connect(&server, &QWebSocketServer::newConnection, [&]() {
        QWebSocket* client = server.nextPendingConnection();
        clients.append(client);

        QString addr = client->peerAddress().toString();
        quint16 port = client->peerPort();
        qDebug() << "客户端连接:" << addr << "port:" << port
                 << "当前在线:" << clients.size();

        // 广播加入通知
        broadcast_message(clients,
            QStringLiteral("[系统] 新用户加入 (%1:%2)，当前在线: %3 人")
                .arg(addr)
                .arg(port)
                .arg(clients.size()));

        // 接收消息并广播
        QObject::connect(client, &QWebSocket::textMessageReceived,
            [client, &clients](const QString &message) {
                QString addr = client->peerAddress().toString();
                quint16 port = client->peerPort();

                QString formatted = QStringLiteral("[%1:%2] %3")
                                        .arg(addr)
                                        .arg(port)
                                        .arg(message);

                qDebug() << "消息:" << formatted.left(80);
                broadcast_message(clients, formatted);
            });

        // 客户端断开连接
        QObject::connect(client, &QWebSocket::disconnected,
            [client, &clients]() {
                QString addr = client->peerAddress().toString();
                quint16 port = client->peerPort();

                clients.removeOne(client);
                client->deleteLater();

                qDebug() << "客户端断开:" << addr << "port:" << port
                         << "剩余在线:" << clients.size();

                // 广播离开通知
                broadcast_message(clients,
                    QStringLiteral("[系统] 用户离开 (%1:%2)，当前在线: %3 人")
                        .arg(addr)
                        .arg(port)
                        .arg(clients.size()));
            });
    });

    qDebug() << "WebSocket 聊天室服务已启动";
    qDebug() << "监听地址: ws://0.0.0.0:12345";
    qDebug() << "";
    qDebug() << "测试方法:";
    qDebug() << "  使用浏览器 WebSocket 客户端或其他 ws 工具连接";
    qDebug() << "  JavaScript 示例:";
    qDebug() << "    const ws = new WebSocket('ws://localhost:12345');";
    qDebug() << "    ws.onmessage = (e) => console.log(e.data);";
    qDebug() << "    ws.send('Hello from browser!');";

    return app.exec();
}
```

运行程序后，服务端在 12345 端口等待连接。打开浏览器控制台，输入上面的 JavaScript 代码连接服务端。多开几个浏览器标签页同时连接，就可以模拟多人聊天——一个标签页发消息，所有标签页都会收到广播。服务端控制台会实时打印连接、断开和消息转发的日志。

几个实现细节值得一提。broadcast_message 函数在每次调用时遍历整个 clients 列表，对于少量客户端（几十个）完全没有性能问题。如果客户端数量上千，可以考虑用 QWebSocket 的 bytesToWrite() 做背压控制——当某个客户端的发送缓冲区积压太多未发送数据时暂时跳过它，避免内存持续增长。另外，示例中的 clients 列表在 disconnected 槽函数中通过 lambda 捕获引用来访问，这要求 clients 对象的生命周期覆盖所有客户端的连接周期——在本例中 server 和 clients 都在 main 的栈上，app.exec() 返回之前一直有效，所以没问题。

## 5. 练习项目

练习项目：带用户名和私聊功能的聊天室。

在基础聊天室的基础上增加用户身份和私聊能力：客户端连接后第一条消息作为用户名注册（格式约定为 "REGISTER:username"），服务端维护一个用户名到 QWebSocket 的映射；广播消息时显示用户名而不是 IP:端口；客户端发送 "WHISPER:username:message" 格式的消息时，服务端只把消息转发给指定用户名的客户端，不广播；服务端定期（每 30 秒）向所有客户端发送 ping 帧，如果某个客户端 10 秒内没有回复 pong 则判定断开并清理。

完成标准是这样的：三个客户端分别注册为 Alice、Bob、Charlie，Alice 发消息 "Hi all"，Bob 和 Charlie 都能收到 "[Alice] Hi all"；Alice 发送 "WHISPER:Bob:Secret"，只有 Bob 收到 "[Alice -> 你] Secret"，Charlie 收不到；强制关闭 Bob 的连接后，服务端自动检测到并广播 "[系统] Bob 已离开"。

几个实现提示：QWebSocket 有 ping() 方法发送 ping 帧，对应的 pongReceived 信号在收到 pong 回复时触发。用户名注册需要处理重名的情况——可以拒绝重名注册并要求客户端重新选择，或者在用户名后追加序号自动去重。私聊时如果目标用户不存在，需要给发送者返回一个错误提示消息。

## 6. 官方文档参考

[Qt 文档 · QWebSocketServer](https://doc.qt.io/qt-6/qwebsocketserver.html) -- WebSocket 服务端类，监听端口并接受客户端连接

[Qt 文档 · QWebSocket](https://doc.qt.io/qt-6/qwebsocket.html) -- WebSocket 连接类，发送和接收消息

[Qt 文档 · QtWebSockets 模块](https://doc.qt.io/qt-6/qtwebsockets-index.html) -- WebSockets 模块总览

[Qt 文档 · QSslConfiguration](https://doc.qt.io/qt-6/qsslconfiguration.html) -- SSL 配置类，用于 WSS 加密连接

---

到这里就大功告成了。QWebSocketServer 把 WebSocket 协议的服务端能力直接带进了 Qt 应用——listen() 监听端口、nextPendingConnection() 接受连接、sendTextMessage() 广播消息，加上 QSslConfiguration 配置 WSS 加密，整个双向实时通信的链路用纯 Qt C++ 就能搞定。对于聊天室、实时数据推送、设备状态监控这些场景，QtWebSockets 比你自己去解析 TCP 流或者引入第三方库简洁得多。

## 进阶：WebSocket 服务端进阶：房间广播、消息队列


### 1. 前言

入门篇我们用 `QWebSocketServer` 搭了个基本的 WebSocket 服务端——客户端连上来可以收发消息。但那种一对一的简单通信在真实场景中基本不够用。想想常见的实时应用：聊天室里消息要广播给所有在线成员；协作白板里一个人的操作要同步给其他所有人；多人游戏中玩家的移动要广播给同一房间的其他玩家。

这些场景的核心模式是一样的：多个客户端按「房间」分组，消息在房间内广播。客户端可能临时断线，断线期间的消息需要缓存，重连后补发。这就是这篇要讲的内容——房间管理、发布/订阅广播、消息队列缓冲。

Qt 的 `QWebSocketServer` 只提供了底层的 WebSocket 连接管理，不提供任何上层的「房间」或「频道」概念。我们需要自己在这之上构建房间系统。

### 2. 环境说明

本文档基于 Qt 6.2+ 编写，需要 Qt6::WebSockets 模块。CMake 中通过 `find_package(Qt6 REQUIRED COMPONENTS WebSockets)` 引入。本篇全部使用 C++ API，不涉及 QML。`QWebSocketServer` 底层基于 `QTcpServer`，网络 IO 是异步非阻塞的。

### 3. 核心概念讲解

#### 3.1 多客户端房间管理

房间的概念很简单：一组客户端的集合。客户端加入房间、离开房间、在房间内广播消息。我们用一个 `Room` 类来封装这个逻辑。

```cpp
/// @brief 聊天室——管理一组 WebSocket 客户端连接。
class Room
{
public:
    /// @brief 将客户端加入房间。
    /// @param[in] client WebSocket 连接。
    /// @param[in] nickname 客户端昵称。
    void join(QWebSocket* client, const QString& nickname)
    {
        m_members[client] = nickname;
        // 通知房间内所有人有新成员加入
        broadcast_system_message(nickname + " 加入了房间");
    }

    /// @brief 将客户端移出房间。
    /// @param[in] client WebSocket 连接。
    void leave(QWebSocket* client)
    {
        QString kNickname = m_members.value(client, "未知用户");
        m_members.remove(client);
        broadcast_system_message(kNickname + " 离开了房间");
    }

    /// @brief 向房间内所有成员广播消息（排除发送者）。
    /// @param[in] message 消息内容。
    /// @param[in] sender 发送者（不接收自己的消息），传 nullptr 则所有人都能收到。
    void broadcast(const QString& message, QWebSocket* sender = nullptr)
    {
        for (auto it = m_members.cbegin(); it != m_members.cend(); ++it) {
            if (it.key() != sender) {
                it.key()->sendTextMessage(message);
            }
        }
    }

    /// @brief 获取房间成员数量。
    int member_count() const { return m_members.size(); }

private:
    /// @brief 广播系统消息（所有人都能收到）。
    void broadcast_system_message(const QString& text)
    {
        QJsonObject kMsg;
        kMsg["type"] = "system";
        kMsg["content"] = text;
        QJsonDocument kDoc(kMsg);
        broadcast(QString::fromUtf8(kDoc.toJson(QJsonDocument::Compact)));
    }

    QMap<QWebSocket*, QString> m_members;  // 连接 -> 昵称映射
};
```

这个 `Room` 类管理一个 `QMap<QWebSocket*, QString>`，键是连接，值是昵称。`broadcast` 方法遍历所有成员发送消息，可选排除发送者。`join` 和 `leave` 方法负责成员管理和系统消息广播。

接下来是服务端的主类，它管理多个房间，处理新连接和消息分发：

```cpp
/// @brief WebSocket 聊天服务端，管理多个聊天室。
class ChatServer : public QObject
{
    Q_OBJECT

public:
    explicit ChatServer(quint16 port, QObject* parent = nullptr)
        : QObject(parent)
        , m_server("ChatServer", QWebSocketServer::NonSecureMode)
    {
        connect(&m_server, &QWebSocketServer::newConnection,
                this, &ChatServer::on_new_connection);
        m_server.listen(QHostAddress::Any, port);
    }

private slots:
    /// @brief 处理新的 WebSocket 连接。
    void on_new_connection()
    {
        QWebSocket* kClient = m_server.nextPendingConnection();
        connect(kClient, &QWebSocket::textMessageReceived,
                this, &ChatServer::on_text_message);
        connect(kClient, &QWebSocket::disconnected,
                this, &ChatServer::on_disconnected);

        // 新连接暂时不加入任何房间，等待客户端发送加入房间的消息
        m_pending_clients.insert(kClient);
    }

    /// @brief 处理客户端发来的文本消息。
    void on_text_message(const QString& message)
    {
        auto* kClient = qobject_cast<QWebSocket*>(sender());
        QJsonObject kMsg = QJsonDocument::fromJson(message.toUtf8()).object();
        QString kType = kMsg["type"].toString();

        if (kType == "join") {
            QString kRoomId = kMsg["room"].toString();
            QString kNickname = kMsg["nickname"].toString();

            // 创建房间（如果不存在）
            if (!m_rooms.contains(kRoomId)) {
                m_rooms[kRoomId] = std::make_unique<Room>();
            }

            m_rooms[kRoomId]->join(kClient, kNickname);
            m_client_to_room[kClient] = kRoomId;
            m_pending_clients.remove(kClient);
        }
        else if (kType == "message") {
            QString kRoomId = m_client_to_room.value(kClient);
            if (m_rooms.contains(kRoomId)) {
                m_rooms[kRoomId]->broadcast(message, kClient);
            }
        }
    }

    /// @brief 处理客户端断开连接。
    void on_disconnected()
    {
        auto* kClient = qobject_cast<QWebSocket*>(sender());
        QString kRoomId = m_client_to_room.value(kClient);

        if (m_rooms.contains(kRoomId)) {
            m_rooms[kRoomId]->leave(kClient);
        }

        m_client_to_room.remove(kClient);
        m_pending_clients.remove(kClient);
        kClient->deleteLater();
    }

private:
    QWebSocketServer m_server;
    QMap<QString, std::unique_ptr<Room>> m_rooms;   // 房间 ID -> 房间对象
    QMap<QWebSocket*, QString> m_client_to_room;     // 连接 -> 所在房间 ID
    QSet<QWebSocket*> m_pending_clients;              // 尚未加入任何房间的连接
};
```

这个服务端维护三个数据结构：`m_rooms` 是房间 ID 到房间对象的映射，`m_client_to_room` 是连接到所在房间 ID 的映射（用于消息路由），`m_pending_clients` 存储已连接但还没加入房间的客户端。客户端连接后先发一条 `{"type":"join", "room":"xxx", "nickname":"yyy"}` 加入房间，之后的消息会被路由到对应房间进行广播。

#### 3.2 发布/订阅消息广播模式

上面的房间广播其实就是一种发布/订阅模式——房间是「主题」，加入房间就是「订阅」，离开房间就是「取消订阅」，广播就是「发布」。我们可以把这个模式抽象出来，支持更灵活的订阅关系。

```cpp
/// @brief 简单的发布/订阅消息总线。
class MessageBus : public QObject
{
    Q_OBJECT

public:
    /// @brief 订阅指定主题。
    /// @param[in] topic 主题名称。
    /// @param[in] subscriber 订阅者 WebSocket 连接。
    void subscribe(const QString& topic, QWebSocket* subscriber)
    {
        m_subscribers[topic].insert(subscriber);
        m_subscriber_topics[subscriber].insert(topic);
    }

    /// @brief 取消订阅指定主题。
    /// @param[in] topic 主题名称。
    /// @param[in] subscriber 订阅者 WebSocket 连接。
    void unsubscribe(const QString& topic, QWebSocket* subscriber)
    {
        m_subscribers[topic].remove(subscriber);
        m_subscriber_topics[subscriber].remove(topic);
    }

    /// @brief 发布消息到指定主题。
    /// @param[in] topic 主题名称。
    /// @param[in] message 消息内容。
    /// @param[in] exclude 排除的订阅者（可选）。
    void publish(const QString& topic, const QString& message,
                 QWebSocket* exclude = nullptr)
    {
        const QSet<QWebSocket*>& kSubs = m_subscribers[topic];
        for (QWebSocket* sub : kSubs) {
            if (sub != exclude && sub->isValid()) {
                sub->sendTextMessage(message);
            }
        }
    }

    /// @brief 移除订阅者的所有订阅（断开连接时调用）。
    /// @param[in] subscriber 订阅者 WebSocket 连接。
    void remove_all_subscriptions(QWebSocket* subscriber)
    {
        const QSet<QString>& kTopics = m_subscriber_topics[subscriber];
        for (const QString& topic : kTopics) {
            m_subscribers[topic].remove(subscriber);
        }
        m_subscriber_topics.remove(subscriber);
    }

private:
    QMap<QString, QSet<QWebSocket*>> m_subscribers;       // 主题 -> 订阅者集合
    QMap<QWebSocket*, QSet<QString>> m_subscriber_topics; // 订阅者 -> 主题集合
};
```

这个 `MessageBus` 支持多主题订阅——一个客户端可以同时订阅多个主题（比如同时订阅多个聊天频道、同时监听系统通知和私聊）。`publish` 方法把消息发给指定主题的所有订阅者，可选排除发送者。`remove_all_subscriptions` 在客户端断开时清理所有订阅关系。

现在有个思考题：如果客户端 A 同时订阅了主题 X 和主题 Y，有人往 X 和 Y 各发了一条相同的消息，客户端 A 会收到两次。怎么去重？

最简单的方法是在消息中加一个唯一 ID（比如 UUID），客户端收到消息后检查 ID 是否已处理过。服务端也可以在每个主题的发布中记录已发送的消息 ID，但这会增加复杂度。实际应用中，如果不同主题的消息内容确实不同（通常是这样），重复就不是问题。只有在「通配符订阅」这种场景下才需要去重。

#### 3.3 消息队列缓冲——离线消息缓存

WebSocket 是实时协议——消息发送时客户端必须在线才能收到。如果客户端临时断线（比如网络波动），发送期间的消息就丢了。对于聊天应用来说这是不可接受的。

消息队列缓冲的思路是：当客户端断线时，发往该客户端的消息先缓存在队列中，等客户端重连后补发。

```cpp
/// @brief 带离线缓存的消息队列。
class BufferedMessageQueue
{
public:
    /// @brief 缓存一条消息给指定客户端。
    /// @param[in] client_id 客户端标识（比如用户 ID，不是 WebSocket 指针）。
    /// @param[in] message 消息内容。
    void enqueue(const QString& client_id, const QString& message)
    {
        m_queues[client_id].enqueue(message);

        // 防止队列无限增长——断线太久的客户端缓存太多消息没意义
        if (m_queues[client_id].size() > kMaxQueueSize) {
            m_queues[client_id].dequeue();  // 丢弃最旧的消息
        }
    }

    /// @brief 客户端重连后，发送所有缓存消息。
    /// @param[in] client_id 客户端标识。
    /// @param[in] socket 重连后的 WebSocket 连接。
    void flush(const QString& client_id, QWebSocket* socket)
    {
        if (!m_queues.contains(client_id)) {
            return;
        }

        QQueue<QString>& kQueue = m_queues[client_id];
        while (!kQueue.isEmpty()) {
            socket->sendTextMessage(kQueue.dequeue());
        }
        m_queues.remove(client_id);
    }

    /// @brief 检查指定客户端是否有缓存消息。
    bool has_pending(const QString& client_id) const
    {
        return m_queues.contains(client_id) && !m_queues[client_id].isEmpty();
    }

private:
    static constexpr int kMaxQueueSize = 100;  // 每个客户端最多缓存 100 条
    QMap<QString, QQueue<QString>> m_queues;    // 客户端 ID -> 消息队列
};
```

使用消息队列时需要注意的几个问题。首先是客户端标识——不能用 `QWebSocket*` 指针作为标识，因为断线重连后是新的 `QWebSocket` 对象。应该用用户 ID 或 session ID 之类的持久标识。其次是队列大小限制——如果一个客户端断线太久，缓存的消息可能堆积到几百上千条，重连后一次性发送会冲击网络和服务端性能。设置一个合理的上限（比如 100 条），超出的丢弃最旧的消息。最后，如果需要持久化（服务端重启后恢复离线消息），需要把消息写入数据库或文件，内存队列重启后会丢失。

把这个队列集成到房间广播中：当房间广播消息时，如果目标客户端在线就直接发送，如果离线就调用 `enqueue` 缓存。客户端重连并重新加入房间后，调用 `flush` 补发缓存消息。

### 4. 踩坑预防

第一个坑是 `QWebSocket` 对象在 `disconnected` 信号处理完之后必须调用 `deleteLater()`，但不能在遍历 `m_members` 的时候删除它。如果你在 `Room::leave()` 中直接 `delete` 了 `QWebSocket`，而外层代码还在遍历成员列表，程序会 crash（访问已释放的内存）。解决方案是用 `deleteLater()` 延迟删除，确保当前事件循环迭代完成后再释放对象。同时在 `broadcast` 中检查 `socket->isValid()` 避免向已断开的连接发送。

第二个坑是消息广播的顺序一致性问题。假设房间里有 5 个成员，你遍历发送消息。如果第 3 个成员的 `sendTextMessage` 触发了它所在的另一个事件循环嵌套（比如通过信号槽间接调用了 `processEvents`），可能导致消息发送顺序混乱。这不是常见的坑，但在复杂的事件驱动架构中可能出现。解决方案是避免在消息处理过程中调用 `processEvents`。

第三个坑是用 `QWebSocket*` 指针做 Map 的 key。断线重连后客户端会有新的 `QWebSocket` 对象，旧的 key 就失效了。如果你需要追踪客户端身份（比如支持离线消息缓存），必须用用户 ID 或 session token 做标识，而不是用裸指针。

### 5. 练习项目

练习项目是一个多人聊天室服务端。我们要构建一个支持多房间的 WebSocket 聊天服务。

服务端监听指定端口，客户端连接后通过 JSON 消息 `{"type":"join", "room":"general", "nickname":"Alice"}` 加入指定房间。客户端发送 `{"type":"message", "content":"Hello!"}` 时，消息广播给同房间所有其他成员。客户端断开时自动离开房间并通知其他成员。服务端还需要支持离线消息缓存——客户端断线期间的房间消息被缓存，重连后自动补发（用昵称作为客户端标识）。额外要求是服务端提供一个管理接口：通过特殊的 JSON 命令可以列出所有房间及其成员数量、强制踢出指定用户。

完成标准是多个客户端能正确加入同一房间并互相收发消息、断线重连后能收到离线期间的消息、系统消息（加入/离开通知）正确广播、管理命令正常工作。测试可以用多个 `QWebSocket` 客户端实例或浏览器 WebSocket 控制台。

提示几个关键点：用 `QMap<QString, std::unique_ptr<Room>>` 管理多个房间；用 `BufferedMessageQueue` 处理离线消息；踢人功能通过遍历房间找到目标连接后 `close()` 关闭。

### 6. 官方文档参考链接

[Qt 文档 · QWebSocketServer](https://doc.qt.io/qt-6/qwebsocketserver.html) -- WebSocket 服务端核心类

[Qt 文档 · QWebSocket](https://doc.qt.io/qt-6/qwebsocket.html) -- WebSocket 连接管理

[Qt 文档 · QJsonDocument](https://doc.qt.io/qt-6/qjsondocument.html) -- JSON 解析与序列化

---

到这里 WebSocket 服务端的进阶模式就拆完了。房间管理、发布/订阅、消息队列缓冲——这是构建实时通信应用的三个核心模式。把它们组合起来，足以支撑聊天室、实时协作、多人游戏等场景。如果需要更高阶的功能（消息持久化到数据库、集群化的房间同步、WebSocket 集群负载均衡），那就是分布式系统的话题了，超出了 Qt 单机服务的范畴。
