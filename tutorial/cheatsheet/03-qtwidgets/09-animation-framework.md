---
title: "QPropertyAnimation 速查"
description: "QPropertyAnimation 怎么创建、怎么设时长和起止值、怎么换缓动曲线、怎么用组做编排，笔者按用法逐个讲。"
classes:
  - QPropertyAnimation
  - QEasingCurve
  - QSequentialAnimationGroup
  - QParallelAnimationGroup
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPropertyAnimation 速查

QPropertyAnimation 让一个 QObject 的属性，在给定的毫秒数里从起始值走到结束值。笔者在本页按用法把创建、缓动曲线和组合编排讲一遍，它为什么这么表现、哪一步会出事，手册页里都写了的，本页您只看怎么用。

## 创建，指定目标和属性

您在构造函数里把目标对象和属性名一起传进去，把起止值和时长都设好了，调了 `start()` 它就动。目标删掉的话动画会自己停的，您不用手动停：

```cpp
#include <QPropertyAnimation>
#include <QAbstractAnimation>

auto *anim = new QPropertyAnimation(button, "pos");
anim->setDuration(800);                 // 毫秒，不设默认 250
anim->setEndValue(QPoint(500, 100));    // 起点不设，用属性当前值
anim->start(QAbstractAnimation::DeleteWhenStopped);
```

`DeleteWhenStopped` 让动画播完了自己删掉，一次性的动画您照传它就是了。属性名是字符串来的，名字写错或属性只读的话，启动的时候会往终端发警告，动画没效果您头一个去查终端。

## 缓动曲线：setEasingCurve

`setEasingCurve()` 换的是一行代码，动起来的节奏差很多。控件飞入、弹窗滑出用的就是 OutCubic 的开头快结尾慢，尺寸和颜色的过渡用 InOutQuad 的两头慢中间快，要活泼一点的话 OutBack 和 OutBounce 等着您：

```cpp
anim->setEasingCurve(QEasingCurve::OutCubic);
```

不设的话就是 Linear 匀速。几十种预设的效果图在 Qt 文档的 QEasingCurve 页面里，您对照着挑。

## 串行编排：QSequentialAnimationGroup 和 addPause

多个动画要按顺序播的话，咱们把它们依序加进串行组，组一启动成员就依次上了。两个动画之间要歇一歇的，`addPause()` 帮您垫一段毫秒数：

```cpp
#include <QSequentialAnimationGroup>

auto *group = new QSequentialAnimationGroup(this);
group->addAnimation(slideIn);
group->addPause(150);
group->addAnimation(recolor);
group->start(QAbstractAnimation::DeleteWhenStopped);
```

`start()`、`pause()`、`stop()` 都是您对组调的，组里的子动画您不用手动管。写了 `setLoopCount(2)` 的话整组就播两遍。

## 并行编排：QParallelAnimationGroup

几个动画要同时跑的话，您把它们加进并行组，调了 `start()` 成员一起出发。串行组里塞并行组也是可以的，前后的顺序和同时的动作就都排出来了：

```cpp
#include <QParallelAnimationGroup>

auto *group = new QParallelAnimationGroup(this);
group->addAnimation(slide);
group->addAnimation(fadeIn);
group->start(QAbstractAnimation::DeleteWhenStopped);
```

## 自定义属性：WRITE 里记得 update

动画写属性走的是 WRITE 函数，自定义属性的 WRITE 里您要自己调 `update()`，不然的话值在变、画面是不动的。您的类声明里配齐了 Q_PROPERTY，动画就能驱动它的：

```cpp
Q_PROPERTY(QColor backgroundColor READ backgroundColor
           WRITE setBackgroundColor NOTIFY backgroundColorChanged)
```

## 另见

- [手册：QPropertyAnimation](/beginner/03-qtwidgets/09-animation-framework)，默认时长和起点、属性名写错的警告、目标销毁的行为。
- [文档：QPropertyAnimation（Qt 6）](https://doc.qt.io/qt-6/qpropertyanimation.html)，[QEasingCurve](https://doc.qt.io/qt-6/qeasingcurve.html)，[QSequentialAnimationGroup](https://doc.qt.io/qt-6/qsequentialanimationgroup.html)。
