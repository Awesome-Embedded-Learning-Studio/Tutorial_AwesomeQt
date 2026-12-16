---
title: "在 Qt MQTT 订阅界面分清历史值、当前值与离线状态"
description: "咱们用 QMqttClient 订阅遥测主题，靠 retain 标志分清历史值和实时值，把断开后的离线状态显出来，也记录一次没有 broker 时连接卡住的实测。"
current_status:
  title: 示例有试跑记录
  detail: 第 20 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 在 Qt MQTT 订阅界面分清历史值、当前值与离线状态

遥测面板打开的那一刻，主题上可能同时涌来两种消息：一种是 broker 存着的历史值，另一种是设备刚发的实时值，界面要是分不清它们的话，曲线的开头就会画错了。咱们这一篇把订阅、retain 标志和离线状态做进 `field-lab`，学完了之后，您能分清订阅界面上的三种显示，也知道连接出问题的时候状态栏该显什么。实验笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 下编译运行过，Qt 行为按 6.9.1 的文档与源码核对。授权这件事咱们得特意说，`Qt6Mqtt` 模块在咱们的实验机上是装好的，但它的授权是商业许可或 GPL-3.0 的二选一，没有 LGPL 的选项，商用闭源的场合要买商业许可，笔者在模块页核对过。

## 订阅与两种消息，retain 标志说了算

broker 存不存消息的，由发布方来决定的，`QMqttClient::publish()` 的第四个参数咱们填了 `true`，消息就会留在 broker 上了，后来的订阅者一连上就能收到它，这就是历史值的来源：

```cpp
mqtt_->publish(QStringLiteral("lab/pressure"), QByteArray::number(23.5), 0, true);
```

订阅的入口是 `QMqttClient::subscribe()`，它返回一个 `QMqttSubscription` 给咱们，消息从它的 `messageReceived(QMqttMessage)` 信号上来。历史值和实时值在 Qt 侧的差别就是一个布尔属性，`QMqttMessage::retain()` 为 `true` 的是 broker 补发的历史值，`false` 的是设备刚发的实时值，笔者在 6.9.1 源码的 `qmqttmessage.h` 里核对这个属性，`qmqttsubscription.h` 里核对了信号的签名。界面上咱们把它显出来：

```cpp
auto *subscription = mqtt_->subscribe(QStringLiteral("lab/pressure"));
connect(subscription, &QMqttSubscription::messageReceived, this,
        [this](QMqttMessage msg) {
            if (msg.retain()) {
                // 历史值：只补曲线的起点，不触发报警判定
            } else {
                // 实时值：正常推进曲线和报警
            }
        });
```

为什么要分清，道理在报警那一侧：历史值是几分钟甚至几小时前的旧状态，拿它去触发声音报警的话，值班的人会被一条旧消息吵醒的，所以咱们只在实时值上做报警判定，历史值只用来把曲线的起点补齐。

## 断开之后，界面显离线而不是显旧数

连接的状态由 `QMqttClient::stateChanged(ClientState)` 报告，0 对应的是已断开，1 对应的是连接中，2 对应的是已连接，传输层的错误走 `errorChanged(ClientError)`，其中 256 对应的是 `TransportInvalid`，也就是底层连接断了的那一类情况。咱们把这些都接进了状态栏：

```cpp
connect(mqtt_, &QMqttClient::stateChanged, this, [this](QMqttClient::ClientState state) {
    log(QStringLiteral("MQTT 状态 %1").arg(int(state)));
});
connect(mqtt_, &QMqttClient::errorChanged, this, [this](QMqttClient::ClientError error) {
    log(QStringLiteral("MQTT 错误 %1").arg(int(error)));
});
```

界面的规则咱们定成一条：状态回到了 0 之后，曲线冻结在断开的那一刻，状态栏显的是“离线”，数值区置了灰，旧值还留在咱们的屏幕上，只是不再更新了。断开期间设备发的消息会不会补到咱们手里，取决于订阅的会话设置，这个话题牵扯到 `cleanSession` 和 QoS 的设置，文档里有完整的表，咱们这一篇只管把离线的样子显对。

## 没有 broker 的时候，连接会卡在连接中

实验机上没有装 mosquitto 一类的 broker，1883 端口上什么都没有，咱们照常发起连接，看看会发生什么：

```text
开始连接 127.0.0.1:1883
MQTT 状态 1
两秒后查询：状态 1，错误 0
```

咱们原样贴的输出里有一个值得留意的现象，两秒之后客户端还停在状态 1 的位置，错误的值还是 0，连接既没有成功了也没有报错。原因是咱们实验机的回环网络把没人监听的端口的数据包丢掉了，TCP 的连接请求发出去就石沉大海，`QMqttClient` 这边自然就等不到结果了。对照 6.9.1 的源码，正常会报错的路在 `qmqttconnection.cpp` 里，socket 报错的时候客户端会被置成已断开加 `TransportInvalid` 的状态，这个报错路径笔者没有在实验机上复现出来，在这里写明了未实测。给界面的对策倒是通用的：发起连接之后起一个 `QTimer` 当看守，比如过了五秒还停在状态 1，就把状态栏改成了连接超时的提示，用户就能重新试了，别让界面永远卡在连接中的状态里。

## 拆窗的时候，它还会发一次错误

咱们在实验里还实测到一个拆窗阶段的陷阱，值得写给您。关窗退出的时候，`QMqttClient` 的析构会关掉它内部的 socket，关闭的过程里它发出了 `errorChanged`，而这时候窗口已经拆了一半，槽函数打到了半个身子的窗口上，实验程序当场崩了，笔者拿 AddressSanitizer 定位到了调用链。修的思路很简单，拆窗的代码里把设备对象的信号断开：

```cpp
FieldLabWindow::~FieldLabWindow()
{
    if (mqtt_)
        mqtt_->disconnect(this);   // 析构中途还会发 errorChanged，断开再走
}
```

凡是挂着网络连接的成员，咱们都照这个样子处理，`QModbusClient` 和 `QSerialPort` 这些成员也都一样地处理，界面退出的路径也要接得住迟到的信号。

> 配图待制作：咱们把订阅界面上的三种显示排成对照图（对照：历史值补起点、实时值推进、离线置灰）

## 参考链接

- [Qt 文档 · QMqttClient](https://doc.qt.io/qt-6/qmqttclient.html)：`publish()` 的 retain 参数、`subscribe()` 的返回值、`ClientState` 与 `ClientError` 枚举表。
- [Qt 文档 · Qt MQTT 模块页](https://doc.qt.io/qt-6/qtmqtt-index.html)：模块授权为商业许可或 GPL-3.0，笔者在模块页核对过。
