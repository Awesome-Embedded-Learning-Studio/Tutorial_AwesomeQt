---
title: "QCamera 速查"
description: "枚举摄像头、搭预览管线、拍照保存、切换设备和录制的写法，咱们按用法逐个讲。"
classes:
  - QCamera
  - QCameraDevice
  - QMediaDevices
  - QMediaCaptureSession
  - QVideoWidget
  - QImageCapture
  - QMediaRecorder
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QCamera 速查

摄像头采集在 Qt 6 里是一个固定的套路，您拿 QMediaDevices 枚举设备，造出了一个 QCamera，把它挂进您的 QMediaCaptureSession，而输出端要预览就给 QVideoWidget，要拍照时给的就是 QImageCapture。本页按用法逐个讲给您，行为上的细节咱们都放在手册页里了。

## 枚举设备，挑一个用

您枚举设备用的是 `QMediaDevices::videoInputs()`，返回的是 QCameraDevice 的列表，`description()` 是给人看的名字，`id()` 是唯一的标识：

```cpp
#include <QMediaDevices>

const QList<QCameraDevice> devices = QMediaDevices::videoInputs();
for (const QCameraDevice &d : devices)
    qDebug() << d.description() << d.id();

const QCameraDevice def = QMediaDevices::defaultVideoInput();
if (def.isNull()) {
    qWarning() << "没有摄像头";
    return;
}
```

`defaultVideoInput()` 找不到标记为默认的设备时，它就把列表的头一个递给您，列表是空的它返回的就是空的设备，所以您创建 QCamera 之前要拿 `isNull()` 查一下。设备插拔的变化，您连 `QMediaDevices::videoInputsChanged` 信号来刷新列表。

## 搭一条预览管线

三个类各干各的，QCamera 管的是设备，QMediaCaptureSession 当的是接线的中枢，QVideoWidget 管的是显示，而它们被您用三句 set 串起来：

```cpp
#include <QCamera>
#include <QMediaCaptureSession>
#include <QVideoWidget>

auto *camera = new QCamera(device, this);
auto *session = new QMediaCaptureSession(this);
auto *preview = new QVideoWidget(this);
session->setCamera(camera);
session->setVideoOutput(preview);
camera->start();
```

您调了 `start()`，画面是异步出现的，启动失败是不会弹框的，所以要连 `QCamera::errorOccurred`，把 `errorString` 显示给您的用户。要停的话您就调 `camera->stop()`。

## 拍照并保存

截图走的是 QImageCapture，您把它挂到 session 上，它就能从摄像头取帧了：

```cpp
#include <QImageCapture>

auto *capture = new QImageCapture(this);
session->setImageCapture(capture);
connect(capture, &QImageCapture::imageCaptured,
        this, [](int id, const QImage &image) {
    image.save(QString("capture_%1.png").arg(id));
});
capture->capture();   // 异步拍一张，返回请求编号
```

`capture()` 的返回值是请求编号，`imageCaptured` 信号里带的也是它，连拍时您靠它区分。想直接存文件的话，您用的是 `captureToFile("photo.jpg")`，存好了 `imageSaved` 会来。摄像头没启动的时候拍照会发 `NotReadyError`，拍之前您拿 `isReadyForCapture()` 查一下最稳。

## 切换设备和热插拔

换设备是不用重搭管线的，您停掉旧的 QCamera，把新的挂了上去，预览和截图的接线都不动：

```cpp
void switchCamera(const QCameraDevice &device) {
    camera_->stop();
    delete camera_;
    camera_ = new QCamera(device, this);
    session_->setCamera(camera_);
    camera_->start();
}
```

插拔了设备，您连 `videoInputsChanged` 重新枚举一遍，把下拉框刷新了就好。

## 录视频：QMediaRecorder

咱们录制挂的还是同一个 session，而格式是在 QMediaFormat 里配的：

```cpp
#include <QMediaRecorder>

auto *recorder = new QMediaRecorder(this);
QMediaFormat format(QMediaFormat::MPEG4);
format.setVideoCodec(QMediaFormat::VideoCodec::H264);
recorder->setMediaFormat(format);
recorder->setOutputLocation(QUrl::fromLocalFile("out.mp4"));
session->setRecorder(recorder);
// camera->start() 之后：
recorder->record();   // recorderStateChanged 里看状态
```

录完您调 `recorder->stop()`，要带声音的话再往 session 上挂一个 QAudioInput。

## 取原始帧：setVideoSink

逐帧处理的时候您不走 QVideoWidget，给管线挂一个新的 QVideoSink 就行：

```cpp
#include <QVideoSink>

auto *sink = new QVideoSink(this);
session->setVideoSink(sink);
connect(sink, &QVideoSink::videoFrameChanged,
        this, [](const QVideoFrame &frame) {
    QImage img = frame.toImage();   // 有拷贝开销
});
```

预览和取帧共用的是一个口，`setVideoSink()` 会顶掉 `setVideoOutput()` 挂的东西，两头都要的话中间要您自己转一手。

## 常用接口速览

| 用途 | 写法 |
| --- | --- |
| 枚举设备 | `QMediaDevices::videoInputs()` |
| 默认设备 | `QMediaDevices::defaultVideoInput()`，用之前查 `isNull()` |
| 启动停止 | `camera->start()`、`camera->stop()`，等价 `setActive()` |
| 设备插拔 | 连 `QMediaDevices::videoInputsChanged` |
| 挂预览 | `session->setVideoOutput(widget)` |
| 拍照取图 | `capture->capture()`，收 `imageCaptured` |
| 拍照存盘 | `capture->captureToFile(path)`，收 `imageSaved` |
| 能不能拍 | `capture->isReadyForCapture()` |
| 录制 | `session->setRecorder()`，`record()` 和 `stop()` |

## 另见

- [手册：QCamera](/beginner/05-other-modules/05-qtmultimedia-camera)，设备列表为什么是快照、capture() 的编号从哪来、换设备要不要重搭管线。
- [文档：QCamera（Qt 6）](https://doc.qt.io/qt-6/qcamera.html)，[QMediaCaptureSession](https://doc.qt.io/qt-6/qmediacapturesession.html)，[QImageCapture](https://doc.qt.io/qt-6/qimagecapture.html)，[QMediaRecorder](https://doc.qt.io/qt-6/qmediarecorder.html)。
