---
title: "QTcpSocket 速查"
description: "QTcpSocket 和 QTcpServer 怎么创建、怎么连接、怎么收发、怎么断开重连，笔者按用法逐个讲。"
classes:
  - QTcpSocket
  - QTcpServer
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTcpSocket 速查

QTcpSocket 给您的是一条连到服务器的 TCP 字节流，收发的常用函数就那么几个，笔者在本页按用法把它们讲一遍。它们的行为为什么会这样，笔者都写在手册页里了，本页您只看怎么用。

## 创建一个客户端 socket

创建的时候把父对象一起传进去，socket 的释放就跟着父对象走，您不用管它：

```cpp
#include <QTcpSocket>

auto *socket = new QTcpSocket(this);
socket->setSocketOption(QAbstractSocket::KeepAliveOption, 1);
```

`setSocketOption` 是您可选的一步，`KeepAliveOption` 您把它打开，底层连接闲置太久就会被系统替您探一探，死连接也就早点暴露出来了。

## 连接服务器：connectToHost

您把地址和端口交给 `connectToHost()`，它就把连接发起了：

```cpp
socket->connectToHost(QHostAddress::LocalHost, 12345);
connect(socket, &QTcpSocket::connected, this, &ChatWindow::onConnected);
connect(socket, &QAbstractSocket::errorOccurred,
        this, &ChatWindow::onSocketError);
```

地址您可以写成 `QHostAddress("127.0.0.1")` 这样的带地址的写法，也可以不过地址这一步的，给个字符串主机名让它替您查域名。连接是异步的，发起之后函数就马上返回了，成功了发 `connected`，失败了发 `errorOccurred`，您就在 `connected` 和 `errorOccurred` 里接着往下走的。

## 收数据：readyRead 和 readAll

有新数据从网络到了，socket 给您发 `readyRead`，您在槽里把缓冲里的字节取出来：

```cpp
connect(socket, &QTcpSocket::readyRead, this, [=] {
    QByteArray data = socket->readAll();
    qDebug() << "收到:" << data;
});
```

`readAll()` 把接收缓冲里现有的字节一次取空给您，`read(size)` 则是您要多少取多少。读到的字节顺序和发端写出的顺序是一致的，但是消息的边界 Qt 是不给的，您要按消息解析就得自己定帧格式。

## 发数据：write 和 flush

您把要发的字节交给 `write()`，它收下就返回了：

```cpp
socket->write("hello\n");
socket->flush();
```

`write()` 接受 `QByteArray` 或者 `const char*` 的字节串，返回的是它收下的字节数。字节是进了发送缓冲再走上网络的，您想催一把就调 `flush()`，不调的话事件循环转着也能发出去。

## 断开与重连：disconnectFromHost 和 abort

您想正常挂断就调 `disconnectFromHost()`，缓冲里没发完的字节它替您发完才断，断开时给您发 `disconnected`：

```cpp
socket->disconnectFromHost();
connect(socket, &QTcpSocket::disconnected,
        socket, &QObject::deleteLater);
```

您要立刻掐断、连缓冲都不等的话，用的就是 `abort()`，它马上把状态给您拉回未连接。断开之后的 socket 您直接再 `connectToHost()` 就能重连，不用重新去 new 一个的，拿 `QTimer::singleShot()` 延迟几秒再连是常见的写法。

## 服务端：QTcpServer

服务端您用 QTcpServer 监听端口，新连接进来它给您发 `newConnection`，您用 `nextPendingConnection()` 把对应的 socket 取出来：

```cpp
#include <QTcpServer>

auto *server = new QTcpServer(this);
connect(server, &QTcpServer::newConnection, this, [=] {
    QTcpSocket *client = server->nextPendingConnection();
    connect(client, &QTcpSocket::disconnected,
            client, &QObject::deleteLater);
    clients.append(client);
});
server->listen(QHostAddress::Any, 12345);
```

`listen()` 的第一个参数是监听地址，`QHostAddress::Any` 帮您听所有网卡，`QHostAddress::LocalHost` 就只听您本机的回环。端口被占了它返回 false，您用 `errorString()` 看原因。

## 常用信号和状态速览

| 名字 | 何时出现 | 您拿它做什么 |
| --- | --- | --- |
| `connected()` | 连接建立完成 | 开始收发、隐藏“连接中”的提示 |
| `readyRead()` | 新数据到了接收缓冲 | 读出字节、解析消息 |
| `bytesWritten(qint64)` | 一批字节真正发上网络 | 统计发送进度 |
| `disconnected()` | 连接断开了 | 清理 socket、安排重连 |
| `errorOccurred(SocketError)` | 出了错，包括对端正常关闭 | 提示用户、区分断开原因 |
| `stateChanged(SocketState)` | 连接状态变了 | 调试时打日志 |

状态您用 `state()` 随时读，`UnconnectedState`、`ConnectingState`、`ConnectedState` 是您最常见的三个。错误码和错误文字您用 `error()` 和 `errorString()` 读。

## 另见

- [手册：QTcpSocket](/beginner/04-qtnetwork/01-tcp-socket)，connectToHost 的时序、write 和 readyRead 的缓冲行为、断开时信号谁早谁晚。
- [手册：UDP 通信](/beginner/04-qtnetwork/02-udp-socket)，无连接的数据报怎么收发。
- [文档：QTcpSocket（Qt 6）](https://doc.qt.io/qt-6/qtcpsocket.html)，[QTcpServer](https://doc.qt.io/qt-6/qtcpserver.html)，[QAbstractSocket](https://doc.qt.io/qt-6/qabstractsocket.html)。
