<!-- markdownlint-disable MD029 -->
<!-- 本页 19 步跨五个小节连续编号，正文引用了“第 1–3 步”“第 4 步”，各节列表不从 1 重数 -->

# 《Qt 6 图形界面编程》学习路线

您在阅读器里把字号调到 16 磅，点了“应用”。又试了试 20 磅，觉得字太大，便点了“取消”。再打开设置窗口，字号输入框里该是几磅呢？

您有一点 C++ 基础，咱们就可以用 Qt Widgets 把这个设置窗口做出来。咱们这 19 步里，安装、建工程和调试这三步都放在了[开发环境与工具](/develop/)里。实际建的工程叫 HelloQt，它的窗口里显示 `Hello, Qt 6!`。后面的 16 步是笔者从[《Qt 6 图形界面编程》](/gui/)里挑出来的。刚接触 Qt 6 的朋友，请从[零基础的图形界面路线](/gui/00-gui-bootstrap/01-hello-gui)读起。只有已经装好 Qt 6 并且手上有能跑的 HelloQt 工程的朋友，才可以跳过第 1–3 步的准备工作直接进入第 4 步。

您每做完一篇，就回到本页看下一条。“选读”挑您感兴趣的看，跳过也不影响后面的练习。

## 从一个空窗口开始

1. [安装桌面版 Qt](/develop/01-install-qt) 时，咱们给它选好配套的编译器和构建工具。
2. 用 [CMake 建起 HelloQt 工程](/develop/02-cmake-first-project)。运行程序，您会看到一个写着 `Hello, Qt 6!` 的窗口。
3. 在 [Qt Creator 里打断点调试](/develop/04-debug-in-qt-creator)，看看 HelloQt 的 `label` 变量里有什么，再到终端里重新编译这个工程。
4. 请您照[动手设计一个阅读器的设置窗口](/gui/00-gui-bootstrap/23-reader-settings)建出 reader-settings 的空窗口，再给窗口[添上预览文字和字号输入框](/gui/01-first-window/01-preview-and-font-size)。您试着调大字号，框里的数字变了，字却还是原来那么大。

## 改了字号，怎么让预览跟着变？

5. 咱们把输入框的[信号与窗口的槽连起来](/gui/01-first-window/02-first-signal-slot)。这回您输入 20，预览里的字就大了。
6. 再加一个[“增大字号”按钮](/gui/01-first-window/03-increase-button-and-logs)，点一下加两磅。到了上限 48 磅再点，按钮照样发出点击信号，可输入框里的数没变，日志里也就没有新的字号变化记录。

> **选读·手册与源码**　想知道信号发出以后，Qt 怎么找到该调用的槽？您可以沿着[《Qt 使用手册》的学习路线](/beginner/roadmap)，对照[信号与槽](/beginner/01-qtbase/02-signal-slot)里的例子。再沿着 [Qt 源码分析的阅读路线](/expert/roadmap)，跟着源码看 [activate 怎么调用槽](/expert/01-qtbase/02-signal-slot-internals-expert)。

7. 按钮是咱们用 `new` 创建的，怎么没写 `delete` 呢？顺着 [QObject 对象树](/gui/02-object-collaboration/01-who-owns-the-widgets)看看窗口对象销毁时，谁来释放这些控件。
8. 把字号调到 12 磅，在按钮上按住鼠标左键，移到按钮外面再松开。字号怎么没变呢？您对照日志看看[按下和点击的区别](/gui/02-object-collaboration/03-from-mouse-press-to-preview)。
9. 在[事件循环的实验](/gui/02-object-collaboration/04-event-loop-and-long-task)里，咱们把定时器的间隔设成 200 毫秒，再让主线程忙上三秒。请您看看第一条 `tick` 日志出现在什么时候。书里这次实验，程序启动约 3100 毫秒后才打印出第一条 `tick`。

> **选读·设备监视**　您可以试着[列出电脑上的串口，处理断线重连](/gui/20-devices-and-field-data/01-serialport-enumerate-reconnect)。手边没设备也能[重放串口样本](/gui/20-devices-and-field-data/02-serial-frame-parsing-replay)，看看程序怎样从接连收到的字节里认出一帧数据。

## 窗口拉宽了，哪里该跟着变宽？

10. 阅读器有[二十项设置](/gui/03-task-and-structure/04-find-frequent-settings)，您会挑哪几项，让人一打开窗口就能找到？
11. 试着调整[留白和对齐方式](/gui/04-type-color-order/01-whitespace-and-alignment)，让人一眼就看出哪行说明配哪个输入框。

> **选读·界面设计**　给您常用的窗口截个图，[照着画一份线框稿](/gui/03-task-and-structure/03-from-screenshot-to-wireframe)。再给列表行[配一组颜色](/gui/04-type-color-order/09-hue-lightness-chroma)，试试能不能分清鼠标停留的那一行和您选中的那一行。

