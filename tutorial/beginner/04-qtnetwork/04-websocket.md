---
title: "QWebSocket：连接、收发和服务端的连接管理"
description: "open 发出去之后消息为什么要等 connected 才发得出去，帧的分帧重组归谁管，ping 和 pong 的往返毫秒数从哪来，服务端的 newConnection 里该怎么接客户端。行为对照 Qt 6.9.1 源码。"
classes:
  - QWebSocket
  - QWebSocketServer
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QWebSocket：连接、收发和服务端的连接管理

QWebSocket 管的是 WebSocket 客户端这一侧，您用它连上服务端，收发的文本和二进制消息都是完整的消息，握手、帧的编解码和分片重组它都替您做掉了。服务端那一侧您交给 QWebSocketServer 来管，它替您监听端口、接受连接，把每个连上来的客户端交给一个 QWebSocket。它和您熟悉的 QTcpSocket 不一样，给您的不再是字节流，粘包和半包的问题在协议层就解决了。

咱们创建一个客户端只要一行，连上之后各接各的信号就够用了：

```cpp
#include <QWebSocket>

auto *ws = new QWebSocket(this);
ws->open(QUrl("ws://localhost:12345"));
connect(ws, &QWebSocket::connected, this, [ws] {
    ws->sendTextMessage("hello");
});
connect(ws, &QWebSocket::textMessageReceived, this,
        [](const QString &msg) { qDebug() << msg; });
```

## open 是异步的，没连上的时候发消息发不出去

您在 `open()` 后面紧跟着写了一句 `sendTextMessage()`，服务端什么都没收到，咱们看到的返回值是 0。`open()` 做的只是发起连接，它不等服务端应答就返回了，握手的完成要等 `connected` 信号。发送的那一侧见面就查状态，连接不是 `ConnectedState` 的话就直接返回，一个字节都写不出去了（`qwebsocket_p.cpp:849–851`），握手完成的时候状态才切过去（`qwebsocket_p.cpp:1159`）。所以您的头一条消息要挪进 `connected` 的槽里发，上面那段创建代码就是这么摆的。

URL 的写法也有一处值得您留意的。`open()` 认的协议头只有 `ws` 和 `wss`，别的写法走的是不支持的那个分支，发出的错误是 `errorOccurred(UnsupportedSocketOperationError)`，错误串里带着您写的那个协议头（`qwebsocket_p.cpp:535–539`）。`wss` 那边多了一层要求，平台不支持 SSL 的话它连套接字都不建，报的也是 `UnsupportedSocketOperationError`（`qwebsocket_p.cpp:474–479`）。路径和查询参数倒是随便您带，路径空了它补一个 `/`（`qwebsocket_p.cpp:445–446`），查询参数拼在资源名的问号后面（`qwebsocket_p.cpp:455–460`），`ws://host:12345/chat?token=abc` 这样的地址它能用。

## 分帧和重组归它管，您收到的就是完整的消息

您调 `sendTextMessage()` 传一个长字符串，对端收到的时候还是那个字符串，中间拆帧的事您看不见。发送侧把 QString 转成了 UTF-8 才交给 `doWriteFrames()`（`qwebsocket_p.cpp:253–255`），数据超过出帧上限的时候它拆成多个帧，拆帧的默认大小是 512 KiB（`qwebsocket_p.cpp:46`、`qwebsocket_p.cpp:855–868`），接收侧把分片攒起来攒到最后一帧才把完整的消息发出来。收发两侧对帧数的处理是错开的，您发的和收到的中间隔着重组，这个您不用担心。

收下的大消息有一个上限，默认值大得您平时碰不到，是 int 的最大值减一（`qwebsocketdataprocessor_p.h:32`）。您要用 `setMaxAllowedIncomingMessageSize()` 把它调小的话（`qwebsocket.h:92–93`），注意它带进来的值有天花板，超过上限的会被压回上限（`qwebsocketdataprocessor.cpp:83–85`）。对端发来的消息攒着攒着超了您设的界限，连接就断了，您看到的关闭代码是 1009，理由写的是消息过大（`qwebsocketdataprocessor.cpp:177–182`、`qwebsocket_p.cpp:701–702`）。文本帧那边还多了一条校验，收到的字节不是合法的 UTF-8 的话，断开的理由就换成数据类型不对（`qwebsocketdataprocessor.cpp:186–191`）。

