---
title: "速查"
description: "按类名或主题查 Qt 的信号、属性和常用函数，一张速查卡对应使用手册的一页。"
current_status:
  title: 速查改编中
  detail: 您现在只能查到三张卡，笔者随着手册页的改写补齐其余的。
  variant: polishing
---

# 速查

这里是 Qt 6 的速查卡，一张卡对应使用手册的一页，笔者把手册页里的速查表单独放在这里。您带着一个类名或主题进来，查到的是它的信号何时发出、属性默认是什么、最常查的函数怎么写。手册页里留下的是行为、机制和配套示例，每张卡的页尾都链过去。

## 已有的卡

| 卡 | 查什么 |
| --- | --- |
| [QObject](/cheatsheet/01-qtbase/01-qobject-meta-system) | QObject 怎么挂 parent、怎么声明 Q_OBJECT 和 Q_PROPERTY、怎么转类型、怎么读写动态属性、怎么遍历属性 |
| [信号与槽](/cheatsheet/01-qtbase/02-signal-slot) | connect 的四种写法、Qt::ConnectionType 的五个值、QMetaObject::Connection 的成员 |
| [QString](/cheatsheet/01-qtbase/03-string-encoding) | QString 怎么创建、怎么和 QByteArray 分工、怎么转编码、怎么用 QStringView 和 QStringLiteral |
| [容器](/cheatsheet/01-qtbase/04-container) | QList、QMap、QHash、QSet 怎么创建、怎么增删改查、怎么去重和做集合运算 |
| [QVariant](/cheatsheet/01-qtbase/05-variant-type) | QVariant 怎么存值、怎么按类型取值、怎么判断能不能转换 |
| [内存管理](/cheatsheet/01-qtbase/06-memory-management) | 对象树怎么用、deleteLater 和 QPointer 怎么写、QSharedPointer 与 QWeakPointer 怎么配对 |
| [事件系统](/cheatsheet/01-qtbase/07-event-system) | 您要用事件过滤器拦住某个控件的事件 |
| [文件与 IO](/cheatsheet/01-qtbase/08-file-io) | QFile 怎么打开和读写 |
| [多线程](/cheatsheet/01-qtbase/09-multithreading) | 后台任务怎么摆、线程池怎么提交、QtConcurrent 怎么取结果、共享数据怎么上锁 |
| [QProcess](/cheatsheet/01-qtbase/10-qprocess) | QProcess 怎么启动外部程序、怎么读两条通道、怎么收 stdout 喂 stdin、怎么串管道和分离启动 |
| [QTimer](/cheatsheet/01-qtbase/11-timer) | QTimer 怎么创建启动、怎么只触发一次、怎么查询状态和改精度 |
| [QPluginLoader](/cheatsheet/01-qtbase/12-plugin) | QPluginLoader 怎么定义插件接口、怎么加载和验证、怎么读元数据、怎么拿错误信息 |
| [国际化](/cheatsheet/01-qtbase/13-i18n) | tr() 怎么标记文案、消歧义和复数怎么写、QTranslator 怎么加载和安装、运行时怎么换语言 |
| [日志](/cheatsheet/01-qtbase/14-logging) | qDebug 这组级别宏、QLoggingCategory 分类日志、过滤规则和自定义消息处理器的写法 |
| [QRegularExpression](/cheatsheet/01-qtbase/15-regex) | QRegularExpression 怎么创建、怎么检查有效性、怎么单次和全局匹配、怎么取捕获组、怎么配模式选项 |
| [QJsonDocument 与 QXmlStreamReader](/cheatsheet/01-qtbase/16-json-xml) | JSON 怎么解析、怎么带错误检查、怎么安全取值 |
| [QPainter](/cheatsheet/02-qtgui/01-qpainter-basic) | QPainter 怎么创建、怎么设画笔画刷、怎么画直线矩形椭圆和文字、怎么填色块、怎么触发重绘 |
| [QPainter 坐标变换](/cheatsheet/02-qtgui/02-coordinate-transform) | translate、rotate、scale 怎么写 |
| [QImage、QPixmap、QIcon](/cheatsheet/02-qtgui/03-image-pixmap) | 加载图片、读写像素、缩放、转 QPixmap 显示、给图标准备多个尺寸 |
| [QFont](/cheatsheet/02-qtgui/04-font-text-rendering) | QFont 怎么创建和调属性 |
| [QOpenGLWidget](/cheatsheet/02-qtgui/05-opengl-widget) | QOpenGLWidget 怎么创建、三个 GL 函数怎么填、怎么驱动动画、怎么编着色器、怎么读回画面和清理资源 |
| [拖放](/cheatsheet/02-qtgui/06-drag-drop) | 拖放怎么接收、怎么发起、怎么带文件和自定义数据、怎么选复制还是移动 |
| [布局系统](/cheatsheet/03-qtwidgets/01-layout-system) | 五种布局怎么创建、怎么加控件、怎么设 stretch、怎么调间距 |
| [事件处理](/cheatsheet/03-qtwidgets/02-event-handling) | 重写事件虚函数、开关 mouseTracking、装事件过滤器、sendEvent 和 postEvent 怎么选 |
| [Model/View 架构](/cheatsheet/03-qtwidgets/03-model-view) | QStringListModel 和 QStandardItemModel 怎么创建、怎么填数据、怎么开编辑、怎么取数写回 |
| [QSS 样式表](/cheatsheet/03-qtwidgets/04-qss-stylesheet) | 样式表怎么写给单个控件和整个程序、选择器和伪状态怎么写、子控件怎么挑、外部文件加载和主题切换 |
| [自定义绘制 Widget](/cheatsheet/03-qtwidgets/05-custom-widget-paint) | paintEvent 怎么写、update 和 repaint 怎么选、局部重绘怎么给、sizeHint 和抗锯齿怎么配 |
| [QDialog 与 QDialogButtonBox](/cheatsheet/03-qtwidgets/06-dialog-system) | 对话框怎么创建、怎么接按钮盒的信号、三种显示方式怎么挑、怎么收数据 |
| [QMainWindow](/cheatsheet/03-qtwidgets/07-main-window-system) | QMainWindow 怎么摆出菜单栏、工具栏、状态栏和停靠面板 |
| [QGraphicsView](/cheatsheet/03-qtwidgets/08-graphics-view) | QGraphicsView 怎么创建、怎么设拖拽模式、三套坐标怎么换算、怎么查鼠标点到了哪个图元 |
| [QPropertyAnimation](/cheatsheet/03-qtwidgets/09-animation-framework) | QPropertyAnimation 怎么创建、怎么设时长和起止值、怎么换缓动曲线、怎么用组做编排 |
| [QMdiArea](/cheatsheet/03-qtwidgets/10-mdi) | QMdiArea 怎么创建子窗口、怎么级联平铺、怎么切标签页模式、怎么跟住活动窗口 |
| [QWidget](/cheatsheet/03-qtwidgets/11-qwidget-base) | QWidget 怎么设大小和位置、怎么显隐和调层级、怎么约束尺寸、怎么改窗口标志 |
| [QAbstractButton](/cheatsheet/03-qtwidgets/12-qabstractbutton-base) | QAbstractButton 怎么开可选中、四个信号各接什么样的活、连发和互斥怎么配 |
| [QFrame](/cheatsheet/03-qtwidgets/13-qframe-base) | QFrame 怎么设边框形状和立体感、怎么调线宽、怎么当分隔线用、怎么读内容区的矩形 |
| [QAbstractScrollArea](/cheatsheet/03-qtwidgets/14-qabstractscrollarea-base) | 继承 QAbstractScrollArea 自己做滚动控件时用到的入口 |
| [QAbstractItemView](/cheatsheet/03-qtwidgets/15-qabstractitemview-base) | 模型绑定、选择模式和选中项获取怎么写 |
| [QAbstractSpinBox](/cheatsheet/03-qtwidgets/16-qabstractspinbox-base) | QAbstractSpinBox 怎么设范围、步长和前后缀 |
| [QPushButton](/cheatsheet/03-qtwidgets/17-qpushbutton) | QPushButton 怎么创建、怎么设成对话框的默认按钮、怎么挂菜单、怎么改图标和外观 |
| [QToolButton](/cheatsheet/03-qtwidgets/18-qtoolbutton) | QToolButton 怎么创建、怎么挂菜单、三种弹出模式怎么选、怎么画箭头、怎么绑定动作 |
| [QRadioButton](/cheatsheet/03-qtwidgets/19-qradiobutton) | QRadioButton 怎么创建、怎么分组、信号怎么挑、外观怎么改 |
| [QCheckBox](/cheatsheet/03-qtwidgets/20-qcheckbox) | QCheckBox 怎么创建、怎么开三态、程序里怎么设和读状态、信号连哪个 |
| [QCommandLinkButton](/cheatsheet/03-qtwidgets/21-qcommandlinkbutton) | QCommandLinkButton 怎么创建、怎么写描述文字、怎么换图标、尺寸怎么算 |
| [QLineEdit](/cheatsheet/03-qtwidgets/22-qlineedit) | QLineEdit 怎么创建、怎么配提示文字和长度上限、怎么切回显模式、怎么挂掩码和校验器 |
| [QTextEdit](/cheatsheet/03-qtwidgets/23-qtextedit) | QTextEdit 怎么创建、三种格式怎么读写、光标和格式怎么操作、修改状态怎么追踪 |
| [QPlainTextEdit](/cheatsheet/03-qtwidgets/24-qplaintextedit) | QPlainTextEdit 怎么创建、怎么追加日志、怎么限行数、怎么做行高亮和只读显示 |
| [QTextBrowser](/cheatsheet/03-qtwidgets/25-qtextbrowser) | QTextBrowser 怎么创建、怎么装载文档、怎么做历史导航、怎么接管链接点击 |
| [QKeySequenceEdit](/cheatsheet/03-qtwidgets/26-qkeysequenceedit) | QKeySequenceEdit 怎么创建、怎么连信号拿值、怎么设默认值、怎么和 QAction 联动并查冲突 |
| [QComboBox](/cheatsheet/03-qtwidgets/27-qcombobox) | QComboBox 怎么加选项、怎么取当前值、怎么开可编辑、怎么挂自己的模型 |
| [QFontComboBox](/cheatsheet/03-qtwidgets/28-qfontcombobox) | QFontComboBox 怎么创建、怎么按类型和书写系统过滤字体、怎么取与设当前字体、怎么换列表行里的示例文字 |
| [QSpinBox / QDoubleSpinBox](/cheatsheet/03-qtwidgets/29-qspinbox-doublespinbox) | QSpinBox 和 QDoubleSpinBox 怎么创建、怎么设范围步进、怎么配前缀后缀和小数位、怎么接信号 |
| [QDateEdit / QTimeEdit / QDateTimeEdit](/cheatsheet/03-qtwidgets/30-qdatetimeedit-dateedit-timeedit) | 这三个日期时间控件怎么创建、怎么限范围、怎么改显示格式、怎么开日历弹窗 |
| [QSlider](/cheatsheet/03-qtwidgets/31-qslider) | QSlider 怎么创建、怎么设范围和步进、三个信号各接什么、怎么开刻度和换外观 |
| [QScrollBar](/cheatsheet/03-qtwidgets/32-qscrollbar) | QScrollBar 怎么创建、怎么配范围和两个步长、怎么用 valueChanged 驱动内容偏移、怎么从 QScrollArea 里拿滚动条、怎么用 QSS 调手柄 |
| [QDial](/cheatsheet/03-qtwidgets/33-qdial) | QDial 怎么创建、怎么设范围和 wrapping、怎么开刻度 |
| [QLabel](/cheatsheet/03-qtwidgets/34-qlabel) | QLabel 怎么创建、怎么显示图片和动画、怎么对齐换行、怎么配伙伴快捷键、怎么让超链接可点 |
| [QProgressBar](/cheatsheet/03-qtwidgets/35-qprogressbar) | QProgressBar 怎么创建、怎么设范围、怎么改显示文字、怎么开忙动画 |
| [QLCDNumber](/cheatsheet/03-qtwidgets/36-qlcdnumber) | QLCDNumber 怎么创建、怎么喂数、怎么切进制、怎么控位数和小数点、怎么探溢出 |
| [QCalendarWidget](/cheatsheet/03-qtwidgets/37-qcalendarwidget) | QCalendarWidget 怎么创建、怎么设选中日期和可选的范围、三层格式怎么改外观、信号各在什么时候发的 |
| [QGroupBox](/cheatsheet/03-qtwidgets/38-qgroupbox) | QGroupBox 怎么创建、怎么开勾选开关、怎么对齐标题、怎么切扁平模式 |
| [QTabWidget](/cheatsheet/03-qtwidgets/39-qtabwidget) | QTabWidget 怎么创建、怎么增删页面、怎么接切换信号、怎么摆页签和配外观 |
| [QTabBar](/cheatsheet/03-qtwidgets/40-qtabbar) | QTabBar 怎么创建、怎么增删标签、怎么加关闭按钮和拖动排序、怎么和页面容器同步 |
| [QStackedWidget](/cheatsheet/03-qtwidgets/41-qstackedwidget) | QStackedWidget 怎么创建、怎么切页、怎么配导航控件、怎么增删页面和响应切换 |
| [QSplitter](/cheatsheet/03-qtwidgets/42-qsplitter) | QSplitter 怎么创建和嵌套、怎么设尺寸和折叠、怎么把分割比例存进 QSettings |
| [QToolBox](/cheatsheet/03-qtwidgets/43-qtoolbox) | QToolBox 怎么加面板、怎么切换当前页、怎么禁用一块面板、怎么改标题和图标 |
| [QScrollArea](/cheatsheet/03-qtwidgets/44-qscrollarea) | QScrollArea 怎么创建、怎么让内容自适应宽度、怎么控制滚动条策略、怎么精确滚动和自动滚到底 |
| [QFrame](/cheatsheet/03-qtwidgets/45-qframe-separator) | QFrame 当水平线、竖线、带标题的分隔线和边框容器怎么写 |
| [QListWidget](/cheatsheet/03-qtwidgets/46-qlistwidget) | QListWidget 怎么创建、怎么加条目、怎么取选中、条目怎么带复选框和数据、怎么删条目 |
| [QListView](/cheatsheet/03-qtwidgets/47-qlistview) | QListView 怎么配模型、怎么切列表和图标模式、怎么留间距、怎么换委托 |
| [QTreeWidget](/cheatsheet/03-qtwidgets/48-qtreewidget) | QTreeWidget 怎么创建、怎么加节点删节点、怎么做多列的树表、常用信号怎么连 |
| [QTreeView](/cheatsheet/03-qtwidgets/49-qtreeview) | QTreeView 怎么挂模型、怎么配 QFileSystemModel 做文件树、怎么控制展开和排序 |
| [QTableWidget](/cheatsheet/03-qtwidgets/50-qtablewidget) | QTableWidget 怎么建表、怎么读写格子、怎么设表头、怎么接信号、怎么加删行 |
| [QTableView](/cheatsheet/03-qtwidgets/51-qtableview) | QTableView 怎么挂模型、怎么控制表头列宽、怎么合并格子、怎么藏列藏行 |
| [QHeaderView](/cheatsheet/03-qtwidgets/52-qheaderview) | QHeaderView 怎么设列宽、怎么开排序、怎么藏列、怎么换算两套列号、怎么存取状态 |
| [QColumnView](/cheatsheet/03-qtwidgets/53-qcolumnview) | QColumnView 怎么创建、怎么绑层级模型、怎么定列宽、怎么挂预览面板 |
| [QUndoView](/cheatsheet/03-qtwidgets/54-qundoview) | QUndoView 怎么绑栈、怎么换空标签、怎么标保存点、怎么照一组多栈显示 |
| [QMainWindow](/cheatsheet/03-qtwidgets/55-qmainwindow) | QMainWindow 怎么搭中央控件、菜单栏、工具栏、状态栏和停靠面板 |
| [QMenuBar / QMenu / QAction](/cheatsheet/03-qtwidgets/56-qmenubar-menu-action) | 从建菜单栏、加 QAction |
| [QToolBar](/cheatsheet/03-qtwidgets/57-qtoolbar) | QToolBar 怎么创建、怎么放 action 和自定义控件、怎么管停靠和外观 |
| [QStatusBar](/cheatsheet/03-qtwidgets/58-qstatusbar) | QStatusBar 怎么拿、怎么发临时消息、怎么往左区和右区摆控件、怎么移除和插回、怎么开关尺寸把手 |
| [QDockWidget](/cheatsheet/03-qtwidgets/59-qdockwidget) | QDockWidget 怎么创建、怎么设特性和停靠区、怎么叠成标签组、显隐开关怎么接 |
| [QDialog](/cheatsheet/03-qtwidgets/60-qdialog) | QDialog 怎么建、模态与非模态怎么开、返回值怎么拿、数据怎么从对话框里带出来 |
| [QDialogButtonBox](/cheatsheet/03-qtwidgets/61-qdialogbuttonbox) | QDialogButtonBox 怎么创建、怎么加标准按钮和自定义按钮、信号怎么接、怎么取按钮实例改状态 |
| [QMessageBox](/cheatsheet/03-qtwidgets/62-qmessagebox) | QMessageBox 的四个静态函数、自定义按钮、详细文本和复选框怎么写 |
| [QInputDialog](/cheatsheet/03-qtwidgets/63-qinputdialog) | QInputDialog 的四个静态函数怎么写、实例化用法怎么设范围和模式 |
| [QColorDialog](/cheatsheet/03-qtwidgets/64-qcolordialog) | QColorDialog 怎么弹出来、怎么带透明度、怎么做实时预览、怎么预置自定义色格 |
| [QFontDialog](/cheatsheet/03-qtwidgets/65-qfontdialog) | QFontDialog 怎么一行代码选字体、怎么用对话框对象细调、怎么接实时预览、怎么用选项过滤 |
| [QFileDialog](/cheatsheet/03-qtwidgets/66-qfiledialog) | QFileDialog 的四个静态方法、过滤器写法、目录设置和不自动补扩展名的保存姿势 |
| [QProgressDialog](/cheatsheet/03-qtwidgets/67-qprogressdialog) | QProgressDialog 怎么创建、怎么推进度、怎么接取消、怎么设收尾和忙碌指示 |
| [QErrorMessage](/cheatsheet/03-qtwidgets/68-qerrormessage) | QErrorMessage 怎么创建、怎么弹非致命错误、怎么用 type 分类、怎么接全局日志 |
| [QWizard](/cheatsheet/03-qtwidgets/69-qwizard) | QWizard 怎么摆页面、怎么注册必填字段、怎么让页序跳分支、怎么改按钮文字和加选项 |
| [QSplashScreen](/cheatsheet/03-qtwidgets/70-qsplashscreen) | QSplashScreen 怎么创建、怎么换状态消息、怎么等主窗口就绪再退场、怎么自定义绘制 |
| [QMdiArea](/cheatsheet/03-qtwidgets/71-qmdiarea-mdisubwindow) | QMdiArea 怎么创建区域、怎么添加和排列子窗口、怎么追踪活动窗口、怎么关闭和移除 |
| [QPrinter](/cheatsheet/03-qtwidgets/72-qprinter) | QPrinter 怎么创建、怎么配页面、怎么分页、怎么接打印预览和导出 PDF |
| [QPrintDialog](/cheatsheet/03-qtwidgets/73-qprintdialog) | QPrintDialog 怎么创建、怎么设选项、怎么读用户的配置、怎么走非阻塞的 accepted 信号 |
| [QPrintPreviewDialog](/cheatsheet/03-qtwidgets/74-qprintpreviewdialog) | QPrintPreviewDialog 怎么创建、怎么连绘制槽、怎么配页面设置、怎么往预览工具栏上加自己的按钮 |
| [QTcpSocket](/cheatsheet/04-qtnetwork/01-tcp-socket) | QTcpSocket 和 QTcpServer 怎么创建、怎么连接、怎么收发、怎么断开重连 |
| [QUdpSocket](/cheatsheet/04-qtnetwork/02-udp-socket) | QUdpSocket 怎么绑定端口收数据报、怎么发单播和广播、怎么回发送方、怎么入组播组 |
| [QNetworkAccessManager](/cheatsheet/04-qtnetwork/03-network-access-manager) | QNetworkAccessManager 怎么发 GET 和 POST、怎么设请求头、怎么接回执和下载进度、怎么开超时和改重定向 |
| [QWebSocket](/cheatsheet/04-qtnetwork/04-websocket) | QWebSocket 和 QWebSocketServer 怎么连接、收发文本和二进制消息、做 ping/pong 心跳 |
| [QSslSocket](/cheatsheet/04-qtnetwork/05-ssl-tls) | QSslSocket 怎么建立加密连接、怎么查 SSL 支持状态、怎么处理证书错误、怎么做服务端 |
| [QSerialPort](/cheatsheet/04-qtnetwork/06-serial-port) | QSerialPort 怎么创建和打开、怎么枚举系统串口、怎么收发和报错 |
| [QSqlDatabase 与 QSqlQuery](/cheatsheet/05-other-modules/01-qtsql-database) | 怎么连 SQLite、怎么执行 SQL、怎么绑定占位符、怎么开事务、错误从哪里读 |
| [QSqlTableModel](/cheatsheet/05-other-modules/02-qtsql-tablemodel) | QSqlTableModel 怎么建、怎么选编辑策略、怎么提交回滚、怎么过滤排序、怎么显示关联表 |
| [QtCharts](/cheatsheet/05-other-modules/03-qtcharts-basic) | 折线、柱状、饼图怎么创建 |
| [QMediaPlayer](/cheatsheet/05-other-modules/04-qtmultimedia-player) | QMediaPlayer 怎么搭播放管线、怎么控制播放、怎么接进度条和音量、怎么处理错误和元数据 |
| [QCamera](/cheatsheet/05-other-modules/05-qtmultimedia-camera) | 枚举摄像头、搭预览管线、拍照保存、切换设备和录制的写法 |
| [QSvgRenderer 与 QSvgWidget](/cheatsheet/05-other-modules/06-qtsvg) | 怎么显示一个 SVG 文件、怎么保住宽高比、怎么渲染成位图当图标、怎么按元素取一块、怎么写回 SVG 文件 |
| [QPrinter](/cheatsheet/05-other-modules/07-qtprintsupport-overview) | 怎么导出 PDF、怎么弹打印对话框、怎么做打印预览、怎么设纸张边距和翻页 |
| [QModbusClient](/cheatsheet/05-other-modules/08-qtserialbus-modbus) | QModbusClient 怎么创建、怎么设连接参数、怎么发读写请求、怎么处理应答和超时 |
| [QMqttClient](/cheatsheet/05-other-modules/09-qtmqtt) | QMqttClient 怎么创建、怎么连接 Broker、怎么订阅话题收消息、怎么发布和选 QoS |
| [QtBluetooth](/cheatsheet/05-other-modules/10-qtbluetooth) | 扫描蓝牙设备、建经典蓝牙的串口连接、连 BLE 设备和读写特征值 |
| [QtNFC](/cheatsheet/05-other-modules/11-qtnfc) | 检测 NFC 标签、读取和写入 NDEF 消息、构造文本与 URI 记录 |
| [QStateMachine](/cheatsheet/05-other-modules/12-qtstatemachine) | QStateMachine 怎么创建、怎么加信号转换和事件转换、怎么用 assignProperty 改属性、怎么搭层次和并行状态 |
| [QScxmlStateMachine](/cheatsheet/05-other-modules/13-qtscxml) | 这张卡讲 QScxmlStateMachine 的常用写法 |
| [Qt3DWindow](/cheatsheet/05-other-modules/14-qt3d-basic) | Qt3DWindow 怎么创建窗口和根实体、怎么挂组件、怎么摆几何体、怎么配相机和光源 |
| [QtQuick3D](/cheatsheet/05-other-modules/15-qtquick3d) | View3D 的场景怎么摆、内置几何体怎么写、PrincipledMaterial 怎么调、阴影和相机控制怎么配 |
| [QtQuick3D Physics](/cheatsheet/05-other-modules/16-qtquick3d-physics) | PhysicsWorld、刚体、碰撞形状和 PhysicsMaterial 怎么写 |
| [QPdfDocument](/cheatsheet/05-other-modules/17-qtpdf) | QPdfDocument 怎么加载文档、怎么渲染页面、QPdfView 怎么摆、搜索和书签怎么接 |
| [QHttpServer](/cheatsheet/05-other-modules/18-qthttpserver) | QHttpServer 怎么创建和监听、怎么注册路由和路径参数、怎么返回 JSON、怎么读请求和加统一响应头 |
| [QWebSocketServer](/cheatsheet/05-other-modules/19-qtwebsockets-server) | QWebSocketServer 怎么监听、怎么接新连接、怎么收发和广播、怎么做心跳 |
| [QWebChannel](/cheatsheet/05-other-modules/20-qtwebchannel) | QWebChannel 怎么注册对象、页面里怎么接线、怎么调方法、怎么读写属性和接信号、不用 WebEngine 时传输层怎么包 |
| [QWebEngineView](/cheatsheet/05-other-modules/21-qtwebengine) | QWebEngineView 怎么创建、怎么加载页面、怎么注入 JavaScript、怎么配 Profile 和自定义协议 |
| [Qt Remote Objects](/cheatsheet/05-other-modules/22-qtremoteobjects) | 这张卡讲 .rep 文件怎么写、源端怎么发布、副本端怎么连和拿数据 |
| [Qt Spatial Audio](/cheatsheet/05-other-modules/23-qtspatial-audio) | QAudioEngine、QSpatialSound、QAudioListener 和 QAudioRoom 怎么创建、怎么设坐标和单位、怎么选输出模式和衰减模型 |
| [QTextToSpeech](/cheatsheet/05-other-modules/24-qttexttospeech) | QTextToSpeech 怎么创建、怎么念、怎么排队和暂停 |
| [Core5Compat](/cheatsheet/05-other-modules/25-qt5compat-migration) | Core5Compat 模块怎么接入工程 |
| [QML 语法基础](/cheatsheet/06-qml/01-qml-syntax-basics) | 搭一个 QML 工程要哪几件文件、对象和属性怎么写、id 怎么起名、color 怎么给值 |
| [属性绑定](/cheatsheet/06-qml/02-property-binding) | 声明式绑定怎么写、绑定被赋值打断后怎么救、Qt.binding() 和 Binding 元素各用在哪 |
| [Qt Quick Controls](/cheatsheet/06-qml/03-qtquick-controls) | ApplicationWindow、Button、TextField、ComboBox、CheckBox、Slider、Popup 的声明写法和样式切换 |
| [C++ 与 QML 互操作](/cheatsheet/06-qml/04-cpp-qml-interop) | QML_ELEMENT 注册类型、Q_PROPERTY 暴露属性、setContextProperty 注入对象、Q_INVOKABLE 跨语言调用、列表模型交给 ListView |
| [QML 动画与状态机](/cheatsheet/06-qml/05-qml-animation-states) | on 写法、Behavior on、State 加 Transition、串行并行动画的声明写法 |
| [QML Model/Delegate](/cheatsheet/06-qml/06-qml-model-delegate) | ListModel 怎么建、怎么增删改查 |
| [Canvas 与粒子系统](/cheatsheet/06-qml/07-qml-canvas-particles) | Canvas 怎么声明、怎么触发重绘、动画循环怎么搭 |

## 怎么和手册配合

您在速查卡里只看到表和头文件，表里每一行的来历、实测的输出和完整工程，笔者都放在对应的手册页里。手册页的页尾也链回速查卡，笔者让两边互相只给链接，内容是不重复的。

手册里另外的 3 页还没有改成手册的格式，它们的卡笔者会随手册页的改写一起补。
