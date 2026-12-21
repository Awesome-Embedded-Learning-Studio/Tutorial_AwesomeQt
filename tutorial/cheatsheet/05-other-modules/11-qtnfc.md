---
title: "QtNFC 速查"
description: "检测 NFC 标签、读取和写入 NDEF 消息、构造文本与 URI 记录，笔者按用法逐个讲。"
classes:
  - QNearFieldManager
  - QNearFieldTarget
  - QNdefMessage
  - QNdefNfcTextRecord
  - QNdefNfcUriRecord
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QtNFC 速查

QtNFC 的入口是标签检测，往后是 NDEF 消息的读和写，笔者在本页按用法讲了一遍，每节管的是一个场景。行为为什么会这样、哪一步会出事，笔者都放在了手册页里，本页您只看怎么写。

## 检测标签，QNearFieldManager

您要感知标签的靠近和移开，就创建您的 manager，问了设备一句支不支持，把两个信号连上您的槽，检测就开起来了：

```cpp
#include <QNearFieldManager>
#include <QNearFieldTarget>

auto *nfc = new QNearFieldManager(this);
if (!nfc->isSupported(QNearFieldTarget::NdefAccess))
    return;  // 查询说不支持就别往下走了
connect(nfc, &QNearFieldManager::targetDetected,
        this, &TagWindow::onTargetDetected);
connect(nfc, &QNearFieldManager::targetLost,
        this, &TagWindow::onTargetLost);
nfc->startTargetDetection(QNearFieldTarget::NdefAccess);
```

标签一靠近您的设备，`targetDetected` 就把一个 QNearFieldTarget 交给您，标签移开了，`targetLost` 里您给它调的是 `deleteLater()`。要停检测了，您调的是 `stopTargetDetection()`。

## 读 NDEF 消息，readNdefMessages

您拿到了 `targetDetected` 给的 target，调 `readNdefMessages()` 就发起了读取，返回的 id 无效就说明它不支持读 NDEF：

```cpp
#include <QNdefMessage>
#include <QNdefNfcTextRecord>
#include <QNdefNfcUriRecord>

auto id = target->readNdefMessages();
if (!id.isValid())
    return;
connect(target, &QNearFieldTarget::ndefMessageRead,
        this, [](const QNdefMessage &message) {
    for (const QNdefRecord &record : message) {
        if (record.isRecordType<QNdefNfcTextRecord>()) {
            QNdefNfcTextRecord text(record);
            qDebug() << text.text();
        } else if (record.isRecordType<QNdefNfcUriRecord>()) {
            QNdefNfcUriRecord uri(record);
            qDebug() << uri.uri().toString();
        }
    }
});
```

咱们每读完一条消息，收到的就是一次 `ndefMessageRead`，全部读完了，收到的是 `requestCompleted`。出错的话，`error()` 把错误码带给您，读失败给您的就是 NdefReadError。

## 写 NDEF 消息，writeNdefMessages

您要把消息写进标签，把装好的消息装进列表传给 `writeNdefMessages()`：

```cpp
QNdefMessage message;
QNdefNfcUriRecord uri;
uri.setUri(QUrl("https://doc.qt.io"));
message.append(uri);
target->writeNdefMessages({message});
```

写成功了，您收到的是 `requestCompleted`，Qt 6 里没有 `ndefMessageWritten` 信号给您连。写失败的话，`error()` 里给您的是 NdefWriteError，多半是标签装不下或者它是只读的。

## 构造文本记录，QNdefNfcTextRecord

您要在标签上存一段文字，建的就是您的文本记录，内容、语言和编码都由您来定：

```cpp
QNdefNfcTextRecord text;
text.setText("Hello");
text.setLocale("en");
text.setEncoding(QNdefNfcTextRecord::Utf8);
```

`setText()` 存的是您给的内容，不调 `setLocale()` 的话，它替您写入了系统的语言。读回来您用的是 `text()` 和 `locale()`。

## 构造 URI 记录，QNdefNfcUriRecord

您要存一个网址或电话，用的就是 URI 记录，常见的前缀它替您压成一个字节来省空间：

```cpp
QNdefNfcUriRecord uri;
uri.setUri(QUrl("https://doc.qt.io"));
qDebug() << uri.uri().toString();  // 读回来是完整的网址
```

`setUri()` 存的时候把前缀缩写了，`uri()` 读回来给您还原成完整的 QUrl，两头您都只管写完整的字符串。

## 消息和字节互转，toByteArray 与 fromByteArray

您要在写入前算消息多大，序列化一次再取 `size()` 就行了。拿到了原始字节，解析回来用的就是 `fromByteArray()`：

```cpp
QByteArray raw = message.toByteArray();          // 写入前算它的大小
QNdefMessage parsed = QNdefMessage::fromByteArray(raw);
if (parsed.isEmpty())
    return;  // 空消息和解析失败是同一个返回值，您要单独验
```

`toByteArray()` 给您的就是实际要写进标签的字节数，咱们拿它和标签容量比一比，您就知道装不装得下。

## 另见

- [手册：QNearFieldManager](/beginner/05-other-modules/11-qtnfc)，可用性查询为什么自相矛盾、空标签读 NDEF 报什么错、URI 前缀缩写怎么走表。
- [文档：QNearFieldManager（Qt 6）](https://doc.qt.io/qt-6/qnearfieldmanager.html)，[QNearFieldTarget](https://doc.qt.io/qt-6/qnearfieldtarget.html)，[QNdefMessage](https://doc.qt.io/qt-6/qndefmessage.html)。
