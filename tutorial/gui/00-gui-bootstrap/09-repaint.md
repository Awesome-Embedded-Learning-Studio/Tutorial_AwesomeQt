---
title: "窗口里的文字为什么能一直留在那里"
description: "窗口里的字为什么不靠程序不停重画也能留在屏幕上：合成器留着的离屏表面、窗口放大后的新区域，以及画板为什么得留下足以重画的数据。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 9 节
  variant: published
---

# 窗口里的文字为什么能一直留在那里

在画图里画上了一个圈，或者在能写字的窗口里敲一行字。另开了一个窗口把它盖住，等了几秒再移开，圈和字都留在了那里。这几秒的时间里，您既没有碰过程序也没有给它送过新数据。屏幕上的画面是谁留下的？把屏幕上的像素和程序里的数据分开看，答案就分成了几层。

## 窗口的像素不止一层

咱们看 Windows 这边。Vista 出来以后有了一个桌面窗口管理器 Desktop Window Manager，它的简称是 DWM。微软的文档说，开启桌面合成的时候，各个窗口的画面不再直接写到屏幕或主显示设备上。它们画的是显存里的离屏表面，所以 DWM 再把这些表面合成为桌面图像。

您若读微软 Learn 的《The Desktop Window Manager》，会看到更直白的说法：DWM 启用的时候，被另一个窗口挡住的窗口不需要重画自己。以前的老做法是各个窗口直接写同一块显存。拖动上层窗口的时候，下层的窗口就得赶紧补画。要是补画慢了，屏幕上留下的就是拖影。

您可能听过 Wayland 和 X11 这两套窗口系统。它们各有自己的合成器，负责把各个窗口的画面合到屏幕上。Wayland 的架构文档说，客户端把要显示的缓冲区交给合成器，合成器把缓冲区当作一张普通的图像来合成桌面。客户端需要告诉合成器哪些区域有了新内容。合成器手里留着每个窗口最近提交的内容，窗口被别的窗口盖住的时候，它还能用之前提交的内容再合成一遍。

所以，窗口重新露出的那一刻字还在，不能推出程序又画了一遍。在有合成器的系统里，您可能一次重绘都看不到。

笔者在 Qt 文档里看到，Qt Widgets 的窗口这一层还有一份 QBackingStore。Qt 文档说它保存了窗口内容的一个缓冲表示，可以只用 QPainter 更新其中的一块区域。这一层和系统的合成器又是两份不同的存储，程序可以把新像素画进自己的后备存储。等窗口系统拿到它的时候，屏幕上显示的就是它。

## 遮挡不一定带来重绘

您若读微软的《Performance Considerations and Best Practices》，会看到这一句：DWM 合成打开的时候，被遮住的应用程序不再接收 WM_PAINT 消息，而不再被要求重新渲染。每个窗口的内容已经在那里，合成屏幕图像的时候就拿来用。

