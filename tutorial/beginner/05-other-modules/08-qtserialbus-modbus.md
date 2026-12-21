---
title: "QModbusClient：连接、重试和应答的生命周期"
description: "连接是异步的、请求发早了拿到空指针、超时重试在 TCP 和 RTU 上各走一套、应答对象要自己释放，广播地址 0 的应答里没有数据。行为对照 Qt 6.9.1 源码。"
classes:
  - QModbusClient
  - QModbusTcpClient
  - QModbusRtuSerialClient
  - QModbusDevice
  - QModbusDataUnit
  - QModbusReply
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QModbusClient：连接、重试和应答的生命周期

QModbusClient 是 QtSerialBus 模块里 Modbus 主站的基类，咱们的程序当主站，靠它读写远端从站的线圈和寄存器。具体的传输层由它的两个子类来定，走网络您用 QModbusTcpClient，走串口 RTU 您用 QModbusRtuSerialClient。反过来咱们程序当从站让人读写，那是 QModbusServer 的事。

创建的时候您直接实例化子类，一句一句设好连接的参数，调 `connectDevice()` 的时候连接的建立就启动了：

```cpp
#include <QModbusTcpClient>

auto *client = new QModbusTcpClient(this);
client->setConnectionParameter(QModbusDevice::NetworkAddressParameter,
                               QStringLiteral("192.168.1.100"));
client->setConnectionParameter(QModbusDevice::NetworkPortParameter, 502);
client->setTimeout(1000);
client->setNumberOfRetries(3);
connect(client, &QModbusClient::stateChanged,
        this, &ModbusWindow::onStateChanged);
client->connectDevice();
```

## connectDevice 返回 true，连接其实还没建好

您调完 `connectDevice()` 拿到了 `true`，紧接着把读请求发了出去，结果拿到的是空指针。这里的原因在源码里写得直白：`connectDevice()` 做的只是把状态拨到 `ConnectingState` 再调子类的 `open()`，`open()` 成功了它就返回 `true`，注释里明说了 Connected 要等事件循环，真正的 Connected 是由后端来设的（`qmodbusdevice.cpp:235–252`）。串口和网络的后端要真正连上了，状态才会拨成最终的 `ConnectedState`，状态每变一次它就发出对应的 `stateChanged`，没变的时候它是不发的（`qmodbusdevice.cpp:273–281`）。

所以请求要等 `stateChanged` 报来 `ConnectedState` 再发。发请求的入口在内部头一件事就是查连接，设备不在 `ConnectedState` 的时候它直接置一个 `ConnectionError` 返回空指针（`qmodbusclient.cpp:213–232`），请求是根本没进队列的。您把读写代码写在状态信号的槽函数里，这一段空档就躲开了。

连接和通信途中出的错，设备级的错误从 `errorOccurred` 信号来（`qmodbusdevice.h:78`），所以建议您一直连着它并把它打进日志里。

## 超时和重试，TCP 与 RTU 各走一套

默认的值两边是共用的：响应的超时是一千毫秒，重试的次数是三次（`qmodbusclient_p.h:73–74`）。`setTimeout()` 的下限是十毫秒，低于十的调用它直接忽略，您那边看起来是设进去了，其实没生效（`qmodbusclient.cpp:149–158`）。改重试次数只对之后的请求有效，已经排在队列里的不动（`qmodbusclient.cpp:170–178`）。

TCP 上每个请求带一个自己的定时器，请求跟事务号一起存进了表里，定时器到期的时候要看重试的次数还剩不剩（`qmodbustcpclient_p.h:150–186`）。还剩就把同一个事务号的请求原样再发一遍，次数被减掉了一次，定时器也跟着重新计时了。归零了就给应答对象置 `TimeoutError`。断线的时候表里挂着的请求挨个置 `ReplyAbortedError`（`qmodbustcpclient_p.h:194–203`），所以连接断掉不等于您发出去的请求无声无息，`finished` 还是会来的。

RTU 上的请求排成一条队列，串口一次发出去的只有一个，两帧的间隔是一段帧间延迟。队列里每个元素拿到的重试次数是设值加一（`qmodbusrtuserialclient_p.h:308–322`），应答迟迟不来的时候，定时器到期了就重发，次数减到了零以下才把队首弹出来置 `TimeoutError`（`qmodbusrtuserialclient_p.h:176–189`）。咱们从这段读出来的差别是，RTU 的总等待时间受帧间延迟和帧长影响，比您设的超时值要长，轮询的间隔您按这个留余量。

## 应答对象要您自己 deleteLater

`sendReadRequest()` 和 `sendWriteRequest()` 返回的 `QModbusReply`，Qt 是不会替您释放的，文档在 finished 信号的说明里写明了不许在槽里直接 delete，要您用 `deleteLater()`（`qmodbusreply.cpp:100`）。咱们的惯例是把指针抓进 finished 的 lambda 里，末尾的时候调一次 `deleteLater()`：

