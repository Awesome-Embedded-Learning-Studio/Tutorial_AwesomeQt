---
title: "拖放：接收拖入、发起拖拽和携带的数据"
description: "不开 setAcceptDrops 事件为什么进不来，dragEnterEvent 不接受松手会怎样，exec() 要等到什么时候才返回，文件拖进来时 hasText() 为什么也是真。行为对照 Qt 6.9.1 源码。"
classes:
  - QDrag
  - QMimeData
  - QDropEvent
  - QDragEnterEvent
  - QDragMoveEvent
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 拖放：接收拖入、发起拖拽和携带的数据

拖放的交互是两端配合的，接收端您开 `setAcceptDrops(true)` 并重写拖放的事件函数，发起端您在鼠标事件里建一个 `QDrag`，把要带的数据装进 `QMimeData` 里。剪贴板用的容器也是它，咱们在教材的《复制一段带格式的文字，粘贴时保留哪些内容》里见过它的另一条路。

接收端的骨架您分三步搭，开了开关，进来时表了态，放下时把数据取了出来：

```cpp
#include <QDragEnterEvent>
#include <QDropEvent>
#include <QMimeData>

class DropWidget : public QWidget {
    Q_OBJECT
public:
    explicit DropWidget(QWidget *parent = nullptr) : QWidget(parent) {
        setAcceptDrops(true);  // 不开这个，后面两个函数不会被执行
    }
protected:
    void dragEnterEvent(QDragEnterEvent *event) override {
        if (event->mimeData()->hasText())
            event->acceptProposedAction();
    }
    void dropEvent(QDropEvent *event) override {
        qDebug() << event->mimeData()->text();
        event->acceptProposedAction();
    }
};
```

## 不开 acceptDrops，事件函数一次也不会进来

您把 `dragEnterEvent` 和 `dropEvent` 都重写好了，可拖过来的东西悬在您的控件上，光标偏偏是禁止的圆圈，两个函数里打的断点一个也不进。原因是事件在半路就被拦了的：Qt 拿到拖动的位置之后，用 `findDnDTarget()` 从光标下的控件出发往父链上找，要找 `acceptDrops()` 为真的控件，一路找到顶层还没有的话，结果就是空（`qwidgetwindow.cpp:939–947`），拖入的事件被标成了 ignore，您的函数根本不会被调到。事件真正派发到 `dragEnterEvent()` 这些虚函数的地方在 `qwidget.cpp:9193–9207`，而 QWidget 给出的默认实现是空的（`qwidget.cpp:10067–10069`），所以光开开关不重写函数，或者重写了函数不开开关，少了哪一样都不行，两头都得您自己接手。

还有一点您要知道，`setAcceptDrops()` 设的是 `WA_AcceptDrops` 属性，它让 Qt 把拖放的事件送给您，而拖动能不能真的放下，还得看平台给了支持没有，没有窗口系统的环境里行为是不一样的。

## dragEnterEvent 不接受，松手就变成取消

`acceptProposedAction()` 做的是把动作设回提议的动作并标记接受（`qevent.h:730`），您只对想要的数据调它，不想要的数据您什么都不调，Qt 给用户看的便是禁止的光标。这背后有条硬性的检查：拖动移动的每一步，Qt 都把目标接不接受的结果记进 `canDrop` 里（`qsimpledrag.cpp:404`），等用户松开鼠标的时候，`canDrop` 为真才走放下的流程，为假就进了取消的分支，松手等于把整场拖动取消了（`qsimpledrag.cpp:127–139`）。所以 `dragEnterEvent` 里漏掉 accept 的后果是链条整个断了的，`dropEvent` 您一次也等不来了，损失比您少收一份数据要大。

放下的时刻还有个环节您要知道，放下的事件要找窗口记着的那个目标控件，找不到的话，您会看到一条警告，事件也被它 ignore 掉了（`qwidgetwindow.cpp:1034–1040`）。目标控件是拖入时记下的（`qwidgetwindow.cpp:970`），拖动的过程里目标换了控件，Qt 还会替您给旧控件补发一个 `dragLeaveEvent`（`qwidgetwindow.cpp:985–1008`），悬停时的高亮您靠它来擦掉就行。

## exec() 要等拖放结束才返回，界面却没死

