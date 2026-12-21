---
title: "QTimer 速查"
description: "QTimer 怎么创建启动、怎么只触发一次、怎么查询状态和改精度，加上量时间差的 QElapsedTimer，笔者按用法逐个讲。"
classes:
  - QTimer
  - QElapsedTimer
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTimer 速查

QTimer 是到点发 `timeout` 信号的定时器，您把要办的事连在信号上，它就按间隔替您办。笔者在本页按用法把它的 API 讲一遍，头一段讲的是创建和启动，往后是单次触发的用法、状态查询、精度，最后还有量时间差的 QElapsedTimer。它的表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么用。

## 创建和启动

创建的时候把父对象一起传进去，定时器就归父对象管了，您不用操心它的释放。设好了间隔、连上了信号、再启动，三步就转起来了：

```cpp
#include <QTimer>

auto *timer = new QTimer(this);
timer->setInterval(1000);   // 间隔，单位毫秒
connect(timer, &QTimer::timeout, this, &MainWindow::refresh);
timer->start();
```

`timer->start(1000)` 是设间隔加启动的合写，效果和您分两句写是一样的。要停的话您就调 `stop()`，再 `start()` 就是重头数的了。

## 只触发一次：setSingleShot 和 singleShot

延迟 3 秒关提示框的活、延迟加载资源的活，您要办只办一次的事就用单次模式：

```cpp
auto *timer = new QTimer(this);
timer->setSingleShot(true);   // 只触发一次
timer->start(3000);
```

更省事的是静态的 `QTimer::singleShot()`，您连对象都不用建，3 秒到了它自己调 Lambda，窗口已经销毁了的话回调也不来：

```cpp
QTimer::singleShot(3000, this, [this]() {
    qDebug() << "3 秒后执行，跑在 this 的线程里";
});
```

## 查询状态：isActive 和 remainingTime

您想知道定时器跑没跑、还差多久触发，读它给的两个属性：

```cpp
if (timer->isActive()) {
    qDebug() << "还剩" << timer->remainingTime() << "毫秒";
}
```

您读到 -1 的时候定时器是停着的，读到 0 的时候它已经到期了但还没发出来。

## 精度：setTimerType

默认的 CoarseTimer 省电但会把间隔凑整，您要准的时候就改成 PreciseTimer：

```cpp
timer->setTimerType(Qt::PreciseTimer);
```

| 类型 | 适合的场合 | 表现 |
| --- | --- | --- |
| `Qt::PreciseTimer` | 游戏循环、音频缓冲 | 精度 1 毫秒，不早触发 |
| `Qt::CoarseTimer`（默认） | 界面刷新、后台任务 | 误差最多间隔的二十分之一，可能早醒一点 |
| `Qt::VeryCoarseTimer` | 低频的整秒级检查 | 间隔按整秒算 |

## 量时间差：QElapsedTimer

测一段活干了多久，您别用 QTimer，用 QElapsedTimer 来量就对了，它拿的是系统的单调钟：

```cpp
#include <QElapsedTimer>

QElapsedTimer wall;
wall.start();
decodeFrames();
qDebug() << "解码耗时" << wall.elapsed() << "毫秒";
```

`hasExpired(1000)` 帮您判超时，`restart()` 返回上一次的读数再归零，您要测两次的触发之间隔了多久，就在 `timeout` 的槽里调它。

## 另见

- [手册：QTimer](/beginner/01-qtbase/11-timer)，运行中改间隔意味着什么、静态 singleShot 背后的对象、CoarseTimer 的凑整和跨线程的限制。
- [文档：QTimer（Qt 6）](https://doc.qt.io/qt-6/qtimer.html)，[QElapsedTimer](https://doc.qt.io/qt-6/qelapsedtimer.html)。
