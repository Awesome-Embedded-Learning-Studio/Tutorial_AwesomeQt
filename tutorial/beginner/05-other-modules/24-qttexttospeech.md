---
title: "现代Qt开发教程（新手篇）5.24--Qt TextToSpeech 文字转语音"
description: "文字转语音（Text-to-Speech，TTS）在桌面应用中看起来是个挺小众的需求，但实际场景远比想象中多。工业上位机软件在报警时需要语音播报故障信息——操作员不一定时刻盯着屏幕，但听到声音一定会注意到。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# 现代Qt开发教程（新手篇）5.24--Qt TextToSpeech 文字转语音


## 1. 前言：让 Qt 应用"开口说话"

文字转语音（Text-to-Speech，TTS）在桌面应用中看起来是个挺小众的需求，但实际场景远比想象中多。工业上位机软件在报警时需要语音播报故障信息——操作员不一定时刻盯着屏幕，但听到声音一定会注意到。车载信息娱乐系统要把导航指令、短信内容转成语音读出来。无障碍辅助工具需要把界面上的文字读给视障用户。甚至一些效率工具也会用 TTS 来朗读通知内容，让你在干别的事情时也能收到提醒。

Qt TextToSpeech 模块封装了各平台的原生 TTS 引擎——Windows 上用 SAPI，macOS 上用 NSSpeechSynthesizer，Linux 上用 speech-dispatcher。你的代码只需要调用统一的 Qt API，不需要关心底层调用的是哪个引擎。接口设计得很简洁：创建一个 QTextToSpeech 对象，调用 say() 传入文本，引擎就会异步地把文本转换成语音并通过音频设备播放出来。你还可以枚举系统上可用的语言和声音，调整语速、音调和音量。

这篇我们要做的是用 QTextToSpeech 朗读文本，枚举可用的语言和声音，调整语速、音调和音量参数，并实现一个简单的命令行朗读工具。

## 2. 环境说明

本篇基于 Qt 6.9.1，需要引入 TextToSpeech 模块。CMake 配置如下：

```cmake
find_package(Qt6 REQUIRED COMPONENTS TextToSpeech)
```

Qt TextToSpeech 从 Qt 5.8 开始提供，在 Qt 6 中属于附加模块。它在不同平台上的后端依赖不一样：Windows 10/11 自带 SAPI 5 语音合成引擎，无需额外安装；macOS 自带 NSSpeechSynthesizer；Linux 上需要安装 speech-dispatcher（大部分桌面发行版默认已安装，如果没有可以手动安装 `sudo apt install speech-dispatcher`）。移动端 Android 使用系统的 TTS 引擎，iOS 使用 AVSpeechSynthesizer。

工具链方面没有特殊要求：MSVC 2019+、GCC 11+、Clang 14+，C++17 标准，CMake 3.26+。运行时需要有音频输出设备。有一点要特别注意：Linux 上的 speech-dispatcher 服务需要正在运行，否则 QTextToSpeech 初始化会失败。可以用 `spd-say "hello"` 命令测试 speech-dispatcher 是否正常工作。

## 3. 核心概念讲解

### 3.1 QTextToSpeech::say() 朗读文本

QTextToSpeech 是整个模块的核心类。最基本的用法只需要三行代码：创建对象、设置语言、调用 say()。

```cpp
#include <QTextToSpeech>

QTextToSpeech tts;

// 设置语言为中文（如果系统支持）
tts.setLocale(QLocale(QLocale::Chinese, QLocale::China));

// 朗读文本
tts.say(QStringLiteral("你好，这是一个语音测试"));
```

say() 的调用是异步的——它把文本提交给 TTS 引擎后立即返回，引擎在后台线程中合成语音并通过音频设备播放。你可以通过 stateChanged 信号来跟踪朗读状态：QTextToSpeech::Ready 表示引擎空闲（朗读完成或尚未开始），QTextToSpeech::Speaking 表示正在朗读，QTextToSpeech::Paused 表示暂停，QTextToSpeech::Error 表示出错。

如果你在引擎正在朗读时再次调用 say()，当前的朗读会被中断，新的文本立即开始播放。这个行为类似于浏览器的 speechSynthesis.speak()——后调的 say() 会取消前一次还没读完的内容。如果你需要排队朗读多段文本，需要自己维护一个队列，在 stateChanged 信号变为 Ready 时取出下一段文本调用 say()。