发起端的写法您在 `mouseMoveEvent` 里建 `QDrag`，给它喂上要带的数据，然后您调 `drag->exec()`。您调了它，它要到用户放下或者取消的时刻才返回，期间跑的是一个局部的嵌套事件循环（`qsimpledrag.cpp:175–177`），返回值告诉您实际执行的动作是哪个。嵌套循环里事件照常分发的，所以 Linux 和 macOS 上拖动的全过程里，您的定时器、动画和信号照走不误，Qt 的注释把这一点写得明白（`qdrag.cpp:219–224`），Windows 上则是靠频繁地处理事件来保住界面的响应。您说的“阻塞”，指的是这一行代码停着不走，界面其实并没有冻结，拖动结束之后要做的事写成 `exec()` 的下一行就好。

有两处细节帮您省掉调试的时间。一处是 `exec()` 之前忘了给 `QDrag` 喂数据，您会收到一条警告，返回的是取消（`qdrag.cpp:228–230`）。另一处是 `setMimeData()` 之后 `QMimeData` 的所有权归了 `QDrag`，旧的数据会被它删掉（`qdrag.cpp:101–110`），析构的时候再删一次（`qdrag.cpp:94`），所以 new 出来的您不用管释放，拿栈上的对象喂进去反而会双重释放。

您不指定默认动作的时候，Qt 从支持的动作里替您挑，挑的顺序是移动、复制、链接（`qdrag.cpp:233–242`），用户不按修饰键时提议的就是头一个命中的那个。

## 拖拽阈值 startDragDistance 默认是 10 个像素

咱们怎么判断用户是想点一下还是想拖呢，通行的做法是您在 `mousePressEvent` 里记下起点，到了 `mouseMoveEvent` 里拿位移和 `QApplication::startDragDistance()` 比，超过阈值了才发起拖拽。这个值的默认是 10 个像素（`qplatformtheme.cpp:564–565`），拿的时候走的是风格提示的查询（`qapplication.cpp:2533–2535`），也就是说它是随平台走的数，您在代码里读它就好，写死的话它就不跟平台走了。阈值判断您用 `QPoint::manhattanLength()` 来算，按住不动多久才算拖的时机，您用 `startDragTime()` 来定，两个都是系统给的，您自己定一个数反而和系统的手感对不上。

## 拖文件进来时 hasText() 也是真

用户从文件管理器拖文件进来的时候，数据的格式是 `text/uri-list`，您要用 `hasUrls()` 和 `urls()` 去查去取。麻烦的是 `hasText()` 对它也返回真，因为 `text/plain`、UTF-8 文本和 URL 列表三者里有一个它就认了（`qmimedata.cpp:412–414`）。您要是拿 `hasText()` 当放行的条件，文件拖进来它照样放行了，取出来的东西还不是您想要的路径。`text()` 在没有文本数据的时候会退而求其次，把 URL 列表翻成字符串给您（`qmimedata.cpp:108–121`），多个文件的话就拼成一串，每个是 `file:///` 开头的 URL 形式，拿它当路径去 `QFile::open()` 多半是开不了的。

所以文件拖放您照这样写，判断您用 `hasUrls()`，取路径您用 `toLocalFile()`，它替您把 URL 解码成本地的路径：

```cpp
void dropEvent(QDropEvent *event) override {
    const QMimeData *mime = event->mimeData();
    if (!mime->hasUrls())
        return;
    for (const QUrl &url : mime->urls())
        if (url.isLocalFile())
            qDebug() << url.toLocalFile();  // 本地路径，直接可用
    event->acceptProposedAction();
}
```

## 结构化数据走自定义 MIME 类型

拖一行列表想把行号、ID 之类的字段一起带过去，纯文本是不够用的，您用 `setData()` 塞一份自定义格式的字节，接收端您用 `hasFormat()` 查、用 `data()` 取。类型名照惯例用 `application/x-` 加上您的应用名和数据名，比方说您写了 `application/x-myapp-task`，为的是和标准的格式区分开。配套的工程里两边约定的是 `application/x-custom-item`，字节的写入读出用的是 `QDataStream`：

