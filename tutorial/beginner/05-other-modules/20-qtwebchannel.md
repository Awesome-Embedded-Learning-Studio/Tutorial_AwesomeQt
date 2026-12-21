---
title: "QWebChannel：把 C++ 对象暴露给 JavaScript"
description: "注册对象时暴露出去的是哪几样，JS 里调方法拿到的是 Promise，属性从 JS 写回去要 WRITE，qt.webChannelTransport 是怎么来的，不用 WebEngine 时传输层怎么自己写。行为对照 Qt 6.9.1 源码。"
classes:
  - QWebChannel
  - QWebChannelAbstractTransport
  - QWebEnginePage
  - QWebEngineView
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QWebChannel：把 C++ 对象暴露给 JavaScript

QWebChannel 管的，是 C++ 对象和页面 JavaScript 的互通。您把一个 QObject 注册进通道，页面里的脚本就能读它的属性，调它的方法，接它的信号。相邻的分工，咱们这样摆：QWebSocketServer 递给您的只是一条裸套接字，消息格式要您自己定，而 QWebChannel 把注册、序列化和消息路由都包掉了，您的页面那边只要一份 qwebchannel.js。

两边的接线您看一遍就明白了：

```cpp
#include <QWebChannel>
#include <QWebEngineView>

QWebChannel channel;
ChatBackend backend;                        // 一个普通的 QObject 子类
channel.registerObject(QStringLiteral("backend"), &backend);

QWebEngineView view;
view.page()->setWebChannel(&channel);       // 页面里从此有了 qt.webChannelTransport
view.load(QUrl("qrc:/index.html"));
```

## registerObject 暴露出去的是哪几样

您在 C++ 里写的类，注册之后不是整个都被送进页面的，能被 JavaScript 看到的只有三样。属性要您声明成 Q_PROPERTY 才露面，方法要标了 Q_INVOKABLE、或者写在 public slots 里才调得到，信号倒是一股脑全过去的。咱们看注册这一步，它本身是很薄的，`registerObject()` 只是把您的标识符和指针转发给内部的 QMetaObjectPublisher（`qwebchannel.cpp:175–178`），真正决定暴露面的活是它在包装对象时按元对象的信息干的。

标识符是您注册时起的那个字符串，您的页面凭它拿对象，`channel.objects.backend` 对应的就是您的 `registerObject(QStringLiteral("backend"), &backend)`。所以标识符和对象存活期都要您自己看住，通道还挂着的时候对象删了，页面再调就是悬空的指针。

信号接回页面用的是 `connect`，您传一个函数进去当回调（`qwebchannel.js:252–258`）。C++ 那边 `emit` 的时候，QMetaObjectPublisher 会把信号包成一条 JSON 消息发给各个连着的传输层（`qmetaobjectpublisher.cpp:654–663`），您的回调就被触发了。这是 C++ 向页面推数据的主路，您不用让 JS 轮询属性的值。

## JS 里调方法拿到的是 Promise，不是返回值

您在页面里写 `var s = backend.greet("Qt")`，打印出来看到的是 undefined，可方法在 C++ 里明明返回了字符串。缘由是调用天然就是异步的，页面和 C++ 之间隔着的那层传输，哪怕是 WebEngine 的内部管道也是进程间的通信。qwebchannel.js 的做法是，您没传回调的时候，它就把 `resolve` 包成一个 Promise 交给您（`qwebchannel.js:357–360`），消息通过 `webChannel.exec` 发了出去（`qwebchannel.js:364`），C++ 处理完再把结果回给您的 Promise。

所以拿返回值您有两条路，一是您传一个回调函数当最后一个参数，二是您写上一句 `await backend.greet("Qt")`，返回值就在 `s` 里了。您要是按同步调用的思路写，赋值拿到的是 undefined。

## 从 JS 写属性回去，属性得有 WRITE

