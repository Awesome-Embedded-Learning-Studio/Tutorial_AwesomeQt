---
title: "QColorDialog：取消的空颜色、透明度通道和实时预览"
description: "用户取消为什么拿回一个无效颜色，半透明的颜色为什么要自己开选项，拖动时的实时预览怎么接，NoButtons 打开之后 colorSelected 为什么等不来。行为对照 Qt 6.9.1 源码。"
classes:
  - QColorDialog
  - QColor
  - QDialog
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QColorDialog：取消的空颜色、透明度通道和实时预览

QColorDialog 管的是弹出一个对话框，让您从中挑一种颜色，挑完了您拿回一个 QColor 就能去用了。它和 QFontDialog 同在标准对话框的这一组里，那边挑的是字体，这边挑的是颜色，字体那页的写法您也可以照着读。取色最常用的是静态的 `getColor()`，您写上这一段就能弹出来了：

```cpp
#include <QColorDialog>

QColor color = QColorDialog::getColor(
    m_canvas->color(),   // 初始颜色，取当前值
    this,                // 父窗口
    "选择颜色");
if (color.isValid()) {
    m_canvas->setColor(color);
}
```

这个静态函数的样子看着只有一行，可是它背后的对话框里藏着几处会让您愣一下的地方。取消时拿回的颜色、透明度通道的开关、拖动中的实时预览，还有去掉了按钮的实时面板，笔者在本页把这些地方顺着走一遍，走完了您把页尾配套的工程跑起来对一对。

## 用户取消，拿回来的是无效的颜色

不查返回值就直接用的代码不少见，后果是用户点了取消，您的界面还是变了色。取消时拿到的 QColor 是无效的，咱们能在源码里追到它的来路。函数体里临时造了一只对话框，`exec()` 完了取 `selectedColor()` 交还给您（qcolordialog.cpp:2202–2214）。用户点了取消或者点了窗口上的关闭，done 就走拒绝的分支，把选中的颜色整个写成 `QColor()`（qcolordialog.cpp:2307–2312），静态函数只是把这个空颜色递了回来。

无效的颜色用起来是不崩溃的，它被当成黑色的处理了，深色的主题里您还看不出变化，查起来就费劲了。而用户认真挑了纯黑，拿回来的颜色是有效的。所以取消和黑颜色是两种结果，`isValid()` 一查就分开了，这一句您要写在用的前头：

```cpp
if (color.isValid()) {
    applyColor(color);   // 取消时这里不进
}
```

## 半透明的颜色，要您自己开 ShowAlphaChannel

默认的对话框只让您调 RGB，挑出来的颜色 alpha 全是 255。要做水印、半透明遮罩这样的效果，您在 `getColor()` 的 options 里带上 `ShowAlphaChannel`，对话框里就多出了 alpha 的输入。您能用的这组选项一共四枚（qcolordialog.h:26–31），出厂时是全关着的，setOptions 收到了这枚选项之后，才去调 `showAlpha()` 把 alpha 的输入亮出来（qcolordialog.cpp:2089–2090）。文档还叮嘱了一句，选项要您在显示以前设好，显示中途再设就不保证立刻见效了（qcolordialog.cpp:2068–2072），所以您把选项写在 `getColor()` 的参数里最稳：

```cpp
QColor color = QColorDialog::getColor(
    QColor(255, 0, 0, 128),   // 半透明的红做初始色
    this, "选择透明颜色",
    QColorDialog::ShowAlphaChannel);
```

初始色带了 alpha 而您没开这枚选项，对话框就把它按不透明的处理了，用户挑了半天也调不出半透明来。选完的 alpha 在 `color.alpha()` 里，它的范围是 0 到 255，您拿去给 QPainter 填充，就能直接画出半透明来了。

## 拖动时的预览，靠的是 currentColorChanged

