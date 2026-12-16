---
title: "焦点落在谁身上：Tab 顺序、标签助记键和焦点代理"
description: "您用 setTabOrder 改写焦点链，给标签配上 & 助记键和 setBuddy，再用 setFocusProxy 看一个复合控件怎样把焦点让给内部的输入框。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 焦点落在谁身上：Tab 顺序、标签助记键和焦点代理

上一篇您只用键盘把字号调到了 16 磅，可是默认的顺序未必合您的心意，您可能想让增大按钮排到字号输入框的后面去。这一篇咱们就把焦点链当成可以编排的东西来做。读完了，您能改写窗口里的 Tab 顺序，按 Alt 加一个字母就把焦点送进输入框里去的本事，还能说出一个由外壳和内部输入框组成的复合控件，它的焦点到底算落在谁身上。行为核对咱们用的基线还是 Qt 6.9.1 的源码，片段笔者在 Qt 6.12.0 的 Linux 环境里编译运行过。

## 改写焦点链的次序

咱们还是用第五卷改完的那个窗口，笔者顺手加了一个“关于”按钮进来当试验用的靶子，这样窗口里能接焦点的控件就变成了三个。创建的次序咱们是按字号输入框、增大按钮、关于按钮来写的，所以默认的链就是它们仨顺着转。笔者跑了上一篇装好的焦点日志，按了四次 Tab，咱们看到的记录是这样的（日志和本篇后面两条一样，都是笔者在桌面会话里操作时的记录，做的时候窗口是被激活的，无头的平台做不出焦点行）：

```text
focus: font_size_spin -> increase_button
focus: increase_button -> about_button
focus: about_button -> font_size_spin
focus: font_size_spin -> increase_button
```

改顺序的接口是静态的 `QWidget::setTabOrder(QWidget* first, QWidget* second)`，它把第二个控件挪到第一个控件的后面。您要留意参数的方向，被挪动的是第二个。想排出输入框、按钮、关于的顺序，咱们要写成三句：

```cpp
QWidget::setTabOrder(about_button, font_size_spin);
QWidget::setTabOrder(increase_button, about_button);
QWidget::setTabOrder(font_size_spin, increase_button);
```

这三句咱们看着绕，是因为每一句都会把第二个控件从原来的位置摘下来，再插到第一个的后面。官方文档在 `setTabOrder` 的说明里专门画了反例，提醒咱们不要写出互相覆盖的链。笔者把三句加进去又按了 Tab，链就变成了您排的样子：

```text
focus: about_button -> font_size_spin
focus: font_size_spin -> increase_button
focus: increase_button -> about_button
```

改完的窗口您要开着真的跑一遍试试手感，设计稿上看着顺的顺序，走起来未必是顺的。这也是写界面的老经验，键盘的路径要靠手上验，光看代码是看不出来的。

> 配图待制作：咱们把同一窗口在默认顺序和改写后的两条焦点路径画成示意图（对照：控件的创建次序与编排后的次序）

## 标签上的 & 和它的伙伴

顺序改好了，咱们还差一处够不着的地方。用户想直接跳到字号输入框的时候，他一路按着 Tab 才走得到想去的地方。咱们给标签配一个助记键，把字号标签的文字改成了“字号(&S)”，再把它们绑成了伙伴：

```cpp
size_label_->setText(QStringLiteral("字号(&S)"));
size_label_->setBuddy(font_size_spin_);
```

