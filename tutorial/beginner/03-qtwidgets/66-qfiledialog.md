---
title: "QFileDialog：文件选择对话框"
description: "到目前为止我们聊了很多对话框——QMessageBox 弹提示、QInputDialog 要输入、QColorDialog 选颜色、QFontDialog 选字体。这些对话框的共同特点是：它们操作的都是内存中的数据，不涉及文件系统。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QFileDialog：文件选择对话框


## 1. 前言 / 每个桌面应用都绕不开的文件操作

到目前为止我们聊了很多对话框——QMessageBox 弹提示、QInputDialog 要输入、QColorDialog 选颜色、QFontDialog 选字体。这些对话框的共同特点是：它们操作的都是内存中的数据，不涉及文件系统。但现实世界中的应用几乎都要跟文件打交道——文本编辑器要打开和保存文件、图片查看器要加载图片、音频播放器要选择曲目、数据分析工具要导入 CSV。用户需要一种方式来告诉应用"我要操作哪个文件"，而 QFileDialog 就是 Qt 提供的标准文件选择方案。

QFileDialog 的定位很明确：它是一个让用户在文件系统中浏览并选择文件或目录的对话框。它封装了操作系统的原生文件选择器——在 Windows 上你看到的是 Explorer 风格的对话框，在 macOS 上是 Finder 风格的，在 Linux/KDE 上是 Dolphin 风格的，Linux/GNOME 上是 GTK 风格的。不管底层用的是哪套原生实现，QFileDialog 的 API 都是统一的，你只需要调用静态方法就能拿到用户选择的路径。

和前面几节介绍的对话框一样，QFileDialog 也提供了静态方法作为最快捷的入口——getOpenFileName 选一个文件、getOpenFileNames 选多个文件、getSaveFileName 保存文件、getExistingDirectory 选目录。四种操作对应四个静态方法，覆盖了文件选择的所有常见场景。除了基本的文件选择，QFileDialog 还支持文件类型过滤（让用户只看到 .txt 或 .png）、设置默认打开目录（让用户不用每次都从根目录开始翻找），以及创建自定义的文件对话框实例来实现更复杂的交互逻辑。

今天我们从五个方面展开。先看四个静态方法的基本用法，然后讨论 getOpenFileNames 多文件选择的场景，接着研究 setNameFilter 文件类型过滤，再看 setDirectory 设置默认打开目录，最后用一个综合练习把所有内容串起来。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QFileDialog 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QFileDialog、QStandardPaths、QFile、QTextStream、QApplication、QMainWindow、QPushButton、QLabel、QTextEdit、QListWidget 和 QVBoxLayout。

## 3. 核心概念讲解

### 3.1 四个静态方法：打开、保存、选目录

QFileDialog 提供了四个静态方法来覆盖最常见的文件选择场景。我们先逐个看一遍，理解每个方法的用途和参数含义。

getOpenFileName 用于让用户选择一个已存在的文件来"打开"。它的返回值是用户选择的文件路径（QString），如果用户点击了取消则返回空字符串。最简单的调用方式只需要传一个父窗口指针：

```cpp
QString path = QFileDialog::getOpenFileName(this);
if (!path.isEmpty()) {
    qDebug() << "选择了文件:" << path;
}
```

这种最简形式会使用操作系统的默认目录（通常是用户的主目录或者最近访问的目录）作为起始位置，对话框标题是系统默认的"Open"。在实际项目中我们通常会指定更多参数：

```cpp
QString path = QFileDialog::getOpenFileName(
    this,                       // 父窗口
    "选择要打开的文本文件",       // 对话框标题
    QDir::homePath(),           // 起始目录
    "文本文件 (*.txt);;所有文件 (*)");
    // 文件类型过滤器（下一节详细讲）
```

getSaveFileName 的用法和 getOpenFileName 几乎一样，区别在于它的语义是"保存"——对话框中显示的是"Save"按钮而不是"Open"按钮，并且如果用户选择了一个已经存在的文件，系统会弹出确认覆盖的提示。更重要的是，getSaveFileName 允许用户输入一个不存在的文件名——毕竟保存操作的意义就在于创建新文件或覆盖已有文件。如果你需要自动给文件名加上后缀（比如用户输入了 "report" 但你想要 "report.txt"），需要在拿到返回值后自己处理：

