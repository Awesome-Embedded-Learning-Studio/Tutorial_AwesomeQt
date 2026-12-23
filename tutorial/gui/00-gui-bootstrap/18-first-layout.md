---
title: "窗口拉大以后，控件怎么还留在原地"
description: "把加法计算器从手工坐标改为水平和垂直布局，并确认输入检查和计算仍然有效。"
current_status:
  title: 教材已成稿
  detail: 第 0 章 · 第 18 节
  variant: published
---

# 窗口拉大以后，控件怎么还留在原地

您已经在[加法窗口里处理过输入错误](/gui/00-gui-bootstrap/17-input-errors)。请您运行 HelloQt 副本并向右拉宽窗口，两个输入框仍留在原来的位置，而右边多出一大片空白。这一篇咱们给计算器换上布局，输入框的排列改成横向，而这一行、按钮和结果纵向排列。已有的输入检查保持不动。笔者按 Qt 6.9 系列文档核对了代码，也在 Linux 的 Qt 6.12.1 上编译并离屏运行过。

## 坐标和布局各管什么

咱们在上一份代码里用 `setGeometry(x, y, width, height)` 把每个控件放在固定矩形里。窗口的大小变了，咱们没有写代码重新计算这些矩形，所以控件仍按原来的坐标摆放。

布局是 Qt 帮咱们安排控件位置和大小的对象。横向排列的布局用 `QHBoxLayout`，而纵向排列的布局用 `QVBoxLayout`。您改变窗口大小时，Qt 的布局会重新安排可用空间。控件能分到多少还受自身的大小约束和策略影响，所以不能把某个像素宽度当成跨平台的固定结果。

## 把手写坐标换成两层布局

请您在 `main.cpp` 的头文件处加上：

```cpp
#include <QHBoxLayout>
#include <QVBoxLayout>
```

请您保留 `window`、两个输入框、按钮和结果标签。咱们还要保留 `window.resize(400, 180)` 和两个 `setPlaceholderText`。请您删除四行控件的 `setGeometry`，在原位置放入下面的布局代码：

```cpp
auto *inputRow = new QHBoxLayout;
inputRow->addWidget(&leftEdit);
inputRow->addWidget(&rightEdit);

auto *mainLayout = new QVBoxLayout(&window);
mainLayout->addLayout(inputRow);
mainLayout->addWidget(&calculateButton);
mainLayout->addWidget(&resultLabel);
```

咱们把两个输入框依次交给横向的 `inputRow`，再把这一行、按钮和结果标签依次交给纵向的 `mainLayout`。咱们构造 `mainLayout` 时传入 `&window`，它就成为窗口的顶层布局。咱们只能给一个窗口安装一个顶层布局，您不要再对同一个窗口创建第二个带 `&window` 的顶层布局。

咱们通过 `addLayout` 把 `inputRow` 交给 `mainLayout` 管理，而窗口管理 `mainLayout`。四个控件仍是按上一篇顺序声明的局部对象，您不要手动删除它们。咱们的控件比窗口更早离开作用域，布局的销毁也不会再把已经离开的局部控件删除。您可以查 Qt 6.9 系列的 [QBoxLayout 文档](https://doc.qt.io/qt-6.9/qboxlayout.html)，那里说明了如何添加布局和控件，也说明了布局析构时控件的去向。

## 保留计算，再拉大窗口试试

请您保留按钮的连接和两个 `textChanged` 连接。您重新构建并运行程序，就可以开始下面的实验。您输入 `3` 和 `5` 后点击计算按钮，标签上显示的结果是 `8`。把窗口向右拉宽了，您会看到输入框仍排成一行，而且宽度随可用空间增加。具体尺寸受字体、系统样式和窗口大小的影响，所以不必与别人的屏幕相同。

请您把左边的数改成 `7`，确认旧的 `8` 消失。您再点按钮就能看到 `12`。您把右边的数清空后点击，窗口仍提示第二个数需要 -999 到 999 的整数。布局只接管控件的摆放，咱们没有改动计算和输入检查。

如果您想看更复杂的排列，咱们可以读[从对齐线选择布局](/gui/05-stretchable-window/02-choosing-a-layout-from-alignment-lines)。下一篇咱们换一个小任务。咱们试着[从用户动作想清楚界面](/gui/00-gui-bootstrap/19-start-with-a-task)。
