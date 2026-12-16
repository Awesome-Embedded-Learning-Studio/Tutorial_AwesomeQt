---
title: "QFrame：可视框架基类"
description: "QFrame 在 Qt 控件体系中的定位很特殊——它既是 QWidget 的直接子类，也是 QLabel、QListView、QTableWidget、QTextEdit 等一大批常用控件的祖先类。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QFrame：可视框架基类


## 1. 前言 / 为什么你需要搞懂 QFrame

QFrame 在 Qt 控件体系中的定位很特殊——它既是 QWidget 的直接子类，也是 QLabel、QListView、QTableWidget、QTextEdit 等一大批常用控件的祖先类。QFrame 存在的意义，是在 QWidget 的基础上增加了一层"可视边框"能力：它可以在控件周围绘制各种风格的边框（盒形、面板、阴影效果），也可以直接作为水平线或垂直线分隔线来使用。我们在界面上看到的那些带凸起/凹入效果的分组框、带立体边框的文本框、以及菜单栏和工具栏之间的细线分隔符，底层都是 QFrame 的边框绘制机制在工作。

很多初学者对 QFrame 的印象停留在"用来画分隔线"或者"给控件套个框"上，这没有错但远远不够。QFrame 的边框系统由 Shape（形状）和 Shadow（阴影）两个维度构成，配合 lineWidth 和 midLineWidth 两个宽度参数，可以组合出非常丰富的视觉效果。更重要的是，由于 QFrame 是很多控件的基类，你在 QLabel、QGroupBox、QStackedWidget 等控件上调用的 `setFrameShape()` 和 `setFrameShadow()` 方法，全部来自 QFrame 的继承。搞懂 QFrame 的边框系统，就等于搞懂了 Qt 中一大类控件的边框控制方式。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QFrame 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QFrame 的边框绘制在不同平台上的表现基本一致——它使用 QPainter 在 `paintEvent` 中绘制边框，而不是依赖系统的原生边框绘制，所以你不用担心跨平台的视觉差异。不过有一点需要了解：当你给 QFrame 设置了 QSS（Qt 样式表）的 border 属性时，QSS 的边框会覆盖 QFrame 自身的边框绘制。换句话说，QSS 和 QFrame 的原生边框系统是互斥的，不能同时生效。

## 3. 核心概念讲解

### 3.1 QFrame::Shape——边框形状

QFrame::Shape 枚举定义了边框的几何形状，它决定了边框"长什么样"。我们来逐个梳理常用的 Shape 值。

`QFrame::NoFrame` 表示不绘制任何边框。这是 QFrame 子控件的默认值——比如 QLabel 默认就是无边框的，你在界面上看到的 QLabel 没有任何边线包围，就是因为它默认用了 `NoFrame`。如果你需要在代码中动态切换边框的显示与隐藏，把 shape 设为 `NoFrame` 等价于"关掉边框"。

`QFrame::Box` 绘制一个完整的矩形边框——四条边都有边线。边框的视觉效果由 Shadow（阴影）属性决定：配合 `Raised` 就是凸起的矩形框，配合 `Sunken` 就是凹入的矩形框，配合 `Plain` 就是平面的矩形框。Box 是最"完整"的边框形式，适合需要明确包围一个区域的场景，比如围绕一组控件画一个容器框。

`QFrame::Panel` 绘制一个面板风格的边框。和 Box 的区别在于视觉表现不同——Panel 的边框渲染更"薄"，通常只在一个方向上产生立体感（凸起或凹入），而 Box 的四条边都有立体的边线。Panel 适合做内容区域的容器边框，比如一个图片查看器的边框、一个状态面板的边框。

`QFrame::StyledPanel` 让 QFrame 使用当前应用程序风格的默认面板样式来绘制边框。这是最"省心"的选择——它会在 Windows 上自动使用 Windows 风格的面板，在 macOS 上使用 macOS 风格的面板，在 Linux 上使用当前主题的面板。如果你不确定该用哪种 Shape，`StyledPanel` 是最安全的选择。

