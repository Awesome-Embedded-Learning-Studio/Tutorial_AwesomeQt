---
title: "QAbstractScrollArea：滚动区域基类"
description: "我们在 Qt 开发中遇到的\"可以滚动\"的控件——QTextEdit、QPlainTextEdit、QTableWidget、QTreeWidget、QListWidget、QGraphicsView，"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QAbstractScrollArea：滚动区域基类


## 1. 前言 / 为什么你需要搞懂 QAbstractScrollArea

我们在 Qt 开发中遇到的"可以滚动"的控件——QTextEdit、QPlainTextEdit、QTableWidget、QTreeWidget、QListWidget、QGraphicsView，还有直接使用的 QScrollArea——它们全部继承自同一个基类：QAbstractScrollArea。这个基类封装了一套完整的滚动机制：水平滚动条、垂直滚动条、滚动条策略、视口（viewport）管理，以及内容滚动时的回调。你在这些控件上调用的 `horizontalScrollBar()` 和 `verticalScrollBar()`，以及 `setHorizontalScrollBarPolicy()` 和 `setVerticalScrollBarPolicy()`，全部来自 QAbstractScrollArea 的继承。

说实话，滚动这件事看起来简单——内容超出了控件大小，出现滚动条让用户拖动查看更多内容——但底层实现并不简单。QAbstractScrollArea 把内容区域和滚动条之间的关系管理得很好：它使用一个 QWidget 作为"视口"来显示内容的一部分，两个 QScrollBar 控件让用户控制视口在内容中的位置，而内容本身的绘制由子类在视口上完成。理解这个架构对正确使用和扩展滚动控件至关重要，尤其是当你需要继承 QAbstractScrollArea 实现自定义的滚动控件时。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QAbstractScrollArea 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QAbstractScrollArea 的滚动行为在所有桌面平台上一致——它使用 Qt 自己的 QScrollBar 控件而不是操作系统的原生滚动条（除非你通过 QStyle 做了特殊定制）。在触摸屏设备和高分辨率显示器上，滚动条的交互行为可能会有细微差异——比如在 HiDPI 下滚动条的像素宽度会被自动缩放，但这些差异由 Qt 内部处理，对应用层代码透明。

## 3. 核心概念讲解

### 3.1 滚动条控制：horizontalScrollBar() / verticalScrollBar()

QAbstractScrollArea 内部维护了两个 QScrollBar 对象——一个水平方向，一个垂直方向。你可以通过 `horizontalScrollBar()` 和 `verticalScrollBar()` 获取它们的指针，然后像操作普通 QScrollBar 一样操作它们。

QScrollBar 有四个核心属性你需要了解：`minimum`、`maximum`、`value` 和 `pageStep`。`minimum` 和 `maximum` 定义了滚动条的值域范围，`value` 是当前的滚动位置，`pageStep` 是点击滚动条滑块两侧空白区域时值的变化量（相当于"翻一页"）。对于 QAbstractScrollArea 的内部滚动条，这些值是由子类在内容大小变化时自动设置的——比如 QTextEdit 在文本内容改变时会重新计算滚动条的 maximum，QTableWidget 在行数变化时也会更新。

但作为使用者，你可以直接操作这些滚动条来实现一些实用功能。比如"滚动到顶部"就是 `verticalScrollBar()->setValue(0)`，"滚动到底部"就是 `verticalScrollBar()->setValue(verticalScrollBar()->maximum())`。再比如"滚动一页"就是 `verticalScrollBar()->setValue(verticalScrollBar()->value() + verticalScrollBar()->pageStep())`。

```cpp
auto *textEdit = new QTextEdit();

// 滚动到顶部
textEdit->verticalScrollBar()->setValue(0);

// 滚动到底部
textEdit->verticalScrollBar()->setValue(
    textEdit->verticalScrollBar()->maximum()
);

// 监听滚动位置变化
connect(textEdit->verticalScrollBar(), &QScrollBar::valueChanged,
    [](int value) {
        qDebug() << "当前滚动位置:" << value;
    }
);
```

你还可以通过滚动条的 `setSingleStep(int)` 来控制鼠标滚轮每滚一格时的滚动量。默认值通常是 1 个"行高"或等效单位，你可以根据需要调整。比如在一个图片查看器中，你可能希望鼠标滚轮每次滚动 20 像素而不是 1 像素。