绘图工具里用户挑画笔的颜色，要一边拖一边看到画布上的效果，模态的 `getColor()` 做不到这件事，它把调用线程整个按住了，选完了才返回。这时您要自己构造一只 QColorDialog，把它的 `currentColorChanged` 连上。用户拖了色轮、点了色板、改了输入框，每改了一回颜色它就发一回。

自绘路径里发它的是内部的 QColorShower，`updateQColor()` 把旧的颜色留下来，改完了做比对，不同了才发（qcolordialog.cpp:1483–1489），所以一次拖动收到的其实是几十次高频的信号。原生路径上也有它的信号。initHelper 把助手上的同名信号，连到了对话框上（qcolordialog.cpp:1866–1871）。信号就这样转了进来。您的槽函数里要做重的活，比如您要重渲染一张大图，那您就拿 QTimer 垫一层防抖，拖动起来就不至于卡了。

## NoButtons 一开，colorSelected 就等不来了

您照实时预览的路数把 `NoButtons` 也打开，对话框就成了没有按钮的浮动面板，可是这件事里有一个回头咬您的细节。按钮整排藏掉是 setOptions 做的（qcolordialog.cpp:2089）。而接受的路，只挂在 OK 按钮的 clicked 上（qcolordialog.cpp:1853）。按钮一没了，`colorSelected` 就没了入口。用户点了窗口的关闭退出去，走的其实是拒绝的分支，选中的颜色又被清成了空（qcolordialog.cpp:2307–2312），您连在 `colorSelected` 上的槽等一辈子也等不到调用。

所以 live 面板的产出您要从 `currentColor()` 里拿，预览的逻辑直接连 `currentColorChanged` 就够了，`colorSelected` 在这套玩法里是等不来的。还有一处要您自己补：用户拖了半天的颜色，点了取消，画布已经停在没人确认的颜色上了。取消的回退没有现成的钩子，您把打开时刻的颜色存下来，连上了 `rejected` 描回去就行：

```cpp
QColor saved = canvas->color();
auto *dlg = new QColorDialog(saved, this);
dlg->setOption(QColorDialog::DontUseNativeDialog);
connect(dlg, &QColorDialog::currentColorChanged,
        canvas, &Canvas::setColor);      // 拖动时预览实时变
connect(dlg, &QDialog::rejected, canvas, [canvas, saved] {
    canvas->setColor(saved);             // 取消，描回原色
});
dlg->show();                             // 非模态，不按住主窗口
```

## 十六个自定义色格子，整个进程共享一份

对话框的底部有两排格子，上排是 Qt 内置的基本色，下排装的是自定义色。下排的十六格是全进程共享的，格子数写死在了枚举上，自定义的是十六格，基本色排的是六行八列（qplatformdialoghelper.cpp:239–244）。底层的数据住在 QColorDialogStaticData 里，开机的时候基本色按 RGB 立方体填好，自定义色一律填成了白色等着（qplatformdialoghelper.cpp:248–256）。类文档写明了后果，所有的颜色对话框共用同一份数据，程序运行期内它是一直记得的（qcolordialog.cpp:509–511），您在设置页存过一色，画板里再开对话框它还在原地。

写格子用的是静态的 `setCustomColor(index, color)`（qcolordialog.cpp:533–536），底层的入口有越界的守卫，索引出了 16 就直接返回了，您看不到报错，也没有给您警告（qplatformdialoghelper.cpp:347–350），调试时您只能看着格子不动。所以索引您要拿 `customCount()` 现问现用（qcolordialog.cpp:513–516）。macOS 的原生对话框上这个函数用不了，您要用就配上 `DontUseNativeDialog`（qcolordialog.cpp:528–532）。

## 原生对话框走不走，看平台也看选项

默认的态度写在 init 里，写的是能用了原生就用原生（qcolordialog.cpp:1694–1695）。canBeNativeDialog 列了否决的清单，命中了 `AA_DontUseNativeDialogs` 或者 `WA_DontShowOnScreen`，或者您设了 `DontUseNativeDialog` 选项，任何一条命中了都回自绘。类名对不上的也回自绘，比如您继承了 QColorDialog（qcolordialog.cpp:1915–1928）。

