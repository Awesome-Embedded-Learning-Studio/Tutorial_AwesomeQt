---
title: "QMqttClient：连接、订阅和 QoS 的几个落点"
description: "连接没建好时订阅和发布悄悄失败，客户端标识符会替您生成，消息到达走两条信号，Broker 把 QoS 降了下来怎么办，messageSent 到底在哪个握手步骤发出。行为对照 Qt 6.9.1 源码。"
classes:
  - QMqttClient
  - QMqttSubscription
  - QMqttTopicFilter
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QMqttClient：连接、订阅和 QoS 的几个落点

QMqttClient 是 QtMqtt 模块的核心类，管着您的 MQTT 客户端从连接到收发的完整生命周期，订阅和发布的函数都在它身上。订阅成功以后拿到的订阅对象是 QMqttSubscription，它是这个客户端的附属品，而 Broker 回来的每条消息则装在 QMqttMessage 里交给您，它们自己是不会发起连接的。

创建的时候，您写的是地址和端口，然后调了一次连接：

```cpp
#include <QMqttClient>

auto *client = new QMqttClient(this);
client->setHostname("localhost");
client->setPort(1883);
connect(client, &QMqttClient::connected, this, &TelemetryPanel::onConnected);
client->connectToHost();
```

构建的时候您要在 `find_package` 里带上 `Mqtt` 组件，链接的库就是 `Qt6::Mqtt`。其实它是附加模块，装 Qt 的时候您要单独把它勾选上。

## 连接还没建好，subscribe 和 publish 直接给您失败

您把订阅的代码写在了构造函数里，紧跟着调了 `connectToHost()`，一跑就发现日志里打出的是订阅失败，而话题名和 QoS 检查了都没有问题。原因就出在顺序上了，连接是异步的，`connectToHost()` 调完立即返回了，`Connected` 状态要等 Broker 回了 CONNACK 才有。

未连接的时候两个函数既不排队也不缓存，直接失败给您看。`subscribe()` 检查了状态，您传的不是 `Connected`，返回给您的就是空指针（`qmqttclient.cpp:403`），`publish()` 同样做了检查，返回的是 -1（`qmqttclient.cpp:472–477`）。您的代码里要是没有对着返回值做判断，一次调用就无声地过去了。

所以订阅和发布的代码要挂在 `connected()` 信号后面，或者您自己盯着 `stateChanged` 再动手。

## connectToHost 连着调两次，第二次悄悄忽略了

界面上有重连按钮的话，用户连按了两下，您会担心客户端把两条 CONNECT 都发出去。源码在入口就挡住了：状态是 `Connecting` 时直接返回，只打了一条调试日志说请求正在进行（`qmqttclient.cpp:542–545`），状态已经是 `Connected` 的时候也返回了，说已连接、把请求拒绝了（`qmqttclient.cpp:546–549`）。两条路径都是不发信号的，您的重连逻辑什么回执也收不到。

您要做点按钮重连的功能，判断就写在您自己的这边，状态是 `Disconnected` 的时候才调 `connectToHost()`。

## 客户端标识符不设，Qt 替您生成了

按照 MQTT 规范的要求，每个客户端都得带一个标识符的，您没有调过 `setClientId()` 的时候，构造函数里已经悄悄造好了一个：拿 `QUuid::createUuid()` 出一个 UUID，去掉了花括号和连字符，截成了 23 个字符（`qmqttclient.cpp:1022–1027`），正好是规范允许的最大长度。`clientId()` 读回来的就是它。

两个进程同时连着一个 Broker、又都忘了设标识符的话，UUID 让它们几乎不可能重名了。您要 Broker 上按标识符认客户端，那这一句 `setClientId()` 是不能省的，同一个标识符被两个连接同时用时怎么处理是 Broker 的事，各家的做法不一样。

## 默认值看清了：60 秒心跳、3.1.1、干净会话

构造出来的客户端带着三个默认值，都在私有类里写成了初始化值：心跳间隔 `keepAlive` 是 60 秒，协议版本定的是 MQTT 3.1.1，`cleanSession` 定的值是真（`qmqttclient_p.h:41–52`）。咱们把它列在这里：

| 项 | 默认值 | 换法 |
| --- | --- | --- |
| 协议版本 | `MQTT_3_1_1`（枚举值 4） | `setProtocolVersion(QMqttClient::MQTT_5_0)`（`qmqttclient.h:61–62`） |
| 心跳间隔 | 60 秒 | `setKeepAlive(秒数)` |
| 会话 | `cleanSession` 为真 | `setCleanSession(false)` |

协议版本值得咱们多说一句。MQTT 5.0 的那些附加属性，订阅属性、发布属性和原因码之类的，源码里每一处都判断了版本是 `MQTT_5_0` 才编码进报文的（`qmqttconnection.cpp:341`、`qmqttconnection.cpp:455`），您在 3.1.1 下传进去的属性会被静默丢掉。您的 Broker 支持 5.0 的话，版本这一句您就写在连接以前。

## 消息到达走两条信号，客户端的每包必发

收消息的时候您会发现有两个地方都能接：QMqttClient 有一个 `messageReceived`，QMqttSubscription 也有一个同名的。一条 PUBLISH 报文解析完了，两条都要发了。客户端的 `messageReceived` 在解析完报文的位置直接发出（`qmqttconnection.cpp:1645`），不管消息匹配不匹配您现有的任何订阅。然后代码再遍历您的活跃订阅，把匹配的挑了出来，逐个发订阅对象自己的 `messageReceived`（`qmqttconnection.cpp:1650–1657`）。

