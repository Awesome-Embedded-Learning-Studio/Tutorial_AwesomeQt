---
title: "QPropertyAnimation：默认值、警告和组合编排"
description: "不设时长和起点动画也能跑的，默认值是多少，属性名写错为什么只在终端警告，目标对象播放中销毁了会怎样，串行组和并行组怎么排，缓动曲线怎么选。行为对照 Qt 6.9.1 源码。"
classes:
  - QPropertyAnimation
  - QEasingCurve
  - QSequentialAnimationGroup
  - QParallelAnimationGroup
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QPropertyAnimation：默认值、警告和组合编排

QPropertyAnimation 管的是属性动画：您指定一个 QObject 的属性，它在给定的毫秒数里从起始值走到结束值，每帧把算出来的中间值写回去。多个动画的编排交给 QSequentialAnimationGroup 和 QParallelAnimationGroup，顺序还是同时由您挑，加速减速的节奏交给 QEasingCurve，咱们在本页一起讲。

您给它指定目标和属性名，把起止值和时长都设好了，调了 `start()` 它就动起来了：

```cpp
auto *button = new QPushButton("滑动按钮", this);
button->setGeometry(20, 100, 120, 40);

auto *anim = new QPropertyAnimation(button, "geometry");
anim->setDuration(1500);
anim->setStartValue(QRect(20, 100, 120, 40));
anim->setEndValue(QRect(500, 100, 120, 40));
anim->start(QAbstractAnimation::DeleteWhenStopped);
```

## 时长、起点和缓动，不设也有默认

您只写了一句 `start()`，动画照样是跑得起来的，因为三个最要紧的配置都带着默认值。时长不设的时候默认是 250 毫秒（`qvariantanimation.cpp:152`），缓动不设的时候默认是 Linear 匀速（`qeasingcurve.h:40`），起点值更省事的，启动的那一刻它从属性的当前值补上（`qpropertyanimation.cpp:284–288`）。

起点自动补是个好用的行为：想让按钮从现在的地方滑到目标位置，您一句 `setStartValue` 都不用写：

```cpp
auto *anim = new QPropertyAnimation(button, "pos");
anim->setDuration(800);
anim->setEndValue(QPoint(500, 100));
anim->start(QAbstractAnimation::DeleteWhenStopped);
```

默认的搭配偶尔会出您没料到的效果。250 毫秒给按钮反馈是合适的，放到大幅度的移动上就显得急，用户还没看清就结束了。所以您打算让用户看清的过渡，时长您要自己设，默认值是不管的。

## 属性名写错，启动时才在终端报警告

QPropertyAnimation 的属性名是字符串，编译器帮不了您，名字写错的话要到运行时才暴露。您设了目标或者改了属性名的时候，它会去目标对象的元对象里查这个名字（`qpropertyanimation.cpp:64–75`），查不到对应的 Q_PROPERTY 就发一条警告，名字存在但属性不可写的话也发一条（`qpropertyanimation.cpp:84–89`）：

```text
QPropertyAnimation: you're trying to animate a non-existing property bgColor of your QObject
QPropertyAnimation: you're trying to animate the non-writable property geometry of your QObject
```

动画安静地没效果的时候，您头一个去翻终端，终端里的警告会直接告诉您是名字不对还是属性只读。想让自定义属性能被驱动的话，您的类声明里要有 Q_PROPERTY，READ 和 WRITE 都要给它备齐了，WRITE 函数里不写值的话动画就进不去。

## 播放到一半目标没了，动画自己停

目标对象在动画播放中被删掉的话，咱们不用 QPointer 也不用手动停。`setTargetObject` 的时候它把目标的 `destroyed` 信号接到了自己身上（`qpropertyanimation.cpp:179–180`），目标销毁的时候内部槽就把动画停掉、把目标指针清空（`qpropertyanimation_p.h:38–44`），停了的动画不会再往属性写值（`qpropertyanimation.cpp:96–97`）。所以播放中删目标是不会崩的，只是动画到那里就结束了。

反过来的限制您要记：动画跑着的时候不能换目标，它一检查到状态不是 Stopped 就拒绝并警告了（`qpropertyanimation.cpp:164–167`）。要换的话，等它停了再换。

## 串行组排顺序，并行组管同时

咱们想让三个色块依次飞入，最后一个到位之后大家一起变色，用的就是串行组加并行组的编排：串行组把动画按加入的顺序播，`addPause()` 帮您在中间垫一段停顿的（`qsequentialanimationgroup.h:26`），并行组让它的成员一起出发：

