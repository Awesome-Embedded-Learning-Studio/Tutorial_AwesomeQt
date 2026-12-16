---
title: "QScrollBar：滚动条"
description: "我们在讲 QAbstractScrollArea 的时候提到过，QScrollArea 内部自动管理了一对 QScrollBar——当内容超出可视区域时，滚动条自动出现，用户拖动滚动条就能滚动内容。这套机制在绝大多数场景下够用了。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QScrollBar：滚动条


## 1. 前言 / 当你需要自己控制滚动逻辑

我们在讲 QAbstractScrollArea 的时候提到过，QScrollArea 内部自动管理了一对 QScrollBar——当内容超出可视区域时，滚动条自动出现，用户拖动滚动条就能滚动内容。这套机制在绝大多数场景下够用了。但总有些时候你需要直接操作滚动条来驱动自定义的内容偏移——比如你自己写了一个时间轴控件，内容是一排水平排列的事件卡片，你不想用 QScrollArea 把整个时间轴包起来（那样会破坏你对绘制区域的完全控制），而是想用一个独立的水平滚动条来控制时间轴的偏移量。又比如你在做一个图片查看器，需要用滚动条来做画布的平移，但同时还需要在同一个区域处理缩放和拖拽——QScrollArea 的封装反而成了限制。

QScrollBar 就是 Qt 为这种"自己控制滚动"的场景提供的原始控件。它和 QSlider 继承自同一个基类 QAbstractSlider，所以你会发现它们的 API 非常相似——setRange / setValue / setSingleStep / setPageStep 以及 valueChanged 信号都是同一套。但 QScrollBar 的定位和 QSlider 完全不同：QSlider 是"让用户调一个值"，QScrollBar 是"让用户控制内容的可见偏移"。今天我们要把 QScrollBar 的四个核心维度讲清楚：独立使用滚动条驱动自定义控件、setRange / setPageStep / setSingleStep 的配置、valueChanged 信号驱动内容偏移、以及 QScrollBar 和 QScrollArea 之间的关系。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QScrollBar 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。它继承自 QAbstractSlider（与 QSlider 和 QDial 同父），所以核心 API 都是共享的。示例代码中我们会自定义一个绘制控件来演示滚动条驱动内容偏移的效果，用到了 QPainter 的基础绘制能力和 QWidget::paintEvent，这些同样在 QtWidgets 中。

## 3. 核心概念讲解

### 3.1 独立使用滚动条驱动自定义控件

QScrollBar 最常见的独立使用场景就是把它和一个自定义绘制的控件绑定在一起。滚动条负责接收用户的滚动操作，自定义控件负责根据滚动条的 value 来决定绘制内容的偏移量。这种模式的本质是把"滚动控制"和"内容渲染"解耦——滚动条只是一个数值提供者，怎么用这个数值完全由你决定。

```cpp
// 创建一个水平滚动条和一个自定义绘制控件
auto *scrollBar = new QScrollBar(Qt::Horizontal);
auto *customWidget = new CustomTimelineWidget();

// 滚动条的值变化时，通知自定义控件更新偏移
connect(scrollBar, &QScrollBar::valueChanged,
        customWidget, &CustomTimelineWidget::setScrollOffset);
```

和 QScrollArea 的区别在于：QScrollArea 是一个"开箱即用的滚动容器"，你把内容 widget 塞进去，它自动帮你管理滚动条、视口、内容偏移。但 QScrollArea 要求内容是一个完整的 QWidget——它不支持你自定义绘制逻辑中的一部分区域可滚动、另一部分固定。而独立使用 QScrollBar 时，你拥有完全的控制权：滚动条的 value 映射到什么偏移量、偏移后怎么重绘、每次重绘绘制哪些内容，全由你自己决定。

典型的应用场景包括：自定义的时间轴控件（水平滚动）、自定义的画布（带缩放的平移）、表格控件中的固定表头和可滚动数据区、游戏地图编辑器中的视口控制。这些场景的共同特征是"内容的渲染逻辑非常定制化，无法简单地用一个 QWidget 包起来交给 QScrollArea 管理"。

### 3.2 setRange / setPageStep / setSingleStep 配置