`QFrame::HLine` 绘制一条水平线，没有任何边框——就只是一条横线。这个 Shape 把 QFrame 变成了一个纯粹的水平分隔线控件，常用于菜单中分隔不同功能组，或者在界面上分隔不同的区域。水平线的高度通常设为 2-3 像素就够了，宽度由布局管理器自动拉伸。

`QFrame::VLine` 绘制一条垂直线，和 `HLine` 类似但方向不同。常用于工具栏中分隔不同的按钮组，或者在水平布局中分隔不同的区域。垂直线的宽度通常也设为 2-3 像素。

`QFrame::WinPanel` 绘制 Windows 风格的面板边框。这个值在 Qt 6 中已经不推荐使用了——它的视觉效果是为 Windows 95/98 时代设计的，在现代操作系统上看起来会很过时。建议使用 `StyledPanel` 代替。

```cpp
// 各种 Shape 的示例
auto *boxFrame = new QFrame();
boxFrame->setFrameShape(QFrame::Box);
boxFrame->setFrameShadow(QFrame::Raised);
boxFrame->setLineWidth(2);

auto *panelFrame = new QFrame();
panelFrame->setFrameShape(QFrame::Panel);
panelFrame->setFrameShadow(QFrame::Sunken);
panelFrame->setLineWidth(2);

auto *styledFrame = new QFrame();
styledFrame->setFrameShape(QFrame::StyledPanel);

// 水平分隔线
auto *hSeparator = new QFrame();
hSeparator->setFrameShape(QFrame::HLine);
hSeparator->setFrameShadow(QFrame::Sunken);
hSeparator->setFixedHeight(2);
```

### 3.2 QFrame::Shadow——边框阴影效果

QFrame::Shadow 枚举定义了边框的立体感效果，它和 Shape 配合使用，共同决定边框的最终视觉表现。Shadow 有三个值。

`QFrame::Raised` 让边框呈现凸起效果。凸起的边框看起来像是控件从背景表面"抬起来"了一样——顶部和左侧的边线颜色较浅（模拟光照），底部和右侧的边线颜色较深（模拟阴影）。这种效果在传统的桌面应用界面中大量使用，特别是在 Windows 的经典主题下，按钮和面板的凸起效果就是靠这种机制实现的。

`QFrame::Sunken` 让边框呈现凹入效果。和凸起正好相反——顶部和左侧的边线颜色较深，底部和右侧的边线颜色较浅，看起来像是控件被"按进"了背景表面。凹入效果通常用于需要"嵌入感"的控件，比如文本输入框、只读的显示区域。

`QFrame::Plain` 绘制平面边框，没有任何立体效果。四条边线都是相同颜色的实线。这种风格在现代扁平化界面设计中最为常用——它简洁、干净，没有多余的装饰。配合 QSS 的 border 属性，Plain 风格可以轻松实现各种自定义颜色的平面边框。

```cpp
auto *raised = new QFrame();
raised->setFrameShape(QFrame::Panel);
raised->setFrameShadow(QFrame::Raised);
raised->setLineWidth(2);
// 看起来像凸起的面板

auto *sunken = new QFrame();
sunken->setFrameShape(QFrame::Panel);
sunken->setFrameShadow(QFrame::Sunken);
sunken->setLineWidth(2);
// 看起来像凹入的面板

auto *plain = new QFrame();
plain->setFrameShape(QFrame::Panel);
plain->setFrameShadow(QFrame::Plain);
plain->setLineWidth(2);
// 平面的面板，没有立体效果
```

Shape 和 Shadow 的组合效果可以总结为：Shape 决定边框的几何结构（矩形/面板/线条），Shadow 决定边框的光影效果（凸起/凹入/平面）。两者的组合构成了 QFrame 边框系统的全部视觉表达。在实际开发中，`StyledPanel` + `Raised` 或者 `Panel` + `Sunken` 是最常用的两种组合。

