---
title: "QKeySequenceEdit：快捷键录入控件"
description: "我们在做桌面应用的时候，快捷键几乎是标配功能——Ctrl+S 保存、Ctrl+Z 撤销、Ctrl+C 复制，这些是所有桌面用户闭着眼都能按出来的肌肉记忆。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QKeySequenceEdit：快捷键录入控件


## 1. 前言 / 快捷键配置不能让用户去背按键码

我们在做桌面应用的时候，快捷键几乎是标配功能——Ctrl+S 保存、Ctrl+Z 撤销、Ctrl+C 复制，这些是所有桌面用户闭着眼都能按出来的肌肉记忆。但问题是，当你的应用功能越来越多、快捷键越来越密集的时候，不可避免地会出现快捷键冲突——两个功能绑了同一个组合键，或者某个快捷键和系统全局热键撞车了。解决这个问题的标准做法是允许用户自定义快捷键，让用户根据自己的使用习惯重新绑定。

现在问题来了：怎么让用户录入一个快捷键？你可能会想到用一个 QLineEdit 加上 `keyPressEvent`——但这条路走下去你会发现事情远没有想象的那么简单。用户按下的可能不是单个按键，而是一个组合键（Ctrl+Shift+A），你需要正确解析修饰键（Ctrl、Shift、Alt、Meta）和主键的组合；你需要处理按键释放事件来判断"录入完成"；你需要处理特殊情况比如单独按下 Ctrl 不算一个有效的快捷键。如果你自己从头实现这些逻辑，代码量不会少，而且容易出 bug。

Qt 提供了一个现成的控件来解决这个问题：QKeySequenceEdit。QKeySequenceEdit 是一个专门用于录入快捷键的小控件，它的外观就是一个普通的文本输入框——当它获得焦点时，用户按下任何按键组合，控件会自动识别并显示对应的快捷键文本（比如 "Ctrl+Shift+A"）。你不需要处理任何键盘事件，只需要监听它的 `keySequenceChanged` 信号就能拿到用户录入的 QKeySequence 对象。我们今天来把 QKeySequenceEdit 的四个核心用法讲清楚：快捷键录入的基本场景、keySequenceChanged 信号获取录入结果、setKeySequence 设置默认快捷键、以及和 QAction::setShortcut 结合的完整热键配置流程。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QKeySequenceEdit 属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QKeySequenceEdit 操作的核心数据类型是 QKeySequence，QKeySequence 属于 QtGui 模块——但因为 Widgets 依赖 Gui，所以不需要额外链接。QKeySequence 可以表示最多包含 4 个按键组合的序列（比如 "Ctrl+X, Ctrl+C" 表示先按 Ctrl+X 再按 Ctrl+C），但 QKeySequenceEdit 在默认模式下只录入单个组合键（一个 QKeySequence 中只有一个按键组合）。如果你需要支持多步快捷键序列，需要自己组合多个 QKeySequenceEdit 或者进行额外的逻辑处理。

## 3. 核心概念讲解

### 3.1 用户自定义快捷键的录入场景

我们先来看 QKeySequenceEdit 的基本用法。创建一个 QKeySequenceEdit 实例，把它放到你的布局中，当控件获得焦点后用户按下任何按键组合，控件会自动显示对应的快捷键文本。它看起来就是一个带提示文字的输入框——提示文字是"Press shortcut"（或系统语言的对应翻译），用户按下组合键后文本会替换为按键序列的可读表示。

```cpp
auto *shortcutEdit = new QKeySequenceEdit();

// 用户在控件中按下 Ctrl+S，控件显示 "Ctrl+S"
// 用户按下 Ctrl+Shift+A，控件显示 "Ctrl+Shift+A"
```

QKeySequenceEdit 内部处理的键盘逻辑比你想象的要复杂。它会自动识别修饰键（Qt::ControlModifier、Qt::ShiftModifier、Qt::AltModifier、Qt::MetaModifier）和主键的组合，排除无效的单独修饰键输入。也就是说，如果用户只按下了 Ctrl 键而不按其他键，QKeySequenceEdit 不会认为这是一个有效的快捷键录入——它必须等到一个完整的主键按下才会确认录入。所谓"主键"就是字母键（A-Z）、数字键（0-9）、功能键（F1-F12）、特殊键（Space、Return、Tab 等），而 Ctrl、Shift、Alt、Meta 是"修饰键"，它们必须配合主键才能构成有效的快捷键。

QKeySequenceEdit 还会自动处理平台差异。在 Windows 和 Linux 上，Ctrl 键显示为 "Ctrl"；在 macOS 上，Command 键（Meta 键）显示为 Cmd 符号。这是通过 QKeySequence 的内部转换实现的——QKeySequence 的 `toString()` 方法会根据当前平台自动选择合适的修饰键显示名称。

在布局上，QKeySequenceEdit 通常和一个 QLabel 配对使用——Label 说明"这个快捷键是干什么的"，后面跟着 QKeySequenceEdit 用于录入。在设置页面中，你可能会看到一排这样的组合：

```text
保存:     [Ctrl+S      ]
撤销:     [Ctrl+Z      ]
全选:     [Ctrl+A      ]
自定义操作: [            ]  ← 等待用户录入
```

