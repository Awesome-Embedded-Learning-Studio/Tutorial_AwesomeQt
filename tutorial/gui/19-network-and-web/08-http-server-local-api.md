---
title: "用 Qt HTTP Server 给桌面工具提供受限的本地接口"
description: "咱们用 QHttpServer 把桌面工具的部分能力开成本机 HTTP 接口，绑定 127.0.0.1、只放行固定几个路由，再用 QNetworkAccessManager 当面自测一遍状态码。"
current_status:
  title: 示例有试跑记录
  detail: 第 19 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt HTTP Server 给桌面工具提供受限的本地接口

桌面工具算完数据了，浏览器里的页面或者本机的别的脚本也可能想读它。咱们给这个出口开的路是本机 HTTP，而受限的边界要落在实处，也就是只绑咱们的 127.0.0.1，只放行您登记过的固定几个路由，没登记的路径一律吃 404。您已经会拿 `QNetworkAccessManager` 发请求（[从一次 HTTP 请求到结果页](/gui/19-network-and-web/01-http-request-lifetime)教过咱们），这一篇读完了，您手里就多了一个服务端和自测客户端住在同一个进程里的最小工程，接口放行了什么、拒绝了什么，状态码咱们自己看就知道。

## 服务器绑在回环上

咱们用的 `QHttpServer` 住在 Qt HTTP Server 模块里。这个模块的授权笔者在 Qt 文档的模块页上核对过，模块页给的选项只有商业许可或 GPL-3.0，没有 LGPL 的选项，这点它和上一篇的 WebSockets 不一样，您拿它做闭源分发时得留意许可的差别。

绑定的写法咱们直接看代码。咱们在 Qt 6 里看到的 `QHttpServer` 自己不管监听，监听的活交给 `QTcpServer`，绑好了再递给 `bind()`：

```cpp
tcp_server_ = new QTcpServer(this);
if (!tcp_server_->listen(QHostAddress::LocalHost, 0) || !http_server_->bind(tcp_server_)) {
    std::fprintf(stderr, "server bind failed\n");
    return;
}
server_port_ = tcp_server_->serverPort();
std::fprintf(stderr, "server bound to 127.0.0.1:%u\n", unsigned(server_port_));
```

地址只给 `QHostAddress::LocalHost`，端口给 0 让系统分一个空闲的，这跟咱们写 WebSocket 测试服务是同一个考虑。您要是只写一个端口号调 `listen()`，服务就听在所有网卡上了，别的机器也够得着它。这个 `bind(QTcpServer*)` 的形态，笔者在 6.9.1 源码的 `qabstracthttpserver.h` 和本机 6.12.0 的头文件里都核对过，两处的写法是一致的。

## 只放行登记过的路由

路由的登记用 `route()` 一条一条做，返回的值就是响应体。咱们这个接口只开两个：查状态的和取数值的：

```cpp
http_server_->route(QStringLiteral("/status"), [] {
    return QHttpServerResponse(QByteArrayLiteral("text/plain"),
                               QByteArrayLiteral("ok"));
});
http_server_->route(QStringLiteral("/api/value"), [] {
    return QHttpServerResponse(QByteArrayLiteral("application/json"),
                               QByteArrayLiteral("{\"value\":42}"));
});
http_server_->setMissingHandler(this, [](const QHttpServerRequest &req,
                                         QHttpServerResponder &resp) {
    std::fprintf(stderr, "server: missing handler hit for %s\n",
                 req.url().path().toUtf8().constData());
    resp.sendResponse(QHttpServerResponse(QByteArrayLiteral("text/plain"),
                                          QByteArrayLiteral("not in allowed routes"),
                                          QHttpServerResponse::StatusCode::NotFound));
});
```

没登记的路径本来就有默认的 404 应答，咱们调用 `setMissingHandler()` 图的是别的东西，把每一次落空的请求都记进咱们自己的日志里。谁在试探您的接口、试探的是哪条路径，您在日志里一条一行就看得清。`setMissingHandler()` 这个带接收者的重载，笔者也在 6.9.1 源码里核对过它的存在。

## 用客户端当面自测一遍

服务开好了，咱们不等人来访问，咱们自己拿 `QNetworkAccessManager` 对它发三个请求，两个登记过的，一个没登记的。本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过，`QT_QPA_PLATFORM=offscreen`，输出是程序自己打印的，端口那一行随机器而异：

```text
server bound to 127.0.0.1:46059
server: missing handler hit for /api/secret
client: GET /status -> 200, body ok
client: GET /api/value -> 200, body {"value":42}
client: GET /api/secret -> 404, body not in allowed routes
self test done
```

三个状态码按到达的次序把接口的边界描出来了。登记过的路径答 200，没登记的 `/api/secret` 吃了 404，同时服务端的日志里也留下了它试探的记录。您给桌面工具加接口时，这样的自测值得随路由一起加，您登记一条路由，您的自测清单跟着长一条。

## 受限的边界在哪里

绑了回环、锁了路由，这两步挡住的是远端和乱走的路径，还有一层限制咱们要如实转述。Qt HTTP Server 的模块页上明说，它没有通用 Web 服务器那样的攻击考验，官方给的使用范围就是本机连接或者受信的网络，官方也说了不要把端口透到互联网上去。您要把接口连到别的主机时，官方指的路子是给监听配上 TLS（`bind()` 也收 `QSslServer`），证书报错的判断那一层，咱们在 [HTTPS 连接失败时，怎样向用户解释 TLS 证书错误](/gui/19-network-and-web/03-tls-certificate-errors)里已经对过一遍了。

> 配图待制作：放行与拒绝两类请求的对照图，标出咱们看到的 200 与 404 的来源（对照：您登记过的路由与 missing handler）

您往这个工程里加下一条路由时，您的动作就三步。您用 `route()` 把路由登记一条，您把自测清单补上一行，missing handler 的日志再扫一眼有没有新的落空请求。

## 官方文档参考

- [Qt 文档 · Qt HTTP Server](https://doc.qt.io/qt-6/qthttpserver-index.html)：模块说明、安全限制与授权条款，笔者打开核对过。
