---
title: "QStackedWidget 速查"
description: "QStackedWidget 怎么创建、怎么切页、怎么配导航控件、怎么增删页面和响应切换，笔者按用法逐个讲。"
classes:
  - QStackedWidget
  - QStackedLayout
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QStackedWidget 速查

QStackedWidget 是不带导航的多页容器，同一时刻只显示其中的一页。笔者在本页按用法把它的 API 讲一遍，表现为什么会这样、切换的内部走了哪几步，都写在手册页里了，本页您只看怎么用。

## 创建，加页与查询

创建的时候您把父对象一起传进去，页面用 `addWidget` 依次地装进去，索引就从 0 开始排了：

```cpp
#include <QStackedWidget>

auto *stack = new QStackedWidget(this);
int i = stack->addWidget(page1);            // 返回分到的索引
stack->insertWidget(0, coverPage);          // 插到指定位置
int n = stack->count();                     // 页面总数
QWidget *w = stack->widget(1);              // 按索引取页面
int idx = stack->indexOf(page1);            // 查页面在不在，不在是 -1
```

越界的插入位置按追加算。`widget()` 给了越界的索引返回的是空指针，您取回来用以前看一眼就行。

## 切换页面：setCurrentIndex 和 setCurrentWidget

切换的入口有两个，您按索引就用 `setCurrentIndex()`，按指针对就用的是 `setCurrentWidget()`：

```cpp
stack->setCurrentIndex(1);
stack->setCurrentWidget(page2);
```

`setCurrentWidget()` 给了不在堆叠里的指针，它是发一条警告然后返回的，您核对一下指针是不是 `addWidget` 装进去的那个。当前页的查询用 `currentIndex()` 和 `currentWidget()`，堆叠空着的时候前者是 -1。

## 配一个导航控件

您把 QComboBox 和 QListWidget 的索引信号直接连到 `setCurrentIndex`，一行就接通了：

```cpp
connect(combo, &QComboBox::currentIndexChanged,
        stack, &QStackedWidget::setCurrentIndex);
connect(list, &QListWidget::currentRowChanged,
        stack, &QStackedWidget::setCurrentIndex);
```

两边索引都是从 0 起步的，天生就对了齐，您不用写转换。您让两个导航控件控制同一个堆叠的时候，切换另一个控件的那一步包在 `blockSignals(true)` 里，循环触发就断掉了。

## 删除页面：removeWidget 和 widgetRemoved

笔者拿 `removeWidget()` 把页面从堆叠里摘出来，页面本身是不会被删掉的：

```cpp
connect(stack, &QStackedWidget::widgetRemoved, this,
        [this](int index) { m_pageNames.remove(index); });

QWidget *page = stack->currentWidget();
stack->removeWidget(page);
delete page;                  // 不要了就自己删
```

页面被摘出来了之后，父对象还是原来的堆叠控件，您想复用就补一句 `setParent(nullptr)`。`widgetRemoved` 带的是删除前的索引，您维护索引映射的代码连在它上面就行。

## 响应切换：currentChanged

页面换人的时候就发出了 `currentChanged`，带的是新索引，您把刷新数据、更新标题的逻辑都连在它上面：

```cpp
connect(stack, &QStackedWidget::currentChanged, this,
        [this](int index) {
            setWindowTitle(QString("设置 — %1").arg(m_pageNames.value(index)));
        });
```

索引没有变化时它是不发的，您重复调 `setCurrentIndex(0)` 帮不了自己的刷新逻辑，该刷新的动作得您自己调一次。删空堆叠的时候它带 -1 来，您的槽里判一下。

## 用法速览

| 用法 | API | 效果 |
| --- | --- | --- |
| 加页 | `addWidget(w)` | 追加到末尾，返回索引 |
| 插页 | `insertWidget(i, w)` | 越界按追加算 |
| 切页 | `setCurrentIndex(i)` / `setCurrentWidget(w)` | 换当前显示的页 |
| 查询 | `count()` / `currentIndex()` / `indexOf(w)` | 数量、当前索引、页面位置 |
| 删页 | `removeWidget(w)` | 摘出不删，发 `widgetRemoved` |
| 响应 | `currentChanged(i)` | 页面换人时发出，带新索引 |

## 另见

- [手册：QStackedWidget](/beginner/03-qtwidgets/41-qstackedwidget)，切换的两个入口、增删页面时索引怎么挪、建议尺寸为什么按最大页算。
- [文档：QStackedWidget（Qt 6）](https://doc.qt.io/qt-6/qstackedwidget.html)，[QStackedLayout](https://doc.qt.io/qt-6/qstackedlayout.html)。
