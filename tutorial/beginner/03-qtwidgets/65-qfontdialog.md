---
title: "QFontDialog：字体选择对话框"
description: "上一节我们聊了 QColorDialog，用户选颜色用的。这一节轮到 QFontDialog——让用户选字体。这两个对话框在文本编辑器、绘图工具、排版软件中几乎总是成对出现：先选字体决定文字长什么样，再选颜色决定文字是什么颜色。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QFontDialog：字体选择对话框


## 1. 前言 / 字体选择是文本编辑类工具的刚需

上一节我们聊了 QColorDialog，用户选颜色用的。这一节轮到 QFontDialog——让用户选字体。这两个对话框在文本编辑器、绘图工具、排版软件中几乎总是成对出现：先选字体决定文字长什么样，再选颜色决定文字是什么颜色。

和 QColorDialog 一样，QFontDialog 也提供了一个静态方法 getFont()，一行代码弹出一个字体选择对话框，用户选完字体后返回一个 QFont 对象。但字体选择比颜色选择要复杂一些——字体不是一个单一的数值，它包含字体族（family）、字号（point size）、粗细（weight）、是否斜体（italic）、是否带下划线（underline）、是否带删除线（strikeout）等多个属性。QFontDialog 把这些属性全部打包到了一个对话框中，用户可以在一个界面里同时调整所有属性，最后返回一个完整的 QFont。

除了基本的字体选择之外，QFontDialog 还支持通过 setCurrentFont 设置初始预选字体，让用户在已有字体的基础上做微调而不是从零开始选；通过 currentFontChanged 信号实现实时预览，用户在调整字体时目标文本就跟着变化，不需要反复打开关闭对话框；通过字体过滤机制限制可选字体的范围，比如只显示等宽字体或者只显示中文字体，避免用户在几百个字体中大海捞针。

今天我们从四个方面展开。先看 getFont 静态方法的基本用法，然后讨论 setCurrentFont 设置初始预选字体的方式，接着研究通过 currentFontChanged 信号实现实时预览，最后看看如何通过 QFontDatabase 过滤可选字体范围。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QFontDialog 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QFontDialog、QFont、QFontDatabase、QApplication、QMainWindow、QPushButton、QLabel、QVBoxLayout、QHBoxLayout、QTextEdit 和 QFrame。

## 3. 核心概念讲解

### 3.1 getFont 静态方法：一行代码选字体

QFontDialog::getFont() 弹出一个模态的字体选择对话框，用户在其中选择字体族、字号、样式（普通/粗体/斜体/粗斜体）后，点击 OK 返回 QFont 对象。getFont 有两个重载版本，最常用的版本接受一个 bool* 参数来返回用户是否点击了 OK。

```cpp
bool ok = false;
QFont font = QFontDialog::getFont(&ok, this);

if (ok) {
    qDebug() << "用户选择了:" << font.family()
             << "字号:" << font.pointSize();
    setTextFont(font);
}
```

另一个重载版本允许你指定初始字体——对话框弹出时会预选这个字体：

```cpp
bool ok = false;
QFont initialFont("Microsoft YaHei", 12);
QFont font = QFontDialog::getFont(
    &ok, initialFont, this, "选择标题字体");

if (ok) {
    setTitleFont(font);
}
```

getFont 的参数依次是：bool 指针（接收用户是否确认）、初始字体、父窗口、对话框标题。其中对话框标题参数是可选的，不传的话默认是"Select Font"或者"选择字体"（取决于系统语言）。

这里有一个需要注意的地方：getFont 的 bool 参数不是可选的。如果你不关心用户是确认还是取消，也必须传入一个 bool 变量。你不能传 nullptr——虽然文档说可以传 nullptr，但为了代码的清晰性，建议总是检查返回值。原因和 QColorDialog::getColor 的 isValid() 一样——你不检查的话，用户取消操作后你的代码可能会用默认字体覆盖掉用户之前的设置。

当用户点击 Cancel 时，ok 为 false，返回的 QFont 是初始字体（如果指定了的话）或者应用的默认字体。所以即便用户取消了，返回的 QFont 也是有效的——你可以安全地使用它，但逻辑上你不应该用这个值去覆盖任何东西。

