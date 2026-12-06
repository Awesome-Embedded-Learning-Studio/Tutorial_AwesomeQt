---
title: "布局系统"
description: "最最开始的时候，我是真的会以为GUI编程中，控件的排列是靠手动算每个控件的 x、y 坐标，然后用 move() 和 resize() 把它们摆到指定位置（艹，想想就抽象是不是？）。"
---


# 布局系统


## 1. 前言 / 为什么需要布局管理器

最最开始的时候，我是真的会以为GUI编程中，控件的排列是靠手动算每个控件的 x、y 坐标，然后用 `move()` 和 `resize()` 把它们摆到指定位置（艹，想想就抽象是不是？）。窗口大小写死 800x600（你别说，你真别说我真接受过Qt项目一瞅窗口大小写死的，但是实际上真的只是写代码的不知道Layout这个东西。。。），看起来还行。然后用户把窗口一拉大——所有控件还是挤在左上角，右边一大片空白，丑到没法看。更要命的是不同系统的字体大小不一样，Windows 上排版正常，到了 Linux 上文字就溢出了。

后来才知道，Qt 有一整套布局管理器专门解决这些问题。布局管理器的核心思想很简单：你告诉它控件之间的相对关系——"这个按钮在左边的标签旁边"、"这些控件从上到下排列"——然后布局管理器会根据窗口的实际大小自动计算每个控件的位置和尺寸。窗口拉大，控件跟着变大；窗口缩小，控件自动收缩。不同平台、不同字体、不同 DPI 之下，界面都能保持合理的比例。

Qt 提供了四种常用的布局管理器：QHBoxLayout 做水平排列、QVBoxLayout 做垂直排列、QGridLayout 做网格排列、QFormLayout 做表单排列。还有一个 QStackedLayout 用于多页面切换。这五个加上 stretch 和 spacing 的调节手段，基本覆盖了你能见到的所有界面排版需求。

## 2. 环境说明

本篇代码适用于 Qt 6.5+ 版本，CMake 3.26+，C++17 或更高标准。所有布局类都在 QtWidgets 模块中，所以示例代码只需链接 Widgets 和 Gui 两个模块。示例可以在任何支持 Qt6 的桌面平台上编译运行，布局管理器会自动处理不同平台的字体和 DPI 差异。

## 3. 核心概念讲解

### 3.1 QHBoxLayout 和 QVBoxLayout：一维排列的基础

QHBoxLayout 和 QVBoxLayout 是最基础的两个布局管理器——前者让控件从左到右水平排列，后者让控件从上到下垂直排列。它们俩的用法完全一样，只是方向不同。

我们先看一个最简单的例子：三个按钮水平排列。

```cpp
auto *layout = new QHBoxLayout;
layout->addWidget(new QPushButton("按钮1"));
layout->addWidget(new QPushButton("按钮2"));
layout->addWidget(new QPushButton("按钮3"));
setLayout(layout);
```

就这样，三个按钮会自动平分水平空间，从左到右排成一行。当你拉伸窗口时，三个按钮会等比例变宽。

垂直排列同理，把 QHBoxLayout 换成 QVBoxLayout 即可。控件会从上到下依次排列，每个控件默认占据其 `sizeHint()` 推荐的高度，剩余空间由设置了 stretch 的控件分配。

这里有一个初学者经常搞混的概念：布局不是 Widget，它没有自己的视觉表示。布局是附加在 Widget 上的，负责管理这个 Widget 的子控件的排列方式。所以使用布局的标准流程是：创建一个容器 Widget，创建一个布局，把子控件加到布局里，然后用 `setLayout()` 把布局绑定到容器 Widget 上。

```cpp
// 标准流程
auto *container = new QWidget;          // 容器
auto *layout = new QVBoxLayout(container);  // 创建布局，直接传入容器
// auto *layout = new QVBoxLayout;       // 也可以先创建再绑定
// container->setLayout(layout);

layout->addWidget(new QLabel("标题"));
layout->addWidget(new QTextEdit);
container->show();
```