### 3.3 水平线与垂直线：HLine / VLine

QFrame 作为分隔线使用是它最简单也最常见的用法之一。你只需要设置 `setFrameShape(QFrame::HLine)` 或 `setFrameShape(QFrame::VLine)`，QFrame 就会把自己变成一条水平或垂直的线条。通常配合 `Sunken` 阴影效果来使用，这样线条看起来有微妙的凹入感，比平面线条更有层次。

水平分隔线在垂直布局中特别常用。比如你有一个 QVBoxLayout 管理的界面，上方是导航区域，下方是内容区域，中间可以用一条 HLine 来做视觉分隔。在 QMenu 中，`addSeparator()` 底层也是创建一个 HLine 的 QFrame。在工具栏（QToolBar）中，`addSeparator()` 则创建一个 VLine 的 QFrame。

```cpp
auto *layout = new QVBoxLayout();

// 上方区域
layout->addWidget(new QLabel("导航区域"));

// 水平分隔线
auto *separator = new QFrame();
separator->setFrameShape(QFrame::HLine);
separator->setFrameShadow(QFrame::Sunken);
separator->setFixedHeight(2);
layout->addWidget(separator);

// 下方区域
layout->addWidget(new QLabel("内容区域"));
```

分隔线的粗细由 `lineWidth` 控制，通常 1-2 像素就够了。如果你希望更粗的分隔线，可以增加到 3-4 像素，但超过 4 像素在视觉上就会显得太粗重了。分隔线的颜色不可直接通过 QFrame 的 API 设置——它由当前的应用风格（QStyle）决定。如果你需要自定义分隔线的颜色，可以使用 QSS：`separator->setStyleSheet("background-color: #CCCCCC;");`，或者直接不用 QFrame 而是用一个固定高度的 QWidget 配合背景色来实现。

### 3.4 lineWidth / midLineWidth：边框宽度控制

QFrame 提供了两个宽度属性来精细控制边框的粗细：`lineWidth` 和 `midLineWidth`。

`setLineWidth(int)` 设置外边框线条的宽度，单位是像素，默认值为 1。这个值直接影响边框看起来有多"粗"。在凸起和凹入模式下，lineWidth 控制的是浅色边线和深色边线各自的宽度——如果 lineWidth 是 2，那么浅色边线是 2 像素，深色边线也是 2 像素，整个边框的总宽度就是 4 像素。

`setMidLineWidth(int)` 设置中间线的宽度，默认值为 0（不绘制中间线）。中间线只在凸起（Raised）和凹入（Sunken）模式下有效——它在浅色边线和深色边线之间绘制一条额外的线条，颜色介于浅色和深色之间。这个属性主要用于创建更"厚实"的立体效果，比如经典的 Windows 工具栏按钮那种中间有一条细线的凸起效果。

```cpp
// 标准的 1 像素凸起边框
auto *thin = new QFrame();
thin->setFrameShape(QFrame::Panel);
thin->setFrameShadow(QFrame::Raised);
thin->setLineWidth(1);       // 外边框 1 像素
thin->setMidLineWidth(0);    // 无中间线

// 厚实的 2+1+2 凸起边框
auto *thick = new QFrame();
thick->setFrameShape(QFrame::Panel);
thick->setFrameShadow(QFrame::Raised);
thick->setLineWidth(2);      // 外边框 2 像素（上下各 2）
thick->setMidLineWidth(1);   // 中间线 1 像素
// 总边框宽度：2 + 1 + 2 = 5 像素（每侧）
```

你可能会问：这些宽度值在实际开发中怎么选择？答案是大部分情况下你只需要用默认的 lineWidth = 1 就够了。如果你在做传统风格的界面（仿 Windows 经典风格），lineWidth = 2 配合 midLineWidth = 1 可以做出经典的厚实凸起效果。如果你在做现代扁平化界面，直接用 `StyledPanel` + `Plain` + lineWidth = 1，或者干脆不用 QFrame 的边框而用 QSS 来控制。