### 3.2 setCurrentFont：设置初始预选字体

getFont 的重载版本已经支持传入初始字体。但当你使用 QFontDialog 的实例化方式（而不是静态方法）时，需要通过 setCurrentFont 来设置初始预选字体。这个功能在"修改已有字体"的场景中非常重要——用户打开字体选择器时看到的应该是当前的字体设置，而不是某个默认值，这样用户可以在现有基础上做微调。

```cpp
QFontDialog dialog(this);
dialog.setWindowTitle("选择正文字体");
dialog.setCurrentFont(m_textEdit->currentFont());

if (dialog.exec() == QDialog::Accepted) {
    QFont selectedFont = dialog.selectedFont();
    m_textEdit->setCurrentFont(selectedFont);
}
```

setCurrentFont 接受一个 QFont 参数。对话框弹出后，字体族列表会滚动到当前字体族所在位置，字号滑块会停在当前字号上，样式选项（粗体、斜体）也会按照当前字体的设置来勾选。这种"所见即所得"的初始状态让用户的操作更加顺畅——特别是当用户只是想把字号从 12 调到 14 的时候，他不需要从几百个字体族中重新找到当前正在用的那个。

selectedFont() 返回用户最终选择的字体。这个方法和 currentFont() 的区别在于：selectedFont() 返回的是用户点击 OK 时的字体（只在 exec() 返回 Accepted 后有效），而 currentFont() 返回的是对话框中当前显示的字体（在对话框还打开时就有效，适合配合 currentFontChanged 信号使用）。

如果你用 getFont 静态方法，初始字体通过第二个参数传入就行了，效果和 setCurrentFont 一样。静态方法内部就是调用 setCurrentFont 来设置初始字体的。选择静态方法还是实例化方式，取决于你是否需要更多的控制——比如设置选项、连接信号、设置自定义按钮文字。

### 3.3 currentFontChanged 信号：实时预览字体变化

和 QColorDialog 的 currentColorChanged 一样，QFontDialog 也提供了 currentFontChanged 信号，在用户修改对话框中的字体设置时不断发射。你可以连接这个信号来实现实时预览——用户在字体选择器中滚动字体列表、调整字号、切换粗体斜体时，目标文本的字体就跟着实时变化。

```cpp
class FontPickerWindow : public QMainWindow
{
    Q_OBJECT
public:
    FontPickerWindow()
    {
        m_textEdit = new QTextEdit(this);
        m_textEdit->setPlainText(
            "The quick brown fox jumps over the lazy dog.\n"
            "-font-");
        setCentralWidget(m_textEdit);

        // 创建工具栏按钮来触发字体选择
        auto *toolbar = addToolBar("格式");
        auto *fontAction = toolbar->addAction("选择字体");
        connect(fontAction, &QAction::triggered,
                this, &FontPickerWindow::onFontDialog);
    }

private:
    void onFontDialog()
    {
        if (!m_fontDialog) {
            m_fontDialog = new QFontDialog(this);
            m_fontDialog->setOption(
                QFontDialog::NoButtons);
            m_fontDialog->setCurrentFont(
                m_textEdit->currentFont());

            connect(m_fontDialog,
                    &QFontDialog::currentFontChanged,
                    this,
                    &FontPickerWindow::onFontChanged);
        }

        m_fontDialog->show();
        m_fontDialog->raise();
    }

    void onFontChanged(const QFont &font)
    {
        // 实时更新文本编辑器的字体
        m_textEdit->setCurrentFont(font);
    }

    QTextEdit *m_textEdit = nullptr;
    QFontDialog *m_fontDialog = nullptr;
};
```

和 QColorDialog 的实时预览模式一样，我们使用了 QFontDialog::NoButtons 选项去掉 OK/Cancel 按钮，配合 show()（非模态）而不是 exec()（模态）来显示对话框。这样对话框就像一个浮动的字体调整面板——用户可以一边编辑文字一边调整字体。

currentFontChanged 的触发频率比 currentColorChanged 低一些——它只在用户执行以下操作时触发：点击字体族列表中的某个字体、修改字号输入框的值、点击粗体/斜体/下划线/删除线按钮。这些操作不像拖动 HSV 色轮那样连续触发，所以通常不需要防抖。

