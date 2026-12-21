---
title: "QWidget：窗口大小、显示隐藏和窗口标志"
description: "resize 和 move 给的是哪套坐标，setFixedSize 到底改了什么，show 之后再改窗口标志为什么要重建窗口，WA_TranslucentBackground 顺手补设了谁，isVisible 和 isHidden 差在哪。行为对照 Qt 6.9.1 源码。"
classes:
  - QWidget
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QWidget：窗口大小、显示隐藏和窗口标志

QWidget 是所有界面控件的共同基类，窗口的大小、位置、可见性和窗口标志，接口都长在它的身上，QPushButton 和 QLabel 用的也是同一套。给窗口里的控件排位置是布局系统的活，几种按钮各自的机制，咱们写在手册的 [QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base) 一页里了。

创建顶级窗口的时候，您只要给它设好大小和标题，再调一句 show 就成了：

```cpp
#include <QWidget>

auto *window = new QWidget;
window->resize(800, 600);
window->move(100, 100);
window->setWindowTitle("演示窗口");
window->show();
```

## resize 和 move 给的是客户区那套坐标

您写了 `resize(800, 600)`，屏幕上量出来的窗口比 800×600 要宽一圈，边框和标题栏是操作系统在客户区外面加的，不计进这个数的。`move(100, 100)` 那边是反过来的，顶级窗口的位置含着边框一起算，它给的是窗口左上角在屏幕上的位置。您在源码里能看到，这两套坐标其实是同一个变量 `crect` 加一个开关，`move()` 的代码里写着，窗口创建过了就把 `posIncludesFrame` 关掉，交给系统那一层去换算的（`qwidget.cpp:7159–7173`），`resize()` 走的是同一条路的宽度一半（`qwidget.cpp:7219–7231`）。

控件还没 show 的时候，行为是源码里的另一支，`move()` 和 `resize()` 都只改本地的矩形，边框有多大还是不知道的，等窗口创建完了再统一折算。您想在显示以前拿到含边框的几何，那是要落空的，`frameGeometry()` 在创建之前是给不出真值的。

所以您的代码里对顶级窗口用 `move()` 加 `resize()` 就够了，要一步到位同时定下位置和大小的话，您才用 `setGeometry()`。子控件头上这几句话不成立的，它们的几何归布局管，您手写的 `move()` 在下一次布局刷新时会被覆盖回去。

## setFixedSize 动的是最小和最大，尺寸策略没动

您可能听说过设了 `setFixedSize()` 控件的尺寸策略就变成了 Fixed，咱们对着源码看它到底做了什么（`qwidget.cpp:4124–4138`）：

```cpp
void QWidget::setFixedSize(int w, int h)
{
    Q_D(QWidget);
    bool minSizeSet = d->setMinimumSize_helper(w, h);
    bool maxSizeSet = d->setMaximumSize_helper(w, h);
    if (!minSizeSet && !maxSizeSet)
        return;
    // ……按需刷新几何约束，最后补一次 resize(w, h)
}
```

它做的是把最小尺寸设成了 w×h，把最大尺寸也设成了 w×h，再补一句 `resize(w, h)` 把当前的大小挪过去。`QSizePolicy` 一个字都没碰的，策略还是您原来的策略。布局分配空间时会被这个范围卡住的，效果上看控件确实不再变了，可 `sizePolicy()` 读回来的还是旧值。

这个差别在您读别人的代码时会用上。给按钮写了 `setFixedSize(120, 40)` 之后又写 `setSizePolicy(QSizePolicy::Expanding, …)`，策略是改成了，布局还是一分空间都不给它的，因为最大尺寸已经定在 120 上了。想让控件占满一行的话，您放开最大尺寸才行，`setMaximumSize(QWIDGETSIZE_MAX, QWIDGETSIZE_MAX)` 就是干这个的。

## show 之后再改窗口标志，原生窗口要重建

窗口显示出来以后您调了 `setWindowFlags()`，界面会闪了一下，焦点和选中状态也可能跟着丢了。原因是窗口标志变了以后，Qt 走的是换父的路子（`qwidget.cpp:10608–10622`），只要旧的或新的标志里有 `Qt::Window`，它就调 `setParent(parentWidget(), flags)` 把原生窗口整个地销毁重建。换父的文档里写明了后果的，控件就变成了不可见，要您自己再调一次 show（`qwidget.cpp:10674–10675`）。

示例的代码里“无边框切换”那个按钮就是这么写的，`setWindowFlags(flags)` 后面又跟了一句 `show()`，您点它的时候窗口会明显地闪一下，您别当成程序写得不好了，这本来就是重建原生窗口要付的代价。置顶切换和工具窗口切换的按钮，走的也是同一个路数。

所以窗口标志您要在 show 以前定好，构造函数里写完就别再动了。程序运行中途确实要变的场景，比如全屏和无边框之间的切换，重建是绕不开的，您能做的是把变化的次数压到最少，别在一个循环里反复地设。

## WA_TranslucentBackground 打开时会顺手补设一个属性

