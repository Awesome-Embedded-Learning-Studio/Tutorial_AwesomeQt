---
title: "一个按钮也有自己的状态"
description: "一个按钮怎样记住可用、悬停、按下、选中这几个可以并存的位：按下再拖出为什么取消点击，禁用为什么不一定清掉选中，以及一份能照着填的状态推演。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 10 节
  variant: published
---

# 一个按钮也有自己的状态

上一篇[窗口里的文字为什么能一直留在那里](/gui/00-gui-bootstrap/09-repaint)说，按钮的样子是画出来的。可按钮不只是一块会变色的矩形。您按住它，把它拖到了按钮外，再拖了回来。或者把它设为了禁用，再重新启用了。同一个按钮在这几秒里记了好几样东西，画法也跟着变了。接下来的几段把它们列出来，再照着做一份能动手核对的推演。

## 按钮存下的四个位

Qt 的 QAbstractButton 文档把按钮的几种状态分开写。isDown() 问的是按钮有没有按下去，isChecked() 问的是有没有选中，isEnabled() 问的是能不能被用户按。文档还比较了 isDown() 和 isChecked()：点一个可切换的按钮，它会进入按下的状态，松开以后才进入选中的状态。您再点一次，又经过按下的状态，然后回到未选中的状态。

咱们给按钮记下四个位。可用说的是按钮现在允许不允许操作。悬停说的是指针在不在按钮的矩形里。按下说的是用户此刻是不是按着它。选中只对可勾选的按钮有意义，管的是开关锁住没有。

这里要分清的是 checkable 和 checked。checkable 是按钮的一项能力设置，您可以用 setCheckable() 在运行时开关它。checked 说的是按钮此刻有没有被勾上，这才是当下的状态。

您在 Qt 的样式选项里会看到：State_On 表示 checked，State_Selected 表示列表里被选中的项。两个词的英文都像选中，在 Qt 里的意思却不同。键盘焦点的状态由 State_HasFocus 表示，它是另外的一个状态位，四个状态位里没有它的位置。

## 按下和选中的差别

咱们把刚才的点击分成几步看。在默认不自动重复的普通鼠标路径上，按下发生在鼠标左键在按钮里按下去的那一刻，Qt 这时发出 pressed() 的信号。松开发生在左键抬起的时候。只有按下的动作从按钮里开始，松开的时候指针还在按钮的矩形里，按钮才会发出 clicked(bool) 的信号。

按下以后把指针拖到按钮外的话，按钮退出按下的状态，同时发出 released() 的信号。指针拖回按钮里的时候，它又进入按下的状态，并发出 pressed() 的信号。您在按钮外松开，clicked 的发出就被取消，这次点击的判定也是取消。Qt 的 QAbstractButton 文档说，被按下的按钮会把鼠标抓住，所以它还能收到外面的松开和移动。Raymond Chen 2006 年那篇讲动作为何要等松开的文章，说的也是同一个道理。

咱们看，选中和按下的状态可以分别存在。一个已经选中的开关按钮，再次按下的时候，选中的位还是 1，按下的位也变为 1。松开以后按下的位回到 0，选中的位翻成 0。文档里的说明是，在默认不自动重复的普通鼠标路径上，clicked 的发出要等按下、再从按钮里松开的那一刻。setDown()、setChecked() 或 toggle() 不会发出 clicked 的信号，因为它们只是直接改变状态的函数，没有经过一次用户点击的过程。Qt 的文档还列了别的入口：快捷键、click()、animateClick()，以及开启 autoRepeat 后按住按钮的时候，同样会发出 clicked 的信号。

QPushButton 的默认状态是不能勾选，您要调 setCheckable(true) 才会具备这个能力。QCheckBox、QRadioButton 本来就是可勾选的控件。不能勾选的按钮仍然有 checked 属性，只是它不会因为用户的点击而变为真。

## 四个位能叠在一起

咱们看，四个位的取值互不排斥，每个位的取值都可以单独是 0 或 1。一个可选中的按钮可以同时拥有多个状态：选中的、可用的、被悬停的，按着的时候还多一个按下的位。按钮被禁用的时候，按下的位必须回到 0。否则一个按不下去的按钮还显示着按下去的样子，就是一件很怪的事。选中的位却可以留着，一个禁用的复选框照样能保持勾上。

绘制的时候，由样式决定各个位的画法顺序。样式拿到的是位和状态：Qt 的 QStyle::StateFlag 里，State_Enabled 对应可用的位，State_MouseOver 对应悬停的位，State_Sunken 对应按下的位，State_On 对应选中的位。样式可以选择在禁用的时候忽略悬停的高亮，也可以让按下的样式盖住选中的底色。咱们记状态和画状态是两件事。

咱们还要在本文的状态模型里记一个内部记号：这次按压是不是从按钮自己这儿开始的，这个记号的名字叫 tracking。请注意它是本文普通 C++ 模型的命名。Qt 的按钮实现里，对应的字段叫 pressed。没有它的时候，按钮就不知道一次松开该不该算数了，也不知道拖回来的时候要不要重新按下。它处在四个状态位之外的地方，却是状态推演能跑起来的原因。

## 照着推演一遍

咱们照着一只可勾选、刚建好的按钮走一遍。它刚建好的时候可用、未选，指针在按钮的外面，鼠标键也停在没按下的状态。下表每一行都是走完那一步之后四个位的取值。表中的 1 表示该位为真，0 则是该位为假的标记。您可以拿一张纸遮住后面几列，自己填了再对照。

