---
title: "QCamera：摄像头采集管线的接线、启停和拍照"
description: "设备列表为什么是快照、插拔了摄像头谁来通知您，start() 之后画面没出错误去哪接，session 怎么接线、换设备要不要重搭，capture() 返回的编号和没准备好时的 -1。行为对照 Qt 6.9.1 源码。"
classes:
  - QCamera
  - QCameraDevice
  - QMediaDevices
  - QMediaCaptureSession
  - QVideoWidget
  - QImageCapture
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QCamera：摄像头采集管线的接线、启停和拍照

QCamera 管的是摄像头设备本身，您让它开、让它停，出错的时候它把原因报给您。设备的枚举归 QMediaDevices 管，画面的显示归 QVideoWidget 管，拍下来的照片归 QImageCapture 管，而您把这些类串成采集管线，用的是 QMediaCaptureSession。播放音频视频走的是 QMediaPlayer 的播放管线，和采集这边的分工，写在手册的 [QtMultimedia 音视频播放](/beginner/05-other-modules/04-qtmultimedia-player) 一页里。

最短的一条预览管线，您五句就能摆出来：

```cpp
#include <QCamera>
#include <QMediaCaptureSession>
#include <QVideoWidget>

auto *camera = new QCamera(QMediaDevices::defaultVideoInput(), this);
auto *session = new QMediaCaptureSession(this);
auto *preview = new QVideoWidget(this);
session->setCamera(camera);
session->setVideoOutput(preview);
camera->start();
```

## 设备列表是快照，插拔摄像头要靠信号

您在程序启动时调 `QMediaDevices::videoInputs()`，它每次调用都从平台层取一份当下的列表给您（`qmediadevices.cpp:166–170`），返回的只是快照。您把结果抄下来存成了成员变量，而用户后来插上一个 USB 摄像头的时候，存下来的列表不会自己变，下拉框也就一直是旧的名字。设备变了要收到通知，您连的是 `QMediaDevices::videoInputsChanged` 信号。

监听也不是 Qt 一启动就替您开着的。咱们去读 `QMediaDevices::connectNotify()` 的实现，您的代码真的连上了 `videoInputsChanged`，Qt 才会去把平台的设备监听接起来（`qmediadevices.cpp:271–303`），为的是不碰摄像头的程序不去拉起设备跟踪的管线。咱们不连信号、只在启动时枚举一次的话，插拔设备的全过程程序是无感的。

`QMediaDevices::defaultVideoInput()` 返回的是标记为默认的设备，列表里没有谁标了默认，它就把头一个设备递给您（`qmediadevices.cpp:250–258`）。列表本身是空的，它返回的就是一个空的 QCameraDevice，所以您创建 QCamera 之前要拿 `isNull()` 查一下。

## start() 调完画面没出，错误去 errorOccurred 里接

`start()` 干的事和 `setActive(true)` 是同一件，`stop()` 对应的就是 `setActive(false)`（`qcamera.cpp:268–273`）。您调了 `start()`，QCamera 把您的命令递给了平台后端，而设备在平台那头真的起来了，`activeChanged` 这才把 true 带给您。启动是异步的，从调用到出画面隔几百毫秒是正常的，所以您别把 `start()` 一返回当成画面就在了。

设备不在、被别的程序占着或者权限被拒，Qt 是不会弹任何对话框的，错误走的是 `errorOccurred` 信号，QCamera 在构造时就把平台后端的 `activeChanged` 和 `errorOccurred` 都转发给了您（`qcamera.cpp:169–171`）。咱们在一台没插摄像头的机器上跑过，`start()` 之后咱们读回来的 `isActive` 是 false，您收到的错误串是 “No camera detected”，枚举、权限和拒绝时的提示，教材的《摄像头预览与拍照：设备切换、权限拒绝和隐私提示》里有完整的对照。您把 `errorString` 显示到界面上，用户才知道画面为什么是黑的。

咱们连信号都不连的时候，`error()` 也有个兜底的值可读，而平台控制还没挂上，它返回的就是 `QCamera::CameraError`（`qcamera.cpp:279–284`）。所以界面上要有话给用户看，`errorOccurred` 这个信号您是不能省的。