做半透明窗口的时候，您给 `setAttribute(Qt::WA_TranslucentBackground)` 之后直接就能看到效果，您并没有再写过 `WA_NoSystemBackground`。这不是巧合的，setAttribute 的实现里对这个属性有一个专门的分支，它为真的时候顺手把 `WA_NoSystemBackground` 也设上了（`qwidget.cpp:11573–11578`）：

```cpp
    case Qt::WA_TranslucentBackground:
        if (on)
            setAttribute(Qt::WA_NoSystemBackground);
        d->updateIsTranslucent();
        break;
```

`WA_NoSystemBackground` 管的是 paintEvent 之前的背景预填充，您不设它的话，系统默认的背景色会把控件填满，半透明就看不见了。Qt 替咱们补了这一步，省了一行代码。

不过示例的构造函数里两个属性都显式写了。咱们建议您照这个写法来，补设属于隐式的行为，读代码的人看 `WA_TranslucentBackground` 一行看不出背景预填充也关了，两个都写出来了，窗口为什么透明就一目了然了。

## isVisible 和 isHidden 差的是父控件那一层

面板明明被您调过 `hide()`，为什么 `isVisible()` 是假的、`isHidden()` 也是假的，上面的问题出在两个函数查的东西不一样。`isVisible()` 查的是控件自己和整条父链上的控件都可见，`isHidden()` 只查控件自己有没有被您 `hide()` 过（`qwidget.h:878–883`），文档里是写明了分界的，isHidden 为真的时候，isVisible 必定是假的，反过来就是不成立的，您会碰到控件既不可见、也没被隐藏过的情况（`qwidget.cpp:8296–8298`）。

您用一个场景记它就够了。子控件自己从来没有被隐藏过的，它的父窗口 hide 了，这时子控件的 `isHidden()` 是假的、`isVisible()` 也是假的，它只是跟着父窗口一起看不见了。您要判断“这个控件现在屏幕上看得见吗”，用的应该是 `isVisible()` 或者它的否定，`isHidden()` 留给您回答显式隐藏过没有的问题。

`setVisible(bool)` 是两个函数背后统一的入口，show 和 hide 都转给它了（`qwidget.cpp:8309`），您按条件切换某个面板的可见性时，连到信号上的话，一句就够了：

```cpp
connect(checkbox, &QCheckBox::toggled,
        panel, &QWidget::setVisible);
```

## 跑一跑配套的工程

入门示例的窗口里，咱们把本页的几样都摆进去了，窗口属性那组是三个按钮的，管的是大小、位置和标题的修改，可见性一组管的是信息面板和两个重叠标签的层级，窗口标志一组切换的是置顶、无边框和工具窗口，底部一组演示的是固定尺寸和最小尺寸：

```bash
cmake -S src/examples/beginner/03-qtwidgets/11-qwidget-base-beginner -B build/qwidget-base-beginner
cmake --build build/qwidget-base-beginner
./build/qwidget-base-beginner/11-qwidget-base-beginner
```

它是个图形界面的程序，终端里是不会有输出的，您操作之后能看到的是下面这些。窗口右下角的标签实时显示着当前的大小，最小尺寸生效了以后，您往小里拖窗口会停在 500×350。可见性组里您点“显示/隐藏信息面板”，绿色的面板整块地消失又回来，内容是不变的，因为隐藏是不释放内存的。两个重叠的标签上您点了“raise() 提升”，也点了“lower() 降低”，红色的标签跑到了蓝色标签的前面还是后面，随您点的是哪个按钮。窗口标志组里您点“无边框切换”，标题栏就消失了、窗口也闪了一下，之后您按住窗口拖动，它就跟着您的鼠标走，这部分拖拽是 DraggableWidget 自己接了鼠标事件做出来的。您点“工具窗口切换”，窗口在多数 Linux 桌面上会变成不进任务栏的样式，具体的样子由您的窗口管理器定。

## 另见

- [速查：QWidget](/cheatsheet/03-qtwidgets/11-qwidget-base)，窗口属性、可见性和尺寸约束的速查卡。
- [手册：布局系统](/beginner/03-qtwidgets/01-layout-system)，子控件的几何归谁管。
- [手册：QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base)，几种按钮的分工。
- [手册：对话框系统](/beginner/03-qtwidgets/06-dialog-system)，QDialog 的用法。
- [教程：用 CMake 构建第一个窗口：从 QApplication 到 QWidget](/gui/01-first-window/02-first-window-with-cmake)，第一个窗口怎么建。
- [教程：窗口关了，控件归谁管：QObject 对象树和 C++ 对象寿命](/gui/02-object-collaboration/01-who-owns-the-widgets)，父对象和释放。
- [教程：建议尺寸、最小尺寸和 QSizePolicy 如何共同约束布局](/gui/05-stretchable-window/04-sizehint-minimum-and-sizepolicy)，三个尺寸数的配合。
- [文档：QWidget（Qt 6）](https://doc.qt.io/qt-6/qwidget.html)，[QSizePolicy](https://doc.qt.io/qt-6/qsizepolicy.html)，[窗口与对话框](https://doc.qt.io/qt-6/application-windows.html)。
