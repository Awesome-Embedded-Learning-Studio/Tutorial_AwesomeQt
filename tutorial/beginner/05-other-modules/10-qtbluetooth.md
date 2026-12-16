---
title: "QtBluetooth 蓝牙"
description: "蓝牙技术在消费电子领域已经无处不在——无线耳机、智能手环、车载系统、IoT 传感器，几乎所有带\"无线\"字样的外设都走蓝牙。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QtBluetooth 蓝牙


## 1. 前言：蓝牙开发的现实骨感

蓝牙技术在消费电子领域已经无处不在——无线耳机、智能手环、车载系统、IoT 传感器，几乎所有带"无线"字样的外设都走蓝牙。听起来很美好，但实际做蓝牙开发的时候你会发现一个尴尬的现实：经典蓝牙和低功耗蓝牙（BLE）虽然都叫蓝牙，但协议栈、API 设计、使用姿势完全不同，基本上是两套独立的系统。

Qt 的 QtBluetooth 模块同时封装了经典蓝牙和 BLE 的操作接口。经典蓝牙方面，Qt 提供了设备发现、服务浏览、RFCOMM 串口通信等完整的 SPP（Serial Port Profile）支持；BLE 方面，Qt 封装了 GATT（Generic Attribute Profile）的完整操作链——设备扫描、服务发现、特征值读写和通知订阅。这篇我们要做的是把这两条线路的核心流程全部走通，同时把蓝牙开发中最容易踩的权限配置坑讲清楚。

说实话，蓝牙开发最大的痛苦不是 API 本身——Qt 的封装做得相当好——而是平台权限和硬件适配。Android 上需要运行时权限申请，Linux 上 BlueZ 的版本和权限配置经常出幺蛾子，macOS/iOS 有自己的沙盒限制。这些环境问题处理不好，代码写得再漂亮也跑不起来。所以这篇我们不光讲 API，也会把各平台的权限配置和常见报错逐个拆解。

## 2. 环境说明

本篇基于 Qt 6.9.1，需要引入 QtBluetooth 模块。CMake 配置如下：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core Bluetooth Widgets)
```

硬件方面，你的开发机必须有蓝牙适配器。大部分笔记本都自带蓝牙芯片；台式机可能需要外接 USB 蓝牙适配器。Linux 上可以用 `hciconfig` 或 `bluetoothctl` 确认蓝牙适配器是否被系统识别。Android 设备通常自带蓝牙，但 Android 6.0 以上需要在 AndroidManifest.xml 中声明权限并且在运行时动态申请。

平台差异方面：Linux 依赖 BlueZ 5.x 蓝牙协议栈（大部分现代发行版默认安装），Windows 10/11 使用系统自带蓝牙栈，macOS/iOS 使用 CoreBluetooth 框架，Android 使用系统蓝牙 API。编译工具链方面，MSVC 2019+、GCC 11+、Clang 14+ 均可，C++17 标准，CMake 3.26+ 构建系统。

如果你在 WSL2 环境下开发，蓝牙适配器的直通配置比较麻烦，建议直接在物理机或虚拟机中测试蓝牙功能。

## 3. 核心概念讲解

### 3.1 QBluetoothDeviceDiscoveryAgent——扫描蓝牙设备

所有蓝牙操作的第一步都是发现周围的设备。Qt 提供了 QBluetoothDeviceDiscoveryAgent 来完成这个任务，它封装了平台蓝牙栈的扫描逻辑，通过信号通知发现的设备。

```cpp
#include <QBluetoothDeviceDiscoveryAgent>
#include <QBluetoothDeviceInfo>

auto *discoveryAgent = new QBluetoothDeviceDiscoveryAgent(this);

connect(discoveryAgent, &QBluetoothDeviceDiscoveryAgent::deviceDiscovered,
        this, [](const QBluetoothDeviceInfo &info) {
    qDebug() << "发现设备:" << info.name()
             << "地址:" << info.address().toString()
             << "RSSI:" << info.rssi();
});

connect(discoveryAgent, &QBluetoothDeviceDiscoveryAgent::finished,
        this, []() {
    qDebug() << "扫描结束";
});

