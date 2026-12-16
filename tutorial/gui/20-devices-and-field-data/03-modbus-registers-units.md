---
title: "用 Qt Serial Bus 读取 Modbus 寄存器，核对字节序和工程单位"
description: "咱们在回环上搭一个假从站，用 QModbusTcpClient 读保持寄存器，把 32 位浮点的两种字序拼法拼给您看，再换算成工程单位。"
current_status:
  title: 教材已成稿
  detail: 第 20 章 · 第 3 节
  variant: published
---

# 用 Qt Serial Bus 读取 Modbus 寄存器，核对字节序和工程单位

现场仪表报给咱们的数，走的常常是 Modbus，寄存器里躺着的却是没名没姓的 16 位整数。咱们这一篇把读寄存器的路走通，再把原始值换算成带单位的工程量，中间最要命的字节序问题拿实测数字说话。您带着第 2 篇的字节手艺过来就行，学完了之后，您能发出一次读请求，也把两个寄存器拼回了浮点数，也把字序错了为什么不报错的道理说清楚了。本篇的代码与实验，笔者是在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 这一版环境里编译和运行的，Qt 行为按 6.9.1 的源码与文档核对。咱们没有真实的 Modbus 设备，就用本机回环上的假从站当对端，RTU 串口的路径标明未实测，验证的步骤写在文末。

`field-lab` 这一模式用到的模块是 `Qt6SerialBus`，实验机上装好了，授权是商业许可、LGPL-3.0 或 GPL-2.0 的组合，笔者在模块页核对过。

## 假从站当对端，回环上就有了一条总线

要读寄存器就得有一个应答的对端，咱们的实验里写了一个只应答“读保持寄存器”的假从站，把它监听在了 `127.0.0.1:15020` 上。它应答的内容是咱们定死的：寄存器共两个，值分别写成了 `0x41BC` 和 `0x0000`，拼起来正是 IEEE 754 的 `23.5f`：

```cpp
modbus_ = new QModbusTcpClient(this);
modbus_->setConnectionParameter(QModbusDevice::NetworkAddressParameter, QStringLiteral("127.0.0.1"));
modbus_->setConnectionParameter(QModbusDevice::NetworkPortParameter, 15020);
modbus_->setTimeout(1000);
modbus_->setNumberOfRetries(0);
modbus_->connectDevice();
```

`QModbusClient` 的文档写明了请求是异步的，超时的默认值是 1000 毫秒，重试的默认次数是 3 次，实验里咱们把重试归零，是为了让失败来得干脆。连接建立之后的状态变化咱们打进了日志，状态 2 对应的是 `ConnectedState`。这里有一处要紧的顺序咱们得交代，`connectDevice()` 返回了，但请求还没到能发出去的时候，咱们要等状态变成 2 之后再调 `sendReadRequest()`，咱们的做法是把发送的代码接在 `stateChanged` 信号的 `ConnectedState` 分支里，发早了会拿到空指针、请求永远没有回应的：

```text
假从站监听 127.0.0.1:15020
Modbus 状态 1
Modbus 状态 2
```

## 读两个寄存器，拿回来的是原始值

请求本身咱们用 `QModbusDataUnit` 来表达，类型咱们选保持寄存器，起始地址是 0，数量咱们填了 2，发往从站地址 1。应答回来之后 `QModbusReply::result()` 里躺着的，就是寄存器的原始值：

```cpp
QModbusDataUnit unit(QModbusDataUnit::HoldingRegisters, 0, 2);
auto *reply = modbus_->sendReadRequest(unit, 1);
connect(reply, &QModbusReply::finished, this, [this, reply] {
    if (reply->error() == QModbusDevice::NoError) {
        const QModbusDataUnit result = reply->result();
        for (uint i = 0; i < result.valueCount(); ++i)
            log(QStringLiteral("寄存器 %1 = 0x%2").arg(i).arg(result.value(i), 4, 16, QChar('0')));
    }
    reply->deleteLater();
});
```

实测的输出咱们原样贴着，两个寄存器都按十六进制报了出来：

```text
寄存器 0 = 0x41bc
寄存器 1 = 0x0000
```

`value()` 给的就是协议线上那个 16 位的大端整数，换算成浮点的活也好，换算成温度压力的活也好，都归咱们自己的事了。

## 字序错了，它也不吭声

32 位的浮点占了两个寄存器，拼回去的顺序有两种派别，咱们把两种都拼了一遍，代码里只差一个高低字的调换：

```cpp
const quint32 abcd = (quint32(result.value(0)) << 16) | result.value(1);
const quint32 cdab = (quint32(result.value(1)) << 16) | result.value(0);
float f_abcd = 0.0f;
float f_cdab = 0.0f;
std::memcpy(&f_abcd, &abcd, sizeof(f_abcd));
std::memcpy(&f_cdab, &cdab, sizeof(f_cdab));
```

两种拼法的实测结果咱们放在一块看，差别是真的大：

```text
按大端字序拼回浮点：23.5
按低位字在前的字序拼回浮点：2.35811e-41
```

大端字序拼回来的是咱们埋进去的 23.5，换一个字序就跑出一个 2.35811e-41 这样的怪物，而且两种拼法都不会报错，`QModbusDataUnit` 只管把 16 位整数交给您。寄存器内部 16 位之内的字节序是协议规定的大端，这一点在咱们看来没有争议，字与字谁在前谁在后的顺序却没有写进协议的正文，各厂家各定各的，咱们接一台新仪表的时候，核对的方法就是今天这一套：让仪表发一个已知的值，两种字序咱们都拼了一遍，对得上的那个就是它的字序。字内的字节序要不要翻转，同样的办法也验得出来，咱们把原始的字节打在日志里，人工对上一遍也就够了。

## 从原始值到工程单位，换算系数写在说明书里

23.5 这个数本身还不是现场人员要看的量，假设仪表的量程说明写着“实际压力 = 寄存器值 × 0.1 kPa”，那么界面显示的就是 2.35 kPa。系数的出处只能是仪表的说明书或者双方约定的寄存器表，咱们把它写成带名字的常量，别让它光秃秃地埋在代码里：

```cpp
constexpr double kPressureScale = 0.1;   // kPa，出处：仪表说明书的寄存器表
const double pressure = double(f_abcd) * kPressureScale;
```

> 配图待制作：咱们把原始寄存器值、两种字序的拼法与换算后的工程量排成一条流水图（对照：正确字序与错误字序的下游读数）

## RTU 的路径未实测，验证的步骤在这里

实验里走的是 Modbus TCP，RTU 串口的读法在 `QModbusRtuSerialClient` 上，参数换成串口名、波特率这样的几项，请求的构造完全一致。咱们没有串口也没有总线上的从站，RTU 的路径笔者没有实测，您接上 485 转换器和仪表之后可以照下面的步骤核对：把参数按仪表的说明书配好，发一次读的请求，对一对手头的原始十六进制和字序的拼法，换算系数咱们也核对一遍，三样都对上了，链路才算交了差。

## 参考链接

- [Qt 文档 · QModbusClient](https://doc.qt.io/qt-6/qmodbusclient.html)：异步请求、默认 1000 毫秒超时与默认 3 次重试的说明。
- [Qt 文档 · Qt Serial Bus 模块页](https://doc.qt.io/qt-6/qtserialbus-index.html)：模块授权与 Modbus 支持的范围，笔者在模块页核对过。
