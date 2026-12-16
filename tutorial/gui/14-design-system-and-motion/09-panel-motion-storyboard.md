---
title: "面板展开的动效设计：用分镜画出用户视线的去向"
description: "咱们给 motion-demo 里的可展开面板做一段 QPropertyAnimation，用三帧分镜定下视线该去哪里，再把中间帧的几何打印出来核对。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 面板展开的动效设计：用分镜画出用户视线的去向

一段动效的好坏，您在成品里盯着看是判断不出来的，因为它一闪就过去了。咱们借一个笨办法，把展开的过程冻成了三帧，收起的那帧、半开的那帧和全开的那帧，画成分镜摆在一起看的话，视线的去向和每一帧里该出现的东西就都摊在了明面上。这一篇咱们在 `motion-demo` 工程里给可展开的 `panel_` 做一段 `QPropertyAnimation`。这个工程是本卷动效几篇合用的小试验台，咱们的窗口类叫 `MotionWindow`，里头住着面板 `panel_`、动画 `panel_animation_`、筛选相关的 `filter_edit_` 与 `list_`、说明用的 `result_label_`、进度条 `progress_bar_` 和一只计时用的 `busy_timer_`，按分镜核对中间帧的几何，您会得到一套画分镜和验证动效的做法。动画在 offscreen 环境里是看不到的，咱们的证据是动画中间帧的属性值和计时打印。

## 三帧分镜定了什么

分镜画的是三帧。收起的那一帧里，展开按钮在工具行的右端，面板占的高度是零。半开的那一帧里，面板从按钮所在的那一行底下显出了轮廓，长到大约一半的高度，它里面最重要的内容，您要能认得出形状。全开的那一帧是咱们的设计意图，面板到了目标高度，按钮的文字该换成收起，焦点该留在按钮原来的位置，这两项咱们不进帧表里核对，留给您在真实窗口里验。咱们画分镜时盯着的，是视线的去向，用户的眼睛从按钮出发，跟着面板生长的方向走，而不是被迫跳到别处去找东西。

> 配图待制作：咱们画的收起、半开、全开三帧分镜，标出展开按钮与面板生长边的位置（对照：没有分镜时凭感觉写的动画参数）

## 把分镜翻成 QPropertyAnimation

咱们动的是 `panel_` 的 `maximumHeight` 属性，让它从零长到了一百六十像素，时长咱们定为三百毫秒：

```cpp
panel_animation_ = new QPropertyAnimation(panel_, "maximumHeight", this);
panel_animation_->setDuration(300);
panel_animation_->setStartValue(0);
panel_animation_->setEndValue(160);
```

按 `QPropertyAnimation` 的文档，构造的时候不给时长，默认的时长是 250 毫秒（Qt 6 文档），咱们显式写了三百，为的是让半开的那一帧在人眼里停留得住。动 `maximumHeight` 有一个看得见的好处，宽度和横向的位置咱们全都不碰，它们是交给布局去管的，面板的生长是单方向的，跟分镜里画的生长边是一致的。`togglePanel()` 里咱们只改方向，收起跟展开共用的是同一段动画：

```cpp
void MotionWindow::togglePanel()
{
    if (panel_->maximumHeight() == 0)
        panel_animation_->setDirection(QAbstractAnimation::Forward);
    else
        panel_animation_->setDirection(QAbstractAnimation::Backward);
    panel_animation_->start();
}
```

另一个选项动的是 `sizePolicy`，可它不是一个能被属性动画直接插值的属性，您真选了它的话，得自己写变体属性的插值逻辑，成本就高出一截了。单方向生长的面板，动 `maximumHeight` 是划算的。

## 打印中间帧来核对分镜

动画跑了起来之后，咱们把每个中间帧的时间和 `maximumHeight` 都打印了出来。这些帧值是笔者在 Qt 6.12.0（Linux，offscreen）上跑出来的，数字随机器而异：

```text
[panel] t=16 ms, maximumHeight=8
[panel] t=80 ms, maximumHeight=42
[panel] t=160 ms, maximumHeight=85
[panel] t=240 ms, maximumHeight=128
[panel] t=304 ms, maximumHeight=160
```

咱们对着分镜来读，半开的那一帧落在了 160 毫秒附近，高度到了八十五像素上下，面板的轮廓已经能认出来了，这正对得上咱们在分镜里许下的承诺。数值从 8 涨到 42 再到 85 的走势是匀的，中间没有哪一段突然跳了一截。回程咱们也核了一遍，收起的帧表跟展开的是对称的，用户按了第二次按钮时，视线就原路返回了，没有新的落点。[第十三卷讲状态切换动画的那一篇](/gui/13-style-and-custom-widgets/07-state-change-animation)里给状态变化定过方向感，咱们这里的分镜是同一件事在展开动效上的应用。

## 分镜判据收拢成三条

这一套做完了，咱们的判据就收拢成了三条。每一帧的视线落点要画得出来，用户从按钮出发了之后，咱们不该让他被迫跳到别处去。中间帧里该认得出的东西，要在帧表对应的位置真的出现。回程要跟去程是对称的，眼睛就按原路回来了。动画做完您别只盯着成品看效果，咱们把三帧分镜摊开，再把帧表打印了出来对一遍，对不上的地方就是动效自己在讲故事。动画做到一半被反向操作的话，该从哪里接着走的问题，咱们在[反向续接的那一篇](/gui/13-style-and-custom-widgets/08-reverse-mid-animation)里单独看过一遍，两篇是放在一起读的，正好把一段动画的两头都顾到了。下一篇咱们留在同一次筛选里，比较三种反馈方式各自适合的场景。
