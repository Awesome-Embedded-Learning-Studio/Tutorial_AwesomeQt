---
title: "QFrame 速查"
description: "QFrame 怎么设边框形状和立体感、怎么调线宽、怎么当分隔线用、怎么读内容区的矩形，笔者按用法逐个讲。"
classes:
  - QFrame
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QFrame 速查

QFrame 管的是控件四周的一圈边框，QLabel、QGroupBox 的边框属性也是从它继承来的，您在这一页学到的写法，拿到它们身上照样好使的。笔者按用法把 API 讲一遍，边框的表现为什么会这样，都放在手册页里给您。

## 创建，连同形状和立体感

形状您交给 `setFrameShape()`，立体感您交给 `setFrameShadow()`，两个一起设了，边框就成了您要的样子：

```cpp
#include <QFrame>

auto *box = new QFrame(this);
box->setFrameShape(QFrame::Box);      // 矩形框，四边都有
box->setFrameShadow(QFrame::Raised);  // 凸起，Sunken 凹入，Plain 平面
box->setLineWidth(2);
```

`StyledPanel` 是省心的选择，边框跟着当前的应用风格走，您拿不准就用它。刚创建的 QFrame 出厂是 `NoFrame`，也就是什么都不画的。

## Shape 和 Shadow 组合速览

| Shape | 配什么 Shadow | 效果 |
| --- | --- | --- |
| `Box` | Raised / Sunken / Plain | 完整的矩形框，凸、凹或平面 |
| `Panel` | 同上 | 面板风格的框，比 Box 薄 |
| `StyledPanel` | 同上 | 用当前样式的面板画法 |
| `HLine` | Sunken 常用 | 一条水平线 |
| `VLine` | Sunken 常用 | 一条垂直线 |
| `NoFrame` | 任意 | 不画边框 |

`WinPanel` 是给旧代码留的 Windows 风格面板，线宽也调不动的，您拿 `StyledPanel` 替它。

## 调边框粗细：setLineWidth 和 setMidLineWidth

`setLineWidth()` 管外圈线的粗细，出厂的值是 1。`setMidLineWidth()` 管浅色线和深色线之间的中线的粗细，出厂的值是 0，您只在凸起和凹入的组合里看得到它：

```cpp
box->setLineWidth(3);
box->setMidLineWidth(1);  // Box + Raised 时每侧边框带是 3 + 1 + 3 = 7
```

`frameWidth()` 读回实际生效的边框宽度，StyledPanel 下的数由当前样式报，您别按公式猜，读它就是了。

## 当分隔线用：HLine 和 VLine

您把形状设成线，QFrame 就成了一条分隔线，咱们惯常配凹入的立体感：

```cpp
auto *line = new QFrame(this);
line->setFrameShape(QFrame::HLine);
line->setFrameShadow(QFrame::Sunken);
line->setFixedHeight(2);
layout->addWidget(line);  // 放进 QVBoxLayout，宽度自动拉满
```

HLine 您放进垂直布局，VLine 您放进水平布局，方向别放反了。线出厂的粗细是 3 像素，您用 `setFixedHeight()` 或 `setFixedWidth()` 收成 2 像素就清爽了。颜色由样式定的，想改的话，您用 QSS 描。

## 读内容区：frameWidth 和 contentsRect

边框宽度已经折进了 contentsMargins，您用布局放子控件，它们会自动落在边框的内侧。手动 `setGeometry()` 定位子控件的时候，您用 `contentsRect()` 拿内容区的矩形：

```cpp
inner->setGeometry(frame->contentsRect());
```

`contentsRect()` 的 x 和 y 是边框的偏移量，不从左上角的原点起步，您整块矩形一起用，就不会叠到边框上了。

## 另见

- [手册：QFrame](/beginner/03-qtwidgets/13-qframe-base)，边框由谁画、frameWidth 的公式在哪、样式表为什么接管边框。
- [文档：QFrame（Qt 6）](https://doc.qt.io/qt-6/qframe.html)，[QStyle](https://doc.qt.io/qt-6/qstyle.html)。
