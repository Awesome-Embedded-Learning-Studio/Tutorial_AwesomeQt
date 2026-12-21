---
title: "03 · QtWidgets 传统界面"
description: "Qt 传统 GUI 模块，包含主题能力教程（布局、事件、模型视图、样式表等）和 64 个控件详解。"
current_status:
  title: 手册改编中
  detail: 您会同时读到原教程和新版手册的试稿。
  variant: polishing
---


# 03 · QtWidgets 传统界面

Qt Widgets 是 Qt 的传统界面模块，本卷前面的十一篇咱们讲布局、事件、模型视图这些主题能力，后面的六十四篇是一个控件一篇。

## 主题能力篇

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/01-layout-system">布局系统：stretch、事件循环和布局的归属</CardLink>
<CardLink href="/beginner/03-qtwidgets/02-event-handling">事件处理：重写、传播和过滤</CardLink>
<CardLink href="/beginner/03-qtwidgets/03-model-view">Model/View 架构：预置模型、角色和增删改</CardLink>
<CardLink href="/beginner/03-qtwidgets/04-qss-stylesheet">QSS 样式表：选择器、伪状态和谁说了算</CardLink>
<CardLink href="/beginner/03-qtwidgets/05-custom-widget-paint">自定义绘制 Widget：paintEvent、update 与 sizeHint</CardLink>
<CardLink href="/beginner/03-qtwidgets/06-dialog-system">QDialog：exec、模态和 QDialogButtonBox</CardLink>
<CardLink href="/beginner/03-qtwidgets/07-main-window-system">QMainWindow：主窗口的区域划分和区域协作</CardLink>
<CardLink href="/beginner/03-qtwidgets/08-graphics-view">QGraphicsView：场景、图元和三套坐标</CardLink>
<CardLink href="/beginner/03-qtwidgets/09-animation-framework">QPropertyAnimation：默认值、警告和组合编排</CardLink>
<CardLink href="/beginner/03-qtwidgets/10-mdi">QMdiArea：子窗口、排列和关闭的归属</CardLink>
</CardGrid>

## 基类与抽象类

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/11-qwidget-base">QWidget：窗口大小、显示隐藏和窗口标志</CardLink>
<CardLink href="/beginner/03-qtwidgets/12-qabstractbutton-base">QAbstractButton：四个信号、连发与互斥的机制</CardLink>
<CardLink href="/beginner/03-qtwidgets/13-qframe-base">QFrame：边框、分隔线和被继承的框</CardLink>
<CardLink href="/beginner/03-qtwidgets/14-qabstractscrollarea-base">QAbstractScrollArea：视口、滚动条和内容滚动的回调</CardLink>
<CardLink href="/beginner/03-qtwidgets/15-qabstractitemview-base">QAbstractItemView：选择模型、拖拽排序和按需加载</CardLink>
<CardLink href="/beginner/03-qtwidgets/16-qabstractspinbox-base">QAbstractSpinBox：只读、步进和编辑收尾</CardLink>
</CardGrid>

## 按钮类

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/17-qpushbutton">QPushButton：回车、菜单和扁平按钮</CardLink>
<CardLink href="/beginner/03-qtwidgets/18-qtoolbutton">QToolButton：弹出模式、箭头和工具栏里的跟随</CardLink>
<CardLink href="/beginner/03-qtwidgets/19-qradiobutton">QRadioButton：互斥归谁管、信号怎么挑、圆点怎么画</CardLink>
<CardLink href="/beginner/03-qtwidgets/20-qcheckbox">QCheckBox：三态、两个信号和层级复选</CardLink>
<CardLink href="/beginner/03-qtwidgets/21-qcommandlinkbutton">QCommandLinkButton：描述文字、箭头和两套画法</CardLink>
</CardGrid>

