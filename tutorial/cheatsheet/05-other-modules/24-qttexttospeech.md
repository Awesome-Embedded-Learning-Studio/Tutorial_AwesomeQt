---
title: "QTextToSpeech 速查"
description: "QTextToSpeech 怎么创建、怎么念、怎么排队和暂停，语言声音和语速音调怎么调，笔者按用法逐个讲。"
classes:
  - QTextToSpeech
  - QVoice
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTextToSpeech 速查

QTextToSpeech 把一段文本交给系统的语音引擎念出来，您创建对象、调 `say()`，声音就从默认的音频设备出来了。笔者在本页按用法把它的 API 讲一遍，它的表现为什么是这样、哪一步会出事，笔者都放在手册页里了，本页您只看怎么用。

## 创建和三个参数

创建的时候咱们不用指定引擎，默认会挑系统上权重最高的那个插件（`qtexttospeech.cpp:40–49`），您要调的就是语速、音调、音量三项听感：

```cpp
#include <QTextToSpeech>

QTextToSpeech tts;
tts.setLocale(QLocale(QLocale::Chinese, QLocale::China));
tts.setRate(-0.5);    // 语速，-1.0 到 1.0，0 正常
tts.setPitch(0.2);    // 音调，-1.0 到 1.0，0 正常
tts.setVolume(0.8);   // 音量，0.0 到 1.0
```

超了范围的值，接口层会把它们夹进合法的区间再生效（`qtexttospeech.cpp:1056`、`qtexttospeech.cpp:1096`、`qtexttospeech.cpp:1136`），您改了哪个参数，哪个参数的信号就发出来，发的是 `rateChanged`、`pitchChanged` 和 `volumeChanged`。

## 念一句、停、暂停和恢复

您平时用得最多的是 `say()`，念一句就完事了，`stop()` 停掉当前的朗读，并且清掉排了队的文本，两者都带一个 `BoundaryHint` 的参数，说的是停在哪里（`qtexttospeech.h:153–155`）：

```cpp
tts.say(u"您好，会议十分钟后开始"_s);
tts.stop();      // 立即安静
tts.pause();     // 暂停，只有引擎支持才有用
tts.resume();    // 从暂停处继续
```

`pause()` 和 `resume()` 不是每个平台都有的，您用 `engineCapabilities()` 查一查 `Capability::PauseResume`，查不到的话就把暂停和恢复的按钮置灰了。`pause()` 只在 `Speaking` 的状态下起作用（`qtexttospeech.cpp:988–992`），Android 上的恢复播放会从头念起来（`qtexttospeech.cpp:1017`），咱们的暂停功能要照着前面说的来做。

## 排队朗读用 enqueue

`say()` 会掐掉没念完的句子，您想一句接一句念，用的就是 `enqueue()`（`qtexttospeech.cpp:823–845`）：

```cpp
tts.enqueue(u"第一条"_s);
tts.enqueue(u"第二条"_s);   // 第一条念完自动轮到它
```

返回值给的是个编号，每次轮到了新的文本，咱们就会收到带着编号的 `aboutToSynthesize`（`qtexttospeech.h:175`），您在对应的槽里换的声音、调的语速，落到的正是马上要念的文本。

## 换语言和选声音

语言和声音是绑在一起的，您换了语言，声音就跟着换了，选了别的语言的声音，语言也跟着走了。您要在 `setLocale()` 之后重新取一遍 `availableVoices()`：

```cpp
tts.setLocale(QLocale(QLocale::English, QLocale::UnitedStates));
const QList<QVoice> voices = tts.availableVoices();
if (!voices.isEmpty())
    tts.setVoice(voices.first());
```

您拿 `QVoice` 的 `name()`、`gender()`、`age()` 三个读法（`qvoice.h:67–70`），就能把声音的列表展示出来给用户挑。

## 枚举引擎和状态

`availableEngines()` 是个静态的函数，列出系统上装好的引擎名（`qtexttospeech.h:99`），多引擎的机器上，您可以在创建的时候把想要的引擎名传进去。咱们能读到的状态一共五种，它们的取值都写在 `qtexttospeech.h:36–42` 里，连上 `stateChanged` 就能跟踪朗读的全程，出了错另发的信号是 `errorOccurred`（`qtexttospeech.h:167`），您用 `errorString()` 取人话版的描述。

| 函数 | 干什么 |
| --- | --- |
| `say(text)` | 念一句，掐掉没念完的 |
| `enqueue(text)` | 排队念，返回编号 |
| `stop()`、`pause()`、`resume()` | 停止、暂停、恢复 |
| `setLocale()` / `setVoice()` | 换语言 / 换声音，互相联动 |
| `setRate()` / `setPitch()` / `setVolume()` | 语速、音调、音量 |
| `availableLocales()` / `availableVoices()` | 列出当前引擎的语言和声音 |
| `synthesize()` | 只合成不出声，结果走回调 |

## 另见

- [手册：QTextToSpeech](/beginner/05-other-modules/24-qttexttospeech)，say 为什么掐句子、暂停为什么不生效、换语言为什么连声音换。
- [教程：让 Qt TextToSpeech 读出提醒，避免反复播报同一条消息](/gui/22-audio-video-and-speech/06-tts-reminders-dedupe)，状态变化和播报去重的做法。
- [文档：QTextToSpeech（Qt 6）](https://doc.qt.io/qt-6/qtexttospeech.html)，[QVoice](https://doc.qt.io/qt-6/qvoice.html)。
