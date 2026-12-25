---
title: "一改字号，预览就变：第一次连接信号与槽"
description: "用 connect 的函数指针语法把 QSpinBox 的 valueChanged 连到 applyFontSize：信号槽此刻必需的概念，Q_OBJECT 与 moc 只讲用得上的部分。"
current_status:
  title: 示例有试跑记录
  detail: 第 1 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 一改字号，预览就变：第一次连接信号与槽

上一篇咱们留下了一个悬着的观察：输入框的数值变了，预览文字却纹丝不动的。这一篇咱们用一根线把它们牵起来，线就是 Qt 的信号与槽机制。您跟着笔者在构造函数里加一条 connect，之后您改一次字号，预览就立刻跟着变了，这就是咱们要的效果。程序行为笔者按 Qt 6.9.1 的源码与文档核对，本篇代码笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 上编译运行过。

## connect 一行接通两头

咱们的改动只有一处，咱们在 settings_window.cpp 的构造函数里，布局代码的后面添上这两行：

```cpp
    // 一改字号，就把新值交给 applyFontSize 去刷新预览
    connect(font_size_spin_, &QSpinBox::valueChanged,
            this, &SettingsWindow::applyFontSize);
```

`connect` 是 QObject 提供的函数，咱们要传给它四个参数。头两个参数说的是发信号的一方，也就是对象 `font_size_spin_` 和它要发的信号 `&QSpinBox::valueChanged`。后两个参数说的是收信号的一方，也就是收信号的对象 `this`，和收到之后要调用的槽 `&SettingsWindow::applyFontSize`。信号（signal）是控件对外广播的事件，`QSpinBox` 的 `valueChanged` 带着一个 int，值每变一次它就发一回的。槽（slot）是咱们这边接住事件的成员函数，`applyFontSize` 正好收的就是一个 int。写法上咱们用的是函数指针（`&QSpinBox::valueChanged` 这样的取地址形式），参数的类型对不上，编译器当场就把咱们拦下了，不用等到运行时才发现连错了。

构建还是咱们熟悉的老样子，AUTOMOC 和文件列表咱们上一篇都备好了。您把 `cmake -B build` 和 `cmake --build build` 敲一遍就行。咱们把程序跑起来，您点输入框的上下箭头，或者您直接敲个数，预览文字的字号当场就变了。您敲键盘改数值也一样生效，因为不管值的变化来自鼠标还是键盘，`valueChanged` 都会发的。

## 这一刻 Q_OBJECT 与 moc 在做什么

信号槽能用的，背后靠的是元对象系统，咱们把眼下用得上的部分挑出来说。

咱们要记的 moc 职责只有一条：它给信号做翻译。`QSpinBox` 的 `valueChanged` 不是普通函数，它的实现是 moc 生成的。moc（元对象编译器）读带 Q_OBJECT 宏的类，把类里的信号翻译成真正的函数代码，谁 connect 了它，信号带的参数也是它递到槽那边去的。这个翻译是构建时做的，AUTOMOC 替咱们自动跑，上一篇咱们开过开关了，所以您什么都没感觉到。

咱们自己写的 `SettingsWindow` 也带着 Q_OBJECT，咱们把 `applyFontSize` 声明在了 `public slots:` 底下。在咱们眼下做的连接里，它其实就是一个被函数指针调用的成员函数，笔者实测过（Qt 6.12.0），就算您把这个宏删掉，眼下这个工程照样能编译、能跑起来的。那为什么还要带着它？因为类一旦要声明自己的信号、要用属性和动态翻译，没有 Q_OBJECT 的话 moc 就不给它生成代码，那些功能就全都无从谈起了。咱们把它当成继承 QWidget 的固定搭配带上，后面几篇用不着您再操心。

函数指针的连接是编译器帮咱们把关的。Qt 还有另一套用字符串宏的老写法（SIGNAL 和 SLOT 包起来的老写法），错别字要等到运行时才暴露的。函数指针的写法咱们从头就用，类型不对的话编译就不过，写错的代价小得多。

## 官方文档参考

`valueChanged` 这个信号只在值变化的时候发出，笔者核对过 Qt 6.9.1 的源码（qtbase 的 qspinbox.cpp 与 qabstractspinbox.cpp 里 setValue 的实现），程序行为笔者以 6.9.1 为基线、代码在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · QSpinBox](https://doc.qt.io/qt-6/qspinbox.html)：valueChanged 信号的说明，值只在变化时通知。
- [Qt 文档 · Signals and Slots](https://doc.qt.io/qt-6/signalsandslots.html)：信号槽机制与函数指针语法的官方介绍。
- [《信号与槽》：五种连接写法和跨线程投递](/beginner/01-qtbase/02-signal-slot)：本站入门教程里已有的深度篇，五种连接写法与跨线程投递都在那里展开。
- [Qt 源码分析 · 信号槽底层 activate 调用链](/expert/01-qtbase/02-signal-slot-internals-expert)：源码分析线里讲信号发射调用链的一篇，咱们这篇暂且不进去。

窗口活起来了，您一改输入框预览就跟着变了。第二卷开篇的[《窗口关了，控件归谁管》](/gui/02-object-collaboration/01-who-owns-the-widgets)会接着信号槽的话题往下走，咱们到时候再去接它。下一篇咱们给字号旁边添一个增大按钮，您点一下它就加两磅，顺带用断点和 qDebug 看看数值在程序里是怎么流动的。
