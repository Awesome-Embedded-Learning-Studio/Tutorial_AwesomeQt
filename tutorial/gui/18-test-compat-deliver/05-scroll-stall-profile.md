---
title: "追踪一次滚动停顿，分开测量读取、计算和绘制的耗时"
description: "咱们给中央文本视图装上一份大文本，把一次绘制的读取、计算、绘制三段各自计时，停顿在哪一段一测便知，改完再量一遍对照给您。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 追踪一次滚动停顿，分开测量读取、计算和绘制的耗时

滚动卡了一下，用户来向您报告，您打开代码看到的是一个庞大的 paintEvent，读文件的、算统计的、画文字的全挤在一处，光靠眼睛看不出时间去了哪儿。治它的办法是把一次绘制的开销分成三段来量，读取、计算、绘制各记各的耗时，咱们把它们打印出来，停顿在哪一段当场就现了形，改完之后咱们再量一遍，两份数字摆在一起就是改动的凭据。您带着手头的大文本阅读工程就够了，计时的工具还是咱们熟悉的 QElapsedTimer。您读完之后，界面上一卡一卡的现象都能拆出三段耗时，优化的方向从猜测变成测量。本篇的示例工程是笔者专门搭的，故障的场景是示例，三段计时是笔者在 Qt 6.12.0（Linux，offscreen 平台插件）上真实量出来的。

## 一份撑得起停顿的大文本

体量小的卡顿显形难，所以咱们生成了一份四十万行、约 15 MB 的示例文本，行号写在行首的位置，滚到哪儿了看得清。初始版的视图把三道工序全塞进了 paintEvent：

```cpp
void BigTextViewer::paintEvent(QPaintEvent*)
{
    QElapsedTimer paintClock;
    paintClock.start();
    // 工序一：读取。初始版把整份大文本重读一遍，这是待改的问题。
    QFile file(file_path_);
    if (!file.open(QIODevice::ReadOnly)) {
        return;
    }
    const QByteArray bytes = file.readAll();
    readMs = paintClock.restart();
    // 工序二：计算。全文扫描统计字符数和行数。
    const QString text = QString::fromUtf8(bytes);
    qint64 charCount = 0;
    qint64 lineCount = 0;
    for (const QChar ch : text) {
        if (ch == u'\n') {
            ++lineCount;
        }
        ++charCount;
    }
    const QStringList lines = text.split(u'\n');
    const qint64 computeMs = paintClock.restart();
    // 工序三：绘制。
    QPainter painter(viewport());
    // 把可见的三十行画出来
    const qint64 drawMs = paintClock.elapsed();
    qDebug("读取 %lld ms, 计算 %lld ms, 绘制 %lld ms（全文 %lld 字符，%lld 行）",
           readMs, computeMs, drawMs, charCount, lineCount);
}
```

您看这段代码的形状就知道计时的门道了，咱们的 QElapsedTimer 在绘制开始时起表，每做完一道工序咱们就调一次 restart()，它返回的毫秒数是从上一次起表到现在的间隔，三道工序的耗时就这样一段一段记了下来。

## 停顿在哪一段，数字说话

程序里咱们让视图连滚四屏，每滚一次就触发了一次绘制，五次绘制的三段耗时全打印了出来：

```text
读取 16 ms, 计算 98 ms, 绘制 16 ms（全文 15488890 字符，400000 行）
读取 16 ms, 计算 89 ms, 绘制 1 ms（全文 15488890 字符，400000 行）
读取 16 ms, 计算 96 ms, 绘制 1 ms（全文 15488890 字符，400000 行）
读取 15 ms, 计算 88 ms, 绘制 1 ms（全文 15488890 字符，400000 行）
读取 15 ms, 计算 87 ms, 绘制 2 ms（全文 15488890 字符，400000 行）
```

五次绘制的三段耗时全摆在了明面上，停顿的元凶咱们一下子就认出来了。计算段每回都落在 87 到 98 毫秒的区间里，它把一千五百多万个字符从头数了一遍，还把全文做了一次分行，这笔开销每一屏都在重复地付。读取段在 15 到 16 毫秒的档位上，15 MB 的文件每次绘制都从磁盘重读。绘制段头一回要了 16 毫秒，往后只有 1 毫秒上下的开销，头一回的分量是字体、布局的准备工作的，之后就只剩画三十行的开销了。一次绘制加起来就要一百多毫秒了，远超屏幕一帧的预算，用户滚动的每一屏都在等这三道工序做完。

