---
title: "用 UDP 发现局域网设备，处理丢失和重复的应答"
description: "咱们在回环上做一轮设备发现，让应答丢一次、重两次，用超时重发和按设备名去重把发现序列跑出来。"
current_status:
  title: 教材已成稿
  detail: 第 19 章 · 第 5 节
  variant: published
---

# 用 UDP 发现局域网设备，处理丢失和重复的应答

局域网里有哪些设备在等您连，这个问题咱们手上没有登记表可查，大家都在用一个 UDP 广播问一圈。UDP 是不保送达的协议，您问出去的一声可能有去无回，回来的应答也可能来了两份，所以咱们的发现逻辑要备好超时重发、去重和限额等待三件工具。回环上的实验咱们把丢与重都做出来给您看，您带着前几篇的跑法就够了，用到的只有 `QUdpSocket` 的收发。等您读完，发现序列长什么样、去重按什么键、真实局域网上还要改哪几处，您都有一份自己验证过的底。

## 设备端只管回话

设备端的活很轻，咱们把它绑在一个系统分配的端口上，收到 `DISCOVER` 的时候就回一句 `DEVICE:设备名`：

```cpp
device.bind(QHostAddress::LocalHost);            // 端口给 0，系统分配
QObject::connect(&device, &QUdpSocket::readyRead, &device, [&]() {
    while (device.hasPendingDatagrams()) {
        QByteArray datagram;
        datagram.resize(int(device.pendingDatagramSize()));
        QHostAddress sender; quint16 senderPort;
        device.readDatagram(datagram.data(), datagram.size(),
                            &sender, &senderPort);
        device.writeDatagram("DEVICE:dev-1", sender, senderPort);
    }
});
```

读报文的时候 `readDatagram()` 把发送方的地址和端口一并交给您，应答的地址就是它带来的那个，发起端是不用提前知道设备在哪的，应答的地址就由报文带了过来。QUdpSocket 的文档页有一条要您留意的注记，`readyRead` 响的时候要当场把报文读完，不然下一个报文到来的时候，这个信号就不会再响了，所以咱们把读取放进了 `while (hasPendingDatagrams())` 里，注记的原文笔者在文档页核对过。实验用的还是 `QtNetwork` 模块，本机 Qt 6.12.0 的 CMake 找得到组件，授权还是商业许可或者 LGPL 第 3 版与 GPL 第 2 版的两条路，出处是文末的 Qt Network 模块页。文档口径取的是 Qt 6.9.1 基线下的 QUdpSocket 行为，页面笔者打开核对过，代码在笔者的 Linux 机器上编译运行，输出是照录的。

## 问出去就当它可能到不了

发起端的骨架是一个重发定时器，咱们让它每 300 毫秒问一轮：

```cpp
QTimer resendTimer;
resendTimer.setInterval(300);
QObject::connect(&resendTimer, &QTimer::timeout, &client, [&]() {
    client.writeDatagram("DISCOVER", QHostAddress::LocalHost, devicePort);
});
```

设备端的剧本咱们排的是第一问丢了应答，第二问的应答是两份，输出就贴在下面了，端口随机器而异：

```text
332 ms 发起端广播询问 DISCOVER
333 ms 设备收到第 1 次询问
333 ms 设备把这次应答弄丢了
641 ms 发起端广播询问 DISCOVER
642 ms 设备收到第 2 次询问
642 ms 设备回了两次应答
642 ms 发起端发现了 dev-1 在 127.0.0.1 : 44698
642 ms 发起端收到重复的 dev-1 ，丢弃
941 ms 发起端广播询问 DISCOVER
942 ms 设备收到第 3 次询问
942 ms 设备回了应答
942 ms 发起端收到重复的 dev-1 ，丢弃
发现结束，名单里 1 台设备
```

咱们把上面的序列读给您听。第一问设备明明收到了，应答却按剧本丢了，您在那头连“失败”两个字都等不到的，UDP 的脾气就是这样的，丢和没丢它都不告诉您。300 毫秒的定时器到点了，第二问发出去了，这一回应答来了，而且一来就是两份，第三问又补了一份。发现照样完成了，变的不是网络，靠的是咱们多问的几次。重发间隔咱们设的是 300 毫秒，您按设备应答的耗时调它就好，间隔太密的话低功耗设备会一直被打扰，间隔太疏的话用户就站在界面上干等。

## 重复的应答怎么处置

去重咱们按设备名做，装名单的容器是一个 `QSet<QString>`：

```cpp
if (known.contains(name)) {
    qInfo() << "发起端收到重复的" << name << "，丢弃";
} else {
    known.insert(name);
    qInfo() << "发起端发现了" << name << "在" << sender.toString() << ":" << senderPort;
}
```

输出里两份重复的应答都标了“丢弃”，名单里记下的只有一台。键咱们选的是设备名，地址会随网络配置变，设备在出厂时定下的名字才是它的身份，您选键的时候按这个道理套自己的业务。名单什么时候封口也是一个决策点，咱们定的是固定等待时间到点就停，另一个做法改成了“连续两轮没有新设备就收工”，网络安静的机房里它收得更快。

## 真实局域网上还要改哪几处

回环实验里咱们发的是发往 `127.0.0.1` 指定端口的单播，真实的发现要把目标换成 `QHostAddress::Broadcast`，设备端的 `bind()` 也要绑上固定的约定端口，这样全网段的设备才收得到您那一声。这几处改动的行为笔者没有在真实局域网里实测过，写法依据是 QUdpSocket 文档页对广播与组播的说明，您上手的时候拿两台机器验证。等待的时长也要放大，跨网段的应答慢得多，300 毫秒的时间在局域网里可能只够问两轮。组播的开销比广播更省，它的好处是不支持发现的主机根本收不到包，代价在组地址和 TTL 的约定上。

您把设备端的剧本改回去，让每一问都得到一份正常的应答，把重发的间隔改成 3 秒，看看您界面上“正在搜索”的状态要陪用户等多久。

## 官方文档参考

- [Qt 文档 · QUdpSocket](https://doc.qt.io/qt-6/qudpsocket.html)：报文收发、发送方地址的取得与 `readyRead` 注记，笔者核对的是当前 6.12 系文档。
- [Qt 文档 · Qt Network](https://doc.qt.io/qt-6/qtnetwork-index.html)：模块许可与第三方组件的出处页。