最后说一个容易忽略的细节：QFrame 的边框是绘制在控件的客户区内部的，不是向外扩展的。也就是说，如果你给一个 200x100 的 QFrame 设了 lineWidth = 5 的边框，控件的总大小还是 200x100，但内容区域会被边框挤占，变成 190x90（每侧被挤掉 5 像素）。这和 CSS 的 `box-sizing: border-box` 行为一致。如果你需要计算内容区域的大小，可以用 `contentsRect()` 方法获取。

## 4. 踩坑预防

第一个坑是 QSS 和 QFrame 原生边框系统的冲突。当你给一个 QFrame（或其子类）设置了 QSS 的 `border` 属性时，QSS 会完全接管边框的绘制，QFrame 自身的 `setFrameShape()`、`setFrameShadow()`、`setLineWidth()` 设置全部失效。这两个系统是互斥的，不能叠加使用。如果你发现调了 `setFrameShape(QFrame::Box)` 但边框没出来，先检查一下是不是 QSS 覆盖了。

第二个坑是 HLine / VLine 分隔线在布局中的尺寸策略。水平分隔线（HLine）的高度被 `setFixedHeight(2)` 固定后，它在垂直布局中的宽度会自动拉伸到占满可用空间——这是正常行为。但如果你把 HLine 放进一个 QHBoxLayout 而不是 QVBoxLayout，它的高度被固定但宽度只有默认的很小值，看起来可能不是你期望的效果。确保分隔线放在对应方向的布局中：HLine 放 QVBoxLayout，VLine 放 QHBoxLayout。

第三个坑是 `QFrame::WinPanel` 的过时问题。在 Qt 6 的文档中，`WinPanel` 被标记为"提供是为了兼容旧代码"。它的视觉效果在现代操作系统上非常突兀——那个厚实的 Windows 95 风格的凹入面板在现代扁平化界面中格格不入。建议始终使用 `StyledPanel` 来替代 `WinPanel`，`StyledPanel` 会自动适配当前平台的风格。

第四个坑是边框宽度对内容区域的影响容易被忽略。由于 QFrame 的边框是绘制在客户区内部的，lineWidth = 3 意味着每侧有 3 像素被边框占据，总共 6 像素。如果你在 QFrame 内部用布局管理器放置子控件，布局管理器会自动把内容约束在 `contentsRect()` 内，所以子控件不会和边框重叠。但如果你手动用 `setGeometry()` 定位子控件，就需要自己计算 `contentsRect()` 的偏移。

第五个坑是在 Qt Designer / Qt Creator 的设计器中设置 QFrame 属性后，代码中又设置了不同的值。设计器生成的 `setupUi()` 代码会设置 QFrame 的 frameShape、frameShadow、lineWidth 等属性，如果你在构造函数中再次设置，后面的设置会覆盖前面的。建议二选一——要么全在代码中设置，要么全在设计器中设置。

## 5. 练习项目

我们来做一个综合练习：创建一个窗口，展示 QFrame 各种边框效果的对比。窗口使用 QGridLayout，在网格中放置 9 个 QFrame，分别展示三种 Shape（Box / Panel / StyledPanel）和三种 Shadow（Raised / Sunken / Plain）的组合。每个 QFrame 内部放一个 QLabel 说明当前组合。在网格上方放置一条 HLine 作为标题和内容的分隔线。在网格下方放置一个控制面板，包含两个 QSpinBox 用于动态调整 lineWidth（范围 0-10）和 midLineWidth（范围 0-5），修改后所有 9 个 QFrame 的边框宽度同步更新。窗口右下角放一个 VLine 作为垂直分隔，分隔控制面板和其他信息。

