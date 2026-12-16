---
title: "让 Qt TextToSpeech 读出提醒，避免反复播报同一条消息"
description: "咱们用本机可用的 mock 引擎观察 QTextToSpeech 的状态变化，再给播报器加上时间窗去重与换内容才打断的策略，输出每一步判定。"
current_status:
  title: 示例有试跑记录
  detail: 第 22 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 让 Qt TextToSpeech 读出提醒，避免反复播报同一条消息

提醒播报招人烦的，是同一条话在几秒里反复地响起，声音本身反倒是次要的，咱们这一篇就把这个烦处治掉。您带着第十六卷防抖的手感过来正合适，那套防抖的判定，您在[《用 QTimer 合并连续输入，区分延迟搜索和定时刷新》](/gui/16-interruptible-long-tasks/02-qtimer-debounce)里练过了。您读完之后，手里有一个带时间窗去重的播报器，每一条到达的提醒是播、是跳过、还是打断重来，判定都打在了日志里。

引擎的问题咱们拿本机回答。QTextToSpeech 自己是不带合成器的，它靠的是系统里的引擎插件，`availableEngines()` 打印的是本机装了哪些：

```text
engines: speechd, mock, flite
engine=mock state=Ready voices=2
```

咱们实验选的是 mock，它是个用来测试的模拟引擎，读文本时走完了状态机而不出真声，官方的引擎页写明它用于测试、不该部署到目标系统。真正的机器上您换 “speechd”（libspeechd 要 0.9 以上的版本）或 “flite”（Flite 要的是 2.2 以上的版本，出声用的是 QAudioSink），接口是一样的。片段笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 下编译运行，状态枚举是按 Qt 6.9.1 源码核对的。

## 状态怎么走，mock 演给您看

播报的状态机是 `stateChanged` 送来的，咱们接上打印，对同一条文本连喊了两次 `say()`：

```text
say #1
  state -> Speaking
  state -> Ready
say #2 (同一条又来了一次)
  state -> Speaking
  state -> Ready
```

两次 say 各自走了一轮 Speaking 到 Ready，mock 的模拟是瞬间完成的，所以第二次到达时上一次早就播完了。文档对 `say()` 的说明还有一条咱们用得上：开始读新文本的，进行中的朗读都会被停掉，也就是说打断是 say 自带的行为，不需要咱们手写 stop。

> 配图待制作：咱们画提醒到达时播、跳过、打断三条判定路径的流程图（对照：时间窗内同一条与不同内容）

## 去重加打断，判定打在日志里

播报中判断是不够的，咱们第一版就栽在这里：只看 `state == Speaking` 的话，mock 一百毫秒就播完了，同一条提醒紧跟着到达时判定成了新消息，照样响了一遍。所以去重用的是时间窗：同一条文本在两秒之内再来的话，咱们就不重播它。播报中来的若是不同的内容，打断换播的路子才轮得上。判定落在了 `speakReminder(const QString&)` 一个槽里：

```cpp
void ReminderSpeaker::speakReminder(const QString& text)
{
    const bool sameRecent = (text == last_text_ && last_said_at_.isValid()
                             && last_said_at_.elapsed() < kDedupeWindowMs);
    if (sameRecent) {
        std::cout << "[skip] 两秒内同一条，不重播: " << qUtf8Printable(text) << std::endl;
        return;
    }
    if (tts_->state() == QTextToSpeech::Speaking) {
        std::cout << "[cut ] 换了内容，打断当前播报: " << qUtf8Printable(text) << std::endl;
        tts_->stop();
    } else {
        std::cout << "[say ] " << qUtf8Printable(text) << std::endl;
    }
    last_text_ = text;
    last_said_at_.start();
    tts_->say(text);
}
```

咱们模拟四条提醒依次到达（同一条马上跟一条、换内容、过两秒再回来同一条），输出是这样的：

```text
[say ] 过滤器已清空
[skip] 两秒内同一条，不重播: 过滤器已清空
[say ] 导出完成
[say ] 过滤器已清空
```

四行判定您逐行对得上来历。两秒内的重复被跳过了，这是用户要的安静。换内容的 “导出完成” 是直接播的，因为上一条早播完了，打断的分支没有轮到它。末尾的一条离上回说它已经超过了两秒，窗口就放它过去了，重新响一次是合理的，毕竟提醒隔了两秒还成立，用户是应该再听一遍的。窗口的宽度您按产品调，提醒密的环境收窄些，操作间隔长的环境放宽些。

## 这一卷咱们走到了哪里

二十二卷到这里收尾了。咱们从播放器的两台状态机出发，量了拖动时预览与播放的同步时刻，枚举了缺席的摄像头，给放不了的文件排了三层排查，把声音摆进了空间，末了让程序开口说上了话。这一卷的机器多半缺着扬声器和摄像头，咱们没有编过一台设备，凡是打印出来的状态、位置和判定，都是程序当场给的证据，读数是在的，答案也就跟着在了，这也是您把这套实验搬回自己机器上时的起点。

## 参考链接

- [Qt 文档 · Qt TextToSpeech 模块页](https://doc.qt.io/qt-6/qttexttospeech-index.html)：模块授权（商业许可、LGPL-3.0 或 GPL-2.0），笔者在模块页核对过。
- [Qt 文档 · QTextToSpeech](https://doc.qt.io/qt-6/qtexttospeech.html)：`say()`、`stop()` 的行为，`State` 枚举，`say()` 打断进行中朗读的说明。
- [Qt 文档 · Qt TextToSpeech Engines](https://doc.qt.io/qt-6/qttexttospeech-engines.html)：mock 引擎的测试用途、speechd 与 flite 的版本要求。