```cpp
QString path = QFileDialog::getSaveFileName(
    this, "保存文件",
    QDir::homePath() + "/untitled.txt",
    "文本文件 (*.txt)");

if (!path.isEmpty()) {
    // 确保文件名以 .txt 结尾
    if (!path.endsWith(".txt", Qt::CaseInsensitive)) {
        path += ".txt";
    }
    qDebug() << "保存到:" << path;
}
```

getExistingDirectory 用于选择目录而不是文件。这个方法返回用户选择的目录路径，典型应用场景包括设置导出目录、选择项目根目录、指定扫描路径等。它的参数比较少，因为不需要文件类型过滤：

```cpp
QString dir = QFileDialog::getExistingDirectory(
    this,
    "选择输出目录",
    QDir::homePath(),
    QFileDialog::ShowDirsOnly |
    QFileDialog::DontResolveSymlinks);
```

ShowDirsOnly 选项让对话框只显示目录不显示文件，DontResolveSymlinks 选项让符号链接保持为链接而不解析到真实路径。这两个选项是 getExistingDirectory 的标准搭配——你选目录的时候通常不需要看到文件，也不需要系统帮你解析符号链接。

所有四个静态方法都有一个共同特征：它们都是阻塞调用，会弹出一个模态对话框，用户操作完成后返回。这意味着你不需要处理对话框的生命周期、信号槽连接这些复杂的东西——一行调用、拿到结果、继续往下走。对于大多数场景，这已经足够了。

### 3.2 getOpenFileNames：一次选多个文件

getOpenFileNames 是 getOpenFileName 的多文件版本——它的返回值不是单个 QString，而是 QStringList，包含用户选择的所有文件路径。方法名末尾的 "Names" 就是这个意思。

```cpp
QStringList paths = QFileDialog::getOpenFileNames(
    this,
    "选择要处理的图片",
    QDir::homePath(),
    "图片文件 (*.png *.jpg *.jpeg *.bmp)");

if (!paths.isEmpty()) {
    qDebug() << "选择了" << paths.size() << "个文件:";
    for (const QString &path : paths) {
        qDebug() << "  " << path;
    }
}
```

多文件选择在文件管理类应用中非常常见——比如批量导入图片、批量转换格式、批量重命名。用户在文件选择对话框中可以通过 Ctrl+Click 逐个添加文件、Shift+Click 选择一个范围、Ctrl+A 全选，操作方式和操作系统的文件管理器完全一致。QFileDialog 本身不提供这些快捷键的文档——因为它直接调用的是操作系统的原生对话框，快捷键取决于用户的操作系统和桌面环境。

拿到 QStringList 之后，你需要注意的第一件事是判空。如果用户点击了取消，返回的是空的 QStringList 而不是包含空字符串的列表。所以用 isEmpty() 判断就够了，不需要遍历检查每个元素。

第二个需要注意的点是大文件列表的性能。如果用户选了几百个文件，你不能在主线程上对每个文件做耗时操作（比如计算哈希、读取全部内容）。正确的做法是把文件列表交给后台线程处理，同时在界面上显示进度。具体的进度汇报方案我们在下一节 QProgressDialog 中会详细讨论。

第三个点是文件路径的排序。getOpenFileNames 返回的列表顺序不一定和用户在对话框中选择的顺序一致——它通常按文件系统的默认顺序排列（字母序或者目录序）。如果你的应用需要保持用户选择的顺序，需要用自定义的文件选择界面替代静态方法。

### 3.3 setNameFilter：文件类型过滤

在前面两节的代码中你已经看到了过滤器参数的身影——那个分号分隔的字符串就是 setNameFilter 的语法。文件类型过滤在文件选择对话框中几乎是必用的功能——想象一下你在一个包含几千个文件的目录中选择一张图片，如果没有过滤器，你得在几千个文件中肉眼搜索 .png 和 .jpg 文件，效率极低。

过滤器的语法是 "描述 (通配符)"，多组过滤器之间用 ";;" 分隔：

```cpp
"文本文件 (*.txt);;图片文件 (*.png *.jpg);;所有文件 (*)"
```

