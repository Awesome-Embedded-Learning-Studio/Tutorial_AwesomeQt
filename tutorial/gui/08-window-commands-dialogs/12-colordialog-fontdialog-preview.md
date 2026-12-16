---
title: "在 QColorDialog 和 QFontDialog 里试过几套外观，再决定是否保留"
description: "咱们给颜色和字体对话框接上实时预览的信号，弄清现在的值与选定的值各住在哪里，接受和拒绝的时候各回到哪个值，再把这条线跟设置窗口的预览、已应用对上。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 12 节 · Qt 6.12.0
  variant: verified
---

# 在 QColorDialog 和 QFontDialog 里试过几套外观，再决定是否保留

挑颜色和挑字体是外观设置里最常见的两问，Qt 给的答案是 QColorDialog 和 QFontDialog，两个都是配好界面的现成对话框。这一篇咱们把它们接上实时预览的信号，用户在对话框里还没点确定的时候，咱们这边的预览就跟着换，试过几套都不满意的话，点取消就一切回到没动过的样子。您跟过上一篇的预览态与已应用态，同一条思路咱们在这一篇里放到标准对话框里再走一遍。您读完之后，手里有一条编译通过的信号线路，桌面上的对话框弹出来是什么样，您也知道该试哪几步了。行为笔者按 Qt 6.9.1 的源码与文档核对过，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 两个实时信号，一条预览线

QColorDialog 的 currentColorChanged 信号和 QFontDialog 的 currentFontChanged 信号，就是标准对话框版的 valueChanged。用户在对话框里点色块、拖滑杆、换字族的时候，两个实时信号就一路跟着发了，咱们连上它们，把收到的值刷到自己的预览区，对话框还没到您点确定的那一刻，主窗口的样子就已经跟着换了色。线路的接法跟咱们自己的设置窗口是同一套：

```cpp
QObject::connect(color_dialog, &QColorDialog::currentColorChanged, color_dialog,
                 [](const QColor& color) {
                     std::fprintf(stderr, "currentColorChanged: %s\n",
                                  qPrintable(color.name()));
                 });
QObject::connect(font_dialog, &QFontDialog::currentFontChanged, font_dialog,
                 [](const QFont& font) {
                     std::fprintf(stderr, "currentFontChanged: %s\n",
                                  qPrintable(font.family()));
                 });
```

离屏模式弹不出真的对话框，线路本身是笔者验证过的，信号都连好了之后，笔者就用程序把各条路触发了一遍。运行打印出来的日志原样贴在下面：

```text
currentColorChanged: #2f6f4f
colorDialog currentColor before close: #2f6f4f
color dialog rejected
currentFontChanged: Noto Sans CJK SC
fontDialog currentFont before close: Noto Sans CJK SC
currentFontChanged: Noto Sans CJK SC
fontSelected: Noto Sans CJK SC
```

头两行是咱们在程序里调用 `setCurrentColor(QColor(QStringLiteral("#2f6f4f")))` 的结果，currentColorChanged 跟着发了，currentColor 读回来的也是这个值。这里有个细节您要知道，程序里预置当前值也是会触发实时信号的，咱们写代码的时候要想到这一点，别把初始化的那一次当成用户的操作来处理。用户拖出来的信号您在桌面上才能亲眼看到，亲手试的步骤是这样的，您把上面两段连接写进一个工程，色对话框弹出来了之后，您就在自定义颜色里多点几个色块，每点一次预览区就变一次色的，字体对话框里您换一个字族（就是字体家族）、拖一个字号，预览的文字就跟着换脸了。拖动的过程中没有一个值被提交，这就是实时预览的全部含义，跟咱们第九篇里输入框的预览态是一回事。

落到自己的工程里，预览的接法就是把信号连到主窗口的控件上，比如咱们给阅读器新备一个独立的 QLabel 当外观预览：

