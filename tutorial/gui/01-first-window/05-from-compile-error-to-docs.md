---
title: "从一条编译错误找到对应版本的 Qt 文档"
description: "咱们故意弄出三条真实会发生的错误：漏 include、connect 参数类型对不上、漏写 Q_OBJECT 让字符串式 connect 在运行时失败。每条都贴本机真实报错，教您怎么从报错里的类名走到对应版本的 Qt 文档。"
current_status:
  title: 教材已成稿
  detail: 第 1 章 · 第 5 节
  variant: published
---

# 从一条编译错误找到对应版本的 Qt 文档

错误是最好的老师，这一篇咱们就请它来上课：咱们故意把上一篇的设置窗口弄出三条真实会发生的错误，一条一条看它们怎么炸，再从报错文字走到 Qt 文档的对应页面。有一条要跟您对齐：这一篇站在手写版上讲，您要是还停在 04 篇的 Designer 版，就按那一篇结尾的办法回到手写版，咱们再开工。三条报错全部是笔者在本机（Qt 6.12.0、GCC 16.2.1、CMake 4.4.4）真实编译出来的，涉及 Qt 行为的地方笔者另外对照了 Qt 6.9.1 的源码，出处咱们随文标注。咱们读完这一篇，您再遇上报错就不慌了，您能顺着报错里的类名查到权威的解释。

## 第一条：漏了一个 include

咱们把 `settings_window.h` 顶部的 `#include <QPushButton>` 删掉再编译，窗口里明明多了一个按钮，编译器却在头文件里就报错了：

```text
In file included from /tmp/gui-snippets/08-errors/e1/build/reader-settings_autogen/EWIEGA46WW/moc_settings_window.cpp:9,
                 from /tmp/gui-snippets/08-errors/e1/build/reader-settings_autogen/mocs_compilation.cpp:2:
/tmp/gui-snippets/08-errors/e1/build/reader-settings_autogen/EWIEGA46WW/../../../settings_window.h:21:5: error: ‘QPushButton’ does not name a type
   21 |     QPushButton* increase_button_;
      |     ^~~~~~~~~~~
```

咱们读它的报错文字，咱们收获有两个。第一个收获是看报错的位置：最外层的 `In file included from` 链条穿过 AUTOMOC 生成的中间文件，真正出错的是咱们自己的 `settings_window.h` 第 21 行，那一行是按钮成员的声明。CMake 工程的报错路径又长又绕，您顺着链条找到自己文件名的那一行，就找对地方了。第二个收获是认识报错的主语：`QPushButton` does not name a type，编译器在它认识的名字清单里没找到 `QPushButton`。C++ 对类型的要求是声明在前、使用在后，include 干的就是把声明搬进来的活，咱们删掉的正是那一行。

咱们顺着类名走，就能查到文档了：`QPushButton` 是一个类名，咱们拿它去 Qt 文档里搜，搜索结果第一页就是它的类文档。咱们看到文档开头写着它属于 Qt Widgets 模块，还给出头文件 `#include <QPushButton>` 和 CMake 的 `find_package` 写法。类文档的 Header 一栏就是咱们需要的答案，咱们把它包含回去，错误就平了。

## 第二条：connect 的参数类型对不上

信号和槽的参数类型，Qt 在编译时会替咱们对一遍。咱们把 `applyFontSize` 的参数从 `int` 改成 `const QString&`，让它接不住 `valueChanged` 发出的整数。咱们再编译一遍就能拿到一大段模板报错，咱们把核心几行摘给您看（无关的模板细节咱们摘掉了）：

```text
/usr/include/qt6/QtCore/qobject.h: In instantiation of ‘static QMetaObject::Connection QObject::connect(const typename QtPrivate::FunctionPointer<Prototype>::Object*, Func1, const typename QtPrivate::ContextTypeForFunctor<Func2>::ContextType*, Func2&&, Qt::ConnectionType) [with Func1 = void (QSpinBox::*)(int); Func2 = void (SettingsWindow::*)(const QString&); typename QtPrivate::FunctionPointer<Prototype>::Object = QSpinBox; typename QtPrivate::ContextTypeForFunctor<Func2>::ContextType = SettingsWindow]’:
/tmp/gui-snippets/08full/e2/settings_window.cpp:24:12:   required from here
   24 |     connect(font_size_spin_, &QSpinBox::valueChanged, this, &SettingsWindow::applyFontSize);
/usr/include/qt6/QtCore/qobject.h:274:64: error: no matching function for call to ‘makeCallableObject<void (QSpinBox::*)(int)>(void (SettingsWindow::*)(const QString&))’
```

看着吓人的模板报错，咱们挑要紧的几行读给您：方括号里那两句是关键，`Func1 = void (QSpinBox::*)(int)` 是咱们给的信号，它发给咱们一个 `int`。`Func2 = void (SettingsWindow::*)(const QString&)` 是咱们给的槽，它找咱们要一个 `QString`。整数变不成字符串的话，编译器就给咱们报 `no matching function`。咱们把槽签名改回 `int`，或者改连本来就发字符串的 `textChanged(const QString&)` 信号，咱们走哪条都通。

