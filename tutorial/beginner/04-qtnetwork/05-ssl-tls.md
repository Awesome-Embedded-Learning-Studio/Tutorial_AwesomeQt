---
title: "QSslSocket：加密连接、证书错误和 SSL 后端"
description: "connectToHostEncrypted 把 TCP 和握手排在一起，sslErrors 发完连接为什么会自己断，验证用的主机名怎么定，默认配置里已经有什么，服务端的握手要您自己起。行为对照 Qt 6.9.1 源码。"
classes:
  - QSslSocket
  - QSslConfiguration
  - QSslCertificate
  - QSslKey
  - QSslError
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSslSocket：加密连接、证书错误和 SSL 后端

QSslSocket 是带 TLS 加密的 socket，咱们把它当成 QTcpSocket 用，读写走的还是熟悉的 `write()` 和 `readyRead()`，加密和解密是它在底下替咱们做掉的。走 HTTP 的请求归 QNetworkAccessManager 管，咱们自己写协议、连加密端口，或者要做 TLS 服务端的时候，用的才是 QSslSocket。

它的创建只要几行，您把两个信号接好再连，握手的结果和证书的问题就都有地方落了：

```cpp
#include <QSslSocket>

auto *socket = new QSslSocket(this);
connect(socket, &QSslSocket::encrypted, this, &TlsClient::onEncrypted);
connect(socket, &QSslSocket::sslErrors, this, &TlsClient::onSslErrors);
connect(socket, &QSslSocket::errorOccurred, this, &TlsClient::onError);
socket->connectToHostEncrypted("mirror.example.com", 990);
```

## connectToHostEncrypted 一句排好了 TCP 和握手

您从 QTcpSocket 换过来，调用处只改了一个函数名。它进门就查 SSL 的支持可用不可用，查不过的就会报 “TLS initialization failed”，连接根本出不了发（`qsslsocket.cpp:493–496`）。过了检查它把自动握手的标志定好，随后调的还是 `connectToHost()`（`qsslsocket.cpp:502–509`），所以返回是立刻的，TCP 的连接还在走，TLS 的握手要等连接建立以后才跑。握手跑成了，`encrypted()` 由 TLS 后端发出来的（`qtls_openssl.cpp:854`），从这一刻起您写的读的字节走的都是密文。

有一处是换过来之后您容易忽略的，握手失败不走普通的错误路径完事，证书的错误由 `sslErrors` 报，咱们下一节说它。

## sslErrors 发完，连接为什么自己断掉了

您连一台用自签证书的开发机，日志里的 `sslErrors` 会打出一批错误，跟着 `errorOccurred` 报的是 `SslHandshakeFailedError`，最后等来的是 `disconnected`。咱们对着源码看，这个顺序是后端排出来的：证书验证的错误收集齐之后，`sslErrors` 的信号发出来（`qtls_openssl.cpp:1190–1198`），它的下一步是核对验证模式（`qtls_openssl.cpp:1200–1203`），`AutoVerifyPeer` 在客户端是按 `VerifyPeer` 对待的，只要一个错误都没在放行名单上的话，它报的就是 `SslHandshakeFailedError`，并且把底层的连接断掉（`qtls_openssl.cpp:1209–1216`）。Windows 上的 Schannel 后端是同一套安排（`qtls_schannel.cpp:2258–2272`）。

所以您要连上去，就得在握手的时候告诉 socket 哪些错误是可以放行的。`ignoreSslErrors()` 做的是把“忽略全部”的标志定下来（`qsslsocket.cpp:1794–1797`），错误是照常上报的，只是不再拦您。带名单的版本只放行名单里的错误（`qsslsocket.cpp:1821–1824`），核对是在 `verifyErrorsHaveBeenIgnored()` 里做的，名单外的错误照样把连接断掉（`qsslsocket.cpp:2668–2693`）：

```cpp
void TlsClient::onSslErrors(const QList<QSslError> &errors)
{
    QList<QSslError> expected;
    for (const QSslError &e : errors) {
        if (e.error() == QSslError::SelfSignedCertificate)
            expected.append(e);   // 开发机的自签证书，名单里只放它
    }
    socket->ignoreSslErrors(expected);
}
```

放行的意思是咱们信任了对端机器的证书，放弃了对它的身份核验，中间人把服务器换掉的话咱们是察觉不到的。开发机上用名单方式是可以的，用户机器上跑的正式版本，把自签的 CA 证书装进信任列表（`QSslConfiguration::addCaCertificate()`）比放行错误稳。教材的《HTTPS 连接失败时，怎样向用户解释 TLS 证书错误》把错误枚举和放行的分寸跑过一遍。

