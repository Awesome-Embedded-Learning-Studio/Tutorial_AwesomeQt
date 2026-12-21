---
title: "QPrintPreviewDialog 速查"
description: "QPrintPreviewDialog 怎么创建、怎么连绘制槽、怎么配页面设置、怎么往预览工具栏上加自己的按钮，笔者按用法逐个讲。"
classes:
  - QPrintPreviewDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QPrintPreviewDialog 速查

QPrintPreviewDialog 是打印前给用户看效果的预览对话框，您连上一个绘制槽，翻页和缩放它都替您做好。笔者在本页按用法把它的写法过一遍，预览的生成时机和点打印之后的行为放在手册页里，本页您只看怎么写。

## 创建，连上 paintRequested 就能用

创建的时候您把一只 QPrinter 和父对象传进去，再把您的绘制槽连到了 `paintRequested(QPrinter*)` 上，对话框就齐活了：

```cpp
#include <QPrintPreviewDialog>
#include <QPrinter>

QPrinter printer;
printer.setPageSize(QPageSize(QPageSize::A4));

QPrintPreviewDialog dialog(&printer, this);
connect(&dialog, &QPrintPreviewDialog::paintRequested,
        this, &MainWindow::paintDocument);
dialog.exec();
```

`paintRequested` 带来的就是您交给它的 QPrinter，您在槽里拿 QPainter 往上面画，`newPage()` 您每调一次就算了一页。槽函数会在预览生成和实际打印的时候各被调到，所以里面只写纯绘制的代码，副作用咱们就不带进去了。

## 构造传不传 QPrinter，两种选择

您传了自己的 QPrinter，纸张尺寸和边距就归您控制，用完了也归您释放。您不传的话，对话框自己造一只默认的 QPrinter，析构的时候它自己收走：

```cpp
// 传：参数归您管
QPrintPreviewDialog dialog(&printer, this);

// 不传：对话框用自己的默认打印机
QPrintPreviewDialog dialog(this);
```

要预览跟着页面设置走的话，您传一只配好纸张和方向的 QPrinter 是稳妥的写法。

## 页面设置交给 QPageSetupDialog

纸张、方向和边距的修改走 QPageSetupDialog，它把用户的改动直接写进了您传给它的 QPrinter，对话框自己没有可读的属性：

```cpp
QPageSetupDialog pageSetup(&printer, this);
if (pageSetup.exec() == QDialog::Accepted) {
    // printer 的页面布局已经改好了
}
```

预览工具栏自带的 Page setup 按钮弹出的就是它，没有打印机的机器上那个按钮是禁用的，您在代码里自己弹一个就不受这个限制。

## 往预览工具栏上加自己的按钮

对话框内部的工具栏能用 `findChild<QToolBar*>()` 找出来，您在上面 `addAction` 就加上了自己的按钮，加了记得判空：

```cpp
QToolBar *toolBar = dialog.findChild<QToolBar*>();
if (toolBar) {
    auto *act = toolBar->addAction("Add Watermark");
    act->setCheckable(true);
    connect(act, &QAction::toggled, this,
            [this](bool on) { m_watermark = on; });
}
```

按钮改了外部状态，预览还是不会动的，您想让改动马上见效，就接着调下面的刷新。

## 手动刷新预览：updatePreview

`updatePreview()` 是公开的槽，您调它就重发一回 `paintRequested`，预览也跟着从头生成一遍了：

```cpp
dialog.findChild<QPrintPreviewWidget*>()->updatePreview();
```

外部状态变了、页面参数改了，您想让预览跟上，调它就够了。

## 另见

- [手册：QPrintPreviewDialog](/beginner/03-qtwidgets/74-qprintpreviewdialog)，预览的生成时机、点打印之后的行为和工具栏的实现出处。
- [手册：QPrinter](/beginner/03-qtwidgets/72-qprinter)，纸张、方向和边距怎么设。
- [文档：QPrintPreviewDialog（Qt 6）](https://doc.qt.io/qt-6/qprintpreviewdialog.html)，[QPrintPreviewWidget](https://doc.qt.io/qt-6/qprintpreviewwidget.html)。
