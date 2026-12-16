---
title: "HTTPS 连接失败时，怎样向用户解释 TLS 证书错误"
description: "咱们在回环上配一张自签证书做握手实验，把证书错误的枚举、默认拦截和按名单放行逐一跑出来，再商量给用户的提示语怎么写、什么时候可以放行。"
current_status:
  title: 示例有试跑记录
  detail: 第 19 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# HTTPS 连接失败时，怎样向用户解释 TLS 证书错误

用户在界面上看到的往往只有一行“连接失败：证书错误”，他接着怎么办，决定权其实在您手里。咱们这篇把证书错误亲手做出来看：桌面工具连内网设备的时候，自签证书是常见的配置，Qt 默认就会把这样的握手拦下来，拦下的理由和放行的办法都在 `QSslSocket::sslErrors()` 信号里。您带着前两篇的 net-lab 跑法就够了，加密 socket 的读写跟普通 socket 是一样的。等您读完，错误枚举您能对上号，给用户的提示语您能写出几种候选，放不放行您也有了一个站得住的立场。

## 给服务端配一张自签证书

证书咱们用 openssl 现做一张，CN 写的是 127.0.0.1，SAN 也给了同一个地址：

```bash
openssl req -x509 -newkey rsa:2048 -keyout key.pem -out cert.pem \
    -days 30 -nodes -subj "/CN=127.0.0.1" \
    -addext "subjectAltName=IP:127.0.0.1"
```

服务端这边用的类是 `QSslServer`，它是 `QTcpServer` 的 TLS 版，文档页上标注的提供版本是 Qt 6.4，笔者核对过这一页。配置其实就两行，证书与私钥都是装进 `QSslConfiguration` 里去的：

```cpp
QSslConfiguration conf = QSslConfiguration::defaultConfiguration();
conf.setLocalCertificate(loadCert());
conf.setPrivateKey(loadKey());
server->setSslConfiguration(conf);
server->listen(QHostAddress::LocalHost);
```

这里用到的还是 `QtNetwork` 模块，TLS 的活交给它的后端，本机打印出来的后端是 openssl。授权咱们接着前两篇的口径说，Qt Network 的模块页给了商业许可与 LGPL 第 3 版、GPL 第 2 版的开源途径，用 OpenSSL 的许可例外也写在了同一页上，出处还是文末的模块页。行为说明咱们取自 doc.qt.io 的对应页，笔者逐页打开过，枚举值另对了 Qt 6.9.1 的 qsslerror.h，代码在 Qt 6.12.0 的 Linux 上编译运行，输出是原样贴出来的。

## 默认是拦下的

客户端这边咱们用 `connectToHostEncrypted()` 连上去，错误信号连的是一个最朴素的打印：

```cpp
connect(socket, &QSslSocket::sslErrors, socket,
        [](const QList<QSslError>& errors) {
            for (const QSslError& e : errors)
                qInfo().noquote() << "sslError" << int(e.error())
                                  << e.errorString()
                                  << e.certificate().subjectInfo(
                                         QSslCertificate::CommonName);
        });
```

第一轮咱们什么都不做，让它按默认的路子走完，输出就贴在下面了，端口随机器而异：

```text
supportsSsl = true backend "openssl"
TLS 服务端就绪，端口 45753
=== 尝试 默认不忽略 ===
sslError 9 The certificate is self-signed, and untrusted
  证书 CN = "127.0.0.1"
socket error 13 The certificate is self-signed, and untrusted
```

咱们把数字对上号。9 对应的是 `SelfSignedCertificate`，13 对应的是 `SslHandshakeFailedError`，两组枚举值咱们按 Qt 6.9.1 的 qsslerror.h 与 qabstractsocket.h 核对过。QSslSocket 的文档页写得明白，`sslErrors()` 发出之后您要是不调 `ignoreSslErrors()`，连接就被断开了，这轮输出正是它的样子，握手是没走通的，`encrypted()` 信号也没有到您这里来。同一页还有一句加粗的警告，大意是要让用户看一眼报出来的错误，等用户确认了才能忽略，您要是不看内容就忽略，那是最可能给程序带来安全风险的，这句话咱们建议您抄进自己的代码注释里。

