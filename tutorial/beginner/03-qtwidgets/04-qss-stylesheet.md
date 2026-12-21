---
title: "QSS 样式表：选择器、伪状态和谁说了算"
description: "样式表管到谁、两条规则都命中时谁覆盖谁、setStyleSheet 之后控件做了什么、拼错的属性名去哪了、伪状态在匹配里处在哪一步。行为对照 Qt 6.9.1 源码。"
classes:
  - QWidget
  - QApplication
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QSS 样式表：选择器、伪状态和谁说了算

样式表 QSS 让您用一段类似 CSS 的文本换掉控件的颜色、边框和圆角，Qt 就照着您写的画控件。像素级的绘制归重写 `paintEvent()` 和换 QStyle，手册的[自定义控件绘制](/beginner/03-qtwidgets/05-custom-widget-paint)一页管那边的事，本页讲的是样式表本身。

单个控件和整个程序各有自己的入口，您按作用范围挑一个用：

```cpp
#include <QApplication>
#include <QPushButton>

auto *ok = new QPushButton("确定", this);
ok->setStyleSheet("background: #3498DB; border-radius: 4px;"); // 只管这一个

qApp->setStyleSheet(R"(                                        // 全局一份
    QPushButton { background: #3498DB; color: white; }
    QPushButton#dangerButton { background: #E74C3C; }
    QPushButton:hover { background: #2980B9; }
)");
```

## 您设的样式表，管到的范围比您想的宽

您给全局设了表，窗口里每一个输入框和每一条滑块都跟着变了色。您把表写在了容器上，容器里住的子控件也一起换了样，您的误伤常常是这么来的。

您能看到的宽范围，是收集规则的方式定出来的。控件要画了，`QStyleSheetStyle` 会把它自己、它的父对象、一路到根上挂着 `styleSheet` 属性的对象全收进来，全局的表也在其中（`qstylesheetstyle.cpp:1724–1748`）。子控件沾光的过程在另一处，父对象换上样式表的代理之后，子控件会重走一遍自己的样式安装，让代理也盖到自己的头上（`qwidget.cpp:2723–2752`）。

所以您只想改一个控件，就写在控件自己的身上。您把整段样式写在了容器上，容器里的每个子控件都在您的射程里了，这对您既是省事，也是误伤的来源。

## 两条规则同时命中，深的和具体的赢

您给按钮写了蓝底，全局给同一个按钮写了灰底，出来的就是蓝的了。您把两处的颜色调换一下再跑，主色就跟着换了，听着像后写的赢，其实起作用的是另一套权重。

权重是拿行号、特异度和深度合出来的，规则在表里的行号是一块，选择器的特异度乘 0x100 是一块，来源加深度的合计再乘 0x100000（`qcssparser.cpp:2220–2223`）。特异度的算法您记三个数。ID 顶了 0x100，伪状态和属性选择器顶了 0x10，类名只顶了 1（`qcssparser.cpp:1979–1990`）。深度记的是每份表的出身，全局的表深度是 1（`qstylesheetstyle.cpp:1715`），控件自己的表按离目标几层拿更大的数，离得近的拿得更大（`qstylesheetstyle.cpp:1746`）。

来源加深度占着最高的位，所以控件身上的表永远压过全局的表，您的选择器写得再宽也压不过。同一份表里权重相同的时候，靠文件后面的规则垫在了上面，您后写的覆盖早写的。您想覆盖一条全局规则，要么把选择器写得更具体，要么直接写到控件身上。

## setStyleSheet 之后，Qt 做了什么

您切主题时把深色的表交给 `qApp->setStyleSheet()`，全界面换了一轮颜色，但是某个按钮还是白底。您在它身上找到一句单独的 `setStyleSheet()`，谜底就在这里了。

这个函数做的不是追加。全局的表，Qt 把您的字符串整个换掉，有代理了就全部重抛一遍，头一回才会包出一个新的代理（`qapplication.cpp:882–899`）。控件身上的走法您看 `qwidget.cpp:2582–2618`，更新的时候按需重抛。收规则的时候，Qt 按的是当下的字符串（`qstylesheetstyle.cpp:1706–1715`），旧表里的行不参与了。可是上一节的权重还在起作用，控件身上的表深度最大，您的全局深色也盖不住它。

所以主题想切得干净，样式要全部收进全局的表里，控件身上不能留内联的表。个别控件要差异配色的时候，您用 ID 选择器在全局表里给它的 `objectName()` 单开一条，切换主题的时候它就跟着走了。

## 拼错的属性名和写坏的表，各有各的下场

您把 `background-color` 打成了 `backgroud-color`，程序不报任何的错，控件也还是老的样子，您的样式就这么没了。您少写了一个右括号，终端里倒是出了一条警告。

上面两种下场在源码里是分开的，笔者给您分开讲。普通的属性名不认识，声明在取值的时候就地丢弃了，一路没有出警告的。`qproperty-` 开头的那类样式提示不在已知表里，才出一声 Unknown property 的警告（`qstylesheetstyle.cpp:1101`）。整个表解析失败是另一回事了，全局的表会出一句 Could not parse application stylesheet（`qstylesheetstyle.cpp:1713`），控件自己的表也有对应的一句（`qstylesheetstyle.cpp:1735`）。

