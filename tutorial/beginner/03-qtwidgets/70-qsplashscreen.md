---
title: "QSplashScreen：启动画面"
description: "启动画面为什么不需要您手动 processEvents 字也能上屏，文字画在哪一块区域，自定义绘制为什么要走 drawContents，finish 等的是主窗口的哪一步。行为对照 Qt 6.9.1 源码。"
classes:
  - QSplashScreen
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSplashScreen：启动画面

QSplashScreen 是主窗口出现之前的启动画面，您的程序在装载配置、连接数据库的那几秒钟里，它替您占住屏幕，让用户知道咱们的程序还活着。它自己是一个无边框的顶层窗口，QMainWindow 和 QDialog 管的是程序跑起来之后的界面，它只管跑起来之前的这几秒。

创建它您只要一张图和三句话，图可以是现成的资源，咱们这里用 QPainter 现画一张，画完传进构造函数您就能用了：

```cpp
#include <QSplashScreen>
#include <QPainter>

QPixmap pix(500, 300);
pix.fill(QColor("#1E1E2E"));
QPainter p(&pix);
p.setPen(Qt::white);
p.drawText(pix.rect(), Qt::AlignCenter, "My Application");
p.end();

QSplashScreen splash(pix);
splash.show();
```

## showMessage 之后不写 processEvents，字也能上屏

您大概在哪都读到过一条老生常谈，showMessage 之后您要跟一句 `QCoreApplication::processEvents()`，不然的话画面就不刷新。笔者把 6.9.1 的源码对着看了一遍，这样的经验对状态文字本身是不成立的，因为 showMessage 自己就把刷新办了。

showMessage 存好了文字、对齐和颜色之后发出 `messageChanged`，接着它调的是 repaint（`qsplashscreen.cpp:169–178`）。这里的 repaint 不是 QWidget 的那个 repaint，QSplashScreen 重写了它，画完了之后再补一轮 `QCoreApplication::processEvents()`（`qsplashscreen.cpp:142–146`）。所以就算事件循环还没在 exec 里转起来，您写上去的消息当场就上屏了。首次显示了也是同一个道理，QEvent::Show 被它的 event() 拦下来，它等着窗口真的映射到屏幕，等的过程中一直在泵事件（`qsplashscreen.cpp:339–340`、`qsplashscreen.cpp:219–226`），所以第一笔绘制不会丢。

不过这层保障是围着 showMessage 转的，您的两步初始化之间要是没有一句 showMessage，主线程就一直闷在您的代码里，谁也泵不了事件。这时您的启动画面停在上一条消息上不动，桌面上连续几秒收不到它的任何回应，有的系统会给它挂上未响应的标记，用户点了画面想把它关掉，`mousePressEvent` 里那句 hide（`qsplashscreen.cpp:132–135`）也就排不上队了。所以笔者的建议是每一步初始化的头上都放一句 showMessage，文字替您把事件泵了，画面是活的，点击也处理得了。初始化步骤特别碎、不好逐条报消息的时候，您再手动补 processEvents，那段空闲里您别让它完全断流了。

## 文字画在哪，五像素的边距说了算

您想让状态文字居中在底部，就把 `Qt::AlignBottom | Qt::AlignHCenter` 传给 showMessage 的第二个参数，颜色是您的第三个参数。两个参数的默认值都不起眼，对齐默认了 `Qt::AlignLeft`，颜色默认了黑（`qsplashscreen.h:32–33`），深色的启动图上黑字您是看不见的，所以平时咱们这两项都显式传。

文字的实际落点由 drawContents 决定，可用的矩形是整个画面四边各让出五像素之后剩下的那一块（`qsplashscreen.cpp:289–290`），您的对齐旗标就在这块矩形里排布文字。常见的讲法说有一个 `setMessageRect()` 能给文字划一块自定义的区域，笔者在 6.9.1 的源码树里没有查到这个函数，状态栏里那个同名的 messageRect 是 QStatusBar 的内部函数，它跟启动画面是没有关系的。文字的位置只有对齐旗标加五像素边距说了算，您想让文字避开图上的图案，办法是把背景图的那一块留干净。

消息里带 HTML 标签的话走的是另一条路。`Qt::mightBeRichText` 判定您的消息像富文本，它就改用了 QTextDocument 的排版绘制（`qsplashscreen.cpp:291–312`），对齐旗标写进段落的格式里。您给消息包一层 `<font color="...">`，就能在一张画面上换您的颜色换字号，别的代码都不用动。

## 自定义绘制重写 paintEvent 画不出来，入口是 drawContents

您想在启动画面上叠一条进度条，顺着 QWidget 的习惯去重写 `paintEvent()`，写上去您会发现没有用。QSplashScreen 根本就没有重写过它的 paintEvent，绘制被它的 event() 在 QEvent::Paint 分支里截走，交给私有类的 handlePaintEvent（`qsplashscreen.cpp:331–347`、`qsplashscreen.cpp:319–328`）。那边画完了背景图，调的是虚函数 drawContents，showMessage 的文字也从这里出去（`qsplashscreen.cpp:327`）。您的子类重写 paintEvent，事件确实也到得了，因为 event() 处理完了 Paint 仍把事件交回 QWidget::event 做正常的分发，但您的重写排在 handlePaintEvent 之后落笔，效果就全看绘制的顺序了，这不是您能依赖的入口。

类文档给的正路就是重写 drawContents，官方的文字和您的自绘收在同一个入口里，顺序咱们自己说了算：

