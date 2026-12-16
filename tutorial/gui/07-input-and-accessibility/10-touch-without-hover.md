---
title: "触摸屏上没有悬停：扩大命中区域，给长按保留替代入口"
description: "咱们核对各家的触摸目标尺寸，写出扩大命中区域的代码，并用定时器给长按留一个菜单的入口。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 触摸屏上没有悬停：扩大命中区域，给长按保留替代入口

鼠标的用户点错之前还有两道安全网，悬停的时候指针会变样子，按错了还能按着滑出去再松手。触摸屏把两道网都收走了，手指按上去就算按下了，落点的误差也比鼠标大得多。这一篇咱们做两件事，把命中的区域按各家的建议扩大，再给原来靠悬停或右键才能到的入口留一条长按的路。笔者的本机没有触摸屏，咱们能验证到哪一步、哪一步留给您在设备上做，这些都写在文里了。

## 命中区域该多大，各家都有数

关于触摸目标的尺寸，平台方给出的建议可以互相印证。Apple 的人机界面指南在按钮的一节里提了要求，按钮的点击区域至少要 44×44 pt。Android 的无障碍帮助文档也有自己的建议，所有可交互的元素至少要 48×48 dp。W3C 的 WCAG 2.2 对所有指针输入（含触摸）给出了 24×24 CSS 像素的下限，更严的档位也是 44×44。三家的数字出自不同的单位制，方向倒是同一个，手指比指针粗了不少，目标要给手指留出落点的误差。出处笔者都亲自打开核对过了，链接附在了文末，您引用前也请回到原文。

[想点搜索却点了旁边的清除按钮：分开调整图标大小和点击范围](/gui/07-input-and-accessibility/08-icon-size-versus-hit-area)上一篇已经把 Qt 侧的扩大办法备好了，咱们直接把它搬进触摸的场景。图标可以照旧画得小小的，`setMinimumSize(64, 64)` 把可点的范围划出来，样式表的内边距再把手感撑开：

```cpp
copy_ = new QToolButton(this);
copy_->setText("复制");
copy_->setIconSize(QSize(24, 24));
copy_->setMinimumSize(64, 64);
```

笔者在 Qt 6.12.0（Linux，offscreen）上编译运行了这段程序，打印出来的就是按钮的真实范围：

```text
AA_SynthesizeMouseForUnhandledTouchEvents = 1
copyButton  minimumSize=64 x 64  iconSize=24 x 24
```

第一行是另一件要紧的事，下一节咱们专门讲它。第二行里的图标有 24 像素，可点的范围有 64 像素，图标的大小和命中的范围又一次分开量了。这些数字在真实的触摸屏上是什么手感，留给您验证，`offscreen` 平台没有触摸的输入，笔者没法替您点。

## 触摸事件会翻译成鼠标事件

Widget 程序对触摸的第一道反应其实不用咱们写。Qt 默认开着一条翻译的通道，应用没处理的触摸事件会被翻译成鼠标左键的事件再走一遍，开关就是 `AA_SynthesizeMouseForUnhandledTouchEvents` 这样的属性，Qt 6.9.1 的文档注明它默认开启。上面输出里的那个 1 就是笔者运行时读到的默认值。所以一个普通的按钮在触摸屏上通常已经能按了，咱们做的扩大命中区域，恰恰是在翻译生效之前就让手指容易落在正确的控件上。

翻译的通道也划出了分工。已经处理的手势交互归触摸的事件序列（按下、移动、松开的 `QEvent::TouchBegin` 这一类事件），兜底的传统交互归鼠标事件。咱们写长按入口时走鼠标事件就够了，不必碰触摸的事件本身，这也让同一份代码在鼠标和触摸的世界里都能活。

## 长按的替代入口：QTimer

悬停给的是线索，右键给的是菜单，触摸屏上两样都没有了，长按就顶替了它们的位置。咱们的做法很朴素，按下时启动一个只响一次的 `QTimer`，用户一松开或移出就把它停掉了，时间到了就弹出原来那个菜单。咱们把这一段写全：

```cpp
longPress_.setSingleShot(true);
longPress_.setInterval(600);
connect(&longPress_, &QTimer::timeout, this, [] {
    std::printf("long-press fired\n");
});
```

```cpp
void TouchWindow::mousePressEvent(QMouseEvent* event)
{
    longPress_.start();
    QWidget::mousePressEvent(event);
}

void TouchWindow::mouseReleaseEvent(QMouseEvent* event)
{
    longPress_.stop();
    QWidget::mouseReleaseEvent(event);
}
```

`stop()` 那一行就是咱们的安全网，咱们短按一下，定时器在超时之前就被停掉了，菜单就不会冒出来打扰这次的点击。600 毫秒的间隔是笔者取的一个常见量级，也算不上什么标准，您在触摸屏设备上试过手感再定，灵敏的界面可以更短，误触多的场景不妨更长。长按弹出的入口要和右键菜单指向同一组命令，命令本身不要分了叉，否则触摸用户和鼠标用户会慢慢住进两个不同的软件里。

咱们的验证同样分两段做。定时器的逻辑可以在 `offscreen` 下用构造好的鼠标事件验（和上一篇拖放的验证是同一套办法），长按是否顺手的判断留给真正的触摸屏设备。手边没有触摸屏的读者，也可以用鼠标按住不放来近似长按的动作，至少把菜单弹出和短按不弹的边界验掉。

## 参考与延伸

- [Apple Human Interface Guidelines · Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)：按钮的点击区域至少 44×44 pt 的要求。
- [Android Accessibility Help · Touch target size](https://support.google.com/accessibility/android/answer/7101858)：可交互元素至少 48×48 dp 的建议。
- [WCAG 2.2 · 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)：指针输入统一的 24×24 下限。
