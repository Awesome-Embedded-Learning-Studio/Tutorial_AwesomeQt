---
title: "从外边距到行间距，找出多嵌套的一层布局"
description: "界面上的间距忽宽忽窄的时候，咱们不猜，写一个十几行的小工具把布局树和每层的边距、间距打印出来，看着树把多嵌套的那层布局找出来并拿掉。"
current_status:
  title: 示例有试跑记录
  detail: 第 5 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 从外边距到行间距，找出多嵌套的一层布局

咱们这一篇不猜，动手写一个十几行的小工具，咱们让它把整棵布局树都打印出来。窗口用久了会攒出怪间距的，左边距看着比右边厚了，两行之间的空隙一会儿 12 像素一会儿又变宽，您盯着代码看是看不出名堂的，因为布局是一层套一层的，每层都攥着自己的边距和间距呢。工具跑完了，您会看着树找出多嵌套的那层布局，把它拿掉了，窗口就回到第四卷定下的间距档位上了。本篇的片段笔者在 Qt 6.12.0（Linux）上编译运行过，树和坐标都是 `QT_QPA_PLATFORM=offscreen` 下的原始打印。

## 一棵会说话的布局树

工具的思路简单，`QLayout::count()` 和 `itemAt()` 能把一层的项数出来，项要么是控件（`item->widget()`），要么又是一层布局（`item->layout()`），递归下去就是整棵树了。每一层咱们打印类名、`getContentsMargins()` 的四个数和 `spacing()`，控件的话呢，咱们打印类名、objectName 和它的实际几何：

```cpp
static void dumpLayout(QLayout* layout, int depth)
{
    int left = 0, top = 0, right = 0, bottom = 0;
    layout->getContentsMargins(&left, &top, &right, &bottom);
    std::printf("%*s%s margins=(%d,%d,%d,%d) spacing=%d\n", depth * 4, "",
                layout->metaObject()->className(), left, top, right, bottom,
                layout->spacing());
    for (int i = 0; i < layout->count(); ++i) {
        QLayoutItem* item = layout->itemAt(i);
        if (auto* widget = item->widget()) {
            std::printf("%*s%s \"%s\" %dx%d at (%d,%d)\n", (depth + 1) * 4, "",
                        widget->metaObject()->className(),
                        widget->objectName().toUtf8().constData(),
                        widget->width(), widget->height(),
                        widget->x(), widget->y());
        } else if (auto* child = item->layout()) {
            dumpLayout(child, depth + 1);
        }
    }
}
```

这个工具值得您留在手边，工程里的任何窗口，一行 `dumpLayout(window->layout(), 0)` 就能验尸了。下面咱们拿阅读器设置窗口当病人。

## 病历：一层多余的布局

窗口传到咱们手里的时候，有人为了“把底下两行捆在一起”，在主布局和字号一行之间垫了一层 `QVBoxLayout`，还顺手给它配了边距和间距：

```cpp
auto* bottom_box = new QVBoxLayout;
bottom_box->setContentsMargins(11, 11, 11, 11);
bottom_box->setSpacing(24);
bottom_box->addLayout(size_row);
bottom_box->addWidget(hint_label_);

auto* main_layout = new QVBoxLayout(this);
main_layout->setContentsMargins(24, 16, 24, 16);
main_layout->setSpacing(12);
main_layout->addWidget(preview_label_);
main_layout->addLayout(bottom_box);
```

窗口的外观说不清哪里不对的，可树的输出在咱们眼里就一目了然了：

```text
== nested（多了一层）==
QVBoxLayout margins=(24,16,24,16) spacing=12
    QLabel "preview" 412x46 at (24,16)
    QVBoxLayout margins=(11,11,11,11) spacing=24
        QHBoxLayout margins=(0,0,0,0) spacing=6
            QLabel "" 126x26 at (35,85)
            QSpinBox "font_size_spin" 126x26 at (167,85)
            QPushButton "increase_button" 126x26 at (299,85)
        QLabel "hint" 390x18 at (35,135)
```

咱们把这棵树读一遍，三层里每一层的问题都写在上面了。中间那层 `QVBoxLayout` 带着自己的 11 像素边距，它叠在主布局的 24 上面，字号一行和说明文字的左边缘就跑到了 x=35，比预览文字的 x=24 多缩了 11 像素，窗口左边看着厚了一截。它的间距是 24，字号一行到说明文字的空隙就成了 24 像素，跟主布局定下的 12 打了架。预览文字被这两层挤到了 46 的高度，窗口的最小宽也被那 11 像素左右边距抬宽了。您要是只看控件列表，这三件事一样都发现不了，树把它们全摆在台面上了。

> 配图待制作：咱们截的 nested 与 flat 两版窗口截图并排（对照：左边缘 24 与 35 的缩进差、字号一行到说明文字 24 与 12 的间距差）

## 拿掉那一层

咱们这就把中间那层拆掉了，字号一行和说明文字就直接进主布局了：

```cpp
auto* main_layout = new QVBoxLayout(this);
main_layout->setContentsMargins(24, 16, 24, 16);
main_layout->setSpacing(12);
main_layout->addWidget(preview_label_);
main_layout->addLayout(size_row);
main_layout->addWidget(hint_label_);
```

咱们再跑一遍工具，树就矮了一级：

```text
== flat（拿掉了那层）==
QVBoxLayout margins=(24,16,24,16) spacing=12
    QLabel "preview" 412x49 at (24,16)
    QHBoxLayout margins=(0,0,0,0) spacing=6
        QLabel "" 133x26 at (24,77)
        QSpinBox "font_size_spin" 134x26 at (163,77)
        QPushButton "increase_button" 133x26 at (303,77)
    QLabel "hint" 412x49 at (24,115)
```

三个行项的左边缘都回到了 x=24，字号一行到说明文字的空隙回到了主布局的 12 像素，预览区也分回了它该有的高度。咱们眼前的输出里整棵树只剩主布局和字号一行两层了，第四卷定下的间距档位原样回来了。

## 找出多余的那一层

工具用顺了之后，您也别见了三层就砍的。字号一行本身就是必要的嵌套，横排的一组控件得有一个 `QHBoxLayout` 装着呢，树里的第二层是结构的诚意。咱们这次砍掉的是既不带结构信息、又私带边距间距的那层，它对界面唯一的贡献是错位。您日后加一层布局的时候问一句它管什么：它管的要是一组横排或者一个分组，那就留下来了。什么都不管、只是顺手包了一下的，您用工具打印一遍，看看它有没有带边距和间距的，带了的话多半就是错位的来源了。

## 官方文档参考

下列文档笔者都打开核对过：

- [Qt 文档 · `QLayout`](https://doc.qt.io/qt-6/qlayout.html)：`itemAt()`、`getContentsMargins()` 与 `spacing()` 的接口。
- [Qt 文档 · `QBoxLayout`](https://doc.qt.io/qt-6/qboxlayout.html)：`addLayout()` 嵌套的官方写法。

多余的一层拿掉了，该有的分组咱们也不能亏待它，分隔线和分组框是替结构说话的两个控件呢。下一篇咱们就看看 `QFrame` 与 `QGroupBox` 的用法，它们周围的间距又该怎么留。
