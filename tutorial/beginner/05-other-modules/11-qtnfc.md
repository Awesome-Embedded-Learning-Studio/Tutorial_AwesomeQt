---
title: "QNearFieldManager：NFC 标签检测和 NDEF 读写"
description: "检测 NFC 标签的靠近和移开时，可用性的查询结果为什么会自相矛盾，检测的启动参数怎么选，读写的结果从哪个信号回来，NDEF 消息怎么解析和构造。行为对照 Qt 6.9.1 源码。"
classes:
  - QNearFieldManager
  - QNearFieldTarget
  - QNdefMessage
  - QNdefRecord
  - QNdefNfcTextRecord
  - QNdefNfcUriRecord
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QNearFieldManager：NFC 标签检测和 NDEF 读写

QtNfc 模块管的是您和 NFC 标签打交道这一侧的事，入口是咱们要写的 QNearFieldManager，它负责检测标签的靠近和移开。读写标签归 `targetDetected` 信号带给您的 QNearFieldTarget，标签上的数据本身装在 QNdefMessage 和 QNdefRecord 里，文本和网址两种常见的记录各有现成的子类。它和 QtBluetooth 的分工，咱们一句话说清，QtBluetooth 管的是设备之间的连接，QtNfc 管的是手机当读卡器去碰标签。

创建它您只要一个 manager，问了它一句支不支持，把两个信号连上您的槽，检测就开起来了：

```cpp
#include <QNearFieldManager>
#include <QNearFieldTarget>

auto *nfc = new QNearFieldManager(this);
if (!nfc->isSupported(QNearFieldTarget::NdefAccess))
    return;  // 查询说不行，就别指望这台设备能读标签
connect(nfc, &QNearFieldManager::targetDetected,
        this, &TagWindow::onTargetDetected);
connect(nfc, &QNearFieldManager::targetLost,
        this, &TagWindow::onTargetLost);
nfc->startTargetDetection(QNearFieldTarget::NdefAccess);
```

标签一靠近您的设备，`targetDetected` 就给您一个 QNearFieldTarget，读和写的写法在下面几节里等着您。

## isSupported 和 isEnabled 的回答，各后端不一样

您在 Linux 桌面上写同样的查询，`isSupported(QNearFieldTarget::NdefAccess)` 回答的是支持，什么都不带再问一遍，回答却变成了不支持，而您的机器连一张卡都读不了。这不是您写错了，回答其实是后端给的，而每个后端给法不一样。

私有的基类里，`isEnabled()` 和 `isSupported()` 的默认实现返回的都是 `false`（`qnearfieldmanager_p.h:44–52`），什么后端都没编进去的平台，得到的就是这个冷冰冰的回答。Linux 上编进去的是 PC/SC 后端，它的 `isEnabled()` 无条件返回 `true`（`qnearfieldmanager_pcsc.cpp:56–58`），`isSupported()` 的名单上只列了 TagTypeSpecificAccess 和 NdefAccess 两种问法（`qnearfieldmanager_pcsc.cpp:61–71`），默认的 AnyAccess 参数不在名单里，落进了返回 `false` 的分支。所以三个肯定答案里，前两个是后端无条件乐观的，第三个是您挑对了参数它才点头的。

咱们给界面定的做法是，查询函数的回答只当参考，读卡能力的最终确认交给 `targetDetected` 有没有真的到来。检测开始的时候，界面就显出请贴卡的提示，收到了目标，咱们再把状态推进到读卡。

## startTargetDetection 的参数，换了问法得重开

`startTargetDetection()` 带的 accessMethod 参数，决定了它给咱们报告的是哪一类目标（`qnearfieldmanager.cpp:223–228`）。您要换一种问法，就得调 `stopTargetDetection()` 停掉当前的检测，再重新开一次（`qnearfieldmanager.cpp:213–215` 的注释里写清楚了原因）。

平台之间还有各自的脾气。用 neard 的 Linux 上，检测到头一张标签它就自动停了，您想接着读下一张，就得再调一次 `startTargetDetection()`（`qnearfieldmanager.cpp:219–220` 的注释）。iOS 上您不能把 NdefAccess 和 TagTypeSpecificAccess 同时开起来，传了 AnyAccess 的话，它会被当成 NdefAccess 来用（`qnearfieldmanager.cpp:216–218` 的注释）。

