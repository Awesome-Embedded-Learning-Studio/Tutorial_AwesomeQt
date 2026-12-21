---
title: "QHttpServer：路由、JSON 响应和 afterRequest 处理器"
description: "路由占位符怎么变成正则、为什么注册顺序决定谁接住请求、JSON 响应的 Content-Type 从哪来、addAfterRequestHandler 的签名带哪些参数、监听端口要 listen 加 bind 两步。行为对照 Qt 6.9.1 源码。"
classes:
  - QHttpServer
  - QHttpServerRequest
  - QHttpServerResponse
  - QHttpServerRouter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QHttpServer：路由、JSON 响应和 afterRequest 处理器

QHttpServer 管的是在咱们自己的 Qt 应用进程里开一个 TCP 端口，再把进来的 HTTP 请求分给您注册的处理函数，设备配置页面、局域网状态查询等接口您就交给它来搭。它和 QWebSocketServer 是有分工的：HTTP 文本请求归它管，而长连接的推送归 WebSocket。端口本身是由 QTcpServer 监听的。而连接层的事件处理，则住在它的基类 QAbstractHttpServer 里。

咱们摆一个能监听 8080 端口的服务只要十几行，您照着就能跑起来：

```cpp
#include <QHttpServer>
#include <QTcpServer>

QHttpServer server;
server.route("/api/status", QHttpServerRequest::Method::Get, [] {
    return QHttpServerResponse(QJsonObject{{"status", "running"}});
});

auto tcpServer = std::make_unique<QTcpServer>();
if (!tcpServer->listen(QHostAddress::Any, 8080))
    return -1;
server.bind(tcpServer.get());
```

CMake 里您写 `find_package(Qt6 REQUIRED COMPONENTS HttpServer)`，链接的是 `Qt6::HttpServer`，而它不需要别的第三方库。

## `<arg>` 占位符按参数类型变成正则

您在路径模式里写了 `"/user/<arg>"`，处理函数的参数是 QString，那么这个占位符匹配的是不含斜杠的一段路径。它背后是有转换过程的：路由规则在注册时会把 `<arg>` 替换成参数类型对应的正则（`qhttpserverrouterrule.cpp:278–311`），QString 类型对应的默认正则是 `[^/]+`（`qhttpserverrouter.cpp:39`）。所以 `/user/<arg>` 接得住 `/user/42`，而 `/user/42/posts` 它就接不住了，因为第二段里的斜杠不在 `[^/]+` 的射程里。

参数类型不一样的时候，对应的正则也就不一样了。默认的转换器表里，int 类型的占位符对应 `[+-]?\d+`，而 QUrl 类型对应的 `.*` 能吞下整段带斜杠的路径（`qhttpserverrouter.cpp:25–44`）。您想接收带斜杠的整段路径，那么参数您就写成 QUrl 了。想限制成数字的话，参数您写 int，非数字的请求就落不进该路由了。

占位符的数量要和处理函数的参数个数对上。对不上的话，注册的时候就会发一条 “not enough types or one of the types is not supported” 的警告，并且把该路由拒了（`qhttpserverrouterrule.cpp:307–311`），不过服务照常启动，您在日志里能看到。

## 路由按注册顺序匹配，头一个匹配的接走请求

同一个路径上可能有多条您注册过的路由等着它，谁接走就取决于注册的顺序。请求进来的时候，路由器按规则列表从头到尾地试，找到头一条匹配的就执行并且停下（`qhttpserverrouter.cpp:267–275`）。所以精确路径您要放在通配路径以前注册，`"/api/items/search"` 您得写在 `"/api/items/<arg>"` 以前，写反了搜索路径就永远被带参数的路由吃掉了。

还有一点顺带的限制：上下文对象不住在服务器线程里的路由会被直接跳过（`qhttpserverrouter.cpp:269–271`）。lambda 不带上下文对象的时候不受影响，而您把某个 QObject 的成员函数注册进来时，就要保证它和服务器在同一个线程里了。

## 传 QJsonObject 的响应自带 application/json

QHttpServerResponse 从 QJsonObject 或 QJsonArray 构造的时候，直接把 Content-Type 定成了 application/json，并把对象压成 Compact 格式的 JSON 字节（`qhttpserverresponse.cpp:119–124`、`qhttpserverresponse.cpp:128–133`）。您不用自己拼头，请求体也不需要手工反序列化成什么中间格式，构造完了就能发。