## 换摄像头不用重搭管线，session 挂的就是一个输入端

多摄像头的机器上您让用户挑设备，做法是停掉旧的 QCamera，销毁了，再造一个新的挂回 session。`setCamera()` 会把旧的摄像头从本 session 摘掉，而摄像头要是还挂在别的 session 上，它也会被摘走了，所以一个摄像头同一时刻只归一个 session 管（`qmediacapturesession.cpp:268–293`）。您换的只是输入端，`setVideoOutput()` 和 `setImageCapture()` 挂上去的东西都不用动。

`setVideoOutput()` 接的参数是 QObject，它靠的是可调用方法 `videoSink()` 这个约定，QMediaCaptureSession 拿反射去调您传进来的对象的 `videoSink()`，把返回的 QVideoSink 接进管线（`qmediacapturesession.cpp:558–571`）。QVideoWidget 应答的就是这个方法（`qvideowidget.cpp:87–90`），QGraphicsVideoItem 走的也是同一套路数。所以您自己写一个带 `videoSink()` 方法的类也能当预览端，不必限于现成的两个控件。

要逐帧处理而不是显示，您调的是 `setVideoSink()`，挂上的是一个新的 QVideoSink。您一调这个函数，`videoOutput` 就被清成了空（`qmediacapturesession.cpp:580–585`），预览和逐帧取帧走的是同一个口，您挂了哪个，生效的就是哪个。您想既要预览又要处理帧的话，中间得拿一个自己的 QVideoSink 转一手，不能把两头都直接挂在您的 session 上。

## capture() 返回一个编号，没准备好时它给 -1

`QImageCapture::isReadyForCapture()` 查得比您想的严，不但平台控制得就位了，您的摄像头还得挂在 session 上，而且它得是 `isActive()` 的（`qimagecapture.cpp:224–236`）。摄像头停着的时候拍照，`captureToFile()` 在入口就发一个 `NotReadyError` 给您，您收到的错误串是 “Could not capture in stopped state”，返回值给您的就是 -1（`qimagecapture.cpp:265–283`）。

`capture()` 本身您看着比 `captureToFile()` 松，它只查您的平台上有没有挂控制，而 ready 检查整个交给了后端的 `captureToBuffer()`（`qimagecapture.cpp:295–303`）。后端拼的常见错误提示有两句，出处是基类里的两个辅助函数（`qplatformimagecapture.cpp:15–23`），咱们在 `errorOccurred` 里见得最多的是 “Camera is not ready.”，而另一句的意思是 session 上还没挂 QImageCapture。所以判断能不能拍，您信的是 `isReadyForCapture()` 和错误信号，返回值给您的只是个编号。

拍成了的话，`capture()` 和 `captureToFile()` 给您的返回值就是这一次请求的编号，信号带回来的还是同一个编号，您在 `imageCaptured` 和 `imageSaved` 里都能见到它。咱们连拍几张，靠的就是这个编号，进度条也是拿它数的。

## 另见

- [速查：QCamera](/cheatsheet/05-other-modules/05-qtmultimedia-camera)，枚举设备、搭管线、拍照和录制的速查卡。
- [手册：QtMultimedia 音视频播放](/beginner/05-other-modules/04-qtmultimedia-player)，QMediaPlayer 那条播放管线。
- [教程：摄像头预览与拍照：设备切换、权限拒绝和隐私提示](/gui/22-audio-video-and-speech/03-camera-preview-capture)，没有设备时的输出和权限的处理。
- [文档：QCamera（Qt 6）](https://doc.qt.io/qt-6/qcamera.html)，[QMediaCaptureSession](https://doc.qt.io/qt-6/qmediacapturesession.html)，[QImageCapture](https://doc.qt.io/qt-6/qimagecapture.html)，[QMediaDevices](https://doc.qt.io/qt-6/qmediadevices.html)，[QCameraDevice](https://doc.qt.io/qt-6/qcameradevice.html)，[QVideoWidget](https://doc.qt.io/qt-6/qvideowidget.html)。
