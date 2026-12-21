---
title: "QSerialPort 速查"
description: "QSerialPort 怎么创建和打开、怎么枚举系统串口、怎么收发和报错，笔者按用法逐个讲。"
classes:
  - QSerialPort
  - QSerialPortInfo
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QSerialPort 速查

QSerialPort 管的是一块串口的打开和收发，QSerialPortInfo 管把系统里的串口列出来。笔者在本页按用法把两个类的 API 讲了一遍，行为为什么会这样、拔线之后怎么办，都写在了手册页里。

## 创建，配置参数并打开

CMake 里您链接 `Qt6::SerialPort`，代码里包含的头文件是 `<QSerialPort>`，参数在打开之前配好了，`open()` 会替您把它们应用到硬件上：

```cpp
#include <QSerialPort>

auto *serial = new QSerialPort(this);
serial->setPortName("/dev/ttyUSB0");   // Windows 上写 "COM3"
serial->setBaudRate(QSerialPort::Baud115200);
serial->setDataBits(QSerialPort::Data8);
serial->setParity(QSerialPort::NoParity);
serial->setStopBits(QSerialPort::OneStop);
serial->setFlowControl(QSerialPort::NoFlowControl);
if (!serial->open(QIODevice::ReadWrite))
    qWarning() << serial->errorString();
```

参数的出厂值是 9600 波特、8 数据位、无校验、1 停止位和无流控，`setBaudRate()` 您传整数它也收，非标准的速率直接传数字就行。打开失败的时候 `errorString()` 会给您原因，设备不存在、权限不足、被别的程序占用是三种最常见的情况。

## 枚举系统里的串口

您调 `QSerialPortInfo::availablePorts()` 拿回一份列表，列表里的每个对象都带着端口名和设备信息，挑出来的名字就是 `setPortName()` 要的参数：

```cpp
#include <QSerialPortInfo>

const auto ports = QSerialPortInfo::availablePorts();
for (const QSerialPortInfo &info : ports) {
    qDebug() << info.portName()          // "ttyUSB0" 或 "COM3"
             << info.description()
             << info.manufacturer()
             << info.systemLocation();
}
```

`vendorIdentifier()` 和 `productIdentifier()` 是 USB 设备的 VID 和 PID，您按型号找设备的时候，比对的值就是它们，旁边配了 `hasProductIdentifier()` 帮您判断有没有。插拔 USB 设备之后您重新调一次 `availablePorts()`，列表就是新的了。

## readyRead 异步读

数据到了就发 `readyRead`，您的槽里用 `readAll()` 把到了的数据取走。串口给您的只是字节流，一次到的字节数不保证是完整的帧，帧切分要在您自己的缓冲区里做：

```cpp
connect(serial, &QSerialPort::readyRead, this, [=]() {
    const QByteArray data = serial->readAll();
    rxBuffer.append(data);
    // 在 rxBuffer 里按帧格式切帧
});
```

`bytesAvailable()` 告诉您缓冲里还攒着多少字节，`waitForReadyRead()` 是给您在没有事件循环时阻塞等待用的。

## write 发送

您把数据交给 `write()`，它放进发送缓冲就返回了，字节的出门交给事件循环：

```cpp
qint64 n = serial->write("AT\r\n");
if (n == -1)
    qWarning() << serial->errorString();
```

返回值是放进缓冲的字节数，`-1` 的时候是失败了。您连 `bytesWritten` 能看到出门的进度，`flush()` 让缓冲里的数据立刻往外挤一把，`bytesToWrite()` 读的是存量。

## 错误处理 errorOccurred

设备拔掉了、读写出错了，您都会从 `errorOccurred` 里收到通知，参数里带的是错误码：

```cpp
connect(serial, &QSerialPort::errorOccurred, this,
        [this](QSerialPort::SerialPortError e) {
    if (e == QSerialPort::ResourceError)   // 设备从系统里消失了
        closeAndReopen();
});
```

打开成功之后也会发一次带 `NoError` 的 `errorOccurred`，您的处理里滤掉它。`ResourceError` 表示设备没了，之后您要 `close()` 再重开。

| 函数 | 干什么 |
| --- | --- |
| `setPortName()` | 指定端口，短名自动补 `/dev/` 前缀 |
| `setBaudRate()` | 设波特率，也收任意正整数 |
| `open(mode)` | 按只读、只写或读写打开，返回是否成功 |
| `close()` | 关端口，设置默认还原成打开前的样子 |
| `readAll()` | 取走缓冲里现收的数据 |
| `write()` | 数据进发送缓冲，返回字节数 |
| `clear()` | 清内部缓冲和驱动的收发缓冲 |

## 另见

- [手册：QSerialPort](/beginner/04-qtnetwork/06-serial-port)，参数什么时候落到硬件上、readyRead 一次带多少、拔线之后的错误码。
- [文档：QSerialPort（Qt 6）](https://doc.qt.io/qt-6/qserialport.html)，[QSerialPortInfo](https://doc.qt.io/qt-6/qserialportinfo.html)。