```cpp
QStringList pendingTexts = {
    QStringLiteral("第一段文字"),
    QStringLiteral("第二段文字"),
    QStringLiteral("第三段文字")
};

QObject::connect(&tts, &QTextToSpeech::stateChanged,
    [&](QTextToSpeech::State state) {
        if (state == QTextToSpeech::Ready && !pendingTexts.isEmpty()) {
            tts.say(pendingTexts.takeFirst());
        }
    });

// 开始朗读第一段
if (!pendingTexts.isEmpty()) {
    tts.say(pendingTexts.takeFirst());
}
```

还有一个 stop() 方法可以立即停止当前朗读，pause() 暂停朗读，resume() 从暂停位置继续。pause() 和 resume() 不是所有平台后端都支持——如果不支持，pause() 可能被当作 stop() 处理。

### 3.2 availableLocales() / availableVoices() 枚举引擎

QTextToSpeech 提供了两个方法来枚举系统上可用的语言和声音。availableLocales() 返回支持的语言列表，availableVoices() 返回当前语言下可用的声音列表。这里的"声音"指的是不同的音色——同一个语言可能有多个声音可选，比如一个男声一个女声。

```cpp
// 枚举所有支持的语言
QList<QLocale> locales = tts.availableLocales();
for (const QLocale &locale : locales) {
    qDebug() << "语言:" << locale.name()
             << locale.nativeLanguageName()
             << locale.nativeCountryName();
}

// 选择中文语言
tts.setLocale(QLocale(QLocale::Chinese, QLocale::China));

// 枚举当前语言下的可用声音
QList<QVoice> voices = tts.availableVoices();
for (const QVoice &voice : voices) {
    qDebug() << "声音:" << voice.name()
             << "性别:" << voice.gender()
             << "年龄:" << voice.age();
}

// 使用第一个可用声音
if (!voices.isEmpty()) {
    tts.setVoice(voices.first());
}
```

QVoice 对象包含几个属性：name() 是声音的人类可读名称（比如 "Microsoft Huihui" 或者 "Ting-Ting"），gender() 返回 QVoice::Male 或 QVoice::Female，age() 返回 QVoice::Child、QVoice::Adult、QVoice::Senior 等枚举值。不是所有平台后端都能准确提供 gender 和 age 信息——有些后端会返回 QVoice::Unknown。

一个容易踩的坑是：setLocale() 之后必须重新调用 availableVoices()，因为声音列表是和语言绑定的。如果你在 setLocale() 之前获取了 voices 列表，然后 setLocale() 切换了语言，之前的 voices 列表就作废了——对那些属于其他语言的 voice 调用 setVoice() 会被引擎忽略。

### 3.3 setRate() / setPitch() / setVolume() 语音参数

QTextToSpeech 提供了三个参数来调节语音输出效果。setRate() 控制语速，setPitch() 控制音调，setVolume() 控制音量。三个参数都接受一个 double 值，范围和含义如下：

setRate() 的参数范围是 -1.0 到 1.0。0.0 是正常语速，-1.0 是最慢（大约正常语速的一半），1.0 是最快（大约正常语速的两倍）。实际效果取决于底层引擎——有些引擎的极限范围可能比标称值小。

```cpp
tts.setRate(0.0);   // 正常语速
tts.setRate(-0.5);  // 慢速（大约 75% 速度）
tts.setRate(0.5);   // 快速（大约 125% 速度）
```

setPitch() 的参数范围同样是 -1.0 到 1.0。0.0 是正常音调，正值提高音调，负值降低音调。这个参数的效果比较微妙——它影响的是基频（fundamental frequency）的偏移，不是简单地升调或降调。不同引擎的实现差异也比较大，有些引擎可能完全忽略这个参数。

setVolume() 的参数范围是 0.0 到 1.0。0.0 是静音，1.0 是最大音量。这个参数控制的是 TTS 引擎输出的音量，和系统音量是独立的——如果你的系统音量本身很小，即使 setVolume(1.0) 听起来也不会大声。

```cpp
tts.setRate(0.3);    // 稍快一点
tts.setPitch(-0.1);  // 稍微低沉一些
tts.setVolume(0.8);  // 80% 音量
tts.say(QStringLiteral("这是一段调节过参数的语音"));
```

三个参数都可以在 say() 调用之前或者朗读过程中动态修改——修改后会立即影响后续的语音合成。如果你在朗读过程中改变 rate，当前正在播放的那句话不会受影响，但引擎在合成下一句话时会使用新的 rate 值（因为 TTS 通常是逐句合成的）。

### 3.4 无障碍功能集成

