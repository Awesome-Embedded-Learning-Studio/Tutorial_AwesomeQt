---
title: "把窗口拖到另一块屏幕：高分屏、缩放比例与可用区域"
description: "用 Qt 6 的高分屏机制解释逻辑像素与 devicePixelRatio，用 QScreen 的 availableGeometry 和 QGuiApplication::screenAt 把窗口拉回用户看得见的可用区域。"
current_status:
  title: 示例有试跑记录
  detail: 第 5 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 把窗口拖到另一块屏幕：高分屏、缩放比例与可用区域

您在[让用户调整两栏比例，重新打开时恢复 QSplitter 的分隔位置](/gui/05-stretchable-window/07-splitter-position-restored)学会了保存分隔位置，窗口的状态能跨启动保留了。这一篇咱们处理状态之外的另一种变数：窗口的位置是保住了，可屏幕本身变了。用户在外接的显示器上把窗口挪到角落，回到工位的时候拔掉了显示器，程序再打开时窗口可能停在一片没有屏幕的虚空里。等您学完，您能解释逻辑像素跟物理像素差在哪，知道 `devicePixelRatio` 是什么，还能把跑丢的窗口拉回所在屏幕的可用区域。高分屏机制笔者按 doc.qt.io 的 High DPI 页核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 屏幕变了，坐标跟着变

咱们要弄清的头一件事，是 Qt 6 眼里的屏幕。High DPI 页写明了 Qt 的模型，应用程序工作在与显示设备无关的坐标系里，官方的叫法是设备无关像素，咱们常说的逻辑像素就是它，逻辑像素与物理像素之间的换算比例叫 `devicePixelRatio`。比例是 1.0 的时候一个逻辑像素对应一个物理像素，比例是 2.0 的时候一个逻辑像素对应 2×2 个物理像素，窗口的 `width()` 返回的始终是逻辑值，咱们写的布局代码不用关心屏幕密不密。

多块屏幕接在一台电脑上的时候，桌面系统把它们拼成共用的一个大坐标系，窗口从一块屏幕拖到另一块屏幕上的时候，Qt 会跟着目标屏幕的缩放比例重新换算。麻烦出在保存的位置上，上次保存的坐标落在了已经拔掉的屏幕上，窗口就在屏幕外了。High DPI 页的提醒还在，别假定某块屏幕的边缘之外还是屏幕，判断位置的时候，咱们要在屏幕列表里做。屏幕列表来自 `QGuiApplication` 的接口，咱们调用 `screens()` 就能拿到。咱们定了两步的对策，头一步查清窗口所在的屏幕，第二步把窗口限制进那块屏幕的可用区域。

## 缩放比例怎么看

笔者写了一个小实验程序，把屏幕信息和窗口的缩放都打印出来。咱们手边多半没有第二块高分屏，Qt 给了模拟的办法，咱们设 `QT_SCALE_FACTOR` 环境变量就能伪造出一个全局缩放，High DPI 页写明了这样的测试途径。笔者用同一份代码跑了两遍：

```text
// 默认状态
screen geometry: QRect(0,0 800x800)
screen dpr: 1
window dpr: 1

// QT_SCALE_FACTOR=1.5
screen geometry: QRect(0,0 533x533)
screen dpr: 1.5
window dpr: 1.5
```

代码里咱们一行都没改，屏幕从 800 变成了 533，这就是逻辑像素的解释。屏幕的物理大小没动，每个逻辑像素扛的物理像素多了 1.5 倍，Qt 报给程序的逻辑尺寸就缩成了 800 除以 1.5。窗口的 `devicePixelRatio` 跟着所在屏幕走，程序里所有坐标运算继续用逻辑值就够了，您只有在读像素级的资源、算真实渲染尺寸的时候才需要拿它乘一下。

## 可用区域比屏幕小一圈

`QScreen` 的 `availableGeometry` 是这块屏幕上允许放窗口的区域，Qt 文档写明了它会刨掉窗口管理器保留的地带，任务栏和常驻面板都算在刨掉的范围里。`geometry` 是屏幕的完整矩形，`availableGeometry` 是刨完之后的，用户的窗口该被限制在后者里。笔者在实验平台上打印时两者相等，都是 800×800 的矩形，这个平台是 offscreen 的，连任务栏的影子都没有，桌面平台上任务栏占掉的部分就是两者的差。文档里还有一个例外咱们得心里有数，X11 上只有单显示器且窗口管理器设置了工作区原子的系统才报得出真实的可用区域，其余情况它退化为完整的矩形，咱们对这个值在 X11 上要少一分信任。

