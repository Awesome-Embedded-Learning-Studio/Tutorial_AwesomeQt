---
title: "从端口枚举到拔线重连：QSerialPort 与连接状态提示"
description: "咱们枚举本机串口、读打开失败的错误码，给拔线安排一条翻倍退避的重连路，并给出接上设备后的验证步骤。"
current_status:
  title: 示例有试跑记录
  detail: 第 20 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 从端口枚举到拔线重连：QSerialPort 与连接状态提示

现场的人天天盯着监视屏左下角的那行连接状态看，咱们这一篇就把它做出来。您带着第十六卷的定时器手艺（见[用 QTimer 合并连续输入，区分延迟搜索和定时刷新](/gui/16-interruptible-long-tasks/02-qtimer-debounce)）过来就够了，学完了之后，您手里有一个能枚举端口、能对打开失败给出原因、断线之后自己退避重连的程序，状态栏里的每个字都有出处。本篇的实验笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 下编译运行过，涉及的 Qt 行为按 6.9.1 的文档与源码核对。

咱们这卷的示例工程叫 `field-lab`，八篇都是共用它的，`FieldLabWindow` 窗口里带着一块公共的日志区，每篇跑一个自己的实验模式。咱们的实验机上没有 USB 串口，枚举的结果就如实打印，凡是依赖真实设备的部分都标明了未实测，验证的步骤写在相应的位置。

## 枚举出来的端口，不一定是真能用的设备

枚举的入口是 `QSerialPortInfo::availablePorts()`，它返回一份 `QSerialPortInfo` 的列表，列表里的每个对象带着端口名、系统路径、描述这些信息。`refreshPorts()` 把返回的列表填进下拉框，咱们再把数量打进日志：

```cpp
void FieldLabWindow::refreshPorts()
{
    port_combo_->clear();
    const QList<QSerialPortInfo> ports = QSerialPortInfo::availablePorts();
    for (const QSerialPortInfo &info : ports)
        port_combo_->addItem(info.portName());
    log(QStringLiteral("可用串口 %1 个").arg(ports.size()));
    for (const QSerialPortInfo &info : ports)
        log(QStringLiteral("  %1 %2").arg(info.portName(), info.description()));
}
```

咱们在实验机上跑出来的结果原样贴在下面，您看仔细了，这里头有一件有意思的事：

```text
可用串口 8 个
  ttyS0 
  ttyS1 
  ttyS2 
  ttyS3 
  ttyS4 
  ttyS5 
  ttyS6 
  ttyS7 
```

八个端口都列在了列表里，描述却是空的。咱们的实验机上没有插任何真实的串口设备，枚举到的是主板遗留的 legacy 串行口占位。这行输出值钱的地方在于提醒咱们：枚举的数量大于零，不代表这里插着能用的设备，描述、厂商号这些字段空着的时候，界面上的提示要留有余地，咱们别急着替设备宣布就绪。文档还写明了 Linux 上的枚举默认走 `libudev`，库里没有的时候就去读 `/sys/class/tty` 目录，所以不同的电脑上，同一份代码枚举出来的内容可以不同，咱们在界面上不对它做任何假设。

> 配图待制作：咱们把连接状态栏的三种样子摆进同一张对照图（对照：已连接、连接失败提示、退避重连中）

## 打开失败的时候，把错误码说出来

打开的动作走 `open()`，失败的时候它返回 `false`，原因写在 `errorOccurred` 信号带来的错误码里，`error()` 里读到的也是同一个值，`errorOccurred` 信号同时把错误码带了出来。咱们在构造函数里接了这个信号：

```cpp
serial_ = new QSerialPort(this);
connect(serial_, &QSerialPort::errorOccurred, this, [this](QSerialPort::SerialPortError error) {
    if (error == QSerialPort::NoError)
        return;
    log(QStringLiteral("串口错误 %1：%2").arg(int(error)).arg(serial_->errorString()));
    if (error == QSerialPort::ResourceError) {
        serial_->close();
        scheduleReconnect();
    }
});
```

咱们给一个不存在的端口名调用 `open()`，机器打出来的是：

```text
串口错误 1：No such file or directory
```

错误码 1 对应的是 `DeviceNotFoundError`，文档的枚举表里每一种错误都有编号和含义：2 对应的是权限不足或已被别的进程占用的情形，6 对应的是 `ResourceError`，也就是设备在打开状态下被拔掉的那一类。文档里还有一条要紧的说明，串口打开之后的状态是独占访问，别的进程再想打开同一个端口就会吃错误码 2，所以咱们写提示文案的时候，把被占用和没有权限的说法归成同一类，剩下的区分用户自己能分清。还有一处细节容易让咱们误会，打开成功的那一刻 `errorOccurred` 也会发出一次 `NoError`，这属于历史上的兼容行为，所以上面那段代码开头就把 0 滤掉了，不然日志里会多出一行没有内容的“错误”。

## 退避重连，让窗口自己等设备回来

拔线的现象分两步：`errorOccurred` 带着错误码 6 到达，咱们关掉端口，接下来的等待交给 `scheduleReconnect()`。间隔咱们按翻倍退避来排，起步的值是 500 毫秒，每翻一次就是上一回的两倍，到了 30 秒就不再涨了：

```cpp
void FieldLabWindow::scheduleReconnect()
{
    const int delay = qMin(500 << qMin(reconnect_attempt_, 6), 30000);
    ++reconnect_attempt_;
    log(QStringLiteral("设备拔出，%1 毫秒后第 %2 次重连").arg(delay).arg(reconnect_attempt_));
    reconnect_timer_.start(delay);
}
```

退避的节奏咱们拿打印出来的调度表看，重连成功的那一刻 `reconnect_attempt_` 归了零，下一回断线又回到 500 毫秒的起步值：

```text
重连计划：第 1 次，延迟 500 毫秒
重连计划：第 2 次，延迟 1000 毫秒
重连计划：第 3 次，延迟 2000 毫秒
重连计划：第 4 次，延迟 4000 毫秒
重连计划：第 5 次，延迟 8000 毫秒
重连计划：第 6 次，延迟 16000 毫秒
重连计划：第 7 次，延迟 30000 毫秒
```

翻倍退避的理由咱们要从设备那头找：USB 串口拔掉再插回的时候，系统重新认出设备的时间要好几秒，两百毫秒一次的轮询除了刷日志没有用处，间隔拉长了之后，设备插回来总会在下一次尝试里被咱们接住。这一段咱们在实验机上只能验证调度表本身，拔线引发的错误码 6 到达、端口关闭、重连成功的完整链条需要真设备，笔者没有实测。您接上 USB 串口之后可以照下面的步骤验证：把端口打开了，程序也跑了起来，中途咱们把线拔掉，看日志里错误码 6 出现的时刻和重连间隔的节奏，然后把线插了回去，咱们看看在第几次尝试里能成功。

下一篇咱们把串口送来的字节切成一帧一帧的数据，那才是界面真正要画的东西。

## 参考链接

- [Qt 文档 · QSerialPort](https://doc.qt.io/qt-6/qserialport.html)：`open()` 的独占访问、`errorOccurred` 打开成功也发 `NoError` 的历史行为、`SerialPortError` 枚举表。
- [Qt 文档 · QSerialPortInfo](https://doc.qt.io/qt-6/qserialportinfo.html)：`availablePorts()` 的枚举行为与 Linux 上 `libudev` 的说明。
- [Qt 文档 · Qt Serial Port 模块页](https://doc.qt.io/qt-6/qtserialport-index.html)：本机已装该模块，授权为商业许可、LGPL-3.0 或 GPL-2.0，笔者在模块页核对过。