## 按名单放行

第二轮咱们把放行写成名单，只挑 CN 对得上的自签名一项：

```cpp
QList<QSslError> expected;
for (const QSslError& e : errors)
    if (e.error() == QSslError::SelfSignedCertificate)
        expected.append(e);
socket->ignoreSslErrors(expected);
qInfo() << "只把自签名一项加进了忽略名单";
```

第二轮的输出咱们贴在这里：

```text
=== 尝试 按名单忽略 ===
sslError 9 The certificate is self-signed, and untrusted
  证书 CN = "127.0.0.1"
只把自签名一项加进了忽略名单
encrypted 握手完成
收到回声 pong: ping
```

同一个错误报了出来，握手却走完了，`encrypted()` 到了，`ping` 也换回了 `pong`。名单里放行的是错误加证书的组合，QSslSocket 文档页的示例就是这么写的，换了一张证书这套名单就失效了，这正是它的好处，放行的是您验过身份的设备，而不是“自签名一律放行”的口子。您要是调的是不带参数的 `ignoreSslErrors()`，名单就变成了所有错误，错误列表里要是混进了 `HostNameMismatch` 这样的条目，您也一并放过去了，风险的差别就在这里。

## 提示语怎么写，放不放继续

错误枚举常见的就是几类，`CertificateExpired` 对应的是 6，`CertificateNotYetValid` 对应的是 5，`HostNameMismatch` 对应的是 22，`SelfSignedCertificate` 对应的是 9，全表在 QSslError 的文档页上，咱们按 6.9.1 的源码又核了一遍。给用户的话笔者试写了三档。直接转述错误的写法是“SSL 对等端证书无效”，用户读不出任何行动的线索。说清楚发生了什么的写法是“设备的证书不是权威机构签发的，如果它就是您要连的内网设备，可以继续”，信息量就出来了。把决定权交回去的写法，是列出证书的 CN 和有效期，再给您配一个“继续连接”的按钮，这已经是在替用户做安全判断了。

咱们对放不放继续是有立场的，立场落在对端是谁的问题上。公共互联网的服务遇到证书错误的时候，咱们不该给继续按钮，错误可能说明的是有人在中间，放行等于把加密通道交给一个来历不明的对端，浏览器对公网证书错误给的是警告而不是便门，走的也是同一个道理。用户自己装配的内网设备就不同了，自签证书是它的常态，再给您一个“信任当前设备”的继续按钮，配合上面的按证书忽略名单，咱们既不把用户堵在门外，也没有把放行扩大到所有的主机上。QSslSocket 的文档页写的正是这套要求，错误要拿给用户看、忽略要拿到用户的确认，咱们把它落成了按钮的语义。

您要是想亲眼看 `HostNameMismatch`，把证书的 CN 换成对不上的名字再跑一轮就是了，按文档的口径，输出里会多出值为 22 的一条，这一轮笔者没有单独跑过，您动手的时候正好验证。

## 官方文档参考

- [Qt 文档 · QSslSocket](https://doc.qt.io/qt-6/qsslsocket.html)：`sslErrors()` 的默认拦截、`ignoreSslErrors()` 两种形态与那句加粗的安全警告，笔者核对的是当前 6.12 系文档。
- [Qt 文档 · QSslError](https://doc.qt.io/qt-6/qsslerror.html)：错误枚举全表，每个错误带数值与含义。
- [Qt 文档 · QSslServer](https://doc.qt.io/qt-6/qsslserver.html)：TLS 版的 `QTcpServer`，Qt 6.4 起提供，握手超时与信号的说明都在这一页。
- [Qt 文档 · Qt Network](https://doc.qt.io/qt-6/qtnetwork-index.html)：模块许可与 OpenSSL 例外的出处页。
