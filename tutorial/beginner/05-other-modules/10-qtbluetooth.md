---
title: "QtBluetooth：扫描设备、经典蓝牙串口和 BLE 读写"
description: "扫描周围蓝牙设备时结果怎么来、经典蓝牙的 SPP 连接怎么写、BLE 从连接到读写特征值的顺序里藏着哪些状态检查，收不到推送时该查哪里。行为对照 Qt 6.9.1 源码。"
classes:
  - QBluetoothDeviceDiscoveryAgent
  - QBluetoothSocket
  - QLowEnergyController
  - QLowEnergyService
  - QLowEnergyCharacteristic
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QtBluetooth：扫描设备、经典蓝牙串口和 BLE 读写

QtBluetooth 管的是您和周围蓝牙设备打交道的整条链路。扫描的活归 `QBluetoothDeviceDiscoveryAgent`，经典蓝牙的串口式通信归 `QBluetoothSocket`，BLE 的连接和读写归 `QLowEnergyController` 与 `QLowEnergyService`。它和 QtNFC 是咱们熟知的近邻，两边管的都是短距离无线，分工写在手册的 [QtNFC 近场通信](/beginner/05-other-modules/11-qtnfc) 一页。

咱们从扫描起步，代码是十来行的，您照着就能列出周围的设备：

```cpp
#include <QBluetoothDeviceDiscoveryAgent>
#include <QBluetoothDeviceInfo>

auto *agent = new QBluetoothDeviceDiscoveryAgent(this);
connect(agent, &QBluetoothDeviceDiscoveryAgent::deviceDiscovered,
        this, [](const QBluetoothDeviceInfo &info) {
    qDebug() << info.name() << info.address().toString() << info.rssi();
});
connect(agent, &QBluetoothDeviceDiscoveryAgent::finished,
        this, []() { qDebug() << "扫描结束"; });
agent->start();
```

## 只扫 BLE 用 start(LowEnergyMethod)，它不过滤结果

您想缩短扫描的时间，就会想到只扫 BLE 的设备。带参数的 `start()` 干的就是这个活，它的参数决定发现的方式，`LowEnergyMethod` 对应的是低功耗设备，`InquiryMethod` 对应的是经典蓝牙（`qbluetoothdevicediscoveryagent.h:42`）。不带参数的 `start()` 拿的则是平台支持的每一种方式（`qbluetoothdevicediscoveryagent.cpp:287–291`）。

带参数的版本有一处和直觉不一样的地方，源码的注释里写得明白，参数只限制发现的类型，它不过滤结果，平台缓存过的搜索结果照样会进您的列表，所以设了 `LowEnergyMethod`，列表里还是可能冒出经典蓝牙的设备（`qbluetoothdevicediscoveryagent.cpp:297–306`）。您要按类型区分设备的话，判断得放在 `deviceDiscovered` 的槽里自己做，`coreConfigurations()` 里带了 `LowEnergyCoreConfiguration` 的才是 BLE 设备（`qbluetoothdeviceinfo.h:224`）。

参数本身还有一个您要留意的检查。您传了一个平台不支持的方式，函数是不会带着它往下走的，它发出的是 `errorOccurred`，错误码是 `UnsupportedDiscoveryMethod` 的（`qbluetoothdevicediscoveryagent.cpp:315–327`），所以带参数的 `start()` 您也要连上错误信号。

## 经典蓝牙的 SPP 连接，写法和 QTcpSocket 是一套

您要和串口式的经典蓝牙设备收发数据，走的是 SPP（Serial Port Profile，把蓝牙连接包装成串口的协议）。`QBluetoothSocket` 的接口对齐了 QTcpSocket，您用 `connectToService()` 发起连接，`connected` 表示通了，`readyRead` 表示有数据来了，`write()` 负责把数据发出去的，`errorOccurred` 负责把错误报出来的（`qbluetoothsocket.cpp:48–52`），这几个信号名您在 TCP 里都见过。

```cpp
auto *socket = new QBluetoothSocket(QBluetoothServiceInfo::RfcommProtocol, this);
connect(socket, &QBluetoothSocket::connected,
        this, [socket]() { socket->write("hello\r\n"); });
connect(socket, &QBluetoothSocket::readyRead,
        this, [socket]() { qDebug() << socket->readAll(); });
socket->connectToService(targetAddress, targetServiceUuid);
```

`connectToService()` 的重载一共有四个，您可以用现成的 `QBluetoothServiceInfo`，可以给地址配端口号，也可以给地址配服务的 UUID，UUID 还能用 `QBluetoothUuid::ServiceClassUuid` 的枚举值（`qbluetoothsocket.h:78–84`）。服务信息从 `QBluetoothServiceDiscoveryAgent` 的 `serviceDiscovered` 信号里来，它的用法和设备扫描是同一个路数。

设备走开了、目标不响应，失败都是异步地进 `errorOccurred` 的（`qbluetoothsocket.cpp:346`），它不会阻塞您的调用点。目标一直不应答的时候连接也不会自己超时，所以咱们建议您用 QTimer 自己掐一个。

## BLE 连接的每一步都有状态检查，跳步是安静的失败

BLE 的流程您背得出的四步是连接了设备、发现服务、创建服务对象、发现细节，而每一步的入口函数都带着状态检查，条件不满足的时候它什么都不做，您看不到异常，流程就停在原地了。

