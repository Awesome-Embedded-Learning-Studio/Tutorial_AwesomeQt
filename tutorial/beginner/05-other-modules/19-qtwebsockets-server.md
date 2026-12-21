---
title: "QWebSocketServer：握手、连接管理和广播"
description: "newConnection 发出时握手处于哪个阶段，nextPendingConnection 给您的对象归谁删，心跳用 ping() 怎么做，广播怎么发，WSS 和压缩扩展的现状。行为对照 Qt 6.9.1 源码。"
classes:
  - QWebSocketServer
  - QWebSocket
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QWebSocketServer：握手、连接管理和广播

QWebSocketServer 管的是服务端的 WebSocket 接入，它替您监听端口，把每个客户端的握手做完，握好的连接交给 QWebSocket 代表，收发消息的活儿都在连接对象身上。咱们要的是一问一答的 HTTP 接口，其实 QHttpServer 更合适，而要自己摆弄 TCP 流的话，QTcpServer 在更下面的一层等着。这本手册的 [QHttpServer](/beginner/05-other-modules/18-qthttpserver) 一页写了它的分工。

搭一个最小的服务端，您只要构造、listen、接信号三步：

```cpp
#include <QWebSocketServer>
#include <QWebSocket>

QWebSocketServer server(QStringLiteral("ChatServer"),
                        QWebSocketServer::NonSecureMode);
if (!server.listen(QHostAddress::Any, 12345)) {
    qCritical() << server.errorString();
    return -1;
}
QObject::connect(&server, &QWebSocketServer::newConnection,
                 this, &ChatServer::onNewConnection);
```

## newConnection 发出来的时候，握手已经结束了

您在 newConnection 的槽里调 `nextPendingConnection()`，拿到的连接已经能直接收发文本，不用再做任何握手的动作。握手和发信号在源码里是排在一起的：客户端的 HTTP 升级请求到了之后，服务端回写 101 的应答，`upgradeFrom()` 把 TCP 连接升成了 QWebSocket，`addPendingConnection()` 把它入了队，然后它才把 newConnection 发出来了（`qwebsocketserver_p.cpp:511–518`）。所以这个信号的意思是，有一条能用的连接到了，等着握手的客户端并不触发它。

握手请求也不是一次一定到的。源码的注释里记着，其实 Chrome 会把请求头拆成两包送，readyRead 于是响了两次，Safari 一次就全到了，而 Firefox 更是压根不触发（`qwebsocketserver_p.cpp:440–446`）。所以咱们写服务端的时候不按包等，它等的是头里出现空行 `\r\n\r\n`，见到了才认为头收全了（`qwebsocketserver_p.cpp:448–453`）。头本身的长度也有上限，定的是一行 8KB、至多一百行（`qwebsocket_p.h:82–83`），超了的连接就被断开。

等着握手的连接也有个队列的上限。待握手的数目到了 `maxPendingConnections()` 的时候，新到的连接就被关掉，不进入握手了（`qwebsocketserver_p.cpp:473–477`）。握手的耐心默认是十秒（`qwebsocketserver_p.cpp:37`），对端拖着不完成的话，被关掉的也是它，您想改就用 `setHandshakeTimeout()`。

## nextPendingConnection 给您的对象，得您来删

文档里写的是，QWebSocketServer 不接管 `nextPendingConnection()` 返回的对象，您不删它，内存就漏了（`qwebsocketserver.cpp:373–377`）。删的时机源码里的示例注释也给了，所以删法是把它挂到 disconnected 信号上调 `deleteLater()`（`qwebsocketserver.cpp:81`），销毁的事就落回了事件循环的手里。断开的事件处理完以前，队列里可能还留着没办完的事，`deleteLater()` 让销毁挑了个安全的时机。

```cpp
QObject::connect(&server, &QWebSocketServer::newConnection, this, [=] {
    auto *client = server.nextPendingConnection();
    clients.append(client);
    connect(client, &QWebSocket::disconnected, client, [this, client] {
        clients.removeOne(client);
        client->deleteLater();
    });
});
```