真有助手的平台是 GTK3 和 macOS 两家。GTK 那边把 `ShowAlphaChannel` 转给了 `gtk_color_chooser_set_use_alpha`（qgtk3dialoghelpers.cpp:211）。可可那边的助手对着 NSColorPanel，调的是 `setShowsAlpha`（qcocoacolordialoghelper.mm:325–328）。Windows 这边有一个容易误会的点。`USE_NATIVE_COLOR_DIALOG` 是一行注释掉了的测试宏，您能在 qwindowsdialoghelpers.cpp:42 找到它。所以在 Qt 6.9 的 Windows 上，您见到的永远是 Qt 自绘的那版。对话框已经显示了，您补上 `DontUseNativeDialog` 也来得及，setOptions 检测到了这枚选项，就把原生助手撤下、重新造出自绘的界面（qcolordialog.cpp:2084–2086）。

## 吸管按钮，处处不一定有

对话框里的 Pick Screen Color 按钮就是吸管，点了它您就能在屏幕上取色。这个按钮不是处处都造的。initWidgets 里过了 `supportsColorPicking()` 这一关，才把它摆了出来（qcolordialog.cpp:1746–1753），判据是平台有没有 ScreenWindowGrabbing 的能力，或者取色的服务（qcolordialog.cpp:1908–1913）。您不想让用户碰它，`NoEyeDropperButton` 这枚选项就是它的隐身开关（qcolordialog.cpp:2091–2092）。

## 跑一跑配套的工程

配套的入门工程在 `src/examples/beginner/03-qtwidgets/64-qcolordialog-beginner`，您按下面的命令构建、运行：

```text
cmake -S src/examples/beginner/03-qtwidgets/64-qcolordialog-beginner -B build/64-qcolordialog-beginner
cmake --build build/64-qcolordialog-beginner
./build/64-qcolordialog-beginner/64-qcolordialog-beginner
```

您跑起来会看到一个桌面窗口，上沿的一行文字报着当前颜色的十六进制值和 RGB、Alpha，中间是一大块棋盘格的预览，底部给您摆了三个按钮。您点“选择颜色”，模态的对话框弹出，确认了预览区和信息行就一起换新。您点“选择透明色”，对话框里多出了 alpha 的调节，挑个半透明的颜色，棋盘格就从颜色的底下透出来了。您点“实时预览”，弹出一个没有按钮的对话框，拖动了色轮，预览区就实时地跟着变。

这里有一个值得您留意的看点，示例连了 `currentColorChanged`，却没连上取消回退的 `rejected`，您拖了半截点了窗口的关闭，预览就停在没人确认的颜色上了。这正是上面取消回退那段要您补的地方，您把 `rejected` 连上描回原色，这段就算补齐了。

## 另见

- [速查：QColorDialog](/cheatsheet/03-qtwidgets/64-qcolordialog)，弹框选色、透明度、实时预览和自定义色格的速查卡。
- [手册：QFontDialog](/beginner/03-qtwidgets/65-qfontdialog)，同一个路数的字体选择对话框，静态函数换成了 getFont。
- [手册：QDialog 基类](/beginner/03-qtwidgets/60-qdialog)，exec 与 open 的模态语义。
- [教程：在 QColorDialog 和 QFontDialog 里试过几套外观，再决定是否保留](/gui/08-window-commands-dialogs/12-colordialog-fontdialog-preview)，现在的值与选定的值各住在哪里、接受和拒绝时各回到哪个值。
- [文档：QColorDialog（Qt 6）](https://doc.qt.io/qt-6/qcolordialog.html)，[QColor（Qt 6）](https://doc.qt.io/qt-6/qcolor.html)。
