---
title: "在栈、父对象和智能指针之间选择一种所有权安排"
description: "咱们用阅读器设置窗口的控件做实验，比较栈对象、父对象名下和智能指针三种所有权安排的边界，弄清 QPointer 能救什么、std::unique_ptr 和 QObject 混用会炸在哪。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 在栈、父对象和智能指针之间选择一种所有权安排

咱们接着上一篇的对象树往下走，假定您手里的 `reader-settings/` 还在，三个控件也都挂在 `SettingsWindow` 的名下。工具链咱们不动，还是您用熟的 Qt 6、CMake 和 C++17。等您读完这一篇，就该能按位置给每个对象挑一种所有权安排了，也就是在栈、父对象和智能指针里给您的对象三选一，而且您能说出 `QPointer` 和 `std::unique_ptr` 各自在什么条件下安全。行为基线依然是 Qt 6.9.1 的源码与官方文档，笔者用来编译实验片段的环境是 Qt 6.12.0，两处的差异笔者会当场注明。

## 栈对象挂上父对象，顺序对了才不出事

咱们把最容易出事的组合摆出来。您可能想给 `main` 里的窗口直接配一个栈上的按钮，让对象树替您管它：

```cpp
QWidget window;
QPushButton button(&window); // 栈对象挂了父对象
```

咱们把声明顺序反过来试一次，也就是让 `button` 写在 `window` 的前面，咱们再用 `setParent` 把它挂过去，这样一来析构时 `window` 就排在 `button` 的前面了：

```cpp
QPushButton button; // 声明在 window 之前，析构就排在 window 之后

QWidget window;
button.setParent(&window);
```