你会发现 `new QVBoxLayout(container)` 这种写法同时完成了创建布局和绑定到容器两步，比先 new 再 setLayout 更简洁。两种写法效果完全一样，选哪种看个人习惯。

### 3.2 布局嵌套：组合出复杂界面

真正的界面很少只有一个层级的布局。比如一个典型的对话框：顶部是一个文本框（垂直方向占大部分空间），底部是一排水平排列的按钮。这需要 QVBoxLayout 套一个 QHBoxLayout：

```cpp
auto *mainLayout = new QVBoxLayout;

// 上半部分：文本编辑区
auto *textEdit = new QTextEdit;
mainLayout->addWidget(textEdit, 1);  // 第二个参数是 stretch，1 表示占据剩余空间

// 下半部分：按钮栏（水平排列）
auto *buttonLayout = new QHBoxLayout;
buttonLayout->addWidget(new QPushButton("确定"));
buttonLayout->addWidget(new QPushButton("取消"));
buttonLayout->addStretch();  // 弹性空间，把按钮推到左边

mainLayout->addLayout(buttonLayout);  // 把子布局加到主布局中
setLayout(mainLayout);
```

`addLayout()` 是把一个布局加到另一个布局中的方法，这就是布局嵌套的关键。你可以无限层级地嵌套——QVBoxLayout 里套 QHBoxLayout，再套 QGridLayout——直到满足你的排版需求。实际开发中，一个中等复杂度的界面嵌套三四层布局是很正常的。

addWidget 的第二个参数 stretch 非常重要，它决定了控件在分配额外空间时的权重。stretch 为 0 表示控件不会自动拉伸，保持 sizeHint 推荐的大小；stretch 为 1 表示控件参与均分剩余空间；stretch 为 2 表示这个控件分到的额外空间是 stretch 为 1 的控件的两倍。

```cpp
// 三个控件，中间的占据所有额外空间
layout->addWidget(new QLabel("固定标签"), 0);  // stretch=0，不拉伸
layout->addWidget(new QTextEdit, 1);            // stretch=1，占据剩余空间
layout->addWidget(new QLabel("固定标签"), 0);  // stretch=0，不拉伸
```

### 3.3 QGridLayout：网格布局与行列 span

当你需要控件按照二维网格排列时，QGridLayout 就是最合适的工具。它把空间划分成行和列组成的网格，每个控件占据其中一个单元格。

```cpp
auto *grid = new QGridLayout;

// addWidget(widget, row, col) —— 指定行列位置
grid->addWidget(new QLabel("用户名:"), 0, 0);   // 第 0 行第 0 列
grid->addWidget(new QLineEdit, 0, 1);             // 第 0 行第 1 列
grid->addWidget(new QLabel("密码:"), 1, 0);       // 第 1 行第 0 列
grid->addWidget(new QLineEdit, 1, 1);             // 第 1 行第 1 列

setLayout(grid);
```

行列编号从 0 开始，这个没什么歧义。但有一个容易被忽略的细节：QGridLayout 会根据你添加的控件自动推断行数和列数。你不需要提前声明"这个网格有 3 行 2 列"，只要往里面加控件就行了。

更有用的是行列 span——让一个控件跨多行或多列。比如一个对话框的底部按钮栏，你可能希望它横跨整行：

```cpp
// addWidget(widget, row, col, rowSpan, colSpan)
grid->addWidget(new QTextEdit, 0, 0, 1, 2);  // 第 0 行，跨 1 行 2 列
grid->addWidget(new QPushButton("提交"), 1, 0, 1, 1);  // 正常占 1 格
grid->addWidget(new QPushButton("重置"), 1, 1, 1, 1);  // 正常占 1 格
```

span 参数的后两个数字分别表示跨越的行数和列数。`1, 2` 的意思是这个控件从当前位置开始占据 1 行 2 列。这在做复杂排版的时候非常好用，比如一个计算器界面：数字键都是 1x1，等号键跨两行，0 键跨两列。

你还可以通过 `setColumnStretch()` 和 `setRowStretch()` 设置各列各行的伸缩比例，效果和 BoxLayout 的 stretch 参数类似：