## ping 和 pong：对端还活着吗，往返多少毫秒

您想探一探对端的活性和延迟，`ping()` 是现成的，您等 `pong` 信号把结果带回来就是了：

```cpp
connect(ws, &QWebSocket::pong, this,
        [](quint64 elapsed, const QByteArray &payload) {
    qDebug() << "RTT" << elapsed << "ms, payload" << payload;
});
ws->ping(QByteArray("hb"));
```

payload 有一个 125 字节的小口子，传多了它截到 125 为止（`qwebsocket_p.cpp:548–550`），这是控制帧在协议里的长度上限。`pong` 带回的 `elapsed` 是毫秒数，计时器在 `ping()` 调用的那一下重启（`qwebsocket_p.cpp:552`），收到 pong 帧的时候读出来发给您（`qwebsocket_p.cpp:1350–1353`）。所以您要是把两次 ping 叠得很近，前一次的耗时会被计时器的重启冲掉，量长间隔的心跳别叠发。

对端发 ping 过来的时候，回复是自动的，收到 ping 帧就原样回一个带同样 payload 的 pong 帧（`qwebsocket_p.cpp:1329–1341`），一行代码您都不用写。间隔的取值咱们给您一个参考，常见的反向代理对空闲连接有自己的超时，所以咱们要把心跳赶在代理的超时之前走到线上，30 秒上下是稳妥的量级。

## 服务端：newConnection 里接客户端，断开的要记得清理

服务端的写法您照 QTcpServer 的路数来，咱们调 `listen()` 监听端口，接着在 `newConnection` 的槽里把客户端一个一个领出来：

```cpp
auto *server = new QWebSocketServer("chat", QWebSocketServer::NonSecureMode, this);
if (!server->listen(QHostAddress::Any, 12345))
    return;
connect(server, &QWebSocketServer::newConnection, this, [this, server] {
    while (auto *client = server->nextPendingConnection()) {
        m_clients.append(client);
        connect(client, &QWebSocket::disconnected, this, [this, client] {
            m_clients.removeOne(client);
            client->deleteLater();
        });
    }
});
```

`nextPendingConnection()` 返回的 QWebSocket 归您管（`qwebsocketserver.cpp:395–398`），不删的话每来一批客户端就积一批对象，所以断开的信号里要有 `deleteLater()`。领的时候咱们用了 `while`，因为 `newConnection` 是合在一次发射里的，两个客户端同时到的话信号不一定来两回。构造的第二个参数定的是模式，`NonSecureMode` 对应的是 `ws`，`SecureMode` 对应的是 `wss`，走 `wss` 的话证书要在 `listen()` 之前配好。

## 另见

- [速查：QWebSocket](/cheatsheet/04-qtnetwork/04-websocket)，连接、收发和 ping/pong 用法的速查卡。
- [手册：QTcpSocket](/beginner/04-qtnetwork/01-tcp-socket)，底下的字节流怎么连、怎么断。
- [手册：QNetworkAccessManager](/beginner/04-qtnetwork/03-network-access-manager)，请求-响应这一侧的 HTTP。
- [手册：SSL/TLS](/beginner/04-qtnetwork/05-ssl-tls)，`wss` 背后的证书和加密。
- [教程：用 Qt WebSockets 写本地测试服务，模拟断线的另一端](/gui/19-network-and-web/07-local-test-websocket-server)，测试时自己搭一个对端。
- [教程：WebSocket 的实时推送、连接恢复和消息补发](/gui/19-network-and-web/06-websocket-push-recovery)，断线和补发的完整剧本。
- [文档：QWebSocket（Qt 6）](https://doc.qt.io/qt-6/qwebsocket.html)，[QWebSocketServer](https://doc.qt.io/qt-6/qwebsocketserver.html)，[Qt WebSockets 模块](https://doc.qt.io/qt-6/qtwebsockets-index.html)。
