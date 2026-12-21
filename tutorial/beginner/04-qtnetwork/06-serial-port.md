---
title: "QSerialPort：打开、readyRead 和拔线"
description: "参数写在 open 之前为什么会替您应用到硬件上，端口名怎么变成设备路径，readyRead 一次能带多少数据，write 返回了字节走到哪一步，USB 线拔掉之后错误码是什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QSerialPort
  - QSerialPortInfo
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSerialPort：打开、readyRead 和拔线

QSerialPort 管的是一块串口设备的打开、配置和收发，咱们写它的时候走的是和 QTcpSocket 同一套路数，数据到了发 `readyRead`，发送的时候走 `write`。设备列表的枚举归 QSerialPortInfo 管，网络那边的用法写在手册的 [QTcpSocket](/beginner/04-qtnetwork/01-tcp-socket) 一页。

咱们摆出一个能用的串口，参数在打开之前就配好了，打开失败的时候 `errorString()` 会给您一个原因：

```cpp
auto *serial = new QSerialPort(this);
serial->setPortName("/dev/ttyUSB0");    // Windows 上写 "COM3"
serial->setBaudRate(QSerialPort::Baud115200);
serial->setDataBits(QSerialPort::Data8);
serial->setParity(QSerialPort::NoParity);
serial->setStopBits(QSerialPort::OneStop);
serial->setFlowControl(QSerialPort::NoFlowControl);
if (!serial->open(QIODevice::ReadWrite))
    qWarning() << serial->errorString();
```

## 参数写在 open 之前，open 会替您应用到硬件上

您在打开之前调 `setBaudRate()` 这几个函数，它们其实没有去碰设备，数值只是存进了对象里，源码里的判断是“没有打开就直接收下”（`qserialport.cpp` 的 518、579 行），真正的应用发生在 `open()` 里。落到硬件上的是 `open()` 里的 `initialize()`，它把 termios 的公共属性、数据位、校验位、停止位、流控一样一样设了过去，波特率放在了末尾（`qserialport_unix.cpp:854–864`）。

四项参数的出厂值写在 `qserialport.cpp` 的 512、572、623、678 行，咱们看到的是 9600 波特、8 位数据位、无校验和 1 位停止位。所以 `setBaudRate()` 您要是漏写了，打开是能成功的，只是速率停在了 9600，您收到的就是乱码。

## 端口名怎么变成系统里的设备路径

`setPortName("ttyUSB0")` 您写的是短名，打开的时候走的是长路径。转换的规则在 `portNameToSystemLocation()` 里，以 `/`、`./`、`../` 开头的名字照原样用，其余的都被补上了 `/dev/` 前缀（`qserialportinfo_unix.cpp:441–445`）。Windows 那边的 `\\.\COM3` 前缀是系统 API 要的，`portName()` 的注释表里写了它的来历（`qserialport.cpp:410–414`）。

所以您想打开 `/dev` 之外的路径，写全路径就行了，短名的落点永远在 `/dev` 底下。`portName()` 读回来的就是去了前缀的短名（`qserialport.cpp:423–427`）。

## 打开成功，errorOccurred 也会响一次

您连了 `errorOccurred` 之后打开端口，打开成功的时候它也会给您发一次，带的错误码是 `NoError`。文档在 `open()` 的注释里写明了这是历史原因留下的，为了兼容一直保留着（`qserialport.cpp:442–444`）。来路是这样的：`open()` 的开头调了 `clearError()`（`qserialport.cpp:464`），而 `clearError()` 把 `NoError` 交给了 `setError()`（`qserialport.cpp:971–975`），真正的发射者是 `setError()`（`qserialport.cpp:62–70`）。

所以咱们在槽里要滤掉 `NoError`，成功的信号就不算报错了。

## 同一时间只有一个进程能打开串口

别的串口工具占着端口的时候，您的 `open()` 会失败。您调 `open()` 的时候，Qt 替您在锁文件上试着加锁，锁失败了就报 `PermissionError`（`qserialport_unix.cpp:283–298`）。文件开了之后还有一步 `TIOCEXCL`，它告诉驱动这块设备被独占了（`qserialport_unix.cpp:838–841`），类文档里也写明了串口是独占访问的（`qserialport.cpp:92–93`）。