`targetDetected` 交给您的 QNearFieldTarget，所有权归 manager（`qnearfieldmanager.cpp:103–105` 的注释），所以您不要在槽里 delete 它，标签移开了之后，`targetDetected` 这边的 `targetLost` 里给您用的才是 `deleteLater()`（`qnearfieldmanager.cpp:107`、`qnearfieldmanager.cpp:121` 的注释都写了）。

## 读和写都是异步的，结果从信号回来

您调 `readNdefMessages()`，它马上返回给您的就是一个 RequestId，真正的数据是晚一点才来的（`qnearfieldtarget.cpp:310–315`）。标签不支持读 NDEF 的时候，返回的就是无效的 id，您拿 `isValid()` 一验就知道了（`qnearfieldtarget.cpp:166–169`）。咱们每读完一条 NDEF 消息，收到的就是一次 `ndefMessageRead`，全部读完了，收到的才是 `requestCompleted`（`qnearfieldtarget.cpp:302–304` 的注释）。写走的是 `writeNdefMessages()`（`qnearfieldtarget.cpp:325–330`），写成功发的也是 `requestCompleted`（`qnearfieldtarget.cpp:322–324` 的注释）：

```cpp
auto id = target->readNdefMessages();
if (!id.isValid())
    return;  // 这个标签不支持读 NDEF
connect(target, &QNearFieldTarget::ndefMessageRead,
        this, &TagWindow::onNdefRead);
connect(target, &QNearFieldTarget::error,
        this, &TagWindow::onNfcError);
```

出错的时候，`error()` 信号把错误码带给您，您在 `qnearfieldtarget.h:50–63` 里能查到全部的码，读失败给您的是 NdefReadError，写失败给您的是 NdefWriteError，标签出了感应范围就是 TargetOutOfRangeError。您等不及信号的话，就调 `waitForRequestCompleted()`（`qnearfieldtarget.cpp:372–377`）把自己阻塞住了，它帮您等到超时为止。

有一处老代码迁移时最容易绊住您的地方，Qt 6 里已经没有 `ndefMessageWritten` 这个信号了，6.9.1 的头文件里只有 `ndefMessageRead`（`qnearfieldtarget.h:112`），所以写成功的标志就是 `requestCompleted`。您从 Qt 5 的例子照搬过来的 `connect(target, &QNearFieldTarget::ndefMessageWritten, ...)` 是编不过的，改连 `requestCompleted` 就好了。

## 空标签读 NDEF，报的是 NdefReadError

您拿一张新买的标签贴上去，读请求失败了，`error()` 里带的是 NdefReadError。标签出厂格式化过、但还没有人往里写过消息的时候，NFC Forum 给了它一个名字，咱们读到的就是 INITIALIZED 状态，6.9.1 的注释里写明了对它发起的读请求会以 NdefReadError 失败（`qnearfieldtarget.cpp:306–308`），理由咱们也说得清，标签是支持 NDEF 的，但上面还没有给您读的消息。

所以收到 NdefReadError 不一定是坏事，您头一个该想的就是这不是一张没写过的新标签。程序里您可以把这个错误码单独认出来，提示用户该贴的是一张写过数据的标签，而不是甩给他一个冷冰冰的错误。

## 解析 NDEF 消息，记录的类型靠 isRecordType 认

咱们看到 QNdefMessage 继承自 `QList<QNdefRecord>`，一条消息就是咱们手里一个记录列表（`qndefmessage.cpp:22–24` 的注释），您拿迭代器遍历就行了。原始字节解析回来用的是 `fromByteArray()`，解析出错的时候它返回的是一条空消息（`qndefmessage.cpp:53–61`），这一点您要拿 `isEmpty()` 单独验，解析失败了的话，咱们拿到的和空消息是同一个返回值。

您要认一条记录是不是文本或网址，用的就是模板函数 `isRecordType<T>()`（`qndefrecord.h:44–49`），每种具体的记录类型用宏展开了各自的特化版本，比的就是类型名格式和类型字段两样（`qndefrecord.h:72–79`）：

```cpp
for (const QNdefRecord &record : message) {
    if (record.isRecordType<QNdefNfcTextRecord>()) {
        QNdefNfcTextRecord text(record);
        qDebug() << text.text();
    } else if (record.isRecordType<QNdefNfcUriRecord>()) {
        QNdefNfcUriRecord uri(record);
        qDebug() << uri.uri().toString();
    }
}
```