## 验证用的主机名可以和连接用的不是同一个

两参版本的 `hostName` 同时用在两处，域名解析用的是它，证书核验用的也是它。核验名没有另设的时候，后端用的是 socket 记下的对端名（`qtls_openssl.cpp:673–675`）。五参的版本多收一个 `sslPeerName`，TCP 连的还是 `hostName`，证书核验用的换成了 `sslPeerName`（`qsslsocket.cpp:522–546`），您经代理或者按 IP 直连一台按域名签发证书的机器，就用它把您的核验名指过去：

```cpp
socket->connectToHostEncrypted("203.0.113.7", 443, "mirror.example.com");
```

匹配的顺序在 `isMatchingHostname()` 里：对端是 IP 地址的话，就去证书的 SAN 里找 IP 条目（`qsslsocket.cpp:3010–3017`），是域名的话就查 CN，再查 SAN 的 DNS 条目（`qsslsocket.cpp:3021–3035`）。您拿 IP 去连一台证书里只有域名的服务器，报的就是 `HostNameMismatch`，内网设备按 IP 访问的，签证书的时候要把 IP 写进 SAN。

## 默认配置已经给了 SecureProtocols 和 AutoVerifyPeer

`QSslConfiguration::defaultConfiguration()` 返回的全局默认里，默认的协议是 `SecureProtocols`（`qsslconfiguration_p.h:50–52`），它涵盖的是 TLS 1.2 和 1.3（`qssl.h:55、59、67`），TLS 1.0 和 1.1 的枚举值挂着废弃标记（`qssl.h:51–58`）。所以 `setProtocol(QSsl::TlsV1_2OrLater)` 这一句，效果和默认是基本重合的，写它更多的目的是把下限说死，您要收紧到 TLS 1.3 就写 `TlsV1_3OrLater`。

验证模式的默认是 `AutoVerifyPeer`（`qsslconfiguration_p.h:52`），四个值里它在客户端是按 `VerifyPeer` 办的（`qtls_openssl.cpp:1200–1203`），在服务端只收证书但不拦您。做双向 TLS 的服务端要强制客户端出示证书，验证模式您就显式写成 `VerifyPeer`。DTLS 的枚举值不能用在 QSslSocket 上，配进去的连接会直接报错（`qsslsocket.cpp:2066–2088`）。

## 服务端的握手要您自己起

客户端有 `connectToHostEncrypted()` 给咱们代劳，服务端的握手必须显式起。`startServerEncryption()` 要求 socket 已经连上、而且还在明文模式，两个条件不满足的时候它只告警不动作（`qsslsocket.cpp:1746–1753`）。常见的接法是继承 QTcpServer，您在 `incomingConnection()` 里拿描述符装进 QSslSocket，本地证书与私钥装进您的配置再调它（`qsslsocket.h:99–116`）：

```cpp
void TlsServer::incomingConnection(qintptr descriptor)
{
    auto *serverSocket = new QSslSocket(this);
    serverSocket->setSocketDescriptor(descriptor);
    serverSocket->setLocalCertificate(cert);
    serverSocket->setPrivateKey(key);
    connect(serverSocket, &QSslSocket::sslErrors, this,
            &TlsServer::onPeerSslErrors);
    serverSocket->startServerEncryption();
}
```

客户端模式对应的版本是 `startClientEncryption()`（`qsslsocket.cpp:1695–1726`），走 STARTTLS 一类连上之后再升级的协议靠的就是它。Qt 6.4 起还有现成的 QSslServer，替您把接新连接、配证书这套流程接好，socket 的 `sslErrors` 也转发到服务器身上（`qsslserver.cpp:287–293`），新写的服务端咱们建议从它进门。

## 两个版本号，一个看运行时一个看编译期

`supportsSsl()` 返回 false 的时候，整个加密功能都是不可用的，`connectToHostEncrypted()` 进门就把您拦下了。它后面跟着的版本号有两个，`sslLibraryVersionString()` 报运行时加载的后端版本（`qsslsocket.cpp:1489–1493`），`sslLibraryBuildVersionString()` 报 Qt 编译时链接的版本（`qsslsocket.cpp:1518–1523`）。入门示例在咱们的开发机上跑，两个都印了 OpenSSL 4.1.1，您机器上打出来是几就是几。

两个版本号不一致的话，加载得起来的话就能工作，不过后端的能力按运行时的版本算，您排查“本地好好的、部署机上握手行为不一样”一类的问题，您把两个都打出来对一遍。Linux 上 `supportsSsl()` 是 false 的话，多数的病因是运行库里缺 OpenSSL，把 `libssl` 装上了就能过。Windows 上 Qt 默认走的是 Schannel，这项检查一般天生就是过的。

