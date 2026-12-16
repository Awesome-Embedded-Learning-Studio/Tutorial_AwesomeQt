---
title: "按下后移出按钮，用户还有没有机会放弃操作"
description: "您把按住的按钮拖出边界再松手，用日志放大 pressed、released、clicked 的每一步，看清 Qt 怎样给反悔留出退路。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 按下后移出按钮，用户还有没有机会放弃操作

第二卷第 3 篇[从鼠标按下到预览更新](/gui/02-object-collaboration/03-from-mouse-press-to-preview)咱们在增大按钮上做过按下和点击的对照，`clicked` 缺席的日志您应该还有印象。这一篇咱们往深处走，把按住不放、移出边界、再松手的每一步都放大看，看 Qt 在哪里给用户留着反悔的机会。读完了，您能说出按下之后指针走到哪里事件都还归按钮管，`down` 状态怎样随着进出来回翻您也能解释，“移出去松手不会触发动作”的道理您也能讲给队友听。行为核对咱们用的基线是 Qt 6.9.1 的源码，片段笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。

## 手上的实验，日志的放大镜

实验咱们还是从手上做起。咱们在窗口里放一个增大按钮，三个信号都接上了日志，然后您按住左键，把指针拖出按钮的边界，在外面松开了手。您手里的感觉是按钮的按下状态松掉了，日志里少了哪一声，笔者把自己那次的记录贴在下面：

```text
---- 手动操作：按住，移出，在外松开 ----
signal pressed
signal released
```

`pressed` 和 `released` 都响了一声，`clicked` 是没有响的，动作也就没有发生的。手上的实验给了咱们轮廓，可是中间指针什么时候出的界、按钮的状态哪一步翻的，日志都太粗了。咱们用合成的事件把每一步放大。

## 用合成事件放大每一步

咱们给按钮子类重写了三个鼠标处理函数，每一个进去的时候报一声位置，出来的时候报一声 `isDown()` 的值：

```cpp
void LogButton::mousePressEvent(QMouseEvent* event) override
{
    qDebug("mousePressEvent at %g,%g isDown(entering)=%d",
           event->position().x(), event->position().y(), int(isDown()));
    QPushButton::mousePressEvent(event);
    qDebug("  after: isDown=%d", int(isDown()));
}
```

`mouseMoveEvent` 和 `mouseReleaseEvent` 咱们照同样的样子写。事件的合成用的是 `QMouseEvent` 的构造，咱们再加上 `QApplication::sendEvent()` 把它直接送进了按钮，坐标挑的是按钮内外的两处：

```cpp
QMouseEvent* press = makeMouse(QEvent::MouseButtonPress, QPointF(60, 16), Qt::LeftButton);
QApplication::sendEvent(&button, press);
```

笔者跑了两组。A 组的操作是按住、移出、在外松开，B 组是按住了、移出、又移回来、在里面松开：

```text
---- A: press, move out, release outside ----
mousePressEvent at 60,16 isDown(entering)=0
signal pressed
  after: isDown=1
mouseMoveEvent at 200,100 isDown=1
signal released
  after: isDown=0
mouseReleaseEvent at 200,100 isDown=0
  after: isDown=0
---- B: press, move out, move back, release inside ----
mousePressEvent at 60,16 isDown(entering)=0
signal pressed
  after: isDown=1
mouseMoveEvent at 200,100 isDown=1
signal released
  after: isDown=0
mouseMoveEvent at 60,16 isDown=0
signal pressed
  after: isDown=1
mouseReleaseEvent at 60,16 isDown=1
signal released
signal clicked
  after: isDown=0
```

咱们看 A 组，移出去的那一步把 `down` 翻回了 0，`released` 就是在这里发出来的。在外面的松开只留下了一条 `mouseReleaseEvent`，一个信号都没有发的，按钮发现 `down` 已经是 0 了，就什么也不做了。B 组里指针移了回来，`down` 又翻回了 1，`pressed` 跟着再响了一声，里面的松开才换来了 `released` 加 `clicked`。两组咱们放在一起看的话，您会发现按钮对“这次点击算不算数”的判断，是全程跟着指针的进出在走的。

## 谁把移动事件继续送给按钮

A 组还有一个背景问题值得咱们问一问，指针都走到了 200,100 去了，按钮的 `mouseMoveEvent` 怎么还会被调到的呢。咱们到源码里找答案。答案是 Qt 的鼠标抓取。咱们在 Qt 6.9.1 的 `qapplication.cpp` 里能看到分派的实现，`pickMouseReceiver` 这个函数在选接收者的时候，只要按下发生时记下的那个控件还在按着的状态，后续的移动和松开就都改送给它，坐标也换算到它的坐标系里。咱们从此知道，按下那一刻 Qt 就悄悄地把鼠标的后续事件归了家，归到被按下的控件名下了，咱们合成的事件是不经过这一层的。

咱们要交代一句实验和真实的差别。真实用户的路径里，这一层抓取是 `QApplication` 替咱们做的，合成事件的路径里事件是咱们亲手送的，抓取这一层是参与不进来的。所以上面日志里按钮表现的是它自己的状态机，真实操作里还得加上分派的那一层，可是两层叠出来的结果和您手上的感觉是一致的。

## down 状态和它的边界

按钮内部的这个状态就是 `QAbstractButton` 的 `down` 属性，官方文档在 [`down` 属性的说明](https://doc.qt.io/qt-6/qabstractbutton.html)里写了一句要紧的，您用 `setDown()` 直接设置它的时候，`pressed` 和 `clicked` 都是发不出来的。所以 `down` 有两个来源，用户的手指翻动它的时候信号跟着走，代码直接设它的时候信号是安静的。咱们上面日志里看到的翻动全走的是前一来源，`qabstractbutton.cpp` 的 `mouseMoveEvent` 里就是那句 `setDown(!d->down)`，进出边界各翻一次的，翻出去的时候带着一声 `released`，翻回来的时候带着一声 `pressed`。

现在您能把[第二卷的实验](/gui/02-object-collaboration/03-from-mouse-press-to-preview)讲全了。把字号加大的动作接在 `clicked` 上，正是因为 `clicked` 只认按下和松开都发生在按钮里的情形，用户中途拖出去反悔的路径，永远到不了咱们的槽。Qt 在按下之后没有急着扣动扳机的，它一直等到松手的那一刻才看指针在哪里，这样的迟疑就是留给用户的退路。反悔的路径在咱们自己的代码里也要接得住，`clicked` 之外的信号，您想清楚再连。
