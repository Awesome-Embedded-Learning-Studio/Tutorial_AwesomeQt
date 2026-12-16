---
title: "QPlainTextEdit：纯文本高性能编辑器"
description: "上一篇我们花了整篇文章来拆解 QTextEdit 的富文本能力——QTextDocument 四层结构、QTextCursor 的光标操作、字符格式和段落格式。QTextEdit 确实强大，但它有一个绕不开的软肋：性能。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QPlainTextEdit：纯文本高性能编辑器


## 1. 前言 / 为什么 QTextEdit 不是万能的

上一篇我们花了整篇文章来拆解 QTextEdit 的富文本能力——QTextDocument 四层结构、QTextCursor 的光标操作、字符格式和段落格式。QTextEdit 确实强大，但它有一个绕不开的软肋：性能。QTextEdit 内部维护的是一棵完整的文档结构树，每一次内容追加都涉及 QTextFrame、QTextBlock 的创建和格式计算，哪怕你写入的只是一行没有任何格式的纯文本日志。当你的文档行数突破几万行的时候，你会发现滚动开始卡顿、追加内容开始出现肉眼可见的延迟，内存占用也会一路飙升——因为 QTextEdit 一直在默默地为那些你根本不需要的富文本能力买单。

这就是 QPlainTextEdit 存在的理由。QPlainTextEdit 继承自 QAbstractScrollArea（和 QTextEdit 是兄弟关系，不是父子关系），它在设计之初就只为一个目标服务：高性能地显示和编辑纯文本。它没有 QTextDocument 的四层结构，没有 QTextFrame，没有字符格式的概念，取而代之的是一种简化的文本块模型——每个段落就是一个 QTextBlock，仅此而已。这种简化让 QPlainTextEdit 在处理大文本时拥有显著的性能优势，也使它成为构建日志查看器、终端模拟器、代码编辑器的理想选择。我们今天就来把 QPlainTextEdit 的四个核心能力拆清楚：它和 QTextEdit 的本质差异、appendPlainText 追加日志的正确姿势、setMaximumBlockCount 防内存溢出的机制、以及实现当前行高亮效果的方法。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QPlainTextEdit 属于 QtWidgets 模块，和 QTextEdit 一样链接 Qt6::Widgets 即可。QPlainTextEdit 虽然不使用完整的 QTextDocument 富文本引擎，但它内部仍然使用 QTextDocument 来存储纯文本内容——只不过这个 QTextDocument 被配置为"纯文本模式"，不处理格式信息。所以你会看到 QPlainTextEdit 依然可以通过 `document()` 方法获取 QTextDocument 指针，也可以使用 QTextCursor 进行光标操作，但能力相比 QTextEdit 有所缩减（比如没有字符格式化、没有 HTML 渲染）。

## 3. 核心概念讲解

### 3.1 与 QTextEdit 的核心区别

我们先从继承关系上把这两个类的关系理清楚。QTextEdit 和 QPlainTextEdit 不是父子关系，它们各自继承自不同的基类：QTextEdit 继承自 QAbstractScrollArea（通过 QFrame 中转），QPlainTextEdit 也继承自 QAbstractScrollArea。两者的共同父类是 QAbstractScrollArea，这意味着它们都是"带滚动条的文档视图"，但在文档模型的实现上走了完全不同的路线。

QTextEdit 使用完整的 QTextDocument 富文本引擎。这个引擎支持段落格式（QTextBlockFormat）、字符格式（QTextCharFormat）、列表格式（QTextListFormat）、表格格式（QTextTableFormat）、帧格式（QTextFrameFormat）——一个完整的"文档-帧-文本块-字符"四层结构。每次你调用 `append()` 或 `setHtml()` 时，QTextEdit 都需要解析内容、创建对应的格式对象、更新布局。这些操作在小文本上几乎无感，但在大文本场景下（比如持续追加的程序日志、上十万行的代码文件）就会成为性能瓶颈。

QPlainTextEdit 使用简化的纯文本文档模型。它虽然内部仍然是 QTextDocument，但禁用了帧（QTextFrame）的嵌套结构，也不维护字符格式信息。每个段落就是一个扁平的 QTextBlock，段落之间没有额外的结构层次。这种简化带来了几个直接的收益：内存占用更低（不需要存储格式信息），追加内容的速度更快（不需要格式解析和布局计算），滚动渲染的性能更好（布局计算更简单）。

另外一个重要的区别是内容操作 API。QTextEdit 提供了 `setHtml()`、`setMarkdown()`、`toHtml()`、`toMarkdown()` 等富文本相关的读写方法，而 QPlainTextEdit 只提供 `setPlainText()`、`toPlainText()` 和 `appendPlainText()`。QPlainTextEdit 没有 `append()` 方法——这是一个很容易混淆的细节。QTextEdit 有 `append(const QString &)`，QPlainTextEdit 有 `appendPlainText(const QString &)`。如果你在 QPlainTextEdit 上调用了 `append()`（继承自 QTextEdit 的方法），它实际上会以富文本模式追加内容，这会在纯文本编辑器中引入不必要的格式开销。所以对于 QPlainTextEdit，请始终使用 `appendPlainText()`。

