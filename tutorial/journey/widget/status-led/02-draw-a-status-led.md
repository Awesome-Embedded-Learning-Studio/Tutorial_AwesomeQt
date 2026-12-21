---
title: "原型：从空 QWidget 到会变色的指示灯"
description: "继承 QWidget 画一个带高光的圆，给它四种状态，让外面的代码一句话切颜色，切了之后旁边的东西能收到通知。走完本篇，您手里有一个能放进布局的 StatusLED，好看不好看先不管。"
classes:
  - QWidget
  - QPainter
  - QRadialGradient
current_status:
  title: 样张待审
  detail: status-led 组的原型篇，腔调和分页等维护者审
  variant: polishing
---

# 原型：从空 QWidget 到会变色的指示灯

咱们要做的灯说正常、警告、错误、离线四种状态，颜色咱们只当载体，旁边的文字是布局的事。这一篇咱们把它画出来，您跟着做到最后，手里会有一个能放进布局、能切颜色、变了会发信号的 StatusLED。好看不好看咱们到美化的那篇再说，它能显示、能切状态、能通知外面了，原型就算成了。

## 动手画一个圆

继承 QWidget 之后您就得到了一块最空的画布，它什么外观都不带的，画什么全是您的事。画的地方咱们放在 `paintEvent` 里，Qt 觉得这块该重画的时候就会调它，别的时机咱们调它没有用。什么时候来、来了几次，Qt 替咱们管着的，这里咱们只管把被调到的那一刻画好。

咱们头文件里只放构造函数、重写的 `paintEvent` 和一个存颜色的成员：

```cpp
// status_led.h
#pragma once

#include <QColor>
#include <QWidget>

namespace AwesomeQt {

class StatusLED : public QWidget {
    Q_OBJECT

  public:
    explicit StatusLED(QWidget* parent = nullptr);

  protected:
    void paintEvent(QPaintEvent* event) override;

  private:
    QColor color_;
};

} // namespace AwesomeQt
```

`Q_OBJECT` 宏是信号槽和属性的地基，后面加信号的时候靠它，所以咱们现在就得写上。

画的事咱们放在实现文件里：

```cpp
// status_led.cpp
#include "status_led.h"

#include <QPainter>
#include <QPaintEvent>
#include <QRadialGradient>

#include <algorithm>

namespace AwesomeQt {

StatusLED::StatusLED(QWidget* parent) : QWidget(parent), color_(160, 160, 160) {}

void StatusLED::paintEvent(QPaintEvent*)
{
    const qreal radius = std::max(1, std::min(width(), height()) / 2 - 1);
    const QPointF center = rect().center();

    QRadialGradient gradient(center, radius);
    gradient.setColorAt(0.0, color_.lighter(160));
    gradient.setColorAt(0.6, color_);
    gradient.setColorAt(1.0, color_.darker(150));

    QPainter painter(this);
    painter.setRenderHint(QPainter::Antialiasing);
    painter.setPen(Qt::NoPen);
    painter.setBrush(gradient);
    painter.drawEllipse(center, radius, radius);
}

} // namespace AwesomeQt
```

咱们一行一行看。`QPainter painter(this)` 是咱们对着控件本身画的，画笔在函数里构造、函数结束的时候析构，begin 和 end 它自己就管了，您不用碰。`Antialiasing` 您理解成抗锯齿就行，不开的话圆的边缘是一圈毛刺。`NoPen` 的意思是不描轮廓线，`setBrush` 咱们把渐变交给它当填充。

渐变是球体感的来源。咱们让 `QRadialGradient` 从 `center` 出发，半径用的是 `radius`，三个停靠点的颜色您照着读：中心提到原色的 160% 那么亮，0.6 的位置回到原色，边缘压到原色的 150% 那么暗。效果就像一个被光照着的小球，正中间是最亮的，中间是它的本色，边缘就暗了下去。半径咱们从控件宽高里取小的那个的一半，减掉的 1 是给抗锯齿留的一像素，免得咱们画到边框外面被裁掉一圈。`std::max(1, ...)` 是咱们留的兜底，控件被压到 2 像素以下的时候半径会是负数，`drawEllipse` 拿到负半径的行为文档没写，咱们不让它发生。

跑起来是一个灰色的球。放进窗口里还有一件事等着咱们处理。

## 布局不知道它多大