这里有个容易被忽视的细节，客户端信号带的参数是消息内容和话题名，订阅信号带的却是一个完整的 QMqttMessage，里面带了 QoS、retain 标志和属性。您要判断收到的消息是不是 retained 的，就得从订阅对象的信号接。

同一个话题订阅两次会怎样？第二次调用并没有发新的 SUBSCRIBE 报文，源码查了活跃订阅表，找到了就返回同一个实例（`qmqttconnection.cpp:468–470`），`subscribe()` 的注释里也写明了客户端是订阅的拥有者（`qmqttclient.cpp:391–393`）。所以您对同一个话题拿到两个指针到处用，它们其实是同一个对象，消息也就不会因此收双份了。

话题通配符的匹配是这个客户端自己在本地做的：`#` 匹配了任意多层，`+` 匹配的是单层，`#` 还把父级话题自己也算了进去（`qmqtttopicfilter.cpp:208–211`）。另有一处您要知道，过滤器是 `+` 或 `#` 开头的通配时，`$` 开头的系统话题默认不参与匹配（`qmqtttopicfilter.cpp:200–205`），您想收 Broker 的 `$SYS` 数据，过滤器就要写全名了。

## Broker 回的 QoS 比您要的低，qosChanged 会告诉您

您用 QoS 2 订阅了一个话题，跑起来以后发现收到的消息 QoS 是 1。其实这不是客户端自作主张降级，SUBACK 报文里 Broker 写回了它实际授权的等级，源码收到以后拿它和您请求的比了比，不一样就把订阅对象的 QoS 改掉，发出了 `qosChanged`（`qmqttconnection.cpp:1518–1521`），注释里也说明 Broker 支持的等级可能低于请求（`qmqttconnection.cpp:1516–1517`）。

您对投递等级有要求的话，连这个信号记下实际生效的等级，不要只信自己传进去的那个数。消息的最终可靠性由发布和订阅两段里较低的一段决定，这是 MQTT 规范的分段协商，客户端这边忠实地照 SUBACK 执行了。

## messageSent 不看您传的 QoS，看握走到了哪一步

您用 QoS 0 发布了一条消息，等着 `messageSent` 来给您确认，结果它一直不来。这个信号发出的位置不在发布函数里，在握手的回程上：QoS 1 的消息要等 PUBACK 回来才发（`qmqttconnection.cpp:1747–1748`），QoS 2 的要等完整四步走完、收到了 PUBCOMP 才发（`qmqttconnection.cpp:1730–1731`）。QoS 0 的消息报文里根本没有报文标识符，源码也不会为它登记待确认的条目（`qmqttconnection.cpp:385–387`），所以 QoS 0 永远没有 `messageSent`。

您想在中途看到进度，就连 `messageStatusChanged` 好了，它的状态随握手推进：QoS 2 收到 PUBREC 的时候是 `Received`（`qmqttconnection.cpp:1743–1744`），收到 PUBREL 的时候是 `Released`（`qmqttconnection.cpp:1719–1720`），收到了 PUBCOMP 才是 `Completed`（`qmqttconnection.cpp:1730`）。发布函数返回的标识符就是配对用的钥匙，哪条消息确认到了，咱们拿 id 去对。

所以 QoS 0 是发出即忘，您要在程序里知道它发出去了，那您得靠 QoS 1 起。但是高频的小数据您就用 QoS 0，它省掉的正是这一来一回。

## 干净会话关掉，重连以后有个信号告诉您订阅回来了

`cleanSession` 默认定的是真，每次连接 Broker 都被当作了全新会话，断开以后订阅就没了。您把它设成假，Broker 在重连时会恢复上次的订阅，CONNACK 里的会话标志是 1 的话，源码就发出了 `brokerSessionRestored()`（`qmqttconnection.cpp:1407–1411`）。

这个信号到的时候订阅已经在了，您不用重新调 `subscribe()`，不过活跃订阅表在客户端这边是新建的，Broker 推来的消息客户端照收。您要持久会话的功能，就把 `setCleanSession(false)` 写在了连接以前，连上 `brokerSessionRestored` 做界面上的状态恢复。

## 对象析构的时候，连接替您收了尾

您把客户端挂在某个窗口上，窗口关了对象销毁，这时 TCP 连接还开着的话会不会漏？析构函数检查了内部状态，已连接的话就立起销毁标记，再调了一次 `disconnectFromHost()`（`qmqttclient.cpp:325–332`）。所以断开的 DISCONNECT 报文会发出去，不用您手写清理代码。

要注意的是断开是异步的，析构以后那些收尾报文发没发完就不一定了，您的日志里可能看不到。要严格保证 Broker 收到了退订和断开的报文，您就在关窗口以前自己显式调 `unsubscribe()` 和 `disconnectFromHost()`，把顺序交给您控制的代码。

## 另见

- [速查：QMqttClient](/cheatsheet/05-other-modules/09-qtmqtt)，创建、连接、订阅、发布和 QoS 的速查卡。
- [手册：Qt WebSocket 服务端](/beginner/05-other-modules/19-qtwebsockets-server)，另一套消息推送通道的用法。
- [手册：Modbus 总线](/beginner/05-other-modules/08-qtserialbus-modbus)，工业现场另一条常用的总线协议。
- [教程：在 Qt MQTT 订阅界面分清历史值、当前值与离线状态](/gui/20-devices-and-field-data/04-mqtt-history-current-offline)，retain 标志和断线离线的实测。
- [文档：QMqttClient（Qt 6）](https://doc.qt.io/qt-6/qmqttclient.html)，[QMqttSubscription](https://doc.qt.io/qt-6/qmqttsubscription.html)，[QMqttTopicFilter](https://doc.qt.io/qt-6/qmqtttopicfilter.html)。