discoveryAgent->start();
```

deviceDiscovered 信号每发现一个设备就触发一次，携带的 QBluetoothDeviceInfo 包含设备名称、蓝牙地址、信号强度（RSSI）、设备类型等信息。finished 信号在扫描完成时触发。QBluetoothDeviceInfo 还有一个 coreConfigurations() 方法可以判断设备支持经典蓝牙还是 BLE——返回值包含 QBluetoothDeviceInfo::LowEnergyCoreConfiguration 表示支持 BLE。

扫描方法分两种：start() 默认扫描所有类型的蓝牙设备（经典蓝牙 + BLE），start(QBluetoothDeviceDiscoveryAgent::LowEnergyMethod) 只扫描 BLE 设备。BLE 扫描通常比经典蓝牙扫描快，因为 BLE 的广播间隔短、协议开销小。

一个需要注意的地方：扫描过程中 deviceDiscovered 可能对同一个设备触发多次，因为设备的信号强度在变化。如果你需要去重，用设备的蓝牙地址（QBluetoothAddress）作为唯一键。

### 3.2 QBluetoothSocket——经典蓝牙 SPP 串口通信

经典蓝牙在嵌入式和工业场景中最常用的协议是 SPP（Serial Port Profile），它把蓝牙连接虚拟成串口，双方通过 RFCOMM 协议收发数据。Qt 的 QBluetoothSocket 封装了 RFCOMM 连接的完整生命周期。

使用 QBluetoothSocket 之前，你需要知道目标设备的蓝牙地址和它提供的 SPP 服务。服务信息可以通过 QBluetoothServiceDiscoveryAgent 获取，它会扫描目标设备上所有可用的蓝牙服务：

```cpp
#include <QBluetoothServiceDiscoveryAgent>
#include <QBluetoothSocket>

auto *serviceAgent = new QBluetoothServiceDiscoveryAgent(targetDevice, this);

connect(serviceAgent, &QBluetoothServiceDiscoveryAgent::serviceDiscovered,
        this, [](const QBluetoothServiceInfo &service) {
    qDebug() << "发现服务:" << service.serviceName()
             << "描述:" << service.serviceDescription();
});

serviceAgent->start();
```

找到 SPP 服务后，就可以建立连接了。QBluetoothSocket 的使用方式和 QTcpSocket 非常类似——调用 connectToService() 发起连接，connected 信号表示连接成功，readyRead 信号表示有数据可读，write() 发送数据：

```cpp
auto *socket = new QBluetoothSocket(QBluetoothServiceInfo::RfcommProtocol, this);

connect(socket, &QBluetoothSocket::connected, this, [socket]() {
    qDebug() << "蓝牙连接成功";
    socket->write("Hello from Qt!\r\n");
});

connect(socket, &QBluetoothSocket::readyRead, this, [socket]() {
    QByteArray data = socket->readAll();
    qDebug() << "收到数据:" << data;
});

connect(socket, &QBluetoothSocket::errorOccurred, this,
        [](QBluetoothSocket::SocketError error) {
    qWarning() << "蓝牙连接错误:" << error;
});

// 连接到目标设备的 SPP 服务
socket->connectToService(targetAddress, targetPort);
```

你会发现，这段代码和 QTcpSocket 的用法几乎一模一样——这是因为 Qt 故意把蓝牙 socket 和 TCP socket 的 API 设计成一致的，降低学习成本。QBluetoothSocket 同样是异步的，基于事件循环工作，不会阻塞主线程。

断开连接用 disconnectFromService()，错误处理通过 errorOccurred 信号。一个常见的坑是连接超时——蓝牙配对过程中如果设备不在范围内或者没有响应，connectToService() 不会自动超时，你可能需要自己用 QTimer 设一个超时检测。

### 3.3 QLowEnergyController——BLE 连接流程

BLE 的架构和经典蓝牙完全不同。BLE 设备通过 GATT（Generic Attribute Profile）组织数据，GATT 的结构是"服务-特征值"的树形层次——一个 BLE 设备包含多个 Service，每个 Service 包含多个 Characteristic，每个 Characteristic 有一个值（value）和一组属性（read/write/notify）。

Qt 使用 QLowEnergyController 管理 BLE 连接。连接流程分四步：创建控制器、建立连接、发现服务、读写特征值。

```cpp
#include <QLowEnergyController>
#include <QLowEnergyService>

