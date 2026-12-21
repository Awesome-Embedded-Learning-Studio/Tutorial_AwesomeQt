---
title: "QProgressBar：忙动画、静默回卷和节流"
description: "主线程忙的时候条为什么不走，setRange(0, 0) 的忙动画由谁在推，reset 为什么不发声，setValue 高频喂值时谁在替您省帧。行为对照 Qt 6.9.1 源码。"
classes:
  - QProgressBar
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QProgressBar：忙动画、静默回卷和节流

QProgressBar 是显示任务进度的一根横条，您给它设一个范围，一路把值喂了上去，它就把完成的部分涂了出来。要一个带取消按钮的完整进度对话框，您用 QProgressDialog，它里面装的也是这个类。

创建它您要给的是一个范围和一个初始值：

```cpp
#include <QProgressBar>

auto *bar = new QProgressBar(this);
bar->setRange(0, 100);
bar->setValue(0);
connect(worker, &Worker::progressChanged,
        bar, &QProgressBar::setValue);
```

它自己几乎不画任何的东西，凹槽、色块、文字都交给了样式去画，所以这个类值得讲的地方不在用法，在几处和直觉对不上的行为。笔者把它们顺着走了一遍。

## 主线程里循环喂值，条为什么不走

您把耗时操作写在了主线程的循环里，循环里每一圈都调了 `setValue(i)`，跑起来的时候条一动也不动，窗口也点不动了。条走的每一步都要主线程腾出手来，您把主线程占着，队列里的更新事件就一圈也排不上。

有的代码用 `QApplication::processEvents()` 在循环里硬开一条口子，好让事件处理插了进来。条确实动了，但是口子里混进来的事件什么都有，用户的取消点击也混在里头，函数会从您料不到的地方重进去，状态就乱了。这样的走法是能过得去的，不过笔者不推荐您把它当办法用。

正路是您把耗时操作挪到工作线程，把进度用信号送了回来。发送者在别的线程，这样的连接自动落成队列方式（队列连接把调用打包成事件，投给接收者所在的线程去执行），跑槽函数的是主线程，闲下来的事件循环从队列里一件一件地取来执行：

```cpp
// Worker 在工作线程里跑，逐段发信号
void Worker::doWork() {
    for (int i = 0; i <= total; ++i) {
        doOnePiece();
        emit progressChanged(i);
    }
}

// 主线程只做连接，条自己收值
connect(worker, &Worker::progressChanged,
        bar, &QProgressBar::setValue);
```

连接的写法与线程归属的细节，您在手册的 [信号与槽](/beginner/01-qtbase/02-signal-slot) 一页里能读到更多。

## setRange(0, 0) 的忙动画，由谁在推

任务的总工作量算不出来，您给不出百分比，`setRange(0, 0)` 就是为这个准备的，条会改成一段来回滚的动画。动画是谁在推的，您要看的其实是样式，而且 QProgressBar 自己一个定时器都没有，它的私有类里您找不到任何计时的东西。

Fusion 样式是自驱的。画忙条的时候，样式会检查控件上挂没挂它的动画对象，没有的话就起一个 `QProgressStyleAnimation`（`qfusionstyle.cpp:1257–1264`）。动画对象按自己的帧间隔计时，到了点就给控件发一个刷新事件，控件收下了就重画。任务算出了进度，条回到普通的状态时，样式反手把挂着的动画对象撤下来（`qfusionstyle.cpp:1250`）。咱们把这套对象当成样式私有的东西就好，您的代码碰不到它。

通用样式 QCommonStyle 的基础实现是另一个世界。忙条的横向位置是拿进度值对两倍宽度取模算出来的，越过一半的宽度就折返，画的是一根来回扫的高亮线（`qcommonstyle.cpp:1565–1572`）。位置认的是值，与时钟却是没有关系的，您不喂值，线也就停在了原地。您在自绘样式下看到忙动画死住，根因是这段只认值、不读时钟的画法。

想喂活通用样式下的忙条，办法是您拿外部的定时器不断加值。`setValue` 的早退条件对忙态留了门，值没变或者越了界都直接返回（`qprogressbar.cpp:285–288`），可是最小值与最大值同为 0 的时候，越界的检查就被短路了，您一路加到多大都收得下。忙态下的 `text()` 返回空串（`qprogressbar.cpp:432`），加的值只会变成动画的相位，百分比显示是不会出来的。

## reset 悄悄回卷，valueChanged 不发

`reset()` 把值退回了起点再重画（`qprogressbar.cpp:228–233`）。整段函数里您找不到 `emit`，`valueChanged` 是一次也不发的，无障碍的更新也没有。

用 `valueChanged` 驱动的联动界面，在 reset 的时候就全部不跟了。您拿一个标签接着信号显示数值，条 reset 回了零，标签却还停在原来的旧值上，这样的静默容易漏，排查的时候您留个心。回卷的值落在范围之外，`text()` 对值小于最小值的情况一律返回空串（`qprogressbar.cpp:432–433`），所以 reset 之后条上是空白，0% 是出不来的。

