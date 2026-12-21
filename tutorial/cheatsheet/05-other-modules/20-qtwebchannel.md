---
title: "QWebChannel 速查"
description: "QWebChannel 怎么注册对象、页面里怎么接线、怎么调方法、怎么读写属性和接信号、不用 WebEngine 时传输层怎么包，笔者按用法逐个讲。"
classes:
  - QWebChannel
  - QWebChannelAbstractTransport
  - QWebEnginePage
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QWebChannel 速查

QWebChannel 是把 C++ 对象暴露给页面 JavaScript 的通道，您注册一个 QObject，页面里的脚本就能读它的属性，调它的方法，接它的信号。笔者在本页按用法把 API 讲一遍，开头是注册和接线的写法，往后依次是方法、属性、信号还有自定义传输的用法。它的行为为什么会这样，笔者放在了手册页里，本页您只看怎么用。

## 注册对象，接进页面

您创建一个 QWebChannel，您给对象起个名字注册进去，再把它挂到您的 QWebEnginePage 上，页面里就有了您的 `qt.webChannelTransport`：

```cpp
#include <QWebChannel>
#include <QWebEngineView>

QWebChannel channel;
ChatBackend backend;
channel.registerObject(QStringLiteral("backend"), &backend);

QWebEngineView view;
view.page()->setWebChannel(&channel);
view.load(QUrl("qrc:/index.html"));
```

页面那边的 HTML 要引入 qwebchannel.js，源码树里它放在 `qtwebchannel/examples/webchannel/shared/` 的目录下，部署时您把它和前端放一起就行。对象的存活期要盖住通道的使用期，通道还挂着的时候您把对象删了，页面再调就是悬空的指针。

## 页面接线：new QWebChannel

页面里的连接您走的是同一个套路，传输对象传 `qt.webChannelTransport`（WebEngine 内部的通道），或者传一个 WebSocket（外部浏览器打开的页面）：

```javascript
new QWebChannel(qt.webChannelTransport, function(channel) {
    var backend = channel.objects.backend;  // 注册时的名字
});
```

回调触发之后 `channel.objects` 里才是您的对象，在这之前您访问它拿到的都是空的。

## 调方法：回调或 await

您的 Q_INVOKABLE 方法和 public slots 都能从页面调，返回值是不直接给的，您传一个回调当最后一个参数，或者您不带回调、直接拿 Promise：

```javascript
backend.greet("Qt", function(result) {
    console.log(result);            // C++ 的返回值
});
var s = await backend.greet("Qt");  // 同样的效果
```

您不带回调也不 await 的话，赋值拿到的是 undefined，因为调用是异步的。

## 读写属性

注册对象的 Q_PROPERTY 您在页面里都能读，照字段的用法直接用。写回去的时候，属性要您声明 WRITE 或 MEMBER 才生效：

```javascript
console.log(backend.counter);   // 读，走属性缓存
backend.counter = 42;           // 写，发 setProperty 消息回 C++
backend.counterChanged.connect(function(v) {
    console.log("新值", v);      // C++ 端 emit NOTIFY 后到这里
});
```

咱们在 C++ 端改了值要 `emit` NOTIFY 信号，页面的缓存才会刷新，您省掉 NOTIFY 的话，属性只有头一次拿得到的值。

## 接信号

C++ 的信号一股脑全暴露，您在页面上用 `connect` 挂回调：

```javascript
backend.messageReceived.connect(function(from, text) {
    appendLog(from + ": " + text);
});
```

这是 C++ 向页面推数据的主路，参数会按顺序传进您的回调，咱们就拿它做推送。

## 自定义传输层

不用 WebEngine 的话，您继承 QWebChannelAbstractTransport 包一层 QWebSocket，然后您把它交给 `connectTo()`：

```cpp
class WsTransport : public QWebChannelAbstractTransport {
    void sendMessage(const QJsonObject &msg) override {
        socket->sendTextMessage(QString::fromUtf8(
            QJsonDocument(msg).toJson(QJsonDocument::Compact)));
    }
};
// socket->textMessageReceived 里解析完 emit messageReceived(json, this);
channel.connectTo(new WsTransport(socket, this));
```

`sendMessage` 管的是发，`messageReceived` 管的是收，您把这两样都给全了，您的页面就能连，什么样的浏览器都行。

## 另见

- [手册：QWebChannel](/beginner/05-other-modules/20-qtwebchannel)，Promise 的来历、WRITE 缺失的后果、qt.webChannelTransport 的注入点。
- [文档：QWebChannel（Qt 6）](https://doc.qt.io/qt-6/qwebchannel.html)，[QWebChannelAbstractTransport](https://doc.qt.io/qt-6/qwebchannelabstracttransport.html)。
