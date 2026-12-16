---
title: "想点搜索却点了旁边的清除按钮：分开调整图标大小和点击范围"
description: "咱们把图标大小和可点击范围当作两件事，用一个小窗口打印按钮的实际命中矩形，再逐个调三个旋钮。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 想点搜索却点了旁边的清除按钮：分开调整图标大小和点击范围

清除按钮挨着咱们的搜索框住，误点的开场多半是这样的：用户想点搜索框，指尖落在了按钮上，输入框里的半句话被一次点击清空了。这一篇咱们把两件经常被画成一件事的东西分开，图标的大小管好看，可点击的范围管点得准。您已经知道上一篇的误点率是怎么记下来的，本篇给您三个可以调的旋钮，和一个能把命中矩形打印出来的程序。您读完了这一篇，就能对着数字说清每一次的误点该归谁改。

## 命中的范围比图标画的更大，也可能更小

咱们第一步就来看按钮的判定，落点算不算一次命中的，是 `QAbstractButton::hitButton()` 这个保护权限的虚函数，默认的实现把整个矩形都算作可点的区域，感兴趣的子类可以重写它。所以点击的范围至少可能和图标不一样大，按钮画的图标 16 像素见方，按钮本身可能有 25 像素的高度，整块矩形都接得住用户的按下。不过一旦样式或子类重写了，圆角之外的区域就算不命中了，按钮会把这样的按下忽略掉了，剩下的就交给父控件去处理。

咱们写了一个小窗口把这件事摊开来看，窗口里住着咱们准备的两个工具按钮，一个保持默认的样子，另一个加了最小尺寸和样式表的内边距，启动时把各自的矩形打印出来：

```cpp
auto* tight = new QToolButton(&win);
tight->setObjectName("tightClear");
tight->setText("清除");
auto* padded = new QToolButton(&win);
padded->setObjectName("paddedClear");
padded->setText("清除");
padded->setMinimumSize(44, 44);
```

```cpp
for (const auto* btn : {tight, padded})
    std::printf("%-12s geometry = %d, %d, %d x %d  sizeHint = %d x %d\n",
                btn->objectName().toUtf8().constData(),
                btn->geometry().x(), btn->geometry().y(),
                btn->geometry().width(), btn->geometry().height(),
                btn->sizeHint().width(), btn->sizeHint().height());
```

笔者在 Qt 6.12.0（Linux）上编译运行了它，您看到的输出是这样的：

```text
tightClear   geometry = 12, 12, 38 x 25  sizeHint = 38 x 25
paddedClear  geometry = 12, 41, 55 x 44  sizeHint = 55 x 43
childAt(left-2, center y) = (nil)
childAt(padded+4, center y) = paddedClear
```

前两行数字就是两个按钮在用户手里的真实范围，默认的按钮只有 38×25 像素，改过的那个宽 55、高 44。后两行是另一次的核对，落在默认按钮左边 2 像素的位置，`childAt()` 返回了空指针，这一下就谁都不算了。落在改过的按钮左缘以内 4 像素，返回的正是它。`childAt()` 读的是父窗口的子控件表，您可以用它把任何一次疑似误点的坐标对回到控件上。

## 三个旋钮，各管一段

咱们把命中范围调大的时候，手上有三处可以动的地方，它们互相之间是不能替代的，管的位置也不一样。

第一处要动的是 `setMinimumSize()`。咱们用它直接给按钮的可点范围划下限，布局再挤也不会把按钮压扁了，适合当最后的保证。上面输出里 44 的高度就是它给的，样式表把宽度撑到了 55，高度全靠刚才的下限站住。

第二处是样式表的内边距。咱们写了 `QToolButton#paddedClear { padding: 10px; }`，文字四周就各空出了 10 像素，按钮的建议尺寸也随之变大了。内边距的好处是视觉上空出来的是留白，图标的绘制没有变，不过它跟着样式表走，换了一套样式就没了。

第三处是布局的间距。`row->setSpacing(8)` 把两个按钮之间的距离拉开了，误点的落点就算偏了，也常常偏进空白里而不是偏进邻居里。间距救的是误点，够不着的问题它救不了，所以咱们把它和前两处配合着用，咱们不指望它单独顶上。

> 配图待制作：咱们描出命中矩形的同一行两个清除按钮，默认的版本 38×25，加了内边距和最小尺寸的版本 55×44（对照：图标本身的尺寸在咱们的两版里完全相同）

## WCAG 给出的下限和间距豁免

数字上有一个公共的参照。W3C 的 WCAG 2.2 在 2.5.8 条款里要求指针输入下的目标至少 24×24 CSS 像素，做不到的话还有一条出路，目标小的时候，在每个目标的外接框中心画一个直径 24 像素的圆，圆和相邻目标的圆互不相交，也就算达标了，条款的原文把它叫作间距的豁免。这个豁免和咱们的三个旋钮正好对上了，咱们把 `setMinimumSize()` 和内边距看作在满足尺寸的要求，把布局间距看作在满足间距的豁免。更严的 2.5.5 条款把线画在 44×44，触摸屏为主的界面建议照它走，出处都附在文末了。

要注意条款量的是 CSS 像素，Qt 的设备无关像素和它基本对应，在高分屏缩放之后就不再是物理像素了。咱们核对条款时看的是 W3C 的条款说明页，链接也都附在文末了，您引用时请回到原文对照。

## 参考与延伸

- [WCAG 2.2 · 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)：24×24 的下限、五类豁免和间距豁免的判定画法。
- [WCAG 2.2 · 2.5.5 Target Size (Enhanced)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html)：44×44 的更严档位，触摸界面建议对照它。
- [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html)：`hitButton()` 的默认实现与重写的入口。
