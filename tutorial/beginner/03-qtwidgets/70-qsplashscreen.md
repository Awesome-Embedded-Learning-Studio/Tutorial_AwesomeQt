---
title: "QSplashScreen：启动画面"
description: "随便打开一个体量稍微大一点的桌面应用——Visual Studio、Blender、LibreOffice——你会发现它们有一个共同的行为：双击图标后不会直接弹出主窗口，而是先闪出一个带 Logo 的启动画面，"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QSplashScreen：启动画面


## 1. 前言 / 双击图标然后盯着空白桌面发呆的体验谁都不想要

随便打开一个体量稍微大一点的桌面应用——Visual Studio、Blender、LibreOffice——你会发现它们有一个共同的行为：双击图标后不会直接弹出主窗口，而是先闪出一个带 Logo 的启动画面，上面可能还有一行"正在加载模块...""正在初始化渲染引擎..."之类的状态文字。等所有初始化工作完成后，启动画面消失，主窗口登场。这个启动画面就是 QSplashScreen。

为什么需要它？原因很直接：如果你的应用启动时要加载大量资源（图片、字体、翻译文件、插件），初始化复杂的子系统（数据库连接、网络栈、渲染管线），或者执行耗时的配置解析（读取 JSON/XML 配置文件、扫描插件目录），从用户双击图标到主窗口出现之间可能有几秒甚至十几秒的空白。这段时间里用户什么都看不到，很可能会以为应用卡死了，然后反复双击图标试图启动，结果打开了七八个实例。启动画面的作用就是在这个空白期内给用户一个明确的视觉反馈——"程序正在启动，请稍等"。

QSplashScreen 的 API 非常精简。构造时传入一个 QPixmap 作为背景图片，然后调用 show() 显示出来。在初始化过程中用 showMessage 更新状态文字，告诉用户当前在做什么。等所有准备工作完成后，调用 finish(mainWindow) 关闭启动画面并把主窗口推到前台。整个流程就是这么三步：show、showMessage、finish。

今天我们从四个方面展开。先看基本用法——show 展示 Logo 和 finish 关闭，然后讨论 showMessage 更新加载状态文字的方式，接着研究与耗时初始化操作配合的完整启动序列，最后看看一些高级配置比如消息对齐方式、自动渐隐效果和与 QCoreApplication::processEvents 的配合。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QSplashScreen 在 QtWidgets 模块中，QPixmap 在 QtGui 模块中，链接 Qt6::Widgets 即可（Qt6::Gui 是隐式依赖）。示例代码涉及 QSplashScreen、QPixmap、QMainWindow、QApplication、QThread、QTimer、QLabel、QProgressBar 和 QDebug。

## 3. 核心概念讲解

### 3.1 show / finish：启动画面的基本生命周期

QSplashScreen 的基本使用方式非常简单——在 main 函数中创建 QSplashScreen 实例，在创建主窗口之前调用 show() 显示启动画面，等主窗口初始化完成后调用 finish(mainWindow) 关闭启动画面。

```cpp
int main(int argc, char *argv[])
{
    QApplication app(argc, argv);

    // 创建启动画面，传入背景图
    QPixmap pixmap(":/images/splash.png");
    QSplashScreen splash(pixmap);
    splash.show();

    // 在这里执行耗时的初始化操作...
    // 加载配置文件、初始化数据库、扫描插件...

    // 创建并显示主窗口
    QMainWindow mainWindow;
    mainWindow.show();

    // 关闭启动画面
    splash.finish(&mainWindow);

    return app.exec();
}
```

这段代码的执行流程是这样的。QApplication 构造完成后，我们立即创建 QSplashScreen 并调用 show()。这时屏幕上会弹出一个无边框的窗口，显示 splash.png 图片的内容。接下来执行初始化操作。最后创建主窗口并调用 show()，然后调用 splash.finish(&mainWindow)。

finish 方法做了两件事：首先把主窗口提到前台并激活（相当于 raise + activateWindow），然后关闭启动画面。这个顺序确保了用户在启动画面消失的那一刻就能看到已经就绪的主窗口，没有视觉上的闪烁或空档。

