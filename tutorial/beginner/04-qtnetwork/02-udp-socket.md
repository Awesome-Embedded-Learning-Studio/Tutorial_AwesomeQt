---
title: "QUdpSocket：数据报边界、广播和发送方的地址"
description: "一次 writeDatagram 对一次 readDatagram 的边界是谁保的，readyRead 响一次为什么缓冲区里可能压着好几个数据报，没绑过端口怎么也能发，bind 的共享模式，广播出去的份数，发送方地址上的 ::ffff: 前缀。行为对照 Qt 6.9.1 源码。"
classes:
  - QUdpSocket
  - QAbstractSocket
  - QNetworkDatagram
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QUdpSocket：数据报边界、广播和发送方的地址

QUdpSocket 管的是 UDP 数据报的收发，您发过去一个数据报，对方收到的就是您发的那个，边界由它替您保住了。字节流式的可靠传输归 QTcpSocket 管，连接的建立、缓冲和断线写在 [QTcpSocket：连接、缓冲和断线](/beginner/04-qtnetwork/01-tcp-socket) 一页里，本页咱们只碰数据报。

创建它您只要一个对象加一次绑定，收发的口子就都开了：

```cpp
#include <QUdpSocket>
#include <QHostAddress>

auto *udp = new QUdpSocket(this);
udp->bind(QHostAddress::AnyIPv4, 23456, QAbstractSocket::ShareAddress);
connect(udp, &QUdpSocket::readyRead, this, &Receiver::readPending);
```

## 三个数据报过去，回来还是三个

UDP 的数据报是有边界的，您调一次 `writeDatagram()`，对方调一次 `readDatagram()` 收到的就是您发的那一块，发的和收的正好一样。这一点写在了 `writeDatagram()` 的文档注释里，数据报总是整块写出去的（`qudpsocket.cpp:289–291`）。但是 TCP 那边没有这层保证，您写两笔的数据，对方可能一笔就全读到了，分帧的活得您自己动手。

配套工程里发送端连发了三个数据报，咱们实测收到的就是三条：

```text
[Sender] Sent 3 separate datagrams.
[Receiver] Got 10 bytes from "::ffff:127.0.0.1" : 42033 -> "Message #1"
[Receiver] Got 10 bytes from "::ffff:127.0.0.1" : 42033 -> "Message #2"
[Receiver] Got 10 bytes from "::ffff:127.0.0.1" : 42033 -> "Message #3"
```

端口号和地址在您机器上打出来是几就是几，三行各自独立才是您要看的地方。所以切分消息的逻辑在 UDP 上是不用写的，`readDatagram()` 返回的 `QByteArray` 就是一条完整的消息。

## readyRead 响一次，缓冲区里可能压着几个数据报

您绑定端口之后，内核收到的每个数据报都排进了 QUdpSocket 的缓冲区，`readyRead` 通知您有货了。信号响的时候缓冲区里可能不止一个数据报，事件循环来得晚了一步，几个就压在一起了，所以您要循环着读，读到没有了才收手：

```cpp
void Receiver::readPending() {
    while (udp->hasPendingDatagrams()) {
        QByteArray buf;
        buf.resize(int(udp->pendingDatagramSize()));
        QHostAddress from;
        quint16 port;
        udp->readDatagram(buf.data(), buf.size(), &from, &port);
        qDebug() << "Got" << buf << "from" << from << port;
    }
}
```

`hasPendingDatagrams()` 查的是缓冲区里还有没有没读的（`qudpsocket.cpp:266–269`），`pendingDatagramSize()` 返回的是头一个没读的数据报的字节数（`qudpsocket.cpp:278–281`）。您传给 `readDatagram()` 的空间要是比数据报小，多出来的部分就被丢掉了（`qudpsocket.cpp:452–456`），剩下的字节您就再拿不回来了。