Qt TextToSpeech 在无障碍（Accessibility）场景中扮演重要角色。Qt 的无障碍框架（QAccessible）提供了界面元素的可访问性信息——角色、名称、描述、值等。你可以结合 QAccessible 和 QTextToSpeech 实现一个简单的屏幕阅读器：当焦点切换到某个控件时，自动朗读该控件的 accessible name 和 description。

```cpp
// 监听焦点变化事件
QCoreApplication::instance()->installEventFilter(myEventFilter);

// 在 eventFilter 中处理焦点变化
bool MyEventFilter::eventFilter(QObject *watched, QEvent *event)
{
    if (event->type() == QEvent::FocusIn) {
        QAccessibleInterface* iface = QAccessible::queryAccessibleInterface(watched);
        if (iface) {
            QString text = iface->text(QAccessible::Name);
            if (!text.isEmpty()) {
                tts.say(text);
            }
        }
    }
    return QObject::eventFilter(watched, event);
}
```

这种方式适合自定义的无障碍功能。如果你的应用只需要基本的 TTS 能力（比如朗读通知、播报警报），直接用 say() 就够了，不需要涉及 QAccessible 的复杂接口。但如果你要做一个面向视障用户的应用，建议结合 QAccessible 为所有交互控件设置合理的 accessible name 和 description。

## 4. 综合示例：命令行文本朗读工具

我们把前面的内容整合成一个命令行 TTS 工具。程序启动后列出系统支持的语言和声音，然后使用默认语言和声音朗读一段中文文本和一段英文文本，同时展示语速调节的效果。

CMake 配置：

```cmake
find_package(Qt6 REQUIRED COMPONENTS TextToSpeech)

qt_add_executable(${PROJECT_NAME} main.cpp)

target_link_libraries(${PROJECT_NAME}
    PRIVATE Qt6::TextToSpeech)
```

main.cpp 的完整代码：

```cpp
#include <QCoreApplication>
#include <QDebug>
#include <QLocale>
#include <QTimer>
#include <QTextToSpeech>

/// @brief 打印系统可用的语言和声音信息
static void printAvailableEngineInfo(QTextToSpeech &tts)
{
    qDebug() << "=== 可用语言列表 ===";
    QList<QLocale> locales = tts.availableLocales();
    for (const QLocale &locale : locales) {
        qDebug() << " " << locale.name()
                 << locale.nativeLanguageName()
                 << locale.nativeCountryName();
    }

    qDebug() << "";
    qDebug() << "=== 当前语言下的可用声音 ===";
    QList<QVoice> voices = tts.availableVoices();
    for (const QVoice &voice : voices) {
        qDebug() << " " << voice.name()
                 << "gender:" << voice.gender()
                 << "age:" << voice.age();
    }
    qDebug() << "";
}

int main(int argc, char *argv[])
{
    QCoreApplication app(argc, argv);

    qDebug() << "Qt TextToSpeech 文字转语音示例";
    qDebug() << "本示例演示 say() 朗读 + 语言声音枚举 + 语速音调调节";
    qDebug() << "";

    QTextToSpeech tts;

    // 如果初始化失败，直接退出
    if (tts.state() == QTextToSpeech::Error) {
        qCritical() << "TTS 引擎初始化失败";
        qCritical() << "请确认系统安装了 TTS 引擎：";
        qCritical() << "  Windows: SAPI 5（系统自带）";
        qCritical() << "  macOS: NSSpeechSynthesizer（系统自带）";
        qCritical() << "  Linux: speech-dispatcher";
        return -1;
    }

    // 打印引擎信息
    printAvailableEngineInfo(tts);

    // 选择中文语言（如果可用）
    QList<QLocale> locales = tts.availableLocales();
    bool hasChinese = false;
    for (const QLocale &locale : locales) {
        if (locale.language() == QLocale::Chinese) {
            tts.setLocale(locale);
            hasChinese = true;
            qDebug() << "已选择语言:" << locale.name()
                     << locale.nativeLanguageName();
            break;
        }
    }

    // 选择第一个可用声音
    QList<QVoice> voices = tts.availableVoices();
    if (!voices.isEmpty()) {
        tts.setVoice(voices.first());
        qDebug() << "已选择声音:" << voices.first().name();
    }

    qDebug() << "";

    // ========================================
    // 阶段 1：正常语速朗读中文
    // ========================================

    tts.setRate(0.0);
    tts.setPitch(0.0);
    tts.setVolume(0.9);

    QString text1 = QStringLiteral(
        "你好，这是 Qt 文字转语音功能的演示。"
        "Qt 的 TTS 模块封装了各平台的原生语音引擎，"
        "你只需要调用 say 方法，就能让应用开口说话。");

    qDebug() << "[朗读 1] 正常语速中文";
    tts.say(text1);

    // ========================================
    // 阶段 2：等朗读完成后，用快速朗读英文
    // ========================================

    QObject::connect(&tts, &QTextToSpeech::stateChanged,
        [&](QTextToSpeech::State state) {
            if (state != QTextToSpeech::Ready) {
                return;
            }

            // 阶段 2：切换到英语，快速朗读
            static int step = 0;
            step++;

            if (step == 1) {
                // 切换到英语
                for (const QLocale &locale : tts.availableLocales()) {
                    if (locale.language() == QLocale::English) {
                        tts.setLocale(locale);
                        break;
                    }
                }
                voices = tts.availableVoices();
                if (!voices.isEmpty()) {
                    tts.setVoice(voices.first());
                }

                tts.setRate(0.4);  // 稍快
                tts.setPitch(0.1); // 稍高

                QString text2 = QStringLiteral(
                    "This is an English speech demonstration "
                    "using Qt TextToSpeech module. "
                    "The speech rate is set to 40 percent faster "
                    "than normal speed.");

                qDebug() << "[朗读 2] 快速英语（rate=0.4, pitch=0.1）";
                tts.say(text2);

            } else if (step == 2) {
                // 阶段 3：回到中文，慢速朗读
                for (const QLocale &locale : tts.availableLocales()) {
                    if (locale.language() == QLocale::Chinese) {
                        tts.setLocale(locale);
                        break;
                    }
                }
                voices = tts.availableVoices();
                if (!voices.isEmpty()) {
                    tts.setVoice(voices.first());
                }

                tts.setRate(-0.5);  // 慢速
                tts.setPitch(-0.2); // 低沉

                QString text3 = QStringLiteral(
                    "这段话使用了较慢的语速和较低的音调，"
                    "适合需要逐字辨听的场景。");

                qDebug() << "[朗读 3] 慢速中文（rate=-0.5, pitch=-0.2）";
                tts.say(text3);

            } else {
                // 所有朗读完成，退出程序
                qDebug() << "";
                qDebug() << "所有朗读演示完成";
                QCoreApplication::quit();
            }
        });

    return app.exec();
}
```

