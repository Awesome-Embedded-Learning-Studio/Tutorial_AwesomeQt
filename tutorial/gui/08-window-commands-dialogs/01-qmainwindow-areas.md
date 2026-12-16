---
title: "给阅读器分出正文区、工具区和状态区：QMainWindow"
description: "咱们把阅读器从 QWidget 换成 QMainWindow，中央控件交给正文，菜单栏放命令入口，状态栏报短消息，再用它打开已有的设置窗口。"
current_status:
  title: 示例有试跑记录
  detail: 第 8 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 给阅读器分出正文区、工具区和状态区：QMainWindow

咱们前七卷里的窗口一直拿 `QWidget` 当顶层，设置窗口到今天也还是它的老样子，因为 `QWidget` 自己不懂什么叫正文、什么叫状态栏，里面的区域全靠咱们用布局一层层排。阅读器这样的窗口就不一样了，它天生就分成好安排的几块，中间的一大片拿来读，顶上的一条放命令入口，底下的一条随时报告咱们刚才做了什么。这一篇咱们用 `QMainWindow` 把这几块交给主窗口自己去管，再让菜单里的“设置…”打开您已经很眼熟的那个设置窗口。您跟着第一卷写过多文件的 CMake 工程，也连过信号与槽了，这些就是咱们的起点。您读完之后，手里的 `reader-window` 工程能编译能运行，正文区、菜单栏、状态栏也各就各位了。行为笔者按 Qt 6.9.1 的源码和文档核对过，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译并运行过。

## 三块区域各有各的主人

`QMainWindow` 是专门给主窗口准备的窗口类，它在 `QWidget` 之上补了一套自己的排版：菜单栏站在顶上，而状态栏垫在底下，中间留给咱们一个“中央控件”。中央控件是您头一次见的词，它就是占住中间整片区域的那个控件，咱们给一个主窗口只能配一个它。咱们的阅读器拿 `QTextEdit` 当中央控件，长长的样例文字就显示在它里面。

代码的分工很清楚，样例文字咱们备成了一份常量，跟着就把编辑区建出来交给主窗口了：

```cpp
const char16_t* kSampleText =
    u"这是一段用来充作正文的样例文字。阅读器把它显示在中央的编辑区里，"
    "您可以拖动窗口、改变字号，观察各个区域怎样各自变化。\n";

central_text_ = new QTextEdit(this);
central_text_->setObjectName(QStringLiteral("central_text_"));
central_text_->setPlainText(QString::fromUtf16(kSampleText));
setCentralWidget(central_text_);
```

然后咱们往菜单栏里挂一条命令，咱们给命令补上名字，再往状态栏里放上要显示的消息：

```cpp
QMenu* file_menu = menuBar()->addMenu(QStringLiteral("文件"));
settings_action_ = file_menu->addAction(QStringLiteral("设置…"), this, &ReaderWindow::openSettings);
settings_action_->setObjectName(QStringLiteral("settings_action_"));

statusBar()->showMessage(QStringLiteral("就绪"));
```

`menuBar()` 和 `statusBar()` 都是 `QMainWindow` 的成员函数，咱们头一回调用它们的时候，对应的栏就已经建好了，所以不需要咱们自己去 `new`。菜单里的“设置…”是一条 `QAction` 而不是按钮，它是什么、凭什么能顶一条命令的班，下一篇笔者专门讲它。

咱们这一行里还埋了一个您暂时用不上的小机关，就是给 `settings_action_` 调的 `setMenuRole(QAction::NoRole)`。您在 macOS 上会看到 Qt 做菜单合并，可它认的不是菜单上的中文，qmenubar.cpp 里那套启发式匹配的是英文词，config、options、setup、settings、preferences 这些词命中了才往应用菜单里搬，咱们菜单里的设置命令不在那批词里，它在 mac 上也哪儿都不会去了。咱们把这行写死，图的是三个平台的行为一致，命令一直留在咱们自己的文件菜单里。您日后发 mac 版、想让用户在应用菜单里见着偏好设置的时候，再把角色交还给 Qt 去启发式匹配就是了。