```cpp
auto *reply = client->sendReadRequest(unit, serverAddress);
if (!reply) {
    qWarning() << client->errorString();
    return;
}
connect(reply, &QModbusReply::finished, reply, [reply]() {
    if (reply->error() == QModbusDevice::NoError) {
        const QModbusDataUnit data = reply->result();
        for (qsizetype i = 0; i < data.valueCount(); ++i)
            qDebug() << data.startAddress() + i << "=" << data.value(i);
    }
    reply->deleteLater();
});
```

读请求出了错也要走这一遍，因为错误同样是以 finished 收场的。`setError()` 的实现是发出 `errorOccurred`，跟着完成标志就被置成了真，而置真的那一刻 `finished` 就发出了（`qmodbusreply.cpp:84–90`、`qmodbusreply.cpp:188–196`）。也就是说您在 finished 的槽里查一次 `error()` 就够了，`errorOccurred` 您可连可不连，它和 finished 都是会到的，只是 finished 是保证会到的。

## 写请求和广播，result() 里没有东西

写成功以后 `result()` 返回的是个无效的 `QModbusDataUnit`，文档把这个规则跟广播写在了同一处：写请求、出了错的请求、广播请求，`result()` 装的都不是有效数据（`qmodbusreply.cpp:110–132`）。所以写请求的 finished 槽里您只查 `error()`，`valueCount` 就别去遍历了。

广播是 RTU 上的事，咱们把从站地址写了 0，后端就把应答对象标成了 `Broadcast` 类型（`qmodbusrtuserialclient_p.h:311–322`）。它是不等应答的，数据写上了串口就当这一单完成了，队首弹出之后 `finished` 就直接发出了（`qmodbusrtuserialclient_p.h:203–209`），`result()` 则是恒为无效的。地址 0 的请求在 TCP 后端没有这层特殊处理，走的就是普通流程。

## 读写一并发，双方都得是保持寄存器

`sendReadWriteRequest()` 用的是功能码 23，一次事务里读和写是一起来的，读和写的两份 `QModbusDataUnit` 都得是 `HoldingRegisters` 类型，文档在函数的注释里写明了这个限制（`qmodbusclient.cpp:78–93`）。这个功能码不少老设备是不支持的，发之前您翻一下设备的寄存器表，设备支持了您再用它，不支持的设备上发出去换回来的就是一帧异常应答。

## 寄存器地址按协议地址写，和面板地址差一

`QModbusDataUnit` 的构造参数是类型、起始地址、数量，类型的枚举里从 `DiscreteInputs` 到 `HoldingRegisters` 一共四类（`qmodbusdataunit.h:16–22`），起始地址和数量直接对应协议报文里的字段。这里的地址是协议地址，咱们从 0 数起。设备文档和组态软件里常见的是从 1 数起的寄存器编号，保持寄存器的编号还习惯加一个 40000 段的前缀。设备文档写了 40001 的时候，您传给构造函数的起始地址就是 0。写了 40010 就是 9。对不上号的现象是读回来的数据整体错一格，数值看着像是别的寄存器的，查地址前您把这个差一核对一遍。

## 应答还带着中间错误记录

RTU 有一类错不算终局：应答帧回来了，校验和是对不上的，或者帧跟挂起的请求对不上号，后端把这个错记进应答的中间错误列表，然后接着等重发就是了（`qmodbusrtuserialclient_p.h:135–148`）。这一路走完了，最终成没成功您在 finished 里看，中间折了几次跟头，您用 `intermediateErrors()` 读出来（`qmodbusreply.cpp:265–268`）。线路质量差的时候这个列表能告诉您重发是常态，该查线了。

## 另见

- [速查：QModbusClient](/cheatsheet/05-other-modules/08-qtserialbus-modbus)，创建、连接参数和读写请求的速查卡。
- [教程：用 Qt Serial Bus 读取 Modbus 寄存器，核对字节序和工程单位](/gui/20-devices-and-field-data/03-modbus-registers-units)，在回环上搭假从站，把 32 位浮点的字序拼法和工程单位换算走一遍。
- [文档：QModbusClient（Qt 6）](https://doc.qt.io/qt-6/qmodbusclient.html)
- [文档：QModbusTcpClient（Qt 6）](https://doc.qt.io/qt-6/qmodbustcpclient.html)、[QModbusRtuSerialClient](https://doc.qt.io/qt-6/qmodbusrtuserialclient.html)
- [文档：QModbusDataUnit（Qt 6）](https://doc.qt.io/qt-6/qmodbusdataunit.html)、[QModbusReply](https://doc.qt.io/qt-6/qmodbusreply.html)
