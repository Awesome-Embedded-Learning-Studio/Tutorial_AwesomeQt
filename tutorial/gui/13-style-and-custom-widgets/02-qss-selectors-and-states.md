---
title: "一份 Qt 样式表（QSS）影响了哪些子控件：选择器与状态组合"
description: "咱们拿 grab() 取像素、拿 drawControl 摆悬停态，把一条 QSS 规则落在哪些子控件、哪些状态下逐个对出来。"
current_status:
  title: 示例有试跑记录
  detail: 第 13 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 一份 Qt 样式表（QSS）影响了哪些子控件：选择器与状态组合

咱们从一个常见的闷亏开始：满心欢喜写好了 `QPushButton { background: ... }`，咱们一存盘一运行，界面上的按钮偏偏纹丝不动。您遇到规则没生效的时候，答案就藏在下面的两个问题里，您写的规则匹配到了哪些控件，它要求的状态此刻在不在。您已经跟着咱们把窗口搭起来过，也看过上一篇里样式给控件出数的路数。您读完这一篇，就能写出限定到子控件和状态的规则，能把一条没生效的规则查到命中或者不命中为止，还能说清一份样式表的作用范围到底画在哪里。行为断言笔者对照过 Qt 文档的样式表语法页，代码由笔者在 Qt 6.12.0（Linux）上编译运行，咱们选的运行平台是 offscreen。

## 选择器决定规则落在哪些控件上

样式表的规则由选择器和声明组成，选择器的写法继承了 CSS 的那一套，常用的有下面几种，咱们挑自己需要的精度来用：

| 选择器 | 写法 | 它匹配的是谁 |
| --- | --- | --- |
| 类型 | `QPushButton` | 这个类和它的全部子类 |
| 类 | `.QPushButton` | 只有这个类，不含子类 |
| ID | `QPushButton#okButton` | objectName 为 okButton 的实例 |
| 后代 | `QDialog QPushButton` | 对话框之下的每一层里的按钮 |
| 子代 | `QDialog > QPushButton` | 对话框的直接子按钮 |

选择器的精度往上走，误伤的范围就往下走了。咱们在探针窗口里放了四个按钮，样式表里给类型、ID、悬停和状态各安排了一条：

```css
QPushButton { background: #b0b0b0; }
QPushButton:hover { background: #d8d8d8; }
QPushButton#special { background: #d68f2f; }
QPushButton:checked { background: #2f6fd6; }
QPushButton:disabled { background: #e2e2e2; }
```

四个按钮各就各位了，咱们用 `grab()` 把每个按钮截成图，取的是各自中部偏右一个避开文字的像素：

```text
plain bg (grab)                rgb = 191, 191, 191
special bg (grab)              rgb = 235, 177, 102
checked bg (grab)              rgb = 91, 140, 218
disabled bg (grab)             rgb = 238, 238, 238
```

咱们要提醒您一件事：拿像素去核对颜色的时候，别指望读数等于声明的值。咱们写的 #b0b0b0 换算是 176，采到的却是 191，其余的读数也都普遍偏亮。原因在于 fusion 的按钮面板在底色上还叠了一层自己的高光，采到的像素是叠加之后的产物。所以颜色相等的路走不通，拿不同状态之间的差值做证据才是稳的，咱们按钮这几组实验都这么取，滑块那一组没有叠加层的干扰，读数与声明的值直接相等，咱们就照实取了。

## 状态伪类把一条规则切成几份

选择器后面的 `:focus`、`:hover`、`:disabled`、`:checked` 是伪类，伪类规则只在对应的状态成立的时候进场。上一段输出里的 checked 和 disabled 两行就是它们的实证，您调用 `setChecked(true)` 或 `setEnabled(false)`，对应的规则就接手了。悬停就麻烦一点了，offscreen 平台没有真的鼠标，咱们把悬停的证据换了一条路：直接调用样式自己的绘制函数，咱们带着 `State_MouseOver` 标志画一遍，再和不含标志的一遍对比：

