---
title: "让状态切换有方向感：属性动画、时长与缓动曲线"
description: "咱们用 QPropertyAnimation 驱动 RangeSlider 的 lower 属性，把五条缓动曲线的进度打印成数字对比，再用动画的中间帧核对值随时间的真实走向。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 让状态切换有方向感：属性动画、时长与缓动曲线

状态切换要是有中间帧的话，用户的眼睛就跟得上发生了什么。上一页咱们把 `RangeSlider` 的两柄交互补齐了，现在让凹槽上的选中段动起来。您已经做完了上一篇的 `widget-lab` 工程，也给控件写过带通知的属性（第二卷的[自定义一个带通知的属性](/gui/02-object-collaboration/05-property-with-notification)垫过底子）。咱们把这一篇走完，您就能用 `QPropertyAnimation` 驱动 `lower` 和 `upper`，能按界面的距离挑出时长和缓动曲线，还能把动画的中间帧打印出来逐帧核对。Qt 的行为笔者按 6.9.1 的源码与 doc.qt.io 的 Qt 6 文档核对，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译运行过。

## 属性动画认的是可写的属性

`QPropertyAnimation` 干的事就一件：在一段时间里反复调用目标对象的属性写入口。咱们在第二卷给 `lower` 和 `upper` 配了 `Q_PROPERTY` 与 `setLower()`、`setUpper()` 这样的写入口，动画的路在这时候就已经铺好了：

```cpp
QPropertyAnimation anim(slider, "lower");
anim.setDuration(600);
anim.setStartValue(0);
anim.setEndValue(100);
anim.setEasingCurve(QEasingCurve::OutQuad);
anim.start();
```

文档在 `QPropertyAnimation` 的页面上写了一句容易忽略的话：构造函数不指定起始值的时候，属性创建时的值就被当作起点，也就是动画启动那一刻的属性值。咱们的 `lower_` 默认是 25，忘了 `setStartValue()` 的话，动画就从 25 起步了，收尾还停在您给的目标值上，中间的行程短了一截。另一个现成的事实是默认时长，文档写的是 250 毫秒，您不给 `setDuration()` 就拿这个值。

写入口在 `setLower()` 里夹住了上柄的位置，这件事在动画里也是成立的。咱们把 `lower` 从 0 动到 100 而上柄还停在 75 的时候，动画的每一帧都把值夹回了 75，收尾读到的 `lower()` 是 75。动画并不知道约束的存在，约束是在写入口里生效的，夹值逻辑就该放在咱们的写入口里，到了动画那头就使不上力了。

## 缓动曲线拿数字看形状

曲线的观感没法在 offscreen 的环境里看，咱们就把 `QEasingCurve::valueForProgress()` 在十一个采样点上的返回值打印出来，形状从数字里也能读出来了：

```text
--- easing curves, progress at t = 0.0 .. 1.0 ---
Linear        0.00  0.10  0.20  0.30  0.40  0.50  0.60  0.70  0.80  0.90  1.00
InQuad        0.00  0.01  0.04  0.09  0.16  0.25  0.36  0.49  0.64  0.81  1.00
OutQuad       0.00  0.19  0.36  0.51  0.64  0.75  0.84  0.91  0.96  0.99  1.00
InOutCubic    0.00  0.00  0.03  0.11  0.26  0.50  0.74  0.89  0.97  1.00  1.00
OutBack       0.00  0.41  0.71  0.91  1.03  1.09  1.10  1.08  1.05  1.01  1.00
```

五行的读法咱们一句一句过。Linear 是匀速的，进度跟时间是一比一的。InQuad 是起步慢、收尾快的，动效离开屏幕的时候适合用它。OutQuad 是反过来的，前三成的时间就走过了半程，随后就放慢了，界面里的大多数“进入”动效用它就顺眼了。InOutCubic 是两头慢中间快的，行程长的时候用它不突兀。OutBack 越过了终点再回来，进度冲到了 1.10，文档在 `QEasingCurve` 的页面上写了这是 overshoot 的效果，默认的 overshoot 值 1.70158 大约冲过百分之十。用滑柄的场合笔者劝您对 OutBack 慎重，值冲过了头再回来，连着的数值显示就跟着回跳，看起来像出了错。

## 时长怎么定