头一个检查是在 `connectToDevice()` 上的。角色不是 central 的话它只出一条日志就返回，本地适配器无效的时候直接设成 `InvalidBluetoothAdapterError`，状态不是未连接的话也直接返回的（`qlowenergycontroller.cpp:621–640`）。适配器无效的失败走的是错误信号，别的两处连信号都没有，所以 `connectToDevice()` 之后流程没了动静，您要回查角色和状态。

第二个检查是在 `discoverServices()` 上的。它要求控制器已经处在连接的状态，否则它就直接返回的（`qlowenergycontroller.cpp:686–700`），所以您调它的正确位置是 `connected` 信号的槽里。发现进度的信号是 `serviceDiscovered`，每个服务发一次信号给您，全部发完发的是 `discoveryFinished`（`qlowenergycontroller.cpp:674–678`）。

第三个检查是在 `createServiceObject()` 上的。它在已发现的服务表里查您给的 UUID，查到了才 `new` 一个 `QLowEnergyService` 出来，查不到返回的是空指针（`qlowenergycontroller.cpp:738–750`），所以您拿到返回值要判空再用。

```cpp
auto *service = controller->createServiceObject(heartRateUuid, this);
if (!service)
    return;  // 该服务不在发现结果里
```

最后一个检查是在 `discoverDetails()` 上的。它只在服务的状态是 `RemoteService` 的时候干活，别的时候它是静默返回的（`qlowenergyservice.cpp:576–590`），所以您要在刚创建出来的服务对象上调用它。细节发现完成的状态是 `RemoteServiceDiscovered`（`qlowenergyservice.h:40`），读写特征值的入口都认它。

## 读写特征值是发请求等信号，状态不对就报 OperationError

服务到了 `RemoteServiceDiscovered` 之后，您才能调 `readCharacteristic()` 和 `writeCharacteristic()`。它们把请求发了出去就返回，结果走的是信号，读的成功了发 `characteristicRead`，写的成功了发 `characteristicWritten`（`qlowenergyservice.cpp:285–298`），这几个信号和私有实现的连接点在构造函数里（`qlowenergyservice.cpp:384–391`）。发请求时的状态检查是严格的，控制器是空的、状态没到 `RemoteServiceDiscovered`、特征值不属于该服务的，三个条件中了一个就设 `OperationError`（`qlowenergyservice.cpp:649–656`）。

写入还有一个模式参数是您平时容易忽略的，`WriteWithResponse` 是带确认的写，`WriteWithoutResponse` 是不等设备回话的写（`qlowenergyservice.h:66–71`）。设备端的特征值支持哪种写，看的是 `properties()` 里的 `Write` 和 `WriteNoResponse` 标志（`qlowenergycharacteristic.h:26–27`）。需要确认送达的命令您用带响应的写，高频的小数据用不带响应的写，它才不会堵您的队列。

## 收不到推送，查 CCCD 写了没有

设备的测量数据自己往上传，BLE 里管它叫的是通知（notify），开启它的开关是一个叫 CCCD 的描述符，它的全名是 Client Characteristic Configuration Descriptor，UUID 固定是 0x2902 的（`qbluetoothuuid.h:324`）。您的代码读得到值却收不到 `characteristicChanged`，咱们见过的原因几乎都出在这里了。

开启靠的是您往 CCCD 里写的两个字节，`0100` 打开的是通知，`0200` 打开的是指示（indicate，带确认的推送），`0000` 把两个都给您关上：

```cpp
QLowEnergyCharacteristic ch = service->characteristic(heartRateUuid);
QLowEnergyDescriptor cccd =
    ch.descriptor(QBluetoothUuid::DescriptorType::ClientCharacteristicConfiguration);
if (cccd.isValid())
    service->writeDescriptor(cccd, QByteArray::fromHex("0100"));
```

写入这个入口也有您要过的状态检查，中央角色下它要求服务处在 `RemoteServiceDiscovered` 的状态，否则设的是 `OperationError`（`qlowenergyservice.cpp:823–830`），所以您订阅通知要放在 `stateChanged` 到达 `RemoteServiceDiscovered` 之后。写成功发的是 `descriptorWritten`，您在它的槽里确认订阅生效了没有。

苹果的平台有一处不一样，CoreBluetooth 不许咱们直接写 CCCD，`writeDescriptor()` 遇到这个描述符会改走 `setNotifyValue` 的内部通道（`qlowenergyservice.cpp:832–846`）。您写的代码是同一份，效果在两边是对齐的。

## 另见

- [速查：QtBluetooth](/cheatsheet/05-other-modules/10-qtbluetooth)，扫描、连接和读写用法的速查卡。
- [手册：QtNFC 近场通信](/beginner/05-other-modules/11-qtnfc)，同为短距离无线的近邻模块。
- [教程：用 Qt Bluetooth 设计低功耗设备的发现、连接与重试](/gui/20-devices-and-field-data/05-ble-discovery-connect-retry)，断线重试的完整设计。
- [文档：QtBluetooth 模块（Qt 6）](https://doc.qt.io/qt-6/qtbluetooth-index.html)，[QBluetoothDeviceDiscoveryAgent](https://doc.qt.io/qt-6/qbluetoothdevicediscoveryagent.html)，[QBluetoothSocket](https://doc.qt.io/qt-6/qbluetoothsocket.html)，[QLowEnergyController](https://doc.qt.io/qt-6/qlowenergycontroller.html)，[QLowEnergyService](https://doc.qt.io/qt-6/qlowenergyservice.html)。