每组过滤器由两部分组成：描述文字是用户在对话框的下拉菜单中看到的文字，通配符括号内是实际的匹配规则。通配符使用 glob 语法，支持 * 和 ? 通配符，多个扩展名用空格分隔。用户可以在对话框的下拉菜单中切换不同的过滤器组——比如先看文本文件，再看图片文件，最后看所有文件。

在使用静态方法时，过滤器通过参数直接传入。如果你使用 QFileDialog 的实例化方式，则需要调用 setNameFilter 方法：

```cpp
QFileDialog dialog(this);
dialog.setNameFilter("图片文件 (*.png *.jpg *.jpeg *.bmp)");
```

setNameFilter 只能设置一组过滤器。如果你需要多组过滤器（让用户切换），应该用 setNameFilters（注意末尾的 s）：

```cpp
QFileDialog dialog(this);
dialog.setNameFilters({
    "文本文件 (*.txt)",
    "C++ 源文件 (*.cpp *.h *.hpp)",
    "图片文件 (*.png *.jpg *.jpeg *.bmp)",
    "所有文件 (*)"
});
```

setNameFilters 接受一个 QStringList，每个元素的格式和静态方法的过滤器参数一样。对话框弹出后会显示一个下拉菜单，用户可以在这些过滤器之间切换。

这里有一个常见的坑需要提醒：过滤器中的通配符匹配是大小写不敏感的——"*.txt" 会同时匹配 "file.txt" 和 "file.TXT"。这在 Windows 上不是问题（文件系统本身不区分大小写），但在 Linux 上需要注意——虽然过滤器匹配不区分大小写，但最终的文件路径是区分大小写的。另外一个容易忽略的点是过滤器的括号格式——必须是英文半角括号，里面用空格分隔多个扩展名，括号外面不需要空格。格式写错了不会报错，但过滤器会失效——对话框会显示所有文件。

### 3.4 setDirectory：设置默认打开目录

每次打开文件选择对话框都从根目录或者用户主目录开始翻找，体验上非常糟糕——用户的工作文件通常集中在几个特定的目录中，如果对话框能记住上次打开的目录或者直接定位到合理的默认位置，操作效率会高很多。

QFileDialog 提供了 setDirectory 来设置对话框的初始目录。在使用静态方法时，初始目录通过第三个参数传入（你已经在前面的代码中看到了 QDir::homePath() 的用法）。使用实例化方式时，调用 setDirectory 方法：

```cpp
QFileDialog dialog(this);
dialog.setDirectory(QDir::homePath() + "/Documents");
```

setDirectory 接受一个 QString（目录路径），也接受一个 QDir 对象。如果指定的目录不存在，对话框会回退到系统默认目录——不会崩溃，也不会报错，只是静默地回退。所以在传入自定义路径之前，最好先检查目录是否存在：

```cpp
const QString targetDir = QDir::homePath() + "/Projects";
if (QDir(targetDir).exists()) {
    dialog.setDirectory(targetDir);
} else {
    dialog.setDirectory(QDir::homePath());
}
```

对于桌面应用，最常见的默认目录选择策略有三种。第一种是用 QStandardPaths 获取系统的标准目录——比如文档目录、下载目录、桌面目录、图片目录。QStandardPaths::writableLocation() 配合 QStandardPaths::StandardLocation 枚举可以获取这些标准路径：

```cpp
// 文档目录: /home/user/Documents 或 C:\Users\user\Documents
QString docDir = QStandardPaths::writableLocation(
    QStandardPaths::DocumentsLocation);

// 下载目录
QString downloadDir = QStandardPaths::writableLocation(
    QStandardPaths::DownloadLocation);

// 桌面目录
QString desktopDir = QStandardPaths::writableLocation(
    QStandardPaths::DesktopLocation);
```

第二种策略是记住上次操作的目录——把用户上次选择文件时的目录保存到 QSettings 中，下次打开对话框时直接定位到那个目录。这种方式对用户来说最自然，因为他连续操作的文件通常在同一个目录中。

第三种策略是根据文件类型推断合理的默认目录——比如打开图片时默认定位到图片目录，保存日志时默认定位到临时目录。这种策略通常和 QStandardPaths 配合使用。