```cpp
class ProgressSplash : public QSplashScreen {
public:
    using QSplashScreen::QSplashScreen;
    void setProgress(float v) { m_progress = v; repaint(); }
protected:
    void drawContents(QPainter *painter) override {
        QSplashScreen::drawContents(painter);  // 官方的字照画
        painter->setBrush(QColor(0, 200, 120, 200));
        painter->drawRect(10, height() - 16,
                          int((width() - 20) * m_progress), 6);
    }
private:
    float m_progress = 0.0f;
};
```

setProgress 里咱们调 repaint 而不是 update，图的还是前面那一轮泵事件，进度一推进您的画面当场就换。想拿当前的背景图当底自己重画的话，`pixmap()` 返回的图不带 showMessage 写的字（`qsplashscreen.cpp:264–271`），但它按值返回了，您改的是隐式共享的副本，改动是回不到启动画面身上的，所以当底图读没问题，当画布写就不行了。

## finish 等的是主窗口上屏，不等它就有一瞬空档

装载收尾您建好主窗口、调了 `show()`，退场的时候把它交给 `splash.finish(&mainWindow)`。finish 拿到了主窗口，它还没有原生窗口句柄咱们就补一个，然后轮询等它的窗口句柄真的可见，等到了才 close 自己（`qsplashscreen.cpp:236–244`）。等待的实现是泵事件、投递事件、睡十毫秒，一圈圈地转，默认一千毫秒的超时（`qsplashscreen.cpp:206–229`）。它防的就是启动画面撤得比主窗口上屏还早，中间露出一瞬的空白桌面。

您只写 `splash.close()` 的话就没有这层等待，时序好的时候看不出来，慢的机器上那一瞬空档就露给用户了。finish 在 Qt 6 里只有带 QWidget 参数的版本，咱们这个主窗口的指针是省不掉的。

## 窗口多大、摆哪，图说了算

您不用给启动画面设尺寸和位置，setPixmap 把这些都办了。您的图存起来之后，它按图自带的 devicePixelRatio 折算出与设备无关的尺寸来 resize 窗口，再把窗口挪到所在屏幕的几何中心，图带了透明通道还给窗口开透明背景（`qsplashscreen.cpp:250–262`）。所以窗口就是图的大小，您的图特别大画面就特别大，合适的尺寸要在图上准备。高分屏的讲究也在尺寸这一步，您给两倍分辨率的图标上 dpr 2.0，窗口的逻辑尺寸就和您的设计稿一比一，绘制又开着平滑的缩放（`qsplashscreen.cpp:323`），画面是脆的。图不带 dpr 的话，高缩放的屏幕上窗口按物理尺寸摆，画面就发糊了。

多屏部署的您想让画面出在副屏上，用 5.15 起的第二个构造函数，头一个参数传的是 QScreen（`qsplashscreen.cpp:114–120`），setPixmap 的居中就落在那块屏上了。

## 跑一跑配套的工程

入门示例启动时您看到的头一样东西是一张现画的 500×300 启动画面，底部中间依次换了五条加载消息，每步之间停了几百毫秒，最后一条是绿色的启动完成，主窗口出现之后启动画面就收走了，窗口的状态栏里写着整趟启动花了多少秒。您在启动过程中点一下画面，它就当场隐藏了，这就是 `mousePressEvent` 那句 hide 的直接后果：

```bash
cmake -S src/examples/beginner/03-qtwidgets/70-qsplashscreen-beginner -B build/70-qsplashscreen-beginner
cmake --build build/70-qsplashscreen-beginner
./build/70-qsplashscreen-beginner/70-qsplashscreen-beginner
```

进阶示例演示的是 Qt 没有内置的两件事，主窗口已经显示出来了，启动画面随后盖上来居中显示了，四条加载消息按 600 毫秒一条排进了事件循环里走，总时长凑不满最短展示时长 3000 毫秒的话就补足了差值，然后对 windowOpacity 做 800 毫秒的渐变消隐，主窗口被请回前台重新拿了焦点。窗口里的 Replay Splash Screen 按钮能把整套流程再放一遍，您想反复看淡出的节奏就用它。您跑的两个示例都是窗口程序，终端里不会有输出给您看，照下面的命令跑起来看画面就行：

```bash
cmake -S src/examples/advanced/03-qtwidgets/70-qsplashscreen-advanced -B build/70-qsplashscreen-advanced
cmake --build build/70-qsplashscreen-advanced
./build/70-qsplashscreen-advanced/70-qsplashscreen-advanced
```

## 另见

- [速查：QSplashScreen](/cheatsheet/03-qtwidgets/70-qsplashscreen)，创建、showMessage、finish 和自定义绘制的速查卡。
- [手册：QWidget 基类](/beginner/03-qtwidgets/11-qwidget-base)，窗口显示、尺寸和坐标的基础。
- [手册：主窗口系统](/beginner/03-qtwidgets/07-main-window-system)，启动画面退场之后接管界面的 QMainWindow。
- [教程：测量首次可操作时间，再决定是否需要 QSplashScreen 启动画面](/gui/18-test-compat-deliver/04-time-to-first-window-splash)，启动画面值不值得做，量了再定。
- [文档：QSplashScreen（Qt 6）](https://doc.qt.io/qt-6/qsplashscreen.html)，[QPixmap](https://doc.qt.io/qt-6/qpixmap.html)，[QCoreApplication::processEvents](https://doc.qt.io/qt-6/qcoreapplication.html#processEvents)。