您想省事，走 `receiveDatagram()` 的路子更省，它返回一个装好了的 `QNetworkDatagram`，数据、发送方地址、端口和到达的网卡都在里面（`qudpsocket.cpp:415–439`），出参就不用您自己传了。

## 没绑过端口也能发，writeDatagram 自己会绑

您的发送端要是从来没调过 `bind()`，`writeDatagram()` 也不会给您报错，它发现套接字还处于未连接的状态，就自己补一次无参数的 `bind()`（`qudpsocket.cpp:313–316`），端口就让系统随便挑了。所以纯发送的程序一行绑定都不用写。

返回值您要看清楚，它返回的是交给了套接字引擎的字节数，发送成功不等于对方收到了，UDP 是没有回执的。发送顺利的时候它还发出 `bytesWritten` 信号（`qudpsocket.cpp:319–324`），这个信号到了也只是本机这边把活干完了。您要确认对方收到了，就得在应用层做自己的应答，教材的 [用 UDP 发现局域网设备，处理丢失和重复的应答](/gui/19-network-and-web/05-udp-device-discovery) 走的就是超时重发加去重的路子。

## 两个程序绑同一个端口，bind 的共享模式

您在同一台电脑上调试的时候，开了两个实例都想绑 23456，头一个绑上了，第二个的 `bind()` 直接返回了失败。默认的绑定模式是独占的，您想共享就把 `QAbstractSocket::ShareAddress` 传进去。这个标志在 Unix 上落到的是 `SO_REUSEADDR` 选项，`bind()` 的实现里写了，带上了 `ShareAddress` 或者 `ReuseAddressHint` 就把 `AddressReusable` 置成一（`qabstractsocket.cpp:1520–1524`）。

两个提示的语义是不一样的，文档注释里写得分明（`qabstractsocket.cpp:385–414`）：`ShareAddress` 允许别的服务绑到同一个地址上，Unix 上它等价于独占加重用的组合，而 Windows 上 `ReuseAddressHint` 才等价于 `ShareAddress`。您写跨平台程序的时候照 `ShareAddress` 用就够了，它在两边都把路让开了。

绑定完成之后还有一处是 UDP 特有的，您看不到显式的开关，套接字一绑上了，读通知就打开了（`qabstractsocket.cpp:1553–1554`），`readyRead` 的信号从这里开始才有得发。

## 广播不用您开 SO_BROADCAST，几块网卡就出几份

在 Qt 上手动开 `SO_BROADCAST` 的步骤是替您做掉的，UDP 套接字初始化的时候就设了这个选项（`qnativesocketengine.cpp:430–437`），您只管把目标地址写成 `QHostAddress::Broadcast`。

广播的目标是整个子网，您机器上有几块在活动的网卡，数据报就从几块网卡各出了一份。配套工程里发送端广播了一句 `DISCOVER`，咱们实测收到了两份，一份的来源是 `::ffff:192.168.255.10`，另一份的来源是 `::ffff:10.43.12.142`，两边都是本机的地址：

```text
[Sender] Broadcast 8 bytes on port 23456 -> "DISCOVER"
[Receiver] Got 8 bytes from "::ffff:192.168.255.10" : 42033 -> "DISCOVER"
[Receiver] Replied with: "HERE:...:10.43.12.142"
[Sender] Reply from "::ffff:192.168.255.10" : "HERE:...:10.43.12.142"
```

所以做设备发现的时候，同一个设备响应两回是您会碰到的正常现象，去重的键要落在内容上，落在来源地址上是要重复的。路由器是不转发广播的，这个范围就出不了本子网，您要跨子网就得走下一节的组播。

## 发送方的地址带着 ::ffff: 前缀

您绑的是 `QHostAddress::Any` 的话，读出来的发送方地址多半是 `::ffff:127.0.0.1` 这样的，前缀看着是挺扎眼的。它的来历是双栈套接字，`Any` 绑出来的是 IPv6 套接字，`IPV6_V6ONLY` 被清掉了（`qnativesocketengine_unix.cpp:1172–1185`），IPv4 的包就顺着 IPv6 的管道进来，地址被表示成了 IPv4 映射的 IPv6 形式。

