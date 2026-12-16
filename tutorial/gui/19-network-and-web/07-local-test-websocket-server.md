---
title: "用 Qt WebSockets 写本地测试服务，模拟断线的另一端"
description: "咱们在 127.0.0.1 上起一个 QWebSocketServer，按脚本给客户端推消息、断开，客户端按 RESUME 协议把离线欠的序号补齐，把上一篇的恢复逻辑当场验证一遍。"
current_status:
  title: 示例有试跑记录
  detail: 第 19 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt WebSockets 写本地测试服务，模拟断线的另一端

咱们在《[WebSocket 的实时推送、连接恢复和消息补发](/gui/19-network-and-web/06-websocket-push-recovery)》这一篇里，已经把断线重连和 RESUME 补发的判断写进了客户端。这些判断的验证机会平时不在您手里，要看真实的服务端什么时候掉线，而服务端的故障从来不挑您在场的时候。咱们这次把“另一端”搬到自己的 127.0.0.1 上，用 `QWebSocketServer` 写一个听脚本安排的测试服务，您让它断它就断，您让它欠几条消息它就欠几条。这一篇读完了，您手里就多了一个双端住在同一个进程里的最小工程，还有一份按次序贴出来的运行日志，客户端的恢复逻辑就在日志里当面对质。

## 服务端为什么要听脚本

测试服务的价值全在可重复上。在真实的链路里，掉线的时机、掉线时推到第几条消息、掉线用的关闭码，这几样咱们一样也控制不了。测试服务把它们都变成脚本里的一行，同样的故障您想演几遍就演几遍。

`QWebSocketServer` 和客户端用的 `QWebSocket` 同属 Qt WebSockets 模块。这个模块的授权笔者在 Qt 文档的模块页上核对过，模块页给的选项是商业许可、LGPL-3.0 或 GPL-2.0，自 Qt 5.4 起就是这样的安排。您装包时还得按自己拿到的发行包再核对一遍授权，模块页写的只是文档当时的记载。

## 服务端开在回环上，端口让系统分配

服务端的监听只有三行要紧的。地址只给 `QHostAddress::LocalHost`，别的机器连不进咱们的服务，它只伺候咱们本机。端口给的是 0，让操作系统分一个空闲的出来，咱们从 `serverUrl()` 里把实际地址读出来打印，客户端接着这个地址连：

```cpp
ws_server_ = new QWebSocketServer(QStringLiteral("net-lab test server"),
                                  QWebSocketServer::NonSecureMode, this);
ws_server_->listen(QHostAddress::LocalHost, 0);
std::fprintf(stderr, "server listening on %s\n",
             ws_server_->serverUrl().toString().toUtf8().constData());
```

咱们在 net-lab 工程的 `NetLabWindow` 里加了成员 `ws_server_`，`startLocalServer()` 槽里放的就是这三行。客户端的 `ws_` 也住在同一个窗口对象里，所以网络这个环节不出咱们的本进程，日志和时间戳您都好对。

## 按脚本推一批，再按脚本断开

脚本咱们照第 6 篇的协议来演，消息格式跟那一篇的是一字不差的。服务端挂一个 100 毫秒的定时器推递增的 `tick:`，推到第 4 条就用指定的关闭码断开，之后的离线期间序号照常往前走，只是咱们不发。客户端在 `connected()` 里上报 `RESUME:` 加自己最后的序号，服务端按序把欠的以 `replay:` 补出去。会话的分支写在 `onServerNewConnection()` 里，咱们安排的是第一场演断线，第二场接 RESUME 的续传：

```cpp
void NetLabWindow::onServerNewConnection()
{
    QWebSocket *client = ws_server_->nextPendingConnection();
    server_conn_ = client;
    connect(client, &QWebSocket::textMessageReceived, this,
            [this, client](const QString &message) {
                if (message.startsWith(QStringLiteral("RESUME:"))) {
                    const int last = message.mid(7).toInt();
                    for (int seq = last + 1; seq <= pushed_; ++seq) {
                        const QString replay = QStringLiteral("replay:%1").arg(seq);
                        client->sendTextMessage(replay);
                    }
                }
            });
    connect(client, &QWebSocket::disconnected, this, [this, client] {
        if (server_conn_ == client)
            server_conn_ = nullptr;   // 断开就把投递口清掉，离线的 tick 走不投递分支
        client->deleteLater();
    });
}
```

