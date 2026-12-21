---
title: "拖放 速查"
description: "拖放怎么接收、怎么发起、怎么带文件和自定义数据、怎么选复制还是移动，笔者按用法逐个讲。"
classes:
  - QDrag
  - QMimeData
  - QDropEvent
  - QDragEnterEvent
  - QDragMoveEvent
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 拖放 速查

拖放是两端配合的一套交互，发起端您建一个 `QDrag` 把 `QMimeData` 交给它，接收端您开 `setAcceptDrops(true)` 并重写两个事件函数。行为为什么会这样、哪一步会出事，笔者都放在手册页里了，本页您只看怎么写。

## 接收一个拖放：setAcceptDrops 加两个事件函数

您想让一个控件收拖进来的东西，构造函数里开了开关，再把进入和放下两个函数重写了：

```cpp
#include <QDragEnterEvent>
#include <QDropEvent>
#include <QMimeData>

setAcceptDrops(true);  // 构造函数里，不开这个后面两个函数不执行

void dragEnterEvent(QDragEnterEvent *event) override {
    if (event->mimeData()->hasText())
        event->acceptProposedAction();  // 想要的数据就接受
}
void dropEvent(QDropEvent *event) override {
    QString text = event->mimeData()->text();
    event->acceptProposedAction();
}
```

`setAcceptDrops(true)` 不开的话，光标显示的是禁止的圆圈，您的两个函数一次也不会进来。进入时不 accept 的话，用户松手算的是取消，`dropEvent` 您等不来。

## 发起一次拖拽：QDrag 加阈值判断

您想让自己画的控件也能拖出数据，按下时记了起点，移动超过了阈值，您就建一个 `QDrag` 来执行：

```cpp
#include <QDrag>
#include <QApplication>

void mousePressEvent(QMouseEvent *event) override {
    if (event->button() == Qt::LeftButton)
        m_dragStartPos = event->pos();
}
void mouseMoveEvent(QMouseEvent *event) override {
    if (!(event->buttons() & Qt::LeftButton))
        return;
    if ((event->pos() - m_dragStartPos).manhattanLength()
            < QApplication::startDragDistance())
        return;  // 位移不够，算点击不算拖
    QDrag *drag = new QDrag(this);
    QMimeData *mimeData = new QMimeData;
    mimeData->setText(m_text);
    drag->setMimeData(mimeData);  // 所有权归 QDrag，您不用管释放
    Qt::DropAction action = drag->exec(Qt::CopyAction | Qt::MoveAction);
}
```

阈值您用 `QApplication::startDragDistance()` 读系统的值，默认的是 10 个像素，写死的话它就不跟平台走了。`exec()` 要到用户放下或者取消了的时刻才返回，返回值是实际执行的动作。

## 拖拽时给个预览图：setPixmap 和 setHotSpot

您想让拖动时跟着光标走的不是默认的灰框，塞一张您准备好的 `QPixmap` 进去就行：

```cpp
drag->setPixmap(QPixmap(":/preview.png"));
drag->setHotSpot(QPoint(60, 20));  // 光标热点在图里的位置
```

`setHotSpot` 定的是光标对准图里的哪个点，您不设的话热点在左上角，图会盖在光标的底下。

## 收文件：hasUrls 加 toLocalFile

用户从文件管理器拖文件进来的时候，数据的格式是 `text/uri-list`，您用 URL 那一组函数去查去取：

```cpp
void dropEvent(QDropEvent *event) override {
    for (const QUrl &url : event->mimeData()->urls())
        if (url.isLocalFile())
            qDebug() << url.toLocalFile();  // 本地路径，直接可用
}
```

判断您要用 `hasUrls()`，可别拿 `hasText()` 来查它的真假，文件拖进来的时候它也是真。取路径您要走 `toLocalFile()`，它替您把 URL 解码成本地的路径。

## 携带自定义数据：setData 加 hasFormat

您想在拖放里带行号、ID 一类的字段，就用自定义的 MIME 格式装字节：

```cpp
mimeData->setData("application/x-myapp-task", encodedData);

if (event->mimeData()->hasFormat("application/x-myapp-task")) {
    QByteArray raw = event->mimeData()->data("application/x-myapp-task");
    event->acceptProposedAction();
}
```

类型名您用 `application/x-` 加应用名和数据名，两边写的是一致的字符串。再附带一句 `setText()` 的话，控件被拖到只认文本的目标时也有东西可落。

## 选复制还是移动：exec 的参数和 setDropAction

发起端您在 `exec()` 里声明支持的动作集合，接收端的动作呢，您在放下时替用户定夺：

```cpp
drag->exec(Qt::CopyAction | Qt::MoveAction);

void dropEvent(QDropEvent *event) override {
    event->setDropAction(Qt::CopyAction);  // 换成集合里的另一个动作
    event->accept();  // 改过动作之后用 accept()，不是 acceptProposedAction()
}
```

您不指定默认动作时，Qt 从支持集合里按移动、复制、链接的顺序挑。接收端改了动作之后要调 `accept()`，再调 `acceptProposedAction()` 会把动作盖回提议的那个。

## QMimeData 常用的几组函数

一组格式配一对判断和读取的函数，您照要收的数据来挑：

| 数据 | 判断 | 读取 |
| --- | --- | --- |
| 纯文本 | `hasText()` | `text()` |
| HTML | `hasHtml()` | `html()` |
| 文件列表 | `hasUrls()` | `urls()` |
| 图片 | `hasImage()` | `imageData()` |
| 自定义格式 | `hasFormat(mime)` | `data(mime)` |

存的时候呢，您用的写入函数是 `setText()`、`setHtml()`、`setUrls()` 和 `setData()`。

## 另见

- [手册：拖放](/beginner/02-qtgui/06-drag-drop)，事件进不来的条件、exec() 的等待行为和文件拖放里 hasText() 的陷阱。
- [文档：QDrag（Qt 6）](https://doc.qt.io/qt-6/qdrag.html)，[QMimeData](https://doc.qt.io/qt-6/qmimedata.html)。
