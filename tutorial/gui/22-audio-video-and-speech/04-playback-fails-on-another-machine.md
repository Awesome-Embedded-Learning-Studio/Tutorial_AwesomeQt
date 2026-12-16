---
title: "换一台电脑就无法播放时，分别核对格式、编码和媒体后端"
description: "咱们按文件、编码、后端三层排查一段放不了的媒体，用 QMediaFormat 打印本机的解码名单，再用 ffmpeg 生成的一组文件对照出哪种本机放不了。"
current_status:
  title: 教材已成稿
  detail: 第 22 章 · 第 4 节
  variant: published
---

# 换一台电脑就无法播放时，分别核对格式、编码和媒体后端

用户报障的话往往只有一句“开发机能放，换台机器就放不了了”，咱们要把它分成可以核对的三层。您带着第一篇里的两个状态机过来就够了，您读完之后，手里有一份本机的解码名单、一张用 ffmpeg 生成的多种编码对照出的播放结果表，还有一条从文件到后端的排查顺序，下次再遇到放不了的文件，每一步您都知道该看哪里。

这三层咱们由近及远地看。咱们看文件这一层，它说的是容器，也就是 mp4、ogg 这样的封装，封装坏了的话，Qt 是连文件都打不开的。编码这一层在容器的里面，同一份 mp4 里装的视频可以是 H264 也可以是 H265，而编码不被支持时，容器能打开而画面出不来。后端这一层在 Qt 自己的身上，真正的解码活是后端插件干的，本机装的是 FFmpeg 后端（插件就在 `/usr/lib/qt6/plugins/multimedia/libffmpegmediaplugin.so`，这个路径随发行版和安装方式而异），它认得的编码决定了上面两层查出来的结果。

> 配图待制作：咱们画文件、编码、后端三层的排查路径图（对照：每一层查什么、卡住时的现象）

## 后端肯认的名单，咱们打印出来看

后端认得什么，Qt 给了现成的问法：`QMediaFormat` 构造时给一个容器做种子，然后咱们挨个问 `supportedAudioCodecs(QMediaFormat::Decode)` 和 `supportedVideoCodecs(QMediaFormat::Decode)`。这里有个咱们一开始就踩了的暗处，名单是跟着种子容器走的，同一个后端上您换了种子，名单就跟着换了。笔者拿 MPEG-4 和 Matroska 两种种子各打印了一遍：

```text
== 种子 MPEG-4 ==
 audio:  MP3 AAC AC3 EAC3 FLAC Wave ALAC
 video:  MPEG1 MPEG2 MPEG4 H264 H265 AV1 MotionJPEG
== 种子 Matroska ==
 audio:  MP3 AAC AC3 EAC3 FLAC Opus Vorbis Wave ALAC
 video:  MPEG1 MPEG2 MPEG4 H264 H265 VP8 VP9 AV1 Theora MotionJPEG
```

咱们把两份名单一对照，看到的问题就很清楚了：查一份放不了的文件，您要拿它的容器当种子来问，拿 MPEG-4 当种子去判断一支 ogg 的话，得到的名单本身就是错的。不过话说回来，咱们的名单只兜住了后端登记过的那部分，咱们下面的对照表里 Opus、Theora 这些种子名单之外的编码照样是放到底了的，名单是核对的开头而不是全部。另外咱们的名单是本机后端报出来的，换到一台装了不同后端或者不同 ffmpeg 的机器上，它是会变的，所以排查换机的故障时，这一步要在出问题的机器上重做一遍，而不是拿您开发机的名单去套。

## 一组对照文件，量出哪一层卡住

笔者用 ffmpeg 生成了一批编码各异的文件，挨个塞给了 QMediaPlayer 去播，十二支文件每行记录的是加载和结束的状态。整批实验是在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上做的，行为基线按 Qt 6.9.1 的源码核对。十一支文件的生成命令咱们逐个给出（Opus 只认 48000 赫兹的采样率，而 AVI 那一行是纯视频流没有音频，两处的参数和别的文件不同）：

```bash
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 44100 -ac 2 -c:a pcm_s16le a_pcm.wav
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 44100 -ac 2 -c:a libmp3lame -b:a 128k b_mp3.mp3
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 44100 -ac 2 -c:a aac -b:a 128k c_aac.m4a
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 48000 -ac 2 -c:a libopus d_opus.ogg
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 44100 -ac 2 -c:a flac e_flac.flac
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 44100 -ac 2 -c:a libvorbis f_vorbis.ogg
ffmpeg -y -f lavfi -i "testsrc=size=320x240:rate=15:duration=4" -f lavfi -i "sine=frequency=440:duration=4" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest g_h264.mp4
ffmpeg -y -f lavfi -i "testsrc=size=320x240:rate=15:duration=4" -c:v mpeg4 -q:v 5 h_mpeg4.avi
ffmpeg -y -f lavfi -i "testsrc=size=320x240:rate=15:duration=4" -f lavfi -i "sine=frequency=440:duration=4" -c:v libx265 -pix_fmt yuv420p -c:a aac -tag:v hvc1 -shortest i_h265.mp4
ffmpeg -y -f lavfi -i "sine=frequency=440:duration=4" -ar 44100 -ac 2 -c:a wmav2 j_wma.wma
ffmpeg -y -f lavfi -i "testsrc=size=320x240:rate=15:duration=4" -c:v wmv2 l_wmv2.wmv
ffmpeg -y -f lavfi -i "testsrc=size=320x240:rate=15:duration=4" -f lavfi -i "sine=frequency=440:duration=4" -c:v libtheora -c:a libvorbis -q:v 6 k_theora.ogv
```