如果你不传参数直接调用 splash.finish()（无参版本在 Qt 6 中不存在，必须传一个 QWidget*），或者干脆不用 finish 而是手动调用 splash.close()，效果基本一样——启动画面关闭，主窗口已经在那了。但 finish 做了额外的窗口管理操作（确保主窗口获得焦点），所以在正常流程中推荐用 finish。

关于背景图片有几个要注意的地方。QSplashScreen 本质上是一个无边框的顶层窗口（window flags 是 Qt::Window | Qt::FramelessWindowHint），窗口大小就是 QPixmap 的大小。如果你的图片特别大（比如 1920x1080），启动画面会占满整个屏幕，这在大多数情况下不是你想要的效果——启动画面通常是一个居中的小矩形，比如 400x300 或者 500x200。你需要提前准备好合适尺寸的图片，或者在代码中缩放：

```cpp
QPixmap pixmap(":/images/splash.png");
pixmap = pixmap.scaled(
    500, 300,
    Qt::KeepAspectRatio,
    Qt::SmoothTransformation);
QSplashScreen splash(pixmap);
```

如果你没有现成的图片资源，也可以用代码绘制一个简单的启动画面——先创建一个指定大小的 QPixmap，用 QPainter 在上面画背景色、文字、Logo，然后传给 QSplashScreen：

```cpp
QPixmap pixmap(500, 300);
pixmap.fill(QColor("#2D2D30"));

QPainter painter(&pixmap);
painter.setPen(Qt::white);
painter.setFont(QFont("Arial", 24, QFont::Bold));
painter.drawText(
    pixmap.rect(),
    Qt::AlignCenter,
    "My Application\n正在启动...");
```

### 3.2 showMessage：更新加载状态文字

如果在启动过程中只显示一张静态图片，用户看到的是一个一动不动的启动画面，跟没看到状态更新一样——用户还是会觉得程序卡住了。showMessage 的作用就是在启动画面上叠加一行状态文字，告诉用户"现在在干什么"。

```cpp
splash.show();
splash.showMessage(
    "正在加载配置文件...",
    Qt::AlignBottom | Qt::AlignHCenter,
    Qt::white);

// ... 加载配置文件 ...

splash.showMessage(
    "正在初始化数据库...",
    Qt::AlignBottom | Qt::AlignHCenter,
    Qt::white);

// ... 初始化数据库 ...

splash.showMessage(
    "正在加载插件...",
    Qt::AlignBottom | Qt::AlignHCenter,
    Qt::white);

// ... 扫描并加载插件 ...
```

showMessage 有三个参数：message 是要显示的文字，alignment 是文字的对齐方式，color 是文字颜色。alignment 默认是 Qt::AlignLeft | Qt::AlignBottom，你可以改成 Qt::AlignBottom | Qt::AlignHCenter 让文字水平居中显示在底部。每次调用 showMessage 会替换之前的状态文字——所以启动画面上始终只有一行文字在更新。

这里有一个非常重要的问题需要理解：showMessage 本身不会让事件循环处理积压的事件。如果你的初始化代码是在主线程中执行的同步操作（比如直接在 main 函数中调用 initDatabase()），主线程被阻塞在初始化代码中，事件循环没有机会运行——启动画面上的文字更新和绘制事件都排在事件队列里等待处理，但没人处理它们。

解决这个问题的标准做法是在每次 showMessage 之后调用 QCoreApplication::processEvents()。processEvents 会强迫事件循环处理一次队列中的所有待处理事件——包括 QSplashScreen 的绘制事件。这样一来，每次更新状态文字后用户都能立即看到变化：

```cpp
splash.showMessage("正在加载配置文件...");
QCoreApplication::processEvents();

loadConfig();

splash.showMessage("正在初始化数据库...");
QCoreApplication::processEvents();

initDatabase();

splash.showMessage("正在加载插件...");
QCoreApplication::processEvents();

loadPlugins();
```

每次 showMessage 之后都跟一行 processEvents() 看起来有点啰嗦，但这是必须的。如果你不调用 processEvents，启动画面可能从头到尾都显示空白——因为在整个初始化过程中主线程没有机会处理任何绘制事件。等到初始化完成、app.exec() 启动事件循环的时候，启动画面已经被 finish 关掉了，用户什么都没看到。