QScrollBar 的配置参数和 QSlider 非常类似，但语义有所不同。对于 QScrollBar 来说，setRange 设定的不是"用户可以选什么值"，而是"内容的总范围有多大"。pageStep 对应的是"视口大小"，singleStep 对应的是"单次滚动步长"。

```cpp
auto *scrollBar = new QScrollBar(Qt::Horizontal);

// 假设内容总宽度 2000 像素，视口宽度 600 像素
int contentWidth = 2000;
int viewportWidth = 600;

// range 的 max = 内容总尺寸 - 视口尺寸
scrollBar->setRange(0, contentWidth - viewportWidth);
scrollBar->setPageStep(viewportWidth);    // 点击槽时跳转的距离
scrollBar->setSingleStep(20);            // 鼠标滚轮每次滚动的距离
scrollBar->setValue(0);                  // 初始位置在最左边
```

这里有一个核心公式：`range_max = content_size - viewport_size`。当内容的总尺寸小于等于视口尺寸时，range 的 max 应该是 0（或者负数，此时 range 会被设为 (0, 0)），表示不需要滚动。当内容尺寸大于视口尺寸时，range 的 max 就是内容"多出来"的那部分——滚动条的 value 可以从 0 变到 content_size - viewport_size，对应内容偏移量从 0 到最大偏移。

pageStep 设为视口尺寸的效果是：当用户点击滚动条的槽（手柄两侧的空白区域）时，内容恰好滚动一整屏。这和 QScrollArea 的默认行为一致。singleStep 通常设为一个较小的值（比如 20 或 30 像素），对应鼠标滚轮每格的滚动距离。

```cpp
void updateScrollBar(QScrollBar *bar, int contentSize, int viewportSize)
{
    if (contentSize <= viewportSize) {
        // 内容没超出视口，不需要滚动
        bar->setRange(0, 0);
        bar->setValue(0);
    } else {
        bar->setRange(0, contentSize - viewportSize);
        bar->setPageStep(viewportSize);
        bar->setSingleStep(qMax(1, viewportSize / 20));
    }
}
```

这里有一个容易出错的地方：如果你把 range 的 max 设成了 contentSize（而不是 contentSize - viewportSize），滚动条可以滚到最右端，但此时内容会偏移 contentSize 个像素——最右边会超出视口，显示出来的是一片空白。记住 range_max 永远是 content_size - viewport_size，这个公式是滚动条的数学基础。

当内容尺寸动态变化时（比如列表中新增了元素、画布缩放后逻辑尺寸变大），你需要重新调用 updateScrollBar 更新 range 和 pageStep。如果新的 range 比旧的 range 小，而当前 value 超出了新的 max，QScrollBar 会自动把 value 钳位到新的 max——这和 QSlider 的钳位行为一致。

### 3.3 valueChanged 信号驱动内容偏移

valueChanged(int) 是 QScrollBar 的核心信号。它的值就是当前的偏移量——你需要把这个偏移量传递给你的内容渲染逻辑。

```cpp
connect(m_hScrollBar, &QScrollBar::valueChanged,
        this, [this](int value) {
    m_offsetX = value;     // 记录水平偏移
    update();              // 触发重绘
});

connect(m_vScrollBar, &QScrollBar::valueChanged,
        this, [this](int value) {
    m_offsetY = value;     // 记录垂直偏移
    update();              // 触发重绘
});
```

在 paintEvent 中，你需要根据偏移量来决定绘制内容的起始位置。最简单的做法是用 QPainter::translate 把坐标系偏移——这样你的绘制代码不需要感知滚动，所有的坐标都是"逻辑坐标"，QPainter 的变换矩阵帮你处理偏移。

```cpp
void paintEvent(QPaintEvent *) override
{
    QPainter painter(this);
    // 先把坐标系平移到当前滚动位置
    painter.translate(-m_offsetX, -m_offsetY);
    // 之后所有的绘制操作都使用逻辑坐标
    drawContent(&painter);
}
```

注意 translate 的参数是负值——当你向右滚动时（value 增大），内容应该向左移动，所以坐标系的偏移是负方向。这是一个经常搞反的地方：如果你用了正值 translate，滚动方向就是反的。