时长没有 Qt 替您定的答案。笔者想给您一个平台设计规范的档位作参照，翻的时候发现这类页面的内容加载不出来，核对不了就不敢转述成“某规范说多少毫秒”，这一段咱们就换成能核对的东西来定。

能核对的头一样是文档给的默认值 250 毫秒，它说明 Qt 自己把常见过渡收在了几百毫秒的量级上。第二样是咱们的实验：`widget-lab` 的动画时长就在 `setDuration()` 一行上，您把 600 改成 150 和 300 各跑一遍，在真窗口里看凹槽的选中段走完的感觉，这个判断只有您自己的眼睛做得了，offscreen 的环境替不了。

第三样是无障碍的要求，这个有白纸黑字的出处。WCAG 2.3.3（Animation from Interactions）要求交互触发的非必要动效可以被关闭，说明里提到前庭障碍的用户会被不必要的运动引发眩晕和头痛，能利用操作系统或用户代理的减少动态效果偏好是最好的做法。WCAG 2.2.2 的 Pause、Stop、Hide 条款，要求自动开始、持续超过五秒、并且与其他内容并列呈现的移动内容，提供暂停或停止的机制。咱们这样的属性过渡由用户的操作触发、几百毫秒就结束，不落在两条要求的射程里，可进度条和循环动画就躲不开了，做那类动效的时候，请把上面说的两条翻出来对一对。第七卷的[大字号与关动画](/gui/07-input-and-accessibility/12-large-fonts-no-animation-cues)也讲过系统减少动态效果偏好对界面的影响，规范出处与第七卷的实践说的是同一件事：动效要能给用户关掉的出口。

## 中间帧打印出来核对

曲线的形状是静态的，真正的动画里值怎么走，咱们接住 `valueChanged` 信号按时间桶打印帧：

```cpp
QObject::connect(&anim, &QPropertyAnimation::valueChanged,
                 [&anim](const QVariant& v) {
    const int ms = anim.currentTime();
    if (ms % 100 >= 17)   // 帧率约 60 fps，只留每个 100 ms 桶里的头一帧
        return;
    std::printf("  t=%3d ms  lower=%3d\n", ms, v.toInt());
});
```

```text
--- real frames, lower 0 -> 100 in 600 ms ---
  Linear   t= 16 ms  lower=  2
  Linear   t=112 ms  lower= 18
  Linear   t=208 ms  lower= 34
  Linear   t=304 ms  lower= 50
  Linear   t=401 ms  lower= 66
  Linear   t=512 ms  lower= 85
  Linear   t=600 ms  lower=100
  OutQuad  t= 16 ms  lower=  5
  OutQuad  t=112 ms  lower= 33
  OutQuad  t=208 ms  lower= 57
  OutQuad  t=304 ms  lower= 75
  OutQuad  t=400 ms  lower= 88
  OutQuad  t=600 ms  lower=100
```

咱们把这段输出记下来的时候要注意，帧率与帧的分布随机器而异，由事件循环的节奏决定，桶里的帧间隔会变。

两段帧的对比与曲线表是能对上的。Linear 每 100 毫秒稳稳地走 16 上下，OutQuad 在头 100 毫秒就走了 33，后半段的每 100 毫秒只挪十几，衰减的节奏和曲线表里 0.19、0.17、0.15 的间隔逐档收窄的样子是一致的。您改曲线或者时长之后重跑一遍打印，数值的走向对不对，咱们一眼就能查出来，这样的打印就是动画的探针。

动画播到一半用户反悔了，该从哪儿接着走？`setDirection()` 与 `stop()` 给的答案并不一样，下一篇咱们把中断与反向的几帧值也打印出来对质。

## 参考与延伸

- [Qt 文档 · QPropertyAnimation](https://doc.qt.io/qt-6/QPropertyAnimation.html)：属性动画的目标与默认时长，起始值的回退行为也在页面上。
- [Qt 文档 · QEasingCurve](https://doc.qt.io/qt-6/QEasingCurve.html)：曲线类型总表、`valueForProgress()` 与 overshoot 的说明。
- [WCAG 2.2 · 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)：交互触发的非必要动效应可关闭，减少动态效果偏好的出处。
- [WCAG 2.2 · 2.2.2 Pause, Stop, Hide](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)：自动移动内容的暂停与停止机制要求。
