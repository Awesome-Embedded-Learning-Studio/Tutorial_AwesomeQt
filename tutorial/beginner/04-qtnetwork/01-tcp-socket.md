---
title: "QTcpSocket：连接、缓冲和断线"
description: "connectToHost 为什么马上就返回，write 写到了哪一层，readyRead 报的是什么，对端断开时信号谁早谁晚，服务端接进来的 socket 归谁管。行为对照 Qt 6.9.1 源码。"
classes:
  - QTcpSocket
  - QTcpServer
  - QAbstractSocket
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTcpSocket：连接、缓冲和断线

QTcpSocket 给您的是一条连到服务器的 TCP 字节流，您往里写、从里读，底层的 socket 描述符和事件循环它都替您管了。监听端口、把进来的连接变成 QTcpSocket 的活归 QTcpServer 管，要无连接的数据报就用 QUdpSocket，它写在手册的 [UDP 通信](/beginner/04-qtnetwork/02-udp-socket) 一页。

创建它您只要给一个父对象，再连上几个您要的信号，收发的骨架就搭起来了：

```cpp
#include <QTcpSocket>

auto *socket = new QTcpSocket(this);
socket->connectToHost(QHostAddress::LocalHost, 12345);
connect(socket, &QTcpSocket::connected, [] { qDebug() << "已连接"; });
connect(socket, &QTcpSocket::readyRead, [=] {
    qDebug() << "收到:" << socket->readAll();
});
socket->write("hello\n");
```

## connectToHost 不等连接建立就返回

您调了 `connectToHost()` 之后紧接着写一句 `write()`，容易以为数据是连上了才发的。其实这个函数只把机器名和端口记下来就返回了（`qabstractsocket.cpp:1627–1633`），socket 这时的状态是 `HostLookupState`（`qabstractsocket.cpp:1681–1682`），域名查完了它发 `hostFound`（`qabstractsocket.cpp:980`），三次握手做完了状态才到 `ConnectedState`，`connected` 也是那时才发的（`qabstractsocket.cpp:1276–1285`）。所以 write 进去的字节是在缓冲里等着的，连接建好了它们才走上网络。

连接到底成功了没有，您看的不是 `connectToHost()` 的返回值，它压根没有返回值给您看，您等的是 `connected` 或者 `errorOccurred`：

```cpp
connect(socket, &QTcpSocket::connected, this, &ChatWindow::onConnected);
connect(socket, &QAbstractSocket::errorOccurred,
        this, &ChatWindow::onSocketError);
```

还有一个咱们容易碰上的写法：连接还在进行的时候您又调了一次 `connectToHost()`，源码在这里直接给了警告并且发一个错误（`qabstractsocket.cpp:1634–1641`），但是连接并不重新发起。您要换目标的话，`abort()` 一下再连新的，或者等这轮有了结果再说。

类似的等待函数还有 `waitForConnected(3000)`，它把您的事件循环卡住，干等到超时了才回来（`qabstractsocket.cpp:2089–2106`）。命令行小工具里您用它图省事是可以的，不过界面程序里用了它，主线程就冻在那一秒上了，您还是连信号。

## write 写进的是缓冲，不是网络

您以为 `write()` 把字节送上网络了，其实走的是缓冲的路径：字节进了内部的 write buffer，写通知是打开着的，等系统说能写了它们才真正发出去（`qabstractsocket.cpp:2467–2474`）。函数返回的那个数是您给出去的字节数，网络收没收下它是看不出来的，所以您拿它当发送成功的凭证是数不着的。

`flush()` 是您能催的一把，它把缓冲里攒着的字节尽量交给系统（`qabstractsocket.cpp:2378–2379`）。一般情形您不调它也行的，您的事件循环是转着的，所以字节照样出得去。

写完就断开反而是咱们不用愁的。`disconnectFromHost()` 见到缓冲里还有没发完的字节时并不马上断，它把写通知给您留着，等缓冲空了才走断开的流程，结果是不丢字的（`qabstractsocket.cpp:2660–2674`）。所以您 `write()` 完接一句 `disconnectFromHost()`，最后那个字节是不会丢在路上的。

## readyRead 报的是新数据，不报您读完没有

新数据从网络到了，Qt 把它从 socket 读进内部的接收缓冲，然后给您发一次 `readyRead`（`qabstractsocket.cpp:605–624`）。发的动作带着一层防重入的保护，所以您的槽函数还在跑的时候，它是不肯把同一个信号再砸进来的（`qabstractsocket.cpp:1213–1223`）。