```cpp
// QTextEdit: 富文本追加
auto *richEdit = new QTextEdit();
richEdit->append("<b>加粗文字</b>");      // 以 HTML 方式追加，会渲染格式
richEdit->appendHtml("<i>斜体</i>");       // 显式 HTML 追加

// QPlainTextEdit: 纯文本追加
auto *plainEdit = new QPlainTextEdit();
plainEdit->appendPlainText("[INFO] 服务启动完成");   // 纯文本追加，无格式开销
// 注意: 不要调用 append()，那会走富文本路径
```

在 API 层面还有一个细节值得注意：QPlainTextEdit 的 `setPlainText()` 会替换整个文档内容，而 `appendPlainText()` 是在文档末尾追加一行新的文本块。`appendPlainText()` 的行为是：在当前文档末尾添加一个新段落（QTextBlock），然后把参数中的文本设置到这个段落中。如果文档当前为空，它会直接创建第一个段落。

最后提一下选择标准。如果你的场景是富文本编辑器、聊天消息渲染、带格式的文档查看器——用 QTextEdit。如果你的场景是日志终端、代码编辑器、大文本查看器——用 QPlainTextEdit。两者之间没有谁好谁坏，只是设计目标不同。

### 3.2 appendPlainText() 追加日志的正确用法

`appendPlainText()` 是 QPlainTextEdit 在日志场景下最核心的方法，但它的正确用法比很多人想象的要讲究。

最基础的用法很简单——调用 `appendPlainText()` 传入一行日志文本，QPlainTextEdit 就会在文档末尾追加一个新段落并显示。追加完成后滚动条不会自动跳到底部，如果你在做日志终端，通常需要在追加之后手动把滚动条拉到最底下。

```cpp
auto *logView = new QPlainTextEdit();
logView->setReadOnly(true);
logView->appendPlainText("[INFO] 应用启动");
logView->appendPlainText("[INFO] 数据库连接成功");
logView->appendPlainText("[WARN] 配置文件不存在，使用默认值");

// 追加后自动滚动到底部
QTextCursor cursor = logView->textCursor();
cursor.movePosition(QTextCursor::End);
logView->setTextCursor(cursor);
```

这里有一个很容易踩的坑：`appendPlainText()` 会自动在追加内容的前面插入一个换行符（如果文档不为空的话）。也就是说，每次调用 `appendPlainText()` 都会产生一个新的段落（QTextBlock），段落之间用换行分隔。你不能用 `appendPlainText()` 来在同一行后面追加内容——如果你需要这种效果，应该通过 QTextCursor 来操作。

在日志场景中，一个常见的模式是用定时器模拟持续追加日志。我们来看一个完整的追加日志模式：

```cpp
class LogViewer : public QWidget
{
    Q_OBJECT

public:
    explicit LogViewer(QWidget *parent = nullptr)
        : QWidget(parent)
    {
        m_logView = new QPlainTextEdit();
        m_logView->setReadOnly(true);
        m_logView->setMaximumBlockCount(1000);  // 限制最大行数

        // 模拟日志追加
        m_timer = new QTimer(this);
        connect(m_timer, &QTimer::timeout, this, &LogViewer::appendLog);
        m_timer->start(500);  // 每 500ms 追加一行
    }

private slots:
    void appendLog()
    {
        static int counter = 0;
        QString logLine = QString("[%1] 日志条目 #%2")
            .arg(QTime::currentTime().toString("HH:mm:ss.zzz"))
            .arg(++counter);
        m_logView->appendPlainText(logLine);

        // 自动滚动到底部
        QTextCursor cursor = m_logView->textCursor();
        cursor.movePosition(QTextCursor::End);
        m_logView->setTextCursor(cursor);
    }

private:
    QPlainTextEdit *m_logView = nullptr;
    QTimer *m_timer = nullptr;
};
```

有一点需要留意：`appendPlainText()` 默认不会触发滚动到文档底部。如果你在做日志终端，用户期望看到的是最新的日志条目，所以每次追加后都需要手动把光标移到文档末尾。上面代码中的三行（获取光标、移动到末尾、写回光标）就是实现自动滚动的标准模式。还有一种更简洁的写法是用 `ensureCursorVisible()`——但这个方法只在光标已经在末尾的时候才有效，如果用户手动把光标点到了文档中间，`ensureCursorVisible()` 就不会滚到底部。所以对于日志终端，显式地移动光标到末尾再调用 `ensureCursorVisible()` 是更稳妥的做法。

