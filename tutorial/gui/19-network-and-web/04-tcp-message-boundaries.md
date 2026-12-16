---
title: "TCP 字节流里的消息边界与半条记录"
description: "咱们在回环上让服务端把三条记录拼成一次写入、把一条记录写成两截，用长度前缀和 QByteArray 缓冲把粘包与半条记录的边界亲手切出来。"
current_status:
  title: 教材已成稿
  detail: 第 19 章 · 第 4 节
  variant: published
---

# TCP 字节流里的消息边界与半条记录

咱们写三句 `write()` 就当对面会收到三条消息，收到的多半是别的东西。TCP 给您的是一条字节流，`readyRead()` 报到的是新的一块数据，消息边界得咱们自己放进字节流里去。回环上的实验咱们这就把最坏的情况都做了出来，一次写入里塞的是三条记录，另一条也写成了两截，您会亲眼看见边界怎么丢、怎么找。您带着前三篇的 net-lab 跑法就够了，这一篇只用 `QTcpServer` 与 `QTcpSocket` 的基础读写。等您读完，长度前缀的帧格式、解析循环和缓冲的维护，您手里就有一份自己跑通的输出。

## 一条记录的样子

边界是要咱们自己放进字节流里去的，最常见的放法是长度前缀，每条记录前面带一个说清自己长度的字段。咱们用的帧格式是四个字节的大端长度加载荷：

```cpp
static QByteArray record(const QByteArray& payload) {
    QByteArray frame;
    quint32 len = qToBigEndian<quint32>(payload.size());
    frame.append(reinterpret_cast<const char*>(&len), 4);
    frame.append(payload);
    return frame;
}
```

四字节大端是跟网络字节序对齐的，`qToBigEndian()` 替您转好了，哪天两端换成不同字序的机器，帧格式也不用在您手里动。咱们用到的两个转换函数都住在 `<QtEndian>` 头里，片段里咱们没把 include 贴进去，您建工程的时候把它带上。实验用的还是 `QtNetwork` 模块，本机 Qt 6.12.0 的 CMake 找得到组件，授权跟前三篇的口径是相同的，商业许可或者 LGPL 第 3 版与 GPL 第 2 版的开源许可，出处还是文末的 Qt Network 模块页。行为的口径咱们按 Qt 6.9.1 的文档核对，实验在笔者的 Linux 机器上编译运行，下面的输出是原样抄的。

## 三条拼成一次到

服务端的第一个剧本咱们来编排，给三条记录一次 `write()` 的机会：

```cpp
const QByteArray batch = record("alpha") + record("beta") + record("gamma");
conn->write(batch);
conn->flush();
```

客户端这边咱们给 `readyRead()` 接一个解析循环，攒字节用的容器是一个 `QByteArray`：

```cpp
buffer += client.readAll();
qInfo() << "readyRead 缓冲攒到" << buffer.size() << "字节";
for (;;) {
    if (buffer.size() < 4) return;                    // 长度字段都不够
    const quint32 len = qFromBigEndian<quint32>(buffer.constData());
    if (buffer.size() < 4 + int(len)) return;         // 半条记录，接着等
    const QByteArray payload = buffer.mid(4, int(len));
    buffer.remove(0, 4 + int(len));                   // 切走一条，缓冲前移
    qInfo() << "记录" << ++count << "长度" << len << "内容" << payload;
}
```

跑出来的输出咱们原样贴在下面，端口随机器而异：

```text
11 ms 服务端就绪，端口 45199
服务端一次写出 3 条记录，共 26 字节
162 ms readyRead 缓冲攒到 26 字节
163 ms 记录 1 长度 5 内容 alpha
163 ms 记录 2 长度 4 内容 beta
163 ms 记录 3 长度 5 内容 gamma
```

咱们对着输出讲。服务端一次写了 26 字节，`readyRead` 也只响了一次，三条记录挤在同一块数据里到了，这就是咱们说的粘包。解析循环倒是没慌，`for (;;)` 一圈一圈地转，转一圈就切走了一条，三条边界全切了出来。要是没有长度前缀的话，您对着的只是 26 个字节，哪四个字节属于哪条记录就没法说清了。循环里的两个 `return` 是它的守门员，字节不够的时候它退出去接着攒，咱们让 `readyRead` 爱来几次就来几次，收到的记录都是完整的。

## 半条记录等它到齐

第二个剧本咱们做得更狠一点，把一条记录写成了两截，中间隔的是 120 毫秒：

```cpp
const QByteArray frame = record("half-and-half");   // 长度 4 + 载荷 13 = 17 字节
conn->write(frame.left(8));                          // 4 字节长度 + 4 字节载荷
conn->flush();
QTimer::singleShot(120, conn, [conn, frame]() {
    conn->write(frame.mid(8));                       // 剩下的 9 字节
    conn->flush();
});
```

输出咱们原样贴在下面了：

```text
服务端写出前半截 8 字节
463 ms readyRead 缓冲攒到 8 字节
服务端写出后半截 9 字节
584 ms readyRead 缓冲攒到 17 字节
584 ms 记录 4 长度 13 内容 half-and-half
```

前 8 个字节到的时候，解析循环读出了长度 13，一算 `4 + 13` 大于手里的 8，`return` 退了出去，什么也没打印。剩下的 9 字节到了之后缓冲攒到 17，条件满足了，记录 4 一次完整地切了出来。记录 4 从到齐到交到您手里隔了 120 毫秒，可是它交给您的时候是完整的一条，帧格式加缓冲这两层把完整性守住了。真实的弱网里这个间隔可能是一秒甚至更久，处理方式是一样的，您等的只是一次更长的 `return`。

## 缓冲放哪里，谁替您攒

`QByteArray buffer` 这个成员是咱们自己的缓冲，它跟 Qt 内部的读缓冲不是一回事。QAbstractSocket 的文档页写的是没读完的数据会留在它的内部读缓冲里，新到的数据接着往里追加，所以您不读它也不会丢，可边界是帧格式决定的，Qt 不知道您的记录从哪开始，切分的工作只能由咱们自己的缓冲来做。循环里 `remove(0, 4 + len)` 是缓冲的前进动作，切走一条的同时，它就把头上的载荷挪走了，缓冲里剩下的永远是没处理完的尾巴。您要是怕对端灌爆内存，`setReadBufferSize()` 给内部缓冲设的上限就派上用场了，上限到了 Qt 会暂停从网络上读，这个口径咱们按文档核对，实验里咱们没有单独触发它。

## 分隔符是另一条路

长度前缀不是唯一的办法，行协议用的是分隔符，`canReadLine()` 配上 `readLine()` 就能按换行把记录切出来了。咱们的立场是这样，二进制的载荷选长度前缀，载荷里随便出现什么字节都不碍事，文本的行协议选分隔符，抓包的时候人眼就能读。两样都行的时候您挑顺手的那个就好，边界要放进字节流这件事本身才是这一篇要留下的东西。

您把剧本二的间隔改成 3 毫秒再跑，粘包和半条记录在几次 `readyRead` 里怎么分布就换了个样子，边界切出来的记录依然是完整的。

## 官方文档参考

- [Qt 文档 · QAbstractSocket](https://doc.qt.io/qt-6/qabstractsocket.html)：TCP 的流式语义、`readyRead()` 按块到达的说明与内部读缓冲的行为，笔者核对的是当前 6.12 系文档。
- [Qt 文档 · Qt Network](https://doc.qt.io/qt-6/qtnetwork-index.html)：模块许可与第三方组件的出处页。