你也可以通过 setMessageRect 来控制状态文字的显示区域。默认情况下 QSplashScreen 把文字放在画面的底部区域，如果你的启动画面底部有重要的视觉元素不想被文字遮挡，可以用 setMessageRect 指定一个自定义的文字区域：

```cpp
// 在启动画面中间偏下的区域显示状态文字
splash.setMessageRect(QRect(50, 200, 400, 50));
```

### 3.3 与耗时初始化操作配合：完整的启动序列

在实际项目中，启动画面的使用场景通常是这样的：应用启动时需要执行一系列初始化步骤，每个步骤耗时不同，启动画面在整个过程中持续显示并更新进度。当所有步骤完成后，主窗口就绪，启动画面关闭。

我们来写一个比较完整的启动序列示例。为了让演示效果更直观，我们用 QThread::msleep 来模拟各个初始化步骤的耗时——在实际项目中这些步骤可能是加载配置文件、建立数据库连接、扫描插件目录、加载翻译文件、初始化渲染引擎等等：

```cpp
int main(int argc, char *argv[])
{
    QApplication app(argc, argv);
    app.setApplicationName("MyApp");
    app.setOrganizationName("MyOrg");

    // 创建启动画面（使用代码绘制的简易画面）
    QPixmap pixmap(500, 300);
    pixmap.fill(QColor("#1E1E2E"));

    QPainter painter(&pixmap);
    painter.setPen(QColor("#CDD6F4"));
    painter.setFont(
        QFont("Sans", 20, QFont::Bold));
    painter.drawText(
        QRect(0, 80, 500, 40),
        Qt::AlignCenter,
        "My Application");
    painter.setFont(QFont("Sans", 10));
    painter.setPen(QColor("#A6ADC8"));
    painter.drawText(
        QRect(0, 130, 500, 30),
        Qt::AlignCenter,
        "Version 1.0.0");
    painter.end();

    QSplashScreen splash(pixmap);
    splash.show();

    // 确保启动画面立即绘制
    QCoreApplication::processEvents();

    // === 初始化步骤 1: 加载配置 ===
    splash.showMessage(
        "正在加载配置文件...",
        Qt::AlignBottom | Qt::AlignHCenter,
        Qt::white);
    QCoreApplication::processEvents();
    QThread::msleep(800);  // 模拟耗时

    // === 初始化步骤 2: 数据库 ===
    splash.showMessage(
        "正在初始化数据库连接...",
        Qt::AlignBottom | Qt::AlignHCenter,
        Qt::white);
    QCoreApplication::processEvents();
    QThread::msleep(600);

    // === 初始化步骤 3: 加载翻译 ===
    splash.showMessage(
        "正在加载翻译资源...",
        Qt::AlignBottom | Qt::AlignHCenter,
        Qt::white);
    QCoreApplication::processEvents();
    QThread::msleep(400);

    // === 初始化步骤 4: 扫描插件 ===
    splash.showMessage(
        "正在扫描插件目录...",
        Qt::AlignBottom | Qt::AlignHCenter,
        Qt::white);
    QCoreApplication::processEvents();
    QThread::msleep(500);

    // === 初始化步骤 5: 初始化渲染 ===
    splash.showMessage(
        "正在初始化渲染引擎...",
        Qt::AlignBottom | Qt::AlignHCenter,
        Qt::white);
    QCoreApplication::processEvents();
    QThread::msleep(700);

    // === 创建主窗口 ===
    splash.showMessage(
        "正在准备主窗口...",
        Qt::AlignBottom | Qt::AlignHCenter,
        Qt::white);
    QCoreApplication::processEvents();

    QMainWindow mainWindow;
    mainWindow.setWindowTitle("My Application");
    mainWindow.resize(800, 600);
    mainWindow.show();

    splash.finish(&mainWindow);

    return app.exec();
}
```

这个启动序列的模式很清晰：showMessage + processEvents 成对出现，中间夹着实际的初始化操作。processEvents 确保每次状态更新都能立即反映到屏幕上。这个模式在 Qt 社区是广泛使用的标准做法，几乎所有的 QSplashScreen 教程和示例都是这么写的。