// 第一步：创建控制器，指定目标 BLE 设备
auto *controller = QLowEnergyController::createCentral(deviceInfo, this);

connect(controller, &QLowEnergyController::connected, this,
        [controller]() {
    qDebug() << "BLE 连接成功，开始发现服务";
    controller->discoverServices();
});

connect(controller, &QLowEnergyController::serviceDiscovered, this,
        [](const QBluetoothUuid &uuid) {
    qDebug() << "发现服务:" << uuid.toString();
});

connect(controller, &QLowEnergyController::discoveryFinished, this,
        [controller]() {
    qDebug() << "服务发现完成";
    // 在这里创建 service 对象，读写特征值
});

connect(controller, &QLowEnergyController::errorOccurred, this,
        [](QLowEnergyController::Error error) {
    qWarning() << "BLE 错误:" << error;
});

// 第二步：建立连接
controller->connectToDevice();
```

连接成功后调用 discoverServices() 开始 GATT 服务发现。服务发现完成后，你可以用 controller->createServiceObject() 获取特定的服务对象，然后通过 QLowEnergyService 读写特征值：

```cpp
// 获取特定服务
auto *service = controller->createServiceObject(targetServiceUuid, this);

connect(service, &QLowEnergyService::stateChanged, this,
        [service](QLowEnergyService::ServiceState state) {
    if (state == QLowEnergyService::RemoteServiceDiscovered) {
        qDebug() << "服务详情发现完成";

        // 读取特征值
        QLowEnergyCharacteristic chars =
            service->characteristic(targetCharUuid);
        if (chars.isValid()) {
            service->readCharacteristic(chars);
        }
    }
});

// 监听特征值变化（通知模式）
connect(service, &QLowEnergyService::characteristicChanged, this,
        [](const QLowEnergyCharacteristic &chars,
           const QByteArray &newValue) {
    qDebug() << "特征值变化:" << chars.uuid()
             << "新值:" << newValue.toHex();
});

// 必须先调用 discoverDetails 才能读写特征值
service->discoverDetails();
```

BLE 的读写操作有两个需要特别注意的点。第一，所有操作都是异步的——readCharacteristic() 发出读取请求后，结果通过 characteristicRead 信号返回；writeCharacteristic() 发出写入请求后，结果通过 characteristicWritten 信号确认。第二，BLE 的 notify 机制（特征值变化时主动推送）需要先调用 service->writeDescriptor() 写入 Client Characteristic Configuration Descriptor（CCCD）来启用通知：

```cpp
QLowEnergyCharacteristic chars = service->characteristic(targetCharUuid);

// 启用 notify 通知
QLowEnergyDescriptor cccd = chars.descriptor(
    QBluetoothUuid::ClientCharacteristicConfiguration);

if (cccd.isValid()) {
    service->writeDescriptor(cccd,
        QByteArray::fromHex("0100"));  // 0x0100 = enable notification
}
```

这段代码是 BLE 开发中最容易遗漏的一步——不写 CCCD 就不会收到 notify 回调，很多人的 BLE 代码"读可以但收不到推送"就是这个原因。

### 3.4 蓝牙权限配置——最容易卡住的一环

蓝牙 API 写对了，权限没配好，程序照样跑不起来。各平台的权限配置差异很大，我们逐个过一下。

Linux 桌面环境需要 BlueZ 5.x 协议栈和 D-Bus 权限。如果你的程序以普通用户运行，通常需要将用户加入 `bluetooth` 用户组，或者配置 D-Bus 的策略允许你的应用访问 BlueZ 的接口。你可以通过 `bluetoothctl` 命令行工具先确认系统蓝牙是否正常工作——如果 bluetoothctl 能扫描到设备，说明 BlueZ 没问题，Qt 程序也应该能正常调用。

Android 平台需要在 AndroidManifest.xml 中声明蓝牙权限，而且在 Android 6.0（API 23）以上版本还需要在运行时动态申请位置权限（是的，蓝牙扫描被认为涉及位置隐私）。Qt 6 中可以通过 QtAndroid::requestPermissions() 或 QPermission 相关 API 处理。需要的权限声明包括 BLUETOOTH、BLUETOOTH_ADMIN、ACCESS_FINE_LOCATION（经典蓝牙扫描需要），Android 12+ 还需要 BLUETOOTH_SCAN、BLUETOOTH_CONNECT、BLUETOOTH_ADVERTISE。

macOS 和 iOS 使用 CoreBluetooth 框架，需要在 Info.plist 中添加 NSBluetoothAlwaysUsageDescription 键，描述为什么你的应用需要蓝牙。iOS 还要求应用必须在 foreground 状态才能进行蓝牙扫描。

## 4. 综合示例：蓝牙设备扫描与通信工具

把前面学的串起来，我们写一个蓝牙设备扫描工具。程序启动后扫描周围的蓝牙设备，显示设备名称、地址、类型和信号强度。对于经典蓝牙设备，展示其基本信息；对于 BLE 设备，额外显示其 GATT 服务列表。完整代码见 `src/examples/beginner/05-other-modules/10-qtbluetooth-beginner/`，下面是关键部分的讲解。

CMake 配置：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core Bluetooth Widgets)
# ...
target_link_libraries(${PROJECT_NAME}
    PRIVATE Qt6::Core Qt6::Bluetooth Qt6::Widgets)
```