## 跑一跑配套的工程

入门示例连的是 `example.com`，您跑它会看到 SSL 的支持状态、默认的配置，跟着是一次 TLS 探测和一次手写的 HTTPS 请求：

```bash
cmake -S src/examples/beginner/04-qtnetwork/05-ssl-tls-beginner -B build/05-ssl-tls-beginner
cmake --build build/05-ssl-tls-beginner
./build/05-ssl-tls-beginner/ssl_tls_beginner
```

```text
=== Demo 1: SSL Support Check ===
  SSL supported: true
  SSL runtime version: "OpenSSL 4.1.1 1 Dec 2026"
  SSL build version: "OpenSSL 4.1.1 1 Dec 2026"

=== Demo 4: SSL Configuration ===
  Default protocol: QSsl::SecureProtocols
  System CA certificates: 226
  Supported ciphers: 60

=== Demo 2: TLS Probe for "example.com" ===
  [OK] Encrypted connection established in -108595457 ms
  Protocol: QSsl::TlsV1_3
  Cipher: "TLS_AES_256_GCM_SHA384" (bits: 256 )
```

CA 的数量、套件的数量和证书的有效期，各台机器、各个日子打出来是不一样的，您以自己终端里的为准。握手耗时的那一行是负数，它是示例里的一个看点：探测函数把局部的 QElapsedTimer 用引用捕获进了 lambda，函数返回之后定时器就没了，握手完成时读到的是失效的栈内存，数字随您的机器而变，您自己写探测代码时，计时器您要跟着 socket 一起放进堆上或者按值捕获。

Demo 3 的 HTTPS 请求会打出 `example.com` 的响应头，咱们跟着会看到一行 `0`，然后等来的是 `RemoteHostClosedError`：

```text
  --- HTTP Response Headers ---
   HTTP/1.1 200 OK
Server: cloudflare
  --- HTTP Response Headers ---
   0
  [Error]: QAbstractSocket::RemoteHostClosedError "The TLS/SSL connection has been closed"
  Connection closed.
```

`0` 是 HTTP 分块传输的最后一块的长度，响应是分批到达的，示例切分的依据是“头一个空行之前是响应头”，结尾的分块长度就被当成了又一组响应头。断开是请求里 `Connection: close` 换来的，咱们看到它就知道属正常的收尾而不是故障。

进阶示例给咱们做的是证书链分析，它连的是 `www.qt.io`，逐张打印链上证书的主体、签发者和指纹，然后对比默认配置和自定义的 TLS 1.3 配置，末了用自定义配置真连一次：

```bash
cmake -S src/examples/advanced/04-qtnetwork/05-ssl-advanced -B build/05-ssl-advanced
cmake --build build/05-ssl-advanced
./build/05-ssl-advanced/05-ssl-advanced
```

```text
Certificate chain length: 4
--- Certificate # 0 | "Leaf (Server)" ---
  Subject CN:   "b984bb61.sni.cloudflaressl.com"
  Issuer CN:    "YE1"
Session cipher: "TLS_AES_256_GCM_SHA384" | Protocol: "TLSv1.3" | Bits: 256
  Result: PASSED - certificate chain is valid.
```

咱们跑出来的链长是四张，站点换证书或者换签发方之后就不是四了，逐张的内容以您跑出来的为准。链上的另外三张是中间签发方，客户端验证时要沿着它走到自己信任的根，缺了中间一张的话验证就断，咱们排查“浏览器能开、程序连不上”一类的问题时，这里是值得看的一处。

## 另见

- [速查：QSslSocket](/cheatsheet/04-qtnetwork/05-ssl-tls)，加密连接、证书错误和配置项的速查卡。
- [手册：QTcpSocket](/beginner/04-qtnetwork/01-tcp-socket)，QSslSocket 底下那层 TCP 的连接、缓冲和断线。
- [手册：QNetworkAccessManager](/beginner/04-qtnetwork/03-network-access-manager)，走 HTTP 时您该用的入口。
- [教程：HTTPS 连接失败时，怎样向用户解释 TLS 证书错误](/gui/19-network-and-web/03-tls-certificate-errors)，证书错误的枚举、默认拦截和按名单放行。
- [文档：QSslSocket（Qt 6）](https://doc.qt.io/qt-6/qsslsocket.html)，[QSslConfiguration](https://doc.qt.io/qt-6/qsslconfiguration.html)，[QSslCertificate](https://doc.qt.io/qt-6/qsslcertificate.html)，[QSslError](https://doc.qt.io/qt-6/qsslerror.html)，[QSslKey](https://doc.qt.io/qt-6/qsslkey.html)。