调试没生效的样式，您从解析警告查起，有解析警告的话，您就早一步把表写合法。表合法了还不生效，您按上一节的权重查谁盖住了谁，最后才核对属性名的拼写，因为它对您一声不吭。

## 伪状态在匹配里走，不在绘制里挑

您写了 `QPushButton:hover` 换悬停色，鼠标一进去按钮就变了。有的控件状态变了却没变色，您想知道的是条规则在什么时候被挑中的。

答案是收规则的时候就挑好了。渲染每一层的时候，Qt 拿的是当前状态对应的规则，缓存按状态分格存了（`qstylesheetstyle.cpp:1880–1916`）。每条选择器声明它要求的伪状态，这些状态一起构成本条规则的状态掩码（`qstylesheetstyle.cpp:1893–1898`），控件此刻的状态对上了掩码，该声明才进最终的规则。状态变了，缓存里的另一格被取出来，您的颜色就换了，换色的时机您也就能对上了。

照这个走法您能推下去，`:hover` 和 `:pressed` 您要分开写两条，它们是不同的掩码。您想让一条规则在两个状态都生效，写成 `:hover, :pressed` 这样的两条选择器并列，掩码是按选择器逐条算的。

## 写了 border，圆角和原生的框要合一次

您给按钮写上 `border-radius: 8px;`，出来的圆角有时和系统样式的原生边框打架，直角压着您的圆角。

规则里带了 border 的控件，收尾时会按它原生样式的框宽把边框数据修一遍（`qstylesheetstyle.cpp:1108–1119`）。原生框的宽度和您声明的圆角不合拍，Qt 就按框宽调整您的圆角，取的是两边合起来的效果。您想让自己的圆角说了算，就把它可能在意的原生框一并拿掉，`border` 和 `background` 这些盒子属性写全了，面板就归您的样式表管，原生框不再掺和了。

## 跑一跑配套的工程

入门示例是一个带主题切换的设置面板，表单区、控件展示区、备注区各占一块的布局，右上角的按钮给您在浅色和深色的 QSS 之间切换：

```bash
cmake -S src/examples/beginner/03-qtwidgets/04-qss-stylesheet-beginner -B build/qss-stylesheet-beginner
cmake --build build/qss-stylesheet-beginner
./build/qss-stylesheet-beginner/04-qss-stylesheet-beginner
```

启动后是白底蓝按钮的浅色界面。您点“切换深色主题”，全窗口换进了深色配色，按钮的文字也换成深底的浅色字，底部的标签跟着写“当前主题： 深色”。保存和删除两个按钮的配色，一条蓝的一条红的，是 ID 选择器给它们的 `objectName` 单配的。鼠标悬停在按钮上颜色变亮了，按下去变深了，这里的反馈出自 `:hover` 和 `:pressed`。

进阶示例把主题切换、选择器的特异度对比和级联各摆了一个分区给您看：

```bash
cmake -S src/examples/advanced/03-qtwidgets/04-qss-advanced -B build/qss-advanced
cmake --build build/qss-advanced
./build/qss-advanced/04-qss-advanced
```

您在下拉框里换主题，三个分区的控件一起换了色。特异度分区里的三个按钮分别被 ID、类和后代选择器管着，同一个属性有几条规则都命中了，您看到的是按本节权重算出来的赢家。级联分区里父容器挂上样式表之后的事，子按钮按继承和覆盖的规则呈现。

## 另见

- [速查：QSS 样式表](/cheatsheet/03-qtwidgets/04-qss-stylesheet)，选择器、伪状态和主题切换的速查卡。
- [手册：自定义控件绘制](/beginner/03-qtwidgets/05-custom-widget-paint)，样式表调不动的地方去哪。
- [手册：QPushButton](/beginner/03-qtwidgets/17-qpushbutton)，flat 按钮和样式表接管绘制之后的绘制权。
- [教程：一份 Qt 样式表（QSS）影响了哪些子控件：选择器与状态组合](/gui/13-style-and-custom-widgets/02-qss-selectors-and-states)，一条规则落到哪些子控件上。
- [教程：保留系统外观时，QStyle 还允许我们调整哪些细节](/gui/13-style-and-custom-widgets/01-qstyle-adjustable-details)，不动样式表能拧的旋钮。
- [教程：从设计稿的颜色名称找到 Qt Widgets 的调色板和样式规则](/gui/14-design-system-and-motion/07-from-design-names-to-qpalette-qss)，设计色卡翻译成样式规则。
- [教程：组合现成控件、继承已有控件和直接绘制的成本](/gui/13-style-and-custom-widgets/04-compose-inherit-or-paint)，三种做法的代价对比。
- [文档：Qt Style Sheets（Qt 6）](https://doc.qt.io/qt-6/stylesheet.html)，[Style Sheets Reference](https://doc.qt.io/qt-6/stylesheet-reference.html)，[Style Sheets Syntax](https://doc.qt.io/qt-6/stylesheet-syntax.html)，[QWidget](https://doc.qt.io/qt-6/qwidget.html)。
