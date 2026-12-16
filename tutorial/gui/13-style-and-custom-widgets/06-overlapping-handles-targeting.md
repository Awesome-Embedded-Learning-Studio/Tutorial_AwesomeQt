---
title: "两个滑柄重叠时，鼠标、方向键和屏幕阅读器怎样选目标"
description: "咱们给自绘范围选择器补上重叠滑柄的目标选择：鼠标按距离裁决、平局归上一次选中的柄，方向键在两柄之间换手，读屏的描述跟着值更新。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 两个滑柄重叠时，鼠标、方向键和屏幕阅读器怎样选目标

[自定义范围选择器的最小尺寸与布局协商](/gui/13-style-and-custom-widgets/05-custom-range-slider-size-negotiation)把 `RangeSlider` 画了出来，尺寸的问题解决了，可是把范围收紧到很小的时候，两个滑柄就叠到同一个位置上了。您在这一刻按下鼠标，程序该拖动哪一柄？键盘用户按方向键，活动权又在哪个柄上？读屏软件念出来的，是下柄还是上柄？咱们在这篇里把三份答案都补齐，并且用一段脚本把选中的柄打印出来逐条核对。您接着上一篇的 `widget-lab` 工程往下做，学完之后您的 `RangeSlider` 在鼠标、键盘和读屏三条路上都分得清两个柄。Qt 的行为笔者按 6.9.1 的源码核对，代码笔者在 Qt 6.12.0（Linux）、CMake 4.4.4、GCC 16.2.1 上编译运行过。

## 鼠标按下：距离裁决，平局归上一次选中的柄

上一篇的 `handle_at` 在两个柄的矩形同时盖住按下点的时候一律回答下柄，那是留给这一篇的简化，重叠时该选谁的问题，咱们在这一篇给出完整的答案。到了鼠标这一头，单柄的 `QSlider` 用不着面对这样的选择，`QSlider::mousePressEvent` 在 Qt 6.9.1 的源码里（`src/widgets/widgets/qslider.cpp` 约第 324 行起）只向 style 要一个 `SC_SliderHandle` 的矩形，按下点落在凹槽上的时候按页面步进处理，选目标的问题根本就不存在。咱们自己画了两个柄，就得自己来裁决了。笔者的规则分三层。这一版代码里多了 `active_handle_` 与 `select_handle` 两个名字，咱们用它们记事：当前的活动柄是哪一个，就写在 `active_handle_` 里了，咱们调 `select_handle` 的时候，它就把新选中的柄写了进去，`handleSelected` 也跟着发了出去。柄的矩形只盖住了一个按下点，那就选中了它。两个柄的矩形都盖住了按下点，就选中心距离近的。距离相等的时候，归上一次被选中的柄。第三层是咱们的经验之谈，重叠到底的时候用户多半还在操作刚才的柄，活动权悄悄换手反而让他一拖就错了。

```cpp
RangeSlider::Handle RangeSlider::handle_at(const QPoint& pos) const
{
    const QRect lower_rect = handle_rect(Handle::Lower);
    const QRect upper_rect = handle_rect(Handle::Upper);
    if (lower_rect.contains(pos) && upper_rect.contains(pos)) {
        // 两个柄的矩形都盖住了按下点，按中心距离裁决，平局归上一次选中的柄
        const int d_lower = qAbs(pos.x() - lower_rect.center().x());
        const int d_upper = qAbs(pos.x() - upper_rect.center().x());
        if (d_lower < d_upper)
            return Handle::Lower;
        if (d_upper < d_lower)
            return Handle::Upper;
        return active_handle_;
    }
    if (lower_rect.contains(pos))
        return Handle::Lower;
    if (upper_rect.contains(pos))
        return Handle::Upper;
    return Handle::None;
}

void RangeSlider::mousePressEvent(QMouseEvent* event)
{
    const Handle handle = handle_at(event->position().toPoint());
    if (handle == Handle::None) {
        event->ignore();
        return;
    }
    event->accept();
    pressed_handle_ = handle;
    select_handle(handle);  // active_handle_ 记下活动柄，平局裁决读的就是它
}
```

咱们把 `handleSelected` 信号接到 `main.cpp` 里的一段打印上，用合成的鼠标事件把几组位置挨个发过去：

```text
[1] lower=25 upper=75, press on the lower handle
selected handle = Lower (lower=25 upper=75)
[2] lower=58 upper=60: handles overlap, press 1 px right of the lower one
selected handle = Lower (lower=58 upper=60)
[3] same overlap, press 1 px right of the upper one
selected handle = Upper (lower=58 upper=60)
[4] lower=upper=60: one shared rect, dead center -> tie, last active (Upper) wins
selected handle = Upper (lower=60 upper=60)
```

脚本的滑块宽是 240 像素，范围设成了 25/75，各段实验的按下点都换算成这个宽上的横坐标，第 2、3 条值得您对照着看，两个柄已经部分重叠了，按下点只偏移了一像素，选中的柄就从下柄换到了上柄，距离裁决在这里起了作用。第 4 条是平局的情形，两个柄叠在了同一个位置，按下点落在了正中，活动权就留在上一次选中的上柄。这样的裁决没有现成的官方答案，Qt 的单柄滑杆遇不上，各家的双柄控件也各有取舍，咱们选的方案胜在行为可以预测，您若改成固定选下柄，两个柄部分重叠的时候按下点落在两柄之间，拖起来就会突然换柄了。仍想这么改的话，把 `handle_at` 末行的 `return active_handle_;` 换成 `return Handle::Lower;` 就行。

> 配图待制作：笔者把两个滑柄部分重叠时的按下点与选中结果画成对照图（对照：按下点偏左选下柄、偏右选上柄的差别）

## 方向键让两个柄轮流当活动柄

