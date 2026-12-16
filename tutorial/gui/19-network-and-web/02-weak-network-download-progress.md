---
title: "弱网下的下载进度、超时与重复提交"
description: "咱们把回环上的测试对端改出慢送、停送、断线三种剧本，用亲手跑出的输出看清 downloadProgress 的节流、传输超时的空闲计时，以及防重复提交的两道闸。"
current_status:
  title: 示例有试跑记录
  detail: 第 19 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 弱网下的下载进度、超时与重复提交

您没法指望网络永远痛快，真实用户的手机会在隧道里，Wi-Fi 会卡在 70 毫秒一段的转发上。上一篇咱们看清了一次请求的寿命，接下来轮到咱们把对端变坏了，让它对咱们送得慢、停得突然、断得干脆，看看咱们的进度条、超时和防重复提交各自怎么顶上去。您带着上一篇的 net-lab 工程就够了，进度条的用法咱们在[进度与等待反馈那一篇](/gui/16-interruptible-long-tasks/03-progress-and-wait-feedback)碰过。等您读完，`downloadProgress` 的节流和 `setTransferTimeout()` 的空闲计时您都有亲手跑出来的输出作证，重复点击的两道闸咱们用代码加推演交代。

## 把对端改坏

服务端的剧本咱们用环境变量 `NETLAB_SCRIPT` 选。`chunk` 的节奏是每 70 毫秒送 512 字节，4096 字节送满了才算完成。`stall` 送出 1024 字节之后就一动不动了。`drop` 也是送出 1024 字节的那一路，断掉的是整条连接：

```cpp
if (script_ == QLatin1String("chunk")) {
    for (int i = 0; i < 8; ++i)
        QTimer::singleShot(70 * (i + 1), socket, [this, socket, i] {
            socket->write(body_.mid(512 * i, 512));
            socket->flush();
        });
} else if (script_ == QLatin1String("stall")) {
    QTimer::singleShot(100, socket, [this, socket] {
        socket->write(body_.mid(0, 1024));   // 之后不再送
        socket->flush();
    });
} else if (script_ == QLatin1String("drop")) {
    QTimer::singleShot(100, socket, [this, socket] {
        socket->write(body_.mid(0, 1024));
        socket->flush();
        socket->disconnectFromHost();
    });
}
```

实验用的还是 `QtNetwork` 模块，本机 Qt 6.12.0 的 CMake 能找到组件，授权咱们还是按两条路说，一条是商业许可的路子，另一条是 LGPL 第 3 版与 GPL 第 2 版的开源许可，出处还是文末的 Qt Network 模块页。断言的口径咱们对的是 Qt 6.9.1 的枚举与文档，代码在笔者的 Qt 6.12.0 Linux 机器上编过也跑过，三份输出都是原样摘下来的。窗口这边咱们加了一个 `QProgressBar`，量程也对齐了 4096 字节，`startDownload()` 里的连接比上一篇多了一行把进度写进条子：

```cpp
connect(reply_, &QNetworkReply::downloadProgress, this,
        [this](qint64 received, qint64 total) {
            progress_bar_->setValue(int(received));
        });
```

## 进度信号怎么读

咱们把 `chunk` 剧本跑给您看，输出就贴在下面了，端口随机器而异：

```text
12 ms 服务端就绪，剧本 chunk ，端口 45787
63 ms get 已发出，传输超时 500 ms
136 ms 送出第 1 段
206 ms 送出第 2 段
206 ms downloadProgress 1024 / 4096
276 ms 送出第 3 段
346 ms 送出第 4 段
347 ms downloadProgress 2048 / 4096
416 ms 送出第 5 段
486 ms 送出第 6 段
486 ms downloadProgress 3072 / 4096
556 ms 送出第 7 段
626 ms 送出第 8 段
627 ms downloadProgress 4096 / 4096
627 ms downloadProgress 4096 / 4096
627 ms finished error 0 读了 4096 字节
```

咱们对着输出数一数。服务端送了八段，客户端的 `downloadProgress` 却只报了五次，206、347、486 毫秒的间隔差不多是 140 毫秒一次，信号倒是没跟着每一段走，Qt 在网络层攒了批才报给您。您拿这个频率刷进度条是够用的，眼睛跟不上 100 毫秒以下的跳动，收尾那一瞬它连报了两次，咱们以最后一次为准就行。误差的线索也藏在这行信号里，`bytesTotal` 给的是网络层计的字节，正文要是压缩过的话，它跟您 `readAll()` 出来的长度是对不上的，QNetworkReply 的文档页写明了字节口径的差异，笔者核对过。报点的数值还跟响应头和首段是不是同一次送达有关，您机器上见到的可能带着半截头部，数值就跟着挪动了，咱们要下的节流判断不受影响。