如果你觉得在 main 函数里写一长串初始化步骤太杂乱，可以把初始化逻辑封装到一个单独的函数或者类中，让这个函数在每个步骤开始前通过回调或者信号通知启动画面更新状态。示例代码中我们就是这么做的——用一个 InitStep 结构体把步骤名称和耗时绑定在一起，然后循环执行。

还有一个细节值得一提：QSplashScreen 在关闭时可以选择性地显示一个渐隐效果。你可以通过 close() 代替 finish()，然后自己实现一个 QPropertyAnimation 来做淡出动画。不过大部分应用不需要这么花哨——启动画面消失的那一刻主窗口已经就位了，用户的注意力已经转移到主窗口上，启动画面的消失方式（瞬间关闭还是渐隐）用户基本不会注意到。

### 3.4 setMessageRect 与进程事件机制的深入理解

前面我们提到了 setMessageRect 和 processEvents，这里再深入讨论一下它们的机制。

setMessageRect 的参数是一个 QRect，指定了状态文字在启动画面上的显示区域。这个区域必须是 QPixmap 范围内的有效矩形。QSplashScreen 在内部用 QLabel 来显示状态文字，setMessageRect 实际上就是在设置这个 QLabel 的 geometry。默认的文字区域是启动画面底部的一个水平条带。如果你的启动画面图片底部有装饰性元素或者渐变效果，文字可能会和这些元素重叠导致可读性差——这时候用 setMessageRect 把文字挪到一个干净的显示区域就很有用。

processEvents 的作用不仅是让 QSplashScreen 的文字更新生效。在主线程执行同步耗时操作期间，Windows 等系统可能会认为你的应用"没有响应"——因为你的应用没有处理窗口系统发送的消息（比如 WM_PAINT、WM_TIMER）。processEvents 让主线程临时从你的初始化代码中"抽身"出来处理一下这些系统消息，避免操作系统把你的启动画面标记为"未响应"（在 Windows 上表现为标题栏显示"（未响应）"，鼠标变成转圈的光标）。

processEvents 有两个重载版本。无参版本 processEvents() 处理所有待处理的事件。带参数的版本 processEvents(QEventLoop::ProcessEventsFlags flags, int maxTime) 可以限制处理的事件类型和最大处理时间。如果你担心 processEvents 调用时处理了不该处理的事件（比如用户在启动过程中点击了某个按钮触发了一个还没准备好的操作），可以用 flags 参数排除某些事件类型：

```cpp
// 只处理绘制事件和定时器事件，忽略用户输入
QCoreApplication::processEvents(
    QEventLoop::ExcludeUserInputEvents);
```

这在某些场景下是有意义的——启动过程中你只希望启动画面能正常刷新，但不希望用户在启动完成前和界面交互（因为此时很多功能还没初始化完成）。排除用户输入事件可以防止用户在启动过程中误操作。

## 4. 踩坑预防

第一个坑是忘记调用 processEvents。这是新手使用 QSplashScreen 时最常见的错误——创建了启动画面，调用 show()，然后在主线程中执行一堆初始化操作，但全程没有调用 processEvents。结果启动画面从头到尾都是一片空白或者只有背景图片没有状态文字，直到主窗口出现后启动画面才被 finish 关掉。用户看到的效果和没有启动画面完全一样。记住一个规则：每次 showMessage 之后必须跟一行 processEvents()。

第二个坑是在启动画面的 messageRect 区域没有留足空间。如果你的启动画面图片是 500x200 的，底部 50 像素是纯色背景用于显示状态文字，那没问题。但如果底部有复杂的图案，文字可能看不清楚。解决方法是用 setMessageRect 把文字挪到画面上的一块干净区域，或者在图片上预留一个半透明的深色条带作为文字背景。

第三个坑是启动画面在多显示器环境下的定位。QSplashScreen 默认显示在屏幕中央（QScreen::availableGeometry 的中心）。在多显示器环境下，"屏幕中央"通常是主显示器的中心。如果你希望启动画面出现在鼠标所在的显示器上，需要手动计算位置并调用 splash.move()。