如果你的内容包含很多元素（比如一个有 10000 行的列表），你不应该把所有元素都绘制出来——只绘制那些在当前视口范围内可见的元素。这需要根据偏移量和视口尺寸来计算"哪些元素是可见的"，然后只绘制这些元素。这种"裁剪"是性能优化的关键。

```cpp
void paintEvent(QPaintEvent *) override
{
    QPainter painter(this);

    int visibleTop = m_offsetY;
    int visibleBottom = m_offsetY + height();

    for (int i = 0; i < itemCount; ++i) {
        int itemY = i * itemHeight;
        int itemBottom = itemY + itemHeight;

        // 跳过不可见的项
        if (itemBottom < visibleTop || itemY > visibleBottom) {
            continue;
        }

        painter.save();
        painter.translate(0, itemY - m_offsetY);
        drawItem(&painter, i);
        painter.restore();
    }
}
```

这种模式在自定义列表、表格、时间轴控件中非常常见。它的本质就是"只在可见区域绘制可见内容"——虽然 QWidget 的 paintEvent 会自动裁剪超出 widget 边界的绘制，但如果你在 translate 之后绘制了 10000 个元素，即使有 9900 个被裁剪了不可见，QPainter 仍然需要执行这 9900 次绘制调用，开销不可忽视。手动裁剪把绘制调用从 O(N) 降到了 O(visible)。

还有一个细节：当用户使用鼠标滚轮时，QScrollBar 会自动处理滚轮事件并调整 value。你不需要自己重写 wheelEvent——只要你的自定义控件没有 accept 滚轮事件，滚轮事件会传播到 QScrollBar（前提是 QScrollBar 获得了焦点，或者你把 QScrollBar 的 focusPolicy 设为 Qt::WheelFocus）。但在实际开发中，更常见的做法是在自定义控件的 wheelEvent 中手动调用 QScrollBar::setValue。

```cpp
void wheelEvent(QWheelEvent *event) override
{
    int delta = event->angleDelta().y();
    int step = m_vScrollBar->singleStep();

    if (delta < 0) {
        m_vScrollBar->setValue(
            m_vScrollBar->value() + step);
    } else {
        m_vScrollBar->setValue(
            m_vScrollBar->value() - step);
    }
    event->accept();
}
```

这种方式让你可以精确控制滚轮的滚动行为——比如根据 Ctrl 是否按下来决定步长（按住 Ctrl 时慢速滚动），或者实现平滑滚动效果。

### 3.4 与 QScrollArea 的关系

讲到这里，你可能会问：既然 QScrollBar 可以独立使用，那 QScrollArea 内部到底做了什么？答案是：QScrollArea 本质上就是"一个 QWidget + 一对 QScrollBar + 一套自动管理的滚动逻辑"的封装。它帮你处理了上面提到的所有事情——内容尺寸变化时自动更新 range 和 pageStep，滚动条 value 变化时自动偏移内容 widget 的位置，滚轮事件自动转发给滚动条。

所以绝大多数情况下你应该优先使用 QScrollArea。只有当以下条件之一满足时，才需要考虑独立使用 QScrollBar：你的内容不是一个完整的 QWidget，而是自定义绘制逻辑；你需要部分区域可滚动、部分区域固定；你需要自定义滚动条的映射关系（比如非线性映射、缩放感知的滚动）；你正在实现一个自定义的可滚动容器控件。

QScrollArea 内部的滚动条可以通过 `horizontalScrollBar()` 和 `verticalScrollBar()` 方法获取。如果你需要对 QScrollArea 的滚动行为做一些微调（比如修改 singleStep、设置初始位置、监听滚动位置变化），直接操作这两个 QScrollBar 即可，不需要绕开 QScrollArea。

```cpp
auto *scrollArea = new QScrollArea();
scrollArea->setWidget(new MyContentWidget());

// 自定义滚动行为
scrollArea->verticalScrollBar()->setSingleStep(30);  // 加大滚轮步长

// 监听滚动位置
connect(scrollArea->verticalScrollBar(), &QScrollBar::valueChanged,
        this, [](int value) {
    qDebug() << "滚动位置:" << value;
});
```