这种布局的典型实现方式是用 QFormLayout——每个快捷键配置项是一个"标签 + 控件"的行：

```cpp
auto *formLayout = new QFormLayout();
formLayout->addRow("保存:", new QKeySequenceEdit());
formLayout->addRow("撤销:", new QKeySequenceEdit());
formLayout->addRow("全选:", new QKeySequenceEdit());
```

### 3.2 keySequenceChanged 信号获取录入结果

QKeySequenceEdit 最核心的信号是 `keySequenceChanged(const QKeySequence &)`。当用户在控件中完成一次快捷键录入后，这个信号会被触发，参数就是用户录入的 QKeySequence 对象。

```cpp
auto *shortcutEdit = new QKeySequenceEdit();

connect(shortcutEdit, &QKeySequenceEdit::keySequenceChanged,
        this, [](const QKeySequence &sequence) {
    if (sequence.isEmpty()) {
        qDebug() << "快捷键已清除";
    } else {
        qDebug() << "用户录入了快捷键:" << sequence.toString();
    }
});
```

`QKeySequence::isEmpty()` 可以判断快捷键是否为空——当用户按下了 Escape 键或 Backspace 键时，QKeySequenceEdit 会清除当前录入，把快捷键设为空序列。这其实是 QKeySequenceEdit 的一个内置行为：Escape 键用于取消当前录入，Backspace 键用于清除已录入的快捷键。用户可以通过这种方式"删除"一个已经设置的快捷键。

`QKeySequence::toString()` 返回快捷键的可读文本表示。默认情况下它使用 QKeySequence::NativeText 格式——这个格式会在 macOS 上显示 Cmd 符号，在 Windows/Linux 上显示 Ctrl。如果你需要一个跨平台一致的格式（比如存储到配置文件中），可以使用 QKeySequence::PortableText：

```cpp
QKeySequence seq("Ctrl+S");

// NativeText: "Ctrl+S" (Windows/Linux) 或 "Cmd+S" (macOS)
qDebug() << seq.toString(QKeySequence::NativeText);

// PortableText: 总是 "Ctrl+S"
qDebug() << seq.toString(QKeySequence::PortableText);
```

在存储快捷键配置时，建议使用 PortableText 格式——这样配置文件在不同平台之间是通用的。在显示给用户看时，使用 NativeText 或默认的 toString()（它等同于 NativeText）。

还有一个实用的方法是 `QKeySequence::count()`——它返回快捷键序列中包含的按键组合数量。单个快捷键（如 Ctrl+S）的 count() 返回 1，多步快捷键序列（如 Ctrl+K, Ctrl+C）的 count() 返回 2。在 QKeySequenceEdit 的默认模式下，count() 通常总是 1。

如果你需要判断用户录入的快捷键是否与某个已知的快捷键相同，直接用 `==` 比较即可：

```cpp
QKeySequence expected("Ctrl+S");
connect(shortcutEdit, &QKeySequenceEdit::keySequenceChanged,
        this, [expected](const QKeySequence &actual) {
    if (actual == expected) {
        qDebug() << "用户录入了预期的快捷键";
    }
});
```

### 3.3 setKeySequence() 设置默认快捷键

除了让用户从空白状态开始录入，你还经常需要给 QKeySequenceEdit 设置一个默认的快捷键——比如应用有推荐的默认快捷键方案，用户打开设置页面时应该看到当前的快捷键值。`setKeySequence(const QKeySequence &)` 就是做这件事的。

```cpp
auto *shortcutEdit = new QKeySequenceEdit();

// 设置默认快捷键为 Ctrl+S
shortcutEdit->setKeySequence(QKeySequence("Ctrl+S"));

// 或者用 Qt 内置的标准快捷键
shortcutEdit->setKeySequence(QKeySequence::Save);
// QKeySequence::Save 在不同平台上可能是 Ctrl+S 或 Cmd+S
```

QKeySequence 的构造函数接受多种参数形式。你可以用字符串构造：`QKeySequence("Ctrl+Shift+A")`，Qt 会自动解析字符串中的修饰键和主键。你也可以用 Qt::Key 枚举值加修饰键构造：`QKeySequence(Qt::CTRL | Qt::Key_S)`。第一种方式（字符串构造）可读性更好，第二种方式（枚举构造）类型安全性更强。

Qt 还提供了一组标准快捷键常量，定义在 QKeySequence::StandardKey 枚举中。这些常量会自动适配当前平台的快捷键约定：

```cpp
QKeySequence::Copy       // Ctrl+C (Win/Linux) 或 Cmd+C (macOS)
QKeySequence::Paste      // Ctrl+V 或 Cmd+V
QKeySequence::Cut        // Ctrl+X 或 Cmd+X
QKeySequence::Save       // Ctrl+S 或 Cmd+S
QKeySequence::Open       // Ctrl+O 或 Cmd+O
QKeySequence::Close      // Ctrl+W 或 Cmd+W
QKeySequence::Quit       // Ctrl+Q 或 Cmd+Q
QKeySequence::Undo       // Ctrl+Z 或 Cmd+Z
QKeySequence::Redo       // Ctrl+Y 或 Cmd+Shift+Z
QKeySequence::SelectAll  // Ctrl+A 或 Cmd+A
QKeySequence::Find       // Ctrl+F 或 Cmd+F
QKeySequence::Print      // Ctrl+P 或 Cmd+P
```

