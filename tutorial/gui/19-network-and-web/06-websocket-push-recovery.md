---
title: "WebSocket 的实时推送、连接恢复和消息补发"
description: "咱们在回环上让服务端掐断一次推送连接，用递增的序号、断线重连和 RESUME 补发把离线期间错过的消息原样补齐。"
current_status:
  title: 教材已成稿
  detail: 第 19 章 · 第 6 节
  variant: published
---

# WebSocket 的实时推送、连接恢复和消息补发

咱们做推送，真正要防的是断线。您正推着数据，Wi-Fi 抖了一下，服务端重启了一回，连接就没了，断线那段时间里产生的事件却不会消失，它们要么补给您，要么就丢了。这一篇咱们在回环上把整个剧本演了一遍，服务端按 100 毫秒一条的节奏推送递增序号的消息，推到一半它把连接掐断了，客户端等了 400 毫秒再重连，握上手就把自己的进度报上去，错过的消息按序补齐。您带着前几篇的跑法就够了，等您读完，序号从哪来、离线期间怎么处理、补发怎么对次序，您手里有一份自己跑出来的序列。

## 服务端的序号要一直走

服务端咱们用 `QWebSocketServer` 搭，它监听的是回环地址，咱们再配一个 100 毫秒的定时器推消息：

```cpp
auto* ws_server_ = new QWebSocketServer(QStringLiteral("net-lab"),
                                        QWebSocketServer::NonSecureMode, &app);
ws_server_->listen(QHostAddress::LocalHost);
QTimer pushTimer;
pushTimer.setInterval(100);
QObject::connect(&pushTimer, &QTimer::timeout, &app, [&]() {
    ++pushed;
    const QString message = QStringLiteral("tick:%1").arg(pushed);
    if (!conn) {
        qInfo() << "服务端照常生成" << message << "，只是没人在线";
        return;
    }
    conn->sendTextMessage(message);
});
```

这里咱们第一次用到 `QtWebSockets` 模块，CMake 的组件名是 `WebSockets`，本机 Qt 6.12.0 的 CMake 找得到组件。这段演示为了省篇幅平铺在 `main()` 里，`ws_server_`、`ws_` 沿用的是 net-lab 窗口类里的成员名，您搬进窗口时它们就归成员。授权是咱们在 doc.qt.io 的 Qt WebSockets 模块页上核对的，页面写的是商业许可之外，开源许可从 Qt 5.4 起给的是 LGPL 第 3 版或 GPL 第 2 版。序号 `pushed` 是整个方案的地基，咱们给它定下的原则是，序号跟的是事件流的位置，跟的不是连接。这一段断言的口径按 Qt 6.9.1 基线核对，代码在笔者的 Linux 机器上编译运行，输出是原样摘录的。

## 掐断来得没有预告

客户端这边用 `QWebSocket` 的 `open()` 连上去，收消息的槽咱们写得很朴素，收到 `tick:` 的消息就把序号记到 `lastSeq` 里：

```cpp
QObject::connect(&ws_, &QWebSocket::textMessageReceived, &ws_,
    [&](const QString& message) {
        if (message.startsWith(QStringLiteral("tick:")))
            lastSeq = message.mid(5).toInt();
    });
QObject::connect(&ws_, &QWebSocket::disconnected, &ws_, [&]() {
    QTimer::singleShot(400, &app, openSocket);   // 400 毫秒后重连
});
```

服务端的掐断动作咱们只写了三行，在咱们推完第 4 条之后执行：

```cpp
if (pushed == 4) {
    conn->deleteLater();
    conn = nullptr;
}
```

掐断前最后一条是不是送到了客户端，随 write 与 close 的时序浮动，咱们这边是 tick:4 送到了，您机器的输出以实际为准。

剧本是服务端推到第 4 条的时候把连接掐断，前一段的输出咱们贴在这，端口随机器而异：