```cpp
QColor drawButtonPixel(QPushButton* button, QStyle::State extraState)
{
    QImage image(button->size(), QImage::Format_RGB32);
    image.fill(Qt::white);
    QPainter painter(&image);
    QStyleOptionButton opt;
    opt.initFrom(button);
    opt.text = button->text();
    opt.state |= extraState;
    button->style()->drawControl(QStyle::CE_PushButton, &opt, &painter, button);
    painter.end();
    return image.pixelColor(image.width() / 2 + 36, image.height() / 2);
}
```

```text
plain normal (drawControl)     rgb = 191, 191, 191
plain hovered (drawControl)    rgb = 237, 237, 237
```

刚才画的是同一个按钮，悬停标志放上拿下的唯一差别就是 `:hover` 规则有没有被匹配，底色从 191 挪到了 237，规则确实盯的是状态。`QWidget::grab()` 的路径里没有悬停标志，所以您在真正的桌面上复现这一段的时候，悬停那一行请照 drawControl 的办法取，其余的行 grab 就够了。

## 双冒号把规则送到子控件手里

按钮在样式眼里是一整块的，滑块和复选框就拆得出部件了，样式表给这类部件的名字是子控件，写法用的是双冒号。`QSlider::groove` 指的是轨道，`QSlider::handle` 指的是手柄，`QCheckBox::indicator` 指的是勾选框。咱们给滑块的轨道和手柄各写了一条，咱们逐点取像素来核对：

```css
QSlider::groove:horizontal { height: 8px; background: #909090; }
QSlider::handle:horizontal { width: 18px; background: #ffffff; margin: -6px 0; }
```

```text
slider groove mid pixel rgb = 144, 144, 144
slider handle mid pixel rgb = 255, 255, 255
```

144 正是 #909090 的换算值，轨道的规则落在了它该落的位置。margin 给了 -6，手柄就上下各探出了 6 像素，白色的一竖条比 8 像素的轨道高了。语法文档里有一句警告值得您抄在样式表文件的头上：组合控件只要动了一个属性或者一个子控件，其余的子控件也得自己给齐，缺的部分没有默认答案。子控件的摆放位置还有 `subcontrol-origin` 一类属性可调，咱们这一篇只负责认门，细节留给您用到的时候查参考页。

## 作用域画在上层控件的链上，级联让近处的赢

样式表设在 `QApplication`、父控件或者控件自己的身上，一个控件生效的样式表是它全部上层控件的样式表合并出来的。咱们在探针里做了一个对照：窗口带着样式表，窗口里的滑块中点像素是 144。另一根同构造的滑块放在窗口外面，同样的位置采出来是 239，还是默认的模样。第二个读数随样式与滑块的几何而异，判断的依据是它不等于 144。窗口的规则没有越出窗口的墙，作用域的边界就摆在上层控件的链上。

```text
slider groove mid pixel rgb = 144, 144, 144
plain slider groove mid pixel rgb = 239, 239, 239
```

链上起了冲突的时候，文档写明的裁决是近处的赢：控件自己的样式表压过上层控件的，不管选择器的精度谁高。类型选择器之间也没有继承带来的高下，`QPushButton` 与 `QAbstractButton` 的规则冲突时，写在后面的赢，文档用专门的段落讲这个容易想当然的地方。咱们把它记成一句可操作的话：想让某个控件局部翻案，就把规则写到它自己的身上，想让一类控件整体地让路，就调整规则在文件里的顺序。

## 参考

- [Qt 文档 · The Style Sheet Syntax](https://doc.qt.io/qt-6/stylesheet-syntax.html)：选择器、子控件、伪类的语法表，冲突裁决与级联规则也在这一页。
- [Qt 文档 · Qt Style Sheets Reference](https://doc.qt.io/qt-6/stylesheet-reference.html)：每个控件支持哪些子控件和属性，以及子控件默认摆在哪里的清单。
