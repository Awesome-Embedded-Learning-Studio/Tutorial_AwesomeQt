---
title: "QNetworkAccessManager：异步 HTTP 的发起、回执和进度"
description: "get() 为什么一调就返回、404 在 error() 里是什么样、POST 少了 Content-Type 会出现什么、downloadProgress 的间隔和 -1、重定向跟不跟、断流超时怎么开。行为对照 Qt 6.9.1 源码。"
classes:
  - QNetworkAccessManager
  - QNetworkRequest
  - QNetworkReply
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QNetworkAccessManager：异步 HTTP 的发起、回执和进度

QNetworkAccessManager 是咱们发 HTTP 请求的入口，咱们把填好的 QNetworkRequest 交给它，它替咱们调度请求、复用连接、收着 cookie，服务器的回话装在一个 QNetworkReply 里送回来。要自己摆 TCP 连接的场景才轮到 QTcpSocket，日常的接口调用、文件下载，咱们交给这个类就够了。

您建一个 manager、填一个请求、调一个方法把它发出去，回执是拿信号接的，三行就够了：

```cpp
#include <QNetworkAccessManager>
#include <QNetworkRequest>
#include <QNetworkReply>

auto *manager = new QNetworkAccessManager(this);

QNetworkRequest request(QUrl("https://httpbin.org/get"));
request.setRawHeader("Authorization", "Bearer your-token");

QNetworkReply *reply = manager->get(request);
connect(reply, &QNetworkReply::finished,
        this, &FileDownloader::onFinished);
```

## get() 一调就返回，回执要您自己删

您调 `get()` 的时候，数据其实一个字节都还没到，它就把一个 QNetworkReply 的指针递到您手里了。回执是在 `createRequest` 里建出来的，manager 就是它的父对象（`qnetworkaccessmanager.cpp:1326`），父对象只在析构的时候兜底，而不是等着请求结束了才管的。

finished 的文档里写了一句要紧的，您别在槽里直接 `delete` 回执，这一句您要换成 `deleteLater()` 才行（`qnetworkaccessmanager.cpp:319–321`）。它要是被您漏了，每发一次请求就漏一个 QObject 了，程序跑得越久的话，漏下的也就越多。咱们在处理函数的末尾补上它就完事了：

```cpp
connect(reply, &QNetworkReply::finished, this, [this, reply]() {
    // 读取 reply->error()、状态码和数据
    reply->deleteLater();
});
```

## 404 到手，error() 不是 NoError

HTTP 的 4xx 和 5xx 到了 `error()` 里是带错误码的，咱们按 6.9.1 的源码核对过，走法是这样的：HTTP 线程见到了不小于 400 的状态码，就把它映射成 QNetworkReply 的错误码再发出去（`qhttpthreaddelegate.cpp:510–516`），常见的状态码对着这样的错误码（`qhttpthreaddelegate.cpp:30–70`）：

| HTTP 状态码 | reply 的错误码 |
| --- | --- |
| 401 | `AuthenticationRequiredError` |
| 403 | `ContentAccessDenied` |
| 404 | `ContentNotFoundError` |
| 500 | `InternalServerError` |
| 其他的 5xx | `UnknownServerError` 或 `InternalServerError` |
| 其他的 4xx | `UnknownContentError` |

错误码发完了，这次传输照样是收尾的，咱们照旧等得到 finished（`qhttpthreaddelegate.cpp:517–522`），服务器附在错误响应里的说明数据，也照样送到您的槽里。咱们拿 httpbin.org 的 404 真跑了一次：

```text
error()= QNetworkReply::ContentNotFoundError msg= "Error transferring
https://httpbin.org/status/404 - server replied with status code 404"
status= 404
body size= 0
```

所以检查咱们要写两步，`error()` 不是 NoError 的时候您就按错误处理，您再拿 `attribute(QNetworkRequest::HttpStatusCodeAttribute)` 读出状态码来，才知道服务器到底回了什么。

## POST 少了 Content-Type，Qt 替您补一个表单类型

您发 POST 却忘了写 `Content-Type`，组包的代码会替您补一个，还发了一条警告（`qhttpnetworkrequest.cpp:139–145`）：