这段话有它的适用范围：它说的是启用了 DWM 的 Windows 桌面。微软的兼容性说明[Desktop Window Manager is always on](https://learn.microsoft.com/en-us/windows/compatibility/desktop-window-manager-is-always-on)里写着：从 Windows 8 起，DWM 处于始终开启的状态，用户和应用都没有关掉它的办法。Vista 和 Windows 7 的系统上，桌面合成还有被关掉的可能。没有合成器的 X11 上，窗口被挡住后再露出的时候，服务器没有保留那些像素的义务。X 协议会在需要的时候发 Expose 事件，请您负责把露出的区域恢复。

所以更准确的说法是：咱们不能以为遮挡本身一定带来重绘。能不能不重画的问题，要看窗口系统有没有保留像素的安排。程序也不能把保留像素当成必须的事。

## 窗口变大，多出来的地方没有旧像素

说完了遮挡，再看窗口大小的变化。您把窗口从 300 像素拉宽到 420 像素。右边多出来的 120 像素宽里，没有程序上次画过的内容。工具包可能只请程序画新增的那一块，也可能请它做整个窗口的重画。不管请的是哪一种，程序要交出的就是像素。

您把窗口缩小时，被裁掉的区域不必立即补画。等窗口再被拉大的时候，那些位置的像素还在不在，取决于系统有没有保留它们的安排。Qt 的 QWidget::update() 文档说，update() 的活是安排一个绘制事件，等 Qt 回到主事件循环的时候再处理。paintEvent() 的调用不会立刻发生。连续调用 update() 好几次的情况，通常只会带来一次 paintEvent() 的调用。可见数据变了和屏幕重画不在同一个节拍上，请求是能合并的。

您还会在 Qt 的 QWidget 文档里读到一句：每个控件都在 paintEvent() 里完成自己的绘制，窗口因为外部变化或者程序请求需要重绘的时候就调用它。

您只要分清：这里说的重绘，是程序重新把像素画到某个表面的动作，和屏幕每秒刷新多少次是两件不同的事。没有动画的窗口完全可以很久不画。

## 画板应该留下笔画

现在把视线拉回了画板。您在画布上画了一条线，它的像素当然可以被合成器留着。可画板真正该保存的是能重画的数据。画过的笔画只是其中一种，位图也是可行的选择。

您可以把下面这个小模型当作存笔画、按需重新画这一半的一种写法，它的代码不涉及窗口系统：

```cpp
#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Stroke
{
    std::vector<std::pair<int, int>> points;
};

// 画板只记笔画，屏幕上的像素是每次重新算出来的结果
void render(const std::vector<Stroke>& strokes, int width, int height)
{
    std::vector<std::string> screen(height, std::string(width, '.'));
    for (const Stroke& stroke : strokes) {
        for (auto [x, y] : stroke.points)
            screen[y][x] = '#';
    }
    for (const std::string& row : screen)
        std::cout << row << '\n';
}

int main()
{
    std::vector<Stroke> strokes{{{{1, 1}, {2, 1}, {3, 1}}}};
    render(strokes, 5, 3);   // 屏幕丢了，再调一次 render，笔画还在
    std::cout << "--- 再画一遍 ---\n";
    render(strokes, 5, 3);
}
```

上面的 `render` 每次都从空白屏幕开始，把 `strokes` 里的点重新标成 `#`。您看到的两次打印内容一样，靠的是 `strokes` 里存着的笔画。屏幕数组只是临时拿出来用的画布，每次重算的结果都一样。

您从这个模型可以看到：画板不必把每一帧都留在内存里，但得留下足以重画的数据。不同的画板保存的东西不一样：有的把整张位图存在内存里，有的保存笔画，有的还留着撤销历史，每次只重画脏掉的部分。只要重绘时能拿出该画的内容，数据的存法可以不同。

鼠标事件往 strokes 里添了点，然后请求了一次重绘。paintEvent 到来的时候，清了背景，再把全部笔画画了一遍。窗口被遮住了又露出来、被拉大、最小化了再恢复，只要咱们还留着这些数据，画出来的内容就还在。

反过来说的话，如果只在鼠标松开的时候画一笔到屏幕上，却没有留下能重画的笔画，下一次真正的重绘一来，屏幕上那一块就会是空白的。不同的系统对保存像素的保证不一样。您用这类画法，在有的机器上看着正常，换一种窗口系统或者关掉合成器其实就会露馅。

在这个模型里您用画笔、橡皮、撤销，改的都是笔画数据，屏幕只是数据的输出。

## 什么时候会要求重绘

您看应用自己改内容的情形。比如标签的文字从 12 磅变成 16 磅，工具包会把相应的区域标成需要重画。等事件循环转回空闲的时候，再安排了一次 paintEvent。在 Windows 的窗口系统里，对应的东西是无效区域和 WM_PAINT 消息。Raymond Chen 在 2011 年的一篇 The Old New Thing 里写过，WM_PAINT 是按需生成的。Win32 里的 InvalidateRect，可以把窗口的一块区域标成无效。反复调用它的时候，WM_PAINT 到来的次数并不确定。消息队列忙着的时候，好几次失效就合成了一次绘制。

所以，数据、失效区域、重绘请求这三样东西的节奏，各有自己的时间和粒度。写 GUI 的时候，您只需要守住一条：任何时候收到了重绘请求，都能根据手上的数据把该有的画面画出来。省不省下这次重绘的问题，是系统自己的事。

您调试时会发现，paintEvent 的次数跟改文字的次数对不上。这是很正常的现象，重绘是合并过的。

## 参考资料

- 微软 Learn, [The Desktop Window Manager](https://learn.microsoft.com/en-us/windows/win32/learnwin32/the-desktop-window-manager)：DWM 用离屏表面合成桌面，被遮挡的窗口不需要重画自己。该页写的较早，提到 DWM 不保证开着。这一情况自 Windows 8 起有了变化。
- 微软 Learn, Desktop Window Manager is always on：Windows 8 起 DWM 始终开启，用户和应用都无法关闭。Windows Vista 和 7 上桌面合成还可能在部分场景关闭。
- 微软 Learn, [Performance Considerations and Best Practices](https://learn.microsoft.com/en-us/windows/win32/dwm/bestpractices-ovw)：DWM 合成打开时，被遮挡的应用程序不再收到 WM_PAINT，也不再被要求重新渲染。
- 微软 Learn, [WM_PAINT message](https://learn.microsoft.com/en-us/windows/win32/gdi/wm-paint)：WM_PAINT 的生成与分派，适用于 Win32 窗口。
- Raymond Chen, [Paint messages will come in as fast as you let them](https://devblogs.microsoft.com/oldnewthing/20111219-00/?p=8863)（The Old New Thing，2011 年 12 月 19 日）：WM_PAINT 按需生成、无效区域可以合并。谈的是 Win32 消息。
- [Wayland Architecture](https://wayland.freedesktop.org/docs/book/Architecture.html)：客户端交缓冲区、合成器用缓冲区合成桌面，以及客户端报告有更新的区域。
- [Xlib − C Language X Interface: Exposure Events](https://www.x.org/releases/X11R7.7/doc/libX11/libX11/libX11.html)：X 协议不保证保留被遮挡或重新配置的窗口内容，服务器用 Expose 事件指出需要恢复的区域。
- [Qt 文档 · QWidget](https://doc.qt.io/qt-6.9/qwidget.html)：`update()` 把绘制事件安排到事件循环之后，`paintEvent()` 承担控件的绘制。核对的是 Qt 6.9 系列文档。
- [Qt 文档 · QBackingStore](https://doc.qt.io/qt-6.9/qbackingstore.html)：保存窗口内容的一个缓冲表示，支持只更新其中一块区域。

下一篇[一个按钮也有自己的状态](/gui/00-gui-bootstrap/10-button-states)，咱们把镜头拉回一次点击：按钮在等松开的那段时间里，到底记下了什么。