但有一个例外：当用户在字体族列表中使用键盘上下键快速滚动时，currentFontChanged 会在每次按键时触发。如果你的预览操作涉及复杂的文本排版计算（比如整个文档重新分页），这种快速连续触发可能会导致短暂的卡顿。解决方式和颜色选择一样——用 QTimer 防抖，延迟 100 毫秒左右再更新预览。

另一个值得注意的信号是 fontSelected，它在用户最终点击 OK 时触发（只触发一次）。如果你需要同时处理"实时预览"和"最终确认"两种逻辑——比如实时预览只更新当前选中文字的字体，最终确认时更新整个文档的默认字体——可以同时连接 currentFontChanged 和 fontSelected。

### 3.4 过滤可选字体范围

系统上安装的字体可能多达几百种——中文字体、英文字体、日文字体、等宽字体、衬线字体、无衬线字体、装饰性字体、符号字体……如果用户只需要选择一个"代码编辑器字体"，那他只需要看到等宽字体，其他几百个字体都是干扰。QFontDialog 本身没有提供字体过滤的接口——没有 setFontFilter() 这样的方法——但我们可以通过 QFontDatabase 来实现自定义的字体选择方案。

QFontDatabase 提供了查询系统字体的能力。你可以用它来获取所有字体族的列表，然后根据字体的属性（是否等宽、是否支持中文、是否是符号字体等）来过滤出你需要的子集。

```cpp
QFontDatabase fontDb;
const QStringList allFamilies = fontDb.families();

// 过滤出等宽字体
QStringList monoFamilies;
for (const QString &family : allFamilies) {
    if (fontDb.isFixedPitch(family)) {
        monoFamilies.append(family);
    }
}

// monoFamilies 就是你需要的等宽字体列表
// 比如: "Courier New", "Consolas", "Monaco",
//        "Source Code Pro", "JetBrains Mono" 等
```

fontDb.families() 返回系统上所有可用的字体族名称。fontDb.isFixedPitch(family) 判断某个字体族是否是等宽字体——等宽字体中每个字符占用的宽度相同，非常适合代码编辑器和终端模拟器。

拿到过滤后的字体列表后，你有两种方式来使用它。第一种是放弃 QFontDialog，自己用 QComboBox + QSpinBox + QCheckBox 搭建一个自定义的字体选择面板，只包含过滤后的字体。这种方式最灵活，但需要你手动实现字体预览、样式选择等功能——工作量不小。

第二种方式更取巧：利用 QFontDialog 的子类化或者样式提示来限制显示范围。不过坦率讲，QFontDialog 没有提供公开的接口来直接过滤字体族列表。如果你确实需要在 QFontDialog 中只显示特定字体，唯一的办法是通过 QFontDatabase 的 writingSystem 参数来缩小范围：

```cpp
QFontDatabase fontDb;
// 只获取支持简体中文的字体
QStringList cnFamilies =
    fontDb.families(QFontDatabase::SimplifiedChinese);
```

families() 的参数是 QFontDatabase::WritingSystem 枚举，包括 Latin、SimplifiedChinese、Japanese、Arabic、Cyrillic 等几十种书写系统。传入特定的书写系统后，返回值只包含支持该书写系统的字体族。这虽然不是精确的"只显示等宽字体"，但对于"只显示中文字体"或者"只显示日文字体"的需求来说是够用的。

如果你需要更精确的过滤——比如"只显示等宽字体并且支持中文"——那就只能自定义字体选择面板了。一个实用的方案是用 QComboBox 显示过滤后的字体列表，配合一个 QTextEdit 作为预览区域，用户在 QComboBox 中选择字体时实时更新预览。这个方案比 QFontDialog 简单很多，而且在特定场景下（比如代码编辑器的字体设置）用户体验更好——因为用户不需要在几百个字体中大海捞针，只看到他关心的等宽字体。

## 4. 踩坑预防

第一个坑是忽略 getFont 的 bool 返回值。当用户点击 Cancel 时，ok 为 false，返回的 QFont 是初始字体或默认字体。如果你不检查 ok 就直接使用返回值，用户取消操作后你的代码可能用默认字体覆盖掉用户之前的设置。在"修改字体"的场景中这尤其危险——用户本来用了精心调好的字体，手滑打开了字体选择器然后点了取消，结果字体被重置了。