```cpp
qWarning("content-type missing in HTTP POST, defaulting to "
         "application/x-www-form-urlencoded. "
         "Use QNetworkRequest::setHeader() to fix this problem.");
```

补上的就是 `application/x-www-form-urlencoded`，服务器多半会把您发的 JSON 当成表单字段去拆，拆出来的也就只是一堆空值了。咱们发 JSON 的时候，这一句是不能省的：

```cpp
request.setHeader(QNetworkRequest::ContentTypeHeader, "application/json");
```

## downloadProgress 一百毫秒最多来一次，总数可能是 -1

您在 `downloadProgress` 的槽里刷进度条，它其实来得没有想象中勤。回执里放了一个一百毫秒的间隔，离上一次发射不到一百毫秒的就丢掉了（`qnetworkreply.cpp:14`、`qnetworkreplyhttpimpl.cpp:1171–1175`），所以槽里的活您做得再重，一秒至多也就来十次、到顶了。

第二个参数 `bytesTotal` 是从响应头里的 Content-Length 拿的，头里没有的话它就是 -1（`qnetworkreplyhttpimpl.cpp:1166–1175`）。服务器走 chunked 传输（边生成边发、不预告总长的传法）、或者干脆不告诉您总长的时候，百分比就算不出来了，咱们的界面只能显示已收的字节数，所以 `bytesTotal > 0` 的判断要放在开头才稳。

小响应还有个表现咱们真见过，入门工程里的第三段下载，一张几 KB 的图在笔者这里一口气就到了，连一行的进度都没打出来，只出了 finished。所以进度条会不会动，您是不能当成必然的，小文件常常是整个跳过去的。

## 重定向默认跟着走

您请求的地址回了 301 或 302，Qt 默认是替您跟过去的，出厂的重定向策略是 NoLessSafeRedirectPolicy（`qnetworkaccessmanager.cpp:1086`），也就是除了降级反而变危险的跳转，其余的都跟着走。策略在两个地方可以改，manager 上的 `setRedirectPolicy()` 管的是所有请求，单个请求上您设 `RedirectPolicyAttribute`，就只管它自己了，而且是请求上的说了算（`qnetworkaccessmanager.cpp:1083–1085`）。

您不想自动跟的话，就把 `ManualRedirectPolicy` 设上去好了，跳转的目标会留在 `RedirectionTargetAttribute` 里，您拿它去发下一个请求，最终的地址用 `reply->url()` 读。

## 断流超时是有的，出厂没开

请求在网上挂着不动了，finished 迟迟等不来的话，不少人是自己起 QTimer 再调 `abort()` 的。其实 Qt 是带了断流超时的，咱们用 `setTransferTimeout()` 一句就能开了，文档里写明了不调它的时候值是零、超时不起作用（`qnetworkrequest.cpp:1061–1067`），打开的入口就是它（`qnetworkrequest.cpp:1090–1093`）：

```cpp
QNetworkRequest request(QUrl("https://example.com/bigfile.zip"));
request.setTransferTimeout(30'000);   // 三十秒
```

它在回执里是一个单发的 QTimer，一到点就替您调了 `abort()`（`qnetworkreplyhttpimpl.cpp:2050–2071`），您拿到的错误是 OperationCanceledError（`qnetworkreplyhttpimpl.cpp:248`）。有一点咱们要说清，它计的是没有数据来往的空闲时长，传输里每来了一批数据，计时就跟着续上了，所以慢而没断的下载它不会误杀，要限总时长的话，您还是得自己配定时器。

## 跑一跑配套的工程

入门示例是个控制台的程序，咱们用同一个 manager 顺次做了三件事，分别是带自定义请求头的 GET、发 JSON 的 POST、带进度追踪的下载，目标都是 httpbin.org 的测试端点：

```bash
cmake -S src/examples/beginner/04-qtnetwork/03-network-access-manager-beginner -B build/03-network-access-manager-beginner
cmake --build build/03-network-access-manager-beginner
./build/03-network-access-manager-beginner/network_access_manager_beginner
```