您把 StatusLED 放进 QHBoxLayout，旁边您再摆一个 QLabel，您跑一下会看到：灯不见了，标签占满了整行。原因咱们在 `sizeHint()` 里找到了，QWidget 的默认实现返回的是 `QSize(-1, -1)`，一个无效的尺寸，它的意思是“我没有建议”，笔者在 `qwidget.cpp:8837–8843` 对过，布局拿到无效值也就不会替它留位置了。

所以咱们得告诉布局这盏灯要多大。头一步咱们给它一个直径成员，接着咱们重写两个尺寸函数：

```cpp
// status_led.h，加在 public: 下面
int diameter() const;
void setDiameter(int pixels);

QSize sizeHint() const override;
QSize minimumSizeHint() const override;

// 加在 private: 下面
int diameter_ = 20;
```

```cpp
// status_led.cpp
int StatusLED::diameter() const
{
    return diameter_;
}

void StatusLED::setDiameter(int pixels)
{
    if (pixels <= 0 || pixels == diameter_) {
        return;
    }
    diameter_ = pixels;
    updateGeometry();
    update();
}

QSize StatusLED::sizeHint() const
{
    return {diameter_, diameter_};
}

QSize StatusLED::minimumSizeHint() const
{
    const int smallest = std::max(8, diameter_ / 2);
    return {smallest, smallest};
}
```

`sizeHint()` 的意思是“我希望这么大”，`minimumSizeHint()` 的意思是“再小就不能看了”。咱们让两个都返回正方形，边长用的是直径。`minimumSizeHint()` 里咱们放的 8 是地板，直径 20 的灯允许被压到 8 像素，再小就没了。

`setDiameter()` 里改了值之后咱们调了两个函数。`updateGeometry()` 是咱们告诉布局“我的建议尺寸变了，您重新排”，不调的话布局就当没看见了，窗口要等下一次别的原因重排了才会变。`update()` 是咱们请求重画，颜色没变但圆的大小变了。开头的 `pixels <= 0` 把零和负数挡在外面，`drawEllipse` 拿到零半径是什么都不画的，咱们不如在入口就把它拦住。

咱们实际跑出来是这样：

```text
fresh: sizeHint QSize(20, 20) minimumSizeHint QSize(10, 10)
after setDiameter(32): sizeHint QSize(32, 32) minimumSizeHint QSize(16, 16)
```

## 给它四种状态

一盏灯灰着不动的，那就算不上指示灯了。咱们加一个枚举，给四种状态各配上了一种颜色：

```cpp
// status_led.h，加在 public: 下面
enum class Status { Normal, Warning, Error, Offline };
Q_ENUM(Status)

Status status() const;
void setStatus(Status status);

// 加在 private: 下面
Status status_ = Status::Offline;
```

```cpp
// status_led.cpp
namespace {

QColor statusColor(StatusLED::Status status)
{
    switch (status) {
    case StatusLED::Status::Normal:
        return {0, 200, 0};
    case StatusLED::Status::Warning:
        return {255, 180, 0};
    case StatusLED::Status::Error:
        return {255, 40, 40};
    case StatusLED::Status::Offline:
        return {160, 160, 160};
    }
    return {160, 160, 160};
}

} // namespace

StatusLED::Status StatusLED::status() const
{
    return status_;
}

void StatusLED::setStatus(Status status)
{
    if (status == status_) {
        return;
    }
    status_ = status;
    color_ = statusColor(status);
    update();
}
```

枚举值的名字咱们跟 Qt 自己的写法走，`Normal`、`Warning` 咱们用首字母大写，Qt 的枚举都是这么起的。`Q_ENUM` 咱们用它把枚举登记进元对象系统，后面做属性的时候，`setProperty` 用字符串写状态值的用法靠它。

`setStatus()` 里值没变咱们就返回，变了就存下来、换颜色、请求重画。开头的相等判断不只是省一次重画，后面加信号的时候它还是通知的闸门，值没变咱们就不去惊动别人。

颜色表 `statusColor` 咱们放在实现文件的匿名命名空间里，不进头文件咱们是故意的。它只是实现上的细节，外面的代码用不着摸到。

## 让外面知道它变了

灯变了状态，面板上的文字您总该让它跟着变。咱们加一个信号，在 `setStatus()` 存了新值之后发出去：