```cpp
// 设置鼠标滚轮每次滚动的像素量
textEdit->verticalScrollBar()->setSingleStep(20);
textEdit->horizontalScrollBar()->setSingleStep(20);
```

有一个微妙的地方需要了解：QAbstractScrollArea 的滚动条是惰性的——它们只在需要时才被创建和显示。如果你从来没调过 `horizontalScrollBar()` 或设置过水平滚动条策略，水平滚动条可能根本不存在。所以你在获取滚动条指针后应该检查是否为 nullptr——虽然大部分情况下不会是 nullptr，但防御性编程不会有害。

### 3.2 滚动条策略：ScrollBarPolicy

`setHorizontalScrollBarPolicy(Qt::ScrollBarPolicy)` 和 `setVerticalScrollBarPolicy(Qt::ScrollBarPolicy)` 控制滚动条的显示策略。有三个可选值。

`Qt::ScrollBarAsNeeded` 是默认策略——只有当内容超出了控件的可视区域时，滚动条才会出现；如果内容完全在可视区域内，滚动条自动隐藏。这是最常用的策略，适合大多数场景。在 macOS 上，`ScrollBarAsNeeded` 还有一个额外的行为：滚动条默认是半透明覆盖式的（overlay scrollbar），只有在用户滚动时才会短暂显示，不占用布局空间。这个行为由系统设置控制，Qt 会自动适配。

`Qt::ScrollBarAlwaysOff` 强制关闭滚动条，无论内容是否溢出。滚动条不会显示，也不会占用布局空间。但注意，关闭滚动条不等于关闭滚动功能——用户仍然可以用鼠标滚轮、触摸板手势或键盘方向键来滚动内容。如果你确实要禁止滚动，需要额外处理——比如重写 `wheelEvent` 并忽略事件。

`Qt::ScrollBarAlwaysOn` 强制显示滚动条，即使内容没有溢出。在这种模式下，当内容完全在可视区域内时，滚动条的滑块会填满整个滚动条（value == minimum == maximum，或者更准确地说 maximum 会被设为 0），视觉上呈现为"禁用"状态但始终可见。这个策略在你需要保持界面布局一致性的时候很有用——避免滚动条出现/消失导致的界面跳动。

```cpp
auto *area = new QScrollArea();

// 默认策略：需要时显示
area->setHorizontalScrollBarPolicy(Qt::ScrollBarAsNeeded);
area->setVerticalScrollBarPolicy(Qt::ScrollBarAsNeeded);

// 强制关闭水平滚动条
area->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);

// 强制显示垂直滚动条
area->setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOn);
```

在 QScrollArea 这个最常见的子类中，`ScrollBarAlwaysOff` 有一个经常被使用的场景：当你想让 QScrollArea 的内容自动换行以适应宽度，不允许水平滚动时，就把水平滚动条策略设为 `AlwaysOff`，然后在内容 widget 的布局中设置合适的换行策略。

### 3.3 scrollContentsBy()：内容滚动响应

`scrollContentsBy(int dx, int dy)` 是 QAbstractScrollArea 提供给子类的保护（protected）虚函数。当用户拖动滚动条或者程序改变了滚动条的值时，QAbstractScrollArea 会调用这个函数来通知子类"内容需要滚动"。参数 `dx` 和 `dy` 是水平和垂直方向的滚动偏移量（像素），正值表示向右/向下滚动，负值表示向左/向上滚动。

这个函数是子类实现自定义滚动的核心入口。默认实现会调用 `viewport()->scroll(dx, dy)` 来移动视口中的内容——这是 Qt 通过 `QWidget::scroll()` 实现的优化操作，它利用操作系统的位块传输（bitblt）来快速移动已经绘制好的像素，而不是重新绘制整个视口。只有新暴露出来的区域需要重新绘制，这对于性能来说是很重要的优化。

如果你继承 QAbstractScrollArea 实现自定义控件，通常需要重写 `scrollContentsBy()` 来更新你的内容绘制。最简单的做法是调用基类实现（让视口做位块传输），然后调用 `viewport()->update()` 刷新整个视口。如果你知道只需要刷新某些区域，可以调用 `viewport()->update(QRect(...))` 来做局部刷新以提高性能。