另外一个实战中很常见的技巧是日志着色。QPlainTextEdit 不支持字符级别的格式化（那是 QTextEdit 的活），但你可以通过 `appendHtml()` 方法来追加带 HTML 格式的日志行。是的，QPlainTextEdit 虽然叫"纯文本"编辑器，但它确实提供了 `appendHtml()` 这个方法——这是一个容易让人困惑的设计。`appendHtml()` 会解析 HTML 标签并按富文本方式渲染那一行内容，但不会启用完整的富文本编辑能力。所以在日志查看器中，你可以用 `appendHtml()` 来实现简单的彩色日志输出：

```cpp
// 追加红色错误日志
logView->appendHtml(
    QString("<span style='color:#D32F2F;'>[ERROR]</span> "
            "连接超时 (%1)")
        .arg(QTime::currentTime().toString("HH:mm:ss")));
```

不过要注意，一旦你开始使用 `appendHtml()`，性能优势就会打折扣——HTML 解析和格式渲染是 QPlainTextEdit 试图避免的开销。如果你的日志量非常大（比如每秒几十行），建议全部使用 `appendPlainText()` 配合 QSyntaxHighlighter 来实现着色，而不是每行都用 HTML。

### 3.3 setMaximumBlockCount() 限制行数防内存溢出

日志终端有一个绕不开的问题：如果你不停地追加日志行，内存迟早会被撑爆。程序跑了三天，日志积累了几百万行，QPlainTextEdit 内部的 QTextDocument 持续膨胀，最终系统 OOM killer 上门——这种事在生产环境中并不罕见。

`setMaximumBlockCount(int)` 就是 QPlainTextEdit 为这个场景提供的内置解决方案。它的工作原理非常直观：当文档中的文本块（段落）数量超过设定值时，QPlainTextEdit 会自动从文档开头删除最旧的文本块，保持文档中的文本块总数不超过设定值。

```cpp
auto *logView = new QPlainTextEdit();
logView->setMaximumBlockCount(5000);  // 最多保留 5000 行
```

设置了 `setMaximumBlockCount(5000)` 之后，当第 5001 行日志被追加进来时，第 1 行会自动被删除。文档始终只保留最新的 5000 行，内存占用被控制在一个可预测的范围内。这比你自己写一个"超过 N 行就截断前面内容"的逻辑要高效得多，因为 Qt 内部直接操作文本块链表，不需要重建整个文档。

`maximumBlockCount` 的默认值是 0，表示不限制。如果你不设置这个值，QPlainTextEdit 会保留所有追加的内容，内存会随时间线性增长。在生产环境的日志终端中，强烈建议设置一个合理的上限。

选择上限值的时候需要考虑几个因素：你的日志产生速率（每秒多少行），你希望用户能向上回溯多少历史记录，以及你能接受的内存开销。几千到一万行是一个比较合理的范围——以每行平均 100 字节计算，一万行大约占 1MB 内存（加上 QTextDocument 的内部结构开销，实际可能在 3-5MB 左右）。对于桌面应用来说这个量级完全不是问题。

```cpp
// 根据场景选择合理的上限
logView->setMaximumBlockCount(1000);    // 轻量日志：1k 行足够
logView->setMaximumBlockCount(5000);    // 中等日志：5k 行平衡内存与回溯
logView->setMaximumBlockCount(0);       // 不限制：仅在日志量可控时使用
```

有一个细节需要注意：当 `setMaximumBlockCount` 触发旧行删除时，如果你有其他代码在访问文档的文本块（比如通过 `document()->begin()` 遍历），可能会遇到迭代器失效的问题。所以在日志终端中，尽量避免在追加日志的同时遍历文档内容。

另一个相关的 API 是 `maximumBlockCount()`（getter），用来获取当前的最大行数限制。如果你需要动态调整限制（比如用户在设置界面修改了日志保留行数），可以随时调用 `setMaximumBlockCount()` 修改——修改后的新值会立即生效，如果当前行数已经超过新设定的上限，多余的旧行会被立即删除。

### 3.4 highlightCurrentLine() 实现行高亮效果

如果你用过代码编辑器，一定对"当前行高亮"这个功能不陌生——光标所在行的背景色与其他行不同，让你在密集的文本中能快速定位自己正在编辑的行。QPlainTextEdit 没有内置的当前行高亮功能，但实现起来并不复杂。

QPlainTextEdit 提供了一个虚函数 `highlightCurrentLine()`——等等，严格来说它并没有这个虚函数。这是一个需要我们自己实现的模式，核心思路是监听光标位置变化，然后通过"行内选区 + 额外选区"机制来为当前行设置背景色。

QPlainTextEdit 提供了一个叫 `extraSelections` 的机制，允许你在不修改文档内容的情况下添加视觉高亮。`QTextEdit::ExtraSelection` 结构体包含一个 QTextCursor 和一个 QTextCharFormat——QTextCursor 指定要高亮的文本范围，QTextCharFormat 指定高亮的样式。你可以通过 `setExtraSelections(const QList<QTextEdit::ExtraSelection> &)` 来设置一组额外选区，它们会以半透明的方式叠加在正常文本上方。