还有一个相关的类是 QAbstractScrollArea，它是 QScrollArea 的基类。如果你想实现自己的可滚动容器（比 QScrollArea 更定制化，但又不完全从零开始），可以继承 QAbstractScrollArea 并重写它的 `scrollContentsBy(int dx, int dy)` 方法。QAbstractScrollArea 帮你管理了滚动条和视口，你只需要实现"内容偏移后怎么更新"这一步。

## 4. 踩坑预防

第一个坑是 range 的 max 应该设为 content_size - viewport_size，而不是 content_size。如果你设成了 content_size，滚动到最右边时内容会多偏移一个视口宽度，右侧出现大片空白。

第二个坑是 QPainter::translate 的偏移方向是负值。value 增大（向右/向下滚动）时，内容的绘制起始位置应该向左/向上移动，所以 translate 的参数应该是 -value。写反了滚动方向就反了。

第三个坑是忘记手动裁剪不可见元素。虽然 Qt 会自动裁剪超出 widget 边界的绘制，但 QPainter 的绘制调用本身就有开销。如果内容有几千个元素，不做裁剪的话 paintEvent 会成为性能瓶颈。

第四个坑是鼠标滚轮事件不一定能自动转发给 QScrollBar。如果你的自定义控件 accept 了 wheelEvent，QScrollBar 就收不到滚轮事件了。最安全的做法是在自定义控件的 wheelEvent 中手动调用 QScrollBar::setValue。

第五个坑是内容尺寸动态变化时忘记更新 range 和 pageStep。如果你的列表可以增删元素，或者画布可以缩放，必须在尺寸变化后调用 updateScrollBar 重新配置。否则滚动条的范围和实际内容尺寸不匹配，用户会发现要么滚动不到底部，要么滚动到底部还有一大截空白。

## 5. 练习项目

我们来做一个综合练习：创建一个"自定义时间轴浏览器"窗口，覆盖 QScrollBar 独立使用的核心用法。窗口中央是一个自定义绘制的 QWidget，显示一条水平时间轴，上面分布着若干事件卡片（用不同颜色的矩形表示，每个卡片有标题文字）。窗口底部是一个水平 QScrollBar，用来控制时间轴的水平偏移。窗口右侧有一个垂直 QScrollBar，用来控制时间轴的垂直缩放（value 越大，卡片高度越高、间距越大）。时间轴的事件数据用一个简单的 QVector 存储（每个事件包含日期偏移、标题、颜色）。滚动条的 range 和 pageStep 应该根据缩放级别动态更新。滚轮操作应该驱动水平滚动条。

几个提示：缩放级别变化时，内容的逻辑宽度 = 事件数量 *卡片宽度* 缩放系数，你需要据此重新计算水平滚动条的 range；垂直滚动条的 value 不直接映射为偏移量，而是映射为缩放系数（比如 1.0 到 3.0）；在 paintEvent 中先 translate(-offsetX, 0)，然后按逻辑坐标绘制卡片。

## 6. 官方文档参考链接