这里还有个咱们亲眼遇到的例外要告诉您：咱们把槽参数从 `int` 改成 `double` 试过一次，您猜怎么着，居然一次就编过了。`valueChanged` 发出的整数能隐式变成小数，编译器就放行了。类型检查只在变不过去的时候拦您，所以签名写得宽并不总安全，咱们给槽的参数照着信号的文档写，是最省心的。

怎么查到信号的准确签名？咱们打开文档里 `QSpinBox` 的 Signals 一节，`valueChanged(int i)` 这一行咱们看到白纸黑字写着。文档页面跟着线上版本更新这件事咱们也碰到了，咱们写作时打开看到的已经是 Qt 6.12.1 的页面了，`valueChanged` 的参数类型在 6.9.1 里也是一样的 `int`，这一点咱们在 6.9.1 源码 `qtbase/src/widgets/widgets/qspinbox.h` 里核过。

## 第三条：漏了 Q_OBJECT，运行时才炸

前两条编译器都替咱们拦住了，最后的它拦不住。咱们把 `SettingsWindow` 里的 `Q_OBJECT` 宏删掉，把两条 connect 换成字符串式的老写法：

```cpp
connect(font_size_spin_, SIGNAL(valueChanged(int)), this, SLOT(applyFontSize(int)));
connect(increase_button_, SIGNAL(clicked()), this, SLOT(increaseFontSize()));
```

`SIGNAL` 和 `SLOT` 两个宏在咱们手里只是把参数变成字符串，编译期什么都没检查，所以构建一路绿灯。咱们一运行，改动字号的代码还没来得及干活，stderr 里就冒出下面的两行：

```text
qt.core.qobject.connect: QObject::connect: No such slot QWidget::applyFontSize(int)
qt.core.qobject.connect: QObject::connect: No such slot QWidget::increaseFontSize()
```

咱们看着有点懵的地方是那个 `QWidget::`，咱们的槽明明定义在 `SettingsWindow` 里呀。原因咱们说得清：`Q_OBJECT` 宏要靠 moc（元对象编译器）展开成一份元对象数据，字符串式的 connect 就按它来查槽。咱们把宏一删，moc 就不给 `SettingsWindow` 生成数据了，Qt 只能退回基类 `QWidget` 的元对象去找，咱们自然一无所获。咱们把 `Q_OBJECT` 加回去，警告就消失了。

这也是咱们全书一直用 `connect(发送者, &类::信号, 接收者, &类::槽)` 指针写法的原因之一：信号和槽的名字直接写成代码，编译器当场就替咱们对参数，`Q_OBJECT` 缺不缺它也管得着咱们。字符串式写法在老代码里咱们还会遇到，您看到 `SIGNAL`、`SLOT` 两个大写宏就知道那是哪一路的写法。

## 从报错走到对应版本的文档

咱们把三条错误走下来，查文档的路子给您汇成几步。您从报错里挑出类名（`QPushButton`、`QSpinBox` 之类的），拿它到 doc.qt.io 的搜索框里查。类文档的 Header 一栏告诉您 include 写什么。参数类型您翻 Signals 和 Public Slots 两节就能看到，咱们在这里顺口提一句。

在线文档默认展示的是最新版本，您机器上的 Qt 偏旧的话，个别接口就对不上您查到的写法。要逐字对应您手上的版本，咱们推荐随 Qt 一起装到本地的 Qt Assistant：它打开的就是您这套库自带的离线文档，版本和您编译用的严格一致，您断网也能查。在线页面和离线文档都有版本切换的入口，咱们核对 6.9.1 行为时走的也是它。

咱们再往深一层看，源码永远是最硬的出处。咱们在 03 篇核 `setValue` 夹值，在这一篇里核 `valueChanged` 的签名，翻的都是 `qt_src/qt6.9.1/` 里的文件，报错里出现的 `qspinbox.h`、`qspinbox.cpp` 正是它们的名字。文档告诉您约定是什么，源码告诉您机器到底怎么做的，咱们把两层对上，就不用再猜了。

## 官方文档参考

本篇三条报错与运行期警告都是笔者在 Qt 6.12.0、GCC 16.2.1、CMake 4.4.4 的本机环境里原样记录的，`valueChanged` 的签名与 `Q_OBJECT` 断言咱们核对自 Qt 6.9.1 源码。

- [QPushButton 文档](https://doc.qt.io/qt-6/qpushbutton.html) — Header 一栏写着 `#include <QPushButton>`，include 缺失时咱们照它补。
- [QSpinBox 文档](https://doc.qt.io/qt-6/qspinbox.html) — Signals 一节列着 `valueChanged(int i)` 的准确签名，链接随线上文档更新。
- [QObject 文档](https://doc.qt.io/qt-6/qobject.html) — `Q_OBJECT` 宏与元对象系统的总说明。
- [Qt Creator 调试文档](https://doc.qt.io/qtcreator/creator-debugging.html) — 需要单步跟运行时行为时的官方指引。