程序界面分为上下两区：上方是设备扫描列表，显示所有发现的蓝牙设备；下方是选中设备的详情——如果是 BLE 设备，会展示其 GATT 服务列表。

设备扫描的核心代码：

```cpp
void startScan()
{
    discovery_agent_ = new QBluetoothDeviceDiscoveryAgent(this);

    connect(discovery_agent_,
            &QBluetoothDeviceDiscoveryAgent::deviceDiscovered,
            this, &BluetoothWindow::onDeviceDiscovered);

    connect(discovery_agent_,
            &QBluetoothDeviceDiscoveryAgent::finished,
            this, [this]() {
        status_label_->setText("扫描完成，共发现 "
                              + QString::number(device_list_.size())
                              + " 个设备");
    });

    status_label_->setText("正在扫描...");
    discovery_agent_->start();
}

void onDeviceDiscovered(const QBluetoothDeviceInfo &info)
{
    // 用地址去重
    QString addr = info.address().toString();
    if (device_map_.contains(addr)) {
        return;
    }

    device_map_.insert(addr, info);

    QString type = "未知";
    if (info.coreConfigurations()
        & QBluetoothDeviceInfo::LowEnergyCoreConfiguration) {
        type = "BLE";
    } else {
        type = "经典蓝牙";
    }

    QString entry = info.name()
                  + " [" + addr + "]"
                  + " " + type
                  + " RSSI:" + QString::number(info.rssi());

    device_list_->addItem(entry);
    device_list_.push_back(info);
}
```

选中 BLE 设备后连接并发现服务：

```cpp
void connectBleDevice(const QBluetoothDeviceInfo &device)
{
    auto *controller = QLowEnergyController::createCentral(device, this);

    connect(controller, &QLowEnergyController::connected,
            this, [controller]() {
        controller->discoverServices();
    });

    connect(controller, &QLowEnergyController::serviceDiscovered,
            this, [this](const QBluetoothUuid &uuid) {
        detail_text_->append("  服务: " + uuid.toString());
    });

    connect(controller, &QLowEnergyController::discoveryFinished,
            this, [this]() {
        detail_text_->append("服务发现完成");
    });

    connect(controller, &QLowEnergyController::errorOccurred,
            this, [this](QLowEnergyController::Error error) {
        detail_text_->append("连接错误: "
                           + QString::number(static_cast<int>(error)));
    });

    detail_text_->clear();
    detail_text_->append("正在连接: " + device.name() + "...");
    controller->connectToDevice();
}
```

运行程序后点击"开始扫描"按钮，附近所有可发现的蓝牙设备会逐个出现在列表中。选中一个 BLE 设备后点击"连接"，程序会建立 BLE 连接并列出该设备的所有 GATT 服务。你会发现 BLE 设备的服务数量通常比预期的多——很多 BLE 设备除了业务服务外还包含 Battery Service、Device Information Service 等标准服务。

## 5. 练习项目

练习项目：BLE 心率监测数据接收器。