[Qt 文档 -- QScrollBar](https://doc.qt.io/qt-6/qscrollbar.html) -- 滚动条控件

[Qt 文档 -- QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) -- 抽象滑动条基类（QSlider / QScrollBar / QDial 共享）

[Qt 文档 -- QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html) -- 滚动区域容器

[Qt 文档 -- QAbstractScrollArea](https://doc.qt.io/qt-6/qabstractscrollarea.html) -- 滚动区域基类

---

到这里，QScrollBar 的四个核心维度就全部讲完了。独立使用滚动条驱动自定义控件是 QScrollBar 的核心用法——它把"滚动控制"和"内容渲染"解耦，让你在自定义绘制场景下也能拥有标准的滚动体验。setRange / setPageStep / setSingleStep 三个参数定义了滚动条的行为模型，核心公式 range_max = content_size - viewport_size 是一切滚动计算的基础。valueChanged 信号配合 QPainter::translate 构成了"滚动驱动的重绘"的经典模式，而手动裁剪不可见元素则是性能保障的关键。最后，QScrollBar 和 QScrollArea 的关系理清楚后，你就知道什么时候该用 QScrollArea（大部分时候），什么时候该直接用 QScrollBar（需要自定义渲染控制的时候）。掌握了这些内容，任何需要滚动功能的自定义控件都不在话下了。

## 进阶：QScrollBar 进阶


[3.31 QSlider 进阶](31-qslider) 收尾说，双值机制、tracking 与页步进到滚动条这儿原样适用，多出来的滚动语义接着认。分岔就在滚动语义上，滑条的手柄长短只是画出来的样子，滚动条的手柄长短本身携带信息，它告诉您一屏占了整份文档的多少。手柄长短的像素值您设不了，长度由一个公式算出来，range 与 pageStep 的联动也绕着这个公式转。咱们从公式认起，滚轮、点击、resize、QSS 逐个落回源码。

默认值照 31 篇的样子记下。不带参数的构造出来是垂直方向（qscrollbar.cpp 第 315-318 行），默认范围 0 到 99，pageStep 10，singleStep 1，tracking 开（qabstractslider.cpp 第 178-183 行）。与基类有一处分歧值得您记下，QScrollBar 的 invertedControls、也就是操作反转，默认开，出处 qscrollbar.cpp 第 350 行，基类默认关，出处 qabstractslider.cpp 第 182 行，键盘与滚轮的方向在滚动条这边默认按反转语义解读，滚轮一节咱们再对着源码看。focusPolicy 默认 NoFocus（qscrollbar.cpp 第 357 行），想要键盘翻页得自己开。正文行号都带出处，Qt 内部实现指源码树里的 qscrollbar.cpp 与 qabstractslider.cpp，style 侧落在 qcommonstyle.cpp、qfusionstyle.cpp 与 qstylesheetstyle.cpp，滚动区域的部分在 qabstractscrollarea.cpp。笔者把六个文件对着源稿断言逐条过了一遍，隐藏机制与除零两处偏得最远，正文按源码改准。

### 手柄多长不归您定，公式与钳位都在 style 手里

咱们翻出 QCommonStyle::subControlRect，只看 CC_ScrollBar 分支，从可用长度看起。滚动条总长减去两端箭头按钮占的位置，按钮的宽度只在非 transient 的 style 里才扣，出处 qcommonstyle.cpp 第 4104-4108 行，SH_ScrollBar_Transient 默认 false，出处第 5367-5369 行。长度按比例切：

```cpp
// qcommonstyle.cpp 第 4112-4114 行
if (scrollbar->maximum != scrollbar->minimum) {
    uint range = scrollbar->maximum - scrollbar->minimum;
    sliderlen = (qint64(scrollbar->pageStep) * maxlen) / (range + scrollbar->pageStep);
}
```

写成数学式就是 pageStep 除以 range 加 pageStep，再乘可用长度。语义是手柄占 groove 的比例等于一屏占整份文档的比例，100 行的文档显示 20 行，手柄就占五分之一。QScrollBar 的文档把范围与文档长度的关系写成了等式，document length 等于 maximum 减 minimum，再加 pageStep，出处 qscrollbar.cpp 第 112 行，您想让 range 表达“内容超出视口的部分”，就把 max 设成内容尺寸减视口尺寸，20 行视口配 100 行文档，max 是 80，文档被切成整整齐齐五页（第 100-103 行）。文档同时提醒，范围超过十万在现在的屏幕上没法用，手柄细到拖不住（第 117-120 行）。

算出的长度要过两道闸。第一道是下限 PM_ScrollBarSliderMin，算出来比它小就抬到它（第 4116-4118 行），数值各 style 自己定，QCommonStyle 给 dpiScaled(9)（第 4536-4538 行），Fusion 给 26（qfusionstyle.cpp 第 2759-2761 行）。第二道与第一道写在同一个 if 里，range 超过 INT_MAX 的一半也直接抬到最小值（第 4117 行），笔者核到这一行才看清钳位有两个并列条件，那是防乘法溢出的保险，与视觉无关。上限另有一道，长度不许超过可用长度（第 4119-4120 行）。maximum 与 minimum 相等时根本不进公式，手柄直接取满可用长度（第 4121-4122 行），空范围的滚动条画出来是一根实心槽。sizeHint 也拿这批 style 的量来算，顺着滚动方向，它要两个 extent 加一个最小手柄的长度，出处 qscrollbar.cpp 第 418-426 行，保证滚动条至少装得下最小手柄。

您嫌手柄太小想放大，直接设像素没有入口。可行的路有两条。调大 pageStep，手柄按比例变长，代价是点 groove 翻页的步长跟着变大。或者 QProxyStyle 重写 pixelMetric，把 PM_ScrollBarSliderMin 抬高，只动下限不动比例，比例仍由 pageStep 与 range 说了算。

### resize 前存下比例再恢复，value 的钳位发生在两处

内容尺寸或视口尺寸一变，range 就得重配。您若只调 setRange 不管 value，值会被悄悄改写，钳位有两处。setValue 一进门就把传入值夹进范围，出处 qabstractslider.cpp 第 496-501 行，setRange 改完范围后，拿旧 value 重跑一遍 setValue，注释写着 re-bound（第 207-218 行）。窗口变宽把 max 从 2000 压到 1500，停在 1800 的值自己落到 1500，valueChanged 跟着发一轮。内容缩到不超过视口时 max 归零，值跟着归零，画面跳回顶部。resize 后位置的“跳”，来路都在钳位上。

咱们把比例存下来再恢复：

```cpp
double ratio = double(bar->value()) / qMax(1, bar->maximum())
bar->setRange(0, qMax(0, contentHeight - viewportHeight))
bar->setValue(int(ratio * bar->maximum()))
```

这样您看到的内容位置前后大体一致，不会突然跳到底或跳回顶。动态内容同理，列表项增删后忘了重配 range，滚到底剩空白只是表象，更隐蔽的是手柄比例与真实内容脱节，您拖动手柄时“拖了多少”与“内容滚了多少”对不上，因为手柄长度还是拿旧的 pageStep 与 range 算的，出处 qcommonstyle.cpp 第 4114 行。

配步长有两处源码级的事实，咱们摆出来。setSteps 对两个步长都取绝对值再存，出处 qabstractslider.cpp 第 222-228 行，负数存不进去。pageStep 设 0 也走不到除零，maximum 不等于 minimum 时分母是 range 加 0，必然大于零，出处 qcommonstyle.cpp 第 4112-4114 行，真实后果是分子为 0，手柄长度算出 0，被钳到最小值，出处第 4117-4118 行，同时点 groove 的翻页步长也是 0，出处 qabstractslider.cpp 第 591-595 行，整根滚动条失去交互。pageStep 至少给 1，正常场景给一屏的量。

### 滚轮一格走多远，三个数相乘再封顶

您滚一格滚轮，事件最终汇进 scrollByDelta，出处 qabstractslider.cpp 第 669 行起。普通滚动的步数由三个数相乘，QApplication::wheelScrollLines()，默认 3，出处 qplatformtheme.cpp 第 626-627 行，乘上 delta 除以 120 的比例，再乘 singleStep，出处 qabstractslider.cpp 第 686-690 行。singleStep 是 5 的滚动条，一格实际走 15，一格并不等于一个 singleStep。小数零头也不丢，除不尽的部分攒在 offset_accumulated 里等下一个事件（第 695 行），触控板轻拂能积累出一次滚动。单次滚动有封顶，步数夹在正负 pageStep 之间（第 698 行），一格滚不出一页多。按住 Ctrl 或 Shift 再滚，步数直接按整页算（第 678-681 行）。

方向上有一串取反，咱们理一理。水平滚动条的 delta 会被取一次反，出处 qscrollbar.cpp 第 489 行，基类在水平方向也有同款取反，出处 qabstractslider.cpp 第 674-675 行，invertedControls 再决定翻不翻，出处第 714-715 行，滚动条默认 true，出处 qscrollbar.cpp 第 350 行，开篇说的分歧在这儿兑现。还有个小便利，垂直滚轮也能滚水平滚动条，前提是没有同时的水平滚动分量，出处 qscrollbar.cpp 第 479-483 行，那是为了触控板上两个方向一起滚时不打架。

singleStep 的量级咱们按内容挑。设 1 的话，几千像素的内容每格滚 3 像素，太慢，常见做法是给视口高度的二十分之一到十分之一，行高固定的列表给一个行高。设 0 更干脆，步数恒为 0，scrollByDelta 走零步分支直接返回（第 690、701-711 行），滚轮整个失效，源稿那句“滚轮无效”的准确出处就是这段。

### 点 groove 翻一页还自动连发，绝对跳转要 style 放行

咱们从 mousePressEvent 的门口看起，一进门过三道检查，空范围、事件发生时还按着别的键、按下的不是左键，出处 qscrollbar.cpp 第 537-542 行。中键想被受理，得看 SH_ScrollBar_MiddleClickAbsolutePosition 给不给，出处第 531-532、539 行。检查全过，才拿 hitTestComplexControl 问 style，点中了哪个子控件，出处第 544 行。

您点中手柄两侧的空白区，activateControl 把 AddPage 或 SubPage 翻译成 SliderPageStepAdd 或 Sub，出处第 227-232 行，triggerAction 拿 pageStep 加减值，出处 qabstractslider.cpp 第 591-595 行。按住不放还有连发，动作被挂上 repeatAction（qscrollbar.cpp 第 249-251 行），首延 500 毫秒，之后每 50 毫秒一发（第 569、580-581 行）。

“点哪跳哪”的绝对跳转不是默认行为。mousePressEvent 里确实有这个分支（第 558-568 行），但要 hint 放行：左键要 SH_ScrollBar_LeftClickAbsolutePosition，QCommonStyle 默认 false（qcommonstyle.cpp 第 5447 行，落在第 5458 行返回 false 的大组里），中键要 SH_ScrollBar_MiddleClickAbsolutePosition，common 同样 false（第 5424 行同组）。笔者读到 Fusion 的 styleHint 才发现例外，它对中键这个 hint 返回 1（qfusionstyle.cpp 第 3389、3398 行），Fusion 桌面上中键点空白就是直接跳。对照 [3.31 QSlider 进阶](31-qslider)，滑条把绝对跳转固定给了中键、页步进固定给了左键，出处 qcommonstyle.cpp 第 5075-5080 行，滚动条这边把两个都交给 style 表决，默认全关。

拖手柄维持的是抓取点。按下时 clickOffset 记下按点相对手柄左上角的偏移（第 553-556 行），move 时鼠标坐标减掉这个偏移再换算（第 620-622 行），您按在边缘拖起来就还是边缘跟手。拖远了还有回弹，PM_MaximumDragDistance 大于等于 0 时，鼠标离控件超出这个距离，位置弹回 snapBackPosition（第 623-629 行）。换算函数是 pixelPosToRangeValue，跨度取 groove 长度减一个手柄长（第 676-686 行），映射交给 QStyle::sliderValueFromPosition（第 688-689 行），与 31 篇滑条那套同构。

### 空范围它不自己躲，收起它的是 QAbstractScrollArea

源稿有个说法要改，它说 setRange(0, 0) 之后部分 style 会把滚动条整个隐藏。咱们把源码翻遍，QScrollBar 没有隐藏自己的路径，空范围时它对鼠标装死（mousePressEvent 门口短路，qscrollbar.cpp 第 537-542 行），画出来是撑满的手柄（qcommonstyle.cpp 第 4121-4122 行），控件仍在原地。收起滚动条的是 QAbstractScrollArea，布局时按策略判断，ScrollBarAsNeeded 下的条件是 minimum 小于 maximum，出处 qabstractscrollarea.cpp 第 302-311 行，不满足就 setVisible(false) 把滚动条容器收掉，出处第 407-408 行。

所以“滚动条一消失布局抖一下”的场景，动手的是滚动区域的策略，style 只是照常画。您独立使用 QScrollBar 自己搭布局，它不会消失，除非您自己 setVisible。想按内容量控制显隐，听 rangeChanged 比监听 resize 稳，范围一空就按自己的布局策略处理，别等控件替您决定。

### QSS 换皮不换骨架，min-height 落在钳位下限上

QScrollBar::paintEvent 一笔都不自己画，构造 option、填上 SC_All，交给 drawComplexControl，出处 qscrollbar.cpp 第 504-519 行。QSS 的接管比您想的深，QStyleSheetStyle 对 groove 与手柄，另有一套 subControlRect 分支，groove 矩形按 QSS 规则算（qstylesheetstyle.cpp 第 6025-6035 行），手柄长度在这个 groove 上重新跑一遍同款公式与钳位，出处第 6036-6048 行。皮换了，骨架没换，pageStep 与 range 该怎么联动还怎么联动。

手柄的 min-height 有正式的落点。QSS 路径下 PM_ScrollBarSliderMin 直接取值，取的是 handle 规则的 minimumSize（第 5168-5175 行），您写 min-height 就是在给钳位下限赋值。几行示意，每块只放一条声明，真实样式表里照常补分隔符：

```css
QScrollBar:vertical { width: 12px }
QScrollBar::handle:vertical { min-height: 30px }
QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical { height: 0px }
```

您想动公式本身，QSS 够不着，得用 QProxyStyle 重写 subControlRect，或改 pixelMetric。子控件的名单您记下来够用：groove 是槽，handle 是手柄，add-line 与 sub-line 是两端按钮，add-page 与 sub-page 是手柄两侧的空白，QSS 里按名分别定制。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QScrollBar 与 QAbstractSlider 都在 QtWidgets，链接 Qt6::Widgets 即可。

[Qt 文档 · QScrollBar](https://doc.qt.io/qt-6/qscrollbar.html) -- 滚动条控件，document length 等式与子控件的说明在这页

[Qt 文档 · QAbstractSlider](https://doc.qt.io/qt-6/qabstractslider.html) -- 抽象基类，range、两档步长与 triggerAction 的定义

[Qt 文档 · QScrollArea](https://doc.qt.io/qt-6/qscrollarea.html) -- 滚动区域容器，ScrollBarAsNeeded 策略与滚动条显隐的归属

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- subControlRect 与 pixelMetric 的正式说明

[Qt 文档 · QProxyStyle](https://doc.qt.io/qt-6/qproxystyle.html) -- 样式代理，改 PM_ScrollBarSliderMin 的入口

---

滚动条认完，QAbstractSlider 家族还剩最后一站，[3.33 QDial 进阶](33-qdial) 的圆形表盘等着咱们给整个家族收尾。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/32-qscrollbar-advanced/，可执行文件 32-qscrollbar-advanced）。窗口分三块，四只输入框调参数（slider_size_demo.cpp 第 58-114 行），中间一根固定 300 像素高的竖滚动条（第 129-131 行），底下公式区实时代入计算（第 172-271 行），默认 max 100、pageStep 20、singleStep 5，出处第 25、28、31 行。

实验走三步。第一步把 max 拉到 5000，公式区按 pageStep 乘 300、再除以 range 加 pageStep，算出 1 像素（第 220 行），窗口里的手柄却留着一小截，那是 style 的最小值在兜底，Fusion 是 26 像素（qfusionstyle.cpp 第 2759-2761 行），common 是 9（qcommonstyle.cpp 第 4536-4538 行），公式区“小于 20 像素”的警告线（第 236-239 行）只是演示阈值，真实下限以您桌面的 style 为准。第二步把 pageStep 调到 400，range 还是 100，手柄占到 groove 的八成，警告提示“手柄几乎撑满、滚动空间极小”（第 245-251 行），触发条件是 pageStep 不小于 range，这就是内容比视口大不了多少时的样子。第三步把 pageStep 归回 20，singleStep 调到 50，警告说方向键步进比点 groove 还大（第 253-258 行），然后您在滚动条上滚一格滚轮，步数 3 乘 50 算出 150，被 pageStep 封顶截回 20，封顶的出处就是 qabstractslider.cpp 第 698 行的 qBound，一格滚不出一页。

完成标准照旧。手柄长短由谁定、钳位在源码哪两行，您说得清。pageStep 设 0 与 singleStep 设 0 各废掉哪条交互，您能分开报。resize 跳动的两个来路与比例恢复的写法，您拿得出来。
