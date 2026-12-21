---
title: "QTextToSpeech：朗读、排队和打断"
description: "say 为什么会把没念完的句子掐掉，排队该交给谁，暂停和恢复为什么不是每个引擎都有，语速和音调的范围是谁夹住的，换语言为什么连声音一起换，只要音频不要声音时 synthesize 怎么用。行为对照 Qt 6.9.1 源码。"
classes:
  - QTextToSpeech
  - QVoice
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QTextToSpeech：朗读、排队和打断

QTextToSpeech 管的是把一段文本交给系统的语音引擎念出来，您给它一句话，它异步合成并通过默认的音频设备播出来。QVoice 在旁边描述一个声音的名字、性别和年龄，真正干合成活的是平台插件，Qt 随模块带了 sapi、winrt、darwin、flite、speechdispatcher 这几个（`qt_src/qt6.9.1/qtspeech/src/plugins/tts/` 下的目录），您的代码只对着统一的接口写。

创建它您只要一个对象，没有指定引擎名的时候，它会挑注册权重最高的那个插件加载（`qtexttospeech.cpp:40–49`）：

```cpp
#include <QTextToSpeech>

QTextToSpeech tts;
tts.setLocale(QLocale(QLocale::Chinese, QLocale::China));
tts.setVolume(0.9);
if (tts.state() == QTextToSpeech::Error)
    qWarning() << tts.errorString();
tts.say(u"您好，这是一条语音提醒"_s);
```

## say 会把没念完的句子掐掉，排队要交给 enqueue

您在上一句还没念完的时候又调了一次 `say()`，听到的结果是从头一句话开始念，前面那句剩下的部分没有了。这不是引擎随手处理的，`say()` 一进来就把待读的队列清空了，计数器也归了一，再把新的文本交给了引擎（`qtexttospeech.cpp:774–782`），文档里也写明了，正在进行的朗读会在新的文本开始以前被停掉（`qtexttospeech.cpp:765–766`）。

要是您本来想要的是排着队一句一句念，官方给您备的就是 `enqueue()`（`qtexttospeech.cpp:823–845`）。引擎闲着的时候它就直接开念了，正念着的时候它把新的文本追加进队列，念完一句就自动接着念下一句了。它返回的是一个编号，咱们拿着这个编号，就能对得上接下来的信号说的是哪句话：

```cpp
qsizetype id = tts.enqueue(u"第一条提醒"_s);
tts.enqueue(u"第二条提醒"_s);   // 等第一条念完才轮到它
```

排队的过程中每次轮到一句新的文本，都会发出 `aboutToSynthesize` 并带上它的编号（`qtexttospeech.h:175`、`qtexttospeech.cpp:185`），您在这个信号里换的声音、调的语速，落到的正是马上要念的文本。

## 暂停和恢复不是每个引擎都支持

您对着正在念的实例调 `pause()`，有的平台上声音停在了原地，有的平台上跟 `stop()` 没什么两样。差别记在引擎声明的能力表里，`Capability` 枚举里的一个 `PauseResume` 位说的就是它（`qtexttospeech.h:65–71`），平台插件的元数据里写着自己有没有这项能力，speechdispatcher、sapi、darwin 这些插件都声明了，Android 的插件没有声明它。

`pause()` 也挑自己的状态，咱们只有在 `Speaking` 的时候才调得动它，别的状态它直接就返回了（`qtexttospeech.cpp:988–992`）。`resume()` 的文档里还挂着一处平台的限制，Android 上的恢复播放会从头念起来，这是底层引擎的局限（`qtexttospeech.cpp:1017`）。

所以暂停的按钮您要做得稳一点，咱们在调 `pause()` 以前，用 `engineCapabilities()` 查一查 `PauseResume` 在不在引擎的能力表里，不在的话就把按钮置灰了，省得用户按了之后听到的是整句重来。

## 语速、音调、音量的范围是接口层夹住的

您写 `setRate(3.0)` 也不怕，念出来的速度不会失控。三个参数在接口层就被夹进了合法的区间，语速和音调的可取范围被夹在了 -1.0 到 1.0 之间（`qtexttospeech.cpp:1056`、`qtexttospeech.cpp:1096`），音量的范围被夹在了 0.0 到 1.0 之间（`qtexttospeech.cpp:1136`），0 是正常的速度也是正常的音调，1.0 的音量也只管引擎自己的输出，系统的音量它是管不着的。您把值传进去以后，接口层会拿引擎当前的值比一比，一样的话信号就不发了，`setRate()` 里就是这么决定发不发 `rateChanged` 的（`qtexttospeech.cpp:1107–1112`）。

