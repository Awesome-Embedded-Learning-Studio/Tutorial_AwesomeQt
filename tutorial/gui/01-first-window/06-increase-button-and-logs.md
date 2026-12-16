---
title: "给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化"
description: "给阅读器设置窗口加“增大字号”按钮：槽函数怎么写、connect 怎么连，qDebug 日志在终端里没动静时咱们去哪找，在 Qt Creator 里打断点看调用栈，再做一个到上限值的实验，弄清 valueChanged 为什么不响。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化

您多半已经嫌输入框右侧的上箭头不顺手了：一次只走一磅，您想从 12 磅到 20 磅得点八下。咱们在这一篇里给它配一个专门的按钮，咱们点它一步就加两磅，然后咱们在 Qt Creator 里用日志和断点，看清一次点击在程序里走过的路。等您把字号一路点到 48 再点按钮，咱们看到预览一动不动，这个看起来很怪的现象，咱们读完就能解释了。

上一篇的工程您照第 4 篇搭到今天，手里的 `SettingsWindow` 是这个样子：三个控件成员挂在类上，`size_label` 和输入框摆进了 `size_row`，咱们构造函数的末尾还留着一句 `applyFontSize(font_size_spin_->value())`，所以窗口一出来，您看到的预览就已经是 12 磅。咱们要动的东西不多，咱们逐样加。

## 点一下，加两磅

按钮咱们从头文件加起。咱们打开 `settings_window.h`，在第 4 篇声明 `applyFontSize` 的那个 `public slots:` 底下，咱们再加一个槽：

```cpp
public slots:
    void applyFontSize(int pointSize);
    void increaseFontSize();
```

`public slots:` 这个位置咱们跟第 4 篇保持一致，您别把它挪到 `private slots:` 底下，挪了的话临时脚本调用它会报“函数是私有的”。成员 `increase_button_` 咱们也写进类声明，`QPushButton` 是 Qt 的按钮控件，头文件里您要多包含一行 `#include <QPushButton>`。

构造函数里咱们把它建出来，加进 `size_row` 那一排（`size_label` 和输入框第 4 篇已经摆好了）：

```cpp
increase_button_ = new QPushButton(QStringLiteral("增大字号"), this);

size_row->addWidget(increase_button_);
```

槽函数咱们只写一行。咱们把“当前值加 2”这件事交给输入框自己的 `setValue` 去做：

```cpp
void SettingsWindow::increaseFontSize()
{
    font_size_spin_->setValue(font_size_spin_->value() + 2);
}
```

输入框是字号这项数据的正主，预览只是跟着它走的显示。咱们把改动从输入框进去，它发出的通知就只剩 `valueChanged` 一个出口，预览的更新逻辑仍然是上一篇连好的那个 connect。

构造函数的末尾，咱们把这个按钮也连上：

```cpp
connect(increase_button_, &QPushButton::clicked, this, &SettingsWindow::increaseFontSize);
```

`QPushButton::clicked` 在您松开鼠标左键时发出。咱们编译运行一遍，您点几下按钮，预览的字就一格一格变大。

## 让每一次变化留下痕迹

光看着界面猜程序干了什么，咱们觉得效率不高。咱们在 `applyFontSize` 里加一行日志，把每次进来的值记下来。`qDebug` 是 Qt 的调试输出流，用法您按 `std::cout` 来理解就行，咱们串上几样东西就能打出一行：

```cpp
void SettingsWindow::applyFontSize(int pointSize)
{
    qDebug() << "字号变为" << pointSize << "磅";
    QFont font = preview_label_->font();
    font.setPointSize(pointSize);
    preview_label_->setFont(font);
}
```

`QDebug` 的头文件就是 `<QDebug>`，咱们记得在 `settings_window.cpp` 顶部补上包含。加了这行之后有个连带效果，您要知道：构造函数末尾那句 `applyFontSize(font_size_spin_->value())` 现在也会打日志，您还没看到窗口，它就已经喊了一声“字号变为 12 磅”。

咱们想看日志的实效，又懒得把按钮点上二十次的，就在 `main.cpp` 里临时把窗口的构建和显示换掉，咱们直接调这个槽来模拟连点。这一段咱们当临时脚本用，跑完就换回原来的 `main.cpp`：

```cpp
int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    SettingsWindow window;

    for (int i = 0; i < 20; ++i) {
        window.increaseFontSize();
    }

    return 0;
}
```

## 终端里怎么没动静

咱们在本机的 Linux 终端里跑这个程序，咱们期待的那串“字号变为”咱们一声都没听到，程序安安静静就退出了。日志去哪了呢？

机器上装的是 Qt 6.12.0，它的默认消息处理在检测到 stderr 没接着终端时，就把日志交给 systemd 的日志服务 journald，而不写终端。这个分岔写在 Qt 6.9.1 的源码里，位置是 `qtbase/src/corelib/global/qlogging.cpp` 的 `systemd_default_message_handler`：`shouldLogToStderr()` 为假时，它就把咱们打的日志送进 journald，不再往下走 stderr 的路。终端里没看见的日志，咱们可以用 `journalctl` 查用户会话的日志去找。

想看日志直接出现在终端或 Qt Creator 的应用输出窗格里，咱们给程序加一个环境变量就行：

```bash
QT_FORCE_STDERR_LOGGING=1 ./build/reader-settings
```

这个变量在 6.9.1 的同一份源码里有说明（`qlogging.cpp` 里 `shouldLogToStderr` 的注释，300 行附近）：咱们把它设成 1，Qt 就替咱们保证日志走 stderr。咱们在 Qt Creator 里跑的时候，就在左边项目的运行设置（Projects 模式下的 Run 一页）里把 `QT_FORCE_STDERR_LOGGING` 加进运行环境，咱们把值填成 1。加上它之后咱们再跑，临时 `main` 的真实输出是下面这样：构造那一声加连点二十声，咱们从头到尾数是 19 行：