clients 容器和 server 的寿命要一样长，您得把两个摆在同一个作用域里。lambda 按引用捕获它的话，server 还在收连接而容器没了，槽一进来拿到的就是悬空引用。两个都放 main 的栈上，或者都做成类的成员，您就不会碰上。

## 出错和断开，各自有信号来报

socket 层出了问题的话，QWebSocket 的 errorOccurred 就会响，参数里带的是错误码（`qwebsocket.h:134`）。连接走到头了，咱们就会收到 disconnected（`qwebsocket.h:118`），正常关闭和异常断开走的都是它，所以清理代码挂在它上面就够了，咱们一路只写一处。

主动关一条连接用的是 `close()`，它走的是带 Close 帧的礼貌关法。reason 的长度是有限的，限制的来历在控制帧上，它的身子连头带尾只有 125 字节，closeCode 占掉了两个，reason 就至多剩 123 字节了，超了会被截断（`qwebsocket.cpp:436–441`）。断开的原因想写长一点的话，咱们就得放到普通消息里自己传。

## 心跳用 ping() 做，对端来 ping 您不用管

您想探测一条连接还活着的话，调一次 `ping()` 就有一个 ping 帧发出去了（`qwebsocket.h:111`）。对端回了 pong 之后，QWebSocket 的 pong 信号就来了，参数里带着从发 ping 到收 pong 的毫秒数和回传的 payload（`qwebsocket_p.cpp:1350–1356`，声明的位置在 `qwebsocket.h:135`），咱们拿它当往返延时的粗测量是够用的。

反过来的一侧您也不用操心，客户端发来的 ping 帧您一行代码都不用写。收到 ping 的处理是自动回一个 pong 帧出去（`qwebsocket_p.cpp:1329–1346`），这件事在协议层就办完了，应用层只有发 ping 的人才收得到 pong 信号。

## 广播就是遍历列表逐个发

QWebSocketServer 没有内置的广播，咱们得自己拿着连接列表发。`sendTextMessage()` 收的是 QString，返回实际发出的字节数（`qwebsocket.cpp:415–421`），`sendBinaryMessage()` 收的是 QByteArray，返回值的意思也是一样的（`qwebsocket.cpp:427–432`）。发之前用 `isValid()` 挑一下还活着的连接（`qwebsocket.cpp:878`），断开信号清列表之前的那一小段窗口里，列表里可能躺着已经断了的连接：

```cpp
void ChatServer::broadcast(const QString &message)
{
    for (auto *client : std::as_const(clients)) {
        if (client->isValid()) {
            client->sendTextMessage(message);
        }
    }
}
```

## WSS 换个构造参数，压缩扩展还没有

浏览器页面跑在 HTTPS 上的时候，ws:// 的连接会被当成混合内容拒掉，所以服务端要换成 wss。做法是把构造的第二个参数换成 `SecureMode`，您用 `setSslConfiguration()` 就把证书和私钥的事办了（`qwebsocketserver.cpp:449`），TLS 的活它在每条连接的握手上自动做。握手失败的信息从 sslErrors 信号出来（`qwebsocketserver.cpp:146`）。

压缩扩展 permessage-deflate 您别指望，类的文档里写的是，WebSocket 的扩展它一个都不支持（`qwebsocketserver.cpp:32`）。消息体大又想省流量的话，咱们在应用层自己压一道再发二进制帧，是现在唯一的路。

## 另见

- [速查：QWebSocketServer](/cheatsheet/05-other-modules/19-qtwebsockets-server)，创建、收发、心跳和关闭的速查卡。
- [手册：QHttpServer](/beginner/05-other-modules/18-qthttpserver)，一问一答的 HTTP 接口怎么搭。
- [教程：用 Qt WebSockets 写本地测试服务，模拟断线的另一端](/gui/19-network-and-web/07-local-test-websocket-server)，拿 QWebSocket 当测试客户端。
- [教程：WebSocket 的实时推送、连接恢复和消息补发](/gui/19-network-and-web/06-websocket-push-recovery)，断线期间的消息怎么补。
- [文档：QWebSocketServer（Qt 6）](https://doc.qt.io/qt-6/qwebsocketserver.html)，[QWebSocket（Qt 6）](https://doc.qt.io/qt-6/qwebsocket.html)。