第二个坑是字体族名称的平台差异。同一个字体在不同操作系统上的名称可能不同——比如微软雅黑在 Windows 上叫 "Microsoft YaHei"，在 Linux 上可能没有这个字体。如果你的代码中硬编码了字体族名称（比如用于 setCurrentFont 的默认值），需要做好跨平台兼容——用 QFontDatabase::families() 检查字体是否存在，不存在就用 fallback 字体。

第三个坑是 pointSize 和 pixelSize 的混淆。QFont 有两种设置字号的方式：setPointSize() 和 setPixelSize()。QFontDialog 使用的是 pointSize（磅值，跟 DPI 无关），但有些场景下你可能习惯用 pixelSize（像素值，跟 DPI 相关）。两者不能同时使用——设置了其中一个，另一个会被设为 -1。从 QFontDialog 拿到字体后，如果你需要用 pixelSize，需要手动转换。

第四个坑是 QFontDialog::NoButtons 配合非模态显示时的生命周期管理。如果你用 show() 显示了一个 QFontDialog，用户关闭主窗口时如果 QFontDialog 还开着，它会被自动销毁（因为它的 parent 是主窗口）。但如果你的代码中保存了 QFontDialog 的指针并且在主窗口析构后试图访问它，就会崩溃。建议在主窗口的析构函数或者 closeEvent 中检查并清理 QFontDialog 实例。

第五个坑是 isFixedPitch 的判断结果不一定准确。某些字体的等宽属性元数据不正确——它们声称自己是等宽的但实际上不是，或者反过来。如果你需要严格的等宽判断，可能需要通过 QFontMetrics 逐字符测量宽度来验证。

## 5. 练习项目

我们来做一个综合练习：创建一个 QMainWindow 应用，中央是一个 QTextEdit，上方是工具栏按钮。"选择字体"按钮调用 QFontDialog::getFont() 弹出模态字体选择对话框，初始字体为当前 QTextEdit 的字体，用户确认后更新 QTextEdit 的字体。"实时预览"按钮创建一个非模态的 QFontDialog 实例，设置 NoButtons 选项，连接 currentFontChanged 信号到 QTextEdit 的 setCurrentFont 槽——用户在字体选择器中调整时，QTextEdit 的字体实时变化。"等宽字体"按钮弹出一个自定义的 QDialog，其中包含一个只列出等宽字体的 QComboBox（通过 QFontDatabase::isFixedPitch 过滤）、一个字号 QSpinBox（范围 8~72）、粗体和斜体两个 QCheckBox，以及一个预览标签用选中的字体显示示例文字。用户在自定义对话框中调整任何设置时，预览标签的字体实时更新。

QTextEdit 的初始文本包含多行内容，既有英文也有中文，方便用户观察不同字体的效果。初始字体设为 "Microsoft YaHei" 12pt（Linux 上 fallback 到系统默认字体）。

提示：等宽字体对话框通过 QFontDatabase::families() 获取所有字体，然后用 isFixedPitch 过滤。自定义对话框的信号连接使用 QComboBox::currentTextChanged、QSpinBox::valueChanged 和 QCheckBox::stateChanged 来实时更新预览。

## 6. 官方文档参考链接