12. 拖动窗口边框，看看多出来的空间分给了谁。咱们调一调[布局的伸缩比例](/gui/05-stretchable-window/01-preview-gets-the-extra-space)，让预览区多分一些。
13. 另开个小工程，比一比[输入框和滑杆](/gui/06-choosing-controls/06-spinbox-versus-slider)。您要的恰好是 16 磅，用哪个更顺手？要是想来回试试多大合适呢？
14. 做[键盘练习](/gui/07-input-and-accessibility/01-font-size-with-keyboard-only)时，咱们用做好伸缩布局、没加滑杆的设置窗口。请您只用 Tab 和方向键把字号从 12 磅调到 16 磅。
15. 改一改[焦点移动的顺序](/gui/07-input-and-accessibility/02-focus-tab-order-and-mnemonics)，再按 Tab，看看光标什么时候进到字号输入框里。

> **选读·自绘控件**　咱们先学[用 QPainter 画图](/gui/12-pixels-to-canvas/01-paint-event-and-qpainter)，再看看控件怎么向布局[报出自己需要的尺寸](/gui/05-stretchable-window/04-sizehint-minimum-and-sizepolicy)。接着画一条[用两个手柄选范围的滑杆](/gui/13-style-and-custom-widgets/05-custom-range-slider-size-negotiation)，试试窗口缩窄时，滑杆还能留出多少地方。

## 点了“取消”，字号该退到多少？

16. 给设置窗口[加上三个按钮](/gui/08-window-commands-dialogs/08-apply-ok-cancel-dialog)。点“应用”，当前字号就生效了，窗口还开着。点“确定”，咱们应用当前字号再关窗。点“取消”，就先恢复上次应用的字号，再关窗。
17. 对照日志看看[预览的字号和已应用的字号](/gui/08-window-commands-dialogs/09-preview-versus-applied-state)。您从 12 磅调到 20 磅，点“取消”，日志里会先出现 `preview: 20`，接着是 `preview: 12`，然后才是关窗的记录。

您另开一个窗口，调到 20 磅，点“确定”。这回 20 磅确实生效了，可重开窗口又是 12 磅。因为咱们只把 20 记在了原来的窗口对象里。

## 让阅读器记住上次应用的字号

18. 咱们用 [QSettings 保存字号](/gui/09-documents-and-files/01-persist-applied-font-size)，点“应用”时写进去，新建窗口时再读出来。

这回请您做一遍开头的实验。调到 16 磅点“应用”，再调到 20 磅点“取消”。重新打开设置窗口，您读到的应该是 **16 磅**。

笔者特意选了 16，因为默认值就是 12。要是您存了 12，重开又看到 12，就分不清程序到底读到了上次的设置，还是用了默认值。

您要是想退出程序再试，记得去掉演示代码在 `main` 开头清空旧设置的那一步。要不然，每次启动都会把上次存的字号清掉。

> **选读·文本编辑器**　您可以给阅读器搭一个[主窗口](/gui/08-window-commands-dialogs/01-qmainwindow-areas)，从[文件对话框里选一篇文章](/gui/09-documents-and-files/02-open-file-with-qfiledialog)读进来，再试试[纯文本和富文本编辑框](/gui/10-text-editing-and-search/01-plaintextedit-versus-textedit)各能保留哪些格式。

19. 请您[换台电脑从源码编译](/gui/18-test-compat-deliver/12-rebuild-on-another-machine)，用键盘再做一遍应用、取消和重开的实验。这篇用的是简版窗口，没加 `QSettings`，所以重开时看到 12 磅是正常的。

## 做完设置窗口，接下来读什么？

笔者建议您先挑一个自己想做的功能，再到[教材目录](/gui/)里找用得上的章节。比如，您可以把开头的字号实验[写成自动测试](/gui/18-test-compat-deliver/02-regression-test-for-cancel)，以后改了代码，跑一次就知道点“取消”后字号还能不能恢复到 16 磅。

要是您想自己做个相册，就从[照片列表里的数据该放在哪儿](/gui/11-views-of-one-dataset/01-qlistwidget-or-own-model)读起，等照片多了，再看看怎么[用线程池批量生成缩略图](/gui/16-interruptible-long-tasks/08-threadpool-thumbnails)。

## 换您来定，幻灯片什么时候换图？

咱们给相册加个调节幻灯片间隔的功能。一张照片已经放了 1 秒，您把间隔从 3 秒改成了 8 秒。

是再等 2 秒，下一张才用新间隔，还是让眼前这张放满 8 秒？也可以从改设置那一刻重新计时，再等 8 秒。请您先选定一种做法，写好程序，再拿秒表对一对。
