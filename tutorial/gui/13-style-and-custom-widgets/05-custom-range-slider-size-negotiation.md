---
title: "自绘范围选择器的最小尺寸与布局协商"
description: "咱们把 RangeSlider 的骨架搭出来，用打印出来的几何看 sizeHint 和 minimumSizeHint 怎样和布局讨价还价。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 自绘范围选择器的最小尺寸与布局协商

第四篇的判断落在咱们头上：两个手柄共用一条轨道的选择器，在现成控件里是找不到的，绘制成了唯一的路。这一篇咱们把 `RangeSlider` 的骨架搭出来，咱们最关心的，是自绘控件最容易翻车的一段路，控件把自己报的 `sizeHint` 与 `minimumSizeHint` 交给布局之后，双方商量出来的结果到底是多少。您已经会写 `paintEvent`，也读过[建议尺寸、最小尺寸和 QSizePolicy 那篇](/gui/05-stretchable-window/04-sizehint-minimum-and-sizepolicy)里的协商规则。您读完这一篇，就能把范围选择器的骨架搭起来，能用打印出来的几何核对布局的裁决，还能把键盘和焦点接回自己画的控件。代码由笔者在 Qt 6.12.0（Linux）上编译运行，运行的平台是 offscreen，几何数字随机器的边距设置而异。

## 轨道和手柄的矩形是一切的地基

自绘控件的两个手柄要自己定位，咱们把它收进两个辅助函数里。轨道左右各让出半个手柄的宽，手柄的圆心就能正好落在端点的值上：

```cpp
QRect RangeSlider::groove_rect() const
{
    const int margin = kHandleWidth / 2;
    const int y = (height() - kGrooveHeight) / 2;
    return QRect(margin, y, width() - 2 * margin, kGrooveHeight);
}

QRect RangeSlider::handle_rect(Handle handle) const
{
    if (handle == Handle::None || maximum_ == minimum_)
        return QRect();
    const QRect groove = groove_rect();
    const int value = (handle == Handle::Lower) ? lower_ : upper_;
    const int x = groove.x()
                  + static_cast<int>((groove.width() - kHandleWidth)
                                     * (value - minimum_) / double(maximum_ - minimum_));
    return QRect(x, (height() - kHandleWidth) / 2, kHandleWidth, kHandleWidth);
}
```

`Handle` 是咱们定义的小枚举，没有按下的时候是 `None` 的状态，抓到了下手柄是 `Lower`，抓到了上手柄就是 `Upper`，按下的是哪个手柄就记在 `pressed_handle_` 里。值和像素的换算里只有 `x_to_value`（横坐标反算成值）方向是交互要用的，`setLower` 和 `setUpper` 负责把值夹回合法的区间，谁也不许越过谁的边界。

## 最小尺寸是手柄亲手推出来的

建议尺寸和最小尺寸都由咱们覆写在控件的身上，数字不是拍出来的，咱们从手柄的宽和轨道的高里推：

```cpp
QSize RangeSlider::sizeHint() const
{
    return QSize(200, 24);
}

QSize RangeSlider::minimumSizeHint() const
{
    return QSize(2 * kHandleWidth + kGrooveHeight, 24);
}
```

宽度方向的下限是两个手柄并肩站下再加上一条轨道，算式是咱们摆出来的 18 乘 2 加 8，加起来的总数正好是 44 像素。再窄的话两个手柄就要叠在一起了，叠在一起之后点谁算谁的问题是另一门学问，咱们留给[第六篇的正题：两个滑柄靠到重叠时怎样选目标](/gui/13-style-and-custom-widgets/06-overlapping-handles-targeting)去讲。高度的下限 24 是手柄 18 加上下各 3 像素的呼吸，它被咱们写死在了返回值里，因为咱们没有给布局留继续压缩的理由。

## 布局的裁决打印出来才算数

咱们把控件装进 `QVBoxLayout`，窗口给的是 400 宽，布局排完之后咱们把几何打印出来：

```text
rangeSlider geometry after layout = 9, 9, 382 x 30
rangeSlider geometry after shrink = 9, 9, 142 x 30
rangeSlider geometry after shrink below min = 9, 9, 61 x 30
minimumSizeHint = 44 x 24, sizeHint = 200 x 24
```