运行程序后，控制台会先打印系统支持的语言和声音列表，然后依次朗读三段文本：第一段是正常语速的中文，第二段是快速英语，第三段是慢速低音调的中文。每段朗读完成后自动切换到下一段。

几个实现细节解释一下。程序使用了一个静态局部变量 step 来跟踪朗读进度——每次 stateChanged 信号触发且状态为 Ready 时，step 递增，根据 step 的值决定播放哪一段文本。这种方式比嵌套回调更清晰，但要注意 step 是一个静态变量，如果你多次调用这个函数会有状态残留的问题，这个示例里不存在这个情况。

语言切换通过遍历 availableLocales() 找到目标语言然后 setLocale() 实现。切换语言后必须重新获取 availableVoices()——因为声音列表和语言绑定，不同语言下可用的声音完全不同。如果你切换到英语后还使用中文的 QVoice 对象调用 setVoice()，引擎会忽略这个调用并使用默认声音。

如果你的系统没有安装中文 TTS 声音，中文部分的朗读会静默失败或者使用默认语言播放。在 Windows 上通常自带中文声音（如 Microsoft Huihui），macOS 自带 Ting-Ting，Linux 上需要安装 espeak-ng 和中文语音数据包。

## 5. 练习项目

练习项目：命令行朗读器。

在示例基础上实现一个交互式命令行朗读工具：程序启动后进入命令循环，用户输入文本后按回车立即朗读，支持以下命令：`:lang zh_CN` 切换语言、`:voice N` 切换到第 N 个声音、`:rate 0.5` 设置语速、`:pitch -0.3` 设置音调、`:volume 0.8` 设置音量、`:list` 列出当前语言和声音、`:quit` 退出程序。普通文本直接朗读。

完成标准是这样的：输入 "Hello World" 按回车后立即开始朗读；输入 `:rate 0.5` 后下一段朗读明显变快；输入 `:lang en_US` 后切换到英语声音；连续快速输入多段文本时，前一段被中断，最后一段完整朗读。

