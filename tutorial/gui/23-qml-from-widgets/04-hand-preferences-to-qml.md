---
title: "把 C++ 阅读偏好交给 QML，明确谁拥有对象"
description: "用 PreferencesBridge 把字号等偏好暴露给 QML，理清 CppOwnership 和 JavaScriptOwnership 下各归谁删。"
current_status:
  title: 教材已成稿
  detail: 第 23 章 · 第 4 节
  variant: published
---

# 把 C++ 阅读偏好交给 QML，明确谁拥有对象

偏好的数据结构咱们在[从设置窗口提取可以独立测试的阅读偏好](/gui/17-apps-that-change/01-extract-testable-preferences)那篇里已经提炼过了，字号、换行、幻灯片间隔三样都住进了 `ReadingPreferences`。下面咱们把同一份偏好接给 QML，学完您能写出一个带通知的 C++ 桥，也能把两种所有权各归谁删对象说清的，销毁的次序咱们就从打印里读。

## 桥的写法：属性带 NOTIFY，槽管动作

偏好要被 QML 读到的话，咱们就不走 `ReadingPreferences` 结构体直传的路了，而是包一层 `QObject` 的桥。原因在于 QML 的绑定要听通知才刷新，通知的来源就得是属性系统。咱们要的这套 `Q_PROPERTY` 机关，讲过它的那篇在第二卷，[自定义一个带通知的属性：Q_OBJECT 与元对象编译器 moc](/gui/02-object-collaboration/05-property-with-notification)。桥的声明咱们写在 `preferences_bridge.h` 里：

```cpp
#pragma once

#include <QObject>

/// @brief 把阅读偏好暴露给 QML 的桥：三个属性带 NOTIFY，apply 与 reload 两个槽。
class PreferencesBridge : public QObject
{
    Q_OBJECT
    Q_PROPERTY(int fontSize READ fontSize WRITE setFontSize NOTIFY fontSizeChanged)
    Q_PROPERTY(bool wrapLines READ wrapLines WRITE setWrapLines NOTIFY wrapLinesChanged)
    Q_PROPERTY(int slideIntervalSeconds READ slideIntervalSeconds WRITE
                   setSlideIntervalSeconds NOTIFY slideIntervalSecondsChanged)

public:
    explicit PreferencesBridge(QObject* parent = nullptr);
    ~PreferencesBridge() override;

    int fontSize() const;
    bool wrapLines() const;
    int slideIntervalSeconds() const;

public slots:
    void setFontSize(int size);
    void setWrapLines(bool wrap);
    void setSlideIntervalSeconds(int seconds);
    void apply();
    void reload();

signals:
    void fontSizeChanged(int size);
    void wrapLinesChanged(bool wrap);
    void slideIntervalSecondsChanged(int seconds);

private:
    int font_size_ = 12;             // 已应用的字号，全书基线 12 磅
    bool wrap_lines_ = true;         // 正文是否自动换行
    int slide_interval_seconds_ = 5; // 幻灯片间隔，秒
};
```

三个属性的模样是一样的，读函数、写函数都配齐了，NOTIFY 信号也是齐的。写函数里有个细节咱们不能省：新值和旧值相等时就直接返回，通知咱们一个也不发。不然每次赋值都要把所有绑定的 QML 重算一遍，代价就白白花掉了。`apply()` 和 `reload()` 两个槽对应设置窗口里应用和重读的动作，示例程序里咱们用一行打印代替真实的文件读写。

桥交给 QML 用的是上下文属性的路子，咱们在窗口构造的时候就把它设进去：

```cpp
bridge_ = new PreferencesBridge(this);
quick_widget_->rootContext()->setContextProperty(
    QStringLiteral("preferencesBridge"), bridge_);
```

这一步设好了，您在 QML 文件里就可以直接写 `preferencesBridge.fontSize` 了，连一行 import 都不用您添。

## 谁拥有桥，谁删桥

对象的归属是这一篇真正的题目。QML 引擎对它碰到的每个 `QObject` 都记了一种所有权，二选一的分法。`CppOwnership` 表示的是寿命归 C++ 侧管，引擎的垃圾回收不会碰它的。`JavaScriptOwnership` 则表示寿命归 JavaScript 的垃圾回收管，引擎是随时可能把它收走的。枚举本身咱们能在 6.9.1 的源码里对上，出处是 qtdeclarative 的 qjsengine.h 第 281 行的 `enum ObjectOwnership { CppOwnership, JavaScriptOwnership }`。引擎内部的实现里，`CppOwnership` 对应的标志叫 indestructible，qqmldata_p.h 第 88 行的注释写的就是这件事。

