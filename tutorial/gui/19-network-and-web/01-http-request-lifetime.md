---
title: "从一次 HTTP 请求到结果页：QNetworkAccessManager 与请求寿命"
description: "咱们在回环上起一个本地测试服务器，把一次 HTTP 请求从 get 发出、进度回报到对象释放的完整过程打印出来，再看窗口关闭时还没跑完的请求怎么收尾。"
current_status:
  title: 教材已成稿
  detail: 第 19 章 · 第 1 节
  variant: published
---

# 从一次 HTTP 请求到结果页：QNetworkAccessManager 与请求寿命

您在界面上放一个下载按钮，点下去之后程序里发生了什么？`QNetworkAccessManager` 收下了请求，返回的是一个 `QNetworkReply`，数据流、错误和完成时刻都是从它身上上报出来的。真正的麻烦在收尾：`reply` 归谁管、什么时候释放、窗口关了它还没跑完又怎么办，这些留给咱们逐个看。这一篇笔者带您把整条寿命打印出来看。您需要先照[安装指南](/develop/01-install-qt)装好 Qt 6 的开发环境，再照[构建第一个工程的指南](/develop/02-cmake-first-project)编出过一个工程，并且见过第二卷[对象树的所有权规则](/gui/02-object-collaboration/01-who-owns-the-widgets)。等您读完，一次请求从发出到对象销毁之间的每一站您都说得清，窗口关闭时的体面收尾您也写得出来。

## 对端从哪里来

讲请求寿命的时候得有个对端，咱们不去访问任何外网，而是在 127.0.0.1 上用 `QTcpServer` 起一个只回答固定响应的服务器，类名就定成了 `LocalServer`。它收到一个带完整头部的请求，就回一份 4096 字节的正文，头部里带上的是 `Content-Length`，回完之后连接就断开了。这里是咱们第一次用到 `QtNetwork` 模块，本机装的是 Qt 6.12.0，CMake 用 `find_package(Qt6 REQUIRED COMPONENTS Network)` 是能找到组件的。授权方面咱们也打开了 doc.qt.io 的 Qt Network 模块页核对，页面写的是商业许可之外，开源途径提供的是 LGPL 第 3 版与 GPL 第 2 版，用到 OpenSSL 的话另有许可例外，条款细节都在文末的出处里。行为基线咱们按 Qt 6.9.1 的文档与源码核对，代码在笔者的 Linux 机器上编译运行，输出是原样贴出来的。

服务器给响应加了一个延迟，控制它的环境变量是 `NETLAB_DELAY`，咱们设了 300 毫秒，让请求中间有段可以观察的等待：

```cpp
connect(socket, &QTcpSocket::readyRead, this, [this, socket] {
    buffer_ += socket->readAll();
    if (!buffer_.contains("\r\n\r\n"))
        return;                       // 头部没收齐，接着等
    QTimer::singleShot(delay_ms_, socket, [this, socket, header] {
        socket->write(header + body_);
        socket->flush();
        socket->disconnectFromHost();
    });
});
```

## 一次请求的一生

窗口这边咱们放一个按钮和一个状态标签，槽函数咱们写成这样：

```cpp
void NetLabWindow::startDownload() {
    if (reply_)
        return;                       // 上一份还没结束，直接忽略这次点击
    const QUrl url = QStringLiteral("http://127.0.0.1:%1/data")
                         .arg(local_server_->serverPort());
    reply_ = nam_->get(QNetworkRequest(url));
    qInfo().noquote() << stamp() << "ms get 已发出" << reply_->url().toString();
    connect(reply_, &QNetworkReply::downloadProgress, this,
            [](qint64 received, qint64 total) { /* 打印进度 */ });
    connect(reply_, &QNetworkReply::errorOccurred, this,
            [](QNetworkReply::NetworkError code) { /* 打印错误码 */ });
    connect(reply_, &QNetworkReply::finished, this, [this] {
        const int bytes = reply_->readAll().size();
        qInfo().noquote() << stamp() << "ms finished 读了" << bytes << "字节";
        reply_->deleteLater();
    });
}
```

跑起来的完整输出是下面这样，端口随机器而异。您看到的头一行 `This plugin does not support propagateSizeHints()` 是 offscreen 平台插件的提示，跟网络是没有关系的，笔者就原样保留了：

```text
11 ms 服务端就绪，端口 45703
62 ms get 已发出 http://127.0.0.1:45703/data
64 ms 服务端收到请求，过 300 ms 再回
365 ms downloadProgress 4096 / 4096
365 ms downloadProgress 4096 / 4096
365 ms finished 读了 4096 字节
365 ms reply 已销毁，QPointer 判空
```

咱们把时间线读给您听。`get()` 一返回请求就交了出去，客户端这边在 62 毫秒打了点。服务器在 64 毫秒收到了请求，它按咱们设的值压着 300 毫秒不回。数据是在 365 毫秒到达的，`downloadProgress` 连着报了两行，数据量小的请求 Qt 会连着报两次，进度条以收尾那次为准就可以了。`finished` 是寿命的终点，文档写明了它发出之后数据不再变化。寿命到了终点还有一站，`deleteLater()` 把销毁动作排进了事件队列，咱们连了 `QObject::destroyed` 才看得见最后一行。咱们为什么要绕这一道，机制往下的篇幅里笔者讲。

