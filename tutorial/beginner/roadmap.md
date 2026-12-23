# 《Qt 使用手册》的 API 学习路线

请您打开[第一个 CMake 工程]里的 `main.cpp`，找到 `label.show()`。咱们要在 `Hello, Qt 6!` 旁边加个“放大”按钮，每点一下，这行字就大一点。要是您还没把这个窗口跑起来，请先回到[开发环境与工具]，把 Qt 装好、编译并运行示例，再回到这一页。

## 给这行字添个按钮

原来的程序里，咱们只建了一个标签，怎么就有了一个窗口呢？翻开 [QWidget]，您会发现，[QLabel] 这样的控件没有父控件时，自己就可以当窗口用。

现在要把两个控件摆在一起，笔者建议您在 `main` 里先定义一个局部变量 `QWidget window`，用它当窗口。把原来的标签改成用 `new` 创建，再用 `new` 创建一个写着“放大”的 [QPushButton]。创建这两个控件时，都把 `&window` 传给构造函数，指定窗口为父控件。

接着请您翻到[布局系统]，找 `QHBoxLayout`。给 `window` 装上这个水平布局，用 `addWidget()` 依次加进标签和按钮。原来调 `resize()` 和 `show()` 的地方都改用 `window`。重新运行程序，拉宽窗口，看看按钮的位置有什么变化。

## 点了按钮，怎么改字号？

咱们先照着 [QFont] 那一节，把标签的字号设成 12 磅。再读[信号与槽]，用 `QObject::connect` 把按钮的 `clicked` 信号连到修改字号的函数上。

每次点击时，咱们都用 `label->font()` 取出当前字体，记作 `font`。调用 `font.setPointSize(font.pointSize() + 1)` 之后，别忘了用 `label->setFont(font)` 把改好的字体交还给标签。您试着连点两下，看看第二下字还会不会变大。

再请您对照[对象树]和[内存管理]，看看刚才写的两处 `new`。窗口销毁时会一并销毁这两个子控件。如果您另外用 `new` 创建了一个始终没有父对象的控件，就得自己安排何时释放它。

到这里，您就可以接着读下一册了。想知道点击按钮时谁调用了咱们写的函数，可以去看 [Qt 源码分析]。想把调字号的功能用到阅读器里，您可以直接翻开[《Qt 6 图形界面编程》]。

## 还想给这个窗口加点什么？

您可以挑一个感兴趣的问题接着试，其他用法等需要时再翻[手册目录]。想知道这几册该怎么串起来读，[全站导读]里有一条完整的路线。

- **想自己填字号？** 咱们给表单加个 [QSpinBox]，用 `value()` 取整数。要是还想改文字、选粗体，您从 [QLineEdit] 取到的是 [QString]，从 [QCheckBox] 的 `isChecked()` 读到的则是有没有勾选。
- **想留几套常用设置？** 您可以把每套设置存成一条记录，用[容器]里的 `QList` 收在一起。要让程序下次启动时还能用这些设置，咱们可以把记录转成 [JSON]，再用 [QFile] 读写文件。
- **想让“已保存”的提示过两秒就消失？** 您可以用[定时器]里的 `singleShot()` 隐藏提示。等这两秒的时候，您照样能点按钮，原因可以从[事件循环]里找。
- **导入文件时按钮点不动了？** 读一份小设置文件通常用不着另开线程。如果解析数据耗时很长，您可以把解析工作交给[工作线程]。如果咱们调用的是外部转换程序，可以用 [QProcess] 启动它，等收到 `finished` 信号再处理结果。

[第一个 CMake 工程]: /develop/02-cmake-first-project
[开发环境与工具]: /develop/
[全站导读]: /meta/roadmap
[QWidget]: /beginner/03-qtwidgets/11-qwidget-base
[QLabel]: /beginner/03-qtwidgets/34-qlabel
[QPushButton]: /beginner/03-qtwidgets/17-qpushbutton
[布局系统]: /beginner/03-qtwidgets/01-layout-system
[QFont]: /beginner/02-qtgui/04-font-text-rendering
[信号与槽]: /beginner/01-qtbase/02-signal-slot
[对象树]: /beginner/01-qtbase/01-qobject-meta-system
[内存管理]: /beginner/01-qtbase/06-memory-management
[Qt 源码分析]: /expert/roadmap
[《Qt 6 图形界面编程》]: /gui/roadmap
[手册目录]: /beginner/
[QSpinBox]: /beginner/03-qtwidgets/29-qspinbox-doublespinbox
[QLineEdit]: /beginner/03-qtwidgets/22-qlineedit
[QString]: /beginner/01-qtbase/03-string-encoding
[QCheckBox]: /beginner/03-qtwidgets/20-qcheckbox
[容器]: /beginner/01-qtbase/04-container
[JSON]: /beginner/01-qtbase/16-json-xml
[QFile]: /beginner/01-qtbase/08-file-io
[定时器]: /beginner/01-qtbase/11-timer
[事件循环]: /beginner/01-qtbase/07-event-system
[工作线程]: /beginner/01-qtbase/09-multithreading
[QProcess]: /beginner/01-qtbase/10-qprocess
