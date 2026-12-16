---
title: "测量首次可操作时间，再决定是否需要 QSplashScreen 启动画面"
description: "咱们从 main 的第一行起一只表，把 QApplication、装载和第一次 show 的时刻都打印出来，装了两次不同分量的载荷，启动画面值不值得做就有依据了。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 测量首次可操作时间，再决定是否需要 QSplashScreen 启动画面

启动画面值不值得做的争议，笔者见过太多凭感觉拍的板：有人觉得加一个画面显得专业，也有人觉得它纯属多此一举的摆设，两边都拿不出像样的数字。拍板的事咱们换成测量来办，从 main 的第一行起一只表，QApplication 就绪的时刻、装载完成的时刻、构造完成的时刻，还有第一次 show 的时刻，咱们都打印出来。咱们再把装载的分量调大一次，两组数字咱们对照下来，QSplashScreen 该不该上场就有依据了。您带着手头的 reader-window 工程就够了。您读完之后，自己的程序从启动到窗口可见要多久、时间花在了哪一段，就都能亲手量出来了。

## 一只钟，四个时刻

QElapsedTimer 是咱们量启动用的表，它在 main 的第一行就起跳，后面的每个关口都报一次时刻：

```cpp
int main(int argc, char* argv[])
{
    QElapsedTimer clock;          // 第一行就起表
    clock.start();
    QApplication app(argc, argv);
    qDebug("t=%lld ms, QApplication 就绪", clock.elapsed());
    // 示例里的装载工作：本机用 400 毫秒代表一次装载体积。
    QElapsedTimer load;
    load.start();
    while (load.elapsed() < 400) {
        // 模拟装载文档和资源，真正的程序在这里读文件、建索引。
    }
    qDebug("t=%lld ms, 装载完成", clock.elapsed());
    ReaderWindow window(&clock);
    qDebug("t=%lld ms, ReaderWindow 构造完成", clock.elapsed());
    window.show();
    QTimer::singleShot(200, &window, &QWidget::close);
    return app.exec();
}
```

窗口的那一头，咱们把 showEvent 覆写了一下，第一次可见的时刻由它自己来报告：

```cpp
void ReaderWindow::showEvent(QShowEvent* event)
{
    QMainWindow::showEvent(event);
    if (!first_show_reported_) {
        first_show_reported_ = true;
        qDebug("t=%lld ms, 第一次 showEvent，窗口可见", clock_->elapsed());
    }
}
```

您注意咱们传给窗口的是同一只钟的指针，main 和窗口报的时刻才有共同的原点，各起各的表是量启动时最常见的错。

## 两组数字对下来

咱们在 Qt 6.12.0（Linux，offscreen 平台插件）上编译运行了两次，装载的分量一次是 400 毫秒，另一次咱们放到了 1500 毫秒。第一组是这样的：

```text
t=1 ms, QApplication 就绪
t=401 ms, 装载完成
t=411 ms, ReaderWindow 构造完成
This plugin does not support propagateSizeHints()
t=411 ms, 第一次 showEvent，窗口可见
```

咱们看第二组，它只把装载的时间放大了：

```text
t=1 ms, QApplication 就绪
t=1501 ms, 装载完成
t=1511 ms, ReaderWindow 构造完成
This plugin does not support propagateSizeHints()
t=1511 ms, 第一次 showEvent，窗口可见
```

中间那行 propagateSizeHints 的提示是 offscreen 平台插件自己打的，您在桌面上跑没有这一行。示例里的装载用的是忙等的空转，那是笔者为了让时长可见又稳定而设的，您量自己的程序时，把那一段换成真实的装载就行，咱们的量法一个字都不用改。还有一处口径咱们得分清，第一次 show 报的是窗口可见的时刻，首次可操作还得看事件循环接手之后的情况，您的输入能不能被响应，示例里 exec 紧跟着 show 就跑起来了，两个时刻几乎是在重合的，您的程序要是 show 之后还在装载，可操作的时刻就得再往后量。两组数字的形状是一样的：QApplication 就绪只花了 1 毫秒，窗口的构造用了 10 毫秒上下，时间的分量几乎全压在装载那一段。这也告诉咱们该优化哪儿，启动慢的程序，时间多半花在了 main 里那段读文件、建索引的装载上，窗口本身的构造通常快得很。

## 什么量级才值得上启动画面

数字拿到了，判断就有尺子了。用户等待的耐心，咱们沿用第十四卷[《用户连续输入时，怎样区分操作响应慢和过渡动画长》](/gui/14-design-system-and-motion/12-slow-response-or-long-transition)里已经讲过的三档：0.1 秒、1 秒和 10 秒，出处是 Jakob Nielsen 的 Response Time Limits 一文，链接放在了文末。照它的口径，第一组的 411 毫秒落在了第二档里，用户能感觉到自己是在等的，但思路没有断掉的时候，这时的启动画面反而多出一道闪烁。第二组的 1511 毫秒过了 1 秒，用户的思路跟丢了一次，这时一张画着进度的启动画面才替得上忙，它告诉用户程序活着、装载走到哪儿了。

您真要上 QSplashScreen，用法是文档写明的那一套，咱们把它照下来。咱们要让启动画面在主窗口之前 show，装载的每一步都用 showMessage 报一句，报完就调 processEvents 让画面真的刷出来，主窗口 show 了之后用 finish 收尾：

```cpp
QSplashScreen splash(QPixmap(":/splash.png"));
splash.show();
app.processEvents();
splash.showMessage(QStringLiteral("正在装载文档"));
app.processEvents();
// 装载工作
ReaderWindow window(&clock);
window.show();
splash.finish(&window);
```

真要贴图的话，启动画面的图是设计给的素材，不带图的 QSplashScreen 也能直接构造，示例为了少带一个资源文件就没有贴图。笔者把判断的标准收成了两条。装载加首次可见在 1 秒以内的，咱们不加启动画面，把时间花在缩小装载的工夫上。过了 1 秒、且装载有分步可报的，咱们才加上它，画面上报的是真实的进度。空有图片没有进度的启动画面，跟咱们在[进度动画没能如实表达工作量](/gui/14-design-system-and-motion/11-progress-animation-honesty)里见过的毛病是同一种，用户盯着一张静止的图，心里比没有画面的时候更没底。

数字是笔者机器上的，您机器的分量会不一样，重要的是量法本身：一只表从 main 的第一行走到第一次 show，中间的每个关口都报一次时刻。哪儿慢了咱们就修哪儿，修完了再量一遍，启动的每一毫秒就都有去处了。

## 官方文档参考

- [Qt 文档 · QSplashScreen](https://doc.qt.io/qt-6/qsplashscreen.html)：show、showMessage、processEvents 与 finish 的推荐用法，笔者打开核对的是 Qt 6 文档当前版本。
- [Response Time Limits · Nielsen Norman Group](https://www.nngroup.com/articles/response-times-3-important-limits/)：Jakob Nielsen 的 0.1 秒、1 秒、10 秒三档，本篇划档位的尺子。
