---
title: "Qt 使用手册"
description: "从零开始学 Qt 6，覆盖核心模块的基础用法和内部机制。同一主题的基础和进阶合在一页，往下翻就能看深一层。"
current_status:
  title: 手册改编中
  detail: 您会同时读到原教程和新版手册的试稿。
  variant: polishing
---

# Qt 使用手册

从零开始学 Qt 6。这一册把原来分开的「入门」和「进阶」合到一起：同一个主题，上半部分讲怎么用、能看到什么，下半部分「进阶」讲内部机制和工程实践。读者只想要用法，看完上半部分就能走；想弄明白为什么，接着往下翻。

## 模块列表

<CardGrid>
<CardLink href="/beginner/00-environment-setup/" num="00" desc="Qt6 安装、IDE 配置、第一个 CMake 工程">环境搭建</CardLink>
<CardLink href="/beginner/01-qtbase/" num="01" desc="QObject、信号槽、容器、文件 I/O 等 16 篇">QtBase 核心模块</CardLink>
<CardLink href="/beginner/02-qtgui/" num="02" desc="QPainter、坐标系、图像处理、OpenGL 等 7 篇">QtGui 绘图与图像</CardLink>
<CardLink href="/beginner/03-qtwidgets/" num="03" desc="布局、事件、模型视图、样式表、74 个控件">QtWidgets 传统界面</CardLink>
<CardLink href="/beginner/04-qtnetwork/" num="04" desc="TCP、UDP、HTTP、WebSocket、SSL">QtNetwork 网络编程</CardLink>
<CardLink href="/beginner/05-other-modules/" num="05" desc="SQL、Charts、Multimedia、Bluetooth 等 25 篇">其他扩展模块</CardLink>
<CardLink href="/beginner/06-qml/" num="06" desc="QML 语法、属性绑定、动画、Model/Delegate">QML 现代界面</CardLink>
</CardGrid>

## 学习建议

按模块顺序学，先完成 00 环境搭建，再按 01 → 02 → 03 → 04 推进。05 其他扩展模块按需看，06 QML 建议学完 QtWidgets 再开始。

每页末尾的「进阶」段可以第一遍跳过，做完练习项目回头再看，这样进阶段讲的那些现象（比如 stretch 设了控件不动）你刚经历过，读起来更有感觉。

## 接下来

- 想看 Qt 内部怎么实现：[Qt 源码分析](/expert/)
- 想动手做东西：journey 线正在规划中
