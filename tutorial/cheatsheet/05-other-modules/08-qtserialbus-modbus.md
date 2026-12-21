---
title: "QModbusClient 速查"
description: "QModbusClient 怎么创建、怎么设连接参数、怎么发读写请求、怎么处理应答和超时，笔者按用法逐个讲。"
classes:
  - QModbusClient
  - QModbusTcpClient
  - QModbusRtuSerialClient
  - QModbusDataUnit
  - QModbusReply
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QModbusClient 速查

QModbusClient 是 QtSerialBus 里 Modbus 主站的基类，您按传输层实例化 QModbusTcpClient 或 QModbusRtuSerialClient，设好参数就能发读写请求了。笔者在本页按用法把 API 过一遍，它为什么会这样表现，手册页里已经讲了，本页您只看怎么写。

## 创建客户端，设连接参数

您要走网络的时候就实例化 TCP 版的客户端，连接参数只要地址和端口，Modbus 的默认端口是 502：

```cpp
#include <QModbusTcpClient>

auto *client = new QModbusTcpClient(this);
client->setConnectionParameter(QModbusDevice::NetworkAddressParameter,
                               QStringLiteral("192.168.1.100"));
client->setConnectionParameter(QModbusDevice::NetworkPortParameter, 502);
```

您要走串口 RTU 就换 RtuSerial 版，串口的名字、波特率、数据位、校验位、停止位这五项参数，咱们按设备的说明书设：

```cpp
#include <QModbusRtuSerialClient>
#include <QSerialPort>

auto *client = new QModbusRtuSerialClient(this);
client->setConnectionParameter(QModbusDevice::SerialPortNameParameter,
                               QStringLiteral("/dev/ttyUSB0"));
client->setConnectionParameter(QModbusDevice::SerialBaudRateParameter, 9600);
client->setConnectionParameter(QModbusDevice::SerialDataBitsParameter, 8);
client->setConnectionParameter(QModbusDevice::SerialParityParameter,
                               QSerialPort::NoParity);
client->setConnectionParameter(QModbusDevice::SerialStopBitsParameter, 1);
```

连接是异步的，`connectDevice()` 返回以后您等 `stateChanged` 报来 `ConnectedState`，您的请求要等到那时才发：

```cpp
connect(client, &QModbusClient::stateChanged, this,
        [](QModbusDevice::State state) {
    if (state == QModbusDevice::ConnectedState)
        qDebug() << "connected";
});
client->connectDevice();
```

咱们要断开的时候调 `disconnectDevice()`，设备级的错误从 `errorOccurred` 信号来，建议您一直连着它。

## 超时和重试

超时和重试这两项属性咱们在连接以前设好，超时的单位是毫秒，它的下限是 10，咱们设低了也不生效。重试次数只对您之后发的请求生效：

```cpp
client->setTimeout(1000);
client->setNumberOfRetries(3);
```

默认的值是超时一千毫秒、重试三次，重试的次数耗尽以后，应答对象带着 `TimeoutError` 走进您的 finished 槽里，您在槽里查一次 `error()` 就能看见。

## 读线圈和寄存器

`QModbusDataUnit` 的三个参数是类型、起始地址、数量，地址从 0 数起，咱们读从站地址 1 的十个保持寄存器就是这么写：

```cpp
QModbusDataUnit unit(QModbusDataUnit::HoldingRegisters, 0, 10);
auto *reply = client->sendReadRequest(unit, 1);  // 第二个参数是从站地址

connect(reply, &QModbusReply::finished, reply, [reply]() {
    if (reply->error() == QModbusDevice::NoError) {
        const QModbusDataUnit data = reply->result();
        for (qsizetype i = 0; i < data.valueCount(); ++i)
            qDebug() << data.startAddress() + i << "=" << data.value(i);
    }
    reply->deleteLater();
});
```

您要读线圈的话，把类型换成 `QModbusDataUnit::Coils` 就行了。四类数据的方向和用途，咱们列在下面：

| 类型 | 方向 | 用途 |
| --- | --- | --- |
| `Coils` | 可读写 | 布尔量输出，比如继电器 |
| `DiscreteInputs` | 只读 | 布尔量输入，比如限位开关 |
| `InputRegisters` | 只读 | 16 位输入值，比如温度采样 |
| `HoldingRegisters` | 可读写 | 16 位保持寄存器，最常用 |

## 写线圈和寄存器

写多个寄存器的时候您把值列表装进 unit，写完成只查 `error()` 就够了，`result()` 里是没有数据的：

```cpp
QModbusDataUnit unit(QModbusDataUnit::HoldingRegisters, 0, 3);
unit.setValues({100, 200, 300});
auto *reply = client->sendWriteRequest(unit, 1);

connect(reply, &QModbusReply::finished, reply, [reply]() {
    if (reply->error() != QModbusDevice::NoError)
        qWarning() << reply->errorString();
    reply->deleteLater();
});
```

写线圈装的是 0 和 1，咱们写 `unit.setValues({1, 0, 1, 1})`，对应的就是四个线圈的开、关、开、开。

## 读写一并发

您想让读和写挤进同一笔事务，用上的就是 `sendReadWriteRequest()`，咱们的两份 unit 都得是保持寄存器，设备那边的固件还得支持功能码 23 才行：

```cpp
QModbusDataUnit readUnit(QModbusDataUnit::HoldingRegisters, 0, 5);
QModbusDataUnit writeUnit(QModbusDataUnit::HoldingRegisters, 10, 1);
writeUnit.setValues({42});
auto *reply = client->sendReadWriteRequest(readUnit, writeUnit, 1);
```

老设备多半是不支持它的，咱们发出去换回来的就是异常应答，所以发以前您翻一下设备的寄存器表。

## 广播

从站地址写 0 的时候请求就变成了广播，写上串口就算完成了，`finished` 立刻就来了，咱们从里面读不到任何数据：

```cpp
QModbusDataUnit unit(QModbusDataUnit::Coils, 0, 1);
unit.setValues({1});
auto *reply = client->sendWriteRequest(unit, 0);  // 地址 0 = 广播
```

## 另见

- [手册：QModbusClient](/beginner/05-other-modules/08-qtserialbus-modbus)，连接为什么是异步的、重试在 TCP 和 RTU 上怎么走、应答对象要怎么释放。
- [文档：QModbusClient（Qt 6）](https://doc.qt.io/qt-6/qmodbusclient.html)，[QModbusDataUnit](https://doc.qt.io/qt-6/qmodbusdataunit.html)、[QModbusReply](https://doc.qt.io/qt-6/qmodbusreply.html)。