第四个坑是 QSplashScreen 不支持直接显示动画 GIF。如果你想要一个带动画的启动画面（比如旋转的加载图标），不能直接用 QSplashScreen——它只支持静态 QPixmap。替代方案是用 QMovie + QLabel 自己实现一个无边框窗口来播放 GIF 动画，或者用 QPropertyAnimation 做简单的动画效果。不过对于大多数桌面应用来说，静态图片 + 状态文字已经足够了。

第五个坑是 QPixmap 在 QApplication 构造之前不可用。QPixmap 依赖 GUI 相关的系统资源（在 X11 上需要 Display 连接，在 Windows 上需要 GDI），而这些资源是在 QApplication 构造时初始化的。如果你在 QApplication 之前创建 QPixmap，程序会崩溃。确保 QSplashScreen 和 QPixmap 的创建都在 QApplication 构造之后。

## 5. 练习项目

我们来做一个综合练习：创建一个完整的启动流程，包含 QSplashScreen 和 QMainWindow。启动画面使用代码绘制——500x300 像素，深灰色背景，顶部居中显示应用名称"MyApp"（大号白色粗体），中间显示版本号"v1.0.0"，底部区域留作状态文字显示区。

启动过程分五步执行，每步使用 QThread::msleep 模拟不同耗时：加载配置（800ms）、初始化日志（400ms）、连接数据库（1000ms）、扫描插件（600ms）、准备界面（300ms）。每步开始前调用 showMessage 更新状态文字，然后调用 processEvents 确保画面刷新。所有步骤完成后创建 QMainWindow——中央放一个 QLabel 显示"应用已就绪"，状态栏显示"启动完成，共耗时 X.X 秒"。QMainWindow 显示后调用 splash.finish() 关闭启动画面。

提示：使用 QElapsedTimer 在启动开始时 start()，结束时 elapsed() 获取毫秒数，除以 1000.0 得到秒数。

## 6. 官方文档参考链接