| 文件 | 编码 | 本机播放的结果 |
| --- | --- | --- |
| `a_pcm.wav` | PCM | 正常走完，到 EndOfMedia |
| `b_mp3.mp3` | MP3 | 正常走完 |
| `c_aac.m4a` | AAC | 正常走完 |
| `d_opus.ogg` | Opus | 正常走完 |
| `e_flac.flac` | FLAC | 正常走完 |
| `f_vorbis.ogg` | Vorbis | 正常走完 |
| `g_h264.mp4` | H264 加 AAC | 正常走完 |
| `h_mpeg4.avi` | MPEG4（纯视频流） | 两次运行一次正常走到 EndOfMedia，一次位置走到了 4000 却停在 BufferingMedia，见下文 |
| `i_h265.mp4` | H265 | 正常走完 |
| `j_wma.wma` | WMA | 正常走完 |
| `k_theora.ogv` | Theora 加 Vorbis | 正常走完 |
| `l_wmv2.wmv` | WMV2（纯视频流） | 正常走完，有一次运行停在了 BufferingMedia（见下文） |

表里的重点给您挑出来读。咱们都得承认的一点是，笔者没能挑出一支“本机放不了”的编码：表里十二支文件，编码从名单内的 H264、MotionJPEG 到种子名单之外的 Opus、Vorbis、Theora、WMV，本机的 FFmpeg 后端是来者不拒的，咱们看哪一支都解得动。真正出了状况的是收尾：一支纯视频流的 AVI 和新增的 WMV2 文件，都遇到过位置走到了 4000 而状态停在 BufferingMedia、EndOfMedia 迟迟不来的运行，同一支文件重跑又正常了，这是偶发的后端现象，咱们没有查明它的触发条件，这口锅是不能扣到编码头上的。收尾不干净的话，界面上播完的文案就不会出现，用户看到的就是“卡在最后一下”。您遇到“放不完”这样的故障时，把 mediaStatus 打出来多跑几遍看一眼的办法，要比您盯着画面猜快得多。

## 文件这一层：打不开的样子

容器坏了的文件，现象和上面的完全不同。咱们把一份 H264 的 mp4 用 `head -c 2000` 截掉了大部分，再塞给了播放器：

```text
  mediaStatus -> 1
  error=2 Could not open file
  mediaStatus -> 7
```

咱们看到错误码 2 对应的是 `FormatError`，状态落到了 InvalidMedia（取值 7），而 `position` 是停在零的。笔者在探针里另试过把一段纯文本硬当媒体喂进去，得到的也是这个错误码。所以排查顺序里的第一眼是看这对信号：报了 `FormatError` 就回到文件本身（拷贝完整了吗、扩展名和内容对得上吗），而编码这时候是根本轮不到去查的。另外咱们试过把 `QT_MEDIA_BACKEND` 设成一个不存在的名字，程序是没有报错的，它安静地回退到了默认后端继续播，这个环境变量在排障时改了没有生效的话，您要检查的就是它有没有被设对。

## 换机排查的顺序

咱们把顺序整理成一句可执行的：出了放不了的文件，咱们到出问题的机器上跑一遍解码名单，用 ffprobe 之类看清文件的容器和编码。文件打不开的话就修文件，编码不在名单里的话就换一个编码去转码，而名单和文件都对得上、现象却怪异的时候（比如纯视频流的 AVI 那一回偶发收尾不干净），咱们再回头核对后端本身，把插件路径、`QT_MEDIA_BACKEND` 和 Linux 上的 PulseAudio 依赖都过一遍。这样的排查每一步都有读数，您把结果记进日志，跨机器的对照也就有了依据，[《用分类日志追查只在一台电脑上出现的故障》](/gui/18-test-compat-deliver/03-categorized-logging)里的分类日志正好派上用场。下一篇咱们换个方向，不播文件了，而是把声音摆进三维的空间里，看看声源动和听者动有什么不同。

## 参考链接

- [Qt 文档 · QMediaFormat](https://doc.qt.io/qt-6/qmediaformat.html)：`supportedFileFormats()`、`supportedAudioCodecs()`、`supportedVideoCodecs()` 的说明与容器、编码枚举表。
- [Qt 文档 · QMediaPlayer](https://doc.qt.io/qt-6/qmediaplayer.html)：`Error` 枚举与 `errorOccurred` 信号。
- [Qt 文档 · Qt Multimedia 模块页](https://doc.qt.io/qt-6/qtmultimedia-index.html)：FFmpeg 后端、`QT_MEDIA_BACKEND` 环境变量与 Linux 平台依赖（PulseAudio）的说明，模块授权为商业许可、LGPL-3.0 或 GPL-2.0，笔者在模块页核对过。