## reply 归谁管，谁负责释放

`QNetworkReply` 不是您 new 出来的，它的父对象是 `QNetworkAccessManager`，文档写明您不处理的话它会跟着管理器一起销毁。可一次下载结束的时候，这个对象就只剩占内存了，所以要自己释放，而且不能在 `finished` 的槽里直接 `delete`。原因出在信号的派发上，槽还在执行的时候对象要是没了，后续代码就是在踩一个已经销毁的指针，`deleteLater()` 把销毁动作推迟到事件循环安全的位置，机制咱们在[延迟删除那一篇](/gui/02-object-collaboration/08-last-callback-after-delete)推过。嫌每次手写麻烦的话，Qt 6 还给了一个总开关，它的名字是 `setAutoDeleteReplies(true)`，用在请求上的对应属性是 `AutoDeleteReplyOnFinishAttribute`，两种写法的效果是一样的。两个入口笔者都在管理器的文档页里核对过。

`QPointer<QNetworkReply> reply_` 这个成员就是为释放与判空服务的。它是 Qt 的守护指针，对象销毁的时候它自动变空，QPointer 的文档页笔者核对过这个行为。槽函数开头那句 `if (reply_) return;` 拦的就是重复点击：上一份还在跑的时候再点一次，状态栏就乱得更厉害了。咱们给 `QObject::destroyed` 连了一个打印槽，您在输出里看到的“reply 已销毁”那行就是它打出来的，从那之后 `reply_` 的判空就成立了，下一次点击就能正常发起了。

## 窗口关了，请求还在跑

真实场景里用户等不了 300 毫秒，直接把窗口关了就走人。这时的请求还挂在半路，咱们在 `closeEvent` 里收尾：

```cpp
void NetLabWindow::closeEvent(QCloseEvent* event) {
    if (reply_) {                     // QPointer 判空，没在跑就什么都不做
        qInfo().noquote() << stamp() << "ms 窗口关闭，取消尚未完成的请求";
        reply_->abort();
    }
    QMainWindow::closeEvent(event);
}
```

咱们把它再跑一遍，发出请求之后的 100 毫秒就关窗，输出贴在下面了，摘自笔者的 Qt 6.12.0 Linux 环境（offscreen，加 `QT_FORCE_STDERR_LOGGING=1`）的单轮实测，端口随机器而异：

```text
63 ms get 已发出 http://127.0.0.1:45705/data
65 ms 服务端收到请求，过 300 ms 再回
112 ms 窗口关闭，取消尚未完成的请求
112 ms errorOccurred 5
112 ms downloadProgress 0 / 0
QIODevice::read (QNetworkReplyHttpImpl): device not open
112 ms finished 读了 0 字节
112 ms reply 已销毁，QPointer 判空
```

取消路径的输出里藏着一个细节，您不亲眼看见就很难想到它。`abort()` 之后 `errorOccurred` 报了 5，5 对应的是 `OperationCanceledError`，枚举值咱们按 Qt 6.9.1 的源码 qnetworkreply.h 与文档核对过。然后是文档写明的行为，`abort()` 触发的 `finished()` 照样发出，所以您的 finished 槽会被走进来。真正的麻烦出在读取，那行 `device not open` 是本机这一轮实测打出来的警告，取消之后设备已经关了，`readAll()` 读不到东西还挨了警告。这行警告在笔者的机器上出现了，在您的机器上它出现与否，看的是版本与时序，咱们以真实输出为准。收尾代码要以 `error()` 的判断起手，咱们只要看到 `error()` 不是 `NoError`，数据就不要去碰了。还有一层保险您留意到了，槽连接带了 `this` 当接收者，窗口销毁之后 Qt 就自动断开了这些连接，取消路径里不会有过期的回调来找您。

下一篇咱们要换个难缠的对端了，它送得慢而碎、中途还可能停住或者干脆断开，咱们到那时再对一遍。看看咱们的进度条、超时和重复提交怎么应对，见[弱网下的下载进度、超时与重复提交](/gui/19-network-and-web/02-weak-network-download-progress)。

## 官方文档参考

- [Qt 文档 · Qt Network](https://doc.qt.io/qt-6/qtnetwork-index.html)：模块入口，许可条款与第三方组件声明都写在这一页，笔者核对的是当前 6.12 系文档。
- [Qt 文档 · QNetworkAccessManager](https://doc.qt.io/qt-6/qnetworkaccessmanager.html)：请求的发起与并行规则，`deleteLater()` 与 `setAutoDeleteReplies()` 的要求都出自这一页。
- [Qt 文档 · QNetworkReply](https://doc.qt.io/qt-6/qnetworkreply.html)：`downloadProgress`、`errorOccurred`、`finished` 的语义与错误枚举表。
- [Qt 文档 · QPointer](https://doc.qt.io/qt-6/qpointer.html)：守护指针在对象销毁时自动置空的行为说明。
