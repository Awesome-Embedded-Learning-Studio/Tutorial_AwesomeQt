---
title: "QTabWidget 速查"
description: "QTabWidget 怎么创建、怎么增删页面、怎么接切换信号、怎么摆页签和配外观，笔者按用法逐个讲。"
classes:
  - QTabWidget
  - QTabBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTabWidget 速查

QTabWidget 是把一组页面叠进同一块区域的多页容器，您点页签它就换页。笔者在本页按用法把它的 API 讲一遍，开头讲的是创建和增删，往后讲的是切换信号、页签外观和几个整体的开关。行为为什么会这样，笔者都放在了手册页里，本页您只看怎么用。

## 创建和页面的增删

创建的时候您把页面和页名一起传进去，页面就归 QTabWidget 摆放了，您不用管它的布局：

```cpp
#include <QTabWidget>

auto *tabs = new QTabWidget(this);
tabs->addTab(generalPage, "常规");
tabs->insertTab(0, networkPage, "网络");   // 插到最前面
int n = tabs->count();                     // 页面总数
int i = tabs->indexOf(generalPage);        // 页面对应的索引，找不到返回 -1
```

`addTab` 把页面追加到了末尾，`insertTab` 让您指定位置。删页要两步的，指针取出来了再删，`removeTab()` 只把页面从管理里摘走的，销毁是在您手里的：

```cpp
QWidget *page = tabs->widget(index);   // 要在 removeTab 以前取
tabs->removeTab(index);
page->deleteLater();
```

## 当前页和切换信号

`currentIndex()` 读的是当前页的索引，没有页了返回 -1，`currentWidget()` 读页面对应的指针。程序里切页您用 `setCurrentIndex()`，或者您拿指针用 `setCurrentWidget()`：

```cpp
connect(tabs, &QTabWidget::currentChanged, this, [this](int index) {
    if (index < 0) return;                 // 标签全删光时是 -1
    statusLabel->setText(tabs->tabText(index));
});
```

`currentChanged` 在用户点页签和程序切页的时候都发，参数是新的索引。用户点叉号走的是另一个信号，`tabCloseRequested(int index)`，删页的操作您在槽里自己做：

```cpp
connect(tabs, &QTabWidget::tabCloseRequested, this, [tabs](int index) {
    QWidget *page = tabs->widget(index);
    tabs->removeTab(index);
    delete page;
});
```

## 页签的位置和外形

`setTabPosition()` 把标签栏挪到上、下、左、右的四个方向，`setTabShape()` 是在圆角和三角之间挑的，您平时用的都是圆角：

```cpp
tabs->setTabPosition(QTabWidget::North);   // South、West、East 同理
tabs->setTabShape(QTabWidget::Rounded);
tabs->setElideMode(Qt::ElideRight);        // 页名超长时右侧出省略号
```

## 每个页签的开关

您要给某个页签换图标、配提示、改名字，或者把它禁用了、藏起来，都是按索引逐个设的：

```cpp
tabs->setTabIcon(0, QIcon::fromTheme("preferences-system"));
tabs->setTabToolTip(0, "常规设置：语言、启动选项");
tabs->setTabText(0, "常规设置");
tabs->setTabEnabled(1, false);   // 灰色，点不进去，页面还在
tabs->setTabVisible(1, false);   // 页签藏起来，页面留在管理里
```

禁用的页只是点不进去，整页的控件也被一并禁用了，您想暂时收起一个页面又不想删，用 `setTabVisible` 就够了。图标大小您用 `setIconSize()` 调，页名里的 `&` 记号会配出助记键，您写“常规(&G)”，Alt 加 G 就能切过去了。

## 几个整体开关

这几个开关您在创建时设一次就行，效果各是一句话的事：

```cpp
tabs->setTabsClosable(true);       // 每个页签出叉号，点叉号发 tabCloseRequested
tabs->setMovable(true);            // 页签可以拖拽换位
tabs->setDocumentMode(true);       // 去外框，页签恢复自然宽度
tabs->setTabBarAutoHide(true);     // 只剩一页时标签栏自己藏掉
tabs->setUsesScrollButtons(true);  // 页签挤不下时出滚动箭头
```

开了 `tabsClosable` 它只管出叉号和发信号，删页还是在您手里的。拖拽出来的次序只活在内存里，您想跨会话保住就得自己写进设置了。

## 另见

- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，removeTab 为什么不销毁页面、关闭按钮链路停在哪、拖拽重排怎么接。
- [手册：QTabBar](/beginner/03-qtwidgets/40-qtabbar)，独立标签栏的用法。
- [文档：QTabWidget（Qt 6）](https://doc.qt.io/qt-6/qtabwidget.html)，[QTabBar](https://doc.qt.io/qt-6/qtabbar.html)。
