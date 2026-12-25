---
title: "Qt 使用手册"
description: "按模块查找 Qt 6 的类、函数和信号，了解它们的用法。"
current_status:
  title: 手册改编中
  detail: 您会同时读到原教程和新版手册的试稿。
  variant: polishing
---

# Qt 使用手册

这本手册按模块编排，方便您随时查 Qt 6 的 API。比如，您刚给窗口加了个按钮，想知道单击它会发出什么信号，就到 QtWidgets 里查 `QPushButton`。

## 模块列表

<CardGrid>
<CardLink href="/beginner/01-qtbase/" num="01" desc="QObject、信号槽、容器、文件 I/O 等 16 篇">QtBase 核心模块</CardLink>
<CardLink href="/beginner/02-qtgui/" num="02" desc="QPainter、坐标系、图像处理、OpenGL 等 7 篇">QtGui 绘图与图像</CardLink>
<CardLink href="/beginner/03-qtwidgets/" num="03" desc="布局、事件、模型视图、样式表、74 个控件">QtWidgets 传统界面</CardLink>
<CardLink href="/beginner/04-qtnetwork/" num="04" desc="TCP、UDP、HTTP、WebSocket、SSL">QtNetwork 网络编程</CardLink>
<CardLink href="/beginner/05-other-modules/" num="05" desc="SQL、Charts、Multimedia、Bluetooth 等 25 篇">其他扩展模块</CardLink>
<CardLink href="/beginner/06-qml/" num="06" desc="QML 语法、属性绑定、动画、Model/Delegate">QML 现代界面</CardLink>
</CardGrid>

## 学习建议

您要是还没配好开发环境，请先看[开发环境与工具](/develop/)，装好 Qt 6，在终端里把第一个窗口跑起来。

想跟着做个练习的话，咱们就沿着[《Qt 使用手册》的学习路线](/beginner/roadmap)，给窗口里的 `Hello, Qt 6!` 加个“放大”按钮。遇到有“进阶”段落的文章，您第一遍读时可以跳过那一段。

## 接下来

- 想弄明白点击按钮之后 Qt 在内部做了什么：[Qt 源码分析](/expert/roadmap)
- 想把程序做成能交给别人用的完整界面：[《Qt 6 图形界面编程》](/gui/roadmap)
- 想知道这几册该怎么串起来读：[全站导读](/meta/roadmap)