咱们真跑出来的输出是这样的：

```text
=== Qt QNetworkAccessManager Basic Example ===

=== Demo 1: HTTP GET Request ===
  [GET] Progress: "100% (320/320 bytes)"
  [GET] HTTP Status: 200
  [GET] Response size: 320 bytes
  [GET] Response is valid JSON
  [GET] Server echoed User-Agent: "QtNetworkTutorial/1.0"
  [GET] Server echoed X-Custom-Header: "Qt-Network-Tutorial"

=== Demo 2: HTTP POST Request ===
  [POST] Sending JSON: "{\"name\":\"Qt Learner\",\"topic\":\"QNetworkAccessManager\",\"version\":\"6.9.1\"}"
  [POST] HTTP Status: 200
  [POST] Server received our data:
    name: "Qt Learner"
    topic: "QNetworkAccessManager"
    version: "6.9.1"
  [POST] Content-Type sent: "application/json"

=== Demo 3: Download with Progress ===
  [Download] HTTP Status: 200
  [Download] Total size: 8090 bytes ( 7.90039 KB)
  [Download] Content-Type: "image/png"
```

字节数这些是服务器当次回的多少就是多少，您跑出来的数跟咱们的不必相同。有两个地方值得看，GET 的进度打了两次、都停在百分之百，小响应就是这样整个一次到的。第三段下载连一行的进度都没有，正是上一节说的小文件跳过进度的样子。

进阶示例在 manager 外面包了一层，里面是带排序的请求队列、最多两个并发，还有一个统一的拦截器，它往每个请求里塞了认证头，cookie 咱们存进临时文件里演示持久化：

```bash
cmake -S src/examples/advanced/04-qtnetwork/03-http-advanced -B build/03-http-advanced
cmake --build build/03-http-advanced
./build/03-http-advanced/03-http-advanced
```

它的输出里有一处和源码注释写的预期对不上，正好是值得一看的地方。注释说高级别的 seq4 和 seq5 会最早发出去，咱们真跑出来，入队时头两个空闲的槽位立刻就被 seq1 和 seq2 占了，级别只对还在队列里排着的请求起作用：

```text
  [Interceptor] Injected headers for: https://httpbin.org/get?seq=1
  [Interceptor] Injected headers for: https://httpbin.org/get?seq=2
Queue populated: pending=3, active=2
Expected dispatch order: High(seq4/5) -> Normal(seq3) -> Low(seq1/2)

[1/5] Finished: https://httpbin.org/get?seq=2
  Status: 200
  Body snippet: {
  "args": {
    "seq": "2"
  },
  ...
```

后面的完成次序跟着网络快慢走，您机器上谁前谁后是会变的。末尾它把存下的 cookie 打了出来，`session_id` 就在打印出来的列表里，注释里的提示语是照 6.9.1 的源码写的，咱们就不展开了。

## 另见

- [速查：QNetworkAccessManager](/cheatsheet/04-qtnetwork/03-network-access-manager)，发起请求、设请求头、接进度这些用法的速查卡。
- [手册：TCP 通信](/beginner/04-qtnetwork/01-tcp-socket)，QTcpSocket 自己摆连接的写法。
- [手册：UDP 通信](/beginner/04-qtnetwork/02-udp-socket)，QUdpSocket 和数据报。
- [手册：SSL/TLS 加密通信](/beginner/04-qtnetwork/05-ssl-tls)，证书和加密层在下面怎么配。
- [教程：从一次 HTTP 请求到结果页：QNetworkAccessManager 与请求寿命](/gui/19-network-and-web/01-http-request-lifetime)，请求和回执的生命周期。
- [教程：弱网下的下载进度、超时与重复提交](/gui/19-network-and-web/02-weak-network-download-progress)，网络慢的时候界面怎么配合。
- [文档：QNetworkAccessManager（Qt 6）](https://doc.qt.io/qt-6/qnetworkaccessmanager.html)，[QNetworkRequest](https://doc.qt.io/qt-6/qnetworkrequest.html)，[QNetworkReply](https://doc.qt.io/qt-6/qnetworkreply.html)。