也有项目里直接写 `record.typeNameFormat() == QNdefRecord::NfcRtd && record.type() == "T"` 的，您看得出它判断的其实是同样两样东西，效果和模板函数是一样的，写哪种就看您的代码里哪样读起来顺。

## 文本记录的编码和语言，装在同一个状态字节里

文本记录的载荷，咱们看到的头一个字节是个状态字节，最高位标记了内容是 UTF-16 还是 UTF-8，低 6 位存的是语言标签的长度，`text()` 解码的时候照它把后面的字节流切开（`qndefnfctextrecord.cpp:82–98`）。所以您能算出来，一条文本记录里的语言标签，最长也就是咱们看到的 63 字节，内容实际是从 `1 + 语言长度` 的偏移开始的。

`setText()` 有个顺手的默认行为，载荷还是空的时候，它自动把 locale 设成了系统的语言（`qndefnfctextrecord.cpp:103–106`），所以您不调 `setLocale()` 也不是没有语言标签。想固定写 `en` 或 `zh` 的话，`setLocale()` 把您给的语言写成 Latin1 字节（`qndefnfctextrecord.cpp:63–77`），编码您用 `setEncoding()` 来定。

## URI 记录的前缀缩写，写和读各走一遍表

URI 记录为了省标签上那一点空间，常见的前缀用一个字节表示，6.9.1 里维护着一张 35 项的缩写表（`qndefnfcurirecord.cpp:32–69`），咱们把编号一起数了，`http://www.` 占了 1 号，`https://www.` 占了 2 号，`http://` 占了 3 号，`https://` 占了 4 号，`tel:` 占了 5 号。写进去的时候，`setUri()` 帮您从头扫表，匹配上了就把前缀换成一个字节（`qndefnfcurirecord.cpp:92–106`），哪一个都没匹配上的话，它就写 0 号前缀加完整的 URI（`qndefnfcurirecord.cpp:112–118`）。读出来的时候，`uri()` 反着查表给您还原（`qndefnfcurirecord.cpp:74–88`）。

表里 `http://www.` 排在 `http://` 的前面，扫描又是从小号往大号走的，所以您写 `setUri(QUrl("http://www.qt.io"))`，存下来的是 1 号前缀，恰好是最省字节的写法。前缀的事您不用替它操心，写完整的网址让它自己挑就行了。

## 入库之前，用 toByteArray 算消息多大

标签的可用空间是很小的，便宜的贴纸只有一百多到几百字节，您把超了容量的消息写进去，得到的就是一次 NdefWriteError。写以前您就拿了 `toByteArray()` 把消息序列化一遍，`size()` 出来的就是实际要写的字节数（`qndefmessage.cpp:271–273`），咱们拿它和标签的容量比一比，您再决定装多少东西进去。

另一个细节咱们也说给您，空消息序列化的时候，它被写成了一条空记录（`qndefmessage.cpp:275–276`），所以您拿它清空标签，得到的是一条空记录，而不是零字节。

## 另见

- [速查：QtNFC](/cheatsheet/05-other-modules/11-qtnfc)，检测、读取、写入和 NDEF 记录构造的速查卡。
- [手册：QtBluetooth](/beginner/05-other-modules/10-qtbluetooth)，扫描设备、经典蓝牙串口和 BLE 读写，设备间连接那一侧。
- [教程：Qt NFC 读卡时的贴近提示、重复读取与平台限制](/gui/20-devices-and-field-data/06-nfc-read-proximity-limits)，isSupported 三种问法的回答摆在一起，还有重复读取的防抖。
- [文档：QNearFieldManager（Qt 6）](https://doc.qt.io/qt-6/qnearfieldmanager.html)，[QNearFieldTarget](https://doc.qt.io/qt-6/qnearfieldtarget.html)，[QNdefMessage](https://doc.qt.io/qt-6/qndefmessage.html)，[QNdefRecord](https://doc.qt.io/qt-6/qndefrecord.html)，[QNdefNfcTextRecord](https://doc.qt.io/qt-6/qndefnfctextrecord.html)，[QNdefNfcUriRecord](https://doc.qt.io/qt-6/qndefnfcurirecord.html)。
