---
title: "组合现成控件、继承已有控件和直接绘制的成本"
description: "咱们把同一个需求用三种做法各写一遍，数一数对象、尺寸、键盘和读屏各自的代价，再按代价挑路线。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 组合现成控件、继承已有控件和直接绘制的成本

需求摆在咱们的桌上：一根能改值的滑行条，旁边还要带一个实时的读数。这个活咱们面前有三条路可走的，把现成控件拼起来、从已有的控件继承一个子类、或者拿 `QPainter` 直接画。您已经会用信号槽把控件连起来，也亲手在第十二卷里画过画布了。您读完这一篇，就能按自己需求的形状挑路线，说清每一条路在对象数量、尺寸协商、键盘操作和屏幕阅读器上的代价。三种做法笔者都写成了能编译的最小工程，代码由笔者在 Qt 6.12.0（Linux）上编译运行，咱们选的运行平台是 offscreen，下面的输出都是真实的。

## 组合：多一层对象，换来全套的现成能力

组合的做法是咱们做一个容器，滑块和标签都作为咱们的成员住在里面，读数的更新靠一条连接：

```cpp
class ComposedRow : public QWidget
{
    Q_OBJECT
public:
    explicit ComposedRow(QWidget* parent = nullptr) : QWidget(parent)
    {
        auto* layout = new QHBoxLayout(this);
        slider_ = new QSlider(Qt::Horizontal, this);
        slider_->setRange(0, 100);
        slider_->setValue(40);
        label_ = new QLabel(QString::number(slider_->value()), this);
        layout->addWidget(slider_, 1);
        layout->addWidget(label_);
        connect(slider_, &QSlider::valueChanged, label_,
                [this](int value) { label_->setText(QString::number(value)); });
    }
private:
    QSlider* slider_ = nullptr;
    QLabel* label_ = nullptr;
};
```

咱们把三种做法并排放进同一个窗口，逐个数了数对象、尺寸和对方向键的回应：

```text
composed childCount = 3
inherited childCount = 0
painted childCount = 0
composed sizeHint = 122 x 35
inherited sizeHint = 84 x 15
painted sizeHint = 160 x 24
composed value after Right = 41
inherited value after Right = 41
painted value after Right = 40
```

组合这一行有咱们数的 3 个孩子，滑块和标签再加上布局都住在了里面，数目是三种做法里最多的。建议尺寸 122 乘 35 也是布局把两个控件的尺寸商量出来的结果。您按了方向键，值就从 40 走到了 41，焦点、键盘步进、屏幕阅读器的读数全是 `QSlider` 现成带来的，咱们一行代码都没有写。代价只有一个：它的接口是散的，外面的代码要拿 `slider()` 才能改值，您想暴露一个干净的接口，转发就得由您多写一层。

## 继承：站在 QSlider 的肩膀上改行为

继承的做法是让 `QSlider` 当咱们的基类，子类只补自己要的那一小块行为，咱们加的是双击回到默认值：

```cpp
class ResettableSlider : public QSlider
{
    Q_OBJECT
public:
    explicit ResettableSlider(QWidget* parent = nullptr) : QSlider(Qt::Horizontal, parent)
    {
        setRange(0, 100);
        setValue(40);
    }
protected:
    void mouseDoubleClickEvent(QMouseEvent* event) override
    {
        setValue(50);
        QSlider::mouseDoubleClickEvent(event);
    }
};
```

它的孩子是零个，因为住着的对象只有它自己。建议尺寸 84 乘 15 是从 `QSlider` 原样继承来的，样式给的度量还在生效。方向键照样把值推到了 41，键盘、焦点、读屏咱们一样都没有少，这些全是从基类里带过来的。代价藏在耦合里：子类写的每一行都建立在 `QSlider` 的行为假设上，您覆写 `paintEvent` 的时候，就得接住样式选项、状态和子控件矩形那一整套的活，第一篇里咱们见过的那些函数一个都不会少。您要改的是行为，继承就近便了。您要改的是样子，继承就是把整套绘制接回家了。

## 直接绘制：自由要用每一项能力来换

直接绘制的做法是咱们继承 `QWidget`，在 `paintEvent` 里咱们亲手画轨道和手柄：

```cpp
QSize PaintedSlider::sizeHint() const
{
    return {160, 24};
}

void PaintedSlider::paintEvent(QPaintEvent* event)
{
    QPainter painter(this);
    painter.fillRect(rect().adjusted(0, 9, -1, -9), QColor(200, 200, 200));
    const int x = static_cast<int>(width() * (value_ - minimum_)
                                   / double(maximum_ - minimum_));
    painter.setBrush(QColor(60, 120, 210));
    painter.drawEllipse(QPointF(x, height() / 2.0), 8, 8);
}
```

它的孩子是零个，建议尺寸 160 乘 24 是咱们自己声明的数，布局不会帮忙也不会捣乱了。方向键那一栏就是代价的清单了，值停在了 40 没有动。QWidget 默认是收不到焦点的，`keyPressEvent` 也没有被咱们覆写，鼠标的按下拖动松开要自己写，样式表的选择器管不到它，官方的样式路线页也把这一点写明了：不走样式绘制的自定义控件，规则不会落到它的身上。屏幕阅读器读不到它的值，因为语义没有交给可访问性的接口。咱们下一篇要搭的范围选择器，走的就是这样的路线，因为两个滑柄的交互在现成控件里找不到，每一项能力咱们都得亲手接回来。

## 挑路线的判据是您要动哪一层

咱们把三条路收成一句可执行的问法：您要动的是交互的形状，还是外观的皮？形状变了，比如两个手柄共用同一条轨道的情形，绘制就是唯一的路，代价的清单照单全收。形状没变而行为要补一点的，继承现成的控件，键盘和读屏是白来的。样子和位置要调的，组合加样式表就够了，对象是多出来了一层，能力是一样也不少的。样式表还有一条脾气是文档写明的，值得您记着：局部规则一写，原生的外观就被放下了，边框、内边距和各个状态都得咱们自己给齐。三条路的取舍就摆在您要动的那一层上。

## 参考

- [Qt 文档 · Styling Approaches for Qt Widgets](https://doc.qt.io/qt-6/qtwidgets-styling-approaches.html)：官方把各条样式路线的代价摆在一页里，局部规则放弃原生外观、选择器管不到自绘控件这两条都出自这里。
- [Qt 文档 · QWidget::keyPressEvent](https://doc.qt.io/qt-6/qwidget.html#keyPressEvent)：默认实现的说明，自绘控件接键盘的入口。
