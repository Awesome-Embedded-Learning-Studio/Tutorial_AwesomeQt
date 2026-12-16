---
title: "关闭动效后，怎样说明列表里哪一项刚刚移动过"
description: "咱们把 motion-demo 的动画关掉，让列表里刚移动的一项靠底色、文字后缀和一行说明把变化讲出来，顺手核对样式提示的读数与开关。"
current_status:
  title: 教材已成稿
  detail: 第 14 章 · 第 13 节
  variant: published
---

# 关闭动效后，怎样说明列表里哪一项刚刚移动过

列表里的一项换了位置，动画开着的时候，滑动和渐变把这件事讲得是清清楚楚的，动画被咱们关掉了，它在咱们眼里就变成了无声的换位。咱们在这一篇的 `motion-demo` 工程里把动效关掉（还是前面几篇那个试验台，里头的 `list_` 与 `result_label_` 让咱们拿来当列表与说明使），让刚移动的那一项靠底色、文字后缀和一行说明把变化重新讲了一遍。您读完会拿到一套不依赖动画的位置变化提示，外加核对动画开关的几行打印。本篇的行为是笔者在 Qt 6.12.0（Linux，offscreen）上验证的，样式提示的来龙去脉，咱们在第七卷第 12 篇里查得比这里更细。

## 动画开关是一个样式提示

列表项移动动画的时长归谁管，咱们查到的是一条名叫 `QStyle::SH_Widget_Animation_Duration` 的样式提示，它返回的是毫秒数，零就等于关掉了。咱们的实验把提示和效果开关各打印了一行读数：

```cpp
std::printf("[cue] animation hint = %d ms\n",
            list_->style()->styleHint(QStyle::SH_Widget_Animation_Duration));
QApplication::setEffectEnabled(Qt::UI_General, false);
std::printf("[cue] effects enabled (UI_General) = %d\n",
            static_cast<int>(QApplication::isEffectEnabled(Qt::UI_General)));
```

咱们在 fusion 样式下读到的数是这样的：

```text
[cue] animation hint = 200 ms
[cue] effects enabled (UI_General) = 0
```

咱们一声令下，`setEffectEnabled(Qt::UI_General, false)` 把效果的开关归了零，它是模拟用户关闭动画的官方旋钮，查提示和关效果的细节咱们在[大字号与关动画的那一篇](/gui/07-input-and-accessibility/12-large-fonts-no-animation-cues)里核对过了，这里就不再展开了。这个开关的重要性是有出处的，WCAG 2.3.3 要求交互触发的运动动画能够被用户关闭（W3C 的 Understanding 页），关掉之后界面还得是好用的，信息在咱们手里一样都不能丢，这正是本篇要补的那一段。

## 关了动画，颜色和文字接手

`list_` 里有个名叫 narrative 的词条，它原本站在了第五行，咱们把它提到了最上面，动画是关着的，变化全靠咱们准备的三条线索来讲：

```cpp
QListWidgetItem* moved = list_->takeItem(4); // narrative 从第 5 行提到最上面
list_->insertItem(0, moved);
moved->setBackground(QColor(0xff, 0xf3, 0xcd));
moved->setText(moved->text() + QStringLiteral("（刚刚移到最上面）"));
```

咱们量到的移动前后行序和线索读数是这样的：

```text
[cue] before rows: ananäs bandana banjo candy narrative sand banana bread candle
[cue] after rows: narrative（刚刚移到最上面） ananäs bandana banjo candy sand banana bread candle
[cue] cue item background #fff3cd, row=0
```

咱们准备的三条线索各管一层。浅黄的底色把眼睛引到了那一行去，色彩是动效关掉之后仍然管用的引路者。文字后缀把发生了什么写在了行里，读屏的用户顺着列表念下来，这一行念的是“刚刚移到最上面”，变化就进了耳朵，控件该给读屏留什么样的名字，[第七卷讲屏幕阅读器命名的那一篇](/gui/07-input-and-accessibility/11-screen-reader-names)里有专门的原则可循。第三条线索在列表的下方，咱们在 `result_label_` 里写了一行说明，把谁动了、从哪一行到了哪一行交代成一句话，视线落不到那一行的用户，扫一眼说明也就能把这件事补齐了。

## 线索要经得起叠加

咱们对底色、后缀和说明的建议是叠着用。底色引的是视线，可色弱的用户对色差的感知是有限的，后缀把信息写成了字，可它长在了行里，没扫到那一行的用户是接不到的，说明行把整件事讲了一遍，可它讲的是全部三件事的摘要，落到具体的那一行，还得靠的是前两条线索。三条线索各补各的盲区，动画关掉了之后，这次移动在咱们手里才算是真的说清楚了。线索还有一个纪律在咱们这里，事情过去了，线索就要退场了，底色和后缀在用户下一次操作之后就该撤掉了，说明行就要跟着换上下文了，旧的标记还挂在界面上的话，下一次移动就没人信了。

第十四卷到这里就收束了。咱们从找不一致的操作起步，把零散的颜色和尺寸整理成了一套设计系统。这一卷的前半段，颜色角色、字号层级和间距尺度住进了咱们的 `ThemeTokens`，设计稿的颜色名称也翻进了调色板和样式规则，按钮的状态画进了对照图，紧凑与触摸的工具栏各有了去处，平台习惯与应用外观的分寸划了出来。在这一卷的后半段里，咱们把这套系统放回了真实的窗口：样张换了主题，也换了大字号。动效做了分镜，又配了三种反馈。进度条和忙碌指示的界线，咱们划清了。最后在动画关掉的世界里，颜色和文字把信息接住了。设计系统的活儿，在咱们这里不完工于令牌文件写完的那一天。咱们每经历一次环境切换，界面讲的还是不是真话，咱们就要重新核对一次。第十五卷换了视角，咱们要去研读现成的桌面软件，给相册设计咱们自己的查找面板。第十五卷的第一个话题，咱们记的是给一次操作做记录，软件版本、平台和窗口尺寸都写进了记录里，请读者从那一篇接着往下走。

## 参考与延伸

- [WCAG 2.2 · 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)：交互触发的运动动画应当可以被关闭的准则原文与解读。