`EBUSY` 在错误码映射里归进了 `PermissionError`（`qserialport_unix.cpp:923–925`），`errorString()` 给您的就是系统的那句提示，意思是设备被占用了。打开失败的时候您照错误码查就行，设备不存在对应的是 `DeviceNotFoundError`，权限不足和被占用都落在了 `PermissionError` 上（`qserialport_unix.cpp:911–925`）。把 minicom 之类的工具关掉，端口就还给您了。

## readyRead 来了，一次能读多少

数据到了内核缓冲，Qt 的读通知就被触发了，咱们从 `readNotification()` 里看到一次搬运的上限是 32768 字节（`qserialport_unix.cpp:740–759`，块大小定义在 `qserialport_p.h` 的 68–70 行），搬到了新数据它才发 `readyRead`（`qserialport_unix.cpp:777–784`）。

咱们按下位机的意思发了 10 字节，`readAll()` 读到的未必是完整的 10 个，有的回合只有 3 个，剩下的留给下一次。串口给您的只是一段段的字节流，消息的边界不存在，切帧的活归您的代码。常见的做法是收进缓冲区攒着，凑够了一帧就取走一帧：

```cpp
m_rxBuffer.append(serial->readAll());
// 帧格式：0xAA 0x55 + 1 字节长度 + 数据 + 1 字节校验
while (m_rxBuffer.size() >= 4) {
    if (quint8(m_rxBuffer[0]) != 0xAA || quint8(m_rxBuffer[1]) != 0x55) {
        m_rxBuffer.remove(0, 1);   // 帧头不对，丢一个字节接着找
        continue;
    }
    const int frameLen = 2 + 1 + quint8(m_rxBuffer[2]) + 1;
    if (m_rxBuffer.size() < frameLen)
        break;                     // 还不齐，等下一次 readyRead
    processFrame(m_rxBuffer.left(frameLen));
    m_rxBuffer.remove(0, frameLen);
}
```

读缓冲的默认大小是 0，意思是无限的，数据攒在里面丢不了（`qserialport.cpp:992–998`）。您长时间不去读又不限大小，缓冲里的积压就一直涨，怕内存的话 `setReadBufferSize()` 给它一个上限，满了之后 Qt 暂停读端口。等您取走了数据，它就接着读（`qserialport.cpp` 的 1008–1030 行和 `qserialport_unix.cpp` 的 748–756 行）。

## write 返回了，字节还没有出门

咱们把要发的数据交给 `write()`，它把数据追加进了发送缓冲，马上就把字节数返回了（`qserialport_unix.cpp:876–882`）。真正的写出发生在控制权交回事件循环之后，`startAsyncWrite()` 把缓冲里的内容往外搬（`qserialport_unix.cpp:789–811`）。所以 `write()` 返回的时候，字节还留在 Qt 的缓冲里，线路上的还没有它们的份。

多数的时候您不用管，所以事件循环自己就把数据送了出去。要确认字节出了门，您可以连 `bytesWritten` 看进度，或者调 `flush()` 把缓冲里的数据立刻往外挤一把（`qserialport.cpp:898–926`）。没有事件循环的程序里，`waitForBytesWritten()` 就是给您阻塞等待用的（`qserialport.cpp:1117–1132`）。

115200 波特下每秒出门的字节大概一万出头，大批量发送的时候您分块发、看着 `bytesToWrite()` 的存量，缓冲里的积压才不会越堆越高。

## USB 线拔掉之后，错误码是 ResourceError

USB 转串口的线被碰掉，设备就从系统里消失了，文件描述符上接下来的读会出错。咱们在错误映射里看到的，是 `EIO`、`EBADF`、`EAGAIN` 都归进了 `ResourceError`（`qserialport_unix.cpp:926–937`），读和写走的两条路都会报它（`qserialport_unix.cpp` 的 763–770、796–801 行）。

读通知在这个错误上是被关掉的（`qserialport_unix.cpp:765–768`），所以端口不会自己缓过来，线插回去了也不会自己恢复。您的槽里见到 `ResourceError`，要做的是 `close()`、清掉接收缓冲，再按您的策略重试打开，退避重连的完整路，在教材的《从端口枚举到拔线重连：QSerialPort 与连接状态提示》一篇里，咱们照着它接就能用。

## close 的时候，端口设置会被还原