```cpp
class CodeEditor : public QPlainTextEdit
{
    Q_OBJECT

public:
    explicit CodeEditor(QWidget *parent = nullptr)
        : QPlainTextEdit(parent)
    {
        connect(this, &QPlainTextEdit::cursorPositionChanged,
                this, &CodeEditor::highlightCurrentLine);
    }

private:
    void highlightCurrentLine()
    {
        QList<QTextEdit::ExtraSelection> selections;

        QTextEdit::ExtraSelection lineSelection;
        lineSelection.format.setBackground(QColor("#E8F0FE"));
        lineSelection.format.setProperty(
            QTextCharFormat::FullWidthSelection, true);
        lineSelection.cursor = textCursor();
        lineSelection.cursor.clearSelection();

        selections.append(lineSelection);
        setExtraSelections(selections);
    }
};
```

我们来逐行拆解这段代码。首先是构造函数中的信号连接——`cursorPositionChanged` 在光标位置发生变化时触发（用户点击了新的位置、按了方向键、输入了文字等），我们把它连接到 `highlightCurrentLine` 槽函数上。然后是 `highlightCurrentLine` 的实现。我们创建了一个 `ExtraSelection` 对象，设置它的背景色为浅蓝色 `#E8F0FE`。`QTextCharFormat::FullWidthSelection` 是一个关键属性——它告诉 Qt 这个选区应该占据整行的宽度，而不是仅仅覆盖到文字结束的位置。没有这个属性的话，高亮只会出现在有文字的区域，行末的空白区域不会高亮，看起来会很不自然。然后我们获取当前光标并调用 `clearSelection()` 清除选区（我们只需要光标位置，不需要选中任何文字），最后通过 `setExtraSelections()` 应用这个高亮。

这里有一个需要注意的地方：`setExtraSelections()` 会替换之前的所有额外选区。如果你同时使用了多个额外选区（比如当前行高亮 + 搜索结果高亮），你需要在每次调用时把所有选区一起传入。一个常见的做法是维护一个成员变量来存储所有的额外选区，每次更新时先清空再重新添加：

```cpp
void highlightCurrentLine()
{
    m_extraSelections.clear();

    // 当前行高亮
    QTextEdit::ExtraSelection lineSelection;
    lineSelection.format.setBackground(QColor("#E8F0FE"));
    lineSelection.format.setProperty(
        QTextCharFormat::FullWidthSelection, true);
    lineSelection.cursor = textCursor();
    lineSelection.cursor.clearSelection();
    m_extraSelections.append(lineSelection);

    // 这里可以追加更多选区（比如搜索结果高亮、错误标记等）

    setExtraSelections(m_extraSelections);
}
```

如果你还想在左侧显示行号，QPlainTextEdit 提供了一个配套机制：`setLineNumberArea`——不过严格来说 Qt 没有提供内置的行号区域组件，你需要自己实现一个 QWidget 作为行号面板。Qt 官方示例中的 Code Editor Example 演示了完整的行号面板实现方式，核心思路是重写 `QPlainTextEdit::lineCountChanged` 和 `QPlainTextEdit::blockCountChanged` 信号，以及 `paintEvent` 和 `resizeEvent` 来绘制和管理行号区域。这个实现比较长，我们这里就不展开了，有兴趣的读者可以参考 Qt 官方的 Code Editor Example。

## 4. 踩坑预防

第一个坑是在 QPlainTextEdit 上误用 `append()`。QPlainTextEdit 虽然"继承"了 QTextEdit 的部分接口（通过各自的基类实现），但调用 `append()` 会走富文本路径，带来不必要的格式解析开销。日志追加请始终使用 `appendPlainText()`。

第二个坑是追加日志后忘记滚动到底部。`appendPlainText()` 不会自动把视图滚动到最新内容。如果你的场景是日志终端或聊天窗口，每次追加后需要手动将光标移到文档末尾。

第三个坑是 `setMaximumBlockCount(0)` 是默认值，表示不限制行数。如果你在做持续追加日志的场景而不设置上限，长时间运行后内存会持续增长。建议在创建 QPlainTextEdit 时就设置一个合理的上限，不要等到内存报警了才想起来加。

第四个坑是 `extraSelections` 会被完全替换而非追加。每次调用 `setExtraSelections()` 时传入的列表会完全替换之前的所有额外选区。如果你有多个来源的选区（行高亮、搜索高亮、错误标记），必须在一个列表中统一管理，不要分多次调用。

第五个坑是在高频率日志追加时使用 `appendHtml()`。HTML 解析和格式渲染的开销在单行追加时不明显，但如果你的日志速率是每秒几十行甚至上百行，累积的解析开销会导致界面卡顿。高频率场景请使用 `appendPlainText()` 配合 QSyntaxHighlighter 来实现着色。