```text
11 ms 服务端就绪，端口 46161
229 ms 服务端推送 tick:1
230 ms 客户端收到 tick:1
330 ms 服务端推送 tick:2
330 ms 客户端收到 tick:2
430 ms 服务端推送 tick:3
430 ms 客户端收到 tick:3
529 ms 服务端推送 tick:4
529 ms 服务端掐断连接
530 ms 客户端收到 tick:4
530 ms 客户端断开，最后收到的序号是 4 ，400 ms 后重连
```

咱们看断开的时刻，客户端的最后序号是 4，它是客户端唯一的财产，能不能补齐全看您有没有把这个数字留下来。咱们收到 `disconnected()` 信号的时候只有两件事要做，把 400 毫秒的重连定时排上，其余的什么都不动，留在 `lastSeq` 里的序号不用动。

## 离线期间序号照走

咱们接着看输出，连接断了的 400 毫秒里，事件源是没有停的：

```text
629 ms 服务端照常生成 tick:5 ，只是没人在线
729 ms 服务端照常生成 tick:6 ，只是没人在线
830 ms 服务端照常生成 tick:7 ，只是没人在线
930 ms 服务端照常生成 tick:8 ，只是没人在线
931 ms 服务端接受了重连
931 ms 客户端重连成功，上报 RESUME: 4
```

咱们要您留意的是序号没有停。`pushed` 的自增不挑连接在不在，消息生成出来要是没人在线的话，它就只是走过了这个序号，投递是不做的。序号要是跟着连接走的话，重连之后服务端从 1 重新数起了，客户端对不上数还以为自己收到了旧消息，两边就再也对不齐了。

## 握上手就把欠的报上来

客户端这边咱们多连一条 `connected()` 的槽，握上手就把进度报了上去：

```cpp
QObject::connect(&ws_, &QWebSocket::connected, &ws_, [&]() {
    if (lastSeq > 0)
        ws_.sendTextMessage(QStringLiteral("RESUME:%1").arg(lastSeq));
});
```

服务端收到 `RESUME:` 之后就把从它往后的序号按顺序补发了，交接的全程咱们都记录了下来：

```text
931 ms 服务端收到 RESUME: 4
931 ms 服务端补发 replay:5
931 ms 服务端补发 replay:6
931 ms 服务端补发 replay:7
931 ms 服务端补发 replay:8
931 ms 客户端收到 replay:5
931 ms 客户端收到 replay:6
931 ms 客户端收到 replay:7
931 ms 客户端收到 replay:8
1030 ms 服务端推送 tick:9
1030 ms 客户端收到 tick:9
```

咱们把交接的次序读一遍。重连成功之后客户端就把 RESUME:4 上报给了服务端，服务端把 5 到 8 以 `replay:` 的前缀一次补齐，之后 `tick:9` 恢复了正常推送的节奏。客户端收到 `replay:` 的时候也在推进自己的 `lastSeq`，补发跟新推送走的是同一个序号轴，两边对次序认的都是一个数，就乱不了。补发的载体咱们选了序号，按时间戳补的是另一条路，它适合按时间窗回放的流数据，离散的事件用序号是更省的，哪条消息对哪个序号咱们一查就清楚了。

有一个决策点咱们留给您。服务端的补发缓冲不能无限长，咱们这轮离线 400 毫秒只欠了 4 条，真实的客户端可能断线半小时，您要给补发缓冲设一个上限，超出的部分要么丢弃并在重连时告知，要么改成让客户端从历史接口拉。上限放哪一档的立场，您按自家事件的分量来定。

咱们这轮离线 400 毫秒，欠下的是 4 条消息，补发与续推在 931 毫秒那一拍里全部接完了，离线拖得越久的话，`replay:` 的那一段咱们要补的就越多。

## 官方文档参考

- [Qt 文档 · Qt WebSockets](https://doc.qt.io/qt-6/qtwebsockets-index.html)：模块入口与许可条款，开源许可的版本沿革写在这一页，笔者核对的是当前 6.12 系文档。
- [Qt 文档 · QWebSocket](https://doc.qt.io/qt-6/qwebsocket.html)：`open()`、`connected()`、`disconnected()` 与文本消息收发的语义说明。