[Qt 文档 -- QSplashScreen](https://doc.qt.io/qt-6/qsplashscreen.html) -- 启动画面类

[Qt 文档 -- QSplashScreen::showMessage](https://doc.qt.io/qt-6/qsplashscreen.html#showMessage) -- 显示状态消息

[Qt 文档 -- QSplashScreen::finish](https://doc.qt.io/qt-6/qsplashscreen.html#finish) -- 关闭启动画面

[Qt 文档 -- QCoreApplication::processEvents](https://doc.qt.io/qt-6/qcoreapplication.html#processEvents) -- 事件处理方法

[Qt 文档 -- QPixmap](https://doc.qt.io/qt-6/qpixmap.html) -- 像素图类

---

到这里，QSplashScreen 的核心用法就全部讲完了。show + finish 构成启动画面的基本生命周期，showMessage 在画面上叠加状态文字给用户反馈，processEvents 确保在同步初始化过程中画面能正常刷新，setMessageRect 控制文字的显示位置。这套机制虽然简单，但解决了桌面应用启动体验中一个很实际的问题——让用户在等待的几秒钟里不再对着空白屏幕发呆。

## 进阶：QSplashScreen 进阶


启动屏是“主窗口出现前的第一面”。咱们想想 QApplication 的时间线：构造、建主窗口、exec()，把画面交给用户是第三步，那主窗口露面之前的几秒钟，用户看到的是桌面。QSplashScreen 就是来填这段空档的，数据库连接、插件加载、大资源初始化，这些活儿干多久，它就占着画面多久。笔者把 Qt 6.9.1 的 QSplashScreen 源码（qsplashscreen.cpp）从头读到尾，满打满算三百来行，发现它的几处要紧细节全藏在重写里：绘制不走 paintEvent，repaint 多泵一轮事件，连点一下消失都是 mousePressEvent 里的一句 hide。网上流传的几处讲法，咱们这篇拿行号逐一对照，有对得上的，也有要当面驳回的。

引用文件咱们交代清楚。主战场是 qsplashscreen.cpp 与 qsplashscreen.h（src/widgets/widgets），paintEvent 的分发对照，要借 qwidget.cpp 一小段，渐变消隐的平台条件也写在 qwidget.cpp 的属性文档里。官方示例片段，咱们借自 Qt 源码树自带的 snippets 目录。入门篇走过的构造加 show 加 close 流程本篇不重讲，配套示例带渐变消隐与最小展示时长，完整玩法放结语。

### 构造函数把旗标与居中都办妥了：咱们只管递图

构造函数只有一行正事（qsplashscreen.cpp 第 99-103 行），递给 QWidget 的旗标，是 Qt::SplashScreen 加 Qt::FramelessWindowHint，再叠上咱们传入的 f（第 100 行）。也就是说无框加无边框装饰这套外观，是构造那天就定下的，f 只能往上叠。文档给 f 的建议只有一条值得您考虑，Qt::WindowStaysOnTopHint（第 96-97 行），让启动屏压住桌面上全部窗口。类文档同时给 X11 留了备用方案，有些窗口管理器不理会置顶旗标，替代做法是起一只定时器周期性调 raise()（第 57-59 行），拿轮询模拟置顶。

多屏的场合有第二个构造函数，5.15 起提供，咱们多屏部署时用得上。它的头一个参数收 QScreen，私有类的 setScreen 把它指到副屏（第 105-120 行）。官方片段给的写法，咱们照着看，从 screens() 里取第二块屏再构造，见片段 main.cpp 第 28-32 行。

图递进去之后，setPixmap 一个人做了四件事，咱们挨个数（第 250-262 行）。存图（第 253 行），按 pixmap.hasAlpha() 决定给不给窗口开 WA_TranslucentBackground（第 254 行），把窗口 resize 到图的 deviceIndependentSize（第 256-257 行），再把窗口挪到屏幕几何中心（第 259 行）。构造函数的注释还写明，这一步顺手 repaint（第 102 行）。

高分屏的讲究就藏在 deviceIndependentSize 里，笔者把它翻出来给您看。这个尺寸是物理像素除以图自带的 devicePixelRatio，咱们递一张两倍分辨率的图并在图上设 dpr 为 2.0，窗口的逻辑尺寸与设计稿一比一，绘制时又开着 SmoothPixmapTransform（第 323 行，下一节讲它的出处），画面就是脆的。反过来递一张不带 dpr 的固定尺寸图，200% 缩放的屏幕上窗口按物理尺寸摆，画面被拉伸发糊。有流传说法称 QSplashScreen 会自动缩放大图，笔者在 setPixmap 的身体里没找到任何缩放路径，它只按图的 dpr 定窗口尺寸，图本身多大就画多大，缩放的准备得咱们自己做。

### 上屏的路径：绘制由 event() 的 Paint 分支接管

咱们跟着一次重绘走一遍。QSplashScreen 重写了 event()（第 331-347 行），QEvent::Paint 被它拦下，转手交给私有类的 handlePaintEvent（第 336-337 行），QEvent::Show 也拦下，触发 waitForWidgetMapped，等自己真的映射到屏幕（第 339-340 行）。handlePaintEvent（第 319-328 行）开一只 QPainter，renderHints 里设了 SmoothPixmapTransform（第 323 行），画两笔：图不为空就画在原点（第 325-326 行），再调虚函数 drawContents（第 327 行）。层级就此定下，pixmap 在底，drawContents 画的内容在上，showMessage 的字也从这里画上去，所以它永远盖在图上。

旧稿的方案在这里出了错，咱们得把它纠正过来。那个方案是重写 paintEvent 并调用父类实现，理由是父类实现画图加字，实际上 QSplashScreen 根本没有重写 paintEvent，子类里调 QSplashScreen::paintEvent 落到 QWidget 的空实现上，一笔不画。重写 paintEvent 出不出得来效果？碰巧出得来，因为 event() 拦完 Paint 仍把事件交回 QWidget::event，那里照常分发给 paintEvent（qwidget.cpp 第 9144-9149 行），子类的重写排在 handlePaintEvent 之后落笔，叠在上层纯属顺序使然。正路是类文档指明的方案，子类化并重写 drawContents（qsplashscreen.cpp 第 85 行），绘制入口收拢在一个虚函数里，第三节的进度条咱们就挂在它身上。

repaint 的重写是另一处要紧改动（第 142-146 行）。QWidget::repaint 之后跟着一句 QCoreApplication::processEvents()，文档写明差别就在这一句，没有事件循环在场，更新也能上屏。showMessage 内部调的正是重写过的 repaint（第 177 行），所以 exec() 起来之前的那段加载代码里，咱们随手 showMessage，画面立刻换字，不必自己处理事件。官方片段在 splash.show() 之后补一句 app.processEvents()，见片段 main.cpp 第 15-16 行，伺候的是点击与首轮显示，消息刷新不指望它。

说到点击，mousePressEvent 的实现干净得很，一句 hide()（第 132-135 行），用户点一下启动屏就把它收走。类文档叮嘱鼠标处理要生效，启动期间得周期性调 QApplication::processEvents()（第 71-73 行），道理同前，没人处理事件，点击永远排不上队。repaint 里泵事件的另一面您也要留神，被处理的事件里若有回头再碰启动屏的，重入的口子比普通控件大，所以咱们在 drawContents 里只画图，不做任何会再触发重绘的动作。

### showMessage：落笔的矩形四边各让五像素

签名咱们看头文件（qsplashscreen.h 第 32-33 行），alignment 默认 Qt::AlignLeft，color 默认 Qt::black，私有类构造里 currAlign 也初始化成 AlignLeft，出处 qsplashscreen.cpp 第 276 行。showMessage 把三样存进私有成员（第 173-175 行），发出 messageChanged（第 176 行），再 repaint（第 177 行）。clearMessage 清空后同样发信号（第 199-204 行），文档写明此时的参数是空串。message() 从 5.2 起能把当前文字读回来（第 180-192 行）。

字画在哪，咱们进 drawContents 看（第 286-317 行）。画笔蘸的是 currColor（第 289 行），落笔的矩形是 rect().adjusted(5, 5, -5, -5)（第 290 行），四边各让出五像素，这是文字的活动范围。有流传讲法称有个 setMessageRect 函数能划文字区，笔者在 Qt 6.9.1 的源码树里 grep 过，这个函数不存在，那是别的工具包的接口，落点只由对齐旗标加这五像素边距决定。

富文本还有一条专用路径。Qt::mightBeRichText 判定消息像 HTML 时（第 291 行），改走 QTextDocument 路线，setHtml、设文本宽度、用 QTextCursor 把对齐写进段落格式（第 292-304 行），AlignBottom 与 AlignVCenter 再挪矩形的顶边（第 306-309 行），doc.drawContents 收尾（第 312 行）。纯文本则一句 drawText(r, currAlign, currStatus) 画完（第 315 行）。咱们给消息加个颜色标签就能换字体换行，不用自绘。

自绘就重写 drawContents。pixmap() 返回的图不带 showMessage 画的字（第 264-271 行），文档说自绘可以拿它当底（第 82-85 行），但它按值返回，递到您手里的是隐式共享的副本，直接在副本上动笔，改动不会回到启动屏身上。挂一只进度条，咱们还是进 drawContents。

```cpp
// 伪代码：在 drawContents 里叠加进度条，铺在官方绘制之上
class ProgressSplash : public QSplashScreen {
public:
    using QSplashScreen::QSplashScreen;
    void setProgress(float p) { m_progress = p; repaint(); }
protected:
    void drawContents(QPainter* painter) override
    {
        QSplashScreen::drawContents(painter);  // 官方的字照画，进度条铺在字的上层
        const int barY = height() - 16;
        painter->setPen(Qt::NoPen);
        painter->setBrush(QColor(255, 255, 255, 60));
        painter->drawRoundedRect(10, barY, width() - 20, 6, 3, 3);  // 轨道
        painter->setBrush(QColor(0, 200, 120, 200));
        painter->drawRoundedRect(10, barY, int((width() - 20) * m_progress), 6, 3, 3);
    }
private:
    float m_progress = 0.0f;
};
```

setProgress 里调 repaint 而非 update，讲究咱们也落在源码上。重写过的 repaint 自带一轮 processEvents（第 142-146 行），进度一推进，重绘当场发生，排队中的事件一并被处理，刷新不依赖事件循环转得多欢。旧稿对比两者时讲的是队列与同步的老话，没提这一句，笔者替您补上。

### finish 等主窗口就位：消隐动画与最短时长咱们自己搭

退场有两个层次，咱们分头看。保守的一层是 finish(QWidget* mainWin)（第 236-244 行），主窗口还没有原生窗口句柄就 createWinId（第 239-240 行），然后交给 waitForWidgetMapped 轮询，等它真的可见，最后 close() 自己（第 243 行）。waitForWidgetMapped（第 206-229 行）的等法是泵事件、送投递事件、睡十毫秒，一圈圈转到 windowHandle 可见为止，默认一千毫秒超时。这一手防的是启动屏撤得比主窗口上屏还早，中间露出一瞬空白桌面。官方片段的收尾，咱们也见过，正是主窗口 show() 之后一句 splash.finish(&window)，见片段 main.cpp 第 21-24 行。

体面的一层是渐变消隐，Qt 没有内置，咱们拿 QPropertyAnimation 对 windowOpacity 做动画，从 1.0 淡到 0.0。windowOpacity 是 QWidget 的属性，取值从 1.0 到 0.0（qwidget.cpp 第 11602-11607 行），平台条件您部署前要心里有数，属性文档写明它覆盖 Embedded Linux、macOS、Windows 与支持 Composite 扩展的 X11（第 11610-11611 行），X11 上还得有合成管理器在跑，窗口管理器也要认 _NET_WM_WINDOW_OPACITY 原子，条件写在第 11613-11616 行。精简的窗口管理器配齐不了这些，动画就指望不上，这是您上线前值得试一遍的事。

最短展示时长用 QElapsedTimer 保证。启动屏现身那一刻开始计时，加载收尾时核对差值，不够就 QTimer::singleShot 补足再起淡出。示例的补差算法咱们直接看（splash_demo.cpp 第 60-92 行）：四条加载消息按 600 毫秒一条排队，总时长按五个间隔算出 3000 毫秒，恰好等于 kMinimumSplashMs（splash_demo.h 第 55 行），差值为零，淡出从第 3000 毫秒起跑，时长 800 毫秒（splash_demo.cpp 第 103 行）。等待千万别用 sleep 凑，阻塞了事件循环，消息换不了字，动画也走不动，singleShot 让等待落在事件循环里，画面一直活着。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QSplashScreen](https://doc.qt.io/qt-6/qsplashscreen.html) -- 启动画面类，showMessage、drawContents 与 finish 的定义处

[Qt 文档 · QPropertyAnimation](https://doc.qt.io/qt-6/qpropertyanimation.html) -- 属性动画，windowOpacity 淡出的引擎

[Qt 文档 · QElapsedTimer](https://doc.qt.io/qt-6/qelapsedtimer.html) -- 单调时钟，最短展示时长的度量尺

---

启动屏这篇给窗口杂项收个尾，下一站 [3.71 QMdiArea 进阶](../../legacy/advanced/03-qtwidgets/71-qmdiarea-advanced)，多文档界面把一批子窗口收进一只容器里排布，画面从启动屏的单窗口换成多窗口，咱们换个方向继续。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/70-qsplashscreen-advanced/，可执行文件 70-qsplashscreen-advanced）。主窗口已经显示出来，启动屏随后盖上来居中显示，画面是代码现画的 500×300 渐变底加标题（splash_demo.cpp 第 119-147 行），底部中间每隔 600 毫秒换一条白色加载消息（第 68-84 行）。满三秒起 800 毫秒的淡出，画面渐隐收干净，主窗口被 activateWindow 请回前台，重新拿到焦点（第 108-113 行）。您手快点一下启动屏，它当场隐藏，这正是 mousePressEvent 里那句 hide() 的直接后果，后面的淡出照常走完，只是藏在隐藏状态下看不见，收尾的 close 和 deleteLater 照常执行。窗口里的 Replay Splash Screen 按钮能把整套流程再放一遍，适合反复观察淡出的节奏。

完成标准照旧。绘制走 event() 不走 paintEvent，您说得清。showMessage 落笔的矩形四边各让五像素，默认左对齐黑字，您数得出。finish 等的是主窗口映射完成，您答得准。repaint 多泵的那一轮 processEvents 意味着什么，您讲得明。
