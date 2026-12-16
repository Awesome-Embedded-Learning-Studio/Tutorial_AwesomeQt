---
title: "Qt NFC 读卡时的贴近提示、重复读取与平台限制"
description: "咱们用 QNearFieldManager 做贴近检测的界面提示，给同一张卡的重复读取安排防抖，并把各平台的限制和一台无读卡器机器上的实测摆在一起看。"
current_status:
  title: 教材已成稿
  detail: 第 20 章 · 第 6 节
  variant: published
---

# Qt NFC 读卡时的贴近提示、重复读取与平台限制

NFC 读卡的界面有个天然的难点，卡贴近和拿开是用户手里的动作，程序这边只能干等着信号的到来，提示做好了用户才知道该在什么时候把卡放上来。咱们这一篇把贴近检测的提示、同一张卡重复读取的防抖做进 `field-lab`，再把各平台的限制摆到台面上。学完了之后，您能写出目标检测的界面骨架，也知道了哪些能力在哪台设备上根本不存在。本篇的实验，笔者是在 Qt 6.12.0（Linux）下做的，编译链是 GCC 16.2.1 与 CMake 4.4.4 的组合，Qt 行为对到了 6.9.1 的源码与文档。授权是商业许可、LGPL-3.0 或 GPL-2.0 的组合，Qt 5.4 起就是这样了，笔者在模块页核对过。

## 平台的限制，写界面的时期就得知道

Qt NFC 的支持面在文档里列得很清楚，安卓和 iOS 是完整的一等公民，Linux 走的是 neard 守护进程，版本的要求在 0.14 以上，Linux、macOS 和 Windows 的三个平台上，也另有限度地支持 PC/SC 的读卡器。这些分界直接影响界面的写法，`setUserInformation()` 设置的提示只在 iOS 上生效，原因是只有 iOS 的系统会在扫描时弹窗，`stopTargetDetection()` 带错误参数的提示也只有 iOS 用得上。咱们在 neard 的 Linux 上跑不出 iOS 的弹窗，跑出来了也不碍事的，把提示做在咱们自己的窗口里，平台之间就一致了。

## 本机没有读卡器，查询函数的回答有意思

咱们的实验机上没有任何 NFC 读卡器，三个查询函数咱们都问了一遍，`isSupported()` 是带着 `QNearFieldTarget::NdefAccess` 这个参数问的，调用的样子和输出的结果原样贴着：

```cpp
log(QStringLiteral("isEnabled：%1，AnyAccess isSupported：%2，NdefAccess isSupported：%3")
        .arg(manager.isEnabled() ? 1 : 0)
        .arg(manager.isSupported(QNearFieldTarget::AnyAccess) ? 1 : 0)
        .arg(manager.isSupported(QNearFieldTarget::NdefAccess) ? 1 : 0));
const bool started = manager.startTargetDetection(QNearFieldTarget::NdefAccess);
log(QStringLiteral("startTargetDetection 返回：%1").arg(started ? 1 : 0));
```

```text
isEnabled：1，AnyAccess isSupported：0，NdefAccess isSupported：1
startTargetDetection 返回：1
```

这里头有个要紧的细节，`isSupported()` 换成默认的 `AnyAccess` 参数去问，同样的机器上返回的就是 0，原因在后端的源码里：6.9.1 的 PC/SC 实现（`qnearfieldmanager_pcsc.cpp`）只给两种问法写了返回支持的分支，名单上写着的两种问法，就是 NdefAccess 和 TagTypeSpecificAccess 的那一对，AnyAccess 这样的默认参数不在名单里。所以三个肯定答案里头，前两个是后端无条件乐观的，`isSupported` 是被咱们挑对了参数才点头的，可咱们的实验机连一张卡都读不了，矛盾出在哪里了呢。笔者翻了 6.9.1 的源码，Linux 上的后端有两个，PC/SC 后端的 `isEnabled()` 是无条件返回 `true` 的（`qnearfieldmanager_pcsc.cpp`），通用后端的默认实现才是返回 `false`（`qnearfieldmanager_p.h`），文档里 isEnabled 的说明写的是“设备有 NFC 适配器并且已打开”，PC/SC 后端的实现显然比文档的说法宽松。所以咱们给界面定的做法是把可用性拆成两问：查询函数的回答只当参考，读卡能力的最终确认交给 `targetDetected` 有没有真的到来，检测开始的时候界面显请贴卡的提示，收到了目标才把状态推进到读卡。

> 配图待制作：咱们把贴卡界面的状态流转画成图（对照：等待贴卡、读到目标、目标离开三种状态）

## 贴近与离开，一对信号管一次读卡

目标检测的起点是 `startTargetDetection()` 这个调用，卡进了感应范围，`targetDetected` 信号就到了，卡被拿开之后 `targetLost` 跟上来了，文档对目标的所有权写得很明确，信号槽里咱们不要 delete 目标，要删的时候用 `deleteLater()`：

```cpp
connect(&manager_, &QNearFieldManager::targetDetected, this, [this](QNearFieldTarget *target) {
    log(QStringLiteral("目标已贴近，开始读卡"));
    // 读 NDEF 或者发卡内命令，读完了不在这里 delete
});
connect(&manager_, &QNearFieldManager::targetLost, this, [this](QNearFieldTarget *target) {
    target->deleteLater();
    log(QStringLiteral("目标已离开，回到等待贴卡"));
});
```

## 同一张卡的重复读取，防抖的两种做法

用户的持卡习惯是贴上去不动，读卡的信号却可能连着来的，界面要防着一次贴卡被读成五条的记录。做法咱们推荐两种。第一种的做法是按离开事件节流，一张卡只有触发了 `targetLost`，下一次的读取才被允许进入记录，持卡不动的时候多到的信号只刷新界面上的数值。第二种的做法是按标识去重加时间窗，标识咱们从目标上取，咱们对相同的标识在几秒的窗口里只记一次。文档还写了一条 neard 平台的特别行为要转告您，neard 上的目标检测在一张卡被检出之后就会停下，下一次贴卡就得重新调 `startTargetDetection()` 了，所以防抖的实现在两个平台上不能共用一套假设，接上读卡器之后各自的实测步骤是：同一张卡贴住了十秒，数一数记录了几条，再把卡拿开重新贴上了，咱们看看行为是否如期。

安全方面文档有一句提醒咱们照录，卡里的内容不能当成可信的输入，NDEF 里的地址、图标这些数据解码之后要按应用自己的规则校验，这样的提醒跟界面的写法无关，跟处理的下一段代码有关，写读卡逻辑的时候别忘了。

## 参考链接

- [Qt 文档 · QNearFieldManager](https://doc.qt.io/qt-6/qnearfieldmanager.html)：`isEnabled()` 的说明、iOS 专属的提示接口、neard 平台检测一次即停的行为、目标所有权。
- [Qt 文档 · Qt NFC 模块页](https://doc.qt.io/qt-6/qtnfc-index.html)：平台支持范围、PC/SC 的有限支持、卡内容不可信的安全说明与模块授权，笔者在模块页核对过。
