---
title: "从串口字节流中辨认数据帧，保存一段可重放的样本"
description: "咱们给串口字节流定一种带帧头、长度、校验的帧格式，写一个能独立测试的解析器，把一段样本存下来在无设备的电脑上重放。"
current_status:
  title: 示例有试跑记录
  detail: 第 20 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 从串口字节流中辨认数据帧，保存一段可重放的样本

串口送上来的是连绵的字节流，界面要的却是一帧一帧有含义的数据，中间这道转换就是咱们这一篇的活。您带着第 1 篇的 `QSerialPort` 认识就够了（字节流的读法在[大文本按行读，二进制按格式读：QFile 与两种数据流](/gui/09-documents-and-files/05-read-lines-and-binary)的那一篇），学完了这些之后，您手里会有一个帧头、长度、校验俱全的解析器，还有一段保存在文本里的样本，接不接设备咱们都能把解析的逻辑跑起来。本篇的实验笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 下编译运行过，Qt 行为按 6.9.1 的文档与源码核对。`field-lab` 用到的 `Qt6SerialPort` 模块在咱们的实验机上是装好的，授权是商业许可、LGPL-3.0 或 GPL-2.0 的组合，笔者在模块页核对过。

## 帧格式咱们自己定，定得越简单越好

现场的协议千差万别，咱们教学的格式取的是最常见的那一类骨架：一个字节的帧头 `0xAA`，一个字节的载荷长度，载荷的本体，末尾一个字节的校验，校验值是载荷逐字节求和以后取低 8 位的余数。定下来的格式咱们写在下面：

```text
AA | LEN | PAYLOAD[LEN] | CHECKSUM
```

校验咱们选求和而不选 CRC，原因是求和的结果一眼就能验算，出错的样子也典型，您以后换 CRC 的时候只需要替换计算的那几行，解析的骨架不用动。帧头的作用是让解析器在字节流里重新找到边界，长度字段让解析器知道了一帧到底有多长，两者配合了起来，错位、半帧这样的状况才有办法处理。

## 解析器写成纯逻辑，不碰任何界面

`frame_parser.h` 里的 `FrameParser` 是咱们写的一个不依赖界面的类，`feed()` 收任意长度的字节，内部的缓冲区攒着半条帧，凑够了就切出一帧来判定：

```cpp
void FrameParser::feed(const QByteArray &data)
{
    buffer_ += data;
    while (buffer_.size() >= kMinFrameSize) {
        if (buffer_[0] != kHead) {
            buffer_.remove(0, 1);
            ++bad_count_;   // 不是帧头的字节，丢掉一个继续找
            continue;
        }
        const int payload_len = static_cast<unsigned char>(buffer_[1]);
        const int frame_len = payload_len + 3;
        if (buffer_.size() < frame_len)
            return;   // 半条帧，留在缓冲区里等后面的字节
        int sum = 0;
        for (int i = 0; i < payload_len; ++i)
            sum += static_cast<unsigned char>(buffer_[2 + i]);
        LabFrame frame;
        frame.ok = static_cast<unsigned char>(sum & 0xFF)
            == static_cast<unsigned char>(buffer_[2 + payload_len]);
        if (!frame.ok)
            ++bad_count_;
        frame.payload = buffer_.mid(2, payload_len);
        frames_.append(frame);
        buffer_.remove(0, frame_len);
    }
}
```

这个类写成纯逻辑是有用意的，您以后给解析逻辑写自动化测试的时候，把构造好的字节直接喂进去就能断言结果，不需要打开任何的窗口。字节流的三个麻烦它都接了：错位的字节会被逐个丢掉，直到找到了帧头为止，半条帧会安静地留在缓冲区里，坏帧会被记下数量、载荷照样交出来给咱们看。

## 一段样本，好帧坏帧半帧都在里头

咱们设计的样本是十六个字节，里头装着两条完好帧、一条校验错的帧、末尾还有一条只来了一半的帧：

```text
AA 02 01 17 18   好帧，载荷 01 17，求和 18，对得上
AA 02 02 C8 CA   好帧，载荷 02 C8，求和 CA，对得上
AA 02 01 17 FF   坏帧，校验应该是 18，来的却是 FF
AA 02 01         半帧，载荷声明了 2 字节，只到了 1 字节
```

十六个字节的十六进制串连起来就是 `AA02011718AA0202C8CAAA020117FFAA0201`。`replaySample()` 把样本喂给了咱们写的解析器，实验机上跑出来的判定原样贴着：

```text
帧 好：0117
帧 好：02c8
帧 坏：0117
好帧 2 条，坏帧 1 条，缓冲区剩 3 字节
```

咱们逐行对一遍：两条好帧的载荷都完整地交了出来，坏帧的载荷也交了，只是它的 `ok` 是 `false` 的，末尾的三个字节因为长度字段声明了 2 字节载荷而实际只到了 1 字节，被留在了缓冲区里等着。“剩 3 字节”这个数字值得您多看一眼，它就是半帧在真实串口上的常态，下一批字节到了，`feed()` 接着上一回的缓冲区继续切，样本末尾补一个 `18` 就能凑成完整的第三条帧，您可以自己试一遍。

## 样本存下来，换台没有设备的电脑也能跑

样本的保存咱们用最直白的形态，把上面那段十六进制的串存进一个文本的文件里，一行放的是一个样本，您手上已经拿得到这些字节了。重放的时候读回字符串，把它交给 `QByteArray::fromHex()` 还原成了字节，剩下的解析路径和真设备的完全一致：

```cpp
const QByteArray sample = QByteArray::fromHex("AA02011718AA0202C8CAAA020117FFAA0201");
parser.feed(sample);
```

这一卷的八篇都靠样本重放来自己证明解析的逻辑，设备的缺席不再挡学习的路。`field-lab` 的重放模式跑完就用 `QTimer` 安排了退出，您在自己的工程里跑这类批处理式的验证，也用同样的方式收了尾，别让窗口一直挂在咱们的桌面上。要说重放路的边界，帧与帧之间的到达时序、半帧在断线之后停留多久，这些是字节流时间上的事，样本重放不了，咱们得接上真设备观察，验证的步骤是让设备按您关心的速率发帧，中途咱们把线拔掉一次，看重放解析器和在线解析器给的结果一致不一致。

> 配图待制作：笔者把样本的十六个字节标上帧边界画成分段图（对照：解析器切出来的四段判定结果）

## 参考链接

- [Qt 文档 · QSerialPort](https://doc.qt.io/qt-6/qserialport.html)：`readyRead` 与 `readAll()` 的收发路径，字节进缓冲区的时机。
- [Qt 文档 · Qt Serial Port 模块页](https://doc.qt.io/qt-6/qtserialport-index.html)：模块授权，笔者在模块页核对过。