刚构造出来的条也在这个空白态里。初始的值是负 1（`qprogressbar.cpp:48`），落在了最小值 0 的下面，您 new 出来的条默认不显示 0%，文字是空的。想让界面开屏就摆出 0% 的话，您要自己补一句 `setValue(minimum())`。

## setValue 高频喂值时，谁在替您省帧

您高频喂值的时候，条并不是每一拍都重画的。`setValue` 收下了值、发出了 `valueChanged`（`qprogressbar.cpp:290`）之后，重画与否交给了 `repaintRequired()` 来裁决（`qprogressbar.cpp:297–298`），判据是这样的：值和上一次画过的相同，就直接否掉了。到达了端点，该画的。格式带了 `%v` 而且文字可见的，也是必画的。格式里只带 `%p` 的话，百分比变了至少一个点才画。都不沾的时候，拿值差换算成凹槽上的像素，超过了一像素才画（`qprogressbar.cpp:106–142`）。

样式表把文字隐藏了、格式又只写百分比的时候，1% 以内的抖动全被滤掉，您高频喂值条上也不会闪。想让每个值都落上画笔的场景是极少的，这样的节流是替您省帧的，您不用绕它。

## setRange 传反了，范围塌成单步

您把 `setRange(100, 0)` 写反了，程序不会有任何的警告。`setRange` 内部拿两者里大的那个当新的最大值（`qprogressbar.cpp:325`），最小值写的是 100，最大值也被抬到了 100，范围塌成了单步，条能跳的只有起点和终点。

范围的两端相等而且不是双零的时候，`text()` 算出的总步数是 0，它就把百分比直接写成了 100，好避开后面的除零（`qprogressbar.cpp:444–450`）。所以范围塌了的条会一直显示 100%。范围写反是没有警告的，您要在代码里自查参数的顺序。

当前值落在新范围之外的时候，`setRange` 就顺手把 reset 触发了（`qprogressbar.cpp:327–329`），判定给回卷值留了一个位置的余量，不至于范围改一次就被重置了一回。您设负方向的范围也是完全合法的，`setRange(-100, -50)` 是照常工作的。

## 垂直条的 textDirection，一个没人读的开关

您把条转成了垂直的，想让文字竖着排的话，文档里有一个叫 `textDirection` 的属性，设了却看不出效果。它确实被装进了绘制选项的 `bottomToTop` 字段（`qprogressbar.cpp:105`），可是往后就没有下文了，现役的样式里没有任何代码读它。

通用样式见到垂直条就直接跳过了文字，只画凹槽和色块的部分（`qcommonstyle.cpp:1515–1518`）。Fusion 倒是把文字画了出来，画法和水平条共用的是同一段，里面没有任何的旋转变换（`qfusionstyle.cpp:1285–1329`）。旋转竖排的说法出自枚举的文档注释，注释里列出的几种样式是 Qt4 时代的旧物。您想让垂直条带数值，外置一个 QLabel 接 `valueChanged` 是最稳的。

垂直条还有一处窄是结构性的。尺寸提示的高度按字体高加 8 算，转成了垂直就整体转置，条的默认宽就是字体高加 8（`qprogressbar.cpp:388–399`），横排竖排的文字都塞不下。要看清楚的话，您得自己 `setFixedWidth()`。

## 跑一跑配套的工程

入门示例给您的是一个窗口，上面摆了三种条和一组按钮，整条路径笔者都验证过，构建和运行是通的：

```bash
cmake -S src/examples/beginner/03-qtwidgets/35-qprogressbar-beginner -B build/qprogressbar-beginner
cmake --build build/qprogressbar-beginner
./build/qprogressbar-beginner/35-qprogressbar-beginner
```

这是一个图形界面的程序，终端里没有输出给您，您看到的是窗口。第一组给的是两条普通条，格式分别写的是百分比和“已处理几个”，您点了“开始处理”，工作线程就逐个喂了值，两条一起涨了起来，下面的小标签跟着变。第二组给的是忙动画条，任务运行的时候才露出来，来回滚的那段动画就是上一节说的样式自驱。左下的按钮您一按，工作线程收到了取消的标志，状态框里会写出停在了第几步。任务结束以后忙条收了回去，您可以再点一轮。

## 另见

- [速查：QProgressBar](/cheatsheet/03-qtwidgets/35-qprogressbar)，范围、格式占位符和常用函数的速查卡。
- [手册：QProgressDialog：进度对话框](/beginner/03-qtwidgets/67-qprogressdialog)，带取消按钮的成品进度对话框。
- [手册：信号与槽：连接的写法、线程和寿命](/beginner/01-qtbase/02-signal-slot)，跨线程的队列连接是怎么落的。
- [教程：进度能不能算出来：QProgressBar、QProgressDialog 和等待反馈](/gui/16-interruptible-long-tasks/03-progress-and-wait-feedback)，等待反馈在界面上的设计取舍。
- [文档：QProgressBar（Qt 6）](https://doc.qt.io/qt-6/qprogressbar.html)