## 5. 练习项目

我们来做一个综合练习：创建一个"模拟日志终端"窗口，展示 QPlainTextEdit 的核心能力。窗口顶部有一排控制按钮：一个"开始日志"按钮用于启动定时器（每 300ms 追加一行带时间戳的模拟日志），一个"停止日志"按钮用于停止定时器，一个"清空日志"按钮清除所有内容，以及一个下拉选择框让用户切换最大保留行数（选项为 100 / 500 / 1000 / 无限制）。窗口中央是一个 QPlainTextEdit 作为日志显示区域，设置为只读模式。日志内容格式为 `[HH:mm:ss.zzz] [LEVEL] 消息内容`，其中 LEVEL 随机从 INFO、WARN、ERROR 中选取。窗口底部显示当前日志行数和最大行数限制。关闭定时器后用户可以点击日志区域查看任意位置——此时当前行高亮功能生效，光标所在行的背景色变为浅蓝色。

几个提示：定时器用 QTimer 配合 lambda 或槽函数来追加日志，日志级别用 `QRandomGenerator` 随机选取；行数限制通过 `setMaximumBlockCount()` 设置，下拉框的 `currentIndexChanged` 信号连接到一个槽函数中根据选项值设置上限（无限制对应值为 0）；当前行高亮通过 `cursorPositionChanged` 信号驱动，使用 `QTextEdit::ExtraSelection` 配合 `FullWidthSelection` 属性来实现整行背景色。

## 6. 官方文档参考链接

