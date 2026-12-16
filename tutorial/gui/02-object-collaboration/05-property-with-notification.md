---
title: "自定义一个带通知的属性：Q_OBJECT 与元对象编译器 moc"
description: "咱们给 SettingsWindow 加一个带 READ、WRITE、NOTIFY 的 Q_PROPERTY，看预览的更新怎么走通知，再打开 moc 生成的文件看看它都写了什么，最后看漏写 Q_OBJECT 时编译器的报错。"
current_status:
  title: 示例有试跑记录
  detail: 第 2 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 自定义一个带通知的属性：Q_OBJECT 与元对象编译器 moc

咱们继续在 `reader-settings/` 上动工，假定您已经跟到这一卷的前几篇，信号槽和对象树都过了一遍。工具链还是您用熟的 Qt 6 加 CMake 加 C++17，工程里 `CMAKE_AUTOMOC` 是开着的，第一卷配置工程的时候咱们设过。等您读完这一篇，您就要能给自己写的类加一个带通知的属性了，也就是 `Q_PROPERTY` 加上 READ、WRITE、NOTIFY 的三件套，还要能说出 moc 替咱们生成了什么，以及漏写 `Q_OBJECT` 时编译器会给您什么反应。核对基线是 Qt 6.9.1 的源码与官方文档，笔者编译实验片段用的是 Qt 6.12.0，差异笔者会当场注明。

## 给字号立一份带通知的声明

到现在为止咱们看到，字号这个值在咱们手里只有一个去处，`applyFontSize` 拿它去改咱们的预览。咱们把它升级成正式的属性，咱们在类声明里加上这样几行：

```cpp
class SettingsWindow : public QWidget
{
    /// 字号，单位磅。改动会发出 fontSizeChanged。
    Q_PROPERTY(int fontSize READ fontSize WRITE setFontSize NOTIFY fontSizeChanged)

    Q_OBJECT

public:
    explicit SettingsWindow(QWidget* parent = nullptr);

    int fontSize() const;
    void setFontSize(int pointSize);

public slots:
    /// @brief 输入框的值变了，交给属性统一处理。
    void applyFontSize(int pointSize);
    /// @brief 在当前字号上加 2 磅。
    void increaseFontSize();

signals:
    void fontSizeChanged(int pointSize);

private:
    QLabel* preview_label_;
    QSpinBox* font_size_spin_;
    QPushButton* increase_button_;
    int font_size_ = 12;
};
```

`Q_PROPERTY` 的这一行是咱们的声明，`READ` 指出读它的函数，`WRITE` 指出写它的函数，`NOTIFY` 指出值变化时要发出的信号。实现咱们放在了 `settings_window.cpp` 里，写入函数是咱们最该细看的地方：

```cpp
int SettingsWindow::fontSize() const
{
    return font_size_;
}

void SettingsWindow::setFontSize(int pointSize)
{
    if (pointSize == font_size_) {
        return;
    }
    font_size_ = pointSize;
    font_size_spin_->setValue(pointSize);

    QFont font = preview_label_->font();
    font.setPointSize(pointSize);
    preview_label_->setFont(font);

    emit fontSizeChanged(font_size_);
}

void SettingsWindow::applyFontSize(int pointSize)
{
    setFontSize(pointSize);
}

void SettingsWindow::increaseFontSize()
{
    font_size_spin_->setValue(font_size_spin_->value() + 2);
}
```

开头那个相等判断就是通知的闸门，值没变咱们就悄悄返回，后面的改输入框、改预览和发信号都不发生。这一守门和第 3 篇里输入框夹住 48 的行为是同一个道理，重复的通知会把连在后面的槽白白跑一遍。咱们这版把字号的正主定为属性自己，`setFontSize` 把咱们的新值回写给输入框，输入框的变化又顺着 `valueChanged` 折回 `applyFontSize`、再折回 `setFontSize`，咱们到它这里一看值已经相同，就停在了闸门上，通知不会转圈的。输入框在咱们的设计里只是写入的入口，预览由属性的通知驱动，两边的值就不会分叉了。您会注意 `fontSizeChanged` 在源码里没有函数体，`signals:` 下的声明只有一行，它的身体在别处，咱们下一节就去那里看。

## moc 生成的文件里有什么

带 `Q_OBJECT` 和 `Q_PROPERTY` 的类交给编译之前，moc 要过一遍咱们的头文件。CMake 的 `AUTOMOC` 替咱们安排了这一步，产物在咱们的构建目录里，笔者编译自己的验证工程 `prop-exp` 时，它落在了 `build/prop-exp_autogen/` 下的一个 `moc_settings_window.cpp` 里，全文有咱们数过的 155 行（moc 6.12.0 生成，本篇补上两个槽之后的数字，行数和内部组织在您的版本里会变，咱们看结构就好）。文件里最有代表性的几处，笔者摘给您看，头一处是属性和信号的名字都进了咱们的静态数据表：

```cpp
"fontSizeChanged",
```

然后是按名字派发的跳转表，运行的时候咱们按索引找到该调的函数：

```cpp
case 0: _t->fontSizeChanged((*reinterpret_cast<std::add_pointer_t<int>>(_a[1]))); break;
```

最后是信号的实现，咱们声明里没有函数体的那个信号，函数体是 moc 代写的：