几个实现提示：命令循环可以用 QTextStream 从 stdin 逐行读取，在非 GUI 线程中运行。用 `:` 前缀区分命令和普通文本。QTextToSpeech 的 say() 调用会自动中断前一次朗读，不需要你手动 stop()。如果你需要在 GUI 应用中做同样的事情，可以把 QTextStream 的读取放在 QThread 中，通过信号把文本传到主线程调用 say()。

## 6. 官方文档参考

[Qt 文档 · QTextToSpeech](https://doc.qt.io/qt-6/qtexttospeech.html) -- 文字转语音核心类，提供 say / pause / stop / resume 接口

[Qt 文档 · QVoice](https://doc.qt.io/qt-6/qvoice.html) -- 声音描述类，包含名称、性别、年龄等属性

[Qt 文档 · Qt TextToSpeech 模块](https://doc.qt.io/qt-6/qttexttospeech-index.html) -- TTS 模块总览与平台支持说明

[Qt 文档 · QAccessible](https://doc.qt.io/qt-6/qaccessible.html) -- Qt 无障碍框架，与 TTS 结合实现屏幕阅读

---

到这里就大功告成了。Qt TextToSpeech 把文字转语音这件事降到了"创建对象、调用 say()"的难度——底层各平台的 TTS 引擎差异被完全屏蔽，统一的 Qt API 让同一份代码在 Windows、macOS、Linux 上都能朗读。setRate / setPitch / setVolume 提供了足够的参数调节空间，availableLocales / availableVoices 让你能在运行时动态选择语言和声音。对于工业报警、车载信息、无障碍辅助这些场景，这个模块提供了刚刚好的抽象层次——不需要对接各平台原生 API，也不需要引入重量级的第三方 TTS 服务。

## 进阶：TTS 进阶：SSML 标记语言与语音合成控制


### 1. 前言

入门篇我们用 `QTextToSpeech` 把文本转成语音了——`say("Hello World")`，它就念出来了。但入门篇只是最基础的「给文本出声音」。如果你真的要在应用中集成 TTS 功能（比如导航播报、无障碍阅读、语音助手），很快就会发现需要更精细的控制。

导航播报中「前方 500 米」需要稍作停顿后再说「右转」；语音助手中不同情绪的话语需要不同的语速和音调；多语言应用需要在不同语言之间无缝切换；长时间文本合成需要追踪进度，不能让用户以为卡死了。

这些精细控制都依赖 `QTextToSpeech` 的高级 API 和 SSML（Speech Synthesis Markup Language）标记语言。这篇把它们拆干净。

### 2. 环境说明

本文档基于 Qt 6.5+ 编写，需要 Qt6::TextToSpeech 模块。CMake 中通过 `find_package(Qt6 REQUIRED COMPONENTS TextToSpeech)` 引入。TTS 引擎取决于平台：Windows 上使用 SAPI，macOS 上使用 NSSpeechSynthesizer，Linux 上使用 speech-dispatcher。不同平台可用的语音和功能支持程度有差异。某些 Linux 发行版需要额外安装 `speech-dispatcher` 和 `espeak-ng` 包。

### 3. 核心概念讲解

#### 3.1 引擎选择与语言配置

`QTextToSpeech` 在 Qt 6 中支持多个 TTS 后端引擎。你可以通过 `QTextToSpeech::availableEngines()` 查询当前平台上可用的引擎列表，然后选择最适合的一个。

```cpp
/// @brief 列出所有可用的 TTS 引擎和语音。
void list_tts_capabilities()
{
    qDebug() << "可用引擎:" << QTextToSpeech::availableEngines();

    auto* tts = new QTextToSpeech(this);

    // 列出所有可用的语音
    const QList<QVoice>& kVoices = tts->availableVoices();
    for (const QVoice& voice : kVoices) {
        qDebug() << "语音:" << voice.name()
                 << "语言:" << voice.locale().name()
                 << "性别:" << voice.gender()
                 << "年龄:" << voice.age();
    }

    // 列出所有支持的语言
    const QList<QLocale>& kLocales = tts->availableLocales();
    for (const QLocale& locale : kLocales) {
        qDebug() << "语言:" << locale.name() << locale.nativeLanguageName();
    }
}
```

选择引擎的时候需要考虑几个因素。Windows 上的 SAPI 引擎语音质量好但配置复杂；Linux 上的 speech-dispatcher + espeak-ng 语音质量一般但覆盖语言广；某些平台可能还支持第三方引擎（比如 flite、osx）。如果你的应用需要跨平台一致的语音效果，建议测试所有平台的可用语音并给用户提供选择界面。

```cpp
/// @brief 配置 TTS 引擎和语音。
/// @param[in] tts TTS 对象。
/// @param[in] engine_name 引擎名称。
/// @param[in] locale 目标语言。
/// @param[in] voice_name 语音名称。
void configure_tts(QTextToSpeech* tts, const QString& engine_name,
                   const QLocale& locale, const QString& voice_name)
{
    // 设置引擎（需要在构造时指定或重新构造）
    // QTextToSpeech tts(engine_name);

    // 设置语言
    tts->setLocale(locale);

    // 查找并设置指定语音
    const QList<QVoice>& kVoices = tts->availableVoices();
    for (const QVoice& voice : kVoices) {
        if (voice.name() == voice_name) {
            tts->setVoice(voice);
            break;
        }
    }

    // 设置语速和音调（范围 0.0 - 2.0，1.0 为默认）
    tts->setRate(1.0);
    tts->setPitch(1.0);
    tts->setVolume(1.0);
}
```

`setRate`、`setPitch`、`setVolume` 分别控制语速、音调和音量。它们的范围是 0.0 到 2.0，1.0 是默认值。`setRate(0.5)` 是半速，`setRate(1.5)` 是 1.5 倍速。`setPitch(0.8)` 是降低音调，`setPitch(1.3)` 是升高音调。

#### 3.2 SSML 标记控制语速、音调、停顿

SSML（Speech Synthesis Markup Language）是 W3C 标准的语音合成标记语言。它用 XML 标签来精确控制语音合成的各个方面：停顿时长、语速变化、音调变化、发音纠正。`QTextToSpeech` 在 Qt 6.5+ 支持传入 SSML 格式的文本。

```cpp
/// @brief 使用 SSML 标记精确控制语音合成。
/// @param[in] tts TTS 对象。
void speak_with_ssml(QTextToSpeech* tts)
{
    // SSML 文本——精确控制语速、音调、停顿
    QString kSsml = R"(
        <speak>
            <prosody rate="slow" pitch="-10%">
                前方五百米，
            </prosody>
            <break time="500ms"/>
            <prosody rate="fast" pitch="+5%">
                右转！
            </prosody>
        </speak>
    )";

    tts->say(kSsml);
}
```

这段 SSML 做了三件事：前半句「前方五百米」用慢速、低音调播放，模拟导航播报的平稳语气；中间停顿 500 毫秒，给用户反应时间；后半句「右转」用快速、高音调播放，引起注意。

SSML 的常用标签有这些。`<break time="Xms"/>` 在指定位置插入停顿，时间单位是毫秒或秒。`<prosody rate="..." pitch="..." volume="...">...</prosody>` 控制语速、音调、音量，可以用百分比或关键字（`slow`、`fast`、`high`、`low`）。`<emphasis level="...">...</emphasis>` 给文字加重语气。`<say-as interpret-as="...">...</say-as>` 控制数字、日期、电话号码等的读法。

```cpp
/// @brief SSML 的更多用法示例。
void ssml_examples(QTextToSpeech* tts)
{
    // 数字读法控制——"2024" 读作 "二零二四" 而不是 "两千零二十四"
    QString kNumber = R"(
        <speak>
            电话号码：<say-as interpret-as="telephone">138-0013-8000</say-as>
            日期：<say-as interpret-as="date" format="ymd">2024-01-15</say-as>
        </speak>
    )";

    // 多段不同风格的语音
    QString kMultiStyle = R"(
        <speak>
            <prosody rate="0.8" pitch="-5%">
                现在播报天气预报。
            </prosody>
            <break time="300ms"/>
            <prosody rate="1.0">
                今天晴转多云，气温 15 到 25 度。
            </prosody>
            <break time="500ms"/>
            <emphasis level="strong">
                明天有雨，请带伞！
            </emphasis>
        </speak>
    )";

    tts->say(kMultiStyle);
}
```

`<say-as>` 标签非常有用——它能告诉 TTS 引擎如何解读特定文本。比如电话号码 `138-0013-8000`，不加标记的话引擎可能把它当作普通数字来读；加了 `interpret-as="telephone"` 后引擎会逐位读出每个数字。

不是所有 TTS 引擎都完整支持 SSML。Windows SAPI 对 SSML 的支持比较好，Linux speech-dispatcher 的 SSML 支持则取决于后端引擎（espeak-ng 支持基本的 SSML，但某些高级标签可能被忽略）。如果你的应用依赖 SSML 的特定功能，需要在不同平台上测试兼容性。

#### 3.3 异步状态追踪——synthesize 信号

`QTextToSpeech` 的语音合成是异步的。调用 `say()` 后，TTS 引擎在后台处理文本并播放音频。你可以通过 `state` 属性和 `stateChanged` 信号追踪合成和播放的进度。

```cpp
/// @brief 监听 TTS 状态变化。
/// @param[in] tts TTS 对象。
void monitor_tts_state(QTextToSpeech* tts)
{
    connect(tts, &QTextToSpeech::stateChanged, this,
        [tts](QTextToSpeech::State state) {
            switch (state) {
            case QTextToSpeech::Ready:
                qDebug() << "TTS 就绪";
                break;
            case QTextToSpeech::Speaking:
                qDebug() << "正在朗读";
                break;
            case QTextToSpeech::Paused:
                qDebug() << "已暂停";
                break;
            case QTextToSpeech::Error:
                qDebug() << "TTS 错误";
                break;
            }
        });
}
```

状态流转：`Ready` -> `Speaking`（调用 `say()` 后） -> `Ready`（播放完成后）。中间可以通过 `pause()` 进入 `Paused` 状态，再通过 `resume()` 回到 `Speaking` 状态。

在 Qt 6.5+ 中，`QTextToSpeech` 还提供了 `synthesize` 信号，它会在每个音频块合成完成时触发。这允许你获取原始 PCM 音频数据，用于自定义处理（比如保存为音频文件、通过网络传输、做音频可视化）。

```cpp
/// @brief 获取合成的音频数据。
/// @param[in] tts TTS 对象。
void capture_audio_data(QTextToSpeech* tts)
{
    // Qt 6.5+ 支持
    connect(tts, &QTextToSpeech::synthesized, this,
        [](const QAudioFormat& format, const QByteArray& audio_data) {
            qDebug() << "收到音频块:"
                     << "格式:" << format.sampleFormat()
                     << "采样率:" << format.sampleRate()
                     << "数据大小:" << audio_data.size() << "字节";
            // 可以将 audio_data 写入文件或通过网络发送
        });

    // 使用 synthesize() 而不是 say() 来获取音频数据（不播放）
    tts->synthesize("这段文字会被合成为音频数据");
}
```

`synthesize()` 和 `say()` 的区别在于：`say()` 合成后直接播放，`synthesize()` 合成后通过信号输出音频数据但不播放。这让你可以做很多高级操作——保存为 WAV 文件、通过 RTP 协议发送给远程客户端、做实时音频分析等。

#### 3.4 多语言切换与发音人选择

多语言 TTS 的核心挑战是：不同语言的文本需要用对应语言的语音来朗读，否则发音会非常奇怪（比如用中文语音读英文，或者反过来）。

```cpp
/// @brief 多语言 TTS 管理器。
class MultiLanguageTts : public QObject
{
    Q_OBJECT

public:
    /// @brief 构造函数。
    /// @param[in] parent 父对象。
    explicit MultiLanguageTts(QObject* parent = nullptr)
        : QObject(parent)
        , m_tts(new QTextToSpeech(this))
    {
        // 预加载可用的语音，按语言分组
        for (const QVoice& voice : m_tts->availableVoices()) {
            QString kLang = voice.locale().languageCode();
            m_voices_by_lang[kLang].append(voice);
        }
    }

    /// @brief 用指定语言朗读文本。
    /// @param[in] text 要朗读的文本。
    /// @param[in] language 语言代码（如 "zh"、"en"、"ja"）。
    void speak_in_language(const QString& text, const QString& language)
    {
        if (!m_voices_by_lang.contains(language)) {
            qWarning() << "不支持的语言:" << language;
            return;
        }

        // 切换到该语言的第一个可用语音
        QVoice kVoice = m_voices_by_lang[language].first();
        m_tts->setVoice(kVoice);
        m_tts->say(text);
    }

    /// @brief 获取支持的语言列表。
    QStringList supported_languages() const
    {
        return m_voices_by_lang.keys();
    }

private:
    QTextToSpeech* m_tts;
    QMap<QString, QList<QVoice>> m_voices_by_lang;  // 语言代码 -> 语音列表
};
```

使用时：

```cpp
auto* multi_tts = new MultiLanguageTts(this);
multi_tts->speak_in_language("你好世界", "zh");
multi_tts->speak_in_language("Hello World", "en");
multi_tts->speak_in_language("こんにちは世界", "ja");
```

多语言切换的一个注意点是：不同语言的语速感受不一样。中文正常语速下每秒 3-4 个字，英文每秒 3-4 个单词。如果你在多语言之间频繁切换，可能需要根据语言自动调整语速，否则中文听起来可能太快或英文太慢。

现在有个调试题给大家。你用 SSML 设置了 `<break time="1000ms"/>` 1 秒停顿，但实际停顿时间只有 200 毫秒。可能是什么原因？

最可能的原因是 TTS 引擎不支持 SSML 的 `<break>` 标签。不同引擎对 SSML 的支持程度不同，有些引擎会忽略不支持的标签。在 Linux 上使用 speech-dispatcher + espeak-ng 时，某些版本的 espeak-ng 对 `<break>` 的支持不完整。解决方案是检查引擎的 SSML 支持文档，或者在需要停顿的地方把文本分成多段，用定时器控制间隔调用 `say()`。

### 4. 踩坑预防

第一个坑是 Linux 上没有安装 speech-dispatcher 导致 `QTextToSpeech` 构造失败。在 Ubuntu/Debian 上需要安装 `speech-dispatcher` 和 `espeak-ng` 包。如果你发现 `QTextToSpeech::availableEngines()` 返回空列表，或者构造后状态直接进入 `Error`，检查是否安装了这些依赖。另外 WSL2 环境下可能因为没有音频设备导致 TTS 完全无法使用——建议在物理机或虚拟机上测试。

第二个坑是频繁切换语言会导致音频卡顿。每次调用 `setVoice()` 或 `setLocale()` 时，TTS 引擎需要重新初始化语音合成器。如果在播放过程中切换语言，当前播放会被打断，新语言的合成器初始化需要几百毫秒。解决方案是在切换语言之前先调用 `stop()` 等待状态回到 `Ready`，然后再切换语音和语言。或者预创建多个 `QTextToSpeech` 实例（每个实例一种语言），切换时直接用不同实例的 `say()`。

第三个坑是 SSML 文本必须以 `<speak>` 标签包裹，且必须是合法的 XML。如果你的 SSML 中有未转义的特殊字符（比如 `&`、`<`），XML 解析会失败，TTS 引擎会把整个文本当作普通文本朗读。解决方案是在拼接 SSML 时用 `QString::toHtmlEscaped()` 转义用户输入的文本，确保 SSML 结构完整。

### 5. 练习项目

练习项目是一个多语言新闻朗读器。应用从本地 JSON 文件中读取多条新闻（包含标题、正文、语言标签），用户选择一条新闻后用对应语言的 TTS 语音朗读。

新闻数据中每条记录有 `title`、`body`、`language`（zh/en/ja）三个字段。应用用 SSML 格式朗读新闻：标题用强调语气的 `<emphasis>` 标签包裹，标题和正文之间停顿 1 秒，正文中的数字用 `<say-as>` 控制读法。朗读过程中显示当前状态（就绪/朗读中/暂停/错误），提供暂停和恢复按钮。朗读完成后自动切换到下一条新闻。

完成标准是多语言新闻能正确用对应语言朗读、SSML 标记正确生效（停顿、强调可感知）、暂停/恢复正常工作、状态显示正确。在 Linux 上如果没有多语言语音包，可以用单语言测试。

提示几个关键点：用 `QJsonDocument` 从文件加载新闻数据；按语言分组选择合适的语音；SSML 文本用 `QString` 拼接时注意 XML 转义；状态追踪用 `stateChanged` 信号。

### 6. 官方文档参考链接

[Qt 文档 · QTextToSpeech](https://doc.qt.io/qt-6/qtexttospeech.html) -- TTS 核心类

[Qt 文档 · QVoice](https://doc.qt.io/qt-6/qvoice.html) -- 语音描述（名称、性别、年龄、语言）

[SSML 规范 · W3C](https://www.w3.org/TR/speech-synthesis11/) -- SSML 标记语言参考

[Qt 文档 · QAudioFormat](https://doc.qt.io/qt-6/qaudioformat.html) -- 音频格式描述

---

到这里 TTS 的进阶用法就拆完了。SSML 标记控制、异步状态追踪、多语言切换——这三个能力组合起来，足以构建专业级的语音合成应用。如果你的项目需要更高级的功能（比如实时变声、语音克隆、情感合成），那就超出了 Qt TTS 的能力范围，需要用专门的 TTS 服务（比如 Azure Speech、Google TTS）或者深度学习模型。