```cpp
// 发起端
QMimeData *mimeData = new QMimeData;
QDataStream stream(&encodedData, QIODevice::WriteOnly);
stream << item->text() << row(item);
mimeData->setData("application/x-custom-item", encodedData);
mimeData->setText(item->text());  // 附带纯文本，让别的接收端也认

// 接收端
if (event->mimeData()->hasFormat("application/x-custom-item")) {
    QByteArray raw = event->mimeData()->data("application/x-custom-item");
    QDataStream in(&raw, QIODevice::ReadOnly);
    QString text; int row = 0;
    in >> text >> row;
    event->acceptProposedAction();
}
```

您附带一份 `setText()` 是个好习惯，数据被拖进文本框这类只认文本的目标时，落到的是可读的文字，而不是一个禁止的光标。

## 要改动作，setDropAction 之后还要 accept()

拖放的动作有复制、移动、链接三种，发起端您用 `exec(Qt::CopyAction | Qt::MoveAction)` 声明支持的动作集合，接收端拿 `proposedAction()` 读提议的那个。您想换一个动作执行，就调 `event->setDropAction()` 把它改成集合里的某一个，再调了 `accept()`，顺序 Qt 在文档里交代过：改了动作之后要用 `accept()` 收尾，`acceptProposedAction()` 会把您改掉的动作又盖回提议的那个（`qevent.cpp:3063–3068`）。改动作是有个前提的，`proposedAction()` 是发起端从支持集合里挑出来的，您改成的动作也得落在 `possibleActions()` 的集合里，不在的话按复制处理（`qevent.cpp:3060–3063`）。

## 跑一跑配套的工程

入门示例是一个左右的分栏，左边您看到写着 “Drag me!” 的拖拽源，右边就是您要拖过去的接收目标。您把左边的文字按住往右边拖，拖着的预览图跟着光标走，进了右栏，底色换成浅绿的、边框变粗，移出了右栏就恢复原样。松手之后右栏的中央出现接收的文字，底部的计数也跟着加了一。您把一个文件从文件管理器拖进右栏，右栏按文件名列出收到的文件。终端里 `[DragSource]` 和 `[DropTarget]` 开头的日志，记录的是两端各自收到了什么。

```bash
cmake -S src/examples/beginner/02-qtgui/06-drag-drop-beginner -B build/06-drag-drop-beginner
cmake --build build/06-drag-drop-beginner
./build/06-drag-drop-beginner/06-drag-drop-beginner
```

进阶示例是两个列表对着摆的，左边一列可拖出的项目，右边提示您的“将左侧项目拖放到此处”。您把左边的条目拖到右边放下，右边追加一行 `[来源行 2] 可拖拽项目 3` 这样的文字，行号是它在左边的位置。光标停在右边的时候显示的是可放下的形状，因为两边认的是同一个自定义格式，您拖到别的程序上时，对方的接收端认的是附带的纯文本。

```bash
cmake -S src/examples/advanced/02-qtgui/06-drag-drop-advanced -B build/06-drag-drop-advanced
cmake --build build/06-drag-drop-advanced
./build/06-drag-drop-advanced/06-drag-drop-advanced
```

## 另见

- [速查：拖放](/cheatsheet/02-qtgui/06-drag-drop)，接收、发起、自定义 MIME 和动作选择的速查卡。
- [手册：QWidget 基类](/beginner/03-qtwidgets/11-qwidget-base)，`setAcceptDrops` 挂在哪个类上。
- [手册：QListWidget](/beginner/03-qtwidgets/46-qlistwidget)，列表自带的拖放模式和它的开关。
- [教程：拖动文件到窗口：QDrag、QMimeData 与复制或移动的提示](/gui/07-input-and-accessibility/09-drag-and-drop-files)，接收一串文件并区分复制与移动的完整过程。
- [教程：复制一段带格式的文字，粘贴时保留哪些内容](/gui/10-text-editing-and-search/07-copy-paste-formats)，`QMimeData` 在剪贴板一侧的用法。
- [文档：QDrag（Qt 6）](https://doc.qt.io/qt-6/qdrag.html)，[QMimeData](https://doc.qt.io/qt-6/qmimedata.html)，[QDropEvent](https://doc.qt.io/qt-6/qdropevent.html)，[Drag and Drop 概述](https://doc.qt.io/qt-6/dnd.html)。