```cpp
void SettingsWindow::fontSizeChanged(int _t1)
```

您在 `emit fontSizeChanged(...)` 那一行实际调用的就是这段 moc 生成的代码，它顺着元对象系统把连在信号上的槽都通知到。moc 机制的官方说明在 [moc 文档](https://doc.qt.io/qt-6/moc.html)里，属性系统的入口在 [properties 文档](https://doc.qt.io/qt-6/properties.html)。咱们还可以做一个验证实验，在 `main.cpp` 里连上咱们自己的信号，把字号设成了 16、16、20，重复的那一次写入了被咱们的闸门拦下了：

日志槽咱们放在一个小类里，`font_size_logger.h` 的全文在下面：

```cpp
#pragma once

#include <QDebug>
#include <QObject>

/// @file    font_size_logger.h
/// @brief   把 fontSizeChanged 的每次通知记进日志。

class FontSizeLogger : public QObject
{
    Q_OBJECT

public slots:
    /// @brief 记下一次字号通知。
    void logFontSize(int pointSize)
    {
        qDebug("fontSizeChanged -> %d", pointSize);
    }
};
```

`main.cpp` 里咱们建好窗口和记录器，把它们连在了一起：

```cpp
FontSizeLogger logger;
QObject::connect(&window, &SettingsWindow::fontSizeChanged,
                 &logger, &FontSizeLogger::logFontSize);
window.setFontSize(16);
window.setFontSize(16);
window.setFontSize(20);
```

笔者在本机（Qt 6.12.0，offscreen 平台）跑出的输出是：

```text
fontSizeChanged -> 16
fontSizeChanged -> 20
```

咱们听到两声通知，写入了三次，重复的 16 没有惊动任何人，NOTIFY 的语义咱们就这样验收了。

## 漏写 Q_OBJECT 的时候

`Q_OBJECT` 这个宏在咱们眼里看着不起眼，漏了它编译器当场就把您拦下来了。咱们试一个没有它的类，照常声明咱们的信号，照常做咱们自己的连接。这个类咱们单独放进 `badge_window.h`，日志类放的是咱们的 `alarm_logger.h`，构建清单里咱们把三个文件都列上，AUTOMOC 要扫它们的：

```cpp
class BadgeWindow : public QWidget
{
    // Q_OBJECT 故意不写

public:
    explicit BadgeWindow(QWidget* parent = nullptr) : QWidget(parent) {}

signals:
    void alarmRaised(int level);
};
```

日志槽咱们放进一个小类里，`alarm_logger.h` 的全文在下面：

```cpp
#pragma once

#include <QDebug>
#include <QObject>

/// @file    alarm_logger.h
/// @brief   把 alarmRaised 的每次报警记进日志。

class AlarmLogger : public QObject
{
    Q_OBJECT

public slots:
    /// @brief 记一次报警的级别。
    void logAlarm(int level)
    {
        qDebug("alarm level %d", level);
    }
};
```

`main.cpp` 里咱们建好窗口和记录器，照常做咱们自己的连接：

```cpp
#include <QApplication>

#include "alarm_logger.h"
#include "badge_window.h"

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    BadgeWindow window;
    AlarmLogger logger;
    QObject::connect(&window, &BadgeWindow::alarmRaised,
                     &logger, &AlarmLogger::logAlarm);

    return 0;
}
```

编译在 `connect` 那一行就停了，笔者拿 Qt 6.12.0 编出的报错是：

```text
error: static assertion failed: No Q_OBJECT in the class with the signal
```

这道静态断言写在 Qt 的头文件里，Qt 6.9.1 的 `qtbase/src/corelib/kernel/qobject.h` 第 250 行就是它的出处，断言的文本和咱们看到的一字不差。原因咱们也说得清，咱们的类里没有 `Q_OBJECT`，moc 就没有为它生成元对象的代码，新式的 `connect` 依赖元对象做编译期的检查，查不到就编译失败了。这个失败其实帮了咱们，要是换一条检查松的路，比如老式的字符串连接，错误就会拖到运行的时候才冒出来，信号发了槽永远不响，排查起来就磨人了。所以咱们给您的习惯是继承 `QObject` 的类就写上 `Q_OBJECT`，咱们这里没有例外。

## 官方文档参考

本篇的 moc 产物路径与输出笔者都在 Qt 6.12.0、CMake 4.4、GCC 的环境下实测过，moc 的行号随版本会变，静态断言的出处核对自 Qt 6.9.1 源码 `qtbase/src/corelib/kernel/qobject.h`。

[Qt 文档 · moc](https://doc.qt.io/qt-6/moc.html) -- 元对象编译器的官方说明，咱们写的 `Q_OBJECT` 与信号槽都靠它

[Qt 文档 · The Property System](https://doc.qt.io/qt-6/properties.html) -- 您要查的 `Q_PROPERTY` 的 READ、WRITE、NOTIFY 全套说明

---

您可以在自己的 `reader-settings/` 里照着加这个属性，连上信号把字号写两次同样的值，您数一数通知的次数，再把您的 `Q_OBJECT` 注释掉编译一回，看看报错和本篇记录的是不是同一句。下一篇咱们看 Lambda 接进 `connect` 之后谁还在引用局部变量，捕获列表里咱们多写少写一个符号，程序的行为就会差出一个崩溃。