咱们打开端口的时候，Qt 把当时的 termios 存了一份（`qserialport_unix.cpp:843–847`）。6.9 加了一个 `settingsRestoredOnClose` 属性，它的默认值是 `true`，`close()` 的时候，会把存下的设置设回去（`qserialport.cpp` 的 1192–1226 行，还原的实现写在 `qserialport_unix.cpp` 的 331–334 行）。

咱们改过的波特率、校验位，关了串口之后就还给了系统，别的程序接着开同一个口，看到的还是打开之前的设置，您设的 115200 不会留到下一次。您想把自己的参数留在端口上，`setSettingsRestoredOnClose(false)` 一句就够了，macOS 上的行为不一样，系统关口的时候总会还原（`qserialport.cpp:1207–1209`）。

## 跑一跑配套的工程

入门示例是笔者跑的控制台程序，里面装了三段演示，第一段把系统串口枚举了出来，第二段配置了一个端口并打开它，第三段在一块攒起来的字节流上切帧。

```bash
cmake -S src/examples/beginner/04-qtnetwork/06-serial-port-beginner -B build/serial-port-beginner
cmake --build build/serial-port-beginner
./build/serial-port-beginner/serial_port_beginner
```

串口有几个、叫什么，您跑一遍就知道了，打出来的是几就是几。笔者的机器上没有可用的设备，枚举列出的是一排板载串口，打开的演示照实报了失败，帧解析的一段不需要硬件，收进来的字节流被切成了三帧：

```text
=== Demo 3: Frame Parsing Simulation ===
  Frame format: AA 55 [len] [data...] [xor_checksum]
  Parsing frames from buffer:
  [Frame 1 ] Valid - Payload: "48 65 6c 6c 6f" ASCII: "Hello"
  [Frame 2 ] Valid - Payload: "51 74 53 65 72 69 61 6c 50 6f 72 74" ASCII: "QtSerialPort"
  [Frame 3 ] Valid - Payload: "01 02 03 04 05" ASCII: "\x01\x02\x03\x04\x05"
  Parsed 3 frame(s), 0 bytes remaining in buffer.
```

进阶示例演示的是一个状态机式的协议解析器，咱们喂单字节、喂连发、喂坏校验，各跑了一遍，末尾还附了一段串口枚举：

```bash
cmake -S src/examples/advanced/04-qtnetwork/06-serialport-advanced -B build/serialport-advanced
cmake --build build/serialport-advanced
./build/serialport-advanced/06-serialport-advanced
```

前三个演示不碰设备也跑完了，笔者跑出来的关键几行是这样的：

```text
=== Demo 1: Single frame, byte-by-byte feeding ===
  Frame parsed: cmd=0x10, payload="Hello"
=== Demo 2: Multiple frames, burst feeding ===
  Frames parsed: 3
=== Demo 3: Corrupted frame detection ===
  Errors detected: 1
  Error type: kChecksumMismatch
```

咱们换着法子喂它，逐字节地喂和一把喂进去，解析出的帧数是一样的，这正是 `readyRead` 切帧要撑住的两头。

## 另见

- [速查：QSerialPort](/cheatsheet/04-qtnetwork/06-serial-port)，创建、枚举、配置、收发的速查卡。
- [手册：QTcpSocket](/beginner/04-qtnetwork/01-tcp-socket)，同一套异步读写在网络那边的样子。
- [教程：从端口枚举到拔线重连：QSerialPort 与连接状态提示](/gui/20-devices-and-field-data/01-serialport-enumerate-reconnect)，打开失败的错误码和退避重连。
- [教程：从串口字节流中辨认数据帧，保存一段可重放的样本](/gui/20-devices-and-field-data/02-serial-frame-parsing-replay)，帧解析器怎么脱离设备单独测。
- [教程：当采样速度超过屏幕刷新速度，怎样保留异常峰值](/gui/20-devices-and-field-data/07-overshoot-sampling-keep-peaks)，串口采样进来之后的数据处理。
- [文档：QSerialPort（Qt 6）](https://doc.qt.io/qt-6/qserialport.html)，[QSerialPortInfo](https://doc.qt.io/qt-6/qserialportinfo.html)，[QtSerialPort 模块](https://doc.qt.io/qt-6/qtserialport-index.html)，[Terminal 官方示例](https://doc.qt.io/qt-6/qtserialport-terminal-example.html)。