`keySequence()` 是对应的 getter 方法，返回当前 QKeySequenceEdit 中的快捷键。你可以用这个方法在设置页面关闭时收集所有快捷键配置。

有一个需要注意的行为：`setKeySequence()` 会触发 `keySequenceChanged` 信号。这意味着如果你在初始化界面时通过代码设置了默认快捷键，你的信号处理代码也会被执行。如果你不希望这种情况发生（通常你不需要在初始化时响应对默认值的"修改"），可以在初始化完成之前先不连接信号，或者用一个布尔标志位来区分"程序设置"和"用户操作"。

```cpp
// 方式 1: 初始化后再连接信号
shortcutEdit->setKeySequence(QKeySequence("Ctrl+S"));
// 初始化完成后...
connect(shortcutEdit, &QKeySequenceEdit::keySequenceChanged,
        this, &MyClass::onShortcutChanged);

// 方式 2: 用标志位过滤初始化设置
m_initializing = true;
shortcutEdit->setKeySequence(QKeySequence("Ctrl+S"));
m_initializing = false;

// 在槽函数中:
void onShortcutChanged(const QKeySequence &seq)
{
    if (m_initializing) return;
    // 处理用户操作
}
```

`clear()` 方法会清除当前的快捷键，效果等同于 `setKeySequence(QKeySequence())`。用户也可以通过在控件中按下 Escape 或 Backspace 键来清除快捷键。

### 3.4 与 QAction::setShortcut() 结合的完整热键配置流程

QKeySequenceEdit 的最终目的通常是为 QAction 设置快捷键。QAction 是 Qt 中"动作"的抽象——菜单项、工具栏按钮、快捷键都可以关联到同一个 QAction 上。`QAction::setShortcut(const QKeySequence &)` 为一个动作设置快捷键，当用户按下对应的按键组合时，QAction 的 `triggered()` 信号会被触发。

一个完整的"用户自定义快捷键并应用到 QAction"的流程是这样的：

首先，创建 QAction 并设置初始快捷键。然后在设置页面中为每个需要自定义快捷键的 QAction 创建一个 QKeySequenceEdit，用 `setKeySequence()` 设置为当前快捷键值。当用户在 QKeySequenceEdit 中录入新的快捷键后，通过 `keySequenceChanged` 信号获取新值，调用对应的 `QAction::setShortcut()` 应用更改。

```cpp
class ShortcutConfigPanel : public QWidget
{
    Q_OBJECT

public:
    explicit ShortcutConfigPanel(QWidget *parent = nullptr)
        : QWidget(parent)
    {
        // 创建动作
        m_saveAction = new QAction("保存", this);
        m_saveAction->setShortcut(QKeySequence::Save);
        connect(m_saveAction, &QAction::triggered,
                this, []() { qDebug() << "保存操作被触发"; });

        m_undoAction = new QAction("撤销", this);
        m_undoAction->setShortcut(QKeySequence::Undo);
        connect(m_undoAction, &QAction::triggered,
                this, []() { qDebug() << "撤销操作被触发"; });

        // 创建快捷键配置面板
        auto *layout = new QFormLayout(this);

        auto *saveEdit = new QKeySequenceEdit();
        saveEdit->setKeySequence(m_saveAction->shortcut());
        layout->addRow("保存:", saveEdit);

        auto *undoEdit = new QKeySequenceEdit();
        undoEdit->setKeySequence(m_undoAction->shortcut());
        layout->addRow("撤销:", undoEdit);

        // 连接信号: 快捷键变化时更新 QAction
        connect(saveEdit, &QKeySequenceEdit::keySequenceChanged,
                this, [this](const QKeySequence &seq) {
            m_saveAction->setShortcut(seq);
            qDebug() << "保存快捷键已更新为:" << seq.toString();
        });

        connect(undoEdit, &QKeySequenceEdit::keySequenceChanged,
                this, [this](const QKeySequence &seq) {
            m_undoAction->setShortcut(seq);
            qDebug() << "撤销快捷键已更新为:" << seq.toString();
        });
    }

private:
    QAction *m_saveAction = nullptr;
    QAction *m_undoAction = nullptr;
};
```

这里有一个非常重要的问题需要处理：快捷键冲突检测。如果用户把"保存"和"撤销"都设置为 Ctrl+S，那按下 Ctrl+S 时两个动作都会被触发——这显然不是用户期望的行为。所以在应用新的快捷键之前，你应该检查它是否与其他动作的快捷键冲突。