推送与掐断的脚本咱们放在定时器里，咱们把日志也在这里一起打出来：

```cpp
connect(push_timer_, &QTimer::timeout, this, [this] {
    ++pushed_;
    const QString message = QStringLiteral("tick:%1").arg(pushed_);
    if (server_conn_) {
        server_conn_->sendTextMessage(message);
        if (pushed_ == 4) {
            server_conn_->close(QWebSocketProtocol::CloseCodeGoingAway,
                                QStringLiteral("scripted drop"));
        }
    } else {
        // 离线期间序号照走，投递不做
    }
});
```

断开用的是 `close()`，关闭码咱们挑的是 `QWebSocketProtocol::CloseCodeGoingAway`，它表达的意思是这头要走了，再带一句人类能读的理由。客户端那边断线时咱们读出关闭码和理由，400 毫秒之后的重连也是咱们安排的，重连握手一成就在 `connected()` 的槽里把 `RESUME:` 报上去。本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过，`QT_QPA_PLATFORM=offscreen`，日志是程序自己打印的，端口那一行随机器而异，咱们把它截到 script done 那一行为止：

```text
server listening on ws://127.0.0.1:46551
server: session opened
client: connected
server: pushed tick:1
client: received tick:1
server: pushed tick:2
client: received tick:2
server: pushed tick:3
client: received tick:3
server: pushed tick:4
server: scripted close
client: received tick:4
client: disconnected, close code 1001, reason scripted drop
server: generated tick:5 offline
server: generated tick:6 offline
server: generated tick:7 offline
server: generated tick:8 offline
server: session opened
client: connected
client: sending RESUME:4
server: received RESUME:4
server: replay replay:5
server: replay replay:6
server: replay replay:7
server: replay replay:8
client: received replay:5
client: received replay:6
client: received replay:7
client: received replay:8
server: pushed tick:9
client: received tick:9
server: pushed tick:10
client: received tick:10
script done
```

咱们把这段日志一行一行对下来。close code 1001 就是 GoingAway 的数值，它和那句 scripted drop 一起出现在客户端的 `onClientDisconnected()` 里，说明服务端主动关闭的时候，关闭码和理由原样送到了另一端。`status_label_` 的文本在这几个时机切换，连上的时候它是 connected，掉线的时候它换成 reconnecting in 400 ms，界面上用户看见的提示就是这么来的。

## RESUME 一报，欠的按序回来

重连成的是一条新会话，旧的连接已经没了。客户端握手一成把 `RESUME:4` 报了上去，服务端把 5 到 8 以 `replay:` 的前缀按序补出，日志里 replay 与收到的次序一一对应，之后 `tick:9` 恢复了正常推送的节奏。进度记在客户端的整型 `last_seq_` 里，不管来的是哪一种消息，您手里的这个数都往前走，两边认的是同一个序号轴，就乱不了。这个协议跟第 6 篇的客户端是一套，您拿那边的 `NetLabWindow` 成员往这边一对就对上了。

## 脚本盖不到的地方

咱们接着说这个服务演不出来的一类故障：对方进程被杀了、网线被拔了，TCP 链路就这样静默地死掉，两头的进程都收不到关闭帧。半开连接要您在桌面环境里用防火墙规则或者真实断网来核对，客户端对它得靠咱们写的心跳和超时，而心跳和超时的写法这一卷还没有专门讲，这一段要您自己补上。本篇的测试服务管的是另一件事，也就是另一端什么时候掉的、掉的时候说了什么、回来之后补了什么。

您接着给脚本加一场戏，收益是立等可取的：让第三条会话发到一半之后既不发消息也不断开，客户端就会面对一条安静的连接。那个现象该怎么提示用户，您写在 `status_label_` 上，再回头把第 6 篇的重连间隔拿出来对一遍。

> 配图待制作：咱们这场演出的 WebSocket 会话时序图，标出关闭码 1001、离线序号与 RESUME 补发（对照：客户端重连前后收到的 tick 与 replay 序列）

## 官方文档参考

- [Qt 文档 · Qt WebSockets](https://doc.qt.io/qt-6/qtwebsockets-index.html)：模块说明、CMake 接入方式与授权条款，笔者打开核对过。