在静态方法中，第三个参数就是初始目录。如果你传一个空字符串，QFileDialog 会使用操作系统的默认行为——通常是最近一次访问的目录。这个默认行为在大多数情况下已经够用了，所以很多项目选择不指定初始目录，直接传空字符串让系统自己决定。

## 4. 踩坑预防

第一个坑是路径中的中文和空格。在 Linux 上文件路径可能包含空格和中文，QFileDialog 返回的路径是正确的 QString，但如果你把这个路径传给外部程序或者某些 C 风格的文件 API，可能需要对路径做额外处理。Qt 的文件操作类（QFile、QDir、QTextStream）都完美支持中文路径和空格路径，所以只要你不离开 Qt 的文件 API 就不会有问题。

第二个坑是 getSaveFileName 不会自动添加文件后缀。用户在文件名输入框中输入 "report"，返回的路径就是 "/home/user/report" 而不是 "/home/user/report.txt"——即使用户选了 "文本文件 (*.txt)" 过滤器。过滤器只影响对话框中显示哪些文件，不影响最终返回的文件名。你必须在代码中手动检查并添加后缀。

第三个坑是静态方法无法设置 Options 中的部分选项。比如你想启用 DontUseNativeDialog 选项来使用 Qt 自己绘制的对话框（而不是系统原生对话框），静态方法无法做到——你必须实例化 QFileDialog 并调用 setOptions。不过在大多数情况下你应该使用原生对话框，因为它跟操作系统的风格一致，用户体验更好。只有在需要深度自定义对话框外观或行为时才考虑 DontUseNativeDialog。

第四个坑是文件路径的跨平台差异。QFileDialog 返回的路径在 Windows 上使用反斜杠（C:\Users\...），在 Linux/macOS 上使用正斜杠（/home/user/...）。Qt 内部的路径处理函数（QDir、QFile）都能正确处理两种分隔符，但如果你把路径写入配置文件或者通过网络发送，建议统一使用正斜杠——用 QDir::toNativeSeparators() 和 QDir::fromNativeSeparators() 做转换。

第五个坑是在 Linux 上没有原生文件对话框的回退行为。如果你的应用运行在一个没有桌面环境的 Linux 服务器上（纯终端模式），QFileDialog 的静态方法会回退到 Qt 自己绘制的对话框——但前提是 QApplication 的事件循环在运行。如果你在 QApplication 构造之前调用 QFileDialog，会直接崩溃。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，中央是一个 QTextEdit 用于显示文件内容，上方是工具栏按钮。"打开文件"按钮调用 QFileDialog::getOpenFileName 弹出文件选择对话框，过滤器限定为 "文本文件 (*.txt);;C++ 源文件 (*.cpp *.h);;所有文件 (*)"，用户选择文件后用 QFile 和 QTextStream 读取内容并显示到 QTextEdit 中。"批量打开"按钮调用 QFileDialog::getOpenFileNames 让用户选择多个文本文件，把所有文件名显示在窗口右侧的 QListWidget 中，用户点击 QListWidget 中的某个文件名时，QTextEdit 切换显示对应文件的内容。"保存文件"按钮调用 QFileDialog::getSaveFileName 弹出保存对话框，把 QTextEdit 的内容写入用户指定的文件，自动补全 .txt 后缀。"选择目录"按钮调用 QFileDialog::getExistingDirectory 让用户选择一个目录，然后在状态栏中显示该目录下的文件数量和子目录数量。

窗口标题显示当前打开的文件路径。打开文件的初始目录使用 QStandardPaths::DocumentsLocation，保存文件的初始文件名使用 "untitled.txt"。QTextEdit 设为只读模式。

提示：读取文件时用 QFile::ReadOnly 和 QTextStream，注意检查 QFile::open 的返回值。保存文件时用 QFile::WriteOnly。遍历目录用 QDir::entryInfoList 配合 QDir::Files 和 QDir::Dirs 过滤标志。

## 6. 官方文档参考链接