```cpp
class CustomScrollWidget : public QAbstractScrollArea
{
    Q_OBJECT

public:
    explicit CustomScrollWidget(QWidget *parent = nullptr)
        : QAbstractScrollArea(parent)
    {
        // 假设内容高度为 2000 像素
        m_contentHeight = 2000;
        // 配置垂直滚动条
        verticalScrollBar()->setRange(0, m_contentHeight - viewport()->height());
        verticalScrollBar()->setPageStep(viewport()->height());
        verticalScrollBar()->setSingleStep(20);
    }

protected:
    /// @brief 内容滚动时被调用
    void scrollContentsBy(int dx, int dy) override
    {
        // 调用基类实现：利用位块传输优化滚动
        QAbstractScrollArea::scrollContentsBy(dx, dy);
        // 刷新视口以绘制新暴露的区域
        viewport()->update();
    }

    /// @brief 绘制视口内容
    void paintEvent(QPaintEvent *event) override
    {
        QPainter painter(viewport());
        painter.setRenderHint(QPainter::Antialiasing);

        // 根据 verticalScrollBar()->value() 偏移绘制
        int scrollOffset = verticalScrollBar()->value();
        painter.translate(0, -scrollOffset);

        // 绘制你的内容（这里以水平线为例）
        painter.setPen(QPen(QColor("#CCCCCC"), 1));
        for (int y = 0; y < m_contentHeight; y += 30) {
            painter.drawLine(0, y, viewport()->width(), y);
        }
    }

private:
    int m_contentHeight = 2000;
};
```

这段代码展示了一个最简化的自定义滚动控件。核心逻辑是：在 `paintEvent` 中通过 `verticalScrollBar()->value()` 获取当前滚动偏移，然后对 painter 做对应的平移变换（`translate`），使得绘制的内容随滚动条的拖动而移动。`scrollContentsBy()` 调用基类实现后刷新视口，确保新暴露的区域被正确绘制。

有一个性能相关的细节值得说明：当滚动量很大时（比如用户快速拖动滚动条滑块），位块传输优化可能不如直接重绘整个视口高效，因为需要重绘的区域可能覆盖了整个视口。在这种情况下，`QWidget::scroll()` 的位块传输操作就是多余的。不过在实际应用中，这个性能差异几乎可以忽略，除非你在做高帧率的内容渲染（比如游戏或实时图表）。

### 3.4 视口（viewport）概念与绘制注意事项

视口（viewport）是 QAbstractScrollArea 架构中最核心的概念。你可以把它理解为一个"窗口"——内容是一个很大的区域，视口是你透过这个窗口看到的那一部分。滚动操作的本质就是移动这个窗口在内容中的位置。

在实现层面，视口就是 QAbstractScrollArea 内部持有的一个 QWidget 对象。你通过 `viewport()` 方法获取它的指针。子类的所有绘制操作都应该在视口上进行，而不是直接在 QAbstractScrollArea 自身上绘制。这意味着你在重写 `paintEvent` 时，QPaintEvent 的 region 是视口的区域，QPainter 的绘制目标也应该是 `viewport()`。

```cpp
void paintEvent(QPaintEvent *event) override
{
    // 注意：QPainter 的目标应该是 viewport()
    QPainter painter(viewport());
    // 而不是 QPainter painter(this)
    // ...
}
```

这可能是继承 QAbstractScrollArea 时最容易犯的错误——在 `paintEvent` 中把 `this` 作为 QPainter 的绘制目标。QAbstractScrollArea 自身的绘制区域包含了滚动条占据的空间，如果你在 `this` 上绘制，内容会被滚动条覆盖，而且坐标系统也不对。始终用 `viewport()` 作为绘制目标。

视口的大小由 QAbstractScrollArea 的布局自动管理——它占据了去掉滚动条之后的所有剩余空间。你可以通过 `viewport()->width()` 和 `viewport()->height()` 获取视口的当前大小。当控件被拉伸或收缩时，视口的大小会跟着变化，同时 QAbstractScrollArea 会自动调整滚动条的 range 和 pageStep。

```cpp
void resizeEvent(QResizeEvent *event) override
{
    QAbstractScrollArea::resizeEvent(event);
    // 视口大小变化后，需要更新滚动条的 range
    int visibleHeight = viewport()->height();
    verticalScrollBar()->setRange(0, m_contentHeight - visibleHeight);
    verticalScrollBar()->setPageStep(visibleHeight);
}
```

上面这段代码展示了在 `resizeEvent` 中更新滚动条范围的正确做法。当用户拉伸窗口导致视口大小变化时，滚动条的 `maximum` 和 `pageStep` 都需要重新计算——`maximum` 应该是"内容总大小减去视口大小"，`pageStep` 应该是视口的大小。

