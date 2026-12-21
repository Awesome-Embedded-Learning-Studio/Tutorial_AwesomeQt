---
title: "QtBluetooth 速查"
description: "扫描蓝牙设备、建经典蓝牙的串口连接、连 BLE 设备和读写特征值，笔者按用法逐个讲。"
classes:
  - QBluetoothDeviceDiscoveryAgent
  - QBluetoothSocket
  - QLowEnergyController
  - QLowEnergyService
  - QLowEnergyCharacteristic
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QtBluetooth 速查

QtBluetooth 的入口是扫描，往后是经典蓝牙的连接和 BLE 的读写，笔者在本页按用法讲了一遍，每节管的是一个场景。行为为什么会这样，笔者放在了手册页里，本页您只看怎么写。

## 扫描周围设备，QBluetoothDeviceDiscoveryAgent

您要列出周围的蓝牙设备，就创建您的发现代理，把 `deviceDiscovered` 和 `finished` 连上您的槽，最后调的是 `start()`：

```cpp
#include <QBluetoothDeviceDiscoveryAgent>
#include <QBluetoothDeviceInfo>

auto *agent = new QBluetoothDeviceDiscoveryAgent(this);
connect(agent, &QBluetoothDeviceDiscoveryAgent::deviceDiscovered,
        this, [](const QBluetoothDeviceInfo &info) {
    qDebug() << info.name() << info.rssi();
});
connect(agent, &QBluetoothDeviceDiscoveryAgent::finished,
        this, []() { qDebug() << "扫描结束"; });
agent->start();
```

发现的每个设备走一次 `deviceDiscovered` 给您，它带的 `QBluetoothDeviceInfo` 里能读名称、地址和信号强度，全扫完发的是 `finished`。您只想扫 BLE 的设备，就改用 `agent->start(QBluetoothDeviceDiscoveryAgent::LowEnergyMethod)` 的写法，扫描花的时间会短一些。

## 建经典蓝牙连接，QBluetoothSocket

您和串口式的经典蓝牙设备通信，创建的就是 RFCOMM 的 socket，用 `connectToService()` 发起您的连接，写法是和 QTcpSocket 同一套的：

```cpp
#include <QBluetoothSocket>

auto *socket = new QBluetoothSocket(QBluetoothServiceInfo::RfcommProtocol, this);
connect(socket, &QBluetoothSocket::connected,
        this, [socket]() { socket->write("hello\r\n"); });
connect(socket, &QBluetoothSocket::readyRead,
        this, [socket]() { qDebug() << socket->readAll(); });
socket->connectToService(targetAddress, targetServiceUuid);
```

连接通了发给您的是 `connected`，有数据来了是 `readyRead`，出错的是 `errorOccurred`，断开用的是 `disconnectFromService()`。目标的地址和服务 UUID 您从 `QBluetoothServiceDiscoveryAgent` 的扫描结果里拿。

## 连 BLE 设备并发现服务，QLowEnergyController

您拿到一个 BLE 设备的 `QBluetoothDeviceInfo`，用它创建您的控制器，连接成功之后就调的是服务发现：

```cpp
#include <QLowEnergyController>

auto *controller = QLowEnergyController::createCentral(deviceInfo, this);
connect(controller, &QLowEnergyController::connected,
        this, [controller]() { controller->discoverServices(); });
connect(controller, &QLowEnergyController::serviceDiscovered,
        this, [](const QBluetoothUuid &uuid) { qDebug() << uuid.toString(); });
connect(controller, &QLowEnergyController::discoveryFinished,
        this, []() { qDebug() << "服务发现完成"; });
controller->connectToDevice();
```

`connected` 到了之后您调 `discoverServices()`，每个服务给您发一次 `serviceDiscovered`，发完的是 `discoveryFinished`。断开用的是 `disconnectFromDevice()`。

## 拿服务对象并发现细节，QLowEnergyService

服务发现完了，您用 UUID 换服务对象，换了就调 `discoverDetails()`，等状态到了 `RemoteServiceDiscovered` 您才能读写：

```cpp
#include <QLowEnergyService>

auto *service = controller->createServiceObject(heartRateUuid, this);
if (!service)
    return;
connect(service, &QLowEnergyService::stateChanged,
        this, [](QLowEnergyService::ServiceState s) {
    qDebug() << (s == QLowEnergyService::RemoteServiceDiscovered);
});
service->discoverDetails();
```

`createServiceObject()` 换不到给您的就是空指针，您要判空再用。细节没发现完的话，读写是不受理的。

## 读写特征值，readCharacteristic 和 writeCharacteristic

您要读一个特征值就发请求，值从 `characteristicRead` 信号里回来给您，写用的是 `writeCharacteristic()`，写成功发的是 `characteristicWritten`：

```cpp
QLowEnergyCharacteristic ch = service->characteristic(heartRateUuid);
if (ch.properties() & QLowEnergyCharacteristic::Read)
    service->readCharacteristic(ch);
connect(service, &QLowEnergyService::characteristicRead,
        this, [](const QLowEnergyCharacteristic &c, const QByteArray &v) {
    qDebug() << c.uuid() << v.toHex();
});
```

写之前您用 `properties()` 查一下标志，`Write` 是带确认的写，`WriteNoResponse` 是快但不回话的写，按命令的性质选就是了。设备主动推来的值走 `characteristicChanged` 信号。

## 订阅通知，写 CCCD 描述符

您要设备主动推数据给您，就往特征值的 CCCD 描述符里写 `0100`，写 `0000` 关的是通知：

```cpp
QLowEnergyDescriptor cccd = ch.descriptor(
    QBluetoothUuid::DescriptorType::ClientCharacteristicConfiguration);
if (cccd.isValid())
    service->writeDescriptor(cccd, QByteArray::fromHex("0100"));
```

订阅生效了之后，设备每次有新值就发一次 `characteristicChanged` 给您，您在那里收数据就行了。

## 常用速览

| 用法 | 入口 | 效果 |
| --- | --- | --- |
| 扫描设备 | `start()` | 逐个发 `deviceDiscovered`，结束发 `finished` |
| 只扫 BLE | `start(LowEnergyMethod)` | 扫描更快，结果不过滤 |
| 经典蓝牙连接 | `connectToService()` | 通路按 SPP 建立，接口同 QTcpSocket |
| BLE 连接 | `connectToDevice()` | 通了发 `connected` |
| 发现服务 | `discoverServices()` | 每个服务发一次 `serviceDiscovered` |
| 读写特征值 | `readCharacteristic()`、`writeCharacteristic()` | 结果走对应的信号 |
| 订阅通知 | `writeDescriptor()` 写 CCCD | 推送进 `characteristicChanged` |

## 另见

- [手册：QtBluetooth](/beginner/05-other-modules/10-qtbluetooth)，扫描结果怎么来、BLE 各步的状态检查、收不到推送查哪里。
- [文档：QtBluetooth 模块（Qt 6）](https://doc.qt.io/qt-6/qtbluetooth-index.html)，[QLowEnergyController](https://doc.qt.io/qt-6/qlowenergycontroller.html)，[QLowEnergyService](https://doc.qt.io/qt-6/qlowenergyservice.html)。
