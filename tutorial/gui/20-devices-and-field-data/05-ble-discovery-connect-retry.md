---
title: "用 Qt Bluetooth 设计低功耗设备的发现、连接与重试"
description: "咱们用 QBluetoothDeviceDiscoveryAgent 扫低功耗设备，按错误码给用户分类的提示，连接失败时安排翻倍退避的重试，并记录无适配器时的实测输出。"
current_status:
  title: 教材已成稿
  detail: 第 20 章 · 第 5 节
  variant: published
---

# 用 Qt Bluetooth 设计低功耗设备的发现、连接与重试

低功耗设备的界面有一套固定的节奏，扫描、挑选、连接、断了重连，每一步都可能失败的，界面的职责就是把每一步的状态和失败的原因说给人听。蓝牙社区里的叫法是 BLE，也就是 Bluetooth Low Energy 的缩写，正文里咱们用的还是它的全名。咱们这一篇把这套节奏做进 `field-lab`，学完了之后，您能把发现流程接进自己的窗口，也能对着错误码写出分类的提示。实验与代码笔者都跑过了，在 Qt 6.12.0 的 Linux 环境里（编译器是 GCC 16.2.1，构建用的是 CMake 4.4.4），涉及的行为按 6.9.1 的文档核对。咱们实验机上没有任何蓝牙适配器，发现的流程只能跑到报错为止，连接与重试的路径按文档写明未实测，验证的步骤放在文末。模块授权是商业许可、LGPL-3.0 或 GPL-2.0 的组合，Linux 上另有一个 GPL-2.0 授权的 `sdpscanner` 辅助程序，笔者都在模块页核对过。

## 发现流程三步走，错误第一时间报出来

发现的入口是 `QBluetoothDeviceDiscoveryAgent`，文档给的三步用法咱们照做：建一个实例，把信号都接上了，然后咱们调 `start()`。低功耗的扫描用 `LowEnergyMethod` 限定范围，超时咱们用 `setLowEnergyDiscoveryTimeout()` 设，文档的建议值是不低于 40000 毫秒，因为低功耗设备的广播是间歇的，扫得太短会漏掉慢吞吞的设备。`field-lab` 的 `startDiscovery()` 把这套接了起来：

```cpp
discovery_agent_ = new QBluetoothDeviceDiscoveryAgent(this);
discovery_agent_->setLowEnergyDiscoveryTimeout(2000);
connect(discovery_agent_, &QBluetoothDeviceDiscoveryAgent::errorOccurred, this,
        [this](QBluetoothDeviceDiscoveryAgent::Error error) {
            log(QStringLiteral("发现错误 %1：%2").arg(int(error)).arg(discovery_agent_->errorString()));
        });
connect(discovery_agent_, &QBluetoothDeviceDiscoveryAgent::finished, this, [this] {
    log(QStringLiteral("发现结束，收到 %1 台设备").arg(discovery_agent_->discoveredDevices().size()));
});
log(QStringLiteral("开始低功耗设备发现"));
discovery_agent_->start(QBluetoothDeviceDiscoveryAgent::LowEnergyMethod);
```

咱们在没有任何适配器的实验机上跑它，输出的样子是这样的：

```text
开始低功耗设备发现
发现错误 1：Cannot find valid Bluetooth adapter.
```

错误码 1 对应的是 `InputOutputError`，人话就是和本地的蓝牙栈打交道失败了。这个输出对咱们有用，它演示了发现流程失败时的样子，`errorOccurred` 带着错误码到达了，`finished` 不会发出来的，界面停在明确的失败态上，咱们也不会傻等。

## 错误码分好类，提示才说得到点子上

`Error` 枚举表把常见的失败都列了名字，咱们挑几条常碰到的翻成界面的话。2 对应的是 `PoweredOffError`，适配器的开关没打开的，咱们提示用户去系统设置里打开。4 对应的是 `UnsupportedPlatformError`，平台压根就不支持的，界面该把扫描按钮置灰了。6 对应的是 `LocationServiceTurnedOffError`，7 对应的是 `MissingPermissionsError`，都是移动端的权限话题，错误码 7 是 6.4 起的，错误码 6 是 6.2 起的，6.6 起 Qt 把蓝牙权限交给了应用的 `QPermission` API，Qt 自己不再代查的，这些是文档写明的分界。界面提示的文案要按错误码分开写，笼统一句扫描失败解决不了任何的问题。过滤低功耗设备还有一处文档写明的细节要转告您，`start(LowEnergyMethod)` 只限制了扫描的方式，结果列表里仍可能混进缓存的经典蓝牙设备，真的要按设备类型筛，得看 `QBluetoothDeviceInfo::coreConfigurations()` 返回的是不是 `LowEnergyCoreConfiguration`。

> 配图待制作：咱们把扫描界面的状态机画成流程图（对照：正常完成与各类错误出口的分支）

## 连接与重试，退避的节奏和串口那一套一致

发现这一步咱们只管把设备找到，真正的数据通道要靠 `QLowEnergyController` 来连，`connectToDevice()` 之后的状态和错误同样从信号上来。设备的蓝牙连接常常一次连不上，重试的节奏咱们沿用第 1 篇的翻倍退避，起步的间隔是 500 毫秒，每翻一次就是上一回的两倍，封顶在 30 秒了，重连成功之后计数归了零，两处的代码几乎可以共用一份。这样的路径笔者没有实测过，咱们没有适配器，按文档写在了这里，您接上设备之后可以照着验证：连接一台已知的设备，中途咱们把它的电源关掉，观察 `QLowEnergyController` 的 `errorOccurred` 和 `disconnected` 信号到达的次序，再看咱们的退避计时器在第几次重试里把它接了回来。

还有一处平台的事实咱们得转告，Linux 上的支持走的是 BlueZ 官方栈，文档写明了 DBus 后端要求 BlueZ 5.56 以上，编译时没找到 BlueZ 头文件的 Qt 会退回 dummy 后端，跑起来时用日志的警告告诉您平台不受支持。咱们的实验机就属于蓝牙栈不在的场合，所以第一步的扫描就报了错，行为本身也是界面要接住的一种。

## 参考链接

- [Qt 文档 · QBluetoothDeviceDiscoveryAgent](https://doc.qt.io/qt-6/qbluetoothdevicediscoveryagent.html)：`Error` 枚举表、`setLowEnergyDiscoveryTimeout()` 的建议时长、结果里混入缓存设备的说明。
- [Qt 文档 · Qt Bluetooth 模块页](https://doc.qt.io/qt-6/qtbluetooth-index.html)：平台支持表、BlueZ 版本要求、6.6 起的 `QPermission` 授权说明与模块授权，笔者在模块页核对过。