另一个需要注意的点是：视口的坐标系统从 (0, 0) 开始，不包含滚动偏移。滚动偏移由你自己在 `paintEvent` 中通过 `translate()` 或手动减去 `scrollBar()->value()` 来处理。这意味着视口坐标永远是"屏幕上看到的那块区域"的坐标，不是"内容中的绝对坐标"。

还有一个关于 `viewport()->update()` 的使用建议：当你需要刷新视口内容时，调用 `viewport()->update()` 而不是 `update()`。前者只刷新视口区域，后者会刷新整个 QAbstractScrollArea（包括滚动条区域），显然前者更高效。

## 4. 踩坑预防

第一个坑是在 `paintEvent` 中用 `QPainter(this)` 而不是 `QPainter(viewport())`。这个错误会导致内容绘制到错误的位置——被滚动条覆盖，或者坐标完全错乱。始终记住：QAbstractScrollArea 的绘制目标是视口，不是它自身。

第二个坑是忘记在 `resizeEvent` 中更新滚动条的范围。如果内容大小或视口大小变化后你没有重新设置 `scrollBar()->setRange()`，滚动条的滑块大小和行为就会不正确——可能出现滑块超出滚动条范围、或者滚动不到底部的情况。最佳实践是在任何可能影响内容大小或视口大小的操作之后，都调用一个统一的 `updateScrollBars()` 函数来重新计算所有滚动条参数。

第三个坑是 `scrollContentsBy()` 中忘记调用基类实现。默认实现做了位块传输优化，如果你不调用它，滚动时内容会出现撕裂或闪烁——因为旧的内容像素没有被移动到正确位置。除非你确实需要完全自定义的滚动渲染逻辑（比如每次滚动都重绘所有内容），否则应该先调用 `QAbstractScrollArea::scrollContentsBy(dx, dy)` 再做后续处理。

第四个坑是滚动条的 `maximum` 计算不正确。正确的公式是 `maximum = contentSize - viewportSize`，而不是 `contentSize`。如果你把 `maximum` 设成了内容总大小，那滚动到底部时视口显示的会是最底部一行的内容，但滚动条的滑块不会到达最右/最下端——因为 `value` 的最大值等于 `maximum`，此时视口的底边对齐内容的底边，但滚动条滑块没有到底。用 `contentSize - viewportSize` 可以确保滑块到达最底端时，内容的最后一行恰好显示在视口底边。

第五个坑是在高 DPI 显示器上的像素偏移问题。Qt 在 HiDPI 模式下会自动对坐标做缩放，QPainter 的绘制和滚动条的值都会受到影响。大部分情况下 Qt 内部处理得很好，但如果你在 `paintEvent` 中手动计算滚动偏移并且混用了物理像素和逻辑像素，可能会出现模糊或偏移半个像素的问题。建议始终使用逻辑坐标（`viewport()->width()` 等返回的就是逻辑坐标），不要手动做 DPI 缩放。

## 5. 练习项目

我们来做一个综合练习：继承 QAbstractScrollArea 实现一个自定义的时间轴控件。时间轴展示从 0 到 100 的时间刻度（每 10 个单位一个主刻度，每 2 个单位一个次刻度），内容总高度为 2000 像素（每 20 像素一个时间单位）。控件需要支持垂直滚动来浏览完整的时间轴。窗口分为上下两部分：上部是自定义的时间轴滚动控件，下部是控制面板。控制面板包含三个按钮和一个标签——"滚动到顶部"按钮把滚动条值设为 0，"滚动到底部"按钮把滚动条值设为 maximum，"切换滚动条策略"按钮在 `ScrollBarAsNeeded` 和 `ScrollBarAlwaysOn` 之间切换。标签实时显示当前滚动位置对应的"时间单位"（通过监听滚动条的 valueChanged 信号计算）。

几个提示：继承 QAbstractScrollArea 后，在构造函数中初始化滚动条的 range、pageStep 和 singleStep；重写 `paintEvent(QPaintEvent *)` 在 `viewport()` 上绘制刻度线，用 `translate(0, -verticalScrollBar()->value())` 做滚动偏移；重写 `scrollContentsBy(int, int)` 调用基类实现后刷新视口；重写 `resizeEvent(QResizeEvent *)` 更新滚动条的 range 和 pageStep。

## 6. 官方文档参考链接