[Qt 文档 · QPlainTextEdit](https://doc.qt.io/qt-6/qplaintextedit.html) -- 纯文本编辑器

[Qt 文档 · QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html) -- 底层文本文档模型

[Qt 文档 · QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html) -- 文档光标（编辑接口）

[Qt 文档 · QTextEdit::ExtraSelection](https://doc.qt.io/qt-6/qtextedit.html#ExtraSelection-struct) -- 额外选区结构体

[Qt 示例 · Code Editor Example](https://doc.qt.io/qt-6/qtwidgets-widgets-codeeditor-example.html) -- 带行号的代码编辑器示例

---

到这里，QPlainTextEdit 的四个核心维度我们就全部讲完了。它和 QTextEdit 的核心区别在于简化的文档模型——没有 QTextFrame 嵌套、没有字符格式，换来的是更好的大文本性能和更低的内存占用。`appendPlainText()` 是日志追加的标准方法，追加后记得手动滚动到底部。`setMaximumBlockCount()` 提供了内置的行数上限机制，防止长时间运行的日志终端把内存吃光。`extraSelections` 机制让你可以在不修改文档内容的情况下添加视觉高亮，当前行高亮就是它最经典的应用场景。如果你的场景不需要富文本，QPlainTextEdit 是比 QTextEdit 更好的选择。

## 进阶：QPlainTextEdit 进阶


[3.23 QTextEdit 进阶](23-qtextedit) 收尾把话递到了这里，纯文本兄弟登场，咱们这就把分工接住。两个类共用同一个 QTextDocument，frame 与 block 的文档树照旧，分歧出在排版这一层：QTextEdit 挂全套的 QTextDocumentLayout，表格、嵌套 frame、图文混排都给排，QPlainTextEdit 换成 QPlainTextDocumentLayout，Qt 给这个布局类的定位说得很直白，排版不按垂直像素算，按段落（内部叫 block）算，文档的高度等于段落数，表格与嵌套 frame 一概不支持。入门篇说它俩是兄弟关系，这句话落到源码层面，就落在布局类的差别上。

笔者把落差摆在前面。appendPlainText 追加日志、setMaximumBlockCount 限行数、ExtraSelection 当前行高亮，入门篇这几样够您搭一个日志窗口。需求一走到代码编辑器，哪怕轻量的脚本编辑器，行号、括号、缩进这些问题立刻冒出来，大日志场景里淘汰机制的细节也值得从头捋一遍。本篇按下面的次序走，看看 block 布局给了咱们什么底子，再逐路看行号侧栏，然后是大日志的淘汰路径与代价，末尾收自动缩进与括号匹配。

### 布局按 block 走，坐标换算是头一道关

QPlainTextEdit 的文档里，一个段落就是一个 QTextBlock，全部 block 线性串成一条，没有 frame 嵌套也没有表格，排版代价跟着段落走，这正是它扛得住大文档的原因。咱们要做行号，手上需要三样东西，firstVisibleBlock() 给出视口里第一个可见的 block，blockBoundingRect() 给出 block 自身坐标系里的矩形（原点在 block 左上角），contentOffset() 给出滚动偏移。这三样全是 protected 成员，子类和友元才摸得着，示例把侧栏声明成编辑器的友元类（line_number_editor.h 第 28 行），根由就在这儿。

blockBoundingRect 给出的矩形以 block 自己的左上角为原点，问哪一块 top 拿回来都是 0，它不携带这块在文档里的纵向位置，要文档坐标系里的矩形得换 blockBoundingGeometry。首块的视口位置正好等于 0 减去滚动偏移，所以拿首块的 top 减去 contentOffset() 的 y 分量，后面的块按各自高度累加往下走，咱们把换算这两行单独拎出来：

```cpp
QTextBlock block = editor->firstVisibleBlock();
qreal viewportY = editor->blockBoundingRect(block).top()
                  - editor->contentOffset().y();   // 首块专用换算，后续块按高度累加
```

有两处容易想岔，咱们摆在前面说。头一个是空文档的 blockCount() 拿回来就是 1，官方属性文档写明这个默认值，侧栏算宽度时示例用 qMax(1, ...) 托住位数（line_number_sidebar.cpp 第 33 行）。另一个是 blockCount 数的是段落，自动换行把一段折成三行，计数还是 1，行号也是一段只画一个。编号落在折行块的哪条可视行上，由 drawText 怎么摆框说了算，示例拿整块高度当框高、配 AlignVCenter 垂直居中，您把窗口压窄造出一个折行段就能看见，编号落在中间的可视行上。官方 Code Editor Example 是另一种摆法，框高取 fontMetrics().height() 的单行高度，编号贴着段落首行。要拿折行后的可视行数，得问 block.lineCount()，折出来的这些可视行由 block 自带的 QTextLayout 排版，要细看单行的几何，问它。

### 行号侧栏：三路联动各管一段，断光两路才露馅

| 联动入口 | 在侧栏里承担什么 |
| ---- | ---- |
| blockCountChanged(int newBlockCount) | 行数变动时重算侧栏宽度，两位数长成三位数那一刻主要靠它 |
| updateRequest(const QRect &rect, int dy) | 编辑器请求重绘时侧栏跟着重绘，dy 带垂直滚过的像素，槽尾一道保险顺带重算宽度 |
| resizeEvent | 窗口尺寸变化时把侧栏的几何位置重新摆正 |

前两路是 QPlainTextEdit 的信号，咱们把官方注释里的说明摆出来，updateRequest 的用途就是给行号、断点这类附属控件供绘制时机，滚动时 rect 覆盖整个视口，dy 给垂直滚过的像素。示例在构造函数里连上这两路（line_number_editor.cpp 第 22 与 26 行），第三路走 resizeEvent 重载（第 37 行）。

侧栏本体是一枚普通 QWidget 子控件，固定在编辑器左侧。构造里有一行不能省，它把鼠标事件让给下面的编辑器，靠的是 setAttribute(Qt::WA_TransparentForMouseEvents)，落在 line_number_sidebar.cpp 第 23 行。省掉它的后果很具体，行号区域上的按下与拖动全被侧栏吃掉，您在那儿划选区划不动，根因是子控件占住视口旁边那块边距区，鼠标事件落到它头上，轮不到编辑器的视口。

宽度按位数算。示例的 calculateWidth 拿单个字符 9 的宽度当单位，fontMetrics().horizontalAdvance(QLatin1Char('9')) 乘位数，再加左右边距，落在 line_number_sidebar.cpp 第 30-38 行。编辑器那头要让出这块空间，用的是 setViewportMargins，落在 line_number_editor.cpp 第 80 行，它同样是 protected，友元或子类是第二重前提。官方的 Code Editor Example 与示例是同一个路数，想看官方写法您顺着文末链接走。

咱们看示例 paintEvent 的主干，从 firstVisibleBlock 起步，block.next() 一块块走，top 累加每块高度，出了重绘区域就停，可见且落在区域内的才画，行号取 blockNumber + 1（给人看的行号从 1 数起，block 编号从 0 数起）：

```cpp
// LineNumberSidebar::paintEvent 的主干（示例第 68-92 行）
while (block.isValid()) {
    if (blockTop > event->rect().bottom())
        break;                                       // 出了重绘区就停
    if (block.isVisible() && (blockTop + blockHeight) >= event->rect().top())
        painter.drawText(0, static_cast<int>(blockTop), width() - 4,
                         static_cast<int>(blockHeight),
                         Qt::AlignRight | Qt::AlignVCenter,
                         QString::number(blockNumber + 1));
    block = block.next();
    blockTop += blockHeight;
    blockHeight = editor->blockBoundingRect(block).height();  // 下一块高度重取，折行块不一样高
    ++blockNumber;
}
```

咱们再看 updateRequest 带来的 rect，它是编辑器视口的坐标，跟侧栏自己的坐标系对不上号。所以侧栏的 paintEvent 按自己的 event->rect() 算可见范围，示例的 onUpdateRequest 拿 rect 的纵向位置，折算成侧栏自己的 update（line_number_editor.cpp 第 64 行），滚动时 dy 不为 0，直接 scroll(0, dy) 整体平移，省一次全量重绘（第 61 行）。槽的末尾还埋着一道保险，rect 把编辑器视口整个盖住时，顺手重算一次侧栏宽度（第 68-70 行），官方 Code Editor Example 同款。

这道保险平时不出声，兜的就是行数悄悄过线的场合。blockCountChanged 只在行数变动那一刻发一次，而窗口高度有限，一屏也就二三十行，您一路敲回车，光标早越过了视口下缘，换行键被 Qt 收下之后必调 ensureCursorVisible 把光标挪回可见区，文档跟着往下滚，这次滚动发出的 updateRequest 携带的 rect 恰好盖住整个视口，保险必中。宽度重算因此有两道入口，blockCountChanged 走明面，保险藏在 updateRequest 槽尾，断掉明面那道，两位数长成三位数的活照样有人接。

这件事当场能验，实验分两步走。第一步，把 blockCountChanged 的连接注释掉，重新编译（line_number_editor.cpp 第 22 行），连敲回车把行数顶过 99，侧栏宽度照样从两位数长到三位数，笔者在离屏环境实测，视口左边距从 23px 长到 30px，此时 updateRequest 照样响、paintEvent 照样画，槽尾那道保险把宽度重算接了过去。第二步，把 onUpdateRequest 末尾的保险分支一并注释掉（第 68-70 行），再连敲回车把行数顶过 99，这回宽度才真停住，实测视口左边距恒在 16px，那是启动时文档还空着、按一位数算出来的值，此后再没有一路去重算它，行号过 99 之后三位数画不全，绘制右对齐，裁掉的是百位那一头，宽度停在几位数，超过的编号就只剩末几位。两步对照下来，blockCountChanged 与保险两道入口断一道另一道还顶着，断光两道才露馅。想更稳，宽度按当前位数加一预留，行数逼近 100 的时候就不会闪。

### 大日志不卡：淘汰发生在哪一步，代价记在哪儿

setMaximumBlockCount 的基本用法入门篇过了，进阶咱们把剪裁的时机讲清楚。进入稳态（blockCount 已到上限）之后，appendPlainText 每追加一段，就从文档头退掉一段，淘汰逐段进行。它的内部走一条专门路径，把上限临时摘成 0，追加新段，再用一枚光标从文档头把出头的那块 removeSelectedText 掉，最后把上限挂回去，appendHtml 走的是同一条路径。滚动跟随也在同一条路径里做完，追加前视口停在底部，追加完滚动条自动拉到底，您往上翻着看历史，它就不打扰。打字这类其余编辑不走 append 的私有路径，由 QTextDocument 在每次编辑收尾时统一检查淘汰，同样从文档头删。

照这个机制看，流传很广的兜底写法是在 append 之后再手动删一遍，咱们拿条件推一下，它根本不会执行：

```cpp
logView->appendPlainText(msg);
// 走到这里 blockCount 已经被剪回上限，下面的条件永远不成立
if (logView->blockCount() > logView->maximumBlockCount()) {
    // ...手动删除多余行
}
```

根因是剪裁内置在 append 的私有路径里，函数返回之前就做完了，轮不到外面补第二遍。您真想自己管淘汰，把上限设为 0 自己删，Qt 内部做的也是同一件事，光标选中文档头再 removeSelectedText。只是把上限设 0 的那一刻，撤销已经被顺手关掉了，既想自己管淘汰又想留着撤销，得补一次 setUndoRedoEnabled(true)，重开只在上限为 0 时走得通，缘由下一段展开。

咱们把代价看两处。明面上那笔是编辑成本，每次淘汰都是一次真实的文档编辑，contentsChange 照发，布局照算，视口照重绘，监听 blockCountChanged 做更新的行号侧栏跟着多干活，高频日志下这笔成本按行数线性付。隐蔽的一笔在撤销上，setMaximumBlockCount 会顺手把文档的撤销功能关掉，上限大于 0 时想再打开也不行，日志窗口里 Ctrl+Z 没反应属于设计如此，别当故障排查。

挂在被删 block 上的数据跟着退场。block 数据析构时它携带的 QTextBlockUserData 一并 delete，您在上面存的日志级别、时间戳随之消失，blockCountChanged 只告诉您数量变了，不告诉您哪一块没了。要么把上限设为 0 自己管理，要么在外部维护独立的环形缓冲，渲染最后几行时再回填元数据。上限的取值咱们给个经验值，设成用户期望回溯的行数再加两成余量，别压着刚好。

从外面遍历文档，咱们有一句要嘱咐，存 QTextCursor 比存 position 整数稳当，光标随文档编辑自动调整位置，整数不会，淘汰一发生，全文的 position 整体前移。性能上还有一枚现成的开关，centerOnScroll 按官方文档的说法能让日志查看器更快，滚动量小了，追加的代价跟着小。

### 缩进与括号匹配：一个拦按键，一个跟光标

QPlainTextEdit 不内置任何代码编辑功能，好在 block 模型与 QTextCursor 把地基打好了。QTextCursor 的选区与位置模型 3.23 刚讲过，这里不重讲，用着不熟的您回 3.23 补课。

自动缩进挂在 keyPressEvent 上，拦换行键。Key_Return 与 Key_Enter 都得拦，主键盘回车发前者，小键盘回车发后者，只拦一个就漏一半，您按小键盘回车，缩进没跟上的话，回这里查。缩进量取当前行的前导空白，行尾是大括号再进一级：

```cpp
// keyPressEvent 里拦到换行键后，算好要补的缩进
QString indent;
const QString line = textCursor().block().text();
for (const QChar c : line) {
    if (c == ' ' || c == '\t')
        indent.append(c);
    else
        break;                                  // 前导空白到头为止
}
if (line.trimmed().endsWith(QLatin1Char('{')))
    indent.append(QStringLiteral("    "));      // 大括号行尾，下一行再进一级
```

顺序得讲究，放行基类让 Qt 把换行做完，然后再把缩进 insertText 进去。倒过来插缩进，缩进落在上一行行尾，每敲一次回车，上一行的尾巴就多出一截空白。示例专心做行号，没收录缩进，您把这段片段补进自己的编辑器子类就能用。

括号匹配挂在 cursorPositionChanged 上，光标动一次查两格。characterAt(pos - 1) 查左邻，左邻是开括号就向右搜配对，characterAt(pos) 查右邻，右邻是闭括号就向左搜。搜索用深度计数器，从当前位置逐字符扫，遇同类括号加一，遇配对的另一半减一，计数归零即命中，嵌套的括号对照这个规则也能配出来。高亮走 ExtraSelection，每个括号一枚只选中单个字符的选区，配上了给绿底，拼装方式咱们在 3.23 刚过一遍，这里不重复。

```cpp
// cursorPositionChanged 的槽里，两格各查一次
const int pos = textCursor().position();
const QChar before = doc->characterAt(pos - 1);   // 左邻是开括号则向右搜
const QChar after  = doc->characterAt(pos);       // 右邻是闭括号则向左搜
```

边界顺带交代，pos 为 0 时您去摸 pos - 1，characterAt 给回空字符，匹配自然落空，程序不会崩，守卫还是写上，读代码的人一眼看到边界在哪。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QPlainTextEdit 在 QtWidgets，行号绘制用 QPainter（QtGui），链接 Qt6::Widgets 一并带上，示例可在 Linux、macOS、Windows 桌面平台编译运行。

[Qt 文档 · QPlainTextEdit](https://doc.qt.io/qt-6/qplaintextedit.html) -- 纯文本编辑器，blockCountChanged、updateRequest 与 maximumBlockCount

[Qt 文档 · QTextBlock](https://doc.qt.io/qt-6/qtextblock.html) -- 文本块，blockNumber、lineCount 与 userData

[Qt 文档 · QTextCursor](https://doc.qt.io/qt-6/qtextcursor.html) -- 编辑与选区接口，removeSelectedText 的用法

[Qt 文档 · QTextLayout](https://doc.qt.io/qt-6/qtextlayout.html) -- block 内的可视行布局信息

[Qt 源码 · Code Editor Example](https://code.qt.io/cgit/qt/qtbase.git/tree/tests/manual/textrendering/codeeditor?h=6.9) -- 官方带行号的代码编辑器示例，Qt 6 文档页已撤，完整例子在源码树里

---

输入类五连走到第三篇。[3.25 QTextBrowser 进阶](25-qtextbrowser) 是第四站，3.23 埋的那颗种子在这儿发芽，QTextBrowser 补上 anchorClicked 信号与 openExternalLinks 属性，纯文本这边点链接没反应的事到它那儿有个交代。想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/24-qplaintextedit-advanced/，可执行文件 24-qplaintextedit-advanced），连敲回车把行数顶过 99，看侧栏自己加宽。再把 line_number_editor.cpp 第 22 行的连接注释掉，重新编译，行数过 99 宽度照样加宽，onUpdateRequest 末尾那道保险（第 68-70 行）把它接住了，把保险分支也注释掉，宽度才停住，三位行号被裁掉百位那一头。把 line_number_sidebar.cpp 第 23 行的穿透属性注释掉，在行号区划两下，选区动不了。最后在 main.cpp 里加个 QTimer，每 50ms 追加一行，配上 setMaximumBlockCount(100)，然后打印 blockCount()，前 100 次追加里数字一路爬，稳态之后它恒为 100，isUndoRedoEnabled() 给的是 false。加码的话，把本篇的自动缩进与括号匹配补进这个编辑器，再配当前行高亮，状态栏的行列号也好算，blockNumber() 加一，positionInBlock() 加一。完成标准咱们给您列好，行号滚动要对得齐，嵌套括号要配得上，缩进不能累加多余空白。
