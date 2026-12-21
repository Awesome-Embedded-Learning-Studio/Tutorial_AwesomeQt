---
title: "QTabBar 速查"
description: "QTabBar 怎么创建、怎么增删标签、怎么加关闭按钮和拖动排序、怎么和页面容器同步，笔者按用法逐个讲。"
classes:
  - QTabBar
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QTabBar 速查

QTabBar 管的只有标签条，内容区域归您自己摆。本页按用法把它的 API 走一遍，您从场景进门，看完代码就知道一句顶什么用。这些用法背后的行为和机制，笔者放在了手册页里，咱们手头的卡只管怎么写。

## 创建，加上最常配的两个信号

您创建一个栏，加上您要的几个标签，接上切换的信号，三步就齐了：

```cpp
#include <QTabBar>

auto *bar = new QTabBar;
int i = bar->addTab("README.md");   // 返回新标签的索引
bar->insertTab(0, "置顶文档");
connect(bar, &QTabBar::currentChanged, this, &DocWindow::switchDoc);
```

`addTab` 把标签加到栏的末尾，`insertTab` 插到您指的位置，两个都返回新标签的索引。`currentChanged` 在选中的标签变化时发出，参数是新的索引，您在这里切自己的内容区域。

## 可关闭的标签：setTabsClosable

您想让每个标签带一个关闭按钮，设的是 `setTabsClosable`，接的是 `tabCloseRequested`：

```cpp
bar->setTabsClosable(true);
connect(bar, &QTabBar::tabCloseRequested, this, [bar, this](int index) {
    bar->removeTab(index);
});
```

关闭按钮点了只发 `tabCloseRequested(int index)`，标签自己不会消失的，删除要您在槽里调 `removeTab`。栏里没有任何页面控件的，删标签不用 delete 什么东西，配着 QStackedWidget 用的话，页面要您在同一个槽里同步移除。

## 可拖动的标签：setMovable

标签支持拖动重排的开关是 `setMovable(true)`，您连着信号一起接好：

```cpp
bar->setMovable(true);
connect(bar, &QTabBar::tabMoved, this, [this](int from, int to) {
    QWidget *page = m_stack->widget(from);
    m_stack->removeWidget(page);
    m_stack->insertWidget(to, page);
});
```

用户拖动换位的时候 `tabMoved(int from, int to)` 发出来了，您照它把页面容器里的控件搬到同一位置，标签和页面的顺序就对上了。这个属性默认是假的，您不设置，标签就不动了。

## 和页面容器同步增删

标签和页面的索引要您自己对齐，封装一个统一的函数来管增删，是您最省心的做法：

```cpp
void addDocument(QTabBar *bar, QStackedWidget *stack, const QString &name) {
    int index = bar->addTab(name);
    stack->insertWidget(index, new QTextEdit);
}
```

您按相同的顺序添加，索引就自然对齐了，`bar->currentIndex()` 就是页面的索引。删除走 `removeTab` 加 `removeWidget` 的一对，删的时候谁也离不开另一个，您成对调用就是了。

## 删掉当前标签后谁上位：setSelectionBehaviorOnRemove

您关掉的正好是当前标签的时候，决定接替者的属性是 `selectionBehaviorOnRemove`：

```cpp
bar->setSelectionBehaviorOnRemove(QTabBar::SelectPreviousTab);
// 可选：SelectRightTab（默认，原位不动）、SelectLeftTab、SelectPreviousTab
```

咱们常用的默认档 `SelectRightTab` 是保位，选中的索引不动，站进去的是前移补位后的邻居。`SelectPreviousTab` 回到的是当前标签上次在位以前的那个。

## 外观和尺寸的几个开关

`setDrawBase(false)` 关掉的是标签下面画的基线，标签条嵌进工具栏的时候，您的界面就干净些。`setExpanding(false)` 让标签收回自己的建议尺寸，也就不再摊满整行了，单用栏的时候默认是摊开的。`setUsesScrollButtons(false)` 关掉两侧的滚动按钮，标签多出一栏时改成了裁切，长标题靠您设置的 `setElideMode(Qt::ElideRight)` 压成省略号：

```cpp
bar->setDrawBase(false);
bar->setExpanding(false);
bar->setElideMode(Qt::ElideRight);
```

`setTabButton(index, QTabBar::LeftSide, widget)` 允许您在标签的左侧挂自定义的控件，放状态图标、进度条都行的，关闭侧就让给内置的按钮。

## 另见

- [手册：QTabBar](/beginner/03-qtwidgets/40-qtabbar)，删掉当前标签谁接替、拖拽跟手的截图、空栏时信号带 -1。
- [手册：QTabWidget](/beginner/03-qtwidgets/39-qtabwidget)，标签条和页面打包在一起的容器。
- [文档：QTabBar（Qt 6）](https://doc.qt.io/qt-6/qtabbar.html)。