[Qt 文档 · QAbstractScrollArea](https://doc.qt.io/qt-6/qabstractscrollarea.html) -- 滚动区域基类

[Qt 文档 · QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html) -- 最常用的滚动区域实现

[Qt 文档 · QScrollBar](https://doc.qt.io/qt-6/qscrollbar.html) -- 滚动条控件

[Qt 文档 · QTextEdit](https://doc.qt.io/qt-6/qtextedit.html) -- 文本编辑器，继承自 QAbstractScrollArea

[Qt 文档 · QGraphicsView](https://doc.qt.io/qt-6/qgraphicsview.html) -- 图形视图，也继承自 QAbstractScrollArea

---

到这里，QAbstractScrollArea 的核心机制你就搞定了。horizontalScrollBar / verticalScrollBar 给你直接操作滚动条的入口，ScrollBarPolicy 控制滚动条的显示策略，scrollContentsBy 是子类响应滚动事件的核心回调，而 viewport 概念是整个滚动架构的基石——理解视口是"窗口"、内容是"大画布"、滚动是"移动窗口位置"，你就能在继承 QAbstractScrollArea 时做到心中有数。

## 进阶：QAbstractScrollArea 基类进阶


入门篇 QAbstractScrollArea 基础 把滚动条控制、ScrollBarPolicy、scrollContentsBy、viewport 概念过了一遍，拿现成控件滚一滚，入门篇的内容够用。控件基类部分走到第四篇，咱们看 QScrollArea、QTextEdit、QPlainTextEdit、QGraphicsView、QAbstractItemView 共同的祖先 QAbstractScrollArea。水平垂直两个滚动条、显示策略、视口管理、内容滚动时的回调，全由它统一管着，咱们在子类上调的 verticalScrollBar()、scrollContentsBy() 也全是从它继承来的。

平时拿现成控件，内容一超，滚动条自己冒出来自己消失，咱们不必过问。一旦要让两个区域联动、要继承它画自己的内容，细节就都摆到眼前了。咱们把最容易把人问住的三个场面摆出来：两个滚动区互相连了信号槽，滚动抖动，信号绕成了环。自定义 paintEvent 里画的东西位置不对，或者被滚动条挡住，分不清自己站在哪套坐标系里。滚动条策略一切换，界面跳一下，视口宽度悄悄变了。三个场面病根各不相同，本篇把四件事讲明白：信号环怎么断，视口坐标与内容坐标怎么换算，滚动条显隐怎么牵动视口宽度，重画的内容怎么靠缓存与 viewport()->update() 省下来。

### 两个滚动区联动：信号环在 setValue 处断开

表格对比、对照查看、主从联动，经常要两个滚动区同步滚。思路不复杂，监听一个区域滚动条的 valueChanged，在槽里把值设给另一个区域。咱们要是把两边直接互连，麻烦就来了。A 的值变了触发 B 变，B 变了又反过来触发 A，信号绕成一个环。环倒不会无限转下去，笔者翻了 QAbstractSlider 的实现文件 qabstractslider.cpp，里面的 setValue 值没变它直接返回，valueChanged 根本不发，绕一圈碰到相同的值就停了。可这个环在某些边界条件下会让滚动不流畅，内容会抖。

```cpp
// 双向同步的正确做法：用 blockSignals 打破循环
void sync_vertical_scroll(QScrollArea *source, QScrollArea *target)
{
    auto *srcBar = source->verticalScrollBar();
    auto *tgtBar = target->verticalScrollBar();

    // 阻止 target 的信号回传，避免循环
    tgtBar->blockSignals(true);
    tgtBar->setValue(srcBar->value());
    tgtBar->blockSignals(false);
}

// 双向同步就连两条，设值一律走上面 blockSignals 包裹的 sync_vertical_scroll，
// 只需要单向同步时，把第二个 connect 删掉即可
connect(area_a->verticalScrollBar(), &QScrollBar::valueChanged,
    this, [this]() { sync_vertical_scroll(area_a, area_b); });

connect(area_b->verticalScrollBar(), &QScrollBar::valueChanged,
    this, [this]() { sync_vertical_scroll(area_b, area_a); });
```

咱们对着代码看这个环是怎么被断开的。blockSignals(true) 在 setValue 之前调，target 的 valueChanged 被按住，setValue 引不起回声，A 到 B 再回 A 的路就断了，设完值再用 blockSignals(false) 放回来。更省心的做法是只做单向同步，一个当主控、一个当从属，用户在主控区滚，从属区跟着动，从属区自己滚时不反向同步主控。业务上确实要双向，就用 blockSignals 方案，并测一测快速拖动滑块时抖不抖。

同步还有个量级问题要咱们提前算。两个区域的滚动条 maximum 得在同一个量级上，一边范围很大、一边很小，A 刚滚一小截 B 就到头了，用户只会更困惑。内容高度不同又要同步，别同步像素值，改同步比例，拿 `double ratio = double(value) / maximum` 换算过去。

配套示例把整套机制做成了能跑的工程，文件在 examples/advanced/03-qtwidgets/14-qabstractscrollarea-base-advanced/，可执行文件 14-qabstractscrollarea-base-advanced。咱们把界面数一遍：窗口里左右两个 SyncTextArea 并排，各自渲染 100 行文本，底部一条控制栏上摆着 Synchronize Scrolling 复选框（默认勾上）、Reset to Top 按钮、一个实时报位置的标签，百分比按 value 除以 maximum 乘 100 算。SyncTextArea 继承 QAbstractScrollArea，重写 scrollContentsBy，滚动时发出 scrollChanged 信号。静默设值走 setScrollValueSilently，blockSignals 包住 setValue，外面再拿 m_syncing 标志挡一层嵌套。

静默设值之后为什么还得自己调 viewport()->update()？咱们翻 qabstractscrollarea.cpp 的 QAbstractScrollAreaPrivate::init 就能看到，滚动条的 valueChanged 连着内部槽 _q_vslide，scrollContentsBy 正是从那里被调用的。blockSignals 一按，不只是环断了，目标区域自己的 scrollContentsBy 也被跳过，视口不会自动重画，所以 setScrollValueSilently 在设完值之后自己补了一次 viewport()->update()。

咱们跑一个实验。滚到中部，取消勾选 Synchronize Scrolling，左右两边各滚各的，互不牵扯。重新勾上，右面板立刻跳到左面板当前的位置。干这件事的是示例主窗口 sync_scroll_widget.cpp 里的 toggleSyncMode，它拿 setScrollValueSilently(m_leftArea->scrollValue()) 把两边拉回同一位置，同步恢复的头一步就是对齐。

### 内容坐标加滚动偏移：translate 移的是画笔，裁剪留在原地

入门篇说过视口坐标从 (0,0) 开始，不包含滚动偏移。咱们把边界画准。视口坐标系的原点在视口左上角，x 向右增长，y 向下增长。内容坐标系的原点在内容左上角。滚动偏移量就是两个坐标系之间的位移，内容坐标 = 视口坐标 + scrollOffset。三套容易搅在一起的空间，咱们列成表：

| 坐标系 | 原点 | 覆盖范围 |
| -------- | -------- | -------- |
| 视口坐标 | 视口左上角 | (0, 0) 到 (viewportWidth, viewportHeight) |
| 内容坐标 | 内容左上角 | (0, 0) 到 (contentWidth, contentHeight) |
| 控件自身坐标 | 控件左上角 | 整个 rect，滚动条与边角都在内 |

```cpp
// 在 paintEvent 中正确做坐标映射
void paintEvent(QPaintEvent *event) override
{
    QPainter painter(viewport());
    int scrollY = verticalScrollBar()->value();
    int scrollX = horizontalScrollBar()->value();

    // translate 把视口坐标原点平移到内容坐标的可见区域
    painter.translate(-scrollX, -scrollY);

    // 现在 painter 的坐标系就是内容坐标系
    // 画一条从 (0, 100) 到 (2000, 100) 的线
    painter.drawLine(0, 100, 2000, 100);

    // 但 translate 之后 clipRect 还是视口范围，
    // 所以只有视口可见区域内的线段会被实际绘制
}
```

代码里最容易想岔的一处：translate(-scrollX, -scrollY) 之后，painter 的逻辑坐标变成了内容坐标系，可 QPainter 的裁剪区域（clipRegion）仍然是视口的矩形范围。这恰好是咱们要的分工，不必自己算哪些内容落在视口里，把全部内容在内容坐标系里画出来，裁剪交给 Qt。但裁剪省的是绘制，不是遍历。绘制元素多到几万条线时，不可见的虽然一条都不画，paintEvent 里遍历它们的循环开销照样在，咱们得自己做粗粒度的可见性判断，只遍历落在视口范围内的元素。

表里第三行最容易让咱们画错位置。QAbstractScrollArea 自身的空间里，滚动条、角落、边框都占着位置，viewport() 返回的那个 QWidget 才是扣掉它们之后显示内容的区域。咱们在 paintEvent 里开画笔，要用 QPainter(viewport())，不是 QPainter(this)。算布局也一样，宽度从 viewport() 上取，viewport()->width() 才是内容真正可用的宽度。qabstractscrollarea.cpp 里 paintEvent 的文档注释专门提醒了一句，创建的 QPainter 必须作用在 viewport() 上。两套空间一混，内容要么画不到正确位置，要么被滚动条遮住。配套示例 SyncTextArea 的 paintEvent 解决的是同一个坐标换算问题，只是入口不同。它不平移坐标系，拿 scrollY 除以行高算出第一可见行，最后一行在视口能容纳的行数上再多取两行余量，每帧画的就是视口内那几十行，正是前面说的粗粒度可见性判断的现成实现。

咱们改一行看现象。sync_text_area.cpp 的 updateScrollBarRange 里，把 setRange(0, qMax(0, m_totalHeight - viewport()->height())) 的减法去掉，写成 setRange(0, m_totalHeight)，重新编译滚到底。最后一行继续上移滚出视口顶部，滚到最底时整个视口一片空白。滚动范围是内容高减视口高，多报了一个视口高，就多滚出一屏。看完记得改回去。

### 滚动条出现，视口就变窄：策略切换牵动的是布局

咱们拿最常见的可折叠面板来说，面板一展开，内容溢出，要滚动条。折叠回去，内容收进视口，滚动条该藏起来。切换本身一句 setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOff) 就够，容易漏的是副作用。滚动条占的空间是从 QAbstractScrollArea 的 rect 中扣除的，滚动条出现，视口变窄，滚动条隐藏，视口变宽。这一变化会触发 resizeEvent，咱们写在 paintEvent 里、依赖 viewport()->width() 的布局计算就自动重排。重排不是错，宽度突然变化时用户看到的界面跳一下，才是要您当心的地方。

```cpp
// 平滑切换滚动条策略：先固定视口大小再切换
void set_scrollbar_shown(QScrollArea *area, bool show)
{
    // 保存当前视口宽度
    int vpWidth = area->viewport()->width();

    area->setVerticalScrollBarPolicy(
        show ? Qt::ScrollBarAsNeeded : Qt::ScrollBarAlwaysOff
    );

    // 如果需要保持视口宽度不变，可以调整整个控件的尺寸
    // 但通常让 Qt 自动处理就行——内容会自适应新宽度
}
```

更实用的做法是在设计阶段把策略定下来，不频繁切换。确实要动态切，咱们可以配合 setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff) 固定水平滚动条的状态，至少水平方向的视口宽度是确定的。

被扣走的宽度，咱们也得心里有数。滚动条出现时占大约 16-20 像素的宽度，具体随平台和 QStyle 变，全都从视口里扣。内容的最小宽度要是恰好等于滚动区的宽度，垂直滚动条一出现视口变窄，内容就被压缩，或者干脆触发水平滚动。设计内容时给最小宽度留出滚动条的余量，或者禁用水平滚动，两个方向选一个。

内容是一个 widget 时（QScrollArea 的用法），视口宽度的变化还多一层牵连。setWidgetResizable 默认 false，widget 不会自动放大填满视口。想让它随视口缩放、不需要滚动，设 true，它和子控件尺寸策略的交互咱们放到 [3.44 QScrollArea 进阶](44-qscrollarea) 展开。设了 true，widget 的最小大小约束（minimumSize）仍然生效，minimumWidth 大于视口宽度时 widget 照样被裁剪。本篇守在基类。

#### 一道场景题：切换策略后，滚动位置还在吗

咱们的滚动区当前垂直策略是 AlwaysOff，内容高 2000 像素，视口高 400 像素。用户拿滚轮滚到了内容中间，此时把策略切成 ScrollBarAsNeeded，垂直滚动条出现了，视口变窄了。滚动条的 value 还是刚才滚到的值吗？答案是不一定。策略切换可能导致 Qt 内部重新计算滚动条的范围，value 可能被钳位到新的 maximum 之内。您要是把内容绘制挂在 value 上，切换策略后最好主动设置一次 value，确保位置正确。

咱们拿示例复现场景的前半段，也就是策略还挂在 AlwaysOff、用户单靠滚轮滚到中部的那一段。在 SyncTextArea 构造函数末尾加一句 setVerticalScrollBarPolicy(Qt::ScrollBarAlwaysOff)，重新编译，滚动条不见了，滚轮照样滚。原因是 wheelEvent 把滚轮事件直接转发给垂直滚动条，paintEvent 读的还是它的 value，底部位置百分比标签也照常更新。策略管的是显隐，滚动条对象和它的值一直都在。看完把新加的一行删掉，恢复原状。

### 重活画进缓存：滚动一帧只是搬运像素

咱们继承 QAbstractScrollArea 做自定义控件，paintEvent 的调用频率不低，滚动时每一帧都来，resize 时也来。绘制逻辑重（渲染大量数据点、复杂图形）时，每次 paintEvent 都从头计算，瓶颈就出在这里。优化思路是把内容缓存进 QPixmap，内容数据变化时重新渲染缓存，滚动时把缓存里对应视口的区域贴到视口上，不重画。

```cpp
void paintEvent(QPaintEvent *event) override
{
    QPainter painter(viewport());
    int scrollY = verticalScrollBar()->value();

    // 把缓存的 pixmap 的对应区域绘制到视口
    // sourceRect 是 pixmap 中对应视口可见区域的矩形
    QRect source(0, scrollY, viewport()->width(), viewport()->height());
    painter.drawPixmap(0, 0, m_cache, source.x(), source.y(),
                       source.width(), source.height());
}

void rebuild_cache()
{
    // 在内容数据变化时调用
    m_cache = QPixmap(m_contentWidth, m_contentHeight);
    m_cache.fill(Qt::transparent);
    QPainter cachePainter(&m_cache);
    // 把全部内容画到缓存 pixmap 上
    render_all_content(&cachePainter);
    viewport()->update();
}
```

这个方案的代价是内存，缓存 pixmap 占的是 GPU 或系统内存，内容越大消耗越多。内容大到上万像素的画布，整块缓存不现实，咱们做分块缓存，把内容切成多个较小的 pixmap 块，只缓存当前可见区域附近的块，滚动时按需加载新块。QGraphicsView 处理超大场景靠的是另一招，它的 cacheMode 只缓存背景，每帧用 BSP 空间索引查询与暴露区域相交的图元，只画这些图元，思路正对应前面说的粗粒度可见性判断。

还有一对容易混的接口要您分清。viewport()->update() 只在视口区域触发重绘，update() 在整个 QAbstractScrollArea（包括滚动条区域）上触发重绘。绝大多数情况下咱们要前者，滚动条的重绘由 QScrollBar 自己管理，用不着咱们操心，调 update() 只换来不必要的滚动条重绘，浪费性能。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QAbstractScrollArea 在 QtWidgets 模块，示例在桌面平台行为一致，macOS 的 overlay 滚动条在视觉效果上可能与 Windows/Linux 有差异。

[Qt 文档 · QAbstractScrollArea](https://doc.qt.io/qt-6/qabstractscrollarea.html) -- 滚动区域基类，viewport/scrollContentsBy 接口

[Qt 文档 · QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html) -- 最常用的滚动区域，setWidgetResizable/setWidget 接口

[Qt 文档 · QScrollBar](https://doc.qt.io/qt-6/qscrollbar.html) -- 滚动条控件，valueChanged/setRange/pageStep 接口

[Qt 文档 · QWidget::scroll](https://doc.qt.io/qt-6/qwidget.html#scroll) -- 位块传输优化的内容滚动方法

---

viewport 加两个滚动条，就是 QAbstractScrollArea 交给子类的底子，本篇的联动、换算、缓存全是围着它们做的。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/14-qabstractscrollarea-base-advanced/，可执行文件 14-qabstractscrollarea-base-advanced）完整玩一轮。滚到中部，取消勾选 Synchronize Scrolling，左右各滚各的，重新勾上，右面板跳到左面板的位置，同步与独立的边界就摸到了。再把 sync_text_area.cpp 里 generateSampleText 的 i <= 100 改成 i <= 10000 重新编译，滚动依旧跟手，总行数翻了一百倍，paintEvent 每帧只画视口内那几十行，每帧的活没变，做完改回去。下一篇 [3.15 QAbstractItemView 基类进阶](15-qabstractitemview-base) 讲 QListView、QTreeView、QTableView 的共同基类，它本身就继承自 QAbstractScrollArea，列表、树、表格的滚动正是从今天这套机制来的。
