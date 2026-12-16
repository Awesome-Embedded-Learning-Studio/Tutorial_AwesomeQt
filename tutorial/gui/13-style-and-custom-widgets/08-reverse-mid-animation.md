---
title: "动画还没结束就反向操作，从哪个位置继续"
description: "咱们在动画过半时调 setDirection(Backward)、stop() 和 pause()，把三段实验的帧值打印出来，看清反向续接与从头重放的差别。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 动画还没结束就反向操作，从哪个位置继续

用户的手总是比动画快的。咱们的滑柄动画走了一半，他又点了一次别的开关，程序的合理反应是让动画从当前的位置接着走。从头再来一遍的话，用户就白等了。上一篇咱们把 `QPropertyAnimation` 的帧打印当成了探针，这一篇咱们把探针伸向中断的现场。您接着 `widget-lab` 工程往下做，学完之后您能分清 `setDirection(Backward)`、`stop()` 加 `start()` 和 `pause()` 加 `resume()` 三条路的差别，还能拿帧值说出每条路是从哪里继续的。行为笔者按 Qt 6.9.1 的源码与 doc.qt.io 的 Qt 6 文档核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 反向就是换一个方向继续走

`QAbstractAnimation` 的 `direction` 属性决定时间往哪头走，`Forward` 是从 0 走向时长的，`Backward` 是反过来的。动画正在跑的时候调 `setDirection(Backward)`，时间轴就从当前位置往回退了，属性值也跟着往回走了。咱们的实验把 `lower` 从 0 动到 100，时长给的是 400 毫秒，缓动曲线用的是 Linear（`QPropertyAnimation` 不设曲线时的默认），过了 200 毫秒咱们就翻方向：

```cpp
QObject::connect(&anim, &QPropertyAnimation::valueChanged,
                 [&anim, &flipped](const QVariant& v) {
    if (!flipped && anim.currentTime() >= 200) {
        flipped = true;
        anim.setDirection(QAbstractAnimation::Backward);
    }
});
```

```text
[1] Forward, flip to Backward past halfway
  frame  t= 16 ms  lower=  4
  frame  t=112 ms  lower= 28
  >>> setDirection(Backward) at t=208 ms, lower=52
  frame  t=208 ms  lower= 52
  frame  t=112 ms  lower= 28
  frame  t= 15 ms  lower=  3
  frame  t=  0 ms  lower=  0
  finished at t=0 ms, lower=0
```

帧表替咱们把话说全了。翻方向的瞬间 `lower` 是 52，随后帧里的时间戳从 208 一路倒退到了 0，属性值也从 52 沿原路退回了 0，退到头的时候动画自己停了，`finished()` 也发了。中间帧是没有跳变的，52 之后是 28 的位置，再之后就是 3 了，反向走的是来时的曲线，缓动的形状也跟着方向翻转了。咱们做撤回类的动效走这样的路子就够了，手感和正向是对称的。

## stop 之后 start，进度归零

`stop()` 的行为咱们容易想错。文档在 `QAbstractAnimation` 的页面上写了两句话，一句说的是动画停下来的时候当前时间不变，另一句说的是动画一旦启动，当前时间总是要重置的。咱们在 208 毫秒处停掉，再原样地 `start()`，帧表是这样的：

```text
[2] stop() past halfway, then start() again
  frame  t= 16 ms  lower=  4
  frame  t=112 ms  lower= 28
  >>> stop() at t=208 ms, lower=52
  state=0, currentTime=208, lower=52
  frame  t=  0 ms  lower=  0
  >>> start() again, currentTime=0
  frame  t=  16 ms  lower=  4
  frame  t= 112 ms  lower= 28
  frame  t= 208 ms  lower= 52
  frame  t= 304 ms  lower= 76
  frame  t= 400 ms  lower=100
  finished at t=400 ms, lower=100
```

停在 208 毫秒的时候，`currentTime` 确实还留在 208 的位置上，`lower` 也停在了 52，打印里的 `state=0` 就是 `QAbstractAnimation::Stopped` 的枚举值，文档说的“停而不清零”对上了。可是咱们把 `start()` 一调之后，当前时间就立刻归零了，动画从 `lower` 为 4 的帧重新爬起，把走过的路原样又走了一遍。源码笔者也在 Qt 6.9.1 里核对过，`QAbstractAnimationPrivate::setState` 在从 Stopped 进入 Running 的时候把当前时间重置为 0（`src/corelib/animation/qabstractanimation.cpp` 约第 904 行起的函数体内），重置的实现就住在这里。所以 stop 加 start 的组合其实是推倒重来的意思，拿它做中断续接的话，用户的等待时间就白扔了。

## 暂停与续接，进度在原地

想让动画从停下的地方继续的话，文档指的路是 `pause()` 加 `resume()`，咱们照着跑了一遍：

```text
[3] pause() past halfway, then resume()
  frame  t= 16 ms  lower=  4
  frame  t=112 ms  lower= 28
  >>> pause() at t=208 ms, lower=52
  >>> resume(), continue from the same point
  frame  t= 304 ms  lower= 76
  frame  t= 400 ms  lower=100
  finished at t=400 ms, lower=100
```

暂停的时候进度停在 208 毫秒，恢复之后下一帧就出现在 304 毫秒了，中间那段帧是一步都没重走的。三段实验摆在了一起，选择咱们就不用犹豫了：反向续接的时候用 `setDirection(Backward)`，原地暂停的时候用 `pause()` 加 `resume()`，推倒重来的时候才轮到 `stop()` 加 `start()`。

写窗口逻辑的时候还有一处顺手的接口值得提一句，`setPaused(bool)` 是 pause 与 resume 的合并写口，状态机的行为与分开调用完全一致，文档把它列为便捷的合并槽。咱们的三段实验里都没有用到循环，`loopCount` 与反向也有自己的互动，多圈的动画在反向的时候会整圈整圈地退，您做循环播放类动效的话，拿单圈把本篇的实验复现一遍，之后再去核循环的边界。

还有一个低层的旋钮值得带一笔，`setCurrentTime()` 能把时间轴直接拨到任意的地方，文档把它列为属性 `currentTime` 的写入口。停在 Paused 状态的时候拨它，相当于咱们手动拖了进度条，想核的话可以照着帧探针的写法自己验一遍。方向翻回来之后还想往前走的话，把方向再翻回 `Forward` 就可以了，时间轴会从当前的位置继续往前爬，走的还是同一套机制。

## 参考与延伸

- [Qt 文档 · QAbstractAnimation](https://doc.qt.io/qt-6/QAbstractAnimation.html)：状态机的三条说明，启动即重置当前时间、暂停保留进度、停止不可续跑，本篇的三段实验都对着它核对。
- [Qt 文档 · QPropertyAnimation](https://doc.qt.io/qt-6/QPropertyAnimation.html)：属性动画本体，上一页已经引用过它的默认时长与起始值行为。