鼠标的裁决发生在按下的一瞬，键盘没有按下点可以用的，活动柄这件事就得由控件自己记着了。咱们给 `RangeSlider` 加了一个 `active_handle_` 成员，方向键只操作活动的柄，两个柄顶到一起再往同一边走的时候，活动权就交给另一个柄了。有一处按第 5 篇头文件写会卡住的细节：`Handle` 枚举得放在头文件的公开区里，`handleSelected` 信号的参数就是它，这样 moc 才认得了整个的签名：

```cpp
void RangeSlider::move_active(int step)
{
    if (active_handle_ == Handle::Lower) {
        if (step > 0 && lower_ == upper_) {
            // 下柄还想往右、但已经顶到上柄，把活动权交给上柄
            active_handle_ = Handle::Upper;
            emit handleSelected(Handle::Upper);
            move_active(step);
            return;
        }
        setLower(lower_ + step);
    } else {
        if (step < 0 && upper_ == lower_) {
            active_handle_ = Handle::Lower;
            emit handleSelected(Handle::Lower);
            move_active(step);
            return;
        }
        setUpper(upper_ + step);
    }
}
```

脚本里咱们把范围收到 50 和 51，活动柄是上柄的时候连按方向键，打印出来的轨迹是这样的：

```text
[5] arrow keys hand active handle over at the meeting point
after Left: active=Upper lower=50 upper=50   // upper moves left onto lower
selected handle = Lower                      // another Left hands over to lower
after Left: active=Lower lower=49 upper=50   // lower starts moving
after Right: active=Lower lower=50 upper=50  // lower walks back
```

换手的规则有一个顺手的好处，专用的“切换柄”键就用不上了，两个柄凭方向键也都够得着了。代价也是有的，范围收到一个点上的时候，同方向的连按就会在两柄之间来回跳，读屏用户听到的柄名每按一下都变了。您如果嫌吵，可以把换手的差事交给 `Tab` 键专职负责，方向键顶到边界了就停。两种写法在 Qt 的单柄滑杆里都没有对应物，属于自绘控件要自己拿的主意。

## 读屏软件听到的范围选择器

第七卷的[屏幕阅读器怎样读出控件的名字、用途和当前值](/gui/07-input-and-accessibility/11-screen-reader-names)给咱们留了底子：读屏软件念的是控件递上去的名字、描述和值，`accessibleName` 与 `accessibleDescription` 两个属性就是递话的口。单柄的滑杆把这些事都办妥了，Qt 6.9.1 源码里的 `QAccessibleSlider`（`src/widgets/accessible/rangecontrols_p.h` 约第 142 行）替它把滑柄分成了读屏树上的子部件。咱们自己画的控件没有这样的待遇，一个控件在读屏树里占的只是一个节点，两个柄就没法各占一个名字了。笔者的办法是把两个柄的值写进了描述里，值一动的时候，描述就跟着更新了：

```cpp
RangeSlider::RangeSlider(QWidget* parent) : QWidget(parent)
{
    setFocusPolicy(Qt::StrongFocus);
    setAccessibleName(QStringLiteral("范围选择器"));
    setAccessibleDescription(
        QStringLiteral("拖动两端滑柄选范围，当前下柄 %1、上柄 %2").arg(lower_).arg(upper_));
}

void RangeSlider::setLower(int value)
{
    // ……
    lower_ = value;
    setAccessibleDescription(
        QStringLiteral("拖动两端滑柄选范围，当前下柄 %1、上柄 %2").arg(lower_).arg(upper_));
    emit lowerChanged(lower_);
    update();
}
```

`QWidget` 的属性是查询式递话的，读屏软件每次念到这个控件的时候都重新取一遍属性，所以咱们改完描述不必另发通知。验证咱们还是用第七卷的办法，拿 `QAccessible::queryAccessibleInterface()` 把递上去的信息读回来：

```cpp
QAccessibleInterface* iface = QAccessible::queryAccessibleInterface(slider);
std::printf("accessible: role=0x%02X name=\"%s\" description=\"%s\"\n",
            static_cast<unsigned>(iface->role()),
            iface->text(QAccessible::Name).toUtf8().constData(),
            iface->text(QAccessible::Description).toUtf8().constData());
```

```text
accessible: role=0x0A name="范围选择器" description="拖动两端滑柄选范围，当前下柄 50、上柄 50"
accessible: role=0x0A name="范围选择器" description="拖动两端滑柄选范围，当前下柄 30、上柄 50"
```

两行输出各有各的用处。角色代码 0x0A 对应的是 `QAccessible::Client`，咱们没给控件一个滑杆类的角色，读屏软件拿到的角色信息确实打了折扣，这一点咱们如实告诉您，要补齐就得给控件配一个自定义的 `QAccessibleInterface`，篇幅就超出这篇了，做的时候请沿着 `QAccessibleWidget` 的路子走。描述随值更新的部分是实打实验过的，咱们把下柄从 50 改到 30 之后又查了一遍，念出来的描述跟着变了。方向键的路子在这里也接上了，键盘用户与读屏用户走的都是同一条 `move_active`，活动权换手时发出的 `handleSelected` 您也可以换成 `QAccessible::updateAccessibility()` 推一条焦点事件，好让读屏软件当场念出活动柄已经换了手。

## 参考与延伸

- [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)：`accessibleName` 与 `accessibleDescription` 属性的说明。
- [Qt 文档 · QAccessible](https://doc.qt.io/qt-6/qaccessible.html)：`queryAccessibleInterface()` 与角色枚举的定义，`updateAccessibility()` 也在那里。
- [Qt 文档 · QSlider](https://doc.qt.io/qt-6/qslider.html)：单柄滑杆的键盘与鼠标行为，是咱们双柄取舍的参照。