```cpp
auto* preview = new QLabel(QStringLiteral("预览文字"), main_window);
QObject::connect(color_dialog, &QColorDialog::currentColorChanged, main_window,
                 [preview](const QColor& color) {
                     preview->setStyleSheet(QStringLiteral("color: %1").arg(color.name()));
                 });
```

您注意连接的接收者写的是主窗口，接收者选对了，对话框销毁的时候连接就跟着断了，预览的控件还稳稳地留在主窗口里。这套写法跟咱们设置窗口里 valueChanged 连预览是同一个模子，信号从哪来都是一样的，接的一端才是您要照看好的东西。

## 原生对话框会绕开咱们这条线

有一处环境差异您要记得，两个对话框在 Windows 和 macOS 上默认用的是系统原生的对话框，原生那套不经过 Qt 的控件实现，上面连的实时信号线路就没有了。咱们在离屏模式验证线路能通，靠的就是 Qt 自己画的那套对话框，源码里的 setCurrentColor，在遇到原生对话框被使用的时候，就直接把值转给平台助手返回了，qt_src/qt6.9.1 的 qcolordialog.cpp 里就这么写的。所以您在桌面工程里要连实时预览的信号，颜色和字体对话框都得设上 DontUseNativeDialog 的选项，不然代码是对的，信号却是一次都不来的，查起来还以为是自己连错了。静态函数 getColor()、getFont() 的 options 参数也能把这项带上，换来的是信号和界面在各个平台上都行为一致。

## 接受和拒绝，各回哪个值

现在的值与选定的值，两个对话框守着的都是这样两层。现在的值就是上面连信号用的 currentColor 与 currentFont，对话框开着的时候它一直在变着。选定的值要等关闭了才定下来，QColorDialog 的 colorSelected 信号与 selectedColor() 读数，QFontDialog 的 fontSelected 信号与 selectedFont() 读数，走的都是这一层。日志的最后三行就是接受路径的样子，您点确定的时候，QFontDialog 发了一次 currentFontChanged，紧接着又发了 fontSelected，接受的时候选定值落定这样的次序，是笔者在 qfontdialog.cpp 的 done() 实现里核对过的，6.9.1 的做法是接受时记下了选定值，随后才把信号发了出来。

拒绝的路咱们也走了，日志里的 color dialog rejected 就是它，这一行的打印连在 rejected 信号上。拒绝之后选定的值就被清掉了，selectedColor() 返回的是无效的颜色，selectedFont() 返回的是空的 QFont 对象，您拿 family() 去探它之前，得认清字体对象本身是空的，主窗口预览过的那些试探值一个都不留下来。您回看第九篇的取消，那里退回的是 applied_size_，标准对话框的取消退回到“没有选择”，思路咱们看着是同一个，试探是试探的事，落定是落定的事，两层状态咱们得分得清清楚楚，用户的界面才不会偷偷变掉。

> 配图待制作：咱们画一张值流向的对照图，左边是实时信号一路推着预览变的，右边是接受与拒绝两个出口各自带回的值（对照：QColorDialog 与 QFontDialog 两列并排）

## 官方文档参考

currentColorChanged 与程序预置当前值的关系，笔者核对的是 Qt 6.9.1 源码 qcolordialog.cpp 里 setCurrentColor 的调用链。接受时 currentFontChanged 与 fontSelected 的发出次序，笔者在 qfontdialog.cpp 的 done() 里核对过。下列文档笔者都打开看过：

- [Qt 文档 · QColorDialog](https://doc.qt.io/qt-6/qcolordialog.html)：currentColorChanged、colorSelected、selectedColor() 的说明。
- [Qt 文档 · QFontDialog](https://doc.qt.io/qt-6/qfontdialog.html)：currentFontChanged、fontSelected、selectedFont() 的说明。
- [临时预览和已应用的字号分别存在哪里](/gui/08-window-commands-dialogs/09-preview-versus-applied-state)：预览态与已应用态的分工，本篇是它在标准对话框里的样子。

下一篇咱们说错误提示，看看 QMessageBox 什么时候才值得弹出来，行内提示又怎么替咱们少打断用户一次。