> 配图待制作：咱们把三份输出的报点画进一条时间轴的示意图（对照：chunk、stall、drop 三种对端行为各自的报点间隔）

咱们把三份输出的报点画在一条时间轴上，节流的间隔您一眼就能比出来。

## 超时怎么设，它计的是什么

超时是咱们在请求上设的，一行就够了：

```cpp
QNetworkRequest request(url);
request.setTransferTimeout(500);
```

它的语义值得您留意，QNetworkRequest 的文档页写的是超时时间内没有任何字节交换才中止传输，不调用的话超时是关闭的，默认常量给的是 30000 毫秒，chrono 参数的重载从 Qt 6.7 开始提供，这些笔者都在文档页核对过。上面的 chunk 输出正好做了反证，整笔传输跑了 627 毫秒，早就超过了 500，您再看错误码还是 0，可见数据是一直在动的，计时器就没机会触发了。stall 剧本才是它的用武之地，输出也贴在下面了：

```text
165 ms 送出 1024 字节后停住
165 ms downloadProgress 1024 / 4096
641 ms errorOccurred 4 Operation timed out
641 ms downloadProgress 1024 / 4096
QIODevice::read (QNetworkReplyHttpImpl): device not open
641 ms finished error 4 读了 0 字节
```

咱们把超时路径走给您看。`errorOccurred` 报了 4，4 对应的是 `TimeoutError`，枚举值按 Qt 6.9.1 的源码 qnetworkreply.h 核对过，`errorString` 给的文字是 Operation timed out。收尾的形状跟上一篇的取消是一路的，`finished` 还是照样到了，缓冲里的 1024 字节被丢弃了，`readAll()` 只读了 0 还挨了 device not open 的警告。所以您的 finished 槽要按 `error()` 分流，不是 `NoError` 的时候连进度条也一并归零，别让界面停在一个假的 1024 上。

## 对端掉线了，半份数据还在

对端断线又是另一种结局了，咱们把 `drop` 剧本的输出贴在这：

```text
165 ms 送出 1024 字节后断开
165 ms downloadProgress 1024 / 4096
166 ms errorOccurred 2 Connection closed
166 ms downloadProgress 1024 / 4096
166 ms finished error 2 读了 1024 字节
```

这次的错误码是 2，对应的是 `RemoteHostClosedError`，对端把连接提前关了。跟超时不一样的地方在数据上，`finished` 那行读了 1024 字节，已经到本地的那一段还读得出来，超时路径上它们是被丢掉的。这 1024 字节怎么处置就是您的产品决策了，丢弃重来的话用户重新等整笔传输，留下来的话界面能如实写成“完成 1024/4096，连接中断”，弱网下这两句话的体验差别是实打实的，笔者觉得多数工具值得选后者。

## 防重复提交的两道闸

用户手抖连点下载是弱网下最容易出的事，这两道闸咱们都装上：

```cpp
void NetLabWindow::startDownload() {
    if (reply_)
        return;                 // 第一道：上一笔还在跑就直接返回
    reply_ = nam_->get(request);
    setBusy(true);              // 第二道：按钮禁用，状态栏写明进行中
}

void NetLabWindow::setBusy(bool busy) {
    download_button_->setEnabled(!busy);
    status_label_->setText(busy ? QStringLiteral("进行中")
                                : QStringLiteral("空闲"));
}
```

这个立场咱们站得住，两道闸是缺一不可的。按钮禁用挡的是手指，多数手抖到这就停了，`reply_` 判空挡的是绕过界面的路径，快捷键、定时器、别处的代码都能调进 `startDownload()`，那时按钮是灰的也拦不住它们。只装判空的话，用户点了却毫无反应，他还当程序坏了又多点几下，只装禁用的话，第二条请求就悄悄发出去了，两份数据回谁手里您说不清。

咱们这轮 `drop` 剧本里，`finished` 那一行读出的是 1024 字节、错误码是 2，您收尾代码的分流就从 1024 和 2 起步。

## 官方文档参考

- [Qt 文档 · QNetworkRequest](https://doc.qt.io/qt-6/qnetworkrequest.html)：`setTransferTimeout()` 的空闲计时语义、默认常量与 6.7 起的 chrono 重载，笔者核对的是当前 6.12 系文档。
- [Qt 文档 · QNetworkReply](https://doc.qt.io/qt-6/qnetworkreply.html)：`downloadProgress` 的字节口径说明与 `NetworkError` 枚举表。
- [Qt 文档 · Qt Network](https://doc.qt.io/qt-6/qtnetwork-index.html)：模块的许可条款页，本篇的授权口径出自这里。
