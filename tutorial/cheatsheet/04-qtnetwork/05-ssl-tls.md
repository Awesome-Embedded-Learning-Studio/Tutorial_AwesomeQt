---
title: "QSslSocket 速查"
description: "QSslSocket 怎么建立加密连接、怎么查 SSL 支持状态、怎么处理证书错误、怎么做服务端，笔者按用法逐个讲。"
classes:
  - QSslSocket
  - QSslConfiguration
  - QSslError
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSslSocket 速查

QSslSocket 是带 TLS 加密的 socket，咱们把它当成 QTcpSocket 用，读写走的还是熟悉的 `write()` 和 `readAll()`。笔者在本页按用法把它的 API 讲一遍，它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建一个加密的客户端连接

您把 QTcpSocket 的 `connectToHost()` 换成 `connectToHostEncrypted()`，端口多数写的是 443，两个信号您接好再连，握手的结果和证书的问题就都有地方落了：

```cpp
#include <QSslSocket>

auto *socket = new QSslSocket(this);
connect(socket, &QSslSocket::encrypted, this, &TlsClient::onEncrypted);
connect(socket, &QSslSocket::readyRead, this, &TlsClient::onReadyRead);
connect(socket, &QSslSocket::sslErrors, this, &TlsClient::onSslErrors);
socket->connectToHostEncrypted("mirror.example.com", 443);
```

`encrypted` 到了以后再发数据，您写的字节走的才是密文，握手期间发出去的内容会排队，等加密就绪了才上路。按 IP 连、证书签给域名的时候，核验名您用五参版本单独指过去：

```cpp
socket->connectToHostEncrypted("203.0.113.7", 443, "mirror.example.com");
```

## 查 SSL 支持状态

程序启动的时候您查一次，SSL 不可用的话早一步给用户提示，别等连接报错了才知道：

```cpp
if (!QSslSocket::supportsSsl())
    qWarning() << "TLS 不可用";
qDebug() << QSslSocket::sslLibraryVersionString();
qDebug() << QSslSocket::sslLibraryBuildVersionString();
```

`sslLibraryVersionString()` 报运行时加载的后端版本，`sslLibraryBuildVersionString()` 报 Qt 编译时的版本，排查部署机的时候您把两个都打出来对一遍。

## 处理证书错误

证书的问题从 `sslErrors` 信号来，您不接它的话，连接就被断掉了。开发机用自签证书的话，您的名单里放自签的错误就够：

```cpp
void TlsClient::onSslErrors(const QList<QSslError> &errors)
{
    QList<QSslError> expected;
    for (const QSslError &e : errors) {
        if (e.error() == QSslError::SelfSignedCertificate)
            expected.append(e);
    }
    socket->ignoreSslErrors(expected);
}
```

`ignoreSslErrors()` 不带参数放行的是全部错误，等于绕过了身份核验，本地调试以外咱们不碰它。

## 做加密的服务端

服务端的握手要您自己起，您把本地证书与私钥装上，socket 连上之后您调 `startServerEncryption()`：

```cpp
#include <QSslCertificate>
#include <QSslKey>

void TlsServer::incomingConnection(qintptr descriptor)
{
    auto *serverSocket = new QSslSocket(this);
    serverSocket->setSocketDescriptor(descriptor);
    serverSocket->setLocalCertificate(cert);
    serverSocket->setPrivateKey(key);
    serverSocket->startServerEncryption();
}
```

新写的服务端可以直接用 `QSslServer`，它是替您接好新连接的 TLS 版 QTcpServer，Qt 6.4 起有的。

## 设协议版本和验证模式

QSslConfiguration 是装配置的地方，默认给的已经是 `SecureProtocols` 加 `AutoVerifyPeer`，您要收紧到 TLS 1.3 或者强制双向认证的，就在连接前装一份新的进去：

```cpp
#include <QSslConfiguration>

QSslConfiguration conf = QSslConfiguration::defaultConfiguration();
conf.setProtocol(QSsl::TlsV1_3OrLater);
conf.setPeerVerifyMode(QSslSocket::VerifyPeer);   // 服务端要求客户端出示证书
socket->setSslConfiguration(conf);
```

服务端要交证书给对方验的话，证书您交给 `setLocalCertificate()`，私钥交给的是 `setPrivateKey()`，写法与上面那段的一样。

## 常用信号和函数速览

| 名字 | 作用 |
| --- | --- |
| `connectToHostEncrypted(host, port)` | 连接并自动握手，成功发 `encrypted`，证书有错发 `sslErrors` |
| `encrypted` | 握手完成，此后读写走密文 |
| `sslErrors(errors)` | 握手报出证书错误，断不断取决于您放不放行 |
| `peerCertificate()` | 读回对端证书，验主体、有效期用它 |
| `sessionCipher()` / `sessionProtocol()` | 读回协商的套件与协议版本 |
| `startServerEncryption()` | 在已连上的明文 socket 上起服务端握手 |
| `startClientEncryption()` | 在已连上的明文 socket 上起客户端握手，STARTTLS 用它 |

## 另见

- [手册：QSslSocket](/beginner/04-qtnetwork/05-ssl-tls)，连接为什么会自己断、验证主机名怎么定、默认配置里有什么。
- [手册：QTcpSocket](/beginner/04-qtnetwork/01-tcp-socket)，底下那层 TCP 的用法。
- [文档：QSslSocket（Qt 6）](https://doc.qt.io/qt-6/qsslsocket.html)，[QSslConfiguration](https://doc.qt.io/qt-6/qsslconfiguration.html)，[QSslError](https://doc.qt.io/qt-6/qsslerror.html)。