## 多屏拼合与高清素材

咱们把窗口限制进单块屏幕之后，多屏拼合还有一处文档写明的提醒要看。High DPI 页讲了虚拟桌面的拼法，Qt 把屏幕的尺寸按缩放比例缩小、位置不动，缩放比例不同的两块屏幕拼在一起，虚拟桌面里可能出现谁都不覆盖的空隙，文档管这样的现象叫岛屿状的几何。所以文档的告诫咱们要照办，别假定一块屏幕边缘之外紧挨着的就是另一块屏幕的位置，咱们做跨屏判断的时候，从屏幕的列表里逐块核对才稳，列表还是 `QGuiApplication`::screens() 给的。高分屏还有一层素材的事要办，物理像素多了，图标不给高清的版本就会发虚，文档写的办法是给图标准备高分版本，按 `logo@2x.png` 这样的命名放进 `QIcon`，Qt 运行时自动挑合适的一份。

## screenAt 与把窗口拉回可用区域

查一个坐标落在哪块屏幕上的问题，咱们用的接口是 `QGuiApplication::screenAt`，它接收的是全局坐标，落在屏幕外的时候返回 `nullptr`。笔者的实验里 `screenAt`(10, 10) 返回了屏幕，而 `screenAt`(90000, 0) 返回了空。把跑丢的窗口拉回来，咱们用的是这样的函数：

```cpp
void keepOnScreen(QWidget* window)
{
    const QRect avail = window->screen()->availableGeometry();
    const QRect frame = window->frameGeometry();
    QPoint topLeft = frame.topLeft();
    topLeft.setX(qBound(avail.left(), topLeft.x(), avail.right() - frame.width() + 1));
    topLeft.setY(qBound(avail.top(), topLeft.y(), avail.bottom() - frame.height() + 1));
    window->move(topLeft);
}
```

窗口所在的屏幕由 `window->screen()` 给出，可用区域也取自这块屏幕的矩形，四个方向各做一次夹取的操作之后，窗口的左上角就落回了区域内。笔者故意把窗口挪到 x 与 y 都是 5000 的位置再夹取，两遍运行的结果是这样的：

```text
// 默认状态，屏幕 800x800
window pos before clamp: QPoint(5000,5000)
window pos after clamp: QPoint(396,496)

// QT_SCALE_FACTOR=1.5，屏幕 533x533
window pos before clamp: QPoint(5000,5000)
window pos after clamp: QPoint(131,231)
```

同一个跑丢的位置，两种缩放下都被拉回了各自屏幕的右下区域内，拉回后的坐标跟屏幕的逻辑尺寸走。窗口宽度大于屏幕的极端情况是咱们这个函数管不了的，`qBound` 的上限会小于下限，真要支持的话得再加一层判断，读者写自己的版本时记得想到这一层。恢复位置与夹取的配合，咱们第 7 篇保存分隔位置的路子可以直接沿用，位置和比例都存进 `QSettings` 的键里，启动的时候读出来夹取一次再应用。

> 配图待制作：读者看到的双屏坐标示意图（对照：窗口跑出屏幕外与夹取回可用区域两种状态）

## 官方文档参考

高分屏机制笔者以 [Qt 文档 · High DPI](https://doc.qt.io/qt-6/highdpi.html) 核对，屏幕几何与 `screenAt` 笔者以 [Qt 文档 · QScreen](https://doc.qt.io/qt-6/qscreen.html) 核对（两页笔者都打开过），代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · High DPI](https://doc.qt.io/qt-6/highdpi.html)：逻辑像素模型、`devicePixelRatio` 与 `QT_SCALE_FACTOR` 测试途径。
- [Qt 文档 · QScreen](https://doc.qt.io/qt-6/qscreen.html)：geometry、`availableGeometry` 的含义与 X11 的例外。

布局能扛住屏幕的变化之后，还有一类考验来自文字本身的变化。下一篇咱们把界面上的文案换成长译文和从右向左的文字，看看咱们的布局还站不站得住。
