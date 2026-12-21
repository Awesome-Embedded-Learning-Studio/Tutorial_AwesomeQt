---
title: "QNetworkAccessManager 速查"
description: "QNetworkAccessManager 怎么发 GET 和 POST、怎么设请求头、怎么接回执和下载进度、怎么开超时和改重定向，笔者按用法逐个讲。"
classes:
  - QNetworkAccessManager
  - QNetworkRequest
  - QNetworkReply
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QNetworkAccessManager 速查

QNetworkAccessManager 是咱们发 HTTP 请求的入口，您建一个实例、填一个 QNetworkRequest、调一个方法，回执是拿 QNetworkReply 用信号接的。笔者在本页按用法把常用的 API 讲一遍，它为什么会这样、哪一步会出事，都收在手册页里了，本页您只看怎么用。

## 发一个 GET 请求

您把 URL 填进 QNetworkRequest，交给 manager 的 `get()`，它立刻就把回执递到您手上了，数据到了之后 finished 会来（`qnetworkaccessmanager.cpp:1326`）：

```cpp
#include <QNetworkAccessManager>
#include <QNetworkRequest>
#include <QNetworkReply>

auto *manager = new QNetworkAccessManager(this);

QNetworkRequest request(QUrl("https://httpbin.org/get"));
request.setRawHeader("Authorization", "Bearer your-token");

QNetworkReply *reply = manager->get(request);
connect(reply, &QNetworkReply::finished, this, [reply]() {
    if (reply->error() == QNetworkReply::NoError)
        qDebug() << reply->readAll();
    reply->deleteLater();
});
```

`deleteLater()` 这一句要写在 finished 的槽里，回执是 manager 帮您删不了的。同一个 manager 咱们建一次用到底，连接复用就是它在管的。

## 发 POST 和设请求头

POST 的请求体，您把它作为第二个参数传进去，JSON 的话 `Content-Type` 要自己写明（`qhttpnetworkrequest.cpp:139–145`），漏了 Qt 会替您补一个表单类型：

```cpp
QNetworkRequest request(QUrl("https://httpbin.org/post"));
request.setHeader(QNetworkRequest::ContentTypeHeader, "application/json");

QByteArray body = R"({"name": "Qt"})";
QNetworkReply *reply = manager->post(request, body);
```

请求头的设法有两种，`setHeader()` 走的是 Qt 的预定义枚举，`setRawHeader()` 拿原始的名字设任意的头，认证令牌、自定义标识都是用它设的。请求体也可以传一个打开了的 QFile，Qt 是边读边发的，整个文件是不用装进内存的，您按要发的类型挑就是了。`put()`、`deleteResource()`、`head()`、`sendCustomRequest()` 的用法都是同一个路数。

## 在 finished 的槽里检查错误

网络断了和服务器回了 404，都会进到您的槽里来，所以检查咱们分两步做，`error()` 不是 NoError 的时候您就按错误处理，再读状态码的属性，看服务器到底回了什么：

```cpp
connect(reply, &QNetworkReply::finished, this, [reply]() {
    if (reply->error() != QNetworkReply::NoError) {
        qDebug() << reply->errorString();
    }
    int status = reply->attribute(
        QNetworkRequest::HttpStatusCodeAttribute).toInt();
    qDebug() << "HTTP" << status;
    reply->deleteLater();
});
```

4xx 和 5xx 到了 `error()` 里是具体的错误码，咱们拿 404 试过，到手就是 `ContentNotFoundError` 了，不只是状态码的事。

## 追踪下载进度

`downloadProgress` 是按一百毫秒的间隔发的（`qnetworkreply.cpp:14`），两个参数是已收的和总共的字节数，服务器不给 Content-Length 的时候，总数拿到的就是 -1 了，所以判断咱们要写在前头（`qnetworkreplyhttpimpl.cpp:1166–1175`）：

```cpp
connect(reply, &QNetworkReply::downloadProgress,
        this, [](qint64 received, qint64 total) {
    if (total > 0)
        qDebug() << received * 100 / total << "%";
    else
        qDebug() << received << "bytes";
});
```

上传对应的信号是 `uploadProgress`，参数和写法是一样的，您照搬就是了。

## 开超时和改重定向

断流超时您用 `setTransferTimeout()` 来开，参数填的是毫秒，它计的是没有数据来往的空闲时长（`qnetworkrequest.cpp:1090–1093`），超时给出的错误是 OperationCanceledError（`qnetworkreplyhttpimpl.cpp:248`）：

```cpp
QNetworkRequest request(QUrl("https://example.com/bigfile.zip"));
request.setTransferTimeout(30'000);
```

重定向默认是自动跟的，出厂的策略是 NoLessSafeRedirectPolicy（`qnetworkaccessmanager.cpp:1086`），manager 上的 `setRedirectPolicy()` 管的是全部请求，您在单个请求上设 `RedirectPolicyAttribute`，就只管它自己了。

| 想做什么 | 用什么 |
| --- | --- |
| 发 GET / POST | `get()`、`post()` |
| 设请求头 | `setHeader()`、`setRawHeader()` |
| 接回执 | `finished`、`error()`、状态码属性 |
| 看进度 | `downloadProgress`、`uploadProgress` |
| 开超时 | `setTransferTimeout()` |
| 改重定向 | `setRedirectPolicy()`、`RedirectPolicyAttribute` |

## 另见

- [手册：QNetworkAccessManager](/beginner/04-qtnetwork/03-network-access-manager)，404 在 error() 里什么样、进度的间隔和 -1、超时的空闲计时从哪来。
- [文档：QNetworkAccessManager（Qt 6）](https://doc.qt.io/qt-6/qnetworkaccessmanager.html)，[QNetworkRequest](https://doc.qt.io/qt-6/qnetworkrequest.html)，[QNetworkReply](https://doc.qt.io/qt-6/qnetworkreply.html)。