您在页面里写 `backend.counter = 42`，C++ 那边的值却没有变。属性的 setter 在页面这边只干两件事，把新值塞进本地的属性缓存，再发一条 setProperty 的消息出去（`qwebchannel.js:413–423`）。C++ 端收到后走的是 `QMetaObjectPublisher::setProperty()`，里面走的是 `QMetaProperty::write()`，属性没声明 WRITE 的话 write 返回假，您的控制台里就只剩一条警告（`qmetaobjectpublisher.cpp:643–649`），值是进不去的。咱们想让页面改 C++ 的状态，Q_PROPERTY 里的 WRITE 或者 MEMBER 都得写上。

反方向的推送靠的是 NOTIFY。咱们在 C++ 里改了值再 `emit` 属性的 NOTIFY 信号，信号发出了，随后 QMetaObjectPublisher 把它截住了，把消息发给连着的传输层（`qmetaobjectpublisher.cpp:654–663`），页面的属性缓存跟着刷新。您省掉 NOTIFY 的话，页面只有头一次拿得到的值，之后的变化是收不到的。

## qt.webChannelTransport 是 setWebChannel 注入的

您在页面里写 `new QWebChannel(qt.webChannelTransport, ...)` 报了 qt 未定义，多数时候是您没调 `setWebChannel()`。这个全局对象是 QWebEnginePage 装通道的时候注入的，通道的通信走 Chromium 的 IPC，在页面的 JS 环境里就以 `qt.webChannelTransport` 这个名字露出来（`qwebenginepage.cpp:1101–1105`、`1110`）。

还有一处是源码注释里写明的，一个页面装得下的通道只有一个，哪怕您是在另一个 JS world 里再 `setWebChannel()` 一次，已经装上的也会被卸掉（`qwebenginepage.cpp:1104–1105`）。所以您想给不同的页面配不同的通道，您就一个 QWebEnginePage 配一个 QWebChannel，您别想在同一个页面上叠两个。

## 不用 WebEngine，传输层自己写

您的嵌入式设备跑不动 Chromium，或者您的页面要放在外部浏览器里打开，QWebChannel 的传输是可换的。抽象类 QWebChannelAbstractTransport 一共只要您给两样，一个纯虚的 `sendMessage()` 负责把 QJsonObject 发出去，一个 `messageReceived` 信号负责把收到的 JSON 递回来（`qwebchannelabstracttransport.h:21`、`24`）。咱们继承它包一层 QWebSocket，您在 `sendMessage` 里调 `sendTextMessage()`，在 `textMessageReceived` 里您解析完再 `emit messageReceived`，十几行就写完了。

写好的传输对象交给 `connectTo()`，它把 `messageReceived` 连到 publisher 的 handleMessage 上，您的消息就进了解析的流程（`qwebchannel.cpp:291–303`），连接断开时您用 `disconnectFrom()` 拆干净（`qwebchannel.cpp:310–321`）。页面那边的 qwebchannel.js 在源码树里放在 `qtwebchannel/examples/webchannel/shared/` 下，您部署的时候把它和前端一起发就行，传输层传给 `new QWebChannel()` 的可以是任何实现了收发的对象，WebSocket 只是常见的一种。

## 另见

- [速查：QWebChannel](/cheatsheet/05-other-modules/20-qtwebchannel)，注册对象、页面接线、调方法、读写属性和自定义传输的速查卡。
- [手册：QWebSocketServer](/beginner/05-other-modules/19-qtwebsockets-server)，自己拿套接字搭服务时的握手与广播。
- [手册：QtWebEngine](/beginner/05-other-modules/21-qtwebengine)，内嵌 Chromium 的页面容器。
- [教程：用 Qt WebChannel 与受信页面交换数据，缩小可调用的接口范围](/gui/19-network-and-web/10-webchannel-trusted-page)，窄桥对象的写法。
- [文档：QWebChannel（Qt 6）](https://doc.qt.io/qt-6/qwebchannel.html)，[QWebChannelAbstractTransport](https://doc.qt.io/qt-6/qwebchannelabstracttransport.html)，[QtWebChannel 模块](https://doc.qt.io/qt-6/qtwebchannel-index.html)。