```cpp
/// @brief 检查快捷键是否与其他动作冲突
bool isShortcutConflict(const QKeySequence &seq,
                        const QList<QAction *> &actions,
                        QAction *exclude)
{
    if (seq.isEmpty()) return false;

    for (auto *action : actions) {
        if (action == exclude) continue;
        if (action->shortcut() == seq) {
            return true;
        }
    }
    return false;
}

// 在应用新快捷键之前检查冲突
connect(saveEdit, &QKeySequenceEdit::keySequenceChanged,
        this, [this](const QKeySequence &seq) {
    if (isShortcutConflict(seq, m_allActions, m_saveAction)) {
        QMessageBox::warning(this, "快捷键冲突",
            QString("快捷键 %1 已被其他操作使用，请选择其他快捷键。")
                .arg(seq.toString()));
        // 恢复原来的快捷键
        saveEdit->setKeySequence(m_saveAction->shortcut());
        return;
    }
    m_saveAction->setShortcut(seq);
});
```

`QAction::shortcuts()` 方法返回一个 `QList<QKeySequence>`——QAction 支持为一个动作设置多个快捷键。当你调用 `setShortcut()` 时会替换掉所有快捷键，只保留一个。如果你想添加额外的快捷键而不替换原有的，可以用 `setShortcuts(const QList<QKeySequence> &)` 传入一个列表，或者用 `addAction()` 的重载版本。在快捷键配置面板的场景中，通常只需要一个主快捷键，所以 `setShortcut()` 就够了。

最后提一下持久化的问题。用户自定义的快捷键配置需要保存到磁盘上，下次启动时恢复。保存时用 `QKeySequence::toString(QKeySequence::PortableText)` 转成字符串存入 QSettings 或 JSON 文件；恢复时用 `QKeySequence(storedString)` 从字符串构造 QKeySequence，然后调用 `setKeySequence()` 设置到 QKeySequenceEdit，同时调用 `setShortcut()` 应用到 QAction。

```cpp
// 保存
QSettings settings;
settings.setValue("shortcuts/save",
    m_saveAction->shortcut().toString(QKeySequence::PortableText));

// 恢复
QSettings settings;
QString saved = settings.value("shortcuts/save").toString();
if (!saved.isEmpty()) {
    m_saveAction->setShortcut(QKeySequence(saved));
    saveEdit->setKeySequence(QKeySequence(saved));
}
```

## 4. 踩坑预防

第一个坑是 `setKeySequence()` 会触发 `keySequenceChanged` 信号。如果你在初始化界面时通过代码设置了默认快捷键，你的信号处理代码也会被执行。可以在初始化完成后再连接信号，或者用标志位过滤。

第二个坑是单独按下修饰键不算有效快捷键。用户必须按下修饰键 + 主键的组合才算一次有效的录入。如果用户只按了 Ctrl 键然后松开，QKeySequenceEdit 不会发出 `keySequenceChanged` 信号。

第三个坑是快捷键冲突不会自动检测。多个 QAction 绑定同一个快捷键时，按键按下后所有匹配的动作都会被触发。你需要在应用新快捷键之前手动检查冲突。

第四个坑是 `QAction::shortcut()` 只返回主快捷键。如果你通过 `setShortcuts()` 设置了多个快捷键，`shortcut()` 只返回第一个。获取全部快捷键应该用 `shortcuts()`。

第五个坑是跨平台快捷键差异。Ctrl 键在 macOS 上通常对应 Cmd 键（Meta 键）。使用 QKeySequence::StandardKey 枚举（如 QKeySequence::Save）可以自动适配平台差异；直接使用字符串 "Ctrl+S" 在 macOS 上可能不符合用户的操作习惯。

## 5. 练习项目

我们来做一个综合练习：创建一个"快捷键配置面板"窗口，展示 QKeySequenceEdit 和 QAction 的完整协作流程。窗口包含一个菜单栏，菜单栏有一个"操作"菜单，里面有三个菜单项：新建（默认 Ctrl+N）、保存（默认 Ctrl+S）、关闭（默认 Ctrl+W）。窗口中央是一个 QFormLayout 构建的配置面板，每一行是一个快捷键配置项——左边是操作名称，右边是 QKeySequenceEdit。初始时每个 QKeySequenceEdit 显示对应 QAction 的当前快捷键。当用户修改某个 QKeySequenceEdit 的值时，实时更新对应 QAction 的快捷键。如果新快捷键与其他操作冲突，弹出 QMessageBox 警告并恢复原值。窗口底部有一个文本区域（QPlainTextEdit，只读），显示最近触发的操作名称和快捷键。每次用户通过快捷键或菜单触发某个 QAction 时，在文本区域追加一条记录。

几个提示：QAction 的 `triggered()` 信号连接到一个统一的日志槽函数，在槽函数中用 `sender()` 获取发送者并追加日志；冲突检测用一个辅助函数遍历所有 QAction 检查 shortcut 是否重复；QKeySequenceEdit 的 `keySequenceChanged` 信号中先检测冲突再决定是否应用。

## 6. 官方文档参考链接