```cpp
// status_led.h，加在 signals: 下面
void statusChanged(Status status);
```

```cpp
// status_led.cpp，setStatus() 里，status_ = status; 之后
emit statusChanged(status);
```

信号在头文件里咱们只写一行声明，函数体是 moc 生成的，咱们的 CMake 里 AUTOMOC 开着就行。外面咱们这样接：

```cpp
connect(led, &AwesomeQt::StatusLED::statusChanged, label,
        [label](AwesomeQt::StatusLED::Status status) { label->setText(statusName(status)); });
```

咱们把它连到一个 QLabel 上，再连调两次 `setStatus(Status::Normal)` 给您看：

```text
statusChanged -> Status::Normal
changes 1
```

您看第二次，它被开头那个相等判断拦下了，所以信号只发了一次。

## 把它登记成属性

到这里您已经能用了：能画、能放布局、能切状态、能通知。还差的一步是把它登记成属性，也就是咱们在类声明里加 `Q_PROPERTY`：

```cpp
// status_led.h，紧跟着 Q_OBJECT
Q_PROPERTY(Status status READ status WRITE setStatus NOTIFY statusChanged)
Q_PROPERTY(int diameter READ diameter WRITE setDiameter NOTIFY diameterChanged)
```

头一行您这么读：这个类有一个叫 `status` 的属性，读它咱们走 `status()`，写它咱们走 `setStatus()`，值变了发 `statusChanged`。`diameter` 那行也是同样的读法，`setDiameter()` 里那句 `emit diameterChanged(pixels)` 您要补上，`diameterChanged` 的声明您也加进 `signals:` 下面。

您问为什么要登记？不登记的话它就是一个普通的 C++ 类，`setStatus()` 只有编译时认识它的代码才能调。登记了之后，它就进了元对象系统，您按名字就能找到它。`led->property("status")` 咱们用来读，`led->setProperty("status", "Warning")` 咱们用来写，字符串来的，运行的时候才查。Qt Designer 的属性编辑器列出的是它，咱们下一篇要用的 `QPropertyAnimation` 按名字驱动的也是它，所以这一步其实是在给下一篇铺路。

`Q_ENUM` 在这里也派上了用场。枚举登记了之后，`setProperty("status", "Warning")` 用字符串写的属性才认得，不然您得传 `QVariant::fromValue(Status::Warning)`。

## 跑一跑配套的工程

仓库里的成品在 `src/widget/status-led/`，它比本篇走完的状态多了颜色过渡和闪烁模式，那两样是美化那篇的内容。您跟到这里的代码和它对照着看，差别就是后两篇要加的东西。

```bash
cd src/widget
cmake -B build
cmake --build build --target status_led_demo
./build/status-led/demo/status_led_demo
```

您看到的窗口分上中下。上面一排摆的是四个灯，绿、黄、红、灰各摆了一个，是四种状态的静态样子。中间那盏大的，您每按一次按钮它就切到下一个状态，旁边的下拉框您选明灭、呼吸或者不闪。下面一排摆的是 16、24、48 三种直径。

## 参考

- [手册：自定义绘制 Widget](/beginner/03-qtwidgets/05-custom-widget-paint)，paintEvent、update 与 sizeHint 的行为。
- [手册：QPainter](/beginner/02-qtgui/01-qpainter-basic)，画笔画刷、抗锯齿和重绘时机。
- [手册：QWidget](/beginner/03-qtwidgets/11-qwidget-base)，窗口大小、显示隐藏和窗口标志。
- [教程：窗口被遮住再露出来，画面怎样重建](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)，绘制事件什么时候来，update 与 repaint 差在哪。
- [教程：自定义一个带通知的属性](/gui/02-object-collaboration/05-property-with-notification)，READ、WRITE、NOTIFY 三件套和 moc 生成了什么。
- [教程：组合现成控件、继承已有控件和直接绘制的成本](/gui/13-style-and-custom-widgets/04-compose-inherit-or-paint)，什么时候该自己画。
- [文档：QWidget::paintEvent](https://doc.qt.io/qt-6/qwidget.html#paintEvent)，[QWidget::sizeHint](https://doc.qt.io/qt-6/qwidget.html#sizeHint-prop)，[QRadialGradient](https://doc.qt.io/qt-6/qradialgradient.html)，[Qt 属性系统](https://doc.qt.io/qt-6/properties.html)。
