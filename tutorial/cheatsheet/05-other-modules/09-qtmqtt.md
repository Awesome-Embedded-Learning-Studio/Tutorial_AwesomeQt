---
title: "QMqttClient 速查"
description: "QMqttClient 怎么创建、怎么连接 Broker、怎么订阅话题收消息、怎么发布和选 QoS，笔者按用法逐个讲。"
classes:
  - QMqttClient
  - QMqttSubscription
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QMqttClient 速查

QMqttClient 管着您的 MQTT 客户端的连接、订阅和发布，笔者在本页按用法把它的 API 讲一遍。它的表现为什么会这样、哪一步会悄悄失败，笔者都放在了手册页里，本页您只看怎么用。

## 创建，连同最常改的几个参数

创建的时候把父对象传给您指定的窗口，客户端就归它管了，地址和端口是两个属性：

```cpp
#include <QMqttClient>

auto *client = new QMqttClient(this);
client->setHostname("localhost");
client->setPort(1883);
client->setProtocolVersion(QMqttClient::MQTT_5_0);   // 默认是 MQTT_3_1_1
client->setClientId("qt-panel-01");                  // 不设的话 Qt 会替您生成一个
```

协议版本、心跳间隔和干净会话都有默认值的，版本定的是 3.1.1，心跳定的是 60 秒，`cleanSession` 定的值是真。这些参数您要改就写在 `connectToHost()` 以前，连接之后再改是不生效的。构建的时候您在 `find_package` 里带上 `Mqtt`，链接的库就是 `Qt6::Mqtt`。

## 连接，结果从信号来

连接是异步的，`connectToHost()` 调完立即返回了，成功和失败都从信号通知您：

```cpp
connect(client, &QMqttClient::connected, this, &TelemetryPanel::onConnected);
connect(client, &QMqttClient::disconnected, this, &TelemetryPanel::onDisconnected);
connect(client, &QMqttClient::stateChanged, this,
        [](QMqttClient::ClientState state) {
    qDebug() << "状态:" << state;
});

client->connectToHost();
```

`connected()` 和 `disconnected()` 是您最常用的两个钩子，`stateChanged(ClientState)` 带了完整的状态枚举，`Connecting`、`Connected`、`Disconnected` 都装在了里面。连接出错您就连 `errorChanged(ClientError)`。断开用的是 `disconnectFromHost()`，同样要等信号给您结果。

## 订阅话题，收消息连客户端的信号

连接成功了才能订阅，同一个话题上您还可以用通配符，`+` 匹配的是单层，`#` 帮您匹配多层：

```cpp
auto *sub = client->subscribe(QMqttTopicFilter("device/+/telemetry"), 1);
if (!sub)
    qWarning() << "订阅失败，客户端还没连上";

connect(client, &QMqttClient::messageReceived, this,
        [](const QByteArray &message, const QMqttTopicName &topic) {
    qDebug() << topic.name() << message;
});
```

`subscribe()` 返回给您的是一个 QMqttSubscription 指针，客户端没连接的时候它返回空指针，您要接住了判断。同一个话题您订阅两次，拿到的是同一个实例，消息也就不会收双份了。收消息最省事的就是连客户端的 `messageReceived`，参数是消息内容和实际的话题名，而订阅对象自己也有一个 `messageReceived`，带的却是完整的 QMqttMessage，里面能读到您要的 QoS 和 retain 标志。Broker 授权的 QoS 比您请求的低时，订阅对象会发 `qosChanged` 告诉您。

退订用的是 `unsubscribe(QMqttTopicFilter("device/+/telemetry"))`，参数照您订阅时写的过滤器来。

## 发布消息，QoS 三档按需选

您发布的时候用 `publish()`，要给的话题、内容、QoS 和是否 retain 四样都在参数里了，返回给您一个报文标识符：

```cpp
qint32 id = client->publish(QMqttTopicName("device/sensor01/telemetry"),
                            QByteArray("23.5"), 1, false);
if (id < 0)
    qWarning() << "发布失败，客户端还没连上或 QoS 超过 2";
```

客户端没连接或者 QoS 超过了 2 的时候返回 -1，您要接住判断。三档 QoS 的差别是投递保证，咱们列在这里：

| QoS | 保证 | 确认信号 |
| --- | --- | --- |
| 0 | 最多一次，发出即忘 | 没有 `messageSent` |
| 1 | 至少一次，可能重复 | 收到 PUBACK 发 `messageSent` |
| 2 | 恰好一次，四步握手 | 收到 PUBCOMP 发 `messageSent` |

中途的进度您连 `messageStatusChanged(id, status, properties)` 看，QoS 2 会依次走到 `Received`、`Released`、`Completed` 的，拿发布返回的 id 去对就行。高频的小数据您用 QoS 0，状态告警您用 QoS 1，计费和指令就上 QoS 2 了。

## 会话与收尾

`setCleanSession(false)` 让 Broker 在重连时恢复上次的订阅，恢复成功的时候客户端发 `brokerSessionRestored()`，这时您就不用重新订阅了。对象析构的时候会自动断开还在的连接，要严格保证退订和断开的报文发了出去，您就在关闭以前显式调 `unsubscribe()` 和 `disconnectFromHost()`。

## 另见

- [手册：QMqttClient](/beginner/05-other-modules/09-qtmqtt)，连接没建好时订阅发布悄悄失败、消息到达走两条信号、Broker 降 QoS 和 messageSent 的握手时机。
- [文档：QMqttClient（Qt 6）](https://doc.qt.io/qt-6/qmqttclient.html)，[QMqttSubscription](https://doc.qt.io/qt-6/qmqttsubscription.html)。
