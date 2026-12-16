---
title: "拖动文件到窗口：QDrag、QMimeData 与复制或移动的提示"
description: "咱们接收一串拖进来的文件，分清复制和移动两种动作，再用构造好的事件验证处理的逻辑。"
current_status:
  title: 示例有试跑记录
  detail: 第 7 章 · 第 9 节 · Qt 6.12.0
  variant: verified
---

# 拖动文件到窗口：QDrag、QMimeData 与复制或移动的提示

相册的窗口该会收文件了，用户从文件管理器拖几张照片进来的时候，程序得知道用户拖来的是什么文件，也得弄清楚用户的意图是复制还是移动，还得知道拖放的过程里指针该显示什么样的提示。咱们现在就把收文件的完整链条从头走一遍，发起的事归 `QDrag` 管，装数据的事归 `QMimeData` 管，收数据的事归接收端的两个事件函数管。您已经会重写鼠标的事件了（见[按下后移出按钮，用户还有没有机会放弃操作](/gui/07-input-and-accessibility/06-press-drag-out-release)的那一篇），本篇的两个事件函数就是同一套写法。您读完之后，您的窗口能收下一串文件了，并且能对复制和移动给出不同的反应。

## 接收端：两个事件函数和一个总开关

窗口想收拖放的话，咱们要做的第一件事就是打开 `setAcceptDrops(true)` 这样的总开关，默认它是关着的，这一步要是漏掉了，拖放的事件根本不会送进您的函数。笔者在 Qt 6.12.0 上实测过：开关没开的时候，手工构造的拖入事件送到了窗口，`isAccepted()` 读出来的却始终是 0。打开了开关再试，事件就进了处理函数。这不是什么玄学，Qt 6.9.1 的源码里 `QApplication` 分发拖入事件时会沿着父链找 `acceptDrops()` 为真的控件，找不到就不派发了（`src/widgets/kernel/qapplication.cpp`）。

开关打开了，接收的活就分成了两个函数。`dragEnterEvent()` 在拖动刚进窗口时被咱们接到，事件带着数据的清单进来，咱们在这里检查类型并表态。`dropEvent()` 在用户松手的时候才来，真正的接收在这里做。咱们把相册窗口收文件的部分写出来：

验证程序里的打印比收文件的版本啰嗦一些，为的是把候选的动作和实际的动作分开看。`name()` 是咱们加的一个小辅助，它把动作枚举翻成 `Copy`、`Move` 这样的字样，好让咱们读懂打印。两个事件函数和主函数里的验证步骤咱们摘出来：

```cpp
void DropWindow::dragEnterEvent(QDragEnterEvent* event)
{
    std::printf("enter handler: proposed=%s\n", name(event->proposedAction()));
    if (event->mimeData()->hasUrls())
        event->acceptProposedAction();
}

void DropWindow::dropEvent(QDropEvent* event)
{
    std::printf("drop handler: proposed=%s dropAction=%s urls=%d\n",
                name(event->proposedAction()), name(event->dropAction()),
                static_cast<int>(event->mimeData()->urls().size()));
    event->acceptProposedAction();
}
```

把它们装进咱们前面交代过的验证程序，按咱们排好的次序送进窗口，输出就是下面这样的：

`mimeData()` 递上来的是一块 `QMimeData`，里面按类型装好了数据。文件拖放的约定类型是 URL，`hasUrls()` 和 `urls()` 一问一答就把文件的路径拿到了。咱们在入口检查这里只放行带 URL 的拖动，其余的不表态，事件自然就被忽略了，指针也会把拒收的样子告诉用户。

## 复制还是移动，是谁在决定

一个拖动可以带上多种候选的动作，复制、移动或链接都在候选的清单里。拖的来源用 `exec()` 发起时声明自己支持哪些（`QDrag::exec()` 的第一个参数），拖放的结果返回实际发生的那个动作。接收端拿到的候选在 `proposedAction()` 里，那是来源建议的首选动作。您按住了修饰键就可以改变它，比如在多数的平台上按 Ctrl 倾向复制、按 Shift 倾向移动，具体的以平台为准。

接收端的表态分两步。`acceptProposedAction()` 表示照来源的建议办，同时把事件标成了已接受。要是您想改主意，`setDropAction()` 可以从候选里另挑一个合适的，再调用 `accept()` 就把它定下来了。最后实际生效的是 `dropAction()`，咱们读它来分派，复制的话就拷文件，移动的话就搬走文件了，然后咱们再请来源把原件删掉。最伤人的是收下了动作却按自己的理解办，用户眼睁睁看着文件被搬走了。

拖放过程中的提示咱们也能给。来源端可以用 `QDrag::setDragCursor()` 为每种动作配不同的光标图案，用户在半路上就知道这一拖是复制还是移动了。接收端能做的提示是表态本身，接受了动作，指针就呈现接受的样子，忽略了就呈现拒绝的样子。

## 拖放触发不了的时候怎么验证

拖放要真的拖才触发，本机用 `offscreen` 平台跑程序是拖不动的，这一点咱们不装。咱们的验证分两段做。

第一段咱们能自己做完：手工构造 `QDragEnterEvent` 和 `QDropEvent`，用 `QApplication::sendEvent()` 直接送进咱们的窗口，把处理函数的逻辑验掉。构造事件时把候选的动作和数据一起递进去，还可以造一份只有文字没有 URL 的数据，专门试试咱们的入口检查拦不拦。笔者在 Qt 6.12.0（Linux，offscreen）上跑出来的输出是这样的：

```text
enter handler: proposed=Copy
enter accepted=1
drop event constructed: proposed=Copy
drop handler: proposed=Copy dropAction=Copy urls=1
enter handler: proposed=Copy
text enter accepted=0
```

六行各管一件事：头一行是入口检查在报它读到的候选动作，第二行说明表态之后事件就被接受了，第三行是构造阶段在报来源的建议，第四行说明松手处理拿到一个文件并且实际的动作就是复制，第五行是只有文字的数据也走了同一个入口检查，第六行说明它被拦下了。第二段留给您的桌面，您在真实的窗口里从文件管理器拖一张图片进来，看接收和指针的提示。您再按住修饰键拖一次，对照 `dropAction()` 打印出来的值，看看平台把哪个修饰键分给了移动。这一段的验证只有人手能做，代码替不了。按住修饰键的对照做完，您的窗口就同时认识复制和移动了，接收端的两个事件函数从此不用再改。指针的故事还没讲完，触摸屏上的手指接的是另一套规则，下一篇的[触摸屏上没有悬停：扩大命中区域，给长按保留替代入口](/gui/07-input-and-accessibility/10-touch-without-hover)接着讲了下去。

`exec()`、`setDragCursor()` 与默认动作的说明在 [`QDrag` 的文档](https://doc.qt.io/qt-6/qdrag.html)里，按类型取数据的约定在 [`QMimeData` 的文档](https://doc.qt.io/qt-6/qmimedata.html)里，收文件的细节咱们用到哪条就在正文里指到哪条。