[Qt 文档 -- QFileDialog](https://doc.qt.io/qt-6/qfiledialog.html) -- 文件选择对话框类

[Qt 文档 -- QFileDialog::getOpenFileName](https://doc.qt.io/qt-6/qfiledialog.html#getOpenFileName) -- 打开文件静态方法

[Qt 文档 -- QFileDialog::getSaveFileName](https://doc.qt.io/qt-6/qfiledialog.html#getSaveFileName) -- 保存文件静态方法

[Qt 文档 -- QFileDialog::getExistingDirectory](https://doc.qt.io/qt-6/qfiledialog.html#getExistingDirectory) -- 选择目录静态方法

[Qt 文档 -- QFileDialog::getOpenFileNames](https://doc.qt.io/qt-6/qfiledialog.html#getOpenFileNames) -- 多文件选择静态方法

[Qt 文档 -- QStandardPaths](https://doc.qt.io/qt-6/qstandardpaths.html) -- 标准路径工具类

---

到这里，QFileDialog 的核心用法就全部讲完了。四个静态方法覆盖了文件选择的所有基本场景——getOpenFileName 打开单个文件、getOpenFileNames 批量选择、getSaveFileName 保存文件、getExistingDirectory 选择目录。setNameFilter 的过滤语法让用户只看到关心的文件类型，setDirectory 让对话框从合理的默认位置开始浏览，再加上 QStandardPaths 提供的系统标准目录，一套组合拳下来基本能覆盖日常文件操作的全部需求。

## 进阶：QFileDialog 进阶


对话框一家从 62 走到 65，静态族每位成员的便捷函数几只就数完了，QFileDialog 一出手就是四个兄弟，getOpenFileName、getSaveFileName、getExistingDirectory、getOpenFileNames，分量最重。笔者把 qfiledialog.cpp 从头读到尾，四千二百多行，读下来的印象是两只对话框住在同一个类名下，平台原生的一只，Qt 自己画的一只。走哪只、什么时候定、哪些设置在哪只身上会失效，答案都在构造与 setVisible 的几行代码里。

引用文件咱们交代清楚。主战场是 qfiledialog.cpp 与 qfiledialog.h（src/widgets/dialogs），界面骨架另有一份 qfiledialog.ui，讲预览面板时会用到。defaultSuffix 这类属性，本体在 gui 一侧的 qplatformdialoghelper.cpp。QFileDialogOptions 就定义在那里，讲保存场景时会下探一次。60 篇 QDialog 的 exec 模态语义本篇挂链不重讲，62 篇消息盒静态族的写法也不重讲。配套示例是一只四按钮演示窗口，完整玩法放结语。

### 静态四兄弟：每一个背后都是一只完整的对话框

咱们从静态函数看起。getOpenFileName（qfiledialog.cpp 第 2085-2099 行）自己不干活，转手调 getOpenFileUrl（第 2128-2153 行），后者把参数装进一只 QFileDialogArgs，mode 填 ExistingFile（第 2140 行），接着 `QAutoPointer<QFileDialog> dialog(new QFileDialog(args))`，构造、exec、取 selectedUrls 的第一项，出了作用域指针自动销毁（第 2143-2153 行）。getSaveFileName 同一条流水线（第 2427-2441 行），只是 getSaveFileUrl 把 mode 换成 AnyFile，再补一句 setAcceptMode(AcceptSave)，两处出处是第 2482 行与第 2487 行。getExistingDirectoryUrl 填 Directory（第 2580-2592 行），getOpenFileNames 则走 getOpenFileUrls 收一串回来，出处是第 2195-2209 行与第 2240 行。

所以静态函数与实例化的分野不在能力，静态函数内部造的就是一只完整实例，您传的 options 也从 args 构造函数原样进了 setOptions，出处是第 361-379 行。分野在生命周期：exec 一把就销毁，显示前调 setSidebarUrls 或 setProxyModel 的机会，静态函数不给您。还有一处默认值您留意，getExistingDirectory 的 options 实参默认是 ShowDirsOnly，出处见 qfiledialog.h 第 189-192 行，其余三兄弟默认空选项，示例里选择目录那个按钮显式传了 ShowDirsOnly 加 DontResolveSymlinks，等的就是这层差别。

### 原生与内置：构造时就分岔，DontUseNativeDialog 当场换路

QFileDialog 构造时，咱们跟着私有类的 init（qfiledialog.cpp 第 2910-2956 行）看它开头做什么：向平台要一名助手，`nativeDialogInUse = platformFileDialogHelper() != nullptr`，要到了就走原生，内置控件一个不建，要不到才 createWidgets（第 2920-2922 行）。真到显示时 setVisible 再核一遍，canBeNativeDialog 放行就试原生，平台那边没铺好就 createWidgets 兜底，Qt 内置的一套当场建起来（第 858-887 行）。

canBeNativeDialog（第 694-708 行）的否决清单咱们数一遍：全局属性 AA_DontUseNativeDialogs，控件属性 WA_DontShowOnScreen，还有选项 DontUseNativeDialog，任一条命中就回 false（第 699-703 行）。末尾还有一道类名比对，实例的类名与 QFileDialog 不完全一致，就回 false（第 707 行）。您要是继承了 QFileDialog，原生路从此对您关闭，strcmp 的比对结果替您做了主。

DontUseNativeDialog 平时怎么设？setOptions 里专门有一段：选项里带 DontUseNativeDialog，就把 nativeDialogInUse 置 false，紧接着 createWidgets（第 778-780 行）。所以示例的调用顺序是对的，setOption(DontUseNativeDialog, true) 一调，内置控件当场建好，后面的 setSidebarUrls 才有落点。setOption 的文档也叮嘱在案，选项要在改其他属性或显示之前设，晚了某些属性就不生效了（第 715-729 行）。Option 枚举一共七项（qfiledialog.h 第 47-56 行），本篇讲到了 DontUseNativeDialog、ShowDirsOnly、DontResolveSymlinks 与 DontConfirmOverwrite，剩下三项是 ReadOnly、HideNameFilterDetails、DontUseCustomDirectoryIcons，您查文档能见到同款处理。

### 双轨过滤：mimeTypeFilters 是 name filter 的翻译层

nameFilter 一侧咱们从写入端看。setNameFilter 收一整串用 `;;` 隔开的过滤描述，切成列表再交给 setNameFilters（qfiledialog.cpp 第 1371-1373 行）。setNameFilters（第 1417-1435 行）把列表做一次 simplified 清洗，然后写进 options。有一处您记一下，name filter 是进了 options 的，原生对话框也拿得到，后面讲侧边栏时会形成对照。内置控件这一路才有动作：喂给 fileTypeCombo，HideNameFilterDetails 开着时只显示括号前面的名字（qt_strip_filters 第 1380-1397 行），最后 useNameFilter(0) 选中第一项（第 1439 行）。文档另有一句提醒值得带上，`*.*` 不跨平台，无扩展名的文件如 Makefile 在有的对话框里匹配不上，想表达任意文件就写 `*`（第 1403-1408 行）。

mimeTypeFilters 一侧，setMimeTypeFilters（第 1565-1576 行）进门就把每个 MIME 类型交给 nameFilterForMime（第 1533-1545 行）：QMimeDatabase 查出 QMimeType，globPatterns 用空格连起来，comment 做显示名，拼成一条普普通通的 name filter，再调 setNameFilters。MIME 一侧没有自己的过滤引擎，它是站在 name filter 机制前面的翻译层，好处是扩展名清单不用您手抄，系统 MIME 数据库认得多少它就写出多少。文档里有个特例，application/octet-stream 翻出来就是 `All files (*)`，出处见第 1547-1562 行。副作用也写明了，调完 setMimeTypeFilters，nameFilters() 的返回值跟着变（第 1560-1562 行），两个接口读的是同一份名单。

### defaultSuffix：过滤器不会替您补扩展名

保存场景有个流传很广的误会：选了下拉里的 `Text files (*.txt)`，输入 notes，确认后拿到的路径自动带 .txt。笔者把内置实现的代码路径走了一遍，不补。您手输的名字走 typedFiles（第 1183-1217 行），它结尾把名单交给 addDefaultSuffixToFiles（第 1246-1271 行），而那个函数只认 defaultSuffix 属性，文件名里不含点才补一个点加后缀（第 1253-1255 行）。属性默认是空的，过滤器选了什么它一概不问。证据在 gui 一侧的 qplatformdialoghelper.cpp 第 410 行，QString defaultSuffix 默认构造为空。想补，自己 setDefaultSuffix 传 `txt`（第 1853-1857 行），文档说实参带前导点会被剥掉。

有一个动作倒是真的：保存模式下切换过滤器，useNameFilter 会把文件名里已有的扩展名替换成新过滤器第一个扩展名（第 3841-3851 行），notes.txt 切到 `*.json` 就变 notes.json。但前提是名字里本来有点，没有点的名字它不碰。咱们用一段伪代码把保存姿势立起来。

```cpp
// 伪代码：保存时自己保扩展名，selectedFilter 指针顺手收下用户选的过滤器
QString selectedFilter;
const QString path = QFileDialog::getSaveFileName(
    this, tr("保存"), QString(),
    tr("文本 (*.txt);;JSON (*.json)"), &selectedFilter);
// path 不含点时按 selectedFilter 补齐后缀，比赌对话框的默认行为可靠
```

### accept 的把关：文件不存在不关门，覆盖要问过您

内置实现的确认按钮按下后，accept（qfiledialog.cpp 第 2708-2797 行）按 FileMode 分三截把关。ExistingFile 与 ExistingFiles 一截：挨个查文件存在，不存在就弹 itemNotFound 的提示并且直接 return，对话框不关（第 2780-2790、2692-2700 行），您输错文件名想蒙混过去，窗是关不上的。选中的是个目录，它也不报错，当成导航钻进去（第 2791-2794 行）。AnyFile 一截管保存，目标已存在、又没开 DontConfirmOverwrite，就弹 itemAlreadyExists 问您要不要替换，QMessageBox 摆出 Yes 与 No，默认落在 No 上（第 2768-2776、2679-2690 行），替换要的是一次明确的 Yes。开了 DontConfirmOverwrite，问话整个跳过（第 2768 行）。Directory 一截最短，路径存在且真是目录就收下，不存在照旧 itemNotFound（第 2737-2751 行）。

这三截都只管内置实现，原生对话框的确认行为归平台管，qfiledialog.cpp 的代码够不着。咱们把边界记下，跨平台测试时它就在差异清单的头几行里。

### 侧边栏与预览：setSidebarUrls 在原生路上会被静默丢掉

对照来了。setNameFilters 写 options，原生拿得到，setSidebarUrls（第 401-406 行）只干一件事：内置控件在的时候把 URL 列表写进 qFileDialogUi->sidebar，nativeDialogInUse 为真时整个函数体直接跳过，一行警告都没有。sidebarUrls 同一套待遇，原生在用时返回一张空表（第 411-415 行）。原生助手那边也不是全无通道，helperPrepareShow 只有在 usingWidgets 的情况下才把侧边栏塞进 options（第 551-562 行），helperDone 在接受后把 options 里的写回控件（第 564-572 行），一来一回都建立在控件存在这个前提上。您把上头几段连起来读就明白，侧边栏是内置实现的私产，想在原生对话框上设置它，原生路径根本不读这些设置。

嵌预览面板的套路就顺理成章了：必须关掉原生路。界面骨架在 qfiledialog.ui 里写得明白，根布局是一枚 QGridLayout（第 19 行），中部一道 QSplitter（第 135 行），左边挂 QSidebar（第 148 行），右边 QStackedWidget 里装 listView 与 treeView 两个视图页，行号在第 180 行到第 228 行。咱们的做法是 setOption(DontUseNativeDialog, true) 之后用 findChild 摸到根布局，把预览面板作为新的一列加进去，currentChanged 信号驱动刷新，信号声明在 qfiledialog.h 第 147 行，文档在第 279-284 行。这个信号原生路上也有转发，私有类 initHelper 把平台助手的 currentChanged 接到 nativeCurrentChanged（第 542-543 行），但您自己造的 widget 塞不进系统管理的窗口，信号再勤快也没有落脚的地方。

该说清的另一面是，findChild 找内部布局是踩在私有实现上的做法，qfiledialog.ui 的结构 Qt 没承诺稳定，版本升级挪了位置，您那行 addWidget 就找不着北。稳妥的写法是找不到布局就退回一只普通对话框，预览功能静默缺席，别让主流程跟着受牵连。咱们给一段骨架。

```cpp
// 伪代码：给内置文件对话框嵌一块预览面板
dialog->setOption(QFileDialog::DontUseNativeDialog, true);   // 内置控件当场建好
auto* grid = dialog->findChild<QGridLayout*>();              // 摸 qfiledialog.ui 的根布局
if (grid) {
    auto* preview = new ImagePreview(dialog);
    grid->addWidget(preview, 0, grid->columnCount(),
                    grid->rowCount(), 1);                    // 挂到最右侧新列
    connect(dialog, &QFileDialog::currentChanged, this,
            [preview](const QString& path) { preview->show(path); });
}
```

### 上回逛到的目录：QSettings 里那份 QtProject/FileDialog

有种说法是静态函数每次都从默认目录起步，想把上次的目录留下来得实例化自己存。笔者翻到的实情相反。私有类的 init 在构造时就读 QSettings（UserScope，组织名 QtProject，组名 FileDialog），把 lastVisited、viewMode、shortcuts、history 一并恢复（第 2910-2941 行，restoreFromSettings 第 2826-2861 行）。析构函数再调 saveSettings 写回，出处是第 373-378 行与第 2803-2824 行。而 lastVisitedDir 是一只进程级静态 QUrl（Q_GLOBAL_STATIC 在第 57 行，赋值点第 593、3960 行），同进程里几只对话框共享，跨进程重启靠 QSettings 续上。所以您什么都不传，弹出来的多半就是上回逛到的目录，程序重启了也一样。

想要每次都从固定目录起步，办法是把 dir 实参传足，静态函数与构造函数都收这个参数（qfiledialog.h 第 159-165 行），或者实例化之后 setDirectory（qfiledialog.cpp 第 925 行）。再顺一句，saveSettings 记的键里还有 sidebarWidth 与 treeViewHeader（第 2803-2813 行），用户拖过的侧边栏宽度和列头布局它也存。存的位置不在您应用的 QSettings 里，Qt 把它们私底下记在 QtProject 名下。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QFileDialog](https://doc.qt.io/qt-6/qfiledialog.html) -- 文件对话框类，静态函数族与选项、属性的定义处

[Qt 文档 · QMimeType](https://doc.qt.io/qt-6/qmimetype.html) -- MIME 类型查询，setMimeTypeFilters 的数据来源

[Qt 文档 · QSettings](https://doc.qt.io/qt-6/qsettings.html) -- 对话框记忆的存放机制，组织名 QtProject

[Qt 文档 · QUrl](https://doc.qt.io/qt-6/qurl.html) -- 侧边栏与 Url 系静态函数共用的地址类型

---

62 起步的这套静态便捷函数到本篇收官，下一站 [3.67 QProgressDialog 进阶](67-qprogressdialog)。它跟本篇走的是两条路，文件对话框等用户表态，进度对话框跟着长任务跑表，任务预计够慢它才肯露面，那边等咱们。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/66-qfiledialog-advanced/，可执行文件 66-qfiledialog-advanced）。四枚按钮挨个点。Open File (with filters) 弹出的框，过滤器下拉摆着 Images、Text files、All files 三项，出处见 file_dialog_demo.cpp 第 60-63 行，选中文件后路径回显在 Result 标签。Save File 里输入一个不带点的名字比如 notes，若弹出来的是 Qt 内置实现，Result 里的路径就是裸的，defaultSuffix 没设，过滤器也没补，defaultSuffix 一节的说法当场应验。Select Directory 传了 ShowDirsOnly 与 DontResolveSymlinks（第 96 行），框里只列目录。Open File (Qt Dialog) 强制内置实现（第 110 行），侧边栏多出 /tmp 与主目录两条快捷（第 114-117 行），跟头一枚按钮弹出的框并排一比，两条路的差别就摆在您眼前，若头一枚弹的是系统原生长相，这一枚就是朴素得多的 Qt 画框。

完成标准照旧。静态四兄弟各自把 FileMode 设成什么，谁还多设了 AcceptSave，您说得出。构造时原生与内置怎么分岔，哪三个条件能否决原生，子类为什么回不去原生，您讲得明。保存时扩展名谁补谁不补，您分得清。侧边栏设置在原生路上落在哪里，您答得上。