数据本身是没有损失的，`QHostAddress` 的比较和连接是正常的，您只是打印的时候看到一串多余的字。不想要这个前缀的话，您把绑定地址换成 `QHostAddress::AnyIPv4`，套接字就是纯 IPv4 的了，代价是 IPv6 的对端连不进来。

## 数据报发多大才稳

IPv4 协议给 UDP 数据报的上限是 65507 字节，不过 Qt 的文档注释写得保守，套接字引擎实际给的上限跟平台有关，低的时候 8192 字节就到顶了（`qudpsocket.cpp:289–291`）。超过链路 MTU 的数据报会被 IP 层拆成几片走，任何一片丢了，整个数据报就没了，重传的活它也不管，所以文档注释里劝的是 512 字节以内（`qudpsocket.cpp:294–296`）。您的消息要是有可能超过 MTU，您要么把单条消息切小，要么在应用层自己做分片和重组，IP 层的拼装在弱网里是靠不住的。

## 广播之外，组播要您自己入组

广播的包全子网都收得到，您只想让订了阅的成员收到的话，用的是组播。`joinMulticastGroup()` 把您的套接字加进一个组播组（`qudpsocket.cpp:158–178`），之后发往那个组地址的数据报就只有组员收到了，离开的时候调 `leaveMulticastGroup()`。入组的时机要在绑定之后，没绑过的套接字去调它，返回的就是失败。

## 跑一跑配套的工程

入门示例是一个单进程的小剧场，咱们在同一个进程里放了一个接收端和一个发送端，发送端依次发的是一次单播、一次广播和三个连续的数据报，接收端把收到的都打出来：

```bash
cmake -S src/examples/beginner/04-qtnetwork/02-udp-socket-beginner -B build/02-udp-socket-beginner
cmake --build build/02-udp-socket-beginner
./build/02-udp-socket-beginner/udp_socket_beginner
```

您看到的输出按时间分四段：头一段是接收端报告自己的监听，第二段是单播的一来一回，第三段出的是广播，接收端收到的来源地址是您机器的局域网地址，您有几块网卡就有几份广播，设备发现的重复应答在这里就能看到。末段是连发的三个数据报各到各的，最后程序自己退出了。

有一处示例代码和实际是对不上的，值得您留意：工程头部注释写着要演示 UDP 的丢包和无序，实际跑下来是看不到的，回环和本机广播是不丢包的，程序跑完四秒钟就自己退出了。您要复现丢包和重复，就去教材的发现实验里做，超时重发和去重的做法在那边是全的。

## 另见

- [速查：QUdpSocket](/cheatsheet/04-qtnetwork/02-udp-socket)，绑定、收发、广播和组播的速查卡。
- [手册：QTcpSocket：连接、缓冲和断线](/beginner/04-qtnetwork/01-tcp-socket)，字节流那一侧的连接与缓冲。
- [手册：HTTP 通信](/beginner/04-qtnetwork/03-network-access-manager)，走 HTTP 的请求用什么管。
- [教程：用 UDP 发现局域网设备，处理丢失和重复的应答](/gui/19-network-and-web/05-udp-device-discovery)，超时重发、去重和限额等待的完整实验。
- [教程：TCP 字节流里的消息边界与半条记录](/gui/19-network-and-web/04-tcp-message-boundaries)，字节流没有边界时要怎么分帧。
- [文档：QUdpSocket（Qt 6）](https://doc.qt.io/qt-6/qudpsocket.html)，[QAbstractSocket](https://doc.qt.io/qt-6/qabstractsocket.html)，[QNetworkDatagram](https://doc.qt.io/qt-6/qnetworkdatagram.html)，[QHostAddress](https://doc.qt.io/qt-6/qhostaddress.html)。
