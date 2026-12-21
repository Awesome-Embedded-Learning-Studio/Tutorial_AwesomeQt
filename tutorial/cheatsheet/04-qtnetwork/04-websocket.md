---
title: "QWebSocket 速查"
description: "QWebSocket 和 QWebSocketServer 怎么连接、收发文本和二进制消息、做 ping/pong 心跳，笔者按用法逐个讲。"
classes:
  - QWebSocket
  - QWebSocketServer
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QWebSocket 速查

QWebSocket 是 WebSocket 的客户端，服务端那一侧咱们交给 QWebSocketServer，两端的握手、分帧和重组都替您做好了，您写的只有连接和收发。笔者在本页按用法把两端各几个常用的 API 讲一遍，至于表现为什么会这样、哪一步会出事，笔者都放在手册页里了，本页您只看怎么用。

## 客户端：创建和连接

创建的时候把父对象传进去，释放的事就跟着父对象走了，您不用管：

```cpp
#include <QWebSocket>

auto *ws = new QWebSocket(this);
ws->open(QUrl("ws://localhost:12345"));
connect(ws, &QWebSocket::connected, this, [ws] {
    ws->sendTextMessage("hello");  // 头一条消息在 connected 里发
});
connect(ws, &QWebSocket::errorOccurred, this,
        [](QAbstractSocket::SocketError error) { Q_UNUSED(error) });
```

`open()` 是异步的，您发出去它就返回，连上了它发 `connected`，连不上您收到的就是 `disconnected` 和 `errorOccurred`（`qwebsocket.h:134`）。地址的协议头您写 `ws` 或者 `wss`，带了路径和查询参数也照样能用。没连上的时候消息是发不出去的，咱们看到的返回值是 0。

## 收发文本和二进制消息

发送咱们用两个函数，文本您交给 `sendTextMessage`，二进制您交给 `sendBinaryMessage`，接收侧的两个信号跟它们一一对应：

```cpp
qint64 n = ws->sendTextMessage("hi");            // 返回写入的字节数
ws->sendBinaryMessage(imageData);                // 参数是 QByteArray
connect(ws, &QWebSocket::textMessageReceived, this,
        [](const QString &msg) { /* 完整的一条消息 */ });
connect(ws, &QWebSocket::binaryMessageReceived, this,
        [](const QByteArray &data) { /* 完整的一条消息 */ });
```

信号带过来的已经是拼好的完整消息，粘包的问题您碰不到。长消息它替您拆了帧，您当一次发送写就行。

## 服务端：监听和接客户端

服务端您监听一个端口，`newConnection` 的槽里把客户端领出来，断开的清理写在 `disconnected` 里：

```cpp
auto *server = new QWebSocketServer("chat", QWebSocketServer::NonSecureMode, this);
server->listen(QHostAddress::Any, 12345);
connect(server, &QWebSocketServer::newConnection, server, [server] {
    while (auto *client = server->nextPendingConnection())
        clients.append(client);   // 返回的对象归您管，断开时要 deleteLater
});
```

模式的第二个参数您定的是协议头，`NonSecureMode` 配的就是 `ws`，`SecureMode` 配的就是 `wss`。

## ping 和 pong 心跳

咱们要探测对端就调 `ping()` 发一个探测帧，对端回的 pong 从 `pong` 信号进来，给您带回往返毫秒数和原样的 payload：

```cpp
connect(ws, &QWebSocket::pong, this,
        [](quint64 elapsed, const QByteArray &payload) {
    qDebug() << elapsed << "ms" << payload;
});
ws->ping(QByteArray("hb"));   // payload 超过 125 字节会被截断
```

对端发来的 ping 它自动回 pong，您一行都不用写。

## 常用的一张速览

| API | 干什么 |
| --- | --- |
| `open(QUrl)` | 异步发起连接，连上发 `connected` |
| `sendTextMessage(QString)` | 发一条文本消息，返回写入的字节数 |
| `sendBinaryMessage(QByteArray)` | 发一条二进制消息 |
| `textMessageReceived` / `binaryMessageReceived` | 收到完整的一条文本或二进制消息 |
| `ping(QByteArray)` | 发探测帧，payload 最多 125 字节 |
| `pong(quint64, QByteArray)` | 收到 pong 帧时发出，带回往返毫秒数 |
| `close()` | 走关闭握手断开连接 |
| `server->listen(QHostAddress, port)` | 服务端开始监听 |
| `server->nextPendingConnection()` | 领走一个新客户端，对象归调用者管 |

## 另见

- [手册：QWebSocket](/beginner/04-qtnetwork/04-websocket)，为什么没连上时发不出去、ping 的毫秒数从哪来、服务端的清理怎么做。
- [文档：QWebSocket（Qt 6）](https://doc.qt.io/qt-6/qwebsocket.html)，[QWebSocketServer](https://doc.qt.io/qt-6/qwebsocketserver.html)。