```cpp
tts.setRate(-0.5);   // 慢一档
tts.setPitch(0.2);   // 稍高一点
tts.setVolume(0.8);
```

各引擎对同一组数值的实际听感是不一样的，有的引擎对 pitch 基本就没反应，咱们说了不算，要靠您的耳朵在目标平台上验收，源码保证的只有范围和信号。

## 换语言会连声音一起换

您调 `setLocale()` 切到英语之后，接着念出来的居然是英语的声音，哪怕您一句 `setVoice()` 都没写过。`setLocale()` 的实现里，引擎换语言成功之后会取回引擎当前的声音，跟换之前的比一下，不一样的话就补发了一个 `voiceChanged`（`qtexttospeech.cpp:1181–1194`），因为每个引擎的声音列表是按语言组织的，语言换了，声音自然就跟着换了。

反过来的方向也是通的，您用 `setVoice()` 设了一个别的语言的声音，语言也就跟着这个声音走了，`localeChanged` 也就跟着发出来了（`qtexttospeech.cpp:1258–1267`）。所以咱们写切换逻辑的时候要留意，您要在 `setLocale()` 之后重新取一遍 `availableVoices()`，换语言以前缓存的声音对象，换完了就作废了。

## 只合成不出声，找 synthesize

您想把合成的结果存成文件，或者送到别的地方去播放，不想让它当场出声的话，`say()` 就不合适了。Qt 6.9.1 里这件事走的是 `synthesize()`，它接收的是一个回调，合成完把音频交给您（`qtexttospeech.h:101–124`），回调能收的签名有两种，一种给了 `(QAudioFormat, QByteArray)`，另一种给了单个的 `QAudioBuffer`，写了别的签名，编译期就报错了：

```cpp
tts.synthesize(u"存起来的一段话"_s, this,
    [](const QAudioFormat &fmt, const QByteArray &pcm) {
        // 拿着格式和原始 PCM 自己写文件
    });
```

这里有一个容易找错地方的点，老资料里提到的 `synthesized` 信号，在 6.9.1 的头文件里已经没有了，信号区里剩下的是 `sayingWord` 和 `aboutToSynthesize`（`qtexttospeech.h:173–175`），音频是从回调的参数里来的。您要用上它的话，还得确认引擎带着 `Synthesize` 的能力位（`qtexttospeech.h:65–71`），没有的话是想走也走不通的。

## 引擎没起来，状态是 Error

系统上一个语音插件都没有的时候，构造完的对象也不会崩，它会打印一句没有找到插件的提示，然后停在 `Error` 的状态（`qtexttospeech.cpp:44–48`）。咱们能读到的状态一共有五种（`qtexttospeech.h:36–42`），见得最多的是头两种，空闲的是 `Ready`，念着的是 `Speaking`，暂停了的是 `Paused`，还在合成没有出声的是 `Synthesizing`，出了错的是 `Error`。出错的原因您不用猜，您连上 `errorOccurred` 信号（`qtexttospeech.h:167`），或者事后调一调它们的 `errorReason()` 和 `errorString()`，`ErrorReason` 把初始化、配置、输入、播放这些类都分开了（`qtexttospeech.h:47–53`）。

咱们建议把初始化的检查写成例行的两行，状态落在了 `Error` 就把 `errorString()` 亮给用户看，因为 Linux 上缺了 speech-dispatcher、WSL 里缺了音频设备，都是走到这里的，让用户看到出错的原因，比咱们自己排查省事得多。

## 另见

- [速查：QTextToSpeech](/cheatsheet/05-other-modules/24-qttexttospeech)，创建、朗读、排队和参数调节的速查卡。
- [手册：Qt Spatial Audio](/beginner/05-other-modules/23-qtspatial-audio)，三维空间里的声源和听者。
- [教程：让 Qt TextToSpeech 读出提醒，避免反复播报同一条消息](/gui/22-audio-video-and-speech/06-tts-reminders-dedupe)，状态变化和播报去重的做法。
- [文档：QTextToSpeech（Qt 6）](https://doc.qt.io/qt-6/qtexttospeech.html)，[QVoice](https://doc.qt.io/qt-6/qvoice.html)，[QtTextToSpeech 模块](https://doc.qt.io/qt-6/qttexttospeech-index.html)。
