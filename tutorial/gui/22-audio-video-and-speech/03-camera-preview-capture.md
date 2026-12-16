---
title: "摄像头预览与拍照：设备切换、权限拒绝和隐私提示"
description: "咱们枚举本机摄像头、看没有设备时 QCamera 报什么，再把权限检查和拒绝时的提示写进界面，拍照与预览给出接上设备后的验证步骤。"
current_status:
  title: 教材已成稿
  detail: 第 22 章 · 第 3 节
  variant: published
---

# 摄像头预览与拍照：设备切换、权限拒绝和隐私提示

摄像头和别的输入不一样，打开的一瞬，用户想到的就是“谁在看”，所以这一篇除了接线，咱们还要一起管权限和提示。您带着第一卷的窗口手艺过来就够了（搭窗口和接线的活见[《用 CMake 构建第一个窗口：从 QApplication 到 QWidget》](/gui/01-first-window/02-first-window-with-cmake)），您读完之后，手里的程序能枚举摄像头、能在没有设备时报出原因、能接上 Qt 6.5 起的权限 API，而权限被拒时，界面上也是有话可说的。咱们这卷的示例工程还是 `media-lab`，这一篇用到它的 `capture_session_`、`camera_` 和 `image_capture_` 三个成员。

## 枚举出来的名单，可能就是空的

枚举的入口是 `QMediaDevices::videoInputs()`，它返回的是一份 `QCameraDevice` 列表。咱们把枚举和权限检查一起放进探针程序，跑出来的输出在下面：

```text
videoInputs: 0
permission status=1
```

咱们的实验机上没有插任何摄像头，列表就是空的，权限状态打印的是 1。咱们把数字对照枚举来读，1 对应的是 `Qt::PermissionStatus::Granted`，而 0 和 2 分别是 Undetermined 与 Denied。桌面 Linux 没有系统的权限弹窗可接，Qt 默认就把它记成了 Granted，这个数字您别当成“用户同意过”的证据，它只是没有平台闸门的默认值。列表为空这件事本身就是可观察的结果，咱们照实打印就好，设备名是不会去编的。这个做法和[《从端口枚举到拔线重连：QSerialPort 与连接状态提示》](/gui/20-devices-and-field-data/01-serialport-enumerate-reconnect)里对串口的处理是一样的，空名单也是照样如实交出来的。

## 没有设备时，QCamera 报的是 CameraError

咱们对着空名单造一个默认的 `QCamera`，把它装进了 `QMediaCaptureSession`，然后咱们调 `start()`，探针打出来的内容是这样的：

```text
cameraDevice.isNull=1
after start: isActive=0 error=1 errorString=No camera detected
after 1s   : isActive=0 error=1 errorString=No camera detected
```

咱们调用了 `start()` 之后，看到的 `isActive` 一直是 false，`errorOccurred` 带来的错误码 1 对应 `CameraError`，而错误串写的是“No camera detected”。您的界面上就该把这行话接给用户看，而不是让按钮安静地没反应。还有一个值得您记下的观察，`QImageCapture::isAvailable()` 在没有设备的情况下返回了 true，也就是说您不能拿这个标志位当“设备在场”的证据，咱们判断设备时靠的还是 `cameraDevice().isNull()` 和错误信号。

## 权限检查与被拒时的提示

权限的类是 `QCameraPermission`（头文件是 `<QPermissions>`），咱们查过它的类文档，标注的是从 Qt 6.5 起可用，而 Qt Multimedia 的模块页则说明从 Qt 6.6 起权限要由应用自己来问，Qt 不再替您弹窗。咱们在探针里调用的是 `checkPermission()`，要弹窗请求的时候，您换成 `requestPermission()` 就可以了。而在苹果和安卓平台上，请求之前还有构建期的申报要做，QCameraPermission 的文档列得明白：苹果平台要加 `NSCameraUsageDescription` 的用途说明，而安卓要声明的是 `android.permission.CAMERA`。

权限被拒时的提示文案是您自己写的活，这里笔者给一条思路而不是模板：说明要拍什么、拍完去哪，再给一条去系统设置里开权限的路径。平台对摄像头这类隐私权限的要求（用途说明、用户的否决权）就写在上面两个平台的申报文档里，咱们照它们的口径写提示，说法是不会自己去发明的。苹果和安卓上拒绝之后的状态笔者没有实测，您接上设备后的验证步骤是：把 `requestPermission()` 接到拍照按钮上，您在系统设置里关掉权限，再点一次拍照的按钮，然后看 `status` 是不是落到了 Denied，界面上有没有给出您写的提示。

> 配图待制作：咱们把权限未决、已授权、被拒绝三种状态下拍照按钮区域的提示画成对照图（对照：按钮可用性与提示文案）

## 预览、拍照与设备切换的接线

预览和拍照的架子是同一个 `QMediaCaptureSession`：`setCamera()` 负责装摄像头，`setImageCapture()` 装的则是拍照，而预览就是把会话的视频输出指给一个 `QVideoWidget`。咱们在探针里把会话和拍照装好了（编译与错误打印都验过），画面的这一部分，本机是连一台摄像头也插不上的，笔者标明未实测，接上 USB 摄像头后您可以这样验证：跑起程序看预览区有没有画面，您再点一次拍照，然后确认 `QImageCapture::imageCaptured` 带着照片到了，文件也写进了您给的位置。

设备切换做在 `QCamera` 上：内置摄像头和外接摄像头会同时出现在 `videoInputs()` 的名单里，咱们把选中的 `QCameraDevice` 交给 `QCamera::setCameraDevice()`，而会话是不用动的。切换前后的老设备句柄 Qt 会替您收着，这一段同样依赖的是真实设备，笔者没有实测，验证的办法是插拔摄像头各拍一张，然后看两次照片的来源对不对得上您选的设备。

## 参考链接

- [Qt 文档 · QCameraPermission](https://doc.qt.io/qt-6/qcamerapermission.html)：权限类自 Qt 6.5 起可用，苹果与安卓的构建期申报要求。
- [Qt 文档 · QMediaDevices](https://doc.qt.io/qt-6/qmediadevices.html)：`videoInputs()` 的枚举说明。
- [Qt 文档 · QCamera](https://doc.qt.io/qt-6/qcamera.html)：`setCameraDevice()` 与 `CameraError` 的说明。
- [Qt 文档 · Qt Multimedia 模块页](https://doc.qt.io/qt-6/qtmultimedia-index.html)：Qt 6.6 起权限由应用自行处理的说明，以及模块授权（商业许可、LGPL-3.0 或 GPL-2.0），笔者在模块页核对过。