## 输入类

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/22-qlineedit">QLineEdit：回显、校验器和三个文本信号</CardLink>
<CardLink href="/beginner/03-qtwidgets/23-qtextedit">QTextEdit：富文本编辑、粘贴的格式和修改标记</CardLink>
<CardLink href="/beginner/03-qtwidgets/24-qplaintextedit">QPlainTextEdit：追加日志、行数上限和行高亮</CardLink>
<CardLink href="/beginner/03-qtwidgets/25-qtextbrowser">QTextBrowser：链接分流、历史导航和资源装载</CardLink>
<CardLink href="/beginner/03-qtwidgets/26-qkeysequenceedit">QKeySequenceEdit：快捷键的录制、收尾与冲突</CardLink>
<CardLink href="/beginner/03-qtwidgets/27-qcombobox">QComboBox：下拉选项、可编辑框和自定义模型</CardLink>
<CardLink href="/beginner/03-qtwidgets/28-qfontcombobox">QFontComboBox：字体下拉框的列表、过滤和绘制</CardLink>
<CardLink href="/beginner/03-qtwidgets/29-qspinbox-doublespinbox">QSpinBox / QDoubleSpinBox：范围、步进和取值的时机</CardLink>
<CardLink href="/beginner/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit">QDateEdit / QTimeEdit / QDateTimeEdit：日期时间的范围、格式和日历弹窗</CardLink>
<CardLink href="/beginner/03-qtwidgets/31-qslider">QSlider：拖拽、步进和刻度</CardLink>
<CardLink href="/beginner/03-qtwidgets/32-qscrollbar">QScrollBar：手柄长度、滚轮步数和被收起的空范围</CardLink>
<CardLink href="/beginner/03-qtwidgets/33-qdial">QDial：旋钮、刻度和角度映射</CardLink>
</CardGrid>

## 显示类

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/34-qlabel">QLabel：文本格式、伙伴快捷键和链接权限</CardLink>
<CardLink href="/beginner/03-qtwidgets/35-qprogressbar">QProgressBar：忙动画、静默回卷和节流</CardLink>
<CardLink href="/beginner/03-qtwidgets/36-qlcdnumber">QLCDNumber：溢出、位数和七段字形</CardLink>
<CardLink href="/beginner/03-qtwidgets/37-qcalendarwidget">QCalendarWidget：选中、范围和格子格式</CardLink>
</CardGrid>

## 容器类

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/38-qgroupbox">QGroupBox：分组框的勾选、标题和边框</CardLink>
<CardLink href="/beginner/03-qtwidgets/39-qtabwidget">QTabWidget：增删页面、关闭按钮和拖拽重排</CardLink>
<CardLink href="/beginner/03-qtwidgets/40-qtabbar">QTabBar：独立标签栏</CardLink>
<CardLink href="/beginner/03-qtwidgets/41-qstackedwidget">QStackedWidget：堆叠页面与切换的细节</CardLink>
<CardLink href="/beginner/03-qtwidgets/42-qsplitter">QSplitter：分割线、尺寸分配和状态保存</CardLink>
<CardLink href="/beginner/03-qtwidgets/43-qtoolbox">QToolBox：折叠面板的切换、禁用与移除</CardLink>
<CardLink href="/beginner/03-qtwidgets/44-qscrollarea">QScrollArea：视口里的内容、自适应宽度和自动滚动</CardLink>
<CardLink href="/beginner/03-qtwidgets/45-qframe-separator">QFrame：分隔线、边框容器和样式表的接管</CardLink>
</CardGrid>