[Qt 文档 -- QFontDialog](https://doc.qt.io/qt-6/qfontdialog.html) -- 字体选择对话框类

[Qt 文档 -- QFontDialog::getFont](https://doc.qt.io/qt-6/qfontdialog.html#getFont) -- 获取字体静态方法

[Qt 文档 -- QFont](https://doc.qt.io/qt-6/qfont.html) -- 字体类

[Qt 文档 -- QFontDatabase](https://doc.qt.io/qt-6/qfontdatabase.html) -- 字体数据库查询

[Qt 文档 -- QFontDatabase::WritingSystem](https://doc.qt.io/qt-6/qfontdatabase.html#WritingSystem-enum) -- 书写系统枚举

---

到这里，QFontDialog 的核心用法就全部讲完了。getFont 静态方法一行代码完成最基本的字体选择，setCurrentFont 让用户在已有字体的基础上做微调，currentFontChanged 信号实现了实时预览的流畅体验，QFontDatabase 提供了字体过滤的能力让你可以根据业务需求缩小可选范围。这三层能力——静态方法处理简单场景、实例化加信号处理交互场景、QFontDatabase 过滤处理定制场景——覆盖了字体选择从简单到复杂的全部需求。

## 进阶：QFontDialog 进阶


60 篇读 QDialog 与按钮盒的接线时，咱们点过一处细节，Qt 自家的 QFontDialog 在 qfontdialog.cpp 第 283 行手写了 connect(buttonBox, &QDialogButtonBox::accepted, q, &QDialog::accept)，本篇就顺着它往下读。论家门，QFontDialog 与 QColorDialog 是一路的，静态便捷函数加 Option 集，getFont 对应 getColor，FontDialogOption 对应那一套颜色选项。差别在数据形状：颜色是一组数值，字体是一叠元数据，family、style、size、删除线、下划线各占一格，所以 QFontDialog 肚子里装的是一台现场组装的小型字体浏览器，数据全部来自 QFontDatabase，拾色板在这里没有对应物。把它读明白，等宽过滤、书写系统过滤、getFont 的返回行为，入门篇没展开的问题全有出处。

引用文件咱们交代清楚。主战场是 Qt 6.9.1 的 QFontDialog 源码（qfontdialog.cpp 与 qfontdialog.h，src/widgets/dialogs），字体数据一侧还会进 qfontdatabase.cpp 与 qfontdatabase.h（src/gui/text）查证。入门篇的 getFont 基本用法不重讲，60 篇讲过的 exec 与 open 模态语义也不重讲。配套示例是一只静态函数与对话框对象两种拿字体方式并开的演示窗口，完整玩法放结语。

### 一台现场组装的字体浏览器：三张列表、两只勾选框、一条样张

咱们翻出生记录。私有类的 `init`（qfontdialog.cpp 第 136-299 行）把界面一次装齐：family 与 style 各配一只只读 QLineEdit 加一只 QFontListView，字号栏 sizeEdit 挂 QIntValidator(1, 512)，手输也出不了圈（第 168 行）。Effects 组里是删除线与下划线两只勾选框（第 179-184 行），Sample 组里一条居中的 QLineEdit 当样张，初始文字 “AaBbYyZz”，注释特意写明不走 tr()，因为这行字挑的就是字符本身（第 186-193 行）。窗口起手 500 乘 360（第 289 行），角落的拖拽手柄也开着（第 140 行）。

样张的地位比它看上去的高。currentFont() 在非原生路径上读的就是 sampleEdit->font()（第 798-807 行），咱们浏览时换 family、换 style、换字号，最后都汇到 updateSample 里拼一只新 QFont，QFontDatabase::font(family, style, pSize) 加上两只勾选框的删除线与下划线（第 625-636 行），再把字体设给样张。设字体时还有一道判断，新字体与样张手里的一样，currentFontChanged 一声不吭，不同才发（第 639-646 行）。

按钮盒的接线就是 60 篇点过的那两行。init 造出 QDialogButtonBox（第 278-279 行），加 Ok 之后写 connect(buttonBox, &QDialogButtonBox::accepted, q, &QDialog::accept)（第 283 行），Ok 顺手设成默认钮（第 284 行），再加 Cancel，把 rejected 接到 reject（第 286-287 行）。键盘行为归 eventFilter 管：光标在 sizeEdit 里按上下与翻页键，按键事件被转交给字号列表，列表替您翻（第 389-401 行），光标在 family 或 style 列表里按回车，对话框当场 accept 关闭（第 402-407 行）。

样式列表还有一处换词重试，笔者读着觉得贴心。setCurrentFont 带来的样式名在列表里找不到时，updateStyles 拿名字做替换再搜一轮，Italic 换 Oblique、Regular 换 Normal，四个方向各试一遍（第 550-568 行）。字体厂起名没有统一标准，Qt 用四个替换把常见别名兜住。

### MonospacedFonts 不是魔法：updateFamilies 里的两对掩码

FontDialogOption 全集六枚，值在 qfontdialog.h 第 27-34 行：NoButtons 0x00000001，DontUseNativeDialog 0x00000002，ScalableFonts 0x00000004，NonScalableFonts 0x00000008，MonospacedFonts 0x00000010，ProportionalFonts 0x00000020。笔者提醒您留意 NonScalableFonts，本篇源稿只数了五枚，显示不可缩放字体的那一枚被漏了。

过滤的执行点在 updateFamilies（qfontdialog.cpp 第 444-521 行）。函数进门把选项分成两对掩码，scalableMask 是 ScalableFonts 加 NonScalableFonts，spacingMask 是 ProportionalFonts 加 MonospacedFonts（第 450-451 行），接着遍历 QFontDatabase::families(writingSystem)，拿全量字体族（第 455 行）。掩码只亮一位时才动过滤：ScalableFonts 单亮，isSmoothlyScalable 不达标的跳过，MonospacedFonts 单亮，isFixedPitch 不达标的跳过（第 460-467 行）。两位一起亮等于掩码全开，过滤整段跳过，咱们想恢复全量列表，把选项清空比凑齐两位更直白。isPrivateFamily 标记的私有字体族一律不进列表（第 457-458 行），isFixedPitch 的实现在 qfontdatabase.cpp 第 1533-1546 行，读的是字体库里每个 family 自带的 fixedPitch 位。

列表装好后咱们再看一道兜底匹配。setCurrentFont 带进来的字体族在过滤后的列表里选不中时，updateFamilies 按 family 同名、foundry 同名逐级让步，再拿 helvetica 与应用当前字体垫底（第 484-514 行），保证列表里总有一项亮着。

平台边界咱们按文档读。枚举文档写明过滤选项可能在个别平台不被支持，文档举的例子是 Mac，而 Windows 与 Linux 上走的非原生对话框，回回都支持（qfontdialog.cpp 第 832-834 行），DontUseNativeDialog 的说明也只针对 Mac 上的 Apple 字体面板，别的平台没提（第 837-838 行）。本篇源稿说 Windows 原生对话框会静默忽略 MonospacedFonts，还配了一道 Windows 上的调试题，笔者在源码与文档里都找不到支撑，Windows 与 Linux 走的本来就是非原生实现，六枚选项原样生效，那道题不成立。

设置时机也有一条，您记一下。options 的属性文档写明要在显示前设置，显示中途改不保证当场生效（第 878-880 行）。setOptions 里顺手管了一件事，NoButtons 亮起时按钮盒整个藏掉（第 892 行）。

### 书写系统过滤是内置的：左下角的下拉框已经替咱们装好了

源稿用了半节讲想按支持中文过滤就得自己拿 QFontDatabase 搭面板，咱们翻 init 能翻出反例。非原生 QFontDialog 的左下角，自带一只 Writing System 下拉框（qfontdialog.cpp 第 196 行），init 遍历 QFontDatabase::WritingSystem 枚举，拿 writingSystemName 逐项填进去，名字为空就停（第 223-229 行）。私有类构造时把书写系统默认成 QFontDatabase::Any（第 76-77 行），正对下拉框的第一项。

选中哪一项，writingSystemHighlighted 接手：下拉框序号直接转成 WritingSystem（第 651-653 行），样张文字换成 writingSystemSample 给那套文字备的样张（第 654 行），再重跑 updateFamilies，families(writingSystem) 换了参数，字体族列表当场收窄（第 455、655 行）。咱们想只看支持简体中文的字体，在下拉框里挑中简体中文那一项就完事，一行自建代码都不用写。同一个查询咱们代码里也能直接用，QFontDatabase::families 是 public static，定义在 qfontdatabase.h 第 85 行。咱们写一行 QFontDatabase::families(QFontDatabase::SimplifiedChinese)，拿到的列表与对话框内部用的是同一份。

样张文字有个笔者对着源码数过才知道的小机关。init 摆的样张是 “AaBbYyZz”（qfontdialog.cpp 第 193 行），writingSystemSample 给 Any 与 Symbol 备的样张，却是 “AaBbzZ”（qfontdatabase.cpp 第 2091-2094 行）。咱们把下拉框切到 Cyrillic 再切回 Any，样张就从 AaBbYyZz 变成 AaBbzZ，没有谁手滑，切换前后样张来自两个不同的赋值来源。

边界也提醒您一句。书写系统下拉框是非原生实现的东西，macOS 的原生字体面板上没有它，六枚过滤选项同理（qfontdialog.cpp 第 832-838 行）。

### getFont 的返回链：ok 为真不等于用户做了选择

两只静态重载在 qfontdialog.h 第 58-60 行，带 initial 与不带，不带的内部用默认构造的 QFont 当 initial，出处 qfontdialog.cpp 第 352-356 行。私有实现共用一套（第 358-375 行）：QAutoPointer 拿住对话框（第 361 行），setOptions、setCurrentFont、设标题挨个做完再 exec（第 362-367 行），ok 指针非空就按 exec 的结果填写（第 368-369 行），结果为真返回 selectedFont()，为假返回 initial（第 370-374 行）。用户取消时，带 initial 的重载退回 initial，不带的退回 Qt 默认字体，两只重载的文档注释各自写明（第 313-320、341-347 行），咱们要紧的还是把 ok 标志查到位，别把取消交回的原字体当新选择用。

咱们停在 done 的两岔（第 982-1001 行）。Accepted 岔上 selectedFont 存下来、fontSelected 发出（第 985-991 行），Rejected 岔上，selectedFont 被清成默认构造的 QFont，值是空的（第 993 行）。把返回判定与 Rejected 岔连起来读，会看出一条怪链，源码咱们原样摘下来。

```cpp
// Qt 6.9.1 的 QFontDialog 源码（qfontdialog.cpp）
int ret = (dlg->exec() || (options & QFontDialog::NoButtons));
if (ok)
    *ok = !!ret;
if (ret && bool(dlg)) {
    return dlg->selectedFont();
} else {
    return initial;
}
```

咱们把 NoButtons 传给 getFont 会怎样。按钮盒被藏掉（第 892 行），Esc 与关窗都走 Rejected，selectedFont 随之清成默认 QFont（第 993 行）。回车不受影响，光标在 family 或 style 列表按回车照样 accept，init 末尾还把初始焦点给了 familyList，出处 setFocus 第 296 行。可摘录里第一行的 || 把 NoButtons 位当真值顶上去，exec 返回 0 也被顶成真，*ok 报 true，返回条件同样放行，交回一只默认构造的空 QFont。ok 为真、字体为空，两头都不能信。NoButtons 的正业写在枚举文档里，是给 open() 的活对话框用的（第 836 行），别把它混进 getFont。

### 两只信号分工与 open 的自动接线

currentFontChanged 是浏览态信号，family、style、字号、勾选框任何一样动了都汇进 updateSample（第 661-708 行），样张字体真变了才发（第 642-645 行），用户按住上下键扫列表时它是高频的，信号文档也提醒，选择过程中的字体可能与最终选择不同（第 916-926 行）。fontSelected 是定稿信号，只在 done 的 Accepted 岔发出（第 991 行），发出之前若最终字体与样张手里的字体不同，咱们还能看到一次补发的 currentFontChanged，出处第 987-989 行。咱们接实时预览挂 currentFontChanged，接定稿动作挂 fontSelected，别混。selectedFont() 与 currentFont() 的差别文档写得直白，用户可能反复换字体后挑定一只，两者不一定相同（第 809-815 行）。

`open(QObject *receiver, const char *member)`（qfontdialog.h 第 53-54 行）是 QFontDialog 自己补的便捷口。60 篇讲过 QDialog 的 Qt 5 字符串式 open 在 6.9 头文件里已经没了，字体对话框这边留了一份，实现里拿 SIGNAL 宏做连接，咱们自己写的槽接上 fontSelected（qfontdialog.cpp 第 907-914 行），连接对象存进 receiverToDisconnectOnClose，done 收尾时自动断开（第 994-999 行）。NoButtons 加 open 加 currentFontChanged，一只不落地的浮动字体面板就靠三样拼出来。

原生路径咱们接着读（第 1003-1017 行）。canBeNativeDialog 的否决清单，咱们挨个数：全局属性 AA_DontUseNativeDialogs、控件属性 WA_DontShowOnScreen、选项 DontUseNativeDialog，任一命中就否决（第 1010-1013 行），子类被类名比对排除在外（第 1016 行）。真走原生时私有类的 setVisible 给自己盖上 WA_DontShowOnScreen，控件版整棵不显示（第 957-971 行），平台助手的两只同名信号在 initHelper 里桥接到 QFontDialog 自己的信号上（第 428-431 行），窗口标题由 helperPrepareShow 转交，出处第 434-437 行。

### 想往列表里塞自己的字体集：Qt 没留口子

qfontdialog.h 的公开面笔者逐行数过（第 39-60 行），setCurrentFont、currentFont、selectedFont、setOption 这些加两只 getFont，没有 setFamilies 或同类的注入 API。updateFamilies 的注释倒是许了愿，说有特殊需求可以重实现（原文 can be reimplemented，qfontdialog.cpp 第 439-442 行），可它是 QFontDialogPrivate 的函数，咱们在应用侧够不着。想按自己的规则筛字体，出路是拿 QFontDatabase 自搭选择面板，查询面全是 public static，families、styles、pointSizes 这些，加上 isSmoothlyScalable 与 isFixedPitch，都在 qfontdatabase.h 第 85-97 行。Qt 自家对话框调的与咱们能调的是同一个库，自搭面板不缺数据，缺的只是三张列表的组装工夫，照 init 的骨架拼一遍就有。

示例还给了一条省事的路。咱们选中字体之后，用 QFontInfo 读实际匹配结果，出处 font_dialog_demo.cpp 第 111-112 行，QFontDialog 交回的 QFont 是请求值，QFontInfo 报的是 Qt 实际匹配到的字体，family 对不上时它当场能看出来。信息标签里的 Available styles 清单，就是拿 QFontDatabase::styles 补的，出处第 114-115 行。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。

[Qt 文档 · QFontDialog](https://doc.qt.io/qt-6/qfontdialog.html) -- 字体对话框类，getFont、选项集与两只信号的定义处

[Qt 文档 · QFontDialog::FontDialogOption](https://doc.qt.io/qt-6/qfontdialog.html#FontDialogOption-enum) -- 六枚选项的取值与平台支持说明

[Qt 文档 · QFontDatabase](https://doc.qt.io/qt-6/qfontdatabase.html) -- 字体查询库，families、isFixedPitch 与书写系统接口的老家

[Qt 文档 · QFontInfo](https://doc.qt.io/qt-6/qfontinfo.html) -- 实际匹配字体的查询，请求与到手的差别它说了算

---

对话框一家咱们接着走，下一站 [3.66 QFileDialog 进阶](66-qfiledialog)。QFileDialog 是标准对话框里块头最大的一只，Option 表比本篇六枚还多一枚，原生与非原生的分岔也更深，getFont 式的静态便捷函数，咱们到那边见最后一面。

想动手的您把示例跑起来（examples/advanced/03-qtwidgets/65-qfontdialog-advanced/，可执行文件 65-qfontdialog-advanced）。点 Pick Font (Static Method)，弹出标题 Select Font 的对话框，选一只字体确认，下方预览区换成新字体，信息标签报出 Family、Style、Size、Weight，还有该字体族的可用样式清单（font_dialog_demo.cpp 第 114-127 行），咱们改点 Cancel，预览区纹丝不动，ok 为假时示例不应用字体（第 78-80 行）。勾上 Monospace fonts only 再点 Pick Font (Dialog Object)，字体族列表收窄到等宽字体（第 94 行），不勾就是全量，确认后应用的是 currentFont()（第 97-98 行）。对话框左下角的 Writing System 下拉咱们切到 Cyrillic 试试，字体族列表当场换一批，样张文字换成西里尔字符，再切回 Any，样张变成 AaBbzZ，与初始的 AaBbYyZz 不同，两个来源的差别您现在对得上号。光标停在字体族或样式列表里按回车，对话框直接接受并关闭（qfontdialog.cpp 第 402-407 行）。

完成标准照旧。六枚选项哪两对组成掩码，两位同亮时过滤为什么整段跳过，您说得出。NoButtons 混进 getFont 交回什么，您讲得明。书写系统过滤在界面哪一处、走哪两个函数，您指得出。currentFontChanged 与 fontSelected 各在哪个时机发出，您数得清。