文字里的 `&S` 在界面上会画成带下划线的 S，这就是助记键的标记。`setBuddy` 把标签的伙伴设成了输入框，用户按了一下 Alt+S，焦点就跳到了输入框上，中间的站全免了。官方文档在 [`QLabel` 的 `setBuddy` 说明](https://doc.qt.io/qt-6/qlabel.html)里写得很清楚，伙伴机制只对带 `&` 的文字标签生效，焦点会被送到伙伴的控件上。笔者按了一次 Alt+S，日志里多出来的就是这样一行：

```text
focus: about_button -> font_size_spin
```

焦点确实一步跳到了 `font_size_spin_`，中间的站全被越过了。绑了助记键的标签还有个白送的好处，它的文字和输入框被明明白白配成了一对，咱们读代码的时候一眼就能看懂布局里谁是标签谁是输入框。

## 焦点代理：外壳和内芯

焦点代理要回答的问题是这样的：一个由外壳和内芯组成的复合控件，它的焦点算归到谁头上。笔者造了一个“路径”用的字段来回答它，外壳是咱们自己的 `QWidget` 子类，里面装了一根自己的 `QLineEdit`。构造函数里咱们写上这样的几句：

```cpp
setFocusPolicy(Qt::StrongFocus);
auto* layout = new QHBoxLayout(this);
layout->setContentsMargins(0, 0, 0, 0);
edit_ = new QLineEdit(this);
layout->addWidget(edit_);
setFocusProxy(edit_);
```

`setFocusProxy` 把外壳的焦点代理交给了内部的输入框。之后 Tab 走到这个字段上的时候，真正的焦点会落在输入框里，可是对外占一站的还是整个外壳。笔者把窗口里放着普通输入框、自己的字段、字号输入框各一行，然后连按了 Tab，记录是这样的：

```text
focus: other_edit -> path_edit
focus: path_edit -> font_size_spin
```

咱们用 `path->hasFocus()` 打了个标记，焦点落在 `path_edit` 上的时候，外壳的 `hasFocus()` 返回的也是 true。这就是焦点代理的用法，复合控件把内部那件能接键盘的事交了出去，自己在焦点链上占的位置只有一个。`QSpinBox` 其实就是这样的结构，它内部也有自己的 `QLineEdit`，只是 Qt 替用户安排好了，焦点对外算在 `QSpinBox` 自己的头上。咱们上一篇日志里报的名字是 `font_size_spin` 而非内部输入框的名字，一看就懂了。事件也是从控件转进内部输入框的，`qabstractspinbox.cpp` 的 `focusInEvent` 里就有这样的一句转发，`d->edit->event(event)`。

## focusPolicy 决定谁有资格进链

编排之前咱们还要认一遍 `focusPolicy` 的档位，也就是控件用来声明自己接不接焦点的属性。`Qt::NoFocus` 是不接的档位，`Qt::TabFocus` 只能跟着 Tab 的节拍走，`Qt::ClickFocus` 只认得鼠标的点击，`Qt::StrongFocus` 把前面的都占了，`Qt::WheelFocus` 是 StrongFocus 再加上滚轮也来抢焦点的档位。咱们上一篇已经打过一遍自家园子里的值，输入框的档位是 `WheelFocus`，按钮的档位是 `StrongFocus`，标签的档位是 `NoFocus`。想调整谁的资格，咱们写一句 `setFocusPolicy()` 就够了。

链的走向本身还能在代码里拦一道。咱们在窗口子类里重写 `bool focusNextPrevChild(bool next)`，参数 next 为 true 的时候找的是下一站，为 false 找的是上一站，咱们在里面打一条日志再调基类的实现，Tab 每走的一步都会路过这里。想彻底接管顺序的应用，比如让 Tab 在几个区域之间循环的，重写的就是这个函数。咱们这一篇只借它来看链，改顺序的活儿您已经会了。

## 现在窗口的键盘路径

您排好的次序现在管着字号输入框、增大按钮和关于按钮，它们就这么转着圈，Alt+S 一步就直达了字号输入框，路径字段作为一个整体占到了它该占的一站。界面上看得见的部分一点没变，可是用键盘的人走的路已经完全不一样了。下一篇咱们回到最常用的两个键，看看回车和 Esc 的分工，也就是提交和退出的活儿是怎么分派的，还有输入法选词的时候这对键会落到谁的手里。