笔者在本机（Qt 6.12.0 的 offscreen 平台）跑过这个版本，程序退出时的退出码是 134，进程收到的是 SIGABRT，分配器当场拦下了咱们的重复释放。这个版本要走到析构那一步才会出事的，您照着写完别急着奇怪它没动静，程序会停在 `exec()` 里等着咱们的，等您关一次窗口或者让程序退出，析构发生了，崩溃就落在那一刻了，笔者的 134 也是这么拿到的。根因咱们在上一篇已经见过了，`window` 析构时按孩子名单把 `button` 删了一遍，栈展开又按 C++ 的规则把 `button` 删了第二遍，同一个对象就挨了两次 `delete`。官方文档在 `QObject` 析构函数的警告里写的正是这个后果，咱们的孩子要是放在栈上或全局区里，程序迟早会崩的，出处见 [QObject 文档](https://doc.qt.io/qt-6/qobject.html)的析构函数一节。

那顺序正常的版本呢？`window` 声明在前、`button` 挂父对象在后，析构时 `button` 就走在 `window` 的前面了。`button` 析构时把自己从父亲的孩子名单里摘掉了，等 `window` 析构时名单已经空了，笔者跑了同样的实验，程序也就正常退出了，退出码是咱们预期的 0。所以栈加父对象并非绝对禁区，只是它把安全性押在了咱们的声明顺序上，往后随便哪次重构都可能把顺序给调换了，咱们建议别把顺序上的押注留给未来的自己。

## 父对象名下的堆对象，是窗口控件的家常安排

`reader-settings/` 用的就是这样的家常安排，控件是 `new` 出来的，父亲传的是 `this`，生命周期就交给了对象树。它的好处咱们已经验证过两回了，父亲析构时孩子就跟着走了，泄漏在咱们身上从来没有发生过。它的代价咱们也要认清，孩子的一切归父亲管，您不能在父亲还活着的时候随手 `delete` 一个孩子，因为父亲的名单里还挂着它，等父亲走时会对一个已释放的地址再删一次。真要让某个控件提前退场的话，咱们用的是 `deleteLater()`，它把删除的动作安排给了事件循环，等当前这轮事件处理完了它再动手，延迟删除的细节咱们第二卷后面会有一篇专门来处理。

## QPointer 只管引用，不管删除

`QPointer` 是给持有别人家对象引用的场合准备的。它看起来像咱们常用的普通指针，但对象被销毁的那一刻它会自己清空，咱们拿一个挂在临时父亲名下的对象试试：

```cpp
QObject* parent = new QObject;
QPointer<QObject> child = new QObject(parent);

qDebug("before delete: child isNull = %d", child.isNull());
delete parent;
qDebug("after  delete: child isNull = %d", child.isNull());
```

笔者在本机（QtCore，Qt 6.12.0 的 offscreen 平台）跑出的输出是：

```text
before delete: child isNull = 0
after  delete: child isNull = 1
```

父亲没了，`child` 就自己变成了空指针，咱们访问它之前用 `isNull()` 问一句，悬空引用就避开了。要认清的是 `QPointer` 不删任何东西，它只是咱们手里的一位观察者，孩子照样归对象树管理的。文档给它的定位就是被监护指针，`T` 必须是 `QObject` 的子类，出处见 [QPointer 文档](https://doc.qt.io/qt-6/qpointer.html)的类说明。咱们自己的窗口代码里用不上它，它值钱的地方是别处长期保存的引用，比如另一个类里记着的某个可能提前退场的控件。

## std::unique_ptr 和 QObject，凑不到一起

C++ 侧的标准答案是 `std::unique_ptr`，但咱们把它和 `QObject` 混用时要格外当心，因为两边都想管咱们这边的删除。咱们看这个写法：

```cpp
auto host = std::make_unique<QWidget>();
std::unique_ptr<QPushButton> button(new QPushButton(host.get()));

host.reset(); // 父对象析构，先删掉了 button
button.reset(); // unique_ptr 再删一次
```

`button` 传了父亲，进了 `host` 的孩子名单，`unique_ptr` 手里又握着同一个地址。`host` 走了之后，名单就把 `button` 删了，`unique_ptr` 析构时咱们又删了一遍，笔者跑出的结果是进程直接段错误退出，退出码是咱们看到的 139，一行遗言都没留给咱们。这类的崩溃咱们没法当场定位，因为出事的地点在两个所有者的析构路径里，不在咱们写代码的那一行。

`unique_ptr` 配 `QObject` 想安全的话，条件其实只有一个，也就是咱们的对象从来没有过父亲。咱们界面里的控件几乎总有父亲，所以 `unique_ptr` 在 Widgets 的世界里合适的落点是无父对象，比如咱们放进容器管理的非界面数据对象。另外 `QObject` 是禁止拷贝的，装它的容器也就只能存指针，`std::vector<std::unique_ptr<QObject>>` 是咱们能写的，前提还是咱们那些对象不带父亲。

## 咱们的选择

落到咱们的 `reader-settings/` 上，笔者的选择很明确。顶层窗口咱们交给栈，`main` 里的 `SettingsWindow window;` 就够了，它是没有父亲的，作用域结束时它就自己析构了，顺带清掉了整棵子树。窗口里的控件交给父对象，`new` 加 `this` 的写法咱们维持原样。跨对象保存的引用交给 `QPointer`，它不碰咱们的所有权安排，只帮咱们避开悬空指针。`std::unique_ptr` 咱们留给无父对象的数据对象，控件是一律不交给它的。三条路各管各的一段，交叉的地方咱们都见过实验结果了。

## 官方文档参考

本篇的崩溃实验笔者在 Qt 6.12.0、CMake 4.4、GCC 的环境下复现过，退出码是原样记录下来的，所有权规则的出处咱们核对自 Qt 6.9.1 文档与源码 `qtbase/src/corelib/kernel/qobject.cpp`。

[Qt 文档 · QObject](https://doc.qt.io/qt-6/qobject.html) -- 析构函数一节里有您要看的栈上孩子崩溃警告

[Qt 文档 · QPointer](https://doc.qt.io/qt-6/qpointer.html) -- 被监护指针的行为边界，咱们用的 `T` 必须继承 QObject

---

您可以在自己的工作目录里复做一遍咱们做过的三个实验，声明顺序您反过来跑一回，父对象那组您跑一回，销毁的观察您再跑一回，对照本篇的退出码。下一篇咱们回到窗口的输入侧，用一次按下、移出、松开的对照实验，看咱们的 `pressed` 和 `clicked` 各在哪一刻发出。