```cpp
grid->setColumnStretch(0, 1);  // 第 0 列 stretch=1
grid->setColumnStretch(1, 2);  // 第 1 列 stretch=2，宽度是第 0 列的两倍
```

### 3.4 QFormLayout：表单布局

QFormLayout 是专门为"标签+输入控件"这种表单式界面设计的布局。你可能觉得用 QGridLayout 也能实现同样的效果——确实能，但 QFormLayout 提供了更简洁的 API 和更好的平台适配行为。

```cpp
auto *form = new QFormLayout;
form->addRow("姓名:", new QLineEdit);
form->addRow("邮箱:", new QLineEdit);
form->addRow("电话:", new QLineEdit);
form->addRow("备注:", new QTextEdit);
setLayout(form);
```

`addRow(const QString &labelText, QWidget *field)` 这个签名非常方便，一行代码搞定标签和输入控件的配对。如果你需要对标签做更多定制，也可以传入一个 QLabel 对象：`addRow(new QLabel("姓名:"), new QLineEdit)`。

QFormLayout 有一个 QGridLayout 做不到的事：它会根据当前桌面的风格自动决定标签放在输入框的左边还是上面。在大多数桌面环境下，标签默认在左边；但在某些特殊平台或者 Qt 的特定配置下，标签可能会被放到输入框上方。这种自适应行为在你做跨平台应用时很有价值。

你还可以通过 `setRowWrapPolicy()` 和 `setFieldGrowthPolicy()` 来控制具体的排版策略。比如 `QFormLayout::ExpandingFieldsGrow` 会让所有设置了 expending size policy 的输入框自动拉伸，`QFormLayout::WrapAllRows` 会让所有标签都显示在输入框上方。这些细节在你需要精细调整表单外观的时候再查文档就行。

### 3.5 QStackedLayout：页面切换

QStackedLayout 的用途跟前面几个不太一样——它不是用来排版的，而是用来做页面切换的。它管理一组 Widget，但同一时间只显示其中一个。你通过 `setCurrentIndex()` 或 `setCurrentWidget()` 来切换当前显示的页面。

这个布局最常见的应用场景是"选项卡式"的界面——左侧一个 QListWidget 做导航菜单，右侧一个 QStackedLayout 根据菜单选择切换不同的设置页面。

```cpp
auto *stackedLayout = new QStackedLayout;

auto *page1 = new QWidget;
auto *page1Layout = new QVBoxLayout(page1);
page1Layout->addWidget(new QLabel("这是第一页"));
// ... 添加更多控件

auto *page2 = new QWidget;
auto *page2Layout = new QVBoxLayout(page2);
page2Layout->addWidget(new QLabel("这是第二页"));

stackedLayout->addWidget(page1);  // index 0
stackedLayout->addWidget(page2);  // index 1

// 切换到第二页
stackedLayout->setCurrentIndex(1);

// 或者根据 Widget 指针切换
// stackedLayout->setCurrentWidget(page2);
```

QStackedLayout 和 QStackedWidget 的关系，就跟 QLayout 和 QWidget 的关系一样——QStackedWidget 是对 QStackedLayout 的一层封装，提供了一个更方便的 Widget 接口。如果你不需要精细控制布局行为，直接用 QStackedWidget 就行。

### 3.6 addStretch、setSpacing 和 setContentsMargins

这三个方法不属于任何一个特定的布局类，而是所有布局类共有的调节手段。

`addStretch()` 在 BoxLayout 中插入一段弹性空白。它的效果是"占据所有剩余空间"。最常见的用法是把按钮推到右边或底部：

```cpp
auto *layout = new QHBoxLayout;
layout->addWidget(new QPushButton("左边的按钮"));
layout->addStretch();  // 弹性空白，把后面的控件推到最右边
layout->addWidget(new QPushButton("右边的按钮"));
```

`addStretch()` 也可以传入一个 stretch 参数，在多个 stretch 之间按比例分配空间。但大多数情况下你只需要一个无参数的 `addStretch()` 就够了。