```text
字号变为 12 磅
字号变为 14 磅
字号变为 16 磅
字号变为 18 磅
字号变为 20 磅
字号变为 22 磅
字号变为 24 磅
字号变为 26 磅
字号变为 28 磅
字号变为 30 磅
字号变为 32 磅
字号变为 34 磅
字号变为 36 磅
字号变为 38 磅
字号变为 40 磅
字号变为 42 磅
字号变为 44 磅
字号变为 46 磅
字号变为 48 磅
```

这 19 行咱们数过，第一行来自构造函数的那次调用，后面 18 行来自咱们的循环。咱们连点了二十次，咱们只听到从 14 磅到 48 磅的 18 声，第 19、20 两次连点咱们连一声都没听到。这个沉默就是咱们这一篇最想让您看清的东西。不过在碰它之前，咱们用断点看一眼活着的调用栈。

## 在 Qt Creator 里打断点

咱们把真正的 `main.cpp` 换回来（构建窗口、`show()`、`exec()` 的那个版本），咱们再编译一遍。然后在 `increaseFontSize` 里调用 `setValue` 的语句上打断点：您在编辑器左侧行号旁边的竖条上点一下，出现红点就成了。

按左下角的绿色三角启动调试（快捷键 F5），窗口出来以后您点一下“增大字号”，您就看到程序停在红点上。底下的视图页里有个变量视图（Locals），咱们能在里面看到 `pointSize` 这类局部量的当前值。

这一刻最能看东西的是调用栈查看器（Call Stack）。咱们从上往下读，一次点击走过的路径都在里面，大致是这么几层：

1. `SettingsWindow::increaseFontSize`：咱们的槽，是点击把它请出来的
2. `QSpinBox::setValue`：咱们调的它
3. `QAbstractSpinBox` 内部判断新值要不要发通知
4. `QSpinBox::valueChanged`：值真的变了，信号从这里发出
5. `SettingsWindow::applyFontSize`：上一篇连好的槽接住通知

栈的最底层是 `QApplication::exec` 的事件循环，您的点击作为鼠标事件被它派给按钮，这才有了上面这一串。每一层上您点一下，编辑器就跳到那层的现场，变量视图也换成那层的局部量。咱们建议您在 `QSpinBox::setValue` 那层停一停：待会儿的实验里，程序也会走进它的，但第 3 层的判断会走出另一个结果。

咱们按 F5 放行，程序回到事件循环里接着等咱们下一次输入。咱们也能在日志里多看到一行“字号变为”。

## 到顶之后再点一次

现在咱们做实验。您把字号一路点到 48（这个范围咱们上一篇就用 `setRange(8, 48)` 定好了，咱们要的上限就是 48），咱们让预览停在上限上。您再点一次“增大字号”。

咱们看到预览不动，咱们也听不到新的日志，应用输出窗格在咱们眼前安安静静。可程序明明执行了 `setValue(48 + 2)`，断点也在调用 `setValue` 的语句上停过呀。

答案在调用的差别里。咱们翻 Qt 6.9.1 源码 `qtbase/src/widgets/widgets/qspinbox.cpp` 的 192 到 196 行，咱们看到 `setValue` 把值连同 `EmitIfChanged` 这个标记一起交给内部实现去做。官方文档的 value 属性那页咱们也翻了，咱们在里面看到一句更直白的话：`setValue() will emit valueChanged() if the new value is different from the old one`，按它的说法，新值和旧值不同的话，咱们才能听到 `valueChanged` 发出来。咱们设的上限 48 拦在门口，咱们传的 50 进门就被夹回了 48。咱们现在的旧值是 48，传进去的又落回 48，信号自然就不发了，预览也就不动了。咱们把它汇总成一句话：按钮和槽都尽职地跑了，被跳过的只有发通知那一步，而界面上所有的事都靠通知驱动。

您可以在断点下亲眼核对：字号 48 时您再点按钮，您走到调用栈里 `QAbstractSpinBox` 内部那层时，变量视图里能找到夹值之后的 48，再往下就没有 `applyFontSize` 了。“值没变就不发通知”这个设定替咱们省掉了海量的无效刷新，但它也提醒咱们，咱们写代码时不能默认“调了 setter，订阅者就一定收到”。第二卷里咱们会专门处理由此衍生的问题：两个控件互相改值时，咱们怎样不让通知转成循环。

临时的实验代码您清掉，工程保持成正式的样子：按钮和日志都在，`main.cpp` 回到构建窗口的版本。这一篇的窗口已经能靠日志和断点“看见”自己了，下一篇咱们借 Designer 换一种方式摆控件，看看它和手写布局各自的代价。

## 官方文档参考

本篇的日志输出是笔者在 Qt 6.12.0、GCC 16.2.1、CMake 4.4.4 的环境下编译运行记录下来的，`setValue` 的夹值与 `EmitIfChanged` 行为咱们对照过 Qt 6.9.1 源码 `qtbase/src/widgets/widgets/qspinbox.cpp`。

- [QSpinBox 文档](https://doc.qt.io/qt-6/qspinbox.html) — value 属性一节写明了 `setValue` 只在新旧值不同时发出 `valueChanged`，正文链接随线上文档更新到最新小版本。
- [QDebug 文档](https://doc.qt.io/qt-6/qdebug.html) — 调试输出流的用法。
- [Qt Creator 调试文档](https://doc.qt.io/qtcreator/creator-debugging.html) — 断点、变量视图和调用栈查看器的官方说明。