容易误解的是触发时机。您在槽里没把缓冲读完，剩下的字节就留在缓冲里，咱们不读它就不发，`readyRead` 是不会再响的。等到又有新的数据从网络进来，它读了缓冲才再发一次，旧数据和新数据一起在缓冲里等着您。所以接收逻辑您别写成“一条 `readyRead` 对应一条消息”，咱们把缓冲读干净才稳：

```cpp
connect(socket, &QTcpSocket::readyRead, [=] {
    while (socket->bytesAvailable() > 0) {
        QByteArray chunk = socket->read(4096);
        buffer.append(chunk);
    }
    // 到这里缓冲空了，再去解析 buffer 里的完整消息
});
```

消息边界 Qt 是不给的。发端写了三次 `write()`，收端可能收到的却是三次 `readyRead` 各带一条，也可能是咱们一次收到带齐三条的，也可能头一条就被切成了两截。您要按消息解析的话，长度前缀或者分隔符的帧格式得咱们自己放进字节流里去，教材的《TCP 字节流里的消息边界与半条记录》把帧格式和解析循环整个写了一遍，您照着搭就行。

## 对端断开，errorOccurred 和 disconnected 谁早谁晚

对端把连接关了，您的 socket 这边出的两个信号是有顺序的。咱们跑配套工程的回声服务端，客户端断开时它打出来是这样的：

```text
[Server] Client error: QAbstractSocket::RemoteHostClosedError "The remote host closed the connection"
[Server] Client disconnected: "::ffff:127.0.0.1"
```

咱们看到的顺序里，`RemoteHostClosedError` 是排在前面的，`disconnected` 排在了它的后面。错误是归 `errorOccurred` 报的（`qabstractsocket.h:193`），断开是归 `disconnected` 报的（`qabstractsocket.h:191`），两个您都连上，日志和清理的逻辑就都在了。所以对端关闭的情形，咱们是可以把它当成“不算错误”的，您在 `errorOccurred` 里对 `RemoteHostClosedError` 单独放行就好，它只是对面走了正常流程挂断。

`disconnected` 还有一个咱们要记的讲究，它只在咱们的前一状态是 `ConnectedState` 或者 `ClosingState` 时才发（`qabstractsocket.cpp:2683–2686`）。连接压根没成功过就散掉的 socket，`disconnected` 是不响的，所以您的重连逻辑挂在它上面的话，连不上的情形您得从 `errorOccurred` 那头接管。

断开之后 socket 的状态已经是 `UnconnectedState` 了（`qabstractsocket.cpp:2676–2677`），但是对象本身还活着，同一个对象您直接再 `connectToHost()` 就能重连，不用重新去 new 一个的。您用 `QTimer::singleShot()` 延迟几秒再连，比睡死等待的写法舒服，您的事件循环还转着呢。

## 服务端接进来的 socket 归 QTcpServer 管

服务端这边咱们看源码，新连接进来时 `incomingConnection()` 用服务器当父对象造了一个 QTcpSocket，把它放进待处理的队列（`qtcpserver.cpp:592–594`），然后才把 `newConnection` 信号发到您这边来（`qtcpserver.cpp:198–201`）。您在槽里调 `nextPendingConnection()`，它就从队列头上取一个给您（`qtcpserver.cpp:544–556`）。

所以那个 socket 不是没人管的孩子，它的父对象是 QTcpServer，服务器销毁时它们是一起没的。真要留意的场景是长期运行的服务器：客户端来一个您接一个，断开的 socket 您不删，它们就全挂在服务器名下攒着了，跑上几天您的内存就见涨。您在 `disconnected` 的槽里补一句 `deleteLater()`，攒就攒不起来了：

```cpp
connect(server, &QTcpServer::newConnection, this, [=] {
    auto *client = server->nextPendingConnection();
    connect(client, &QTcpSocket::disconnected,
            client, &QObject::deleteLater);
    connect(client, &QTcpSocket::readyRead, this, [this, client] {
        client->write(client->readAll());  // 回声
    });
});
```

`listen()` 的返回值您要看一眼，端口被占了它就返回 false，`errorString()` 会告诉您为什么。`QHostAddress::Any` 监听的是所有网卡，您只想本机自用的话，写的就换成 `QHostAddress::LocalHost`。

## 跑一跑配套的工程

入门示例咱们跑的是一个回声演示，咱们在一个进程里起了服务端和客户端，客户端连上之后它发了三条消息，服务端也就一条条地给您原样发回，随后客户端主动地断开了，程序也就自己退出了：