## 列表 / 树 / 表格

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/46-qlistwidget">QListWidget：条目所有权、itemChanged 与拖放重排</CardLink>
<CardLink href="/beginner/03-qtwidgets/47-qlistview">QListView：模型、布局和虚拟化绘制</CardLink>
<CardLink href="/beginner/03-qtwidgets/48-qtreewidget">QTreeWidget：树节点、展开箭头和排序开关</CardLink>
<CardLink href="/beginner/03-qtwidgets/49-qtreeview">QTreeView：挂模型、显示根和展开</CardLink>
<CardLink href="/beginner/03-qtwidgets/50-qtablewidget">QTableWidget：单元格、排序和表格里的真控件</CardLink>
<CardLink href="/beginner/03-qtwidgets/51-qtableview">QTableView：模型驱动的表格、表头和合并格</CardLink>
<CardLink href="/beginner/03-qtwidgets/52-qheaderview">QHeaderView：列宽、列号和排序箭头</CardLink>
<CardLink href="/beginner/03-qtwidgets/53-qcolumnview">QColumnView：多列级联、预览面板和列宽</CardLink>
<CardLink href="/beginner/03-qtwidgets/54-qundoview">QUndoView：撤销历史面板与时间线跳转</CardLink>
</CardGrid>

## 主窗口与对话框

<CardGrid>
<CardLink href="/beginner/03-qtwidgets/55-qmainwindow">QMainWindow：中央控件、停靠面板和布局状态</CardLink>
<CardLink href="/beginner/03-qtwidgets/56-qmenubar-menu-action">QMenuBar、QMenu 和 QAction：菜单怎么搭，命令住哪</CardLink>
<CardLink href="/beginner/03-qtwidgets/57-qtoolbar">QToolBar：停靠、浮动和溢出</CardLink>
<CardLink href="/beginner/03-qtwidgets/58-qstatusbar">QStatusBar：临时消息、永久控件和尺寸把手</CardLink>
<CardLink href="/beginner/03-qtwidgets/59-qdockwidget">QDockWidget：停靠、浮动和特性开关</CardLink>
<CardLink href="/beginner/03-qtwidgets/60-qdialog">QDialog：模态、返回值和关闭的语义</CardLink>
<CardLink href="/beginner/03-qtwidgets/61-qdialogbuttonbox">QDialogButtonBox：按钮角色、点击分发和默认按钮</CardLink>
<CardLink href="/beginner/03-qtwidgets/62-qmessagebox">QMessageBox：默认按钮、Esc 和自定义按钮的返回值</CardLink>
<CardLink href="/beginner/03-qtwidgets/63-qinputdialog">QInputDialog：取消时回什么、范围与校验</CardLink>
<CardLink href="/beginner/03-qtwidgets/64-qcolordialog">QColorDialog：取消的空颜色、透明度通道和实时预览</CardLink>
<CardLink href="/beginner/03-qtwidgets/65-qfontdialog">QFontDialog：取消的返回值、过滤掩码和内置的书写系统</CardLink>
<CardLink href="/beginner/03-qtwidgets/66-qfiledialog">QFileDialog：静态函数、原生分岔和保存时的扩展名</CardLink>
<CardLink href="/beginner/03-qtwidgets/67-qprogressdialog">QProgressDialog：出场时机、取消的入口和忙碌指示</CardLink>
<CardLink href="/beginner/03-qtwidgets/68-qerrormessage">QErrorMessage：抑制复选框、消息队列和 qtHandler</CardLink>
<CardLink href="/beginner/03-qtwidgets/69-qwizard">QWizard：页序、字段和页脚按钮</CardLink>
<CardLink href="/beginner/03-qtwidgets/70-qsplashscreen">QSplashScreen：启动画面</CardLink>
<CardLink href="/beginner/03-qtwidgets/71-qmdiarea-mdisubwindow">QMdiArea / QMdiSubWindow：子窗口的添加、排列和关闭</CardLink>
<CardLink href="/beginner/03-qtwidgets/72-qprinter">QPrinter：输出格式、画笔原点和 newPage</CardLink>
<CardLink href="/beginner/03-qtwidgets/73-qprintdialog">QPrintDialog：把用户的打印配置写进 QPrinter</CardLink>
<CardLink href="/beginner/03-qtwidgets/74-qprintpreviewdialog">QPrintPreviewDialog：预览的生成时机和点打印之后</CardLink>
</CardGrid>