| 步骤 | 发生了什么 | 可用 | 悬停 | 按下 | 选中 |
|---|---|---|---|---|---|
| 0 | 刚建好 | 1 | 0 | 0 | 0 |
| 1 | 鼠标移进来 | 1 | 1 | 0 | 0 |
| 2 | 按下左键 | 1 | 1 | 1 | 0 |
| 3 | 按住不放，拖到按钮外 | 1 | 0 | 0 | 0 |
| 4 | 还按着，拖回按钮里 | 1 | 1 | 1 | 0 |
| 5 | 在按钮里松开 | 1 | 1 | 0 | 1 |
| 6 | 仍停在按钮上，按下左键 | 1 | 1 | 1 | 1 |
| 7 | 按住时设为禁用 | 0 | 1 | 0 | 1 |
| 8 | 禁用时按一下再松开 | 0 | 1 | 0 | 1 |
| 9 | 重新设为可用 | 1 | 1 | 0 | 1 |
| 10 | 再点一下 | 1 | 1 | 0 | 0 |
| 11 | 鼠标移出 | 1 | 0 | 0 | 0 |

咱们看表里有几处值得停一下的地方。第 3 步的那一行里，鼠标键还处于没有松开的状态，按下的位却掉到了 0，因为指针已经离开了按钮。第 6 步的那一行里，按钮已经在选中的状态下再次按下，选中的位和按下的位同时是 1。第 7 步的按住时禁用，按下的位被清掉，选中的位还留着 1，悬停的位也仍然是 1。第 8 步的禁用状态下按一下再松开，几个位的值都没有变。不少样式这时不画悬停的高亮，因为禁用样式盖过了它。

表里的四列只是四个布尔位的推演。真实控件的入口还有键盘、快捷键、自动重复、焦点。它们最终也要有对应的位，或者另外加上自己的位。咱们这篇不展开。

## 用 C++ 把表跑一遍

咱们把这段推演写成一个不装 Qt 的小程序，还能自己核对一张表的结果。下面这个 Button 只用了五个布尔字段，其中一个字段的名字是 tracking，其余四个就是表里的那四列。

```cpp
#include <iostream>

struct Button
{
    bool enabled = true;
    bool hovered = false;
    bool pressed = false;
    bool checked = false;
    bool tracking = false;

    void enter()
    {
        hovered = true;
        if (tracking && enabled)
            pressed = true;
    }

    void leave()
    {
        hovered = false;
        if (tracking)
            pressed = false;
    }

    void press()
    {
        if (enabled && hovered) {
            tracking = true;
            pressed = true;
        }
    }

    void release()
    {
        if (!enabled)
            return;
        if (tracking) {
            bool fire = hovered;
            tracking = false;
            pressed = false;
            if (fire)
                checked = !checked;
        }
    }

    void setEnabled(bool on)
    {
        enabled = on;
        if (!on) {
            tracking = false;
            pressed = false;
        }
    }
};

void show(const char* label, const Button& b)
{
    std::cout << label << ": 可用=" << b.enabled
              << " 悬停=" << b.hovered
              << " 按下=" << b.pressed
              << " 选中=" << b.checked << '\n';
}

int main()
{
    Button b;
    show("0 初始", b);
    b.enter(); show("1 移入", b);
    b.press(); show("2 按下", b);
    b.leave(); show("3 拖出", b);
    b.enter(); show("4 拖回", b);
    b.release(); show("5 松开", b);
    b.press(); show("6 再按下", b);
    b.setEnabled(false); show("7 按住时禁用", b);
    b.press(); b.release(); show("8 禁用时按一下", b);
    b.setEnabled(true); show("9 启用", b);
    b.press(); b.release(); show("10 再点", b);
    b.leave(); show("11 移出", b);
}
```

终端里打印的状态可以和上面的表逐行对上。可以改一改调用的顺序再跑，例如把第 7 步的禁用挪到第 5 步松开之后，看看哪些位的值会变。您也可以把勾选位从 1 改成 0，看看哪些行的值跟着变。

## 禁用的时候，选中还在

咱们回到第 7 步。按钮被禁用的时候，按下的位被清掉，选中的位还在。如果按钮正被按住的时候，禁用还会发出 released() 的信号。Qt 的 QAbstractButton 文档说，isEnabled() 管的是按钮能不能被用户按下。它的实现并没有把禁用和选中绑在一起。等它重新启用的时候，选中的位也不会自动翻面。

您如果把这个按钮当作按一下切换的开关，就去读 checked 的值。要看此刻是不是按着的状态，读 down 的值。要看能不能操作的属性，读 enabled 的值。把三者混成一个布尔的做法，就没法解释拖出取消、禁用复位这些现象的由来。

下一篇讲的是[为什么程序一忙起来就点不动了](/gui/00-gui-bootstrap/11-busy-window)。下面的内容会接着往下走：按钮把 clicked 交给处理函数以后，如果那段 C++ 跑了三秒，您会看到事件循环里的其他事情怎么样。

## 参考资料

- [Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6.9/qabstractbutton.html)：checkable、checked、down、enabled 的关系，pressed()、released()、clicked()、toggled() 的发出条件。核对的是 Qt 6.9 系列文档。
- [Qt 文档 · QStyle](https://doc.qt.io/qt-6.9/qstyle.html)：StateFlag 里的 State_Enabled、State_MouseOver、State_Sunken、State_On、State_HasFocus，是样式读取的状态位。
- Raymond Chen, [Why do user interface actions tend to occur on the release, not on the press?](https://devblogs.microsoft.com/oldnewthing/20061216-13/?p=28703)（The Old New Thing，2006 年 12 月 16 日）：按下以后拖出按钮会取消点击，以及按下就执行会让一次按压失去配对。它用 Win32 消息举例，不是 Qt 的实现。