`setSpacing(int)` 设置控件之间的间距，单位是像素。默认值通常是取决于平台风格的某个值（一般在 5-10 像素之间）。如果你觉得控件之间太挤了或者太松了，调这个值就行。

`setContentsMargins(int left, int top, int right, int bottom)` 设置布局的外边距——也就是布局区域和 Widget 边缘之间的距离。如果你发现控件紧贴着窗口边缘不好看，把 margins 设大一点就好了。

```cpp
layout->setSpacing(10);                      // 控件之间间距 10px
layout->setContentsMargins(15, 15, 15, 15);  // 四周外边距 15px
```

还有一个简化版本 `setContentsMargins(int all)` 可以一次性设置四个方向相同的外边距，用起来更方便。

到这里你可以想一个问题：如果你要做一个包含标题、内容区域和底部按钮栏的界面，应该怎么组合使用这些布局？标题固定高度、内容区域占满剩余空间、按钮栏固定在底部——用 QVBoxLayout 嵌套 QHBoxLayout，配合 stretch 就能搞定。如果你能在脑子里把这个结构画出来，说明布局系统的核心你已经掌握了。

## 4. 踩坑预防

第一个坑是不设布局就直接用 `move()` 和 `resize()` 定位控件。这种方式叫做"绝对定位"，不是说不能用，但它的缺点非常明显：窗口大小变了控件不会跟着变，不同平台的字体 DPI 不同排版也会乱。除非你做的是固定尺寸的嵌入式界面或者游戏 UI，否则都应该用布局管理器。绝对定位属于"知道有这个东西就好，日常别用"的范畴。

第二个坑是布局的父子关系搞混。当你写 `new QVBoxLayout(widget)` 的时候，布局会自动成为这个 widget 的子对象，并且自动管理添加到布局中的所有控件的父子关系。但如果你写 `new QVBoxLayout` 不传 widget，然后又忘了 `setLayout()`，这个布局就不会被任何 widget 管理，也不会生效。更糟糕的是你往里面加的控件也不会有正确的 parent，可能导致内存泄漏。养成习惯：创建布局的时候直接传容器 widget，或者创建完立刻 `setLayout()`。

第三个坑是混用同一个布局上的 stretch 和 sizePolicy。stretch 决定了布局给控件分配额外空间的比例，而 sizePolicy 决定了控件自己愿不愿意接受额外空间。如果你给一个控件设了 `setSizePolicy(QSizePolicy::Fixed, QSizePolicy::Fixed)`，那不管你给它多大的 stretch，它都死活不变大。这两个概念是配合工作的：stretch 管"给多少"，sizePolicy 管"收不收"。

第四个坑是在已经设置了布局的 Widget 上再次调用 `setLayout()`。Qt 的一个 Widget 只能有一个顶层布局，如果你试图设第二个，会直接报 warning 并且行为不可预测。如果你需要动态改变布局结构，不要替换整个布局，而是用 `removeWidget()` 和 `addWidget()` 来调整内容。

## 5. 练习项目

我们来做一个综合练习：用五种布局组合实现一个类似"设置面板"的界面。左侧是一个垂直排列的导航菜单（三个按钮：个人信息、外观设置、关于），右侧是一个 QStackedLayout 切换三页内容。个人信息页用 QFormLayout 排列表单（姓名、邮箱、电话输入框），外观设置页用 QGridLayout 排列颜色选择按钮和字体大小调节，关于页用 QVBoxLayout 居中显示版本信息。

完成标准是：主窗口用 QHBoxLayout 分为左右两栏，左栏宽度固定（用 `setFixedWidth` 或 stretch 控制）、右栏自适应；三个导航按钮用 QVBoxLayout 排列，底部加一个 `addStretch()` 让按钮靠上；QStackedLayout 管理三页内容，点击导航按钮时调用 `setCurrentIndex()` 切换；所有布局设置合理的 spacing 和 margins，控件之间不拥挤不松散。