QByteArray 版本的构造函数不一样，mimeType 传了才追加 Content-Type 头，传空了就没有这个头（`qhttpserverresponse.cpp:148–155`）。返回图片或者文件时您要自己带上正确的 MIME 类型，浏览器才认得怎么处理。QString 版本的响应走的是 text/plain，JSON 请求体的解析（`QJsonDocument::fromJson(req.body(), &err)`）也是您自己在处理函数里做的，模块不替您做。

## addAfterRequestHandler 拿得到请求，也拿得到响应

给每个响应统一加个头、记一笔日志这样的活，您交给一个全局处理器来做。Qt 6.9.1 里公开的 API 是 `addAfterRequestHandler(&server, lambda)`（`qhttpserver.h:141–148`），lambda 的签名固定是两个参数：`void(const QHttpServerRequest &request, QHttpServerResponse &response)`（`qhttpserver.h:52`）。处理器是按注册顺序逐个执行的（`qhttpserver.cpp:344–356`），改响应头的典型写法是这样：

```cpp
server.addAfterRequestHandler(&server,
    [](const QHttpServerRequest &req, QHttpServerResponse &resp) {
        QHttpHeaders headers = resp.headers();
        headers.replaceOrAppend("X-Powered-By", "QtHttpServer");
        resp.setHeaders(std::move(headers));
    });
```

有一条边界是文档写明了的：只有处理函数返回 QHttpServerResponse 或 QFuture 的路由，这批处理器才会替您执行。处理函数拿 QHttpServerResponder 自己写响应的场景（比如流式），就绕过了它。您想统一加头的时候，路由里就别用 responder 版本的写法。

## 监听端口要 listen 和 bind 两步，bind 不替您监听

您写了 `server.bind(tcpServer.get())` 之后程序看起来没报错，但是请求一个都进不来，多半是 QTcpServer 自己还没监听的缘故。bind 的要求是 TCP 服务器已经在监听状态，没监听的话它就发一条 “is not listening” 的警告，并且返回 false 的时候（`qabstracthttpserver.cpp:181–188`）。所以顺序是固定的：`tcpServer->listen(QHostAddress::Any, 8080)` 的返回值您要检查（端口被占用时它是 false，`serverError()` 告诉您原因），并且返回了 false 的话就换一个端口。监听成功了再 bind。

bind 接的是 QTcpServer，而 QSslServer 它也接。您想开 HTTP/2 的话，文档给的办法是绑一个配置了允许协议的 QSslServer，握手出 HTTP/2 的时候，连接就会交给 HTTP/2 的协议处理器（`qabstracthttpserver.cpp:175–179`、`qabstracthttpserver.cpp:49–54`）。TLS 没配的话，您拿到的是纯 HTTP/1.1 的明文服务，在局域网里自己用是可以的，而要出公网就得套一层 TLS 了。

## 另见

- [速查：QHttpServer](/cheatsheet/05-other-modules/18-qthttpserver)，创建、路由和常用构造的速查卡。
- [手册：QtWebSockets 服务端](/beginner/05-other-modules/19-qtwebsockets-server)，需要长连接推送时的搭档。
- [手册：QtRemoteObjects](/beginner/05-other-modules/22-qtremoteobjects)，进程间共享对象的另一条路。
- [教程：用 Qt HTTP Server 给桌面工具提供受限的本地接口](/gui/19-network-and-web/08-http-server-local-api)，绑定 127.0.0.1 并放行固定路由的做法。
- [文档：QHttpServer（Qt 6）](https://doc.qt.io/qt-6/qhttpserver.html)，[QAbstractHttpServer](https://doc.qt.io/qt-6/qabstracthttpserver.html)，[QHttpServerRequest](https://doc.qt.io/qt-6/qhttpserverrequest.html)，[QHttpServerResponse](https://doc.qt.io/qt-6/qhttpserverresponse.html)，[QHttpHeaders](https://doc.qt.io/qt-6/qhttpheaders.html)，[QTcpServer](https://doc.qt.io/qt-6/qtcpserver.html)。
