---
title: "用 QSlider 试两种跳转时机，比较预览和播放位置的偏差"
description: "拿 player-demo 工程把拖动中实时跳和松手后跳各跑一遍，打印预览位置与播放位置的偏差序列，看清 sliderMoved 与 sliderReleased 各自该接什么活。"
current_status:
  title: 示例有试跑记录
  detail: 第 15 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 用 QSlider 试两种跳转时机，比较预览和播放位置的偏差

研读 VLC 那一篇里咱们看到，拖动进度的时候悬停提示把目标时刻摆给了用户，画面要等落定了才真挪动。拖动路上只动预览的、松手才动画面，这个分工搬到了 `QSlider` 上该怎么写，咱们这一篇就把两边的偏差量出来。`QSlider` 的脾气您在[《字号要能精确输入，音量要能来回试：QSpinBox 和 QSlider》](/gui/06-choosing-controls/06-spinbox-versus-slider)已经摸过了，`sliderMoved` 与 `valueChanged` 的分工、`tracking` 拦的是哪一路通知，那一篇里都验过了，两个控件互相改值时通知怎么收敛的活则归[《两个控件互相改值，怎样避免一轮又一轮通知》](/gui/02-object-collaboration/10-avoid-notification-loops)管的，咱们这里就不重讲了。读完您手里会多一个能复现的 `player-demo` 工程，还会把两组的偏差序列拿到手里，跳转时机该选哪种的答案，数字替您回答。

## 一个把两种时机分开伺候的窗口

笔者搭了 `PlayerWindow`，把它挂在了 `player-demo` 工程里。进度条是 `position_slider_` 的，范围定成了 0 到 600，模拟的是六百秒的片子。`preview_label_` 显示当前的预览帧号，`play_timer_` 每 40 毫秒一拍地走，把 `play_position_` 往前推了一步，模拟的是播放位置自己在走。类里还有一份 `preview_position_` 在记录拖动瞄准的时刻。窗口的构造函数里接了两条通知：

```cpp
connect(position_slider_, &QSlider::sliderMoved,
        this, &PlayerWindow::seekPreview);
connect(position_slider_, &QSlider::sliderReleased,
        this, &PlayerWindow::commitSeek);
```

`seekPreview(int)` 只挪 `preview_position_` 的位置，把标签的文字刷成新的帧号。`commitSeek()` 把 `play_position_` 对齐到 `preview_position_` 了，这就是一次真正的跳转，画面与声音在这里才挪窝的。窗口自己接的只有上面两条通知，两种时机各差在实验脚本补的那几条连接上，打印也交给脚本做了，每挪了一步或者松了一回手，脚本就把两个位置的当前值读出来打一行，连接的配法您往下看。

## 实时跳：每一步都值得付跳转的代价吗

实时跳的做法是让播放位置跟着拖动走的。实验脚本开着 `tracking`（默认就是开的），只补了一条连接，把 `valueChanged` 接到了 `commitSeek` 上面，预览的更新不用脚本管，类里的 `sliderMoved` 到 `seekPreview` 连接已经负责了。拖动的每一步两条通知都会到，`sliderMoved` 管预览的刷新，落了值的 `valueChanged` 触发跳转，落定一次咱们就跳一次。脚本里没有真鼠标帮咱们拖，它调用 `setSliderDown(true)` 按下了滑块，连着三次 `setSliderPosition` 挪到了 200、260、320，最后再用 `setSliderDown(false)` 松了手。同样的通知路，鼠标事件走的也是同一条，Qt 6.9.1 的源码里是写得明白的，`qslider.cpp` 的 `QSlider::mouseMoveEvent`（第 386 行起）调用的正是 `setSliderPosition`，而 `qabstractslider.cpp` 的 `QAbstractSlider::setSliderPosition`（第 457 行起）在 `d->pressed` 时发出 `sliderMoved`。

两种时机各跑了一遍之前，咱们都让播放位置走了 30 步，实时跳版的输出是这样的：

```text
== 实时跳：tracking 开，拖动每一步值都落定 ==
  挪动:  预览=200 播放=200 偏差=0
  挪动:  预览=260 播放=260 偏差=0
  挪动:  预览=320 播放=320 偏差=0
  松手:  预览=320 播放=320 偏差=0
```

偏差从头到尾是零的，预览位置与播放位置始终是重合的。看着是干净的，代价也全在读者看不见的地方：三次跳转等于把解码器拽起来三次了，用户还没把停点定下来的，机器已经干了三趟活。六百秒的片子拖一步跳一次，跳转本身反而成了拖动路上最重的活。

## 松手跳：偏差一路涨，松手清零

松手跳的连接一条都不用补，类里的两条已经够用了，咱们把 `tracking` 关掉就行，拖动路上只有 `sliderMoved` 进来了，`seekPreview` 只刷预览了，播放位置留在原地继续走自己的。松手跳版的输出是这样的：

```text
== 松手跳：tracking 关，拖动只更新预览 ==
  挪动:  预览=200 播放=30 偏差=170
  挪动:  预览=260 播放=30 偏差=230
  挪动:  预览=320 播放=30 偏差=290
  松手:  预览=320 播放=320 偏差=0
```

偏差序列是 170、230、290 的样子，一路是往上涨的，到松手那一刻清了零。涨的那段正是预览与播放脱钩的距离，也是用户在拖动路上需要的全部信息：它把目标在哪告诉了用户，不必真的跳过去。清零靠的是松手那一下，`qslider.cpp` 的 `QSlider::mouseReleaseEvent`（第 402 行起）调用 `setSliderDown(false)`，`qabstractslider.cpp` 的 `QAbstractSlider::setSliderDown`（第 426 行起）随即发出 `sliderReleased`，还有一处咱们容易漏看的收尾要单独说，函数末尾发现 `d->position != d->value` 时补了一次 `triggerAction(SliderMove)`，`tracking` 关着时被扣下的那一次值更新，在松手时补发了。

片段笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过，源码行为是按 Qt 6.9.1 核对的。

> 配图待制作：咱们画的两组偏差序列对照图，实时跳的零线与松手跳的 170、230、290（对照：两组序列各自的松手时刻）

## 两种时机怎么选

咱们把两组数字并排读一遍，选择就清楚了。实时跳的零偏差买的是每一次落定都真跳，画面跟手的体验它有，代价是跳转次数等于拖动步数了，编解码一重就拖不动了。松手跳的偏差序列虽然涨，涨的只是预览，真正的跳转只付一次，VLC 这类播放器在拖动路上给的时间提示，写的正是松手跳的思路。预览便宜、跳转贵的话，选松手跳是准没错的，预览与跳转一样便宜的时候（字号滑杆那样的场合），实时跳的零偏差才值得买。

## 官方文档参考

- [Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html)：`sliderMoved`、`sliderReleased` 与 `tracking` 的说明，笔者核对的是 Qt 6 文档当前版本，行为另在 Qt 6.9.1 源码中确认。