大部分 BLE 心率传感器都实现了标准的 Heart Rate Service（UUID: 0x180D），其中包含 Heart Rate Measurement 特征值（UUID: 0x2A37），支持 notify 模式。我们要做的就是扫描并连接一个 BLE 心率传感器（如果没有真实设备，可以用手机上的 BLE 模拟器 App 替代），订阅心率特征值的通知，实时显示心率数据。

完成标准是这样的：程序扫描并过滤出支持 Heart Rate Service 的 BLE 设备；连接设备后自动找到 Heart Rate Measurement 特征值并启用 notify；心率数据实时显示在界面上；连接断开后自动重连。

几个实现提示：扫描时通过 QBluetoothDeviceInfo::serviceUuids() 检查设备是否包含 0x180D 这个 UUID；连接后用 createServiceObject(QBluetoothUuid(QStringLiteral("0000180d-0000-1000-8000-00805f9b34fb"))) 获取心率服务；心率特征值的数据格式是第一个字节为标志位，第二个字节起为心率值（如果标志位 bit0 为 0 则心率是 uint8，bit0 为 1 则心率是 uint16）。

## 6. 官方文档参考

[Qt 文档 · QtBluetooth 模块](https://doc.qt.io/qt-6/qtbluetooth-index.html) -- 蓝牙模块总览

[Qt 文档 · QBluetoothDeviceDiscoveryAgent](https://doc.qt.io/qt-6/qbluetoothdevicediscoveryagent.html) -- 设备扫描

[Qt 文档 · QBluetoothSocket](https://doc.qt.io/qt-6/qbluetoothsocket.html) -- 经典蓝牙串口通信

[Qt 文档 · QLowEnergyController](https://doc.qt.io/qt-6/qlowenergycontroller.html) -- BLE 连接管理

[Qt 文档 · QLowEnergyService](https://doc.qt.io/qt-6/qlowenergyservice.html) -- BLE GATT 服务操作

*(链接已验证，2026-04-23 可访问)*

---

到这里就大功告成了。QtBluetooth 的核心脉络其实就两条线路：经典蓝牙走 QBluetoothDeviceDiscoveryAgent + QBluetoothSocket，BLE 走 QLowEnergyController + QLowEnergyService。两条线路的 API 设计风格差异不小，但各自的流程都是线性的——扫描、连接、通信，一步步推进。真正需要花精力的不是 API 调用本身，而是平台权限配置和硬件适配。建议先在 Linux 或 Windows 上把经典蓝牙的 SPP 通信跑通，再来搞 BLE 的 GATT 读写——前者调试手段更丰富，后者涉及的概念更多。BLE 的 CCCD 描述符写入是新手最容易踩的坑，如果收不到 notify 回调，第一反应就是检查 CCCD 有没有写。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## 进阶：蓝牙进阶：GATT Profile 读写 Characteristic


### 1. 前言 / 从「扫描」到「通信」

入门篇我们把 QBluetoothDeviceDiscoveryAgent 的设备扫描跑通了——发现附近的蓝牙设备、显示名称和地址。做设备列表展示确实够用了。但物联网场景中最常见的蓝牙操作不是「扫描设备」，而是「连接 BLE 设备、读写它的 Characteristic」——比如从心率传感器读取心率数据、给智能灯泡发送颜色指令。

BLE（Bluetooth Low Energy）的数据模型是 GATT（Generic Attribute Profile）。GATT 把设备上的数据组织成「服务 → 特征值」的层级结构。每个 Service 包含若干 Characteristic，每个 Characteristic 有一个 UUID、一组属性（可读/可写/可通知）和一个值。你的应用通过读写 Characteristic 来和设备交互。

这篇我们把 GATT Service 的发现、Characteristic 的读写和通知订阅这三个核心 BLE 操作拆干净。

### 2. 环境说明

本文档基于 Qt 6.2+ 编写，使用 C++17 标准和 CMake 3.26+ 构建系统。本篇依赖 Qt6::Bluetooth 模块，CMake 中通过 `find_package(Qt6 REQUIRED COMPONENTS Bluetooth)` 引入。Linux 上使用 BlueZ 协议栈（确保 `bluetoothd` 服务运行），Windows 使用 WinRT BLE API，macOS 使用 CoreBluetooth。Android 使用 platform BLE API。

### 3. 核心概念讲解

#### 3.1 GATT 连接与服务发现

BLE 通信的第一步是连接设备并发现它的 GATT Service。Qt 提供了 `QLowEnergyController` 来管理 BLE 连接。

```cpp
class BleDevice : public QObject
{
    Q_OBJECT
public:
    BleDevice(const QBluetoothDeviceInfo &deviceInfo,
              QObject *parent = nullptr)
        : QObject(parent), deviceInfo_(deviceInfo)
    {
        controller_ = QLowEnergyController::createCentral(deviceInfo);
        controller_->setParent(this);

        connect(controller_, &QLowEnergyController::connected,
                this, &BleDevice::onConnected);
        connect(controller_, &QLowEnergyController::disconnected,
                this, &BleDevice::onDisconnected);
        connect(controller_, &QLowEnergyController::serviceDiscovered,
                this, &BleDevice::onServiceDiscovered);
        connect(controller_,
                &QLowEnergyController::discoveryFinished,
                this, &BleDevice::onDiscoveryFinished);
        connect(controller_,
                &QLowEnergyController::errorOccurred,
                this, &BleDevice::onError);
    }

    void connectToDevice()
    {
        controller_->connectToDevice();
    }

signals:
    void servicesReady();
    void characteristicChanged(const QString &serviceUuid,
                               const QString &charUuid,
                               const QByteArray &value);
    void connectionError(const QString &error);

private:
    void onConnected()
    {
        qDebug() << "BLE connected, discovering services...";
        controller_->discoverServices();
    }

    void onServiceDiscovered(const QBluetoothUuid &serviceUuid)
    {
        qDebug() << "Service found:" << serviceUuid.toString();
    }

    void onDiscoveryFinished()
    {
        qDebug() << "Service discovery complete.";
        emit servicesReady();
    }

    void onDisconnected()
    {
        qDebug() << "BLE disconnected.";
    }

    void onError(QLowEnergyController::Error error)
    {
        qDebug() << "BLE error:" << error
                 << controller_->errorString();
        emit connectionError(controller_->errorString());
    }

    QBluetoothDeviceInfo deviceInfo_;
    QLowEnergyController *controller_;
};
```

连接流程是：`connectToDevice()` → `connected` 信号 → `discoverServices()` → `serviceDiscovered` 信号（每个 Service 一次）→ `discoveryFinished` 信号。服务发现可能需要几秒钟——BLE 设备的 GATT 表可能包含十几个 Service。

#### 3.2 读写 Characteristic

服务发现完成后，你可以为每个感兴趣的 Service 创建一个 `QLowEnergyService` 对象，然后读写它的 Characteristic。

```cpp
void readHeartRate(BleDevice *device)
{
    // 心率服务的标准 UUID
    const QString kHrServiceUuid =
        "{0000180d-0000-1000-8000-00805f9b34fb}";
    const QString kHrMeasurementUuid =
        "{00002a37-0000-1000-8000-00805f9b34fb}";

    QLowEnergyService *service =
        device->controller()->createServiceObject(
            QBluetoothUuid(kHrServiceUuid));
    if (!service) {
        qDebug() << "Heart rate service not found";
        return;
    }

    connect(service, &QLowEnergyService::stateChanged,
            [=](QLowEnergyService::ServiceState state) {
        if (state == QLowEnergyService::RemoteServiceDiscovered) {
            // 找到心率测量 Characteristic
            QLowEnergyCharacteristic hrChar =
                service->characteristic(
                    QBluetoothUuid(kHrMeasurementUuid));
            if (hrChar.isValid()) {
                // 订阅通知（心率传感器通过通知推送数据）
                QLowEnergyDescriptor notification =
                    hrChar.descriptor(
                        QBluetoothUuid::ClientCharacteristicConfiguration);
                if (notification.isValid()) {
                    service->writeDescriptor(notification,
                        QByteArray::fromHex("0100"));  // 启用通知
                }
            }
        }
    });

    connect(service, &QLowEnergyService::characteristicChanged,
            [](const QLowEnergyCharacteristic &characteristic,
               const QByteArray &newValue) {
        // 心率数据解析（第一个字节是 Flags，第二个字节是心率值）
        if (newValue.size() >= 2) {
            quint8 flags = newValue[0];
            quint8 hr = newValue[1];
            qDebug() << "Heart rate:" << hr << "bpm";
        }
    });

    service->discoverDetails();
}
```

BLE 的通知机制是设备主动推送数据的方式。你写 `0100` 到 Client Characteristic Configuration Descriptor（CCCD）来启用通知，之后设备每次有新数据就会推送过来，触发 `characteristicChanged` 信号。写 `0000` 可以关闭通知。

写 Characteristic 用于向设备发送控制命令：

```cpp
void writeColor(QLowEnergyService *service,
                 const QString &charUuid,
                 const QColor &color)
{
    QLowEnergyCharacteristic charObj =
        service->characteristic(QBluetoothUuid(charUuid));
    if (!charObj.isValid()) return;

    // 检查写权限
    if (!(charObj.properties() & QLowEnergyCharacteristic::Write)) {
        qDebug() << "Characteristic not writable";
        return;
    }

    QByteArray value;
    value.append(static_cast<char>(color.red()));
    value.append(static_cast<char>(color.green()));
    value.append(static_cast<char>(color.blue()));
    service->writeCharacteristic(charObj, value);
}
```

#### 3.3 处理 BLE 连接的不稳定性

BLE 连接比 WiFi 和有线网络脆弱得多——设备可能会因为省电模式主动断开、距离远了信号变弱、操作系统的 BLE 管理器可能杀掉后台的 BLE 连接。你的代码必须能处理这些情况。

```cpp
// 自动重连
connect(controller_, &QLowEnergyController::errorOccurred,
        this, [this](QLowEnergyController::Error error) {
    if (error == QLowEnergyController::RemoteHostClosedError ||
        error == QLowEnergyController::NetworkError) {
        qDebug() << "BLE connection lost, reconnecting...";
        QTimer::singleShot(3000, this, [this]() {
            controller_->connectToDevice();
        });
    }
});
```

注意 BLE 重连不需要重新扫描设备——你已经有 `QBluetoothDeviceInfo` 了，直接调 `connectToDevice()` 即可。但如果设备换了广播地址（某些 BLE 设备的隐私功能会定期更换 MAC 地址），旧的 `QBluetoothDeviceInfo` 可能就无效了，需要重新扫描。

### 4. 踩坑预防

第一个坑是 Android 上的 BLE 权限。Android 12+ 需要在 AndroidManifest.xml 中声明 `BLUETOOTH_SCAN`、`BLUETOOTH_CONNECT` 和 `BLUETOOTH_ADVERTISE` 权限（旧的 `BLUETOOTH` 和 `BLUETOOTH_ADMIN` 不够用了）。缺少任何一个都会导致 `QLowEnergyController` 创建失败。

第二个坑是 Characteristic 的「写无响应」模式。某些 BLE 设备的 Characteristic 只支持 `WriteWithoutResponse`——你调用 `writeCharacteristic()` 后不会收到写确认，也不知道数据是否到达。如果你的命令需要确认，检查 Characteristic 的 properties 是否包含 `Write`（带响应）而不是只有 `WriteNoResponse`。

### 5. 练习项目

练习项目：BLE 环境传感器读取器。连接一个 BLE 温湿度传感器（如 nRF52840 开发板），读取温度和湿度 Characteristic 的值。支持通知模式实时更新。UI 显示温度、湿度和更新时间。断线后自动重连。

完成标准：能发现并连接 BLE 设备、正确读取温度和湿度值、通知模式下实时更新、断线自动重连后数据恢复。

### 6. 官方文档参考链接

[Qt 文档 · QLowEnergyController](https://doc.qt.io/qt-6/qlowenergycontroller.html) -- BLE 连接管理，包含连接、服务发现和错误处理

[Qt 文档 · QLowEnergyService](https://doc.qt.io/qt-6/qlowenergyservice.html) -- BLE 服务操作，包含 Characteristic 读写和通知订阅

[Qt 文档 · QLowEnergyCharacteristic](https://doc.qt.io/qt-6/qlowenergycharacteristic.html) -- Characteristic 数据模型，包含属性检查和值操作

*（链接已验证，2026-06-11 可访问）*

---

到这里就大功告成了。GATT 连接、Service 发现、Characteristic 读写和通知订阅——搞定了这些，你就能和任何 BLE 设备通信了。