[Qt 文档 · QKeySequenceEdit](https://doc.qt.io/qt-6/qkeysequenceedit.html) -- 快捷键录入控件

[Qt 文档 · QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html) -- 快捷键数据类型

[Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html) -- 动作抽象（菜单/工具栏/快捷键）

[Qt 文档 · QKeySequence::StandardKey](https://doc.qt.io/qt-6/qkeysequence.html#StandardKey-enum) -- 标准快捷键枚举

---

到这里，QKeySequenceEdit 的四个核心维度我们就全部讲完了。它是一个专门用于快捷键录入的控件，省去了手动处理键盘事件的麻烦。`keySequenceChanged` 信号在用户完成录入后触发，参数就是可以直接使用的 QKeySequence 对象。`setKeySequence()` 用于设置默认值或恢复之前的配置。和 QAction::setShortcut() 结合时，完整的流程是：从 QAction 获取当前快捷键设置到 QKeySequenceEdit，用户修改后通过信号获取新值，检测冲突后应用到 QAction。加上 QSettings 持久化，就构成了一个完整的用户自定义快捷键功能。

## 进阶：QKeySequenceEdit 进阶


[3.25 QTextBrowser 进阶](25-qtextbrowser) 收尾把话递到了最后一站，说本篇是个只管一件事的小控件，录入快捷键、拦截冲突，思路与前四站完全两样。这话不虚。输入类前四站处理的都是文字，本站的 QKeySequenceEdit 收的是按键，您敲下的组合被它收进一个 QKeySequence，再由您设到 QAction 或 QShortcut 上去。入门篇把创建控件、监听 keySequenceChanged、拿到值设给 QAction 的流程跑通了，真放进一个有几十个配置项的设置面板，问题立刻浮出来：值在什么时刻才算落定，两个配置项设成了同一个键谁来报，Windows 上录好的序列拿到 macOS 上还算不算数。本篇按录制、冲突、跨平台的次序过完。

咱们按这样的次序走，从按键在控件里怎么被收下看起，跟着是收尾信号的次序与恢复旧值的位置，再过多键序列与冲突检测，跨平台的解析与显示收尾。正文里的行号都带着出处，示例代码在 examples/advanced/03-qtwidgets/26-qkeysequenceedit-advanced/，Qt 内部实现指源码树里的 qkeysequenceedit.cpp、qkeysequence.cpp、qshortcutmap.cpp 与 qaction.cpp。

### 壳是一枚 QLineEdit，录制全在 keyPressEvent 一处

QKeySequenceEdit 本体是个 QWidget，里面住一枚 QLineEdit（qkeysequenceedit.cpp 第 22-24 行），构造时 setFocusProxy 把焦点交给外壳（第 41 行），键事件全归 keyPressEvent 处理，位置在 qkeysequenceedit.cpp 第 308-377 行。咱们按落下的顺序一段段看这个函数。第一颗键落下时 prevKey 还是 -1，clear() 在这里把旧序列清空，新一轮累积从头开始（第 319-322 行）。跟着是修饰键的关卡，您按下 Ctrl、Shift、Alt、Meta 或者无法识别的键，函数直接返回，什么也不记（第 325-331 行）。主键连同修饰一起入库（第 366-367 行），Ctrl、Meta、Alt 三个修饰键由 translateModifiers 直译（第 51-62 行），Shift 单独走 QKeyMapper::possibleKeys，从当前布局能产出的键值里，挑出带这套修饰的键值（第 343-360 行），Ctrl+Shift+1 才不会跟 Ctrl+! 混在一起。三类键受到的待遇，咱们列成表：

| 按下的键 | keyPressEvent 的处理 |
| ---- | ---- |
| 修饰键单独按下（Ctrl、Shift、Alt、Meta） | 只清掉占位文本，不记入序列 |
| 收尾键（默认 Tab 与 Backtab） | 触发 finishEditing，录制收尾 |
| 其余主键 | 连同修饰存入序列，行编辑框刷新显示 |

event() 里还有两处要看。ShortcutOverride 一律 accept（第 287-289 行），应用里已经绑定的 Ctrl+S 不会趁控件有焦点抢走按键，您才可能把旧快捷键原样录进来替换它。QEvent::Shortcut 则被直接吞掉，返回 true（第 285-286 行）。控件另有一个顺手的开关，setClearButtonEnabled(true) 把清除按钮转发给内部那枚 QLineEdit（第 159-164 行，Qt 6.4 引入），init 里把 lineEdit 的 textChanged 连去了 clear（第 25-29 行），点掉清除图标文本变空，整条序列跟着清空，一键清空是现成的。

流传很广的说法是，按了修饰键切走焦点，控件会留下显示 Ctrl+ 的残留文本，录制却取消了。咱们对着 6.9.1 的源码把这句改掉。行编辑框的文本只在主键入库后才刷新（第 375 行），修饰键单独按下根本不写文本。焦点离开走的是 finishEditing，resetState 按当前 keySequence 重写文本、放回 Press shortcut 占位符（第 64-71 行），残留的 Ctrl+ 在这个版本不存在。真实的行为另有两件，后果都比残留文本重。其一，旧值在第一颗键落下的那一刻就被清掉了（第 320 行），您点进控件按了一下 Ctrl 又反悔，点进别的控件，序列只剩空值，之前的绑定没了。其二，录到一半就点走，比如 Ctrl+S 已入库、框里显示 Ctrl+S, ...，focusOutEvent 照样 finishEditing（第 412-418 行），这半截被当正式值提交。所以恢复逻辑要写在 editingFinished 里，检查 keySequence().isEmpty()，为空就把旧值放回去。示例的 onEditingFinished 是现成样板，出处 shortcut_conflict_panel.cpp 第 207-213 行。

### 收尾的路都汇到 finishEditing，两条信号分了工

finishEditing 是收尾的唯一出口（第 73-80 行），进去做两件事，resetState 把行编辑框文本按 keySequence 重写、占位符放回（第 64-71 行），跟着发两条信号（第 78-79 行），keySequenceChanged 在前，editingFinished 在后。能把录制送进这个出口的路径有四条。收尾键是一条，Tab 与 Backtab 默认在 finishingKeyCombinations 里（init 第 33 行），keyPressEvent 认出它就收尾（第 312-315 行）。计时是一条，最后一颗键松开后 1 秒（keyReleaseEvent 第 386-391 行起 releaseTimer，timerEvent 第 398-407 行收尾），计时从松开那一刻起算，按住不放就永远不收尾。数量是一条，录满上限立即收尾（第 387-390 行）。焦点是一条，focusOutEvent 收尾（第 412-418 行），例外是 Qt::PopupFocusReason 引起的焦点切换不算离开（第 415 行），您在控件旁边弹个提示气泡，录制悬着不收尾，别在气泡的显示逻辑里等 editingFinished。

两条信号的分工值得单独说。程序里调 setKeySequence 只发 keySequenceChanged，不发 editingFinished（第 231-258 行，发射在第 257 行）。所以在 editingFinished 的槽里调 setKeySequence 恢复旧值，不会把自己再触发一遍，恢复逻辑放这里是稳的。反过来，把“这是用户录完的值”这类判定挂到 keySequenceChanged 上就没了依据，程序赋值也会过一遍您的槽。示例把两条连接分开各管各的，editingFinished 管恢复，keySequenceChanged 管刷新，出处 shortcut_conflict_panel.cpp 第 73-78 行，咱们照这个分法走就行。

### 多键序列默认开着，上限四段从构造就在

入门篇说过 QKeySequenceEdit 默认只录单个组合键，这句话 6.9.1 里站不住。maximumSequenceLength 属性 Qt 6.5 引入，默认 4，上限也是 4（qkeysequenceedit.cpp 第 173-181 行），文件头部的 static_assert 把 MaxKeyCount == 4 写成编译期检查（第 16 行），整条录制管线就是按四段铺的。没录满时，长这样：Ctrl+K 落库后框里显示 Ctrl+K, ...（第 371-374 行），下一颗键续上，或者等 1 秒把已有段落收尾。VSCode 把 Ctrl+K, Ctrl+C 给注释代码用，QKeySequenceEdit 默认就能录下这样的序列，您一个属性都不用改。

这个属性的边界有两处要留神。setMaximumSequenceLength 收到越界值不抛异常，qWarning 之后保留旧值（第 192-196 行），您给配置面板传 0 或者 8 都等于白设。把上限往小调时，已有的超长序列被当场截断（第 198-203 行）。收尾键列表 finishingKeyCombinations，同样 Qt 6.5 引入（第 206-229 行），默认 {Qt::Key_Tab, Qt::Key_Backtab}（init 第 33 行）。您想让 Tab 不再收尾，改由别的键收尾，换这个列表就行。普通桌面应用的快捷键配置单段组合占绝大多数，把上限收到 1 是设置面板更常见的选择，编辑器体系才需要四段。

### 冲突要在设上去之前查，Qt 的兜底只兜一半

咱们把冲突检测的几个维度摆成表，每层查的东西不同，示例的 refreshAllStatus 走了保留键、精确重复两道，前缀一道留到结语实验再补上，出处 shortcut_conflict_panel.cpp 第 172-188 行：

| 检测维度 | 查法 |
| ---- | ---- |
| 系统保留键 | 对照已知保留键列表，命中只警告不拒绝 |
| 前缀冲突 | matches() 双向扫描，出现 PartialMatch 即报 |
| 重复绑定 | 与面板内其他条目比精确相等 |
| 真冲突落地 | Qt 自己处理，谁都不触发，stderr 一行警告 |

#### 系统保留键查表拦在前头

操作系统有一批快捷键应用抢不过：Windows 的 Win+L 锁屏、Win+D 显示桌面，macOS 的 Cmd+Space 聚焦搜索，Ctrl+Space 的输入法切换两边平台都有。后果是把这些键设给某项操作后，按键被系统截走，应用收不到事件，界面上却显示设置成功，用户按了没反应还找不到原因。检测没有跨平台的统一方案，Windows 上可以用 RegisterHotKey 试注册，注册失败即被占用，这是 Win32 的常规做法，跟 Qt 无关。macOS 的系统级快捷键由系统接走，基本无从探测。咱们能做的是维护一份已知保留键列表，检测时加一道比对，示例的 kSystemReservedShortcuts 列的就是这些键，出处 shortcut_conflict_panel.cpp 第 20-25 行。表永远列不全，您在界面上标注“可能被系统拦截”，比断言不可用诚实，示例的橙色标签用的就是这个措辞（第 173-179 行）。

#### == 比较查不出前缀冲突，matches() 才看得见

QKeySequence 的 == 是整条序列的精确比较，Ctrl+S 与 Ctrl+Shift+S 不相等，Ctrl+K 与 Ctrl+K, Ctrl+C 也不相等。可 Qt 的快捷键分发认前缀，QShortcutMap::find 扫注册表时，找到 ExactMatch 就不再收 PartialMatch，出处 qshortcutmap.cpp 第 437-439 行，注释原话是有了 identicals 就用不着 partials。于是 Ctrl+K 单步与 Ctrl+K, Ctrl+C 两步并存时，您按下 Ctrl+K，单步立即命中收走按键，两步序列永远等不到第二段。前缀冲突用 == 永远查不出来，得用 matches()，它返回三态：

| matches 返回值 | 含义 |
| ---- | ---- |
| NoMatch | 两条序列沾不上边 |
| PartialMatch | 一条是另一条的前缀 |
| ExactMatch | 完全相同 |

方向是单向的，短序列 matches 长序列给 PartialMatch，反过来在开头就返回 NoMatch（qkeysequence.cpp 第 1354-1359 行），咱们扫描时得两个方向都做，漏了方向就漏了冲突。示例第 141 行用的是精确相等，前缀冲突它查不出，结语里的实验会让面板当场报出来。

#### 检测面要扫 shortcuts()，不止 shortcut() 一个

QAction::setShortcuts 一次能挂多个快捷键，QKeySequence::Copy 这类 StandardKey 在 Windows 上本身就带两个绑定，Ctrl+C 之外还有 Ctrl+Ins（qkeysequence.cpp 第 229 行的标准表里写着），Cut 那行同样带两个，Ctrl+X 与 Shift+Del 并用（第 228 行）。您检测时如果只拿 shortcut() 比，漏掉的就可能是真实的冲突，shortcut() 的实现只回 shortcuts() 列表的第一个元素，出处 qaction.cpp 第 343-350 行，后面那些它不管。遍历 shortcuts() 全量比对，检测面才算扫全。

#### 真冲突落地时 Qt 谁都不触发，只在 stderr 喊一声

最坏的情况咱们也交代一下。前面三道都漏了、两个 QAction 真挂上同一个键，QShortcutMap 找出一组 identicals，dispatchEvent 从里挑一个 owner，把带歧义标记的 QShortcutEvent 发过去，出处 qshortcutmap.cpp 第 605-606 行，QAction::event 收到 isAmbiguous 的事件，打一行 Ambiguous shortcut overload 警告，拒绝激活（qaction.cpp 第 1043-1047 行）。后果是两个动作都不触发，界面上零提示，警告只在 stderr 里，用户看到的就是快捷键失灵。所以面板必须在设上去之前自查，Qt 的兜底保证不出乱子，不保证能用。

### Cmd+S 解析不出，Apple 平台把 Ctrl 和 Meta 对调

有一道流传很广的调试题，`QKeySequence a("Ctrl+S")` 与 `b("Cmd+S")` 在 macOS 上比较，相等吗？常见的解释是 Cmd 在 macOS 上解析成 Qt::META，跟 Ctrl 的 Qt::CTRL 不同，所以不等。这个解释两头都不对，咱们对着源码过一遍。解析这头，字符串里认得的修饰键名只有 Ctrl、Shift、Alt、Meta。NativeText 与 PortableText 的表里都没有 Cmd，出处 qkeysequence.cpp 第 1061-1065 与 1070-1074 行。解析不出的段落落成 Qt::Key_unknown（第 1147-1148 行），存进序列（第 1018 行）。b 非空、却是按不出来的无效值，isEmpty 查的只是首键是否为零（第 918-921 行），== 自然不等。要表达 Command+Space，写的该是 Ctrl+Space，Qt 把 Ctrl 对调到了 Command 键上。麻烦跟着就来，这串放到 Windows 和 Linux 又落回物理 Ctrl+Space，恰好是输入法切换，跨平台保留键表没法用同一个串表达，得按平台分别建，示例的保留键列表就是这么给各条目注明平台的。

咱们再看对调。QKeySequence 的类文档把规则写在明面上，Apple 平台上，“Ctrl”、Qt::CTRL 与 Qt::ControlModifier 对应键盘上的 Command 键，“Meta”与 Qt::MetaModifier 对应 Control 键，出处 qkeysequence.cpp 第 199-204 行，您写一遍快捷键描述，到 macOS 上自动落对位置。解析侧的 decodeString 建 NativeText 修饰表时，起手就查 Qt::AA_MacDontSwapCtrlAndMeta（第 1048-1058 行），默认对调，⌘ 符号记在 Qt::CTRL 名下。物理层面 macOS 的按键翻译做同一件事，用户按下 Command，事件报上来的修饰就是 ControlModifier。想回到字面对应，您把这个属性设回去，适配就关了。跨平台还有更省事的一档，QKeySequence(QKeySequence::Save) 这类 StandardKey 构造，示例十行默认值全用它（shortcut_conflict_panel.cpp 第 100-111 行），保存、撤销、复制在各平台自动到位。

### 存储认 PortableText，显示认 NativeText

入门篇说 toString() 默认给 NativeText，这个说法咱们得纠正：6.9.1 的默认参数是 PortableText（qkeysequence.h 第 141 行），存配置直接 seq.toString() 拿到的就是可移植格式。NativeText 要显式给，给显示用。QKeySequenceEdit 刷新行编辑框时传的就是它，出处 qkeysequenceedit.cpp 第 69 行，macOS 上出来的是菜单栏里那套 ⌘、⌥、⇧、⌃ 符号（encodeString 走 appleSymbolForQtKey，qkeysequence.cpp 第 1233-1258 行）。两种格式各有各的去处：

| SequenceFormat | 输出长相与去处 |
| ---- | ---- |
| NativeText | 平台符号与翻译名，macOS 出 ⌘，给界面显示 |
| PortableText | Ctrl、Meta 这类拉丁名，写进配置文件 |

NativeText 的麻烦在翻译名与符号。非 Apple 平台的 encodeString，对 NativeText 会取翻译名（qkeysequence.cpp 第 1263-1270 行）。德语版把 Ctrl 译作 Strg，Shift 译作 Umschalt，qtbase_de.ts 的 QShortcut 段里就能对上，Qt 的键序列测试也拿 Strg+K 当译名样本。装上德语语言包跑 toString(NativeText)，出来的是 Strg+S。把这个返回值存进文件，换一台语言不同的机器，解析时翻译表对不上，段落照旧落成 Key_unknown，序列就废了。PortableText 的表永远是五个拉丁名（第 1070-1074 行），到哪台机器都认得。读回这边还有个默认值的不对称，字符串构造函数默认 NativeText（qkeysequence.h 第 121 行），fromString 默认 PortableText（第 142 行）。存的是 PortableText 串，读回用 fromString 显式带上格式最稳，字符串构造其实也认拉丁名（NativeText 的解析表把未翻译名排在最后，qkeysequence.cpp 第 1087 行），您只是别让翻译名混进存档。

自定义快捷键显示组件时还有一档可查：想拿某个标准操作在当前平台的真实绑定列表，QKeySequence::keyBindings(QKeySequence::Save) 返回的就是它，出处 qkeysequence.h 第 149 行，按列表顺序展示比您自己硬编码可靠。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，QKeySequenceEdit 在 QtWidgets，QKeySequence 在 QtGui，链接 Qt6::Widgets 即可，多键序列相关属性要求 Qt 6.5 起的版本。

[Qt 文档 · QKeySequenceEdit](https://doc.qt.io/qt-6/qkeysequenceedit.html) -- 录入控件，maximumSequenceLength、finishingKeyCombinations 与 editingFinished 都在这页

[Qt 文档 · QKeySequence](https://doc.qt.io/qt-6/qkeysequence.html) -- 序列数据类型，SequenceFormat、matches 与 keyBindings 的说明

[Qt 文档 · QKeySequence::StandardKey](https://doc.qt.io/qt-6/qkeysequence.html#StandardKey-enum) -- 跨平台标准快捷键枚举

[Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html) -- 动作抽象，setShortcuts 与 shortcuts 的说明

---

输入类五连到本篇收官。QLineEdit 管单行文字，QTextEdit 与 QPlainTextEdit 管多行，QTextBrowser 管只读文档，QKeySequenceEdit 管按键，五件控件共用编辑这层外壳，各自收的东西并不相同。下一站换到选择类，[3.27 QComboBox 进阶](27-qcombobox) 讲下拉框，录入这件事从键盘回到列表。想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/26-qkeysequenceedit-advanced/，可执行文件 26-qkeysequenceedit-advanced），十行配置项在源码里对应十个 StandardKey 默认值，界面就是一面冲突检测面板。实验顺着正文走，改哪行、看什么现象，咱们给您列好。第一步把 shortcut_conflict_panel.cpp 第 141 行的 existing == sequence，换成 existing.matches(sequence) != QKeySequence::NoMatch，再把“新建文件”设成 Ctrl+K、“查找”设成 Ctrl+K, Ctrl+C。原来 == 扫不出，面板不报，换完之后“查找”一行的标签当场变红，报“冲突：新建文件”，前缀冲突就落进了面板。第二步在第 56 行 new QKeySequenceEdit 后面补一行，m_entries[i].sequenceEdit->setMaximumSequenceLength(1)，再按 Ctrl+K、Ctrl+C。第二段进不来（qkeysequenceedit.cpp 第 340-341 行），Ctrl+K 一松手就收尾（第 387-390 行），Ctrl+K, ... 的等待形态根本不出现。第三步把第 207-213 行 onEditingFinished 里空值恢复的分支注释掉，在一行里录一个值（比如第一步那个 Ctrl+K）再回来做本步：点进那一行按一下 Ctrl，再点进另一行的录入框。标签停在“未设置”，旧值回不来，因为第一颗键落下时 clear() 就把它清掉了，出处 qkeysequenceedit.cpp 第 319-322 行。还原代码再做一次，旧值恢复。完成标准咱们列好，十行配置各自恢复正确，Ctrl+K 与 Ctrl+K, Ctrl+C 能报出前缀冲突，保留键给橙色提示。
