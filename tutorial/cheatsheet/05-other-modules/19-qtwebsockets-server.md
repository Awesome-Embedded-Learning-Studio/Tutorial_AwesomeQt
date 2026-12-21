---
title: "QWebSocketServer 速查"
description: "QWebSocketServer 怎么监听、怎么接新连接、怎么收发和广播、怎么做心跳，笔者按用法逐个讲。"
classes:
  - QWebSocketServer
  - QWebSocket
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QWebSocketServer 速查

QWebSocketServer 是 WebSocket 的服务端，它替您监听端口，握好的连接交给您，收发的活儿在连接对象 QWebSocket 身上。表现为什么会这样的问题，笔者的手册页里讲了，本页您只看怎么用。

## 监听并接受连接

构造的时候给一个服务名和加密模式，您用 `listen()` 绑上端口，新的连接就从 newConnection 信号进来了：

```cpp
#include <QWebSocketServer>
#include <QWebSocket>

QWebSocketServer server(QStringLiteral("ChatServer"),
                        QWebSocketServer::NonSecureMode);
if (!server.listen(QHostAddress::Any, 12345)) {
    qCritical() << server.errorString();
}
connect(&server, &QWebSocketServer::newConnection,
        this, &ChatServer::onNewConnection);
```

您在槽里调 `nextPendingConnection()` 拿连接，没有待处理的它返回 `nullptr`，判了空再往下走。要加密的 wss 的话，把构造的模式换成 `SecureMode`，证书和私钥的事交给 `setSslConfiguration()`。

## 收发文本和二进制消息

连接对象上的 textMessageReceived 送来文本消息，咱们用 `sendTextMessage()` 发回去：

```cpp
connect(client, &QWebSocket::textMessageReceived,
        this, [this, client](const QString &message) {
            client->sendTextMessage(QStringLiteral("echo: %1").arg(message));
        });
```

二进制的收发走 binaryMessageReceived 和 `sendBinaryMessage()`，参数也就换成了 QByteArray。两个发送函数都返回实际发出的字节数，您照着返回值就能知道发没发全。

## 广播给所有客户端

服务端自己维护一个连接的列表，咱们广播的时候遍历它逐个发：

```cpp
for (auto *client : std::as_const(clients)) {
    if (client->isValid()) {
        client->sendTextMessage(message);
    }
}
```

`isValid()` 帮您把已经断了的挑出去，列表的清理挂在 disconnected 信号上做。

## 心跳和关闭

您调 `ping()` 发一个 ping 帧，对端回的 pong 从 pong 信号进来，参数里带着往返的毫秒数，咱们拿它测延时：

```cpp
client->ping(QByteArrayLiteral("hb"));
connect(client, &QWebSocket::pong,
        this, [](quint64 elapsed, const QByteArray &) {
            qDebug() << "rtt" << elapsed << "ms";
        });
```

对端发来的 ping 不用您管，协议层就自动回了 pong。关一条连接用的是 `close()`，reason 的长度至多 123 字节，超了会被截断。

| 用途 | API | 效果 |
| --- | --- | --- |
| 监听 | `listen(QHostAddress::Any, port)` | 端口开始等连接 |
| 取连接 | `nextPendingConnection()` | 返回一条握好的 QWebSocket，归您删 |
| 发文本 | `sendTextMessage(QString)` | 返回发出的字节数 |
| 发二进制 | `sendBinaryMessage(QByteArray)` | 返回发出的字节数 |
| 心跳 | `ping()`、`pong` 信号 | ping 帧探测，pong 带往返毫秒 |
| 关闭 | `close()` | 发 Close 帧，reason 至多 123 字节 |

## 另见

- [手册：QWebSocketServer](/beginner/05-other-modules/19-qtwebsockets-server)，握手、连接管理和广播的机制讲在那一页。
- [文档：QWebSocketServer（Qt 6）](https://doc.qt.io/qt-6/qwebsocketserver.html)，[QWebSocket（Qt 6）](https://doc.qt.io/qt-6/qwebsocket.html)。
