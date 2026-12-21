---
title: "QUdpSocket 速查"
description: "QUdpSocket 怎么绑定端口收数据报、怎么发单播和广播、怎么回发送方、怎么入组播组，笔者按用法逐个讲。"
classes:
  - QUdpSocket
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QUdpSocket 速查

QUdpSocket 是收发 UDP 数据报的类，您发一个数据报、收一个数据报，边界它替您保住了。笔者在本页按用法把它的 API 讲了一遍，背后的表现和会出的岔子都在手册页里，本页您只看怎么写。

## 创建并绑定端口

您创建一个套接字，把地址和端口绑上了，收数据的口子就开了。您要和别的程序共享同一个端口，就把 `QAbstractSocket::ShareAddress` 传了进去：

```cpp
#include <QUdpSocket>
#include <QHostAddress>

auto *udp = new QUdpSocket(this);
udp->bind(QHostAddress::AnyIPv4, 23456, QAbstractSocket::ShareAddress);
connect(udp, &QUdpSocket::readyRead, this, &Receiver::readPending);
```

绑定地址您给 `QHostAddress::AnyIPv4` 的话，收到的就只有 IPv4，给 `QHostAddress::Any` 是双栈的，IPv4 的包也进得来，只是发送方地址带了一个 `::ffff:` 的前缀。绑定成功了以后，数据报一到达您的端口，您就能从 `readyRead` 得到通知。

## 发送单播

发数据报您用的是 `writeDatagram()`，目标地址和端口写在了参数里，套接字是不用建立连接的，没绑过端口它自己也会给您补一次绑定：

```cpp
qint64 n = udp->writeDatagram("Hello", QHostAddress("192.168.1.20"), 23456);
if (n == -1)
    qDebug() << udp->errorString();
```

返回值是您交出去的字节数，返回了 -1 就是发送失败，发送成功不等于对方收到了。

## 收数据报

`readyRead` 响了以后您就进循环读，一次 `readDatagram()` 读走的是完整的一个数据报，发送方的地址和端口从后两个出参拿回来，您回复对方的时候用得上：

```cpp
while (udp->hasPendingDatagrams()) {
    QByteArray buf;
    buf.resize(int(udp->pendingDatagramSize()));
    QHostAddress from;
    quint16 port;
    udp->readDatagram(buf.data(), buf.size(), &from, &port);
    qDebug() << "Got" << buf << "from" << from << port;
}
```

您的缓冲区要是比数据报小，多出来的字节就被丢掉了，所以分配空间照 `pendingDatagramSize()` 来就行了。您嫌出参麻烦，就用 `receiveDatagram()` 的写法，它返回的 `QNetworkDatagram` 把数据和发送方信息都装好了。

## 广播

目标地址您写 `QHostAddress::Broadcast`，数据报就发给了整个子网，局域网里绑了同一个端口的程序都收得到。您机器上有几块活动的网卡，广播就各出了一份，同一台电脑自己也能收到自己的广播：

```cpp
udp->writeDatagram("DISCOVER", QHostAddress::Broadcast, 23456);
```

广播是出不了本子网的，设备发现的应答会重复，去重的键您要落在应答的内容上。

## 组播

只让订了阅的成员收到的发送是组播，绑定之后您调 `joinMulticastGroup()` 入组，离开的时候调 `leaveMulticastGroup()` 就行：

```cpp
udp->bind(QHostAddress::AnyIPv4, 23456);
udp->joinMulticastGroup(QHostAddress("239.255.0.1"));
udp->writeDatagram("hello group", QHostAddress("239.255.0.1"), 23456);
```

## 常用函数速览

| 函数 | 用途 |
| --- | --- |
| `bind(addr, port, mode)` | 绑定地址和端口，接收的第一步 |
| `writeDatagram(data, addr, port)` | 发一个数据报，返回字节数或 -1 |
| `readDatagram(buf, size, &from, &port)` | 读一个数据报，取回发送方地址和端口 |
| `receiveDatagram()` | 读一个数据报，返回装好信息的 QNetworkDatagram |
| `hasPendingDatagrams()` | 缓冲区里还有没有没读的 |
| `pendingDatagramSize()` | 头一个没读的数据报的字节数 |
| `joinMulticastGroup(group)` | 加入组播组 |

## 另见

- [手册：QUdpSocket](/beginner/04-qtnetwork/02-udp-socket)，数据报边界、广播的份数和发送方地址上的 ::ffff: 前缀。
- [文档：QUdpSocket（Qt 6）](https://doc.qt.io/qt-6/qudpsocket.html)，[QNetworkDatagram](https://doc.qt.io/qt-6/qnetworkdatagram.html)。