> 配图待制作：咱们画一张一次滚动停顿的三段耗时对照柱状图，读取、计算、绘制各画一根（对照：初始版与改进版的同三段耗时）

## 把不重复的开销挪出绘制

诊断清楚了，咱们的改法就顺着数字来。读取的文件不会变，咱们把它挪进了构造函数，这样读取的代价只付一次。计算只需要这一屏的三十行，咱们就不再全文扫描了：

```cpp
BigTextViewer::BigTextViewer(const QString& filePath, QWidget* parent)
    : QAbstractScrollArea(parent)
{
    // 读取的代价只付一次，付在窗口构造的时候。
    QFile file(filePath);
    if (file.open(QIODevice::ReadOnly)) {
        const QString text = QString::fromUtf8(file.readAll());
        lines_ = text.split(u'\n');
    }
    verticalScrollBar()->setRange(0, 400);
}

void BigTextViewer::paintEvent(QPaintEvent*)
{
    QElapsedTimer paintClock;
    paintClock.start();
    // 工序一：读取。改进版直接用构造时装好的文本，这里不碰磁盘。
    readMs = paintClock.restart();
    // 工序二：计算。只统计这一屏三十行的字符数。
    const int firstLine = verticalScrollBar()->value() * 4;
    const int lastLine = qMin(firstLine + 30, lines_.size());
    qint64 visibleChars = 0;
    for (int i = firstLine; i < lastLine; ++i) {
        visibleChars += lines_.at(i).size();
    }
    const qint64 computeMs = paintClock.restart();
    // 工序三：绘制。
    QPainter painter(viewport());
    // 把可见的三十行画出来
    const qint64 drawMs = paintClock.elapsed();
    qDebug("读取 %lld ms, 计算 %lld ms, 绘制 %lld ms（本屏 %d 行，%lld 字符）",
           readMs, computeMs, drawMs, lastLine - firstLine, visibleChars);
}
```

咱们把改进版跑下来之后，同样的四屏滚动是这样的。还有两处示例的简化咱们得交代给您，滚动位置的映射里 `verticalScrollBar()->value() * 4` 是笔者随手定的比例，真实的视图按行高来换算，大文本的装载要是连构造都想省，异步装载加占位显示的做法也做得通，代价是头一屏的内容得让用户等一等。这些计时打印在示例里走的是 qDebug，这些打印真要常驻在程序里的话，您把它们挂到分类日志上更合适，平时的输出关着，要查的时候按[分类日志的写法](/gui/18-test-compat-deliver/03-categorized-logging)一条环境变量打开。

```text
读取 0 ms, 计算 0 ms, 绘制 14 ms（本屏 30 行，1010 字符）
读取 0 ms, 计算 0 ms, 绘制 1 ms（本屏 30 行，1050 字符）
读取 0 ms, 计算 0 ms, 绘制 1 ms（本屏 30 行，1050 字符）
读取 0 ms, 计算 0 ms, 绘制 1 ms（本屏 30 行，1080 字符）
读取 0 ms, 计算 0 ms, 绘制 1 ms（本屏 30 行，1080 字符）
```

读取和计算都归了零，因为它们不再发生在绘制的路上了。绘制段头一帧的 14 毫秒是视图头一回亮相的准备工作，往后滚动的每一屏只剩 1 毫秒，落到一帧的预算里绰绰有余。您对照两组数字，改动的收益有了实打实的凭据，这就是分段计时的价值，它不只告诉您哪儿慢，还替您验证了改动真的有效。重绘区域的学问，咱们讲过一篇[《局部刷新和缓存的代价，用重绘区域图查证》](/gui/12-pixels-to-canvas/10-partial-repaint-cost)的专篇，阻塞界面的另一类成因，您可以看[《在窗口里放一只走动的钟，观察批量导入何时阻塞界面》](/gui/16-interruptible-long-tasks/01-clock-in-the-window)里的观察。示例里的毫秒数随机器而异，您机器上的绝对值不会跟笔者的一样，三段之间的比例关系才是要看的。

## 官方文档参考

- [Qt 文档 · QElapsedTimer](https://doc.qt.io/qt-6/qelapsedtimer.html)：start、restart、elapsed 的计时语义，笔者打开核对的是 Qt 6 文档当前版本。