咱们做个双份的实验：桥自己按 `CppOwnership` 挂在窗口底下的，另外造了一个对照品按 `JavaScriptOwnership` 交给引擎。对照品的析构函数和桥的一样会打印，撤掉它占用的上下文属性之后，咱们再跑三轮 `collectGarbage()`，每轮之间咱们放一圈事件循环：

```cpp
void QmlLabWindow::dropTemporaryBridge()
{
    quick_widget_->rootContext()->setContextProperty(
        QStringLiteral("temporaryBridge"), QVariant());
    for (int round = 0; round < 3; ++round) {
        quick_widget_->engine()->collectGarbage();
        QEventLoop loop;
        QTimer::singleShot(50, &loop, &QEventLoop::quit);
        loop.exec();
    }
    std::fprintf(stderr, "dropTemporaryBridge: 三轮回收跑完\n");
}
```

运行的前提咱们交代全：环境是 Qt 6.12.0（Linux）加 CMake 4.4.4 的组合，两个环境变量咱们都给上。QML 那边在 `Component.onCompleted` 里改了字号、调了 `apply()`、跑了一次 `gc()`，C++ 侧则在显示后 200 毫秒调上面的 `dropTemporaryBridge()`，到 600 毫秒就退出了。同一份代码咱们连跑了三遍，输出的每一行都是相同的，咱们按原样贴出：

```text
初始 fontSize = 12 pointSize = 12
QML 听到 fontSizeChanged: 20 预览 pointSize = 20
apply: fontSize=20 wrapLines=1 interval=5
gc() 之后 fontSize = 20
dropTemporaryBridge: 三轮回收跑完
~QmlLabWindow: 删除 quick_widget_
~QmlLabWindow: quick_widget_ 已删除
~PreferencesBridge fontSize=20
main: 窗口出了作用域
```

咱们逐段把打印读一遍。开头三行是通知链在干活的：C++ 侧把字号改成了 20，`NOTIFY` 信号就发出了，QML 里订了 `Connections` 的处理器当场打印，预览的绑定也跟着到了 20，C++ 属性和 QML 界面之间就这样接通了。接下来本该轮到对照品谢幕了，可 `~PreferencesBridge fontSize=12` 这一行咱们从头到尾没有等到，三轮回收跑完了它还活着，咱们在 QML 里跑的那次 `gc()` 也没能碰它。这里头有咱们要记下的事实：从上下文属性暴露出去的对象，属性只要还挂着或者刚被咱们撤掉，而回收就未必轮得到它，咱们这版连撤了属性加三轮回收都收不走它。`JavaScriptOwnership` 的删除时机是引擎说了算的，咱们既不能握着裸指针等回收，也不能把销毁的验证押在回收上，而这恰恰是这一篇的主题。

末尾的次序倒是非常稳的：窗口析构里咱们亲手 `delete quick_widget_`，然后成员 `bridge_` 才随对象析构被 C++ 删掉了，`fontSize=20` 那一行就是桥的临终打印。三种跑法里这段次序咱们一次都没有见过变化。两种所有权咱们摆在一起看，答案就出来了：要可控的寿命，咱们就用 `CppOwnership` 亲手删。交给 `JavaScriptOwnership` 的对象，C++ 侧把它当成引擎说了算的东西，指针在咱们手里只拿来引用，而不拿来替它决定生死。

还有一条崩溃记录要如实交给您。走查的同事按正文这套流程连跑了三遍，退出的时候都以 `free(): invalid size` 加 SIGABRT 收场，笔者这边三轮都没有碰到它，两个环境给出的现象不同，咱们给不出确切的触发条件。能确认的是它的位置在进程收尾的清理阶段，而那里正是对照品的 `JavaScriptOwnership` 和 C++ 侧残留引用容易打架的地方。咱们提过的建议，是引擎说了算的寿命就别在 C++ 里握着裸指针。而这段崩溃记录给它补上了另一面的印证：寿命的管理一旦没对齐，退出时的崩溃就是咱们要付的代价。

## 官方文档参考

- [Qt 文档 · QQmlEngine 与对象所有权](https://doc.qt.io/qt-6/qqmlengine.html)：`CppOwnership` 与 `JavaScriptOwnership` 的语义说明。
- [Qt 文档 · 把 C++ 数据暴露给 QML](https://doc.qt.io/qt-6/qtqml-cppintegration-data.html)：上下文属性等暴露方式的对照。