```bash
cmake -S src/examples/beginner/04-qtnetwork/01-tcp-socket-beginner -B build/tcp-socket-beginner
cmake --build build/tcp-socket-beginner
./build/tcp-socket-beginner/tcp_socket_beginner
```

您跑出来的样子是这样的（临时端口号您机器上打出来是几就是几）：

```text
=== Qt TCP Socket Basic Example ===

[Server] Listening on port 12345 ...
[Client] Connecting to "127.0.0.1" : 12345 ...
[Client] Connected to server!
[Client] Sent: Hello from Qt TCP Client!
[Server] Client connected: "::ffff:127.0.0.1" : 45710 (total: 1 )
[Server] Received from "::ffff:127.0.0.1" : "Hello from Qt TCP Client!"
[Client] Server replied: "Hello from Qt TCP Client!"
[Client] Sent: "This is the second message."
[Server] Received from "::ffff:127.0.0.1" : "This is the second message."
[Client] Server replied: "This is the second message."
[Client] Sent: "Third message coming through."
[Server] Received from "::ffff:127.0.0.1" : "Third message coming through."
[Client] Server replied: "Third message coming through."

[Client] Disconnecting gracefully...
[Client] Disconnected from server.
[Server] Client error: QAbstractSocket::RemoteHostClosedError "The remote host closed the connection"
[Server] Client disconnected: "::ffff:127.0.0.1"

=== Summary ===
Server handled connections: 0 active
Demo finished.
```

有两处您看输出时可以对一对。对端断开的那一组里，`Client error` 排在了 `Client disconnected` 的前面，和前面讲过的顺序对上了。收尾的 `Server handled connections: 0 active` 看着奇怪，其实客户端断开时服务端已经把它从计数里挪走了，所以 3 秒后的汇总再查就是 0 了，连接它其实是接过的。

进阶示例演示的是长度前缀的帧和心跳定时，服务端把每个客户端都编上了号，收到的帧带着编号打出来，咱们看看它长什么样：

```bash
cmake -S src/examples/advanced/04-qtnetwork/01-tcp-advanced -B build/tcp-advanced
cmake --build build/tcp-advanced
./build/tcp-advanced/01-tcp-advanced
```

```text
TcpServer listening on port 12345
Demo client connected to server
Client 1 connected (::ffff:127.0.0.1:43610)
[Server] clientConnected(id=1)
Client sent: Hello from demo client!
[Server] frameReceived(id=1, payload="Hello from demo client!")
Client sent: Second message: 42
[Server] frameReceived(id=1, payload="Second message: 42")
Client sent: Final message: goodbye
[Server] frameReceived(id=1, payload="Final message: goodbye")
All demo messages sent, waiting for heartbeat...
```

有一处和代码里的注释对不上，您看 `waiting for heartbeat...` 之后就没有下文了，程序直接退了。发心跳的定时是 5 秒一跳（示例里 `tcp_server.h` 的 103 行），而演示收尾的退出定时器定的是 3 秒（`main.cpp` 的 85 行），所以退出跑在了头一次心跳的前面，心跳那一行咱们永远等不到。心跳的超时检测逻辑在 `tcp_server.cpp` 里是有的，您想亲眼看它跳，把退出那句话的延迟改到 6 秒以上再跑就行。示例咱们不替您改，改法您顺手就能做。

## 另见

- [速查：QTcpSocket](/cheatsheet/04-qtnetwork/01-tcp-socket)，连接、读写和服务端的速查卡。
- [手册：UDP 通信](/beginner/04-qtnetwork/02-udp-socket)，无连接的数据报怎么收发。
- [手册：HTTP 通信](/beginner/04-qtnetwork/03-network-access-manager)，请求网址用的 QNetworkAccessManager。
- [教程：TCP 字节流里的消息边界与半条记录](/gui/19-network-and-web/04-tcp-message-boundaries)，长度前缀和缓冲解析的完整写法。
- [教程：HTTPS 连接失败时，怎样向用户解释 TLS 证书错误](/gui/19-network-and-web/03-tls-certificate-errors)，TCP 之上套 TLS 之后的证书问题。
- [文档：QTcpSocket（Qt 6）](https://doc.qt.io/qt-6/qtcpsocket.html)，[QTcpServer](https://doc.qt.io/qt-6/qtcpserver.html)，[QAbstractSocket](https://doc.qt.io/qt-6/qabstractsocket.html)。