几个提示：QGridLayout 用 `addWidget(widget, row, col)` 来定位，9 个 QFrame 放在 3x3 网格中；QSpinBox 的 `valueChanged` 信号连接到一个 lambda，遍历所有演示 QFrame 并调用 `setLineWidth()` / `setMidLineWidth()`；HLine 分隔线用 `setFrameShape(QFrame::HLine)` + `setFixedHeight(2)`。

## 6. 官方文档参考链接

[Qt 文档 · QFrame](https://doc.qt.io/qt-6/qframe.html) -- QFrame 可视框架基类

[Qt 文档 · QFrame::Shape](https://doc.qt.io/qt-6/qframe.html#Shape-enum) -- 边框形状枚举

[Qt 文档 · QFrame::Shadow](https://doc.qt.io/qt-6/qframe.html#Shadow-enum) -- 边框阴影枚举

[Qt 文档 · QLabel](https://doc.qt.io/qt-6/qlabel.html) -- QLabel 继承自 QFrame

[Qt 文档 · QGroupBox](https://doc.qt.io/qt-6/qgroupbox.html) -- QGroupBox 也继承自 QFrame

---

到这里，QFrame 的边框系统你就搞清楚了。Shape 决定边框的几何形态（矩形框/面板/分隔线），Shadow 决定边框的立体效果（凸起/凹入/平面），lineWidth 和 midLineWidth 精细控制边框粗细，HLine/VLine 直接把 QFrame 变成分隔线。这些能力不仅属于 QFrame 自身——通过继承，它们同样适用于 QLabel、QGroupBox、QStackedWidget 等一大批控件。下次你在界面上需要画边框或分隔线的时候，不用再犹豫用什么控件了，QFrame 就是为此而生的。

## 进阶：QFrame 基类进阶


入门篇 QFrame 基础 把 Shape、Shadow、lineWidth、HLine 分隔线这些边框属性都调了一遍，拿 QFrame 套个框、画条线，那些知识够用。控件基类部分走到第三篇，咱们看 QLabel、QStackedWidget、QScrollArea 共同的祖先 QFrame，边框的形状、立体感、线宽参数由它统一管着，上面那些控件用的 setFrameShape() 和 setFrameShadow() 也全是从它继承来的。

平时拿现成子类用，边框跟着应用风格走，咱们感觉不到它的存在。一旦继承 QFrame 或其子类做定制绘制，三个场面就会把人问住。咱们重写了 paintEvent，边框不画了。给卡片加 QGraphicsDropShadowEffect，阴影被父控件切掉一半。frameRect 和 contentsRect 谁套着谁，一算子控件的位置就露馅。三个场面各有各的病根，本篇讲明白四件事：边框到底由谁画，frameRect 与 contentsRect 怎么从属，卡片阴影为什么被裁、怎么留边，完全接管边框绘制时要注意什么。

### 边框不是 QFrame 自己画的：paintEvent 只负责打包交货

QFrame::paintEvent 的实现非常短，咱们翻开 qframe.cpp 就能数完，起一个 QStylePainter，调一次 drawFrame()。drawFrame 里构建一个 QStyleOptionFrame，initStyleOption 把 frameShape、lineWidth、midLineWidth 填进去，Shadow 转成 State_Raised 或 State_Sunken 状态位，最后 style()->drawControl(QStyle::CE_ShapedFrame, ...) 把绘制交给当前应用风格。具体落点咱们在 QCommonStyle 里也看得到，StyledPanel 分支转进 drawPrimitive(QStyle::PE_Frame)，Box 和 Panel 分支不经它，直接调 qDrawShadeRect、qDrawShadePanel，Shadow 取 Plain 时这两支都换成 qDrawPlainRect，画的是单色平边框。QFrame 自己不画边框，只负责打包交货，画笔始终在 QStyle 手里。

咱们可能会问，重写自己的 paintEvent，跟基类画边框有什么相干。QFrame 的边框全在基类 paintEvent 里画，咱们不调它，QStyle 就永远收不到那次绘制请求，边框不会出现，什么 Shape 都一样，StyledPanel 不是特例。还有一种顺序也吃亏，咱们先画自己的内容再调基类，内容就会被边框压住，因为 QStyle 拿到的绘制矩形是整个 frameRect，立体边框的线条就落在先画好的内容上面：

```cpp
void MyFrame::paintEvent(QPaintEvent *event)
{
    QPainter painter(this);
    // 先画自定义内容
    painter.fillRect(rect(), QColor("#F5F5F5"));
    draw_custom_content(&painter);

    // 再让 QFrame 画边框——边框会覆盖在内容上方
    QFrame::paintEvent(event);
}
```

要同时保住边框和自定义内容，做法是让基类 paintEvent 先跑，咱们再画自己的内容，并且收在 contentsRect 之内。contentsRect 是 frameRect 扣掉四周边框宽度之后的区域，顺序反了是边框压内容，画出去是内容压边框，两头都难看。

### frameRect 套着 contentsRect：宽度折进了 contentsMargins

frameRect 是 QFrame 整个控件的矩形，默认等于控件自身的 rect()。contentsRect 是去掉边框之后的内容区域，等于 frameRect 四周各扣一圈边框宽度。咱们拿手算对照一遍：

```cpp
// contentsRect 的等价手动计算
int fw = frameWidth();  // Box + Raised/Sunken 时成立，Panel 恒为 lineWidth（见下表）
QRect content = rect().adjusted(fw, fw, -fw, -fw);
// 这等价于 contentsRect()
```

frameWidth() 的返回值跟着 Shape 与 Shadow 的组合走，咱们把 QCommonStyle 里 SE_ShapedFrameContents 分支（QStyle 计算内容区收进去多少的入口）整理成表：

| Shape 与 Shadow 组合 | frameWidth() |
| -------- | -------- |
| NoFrame（Shadow 任意） | 0 |
| Box + Plain | lineWidth |
| Box + Raised / Sunken | lineWidth * 2 + midLineWidth |
| Panel（Shadow 任意） | lineWidth |
| StyledPanel | 由当前 QStyle 决定 |

StyledPanel 不吃线性公式，宽度由当前风格报出来，换一个 QStyle 数值就可能变。所以自己手算很容易在 StyledPanel 或者换风格之后算错，笔者的习惯是直接调 contentsRect()，不跟公式较劲。

机制里还有一层值得看。qframe.cpp 里 updateFrameWidth 算完四边宽度，setFrameRect 转头就把它们写进了 QWidget 的 setContentsMargins，布局管理器随后拿到的 contentsRect 已经扣掉了边框。所以在 QFrame 里用布局放子控件，咱们只管把控件塞进布局，子控件自动落在边框内侧。手动 setGeometry 没有这层保护，子控件和边框重叠的错位都是这么来的。

#### 一道思考题：inner 落在哪、多大

咱们看一段配置代码，您先自己算一遍：

```cpp
auto *frame = new QFrame();
frame->setFrameShape(QFrame::Box);
frame->setFrameShadow(QFrame::Raised);
frame->setLineWidth(3);
frame->setMidLineWidth(1);
frame->setFixedSize(200, 100);

auto *inner = new QWidget(frame);
inner->setGeometry(frame->contentsRect());
```

一步步推。Box 配 Raised，每侧边框带是 lineWidth 加 midLineWidth 再加 lineWidth，3 + 1 + 3 = 7，frameWidth() 报 7。contentsRect 因此是 (7, 7, 186, 86)，200 减两侧共 14 得 186，100 减 14 得 86，inner 拿到的正是它。您留意 contentsRect 返回的 x 和 y 是边框的偏移量，不从 (0, 0) 开始，要是图省事写 setGeometry(0, 0, contentsRect().width(), contentsRect().height())，inner 的左上角就和边框叠上了。要么整块用 contentsRect()，要么交给布局管理器自动约束。

### 阴影卡片：效果画在控件 rect 外面，裁剪只认父控件的 rect

现代 UI 里卡片很流行，带圆角和阴影的容器面板，内容放在里面。QFrame 配合 QGraphicsDropShadowEffect 是常见方案，咱们把典型配置摆出来：

```cpp
auto *card = new QFrame(parent);
card->setFrameShape(QFrame::StyledPanel);
card->setStyleSheet("QFrame { background: white; border-radius: 8px; }");

auto *shadow = new QGraphicsDropShadowEffect(card);
shadow->setBlurRadius(20);
shadow->setOffset(0, 4);
shadow->setColor(QColor(0, 0, 0, 60));
card->setGraphicsEffect(shadow);
// 如果父控件的布局没有给 card 留至少 24px 的 margin，阴影会被裁掉
```

QGraphicsDropShadowEffect 在控件周围绘制一幅模糊的阴影图像，绘制区域会超出控件自身的 rect。咱们拿 200x100 的 QFrame 加偏移 0、模糊半径 20 的阴影算，实际绘制区域约 240x140。问题出在裁剪上，QWidget 默认把子控件的绘制裁剪在自身 rect 之内，父控件的布局要是没给卡片留够边距，阴影的边缘就会被硬切出一道笔直的边。解决方向是给父控件的布局留足 margin，至少等于 blurRadius 加 offset 的绝对值。用 QScrollArea 当父容器时还得再加一手，给视口调 setViewportMargins()，因为 QScrollArea 的视口裁剪独立于布局，光给布局设 margin 不够。

还有性能一面要您留意。QGraphicsDropShadowEffect 在控件每次重绘时都要做一次模糊运算，界面上几十个带阴影的卡片一起滚动或做动画，可能掉帧。大量重复的卡片场景，更高效的做法是在 paintEvent 里用 QPainter 手绘阴影。想从 CSS 抄近路、给 QSS 写个 box-shadow 是走不通的，Qt 的样式表引擎从不解析这个属性，写上去只换来运行时一条 Unknown property 的告警，阴影不会出现。阴影可走的始终是 QGraphicsDropShadowEffect 和手绘这两条路，正是本篇摆在一起讲的。

配套示例把两条路都做出来了，文件在 examples/advanced/03-qtwidgets/13-qframe-base-advanced/，可执行文件 13-qframe-base-advanced。窗口里摆着两排卡片，上排卡片 A、B 走手绘，下排卡片 C 走特效。两排用的都是 ShadowCard，示例里继承 QFrame 的自定义卡片类，一个类提供 Manual 与 DropEffect 两种模式。Manual 模式走手绘，构造函数设 NoFrame，paintEvent 里从贴着卡片的那圈矩形起，一层层向外铺 18 层半透明圆角矩形，层层叠上来之后越靠近卡片越暗，向外渐渐变淡，叠出柔和阴影，卡片本体和内容都收在预留的内边距里，阴影整体落在控件自己的 rect 内，父布局一点边都不用留。DropEffect 模式走特效，StyledPanel 配 blurRadius 20、offset (0, 6)，main.cpp 给卡片 C 所在的行留了 30 像素的左 margin，盖过 20 加 6 的外溢量。咱们做两个实验。把 main.cpp 里 effectRow（下排那一行）的 setContentsMargins(30, 10, 30, 10) 改成 (0, 10, 0, 10) 重新编译，卡片 C 左侧的阴影贴着窗口边缘被切齐，改回去又完整了。再把 manualRow（上排那一行）的 margin 也改成 0，卡片 A、B 的阴影纹丝不动，手绘的阴影不出自己的 rect，天生不怕裁。两条路的取舍，跑一遍就摸清了。

### 完全接管边框：NoFrame 给自绘让路

要做渐变边框、虚线边框、带图标的边框，Shape 体系给不了，咱们可以自己构建 QStyleOptionFrame 调 drawPrimitive，也可以干脆全部自己画：

```cpp
void GradientFrame::paintEvent(QPaintEvent *)
{
    QPainter painter(this);
    painter.setRenderHint(QPainter::Antialiasing);

    // 自己画一个渐变边框，跳过 QFrame 默认的边框绘制
    QLinearGradient gradient(0, 0, width(), height());
    gradient.setColorAt(0.0, QColor("#667eea"));
    gradient.setColorAt(1.0, QColor("#764ba2"));

    int fw = 3;  // 自定义边框宽度
    QPen pen(QBrush(gradient), fw);
    painter.setPen(pen);
    painter.setBrush(Qt::NoBrush);
    painter.drawRoundedRect(rect().adjusted(fw/2, fw/2, -fw/2, -fw/2), 8, 8);
}
```

这么写就把 QFrame 的 Shape/Shadow 系统整个绕过去了，setFrameShape、setFrameShadow 都不必再调，边框的视觉完全由 paintEvent 决定。选自绘的话，建议把 frameShape 设成 NoFrame，QFrame 基类的 paintEvent 不会画任何东西，不会和自定义绘制冲突，然后重写 paintEvent 只画自己的内容。此时不调用 QFrame::paintEvent 也不碍事，NoFrame 之下它本来就没有边框可画，要保边框时调的才是它，前文那条先基类后内容的顺序说的就是这一层。至于 QWidget::paintEvent，咱们翻开 qwidget.cpp 就能看到，默认实现是空的，调不调都不影响样式表背景。背景走的是另一条通道，样式表给控件挂上 WA_StyledBackground，绘制在 paint 事件分发之前就由样式完成了，跟这一次调用不相干。

自绘这条线还能走得更远。圆角边框的 QPainterPath 画法、把阴影缓存进 QPixmap 省掉重复绘制、卡片容器的布局细节，加上成套的组合示例，咱们都放在 [3.45 QFrame 进阶](../../legacy/advanced/03-qtwidgets/45-qframe-advanced)，本篇守住基类机制，样式细节那边接着展开。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QFrame 在 QtWidgets 模块，QPainter 与 QGraphicsEffect 来自 QtGui，QStyle::drawPrimitive 相关代码需包含 <QStyle> 和 <QStyleOptionFrame> 头文件，示例在桌面平台上行为一致。

[Qt 文档 · QFrame](https://doc.qt.io/qt-6/qframe.html) -- QFrame 可视框架基类，frameRect/contentsRect/frameWidth 接口

[Qt 文档 · QGraphicsDropShadowEffect](https://doc.qt.io/qt-6/qgraphicsdropshadoweffect.html) -- 阴影特效类，blurRadius/offset/color 属性

[Qt 文档 · QStyle::drawPrimitive](https://doc.qt.io/qt-6/qstyle.html#drawPrimitive) -- QStyle 原始绘制接口，PE_Frame 元素

[Qt 文档 · QStyleOptionFrame](https://doc.qt.io/qt-6/qstyleoptionframe.html) -- 帧绘制参数包，lineWidth/midLineWidth/features

---

QFrame 的边框咱们看到底了：绘制权在 QStyle 手里，边框宽度折在 contentsMargins 里，阴影外溢要靠父容器腾地方。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/13-qframe-base-advanced/，可执行文件 13-qframe-base-advanced）完整玩一轮。上排卡片 A、B 是手绘阴影，下排卡片 C 是特效阴影，上下两排对比着放，质感差别一眼可见。再把 shadow_card.cpp 顶部的 kShadowBlur 从 18 改到 40 重新编译，手绘阴影扩散得更宽，内容区跟着往里收，阴影宽度和内容留白的联动就看明白了，看完记得改回去。下一篇 [3.14 QAbstractScrollArea 基类进阶](14-qabstractscrollarea-base) 讲 QScrollArea、QTextEdit、QAbstractItemView 的共同基类，从两个滚动区的联动同步讲起，再到视口坐标与内容坐标的换算、滚动条策略切换时视口宽度的变化。