这一块的数字随边距与窗口装饰而异，判断的依据是最后一行的下限比较。咱们把这三行逐行读给您听。头一行您就看到控件拿到了 382 乘 30，宽是窗口给的，高却到了 30，比咱们声明的 24 多了 6 像素，默认的垂直伸缩策略愿意让它长高，布局就把富余的空间分给了它，您想让高度确定在 24，就得自己把垂直方向的政策改成 `Fixed`。第二行您就看到窗口缩到了 160 宽，控件跟着缩到了 142，离下限的 44 还远得很，协商没有触发的机会。第三行才是真正的角力，咱们把窗口往 40 宽里压，窗口自己在 61 附近就停住了，布局早就把每个控件的最小尺寸加起来，写成了窗口的下限，控件停在了 61 宽，44 的下限一次也没有被突破。您在自己机器上复现的时候，边距和窗口装饰会带来不同的数字，判断的依据是下面的这一句：控件拿到的宽，永远不小于它自己报的 `minimumSizeHint`。

## 键盘和焦点要自己接回来

第四篇的代价清单咱们在这一段里逐项结清。焦点策略得由咱们自己来声明，方向键得由咱们自己来接，焦点提示也得由咱们自己来画：

```cpp
RangeSlider::RangeSlider(QWidget* parent) : QWidget(parent)
{
    setFocusPolicy(Qt::StrongFocus);
}

void RangeSlider::keyPressEvent(QKeyEvent* event)
{
    // 方向键调最近按下的手柄，一次也没按过时调下手柄
    Handle handle = pressed_handle_;
    if (handle == Handle::None)
        handle = Handle::Lower;
    if (event->key() == Qt::Key_Left || event->key() == Qt::Key_Down) {
        handle == Handle::Lower ? setLower(lower_ - kStep) : setUpper(upper_ - kStep);
        event->accept();
        return;
    }
    if (event->key() == Qt::Key_Right || event->key() == Qt::Key_Up) {
        handle == Handle::Lower ? setLower(lower_ + kStep) : setUpper(upper_ + kStep);
        event->accept();
        return;
    }
    QWidget::keyPressEvent(event);
}
```

每一步走的是 5 个值，`kStep` 是咱们定的常量。键落给了哪个手柄，用的就是最近一次按下的那个，一次也没按过就归到了下手柄，这个安排的短板在两个手柄挨得很近的时候才显出来，第六篇会把它的讲究挑明。焦点提示是咱们画进 `paintEvent` 的，`hasFocus()` 为真的时候，手柄的填充色就换成橙色，不靠任何样式的恩赐，第三篇里 fusion 滑块没有焦点提示的教训，在这里是咱们自己动手补上的。

## 鼠标按下的时刻认手柄

鼠标这一侧的骨架咱们也搭完了。按下的时刻，咱们在两个手柄的矩形里做命中判定，判定结果进了 `pressed_handle_`，拖动的每一步把横坐标换算成值，松开的时候清空：

```cpp
void RangeSlider::mousePressEvent(QMouseEvent* event)
{
    pressed_handle_ = handle_at(event->position().toPoint());
    if (pressed_handle_ != Handle::None)
        update();
    else
        event->ignore();
}
```

`handle_at` 的回答里藏着一个还没有被回答的问题，两个手柄的矩形叠在一起的时候，它返回的是下手柄，这个答案在手柄挨近的时候就不对了，判定的讲究是第六篇的正题。您在这一篇拿到的骨架，矩形、尺寸、键盘、焦点、鼠标的五根桩都立住了，往后每一篇的交互讨论都长在这些桩上。

## 参考

- [Qt 文档 · QWidget](https://doc.qt.io/qt-6/qwidget.html)：`sizeHint` 与 `minimumSizeHint` 的默认行为，以及布局读取它们的时机。
- [Qt 文档 · QSlider](https://doc.qt.io/qt-6/qslider.html)：现成的单值滑块的键盘接口清单，咱们给 `RangeSlider` 接的方向键语义和它保持了一致。
