---
title: "QHttpServer 速查"
description: "QHttpServer 怎么创建和监听、怎么注册路由和路径参数、怎么返回 JSON、怎么读请求和加统一响应头，笔者按用法逐个讲。"
classes:
  - QHttpServer
  - QHttpServerRequest
  - QHttpServerResponse
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QHttpServer 速查

QHttpServer 让咱们在应用进程里直接开 HTTP 接口，而且不用拉独立的服务器进程。笔者在本页按用法把它的 API 讲了一遍：开头是创建和监听，之后依次讲的是路由、路径参数、JSON 响应、读请求，末尾是全局响应头的用法。请求怎么分发、Content-Type 怎么定的，那些机制笔者放在手册页里了，本页您只看怎么用。

## 创建，监听要 listen 加 bind

创建服务器本身只要一行的代码，不过监听端口要两步，由 QTcpServer 自己的 `listen()` 去监听，您检查了返回值之后再把 `bind()` 交给服务器：

```cpp
#include <QHttpServer>
#include <QTcpServer>

QHttpServer server;
auto tcpServer = std::make_unique<QTcpServer>();
if (!tcpServer->listen(QHostAddress::Any, 8080))
    return -1;                       // 端口被占用等
server.bind(tcpServer.get());
```

CMake 里您写 `find_package(Qt6 REQUIRED COMPONENTS HttpServer)`，链接的是 `Qt6::HttpServer`。bind 之后请求就进了事件循环，您不需要再开线程。

## 路由注册：route

`route()` 把您指定的一条路径和一个处理函数绑在一起，它的第二个参数选 HTTP 方法，您不传的话什么方法都接：

```cpp
server.route("/api/status", QHttpServerRequest::Method::Get, [] {
    return QHttpServerResponse("running");
});

server.route("/api/echo", QHttpServerRequest::Method::Post,
    [](const QHttpServerRequest &req) {
        return QHttpServerResponse(QJsonDocument::fromJson(req.body()).object());
    });
```

匹配是按注册顺序来的，头一条命中的就接走了请求，所以精确路径您要写在带通配的路径以前。想读请求体、请求头、查询参数的话，您就在处理函数里加一个 `const QHttpServerRequest &` 参数。

## 路径参数：占位符 `<arg>`

路径模式里的 `<arg>` 是占位符，咱们按处理函数参数的类型把它转成对应的正则再匹配：

```cpp
server.route("/user/<arg>", [](const QString &name) {
    return QHttpServerResponse(QStringLiteral("hello %1").arg(name));
});

server.route("/item/<arg>", [](int id) {   // 只接得住数字
    return QHttpServerResponse(itemById(id));
});
```

您写 QString 参数，匹配到的是一段不含斜杠的路径。写的是 int 参数，它能接的只有数字了。而 QUrl 参数能吞下整段带斜杠的路径。占位符的个数要和参数个数一致，不一致的话注册时会发警告，并且把它拒了。

## 返回 JSON 和状态码

咱们把 QJsonObject 或 QJsonArray 直接传给 QHttpServerResponse 的构造函数，Content-Type 就自动是 application/json 了：

```cpp
QJsonObject obj{{"id", 1}, {"name", "demo"}};
return QHttpServerResponse(obj, QHttpServerResponse::StatusCode::Created);
```

第二个参数是您要给的状态码，省略它的时候默认是 Ok（200）。返回原始字节（文件、图片）时用 QByteArray 版本的构造函数，MIME 类型要您自己传，传了才有 Content-Type 头。

## 读请求：query、headers 和 body

`QHttpServerRequest` 的常用方法有五个，您用 `query()` 拿查询参数，用 `headers()` 拿您要的请求头（QHttpHeaders 类型），用 `body()` 拿原始的请求体字节，`url()` 给您完整地址，`remoteAddress()` 给您客户端 IP：

```cpp
QString keyword = req.query().queryItemValue("keyword");
QByteArray auth = req.headers()[QHttpHeaders::WellKnownHeader::Authorization];
```

`body()` 返回的是原始的 QByteArray，JSON 请求体您用 `QJsonDocument::fromJson(req.body())` 自己解析，解析的错误码和错误信息都能拿得到。

## 统一响应头：addAfterRequestHandler

每个响应都要加同一个头、记一笔日志的时候，您注册一个全局处理器，它的签名带请求也带响应：

```cpp
server.addAfterRequestHandler(&server,
    [](const QHttpServerRequest &req, QHttpServerResponse &resp) {
        QHttpHeaders headers = resp.headers();
        headers.replaceOrAppend("X-Powered-By", "QtHttpServer");
        resp.setHeaders(std::move(headers));
    });
```

您注册了多个处理器的话，它们就按注册的顺序执行，改的就是即将发出的那个响应。

## 常用 API 速览

| API | 干什么 |
| --- | --- |
| `server.route(路径, 方法, 函数)` | 注册一条路由 |
| `server.bind(QTcpServer*)` | 把监听好的 TCP 服务器交给它 |
| `QHttpServerResponse(QJsonObject)` | JSON 响应，Content-Type 自动带上 |
| `req.query() / req.headers() / req.body()` | 查询参数、请求头、原始请求体 |
| `req.remoteAddress()` | 客户端 IP |
| `server.addAfterRequestHandler(&server, lambda)` | 每个响应统一处理 |

## 另见

- [手册：QHttpServer](/beginner/05-other-modules/18-qthttpserver)，占位符怎么变正则、注册顺序谁说了算、bind 为什么不替您监听。
- [文档：QHttpServer（Qt 6）](https://doc.qt.io/qt-6/qhttpserver.html)，[QHttpServerRequest](https://doc.qt.io/qt-6/qhttpserverrequest.html)，[QHttpServerResponse](https://doc.qt.io/qt-6/qhttpserverresponse.html)。