## 编译运行，看中央控件站的位置

工程咱们起名叫 `reader-window`，代码放在咱们下面要摆的五个文件 `reader_window.h`、`reader_window.cpp`、`settings_window.h`、`settings_window.cpp` 和 `main.cpp` 里。设置窗口的代码沿用前几卷的样子，它此刻还是 `QWidget` 的顶层窗口，咱们只把它当现成的窗口打开，不改它的代码。`main.cpp` 里笔者在窗口显示之后打印了几行：

```cpp
QWidget* central = window.centralWidget();
fprintf(stderr, "central widget class = %s\n", central->metaObject()->className());
fprintf(stderr, "central geometry = %d, %d, %d x %d\n",
        central->geometry().x(), central->geometry().y(),
        central->geometry().width(), central->geometry().height());
fprintf(stderr, "menuBar actions = %d, statusBar visible = %d\n",
        window.menuBar()->actions().size(), int(window.statusBar()->isVisible()));

window.settingsAction()->trigger();
fprintf(stderr, "after openSettings, status bar message = \"%s\"\n",
        window.statusBar()->currentMessage().toUtf8().constData());
```

输出里的第 4 行是命令被触发之后才有的，`settings_action_` 咱们前面已经用 `setObjectName` 命了名，这里就用它的访问函数把命令取出来，`trigger()` 等于替用户点了一次菜单里的“设置…”。

窗口设的是 720 乘 480，笔者在 offscreen 平台跑出来的输出是这样的：

```text
central widget class = QTextEdit
central geometry = 0, 23, 720 x 435
menuBar actions = 1, statusBar visible = 1
after openSettings, status bar message = "已打开设置窗口"
```

您拿这几个数对着窗口读一遍，就明白 `QMainWindow` 是怎么把这块地分好的。窗口的宽是 720，中央控件的宽也是 720，可见宽度全归了中间。高度 480 里中央控件只分到了 435，而它的纵坐标是 23，那正是顶上菜单栏占掉的一条，剩下的高度又被底下的状态栏拿走了一些。这些数字随平台和样式而异，您跑出来的菜单栏高度未必还是 23，可咱们的格局是同一个，中间的归中央控件，边缘的归菜单栏和状态栏，主窗口替咱们把地都分好了。

咱们把 `openSettings()` 挂在 `public slots` 里，设置窗口要等到咱们头一次用它时才创建，咱们创建完就让它显示、提到前台，又往状态栏里写了“已打开设置窗口”。您看输出里的最后一行，消息确实已经在状态栏上了。

> 配图待制作：读者看到的阅读器窗口分区标注截图，正文区、菜单栏、状态栏三块分别指出来（对照：同一个窗口用 QWidget 加 QVBoxLayout 手工排出来的版本）

## 状态栏的短消息，借了要还

咱们写在状态栏里的“就绪”，还有后写上去的“已打开设置窗口”，都是 `showMessage` 放上去的临时消息。临时是它的本意，界面上发生了值得告诉用户、又不值得一直挂着的事，咱们就写一条上去，它过一会儿自己就消失了。消失的时机，到讲工具栏和状态栏的那一篇，咱们拿计时器量给您看，这里的分工咱们就这么定，咱们只让状态栏放短时反馈，而阅读进度、文件名这类要一直显示的内容，应该放进某个控件的文字里，不能靠咱们反复刷状态栏。

窗口的地咱们分完了，可咱们的“设置…”现在只是菜单里的孤命令，等用户想常用它的时候，菜单就不够快了。下一篇咱们看一条 `QAction` 命令怎样同时住进菜单、工具栏和快捷键里。

## 官方文档参考

行为笔者以 Qt 6.9.1 的 qmainwindow.cpp 源码与 [Qt 文档 · QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html) 核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QMainWindow](https://doc.qt.io/qt-6/qmainwindow.html)：中央控件、菜单栏与状态栏的归属。
- [Qt 文档 · QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)：本篇充作正文区的编辑控件。