几个提示：左栏导航可以用一个独立的 QWidget 作为容器，对这个容器设置 QVBoxLayout 而不是对整个窗口；QStackedLayout 添加页面的顺序决定了 `currentIndex` 的对应关系，要跟导航按钮的信号对应上；QGridLayout 的 setColumnStretch 可以让输入框列自动拉伸而标签列保持固定宽度。

## 6. 官方文档参考链接

[Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html) -- Qt 布局系统的完整概述，包含布局管理器的工作原理和使用建议

[Qt 文档 · QHBoxLayout](https://doc.qt.io/qt-6/qhboxlayout.html) -- 水平布局的 API 文档，addWidget / addStretch / setSpacing 等方法详解

[Qt 文档 · QVBoxLayout](https://doc.qt.io/qt-6/qvboxlayout.html) -- 垂直布局的 API 文档，与 QHBoxLayout 接口一致

[Qt 文档 · QGridLayout](https://doc.qt.io/qt-6/qgridlayout.html) -- 网格布局的 API 文档，包含行列 span 和 stretch 设置

[Qt 文档 · QFormLayout](https://doc.qt.io/qt-6/qformlayout.html) -- 表单布局的 API 文档，addRow 的多种重载和排版策略

[Qt 文档 · QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html) -- 页面切换布局的 API 文档，setCurrentIndex / currentChanged 信号

---

到这里，Qt 的布局系统你就入门了。五大布局管理器各有各的适用场景，掌握它们的关键不在于死记 API，而在于拿到一个界面设计稿的时候能快速判断"这里该用什么布局、嵌套关系是怎样的"。下一篇文章我们进入事件处理与传播的机制，那是理解 Qt 应用"怎么响应用户操作"的核心。

## 进阶：布局系统进阶


入门篇布局基础 把五大布局管理器过了一遍：QHBoxLayout、QVBoxLayout、QGridLayout 怎么拼界面，stretch 和 spacing 怎么调。做静态界面，这些对咱们确实够用。可界面一旦动起来，这些就不太够用了。动态添加一组控件之后布局错乱，嵌套四五层之后拖窗口明显掉帧，明明设了 stretch 系数控件就是不按比例分空间，页面切换还常常缺一个顺滑的过渡动画。本篇就沿着这些现象往下挖，从一段让人疑惑的代码开始。

```cpp
auto *layout = new QHBoxLayout;
auto *label = new QLabel("标题");
label->setSizePolicy(QSizePolicy::Fixed, QSizePolicy::Fixed);
layout->addWidget(label, 1);  // stretch = 1
auto *edit = new QTextEdit;
edit->setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
layout->addWidget(edit, 1);   // stretch = 1
```

label 和 edit 的 stretch 都是 1，按直觉，resize 窗口时两者该按比例分享多余空间。实际跑起来，label 的宽度纹丝不动，额外空间全被 edit 吃掉。咱们把这个反差记在心里，往下看布局怎么分空间，答案自己会浮出来。

### 空间分配的三轮计算：stretch 只对过了筛子的策略生效

入门篇说过，sizePolicy 决定控件“愿不愿意接受额外空间”，当时没有展开它具体怎么影响空间分配，现在咱们把这件事算清楚。

QSizePolicy 定义了六种策略，布局管理器对每一种的处理逻辑都不一样，咱们把语义摆齐：

| 策略      | 语义                                                                               |
| --------- | ---------------------------------------------------------------------------------- |
| Fixed     | 控件只要 sizeHint 指定的大小，多了不要，少了不行                                   |
| Minimum   | 控件至少需要 sizeHint 的大小，但可以更大                                           |
| Maximum   | 控件最多接受 sizeHint 的大小，不能再大                                             |
| Preferred | 控件希望得到 sizeHint 的大小，比它大或比它小都能接受，绝大多数控件的默认策略就是它 |
| Expanding | 和 Preferred 类似，但它会主动要求尽可能多的空间                                    |
| Ignored   | 完全忽略 sizeHint，控件的大小完全由布局决定                                        |

空间的分配大致分三轮，咱们跟着走一遍。第一轮，布局遍历所有子项，收集每个子项的 sizeHint，连同 sizePolicy 和 stretch 一起记下。第二轮做筛选，看哪些子项可以接受额外空间，Expanding 和 Preferred 参与分配，Fixed 不参与，然后按 stretch 比例把剩余空间分给这些子项。第三轮，检查分配结果是否满足每个子项的 minimumSizeHint 和 maximumSize 约束，有冲突就做二次调整。

现在咱们回头看开篇那段代码。label 是 Fixed 策略，第二轮的筛选没把它算进去，它根本进不了“按 stretch 比例分配”的环节，stretch=1 对它没有意义。stretch 只对愿意接受额外空间的策略生效。您要是确实想让 label 分到一定比例的空间，把它的水平策略改成 Preferred 或 Minimum，stretch 才有参与的资格。

stretch 的作用范围还有一条边界，它只作用于一个布局的直接子项。嵌套布局里这一点特别容易出问题，因为 setStretch 设错了不报任何错误，stretch 就是安静地不生效。比如 QVBoxLayout 里套了一个 QHBoxLayout，您对 QVBoxLayout 调 setStretch(1, 2)，设置的是内层 QHBoxLayout 这个子布局在垂直方向的 stretch，影响不到 QHBoxLayout 里面的任何控件。发现 stretch 不生效时，排查分两步：先确认自己操作的是正确的那个布局对象，再确认目标控件的 sizePolicy 确实允许它接受额外空间，别是 Fixed。

六种策略之外，还有两个函数也参与布局和控件的尺寸协商，咱们来看 expandingDirections()。水平方向的 Expanding 策略意味着 expandingDirections() 会包含 Qt::Horizontal，布局管理器看到这个标记，就知道要优先给这个控件分配水平方向的额外空间。hasHeightForWidth() 管的是另一件事，它告诉布局这个控件的高度会不会随宽度变化，自动换行的文本控件是典型场景。QTextEdit 默认在垂直方向是 Expanding，也是同一个道理，它需要尽可能多的纵向空间来显示文本。

#### Ignored 的失效方式：没有下限的控件能被压到 0

六种策略里 Ignored 最特殊，也最容易让界面凭空少一个控件。“完全忽略 sizeHint，大小由布局决定”听起来没毛病，但您给一个没有内容的控件（比如空文本的 QLabel）设了 Ignored，它的 sizeHint 是 (0, 0)，minimumSizeHint 也是 (0, 0)，布局在没有任何约束的情况下会把它的尺寸压到 0，控件直接从界面上消失。更糟的是它要是跟别的控件并排在一个水平布局里，消失之后布局重排，整行看起来都可能不对。笔者的建议是，只在确实需要布局完全控制大小的场景用 Ignored，并且给它一个 minimumSize 兜底，或者干脆改用 Minimum，Minimum 至少保证 sizeHint 作为下限。

配套示例在 `examples/advanced/03-qtwidgets/01-layout-system-advanced/`，示例程序叫 SizePolicyDemo，`cmake -B build && cmake --build build` 构建后运行，窗口里有三个演示区，每个演示区下方都有自己的说明标签。最上面一排六根色条对应六种策略，咱们拖宽窗口就能看到红色 Fixed 条宽度不变，蓝色 Expanding 条把多余空间吃掉。

中间的演示区可以下拉切换中间那根色条的 sizePolicy，把它切到 Fixed 再拖窗口，它会立刻从跟着伸缩变成定住不动。最下面三根色条都是 Expanding，旁边的三个 spinbox 控制各自的 stretch，默认 1:2:3。咱们把三个值全归零，三根条平分空间，改成 1:1:8，第三根明显占大头。下方的说明标签还会顺带提示一句：stretch 只对 Expanding、Preferred 这类策略生效，对 Fixed 无效。

### 增删控件之后：重算发生在下一次事件循环

静态界面的布局一次就完事，咱们在实际项目里会大量遇到动态增删：设置面板添加新分组，表格动态插入行，向导页面切换内容。QBoxLayout 提供 `insertWidget(int index, QWidget*)` 在指定位置插入控件，对应的 `removeWidget(QWidget*)` 移除控件，QGridLayout 的 `addItem()` 还能在指定行列放置子项。接口本身不难记，难的是弄清楚操作完之后，布局什么时候真的重算。

布局管理器内部维护着一套脏标记机制。咱们添加或移除子项时，布局只是被标记成“需要重新计算”，并不会立即执行计算。计算发生在下一次事件循环迭代时，或者您主动调用 `invalidate()` / `activate()` 时。`invalidate()` 清空所有缓存的几何信息，让布局在下一次布局时机重新计算。`activate()` 更进一步，立即触发一次布局计算并应用结果。

这个设计意味着，咱们在一个函数里连续添加五个控件，布局不会计算五次，它会等函数返回后的下一次事件循环统一算一次。合并计算是合理的，避免了频繁重算。但要是您需要在添加控件之后立刻拿到它的实际几何位置，比如用它定位一个覆盖层（overlay），就必须手动调用 `activate()` 强制立即计算：

```cpp
layout->addWidget(new_panel);
layout->activate();  // 立即计算，之后才能拿到 new_panel 的正确 geometry
auto pos = new_panel->pos();  // 否则这里拿到的是旧值或零值
```

反过来，addWidget 之后什么都不做，也有它隐蔽的风险。新控件可能在下一次事件循环之前完全不显示，或者显示在错误的位置。这在同步代码里最容易误判，您以为函数执行完控件就该出现了，实际布局还没来得及重算。新控件的位置或大小要是还参与后续的逻辑判断（比如根据它的位置来放置另一个元素），拿到的就是错误的值。选择也简单：需要立即取几何信息，调 `layout->activate()`，只是希望控件正确显示，`layout->invalidate()` 让事件循环代劳就够了。

配套示例里就有一处现成的用法。stretch 演示区的 `updateStretchValues()` 在三个 spinbox 变动之后先 `invalidate()` 再 `activate()`，把新的 stretch 立刻反映到三根色条上。咱们拨一下 spinbox，色条宽度当场变化，这两行调用就是直接原因。

还有一个细节值得您留意：`removeWidget()` 之后，控件去了哪儿。布局只是不再管理它，它的所有权还和加入时一样，仍挂在原来的父对象上，并且不会自动隐藏，会停在原来的位置继续显示。咱们接下来怎么处置它，得看需求。只想让它从界面上消失，显式调用 hide() 就够。控件确实不要了，就手动 delete，或者用 `QObject::deleteLater()` 延迟删除。您的代码要是还在其他地方引用这个控件，延迟删除更安全。

### 页面切换滑起来：让新旧两个 geometry 一起动

动态增删说的是内容变了之后布局怎么追上来，页面切换也一样，只是换的是整页的内容。入门篇用 QStackedLayout 做过页面切换，切换是瞬间完成的，没有任何过渡效果。产品级的界面通常需要一个滑动或淡入淡出的动画来衔接。Qt 没有直接提供带动画的 StackedLayout，咱们可以用 QPropertyAnimation 手动实现一个。

咱们的做法是绕开 QStackedLayout 的 setCurrentIndex，自己接管页面切换：切换时让旧页面和新页面同时可见，咱们再用 QPropertyAnimation 驱动两者的 geometry 属性从旧位置滑动到新位置，动画结束后再隐藏旧页面。

```cpp
void slideToWidget(QWidget* target, int direction)
{
    // direction: +1 向左滑（显示右侧页面），-1 向右滑（显示左侧页面）
    auto *anim_old = new QPropertyAnimation(current_widget, "geometry");
    auto *anim_new = new QPropertyAnimation(target, "geometry");

    QRect base_rect = container->rect();
    anim_old->setStartValue(base_rect);
    anim_old->setEndValue(base_rect.translated(-direction * base_rect.width(), 0));
    anim_new->setStartValue(base_rect.translated(direction * base_rect.width(), 0));
    anim_new->setEndValue(base_rect);

    target->show();
    target->raise();
    anim_old->start(QAbstractAnimation::DeleteWhenStopped);
    anim_new->start(QAbstractAnimation::DeleteWhenStopped);

    // 动画结束后隐藏旧页面，更新 current_widget
    connect(anim_new, &QPropertyAnimation::finished, this, [this, target]() {
        current_widget->hide();
        current_widget = target;
    });
}
```

这个方案靠的是同时操作两个页面的 geometry，让一个滑出去的同时另一个滑进来。direction 参数控制滑动方向，实现左进右出或右进左出。动画期间两个控件都必须可见，所以您需要用 raise() 控制层叠顺序。动画的时长建议设在 200 到 300 毫秒，再长用户会觉得卡，再短看不清过渡。QEasingCurve::OutCubic 是一个比较自然的缓动曲线，适合页面切换。

### resize 卡顿的来源：每帧一次的递归 sizeHint 计算

咱们大概见过这样的界面：设置面板里布局套布局，四五个层级往下叠，拖动窗口边缘时刷新明显掉帧。表象是卡，咱们把 activate() 在嵌套结构里的行为一层层看下去，原因就清楚了。

布局的 activate() 会触发一次递归 sizeHint 计算，从顶层一直算到底层。每一层布局得先知道所有子项的 sizeHint，才能计算自己的 sizeHint，然后一层层向上汇报。N 层嵌套，每次 activate 就是一次 O(N * M) 的计算，M 是每层的平均子项数。咱们再把它放进 resize 的场景：窗口拖动时，这个计算每一帧执行一次。

想给这样的结构减负，最直接的一招是减少嵌套层级，能用一个 QGridLayout 排下的版面，就别用多层 QBoxLayout 套出来。接着，咱们可以给固定大小的控件用 `setFixedSize()`，而不是只设 minimumSize，固定大小的控件在 sizeHint 计算时可以跳过某些约束检查，计算量小一些。真到了特别复杂的场景，比如列表项里嵌了大量控件，可以考虑用自定义布局类替代多层标准布局嵌套：直接重写 QLayoutItem 的 sizeHint 和 setGeometry，在一次计算中完成所有子项的定位，避免递归。

还有一个批量增删时能用的招：临时禁用布局。调用 `setEnabled(false)`，禁用中的布局如同不存在，期间不会响应增删和尺寸变化去做重排，等全部变更完成，再 `setEnabled(true)`，补一次 `activate()`，把所有变更合并成一轮计算。不过这套开关得咱们自己配对好，中间忘了重新启用，界面就停在不刷新的状态，实测确实碰到明显的性能问题时再用它也不迟。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，依赖 QtWidgets 模块，动画部分额外用到 QtCore 的 QPropertyAnimation，示例可在任何支持 Qt6 的桌面平台上编译运行。

[Qt 文档 · QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html) -- 六种空间策略的完整定义和 stretch 因子说明

[Qt 文档 · QLayout](https://doc.qt.io/qt-6/qlayout.html) -- 布局基类接口，包含 activate / invalidate / setGeometry 等核心方法

[Qt 文档 · QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html) -- 页面切换布局，setCurrentIndex 和 currentChanged 信号

[Qt 文档 · QPropertyAnimation](https://doc.qt.io/qt-6/qpropertyanimation.html) -- 属性动画类，用于驱动 geometry 等属性做插值动画

[Qt 文档 · QBoxLayout](https://doc.qt.io/qt-6/qboxlayout.html) -- 水平/垂直布局基类，insertWidget / removeWidget / addStretch 接口

[Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html) -- Qt 布局系统概述，包含空间分配算法的高层说明

---

布局系统的内层机制就看到这里。想再动手的，请您把 SizePolicyDemo 的三个演示区挨个玩一遍，尤其试试在动态切换区把六种策略轮着选，再对照每个演示区下方的说明标签，看咱们预判的现象和标签的解释对不对得上。下一篇 [3.2 事件处理进阶](02-event-handling) 讲事件处理与传播机制，也就是 Qt 应用怎么响应用户操作的那一层。