```cpp
auto *group = new QSequentialAnimationGroup(this);
auto *slide = new QPropertyAnimation(block, "pos");
slide->setDuration(600);
slide->setEndValue(QPoint(300, 100));
slide->setEasingCurve(QEasingCurve::OutCubic);
group->addAnimation(slide);
group->addPause(150);
auto *recolor = new QPropertyAnimation(block, "backgroundColor");
recolor->setDuration(800);
recolor->setStartValue(QColor(Qt::white));
recolor->setEndValue(QColor("#2980B9"));
group->addAnimation(recolor);
group->start(QAbstractAnimation::DeleteWhenStopped);
```

组自己也继承自 QAbstractAnimation 的，`start()`、`pause()`、`resume()`、`stop()` 都在它的头上（`qabstractanimation.h:85–89`），loopCount 属性管的是整组播几遍（`qabstractanimation.h:24`）。组里嵌组也是允许的，串行组里塞一个并行组的话，您就有 A 打头、B 和 C 同时跟上、D 收尾的编排。

动画对象本身也是一个 QObject 的实例，不给父对象的话也不设 `DeleteWhenStopped`，播完它就留在内存里了。`DeleteWhenStopped` 的做法是停止的那一刻调 `deleteLater()`（`qabstractanimation.cpp:977–978`），一次性的动画您照传它就是了，长期循环的场合咱们照入门示例的样子用常驻的动画对象。

## 缓动曲线给同一趟行程不同节奏

Linear 每帧走一样的距离，看起来是机器匀速平移的。现实中物体是加速起步、减速停下的，QEasingCurve 的几十种预设模拟的就是这样的节奏。挂 Out 字头的曲线开头快结尾慢，控件飞入、弹层滑出常用的就是 OutCubic。InQuad 挂 In 字头的慢起步，InOut 系的两头慢中间快，尺寸和颜色的过渡用它合适。OutBack 的结尾会略过目标再弹回来，OutBounce 就干脆是弹几下才停的，咱们用在活泼的界面里。

选曲线没有计算可做的，您拖几个换着看，哪个顺眼您就用哪个。预设都不合意的话还有两个口子：`addCubicBezierSegment()` 拼的是贝塞尔曲线（`qeasingcurve.h:66`），`setCustomType()` 直接传一个 `qreal (*)(qreal)` 的函数（`qeasingcurve.h:73`）。日常开发里预设基本就够用了，自定义的留着备查。

## 跑一跑配套的工程

配套的入门示例是一个 GUI 窗口，您启动后看到窗口里摆了三个色块，顶部的下拉框选缓动曲线，底部的三个按钮分别放串行位移动画、并行颜色动画和重置：

```bash
cmake -S src/examples/beginner/03-qtwidgets/09-animation-framework-beginner -B build/09-animation-framework-beginner
cmake --build build/09-animation-framework-beginner
./build/09-animation-framework-beginner/09-animation-framework-beginner
```

您把曲线切到 Linear 再点“播放动画”，三个色块是匀速滑入的，看着有点生硬的感觉。您切成 OutCubic 再点，同样的三个色块到站前明显减速了，观感就舒服多了。您点“颜色渐变”按钮的时候，色块同时从白色退到各自的底色，那是并行组的成员在同时跑。窗口底部的状态标签会跟着播到哪一步换文案。

## 另见

- [速查：QPropertyAnimation](/cheatsheet/03-qtwidgets/09-animation-framework)，创建、缓动曲线和组合编排的速查卡。
- [教程：让状态切换有方向感：属性动画、时长与缓动曲线](/gui/13-style-and-custom-widgets/07-state-change-animation)，动画怎么服务界面状态切换。
- [教程：动画还没结束就反向操作，从哪个位置继续](/gui/13-style-and-custom-widgets/08-reverse-mid-animation)，播到一半调头时的行为。
- [教程：同一次筛选的三种反馈：立即替换、淡入和位置过渡](/gui/14-design-system-and-motion/10-three-kinds-of-filter-feedback)，什么时候值得上动画。
- [文档：QPropertyAnimation（Qt 6）](https://doc.qt.io/qt-6/qpropertyanimation.html)，[QEasingCurve](https://doc.qt.io/qt-6/qeasingcurve.html)，[QSequentialAnimationGroup](https://doc.qt.io/qt-6/qsequentialanimationgroup.html)，[QParallelAnimationGroup](https://doc.qt.io/qt-6/qparallelanimationgroup.html)，[动画框架总览](https://doc.qt.io/qt-6/animation-overview.html)。
