---
title: "QFontComboBox：字体下拉框的列表、过滤和绘制"
description: "字体下拉框出厂就配好了什么，setFontFilters 的两道掩码检查怎么走，换了委托或模型之后过滤为什么哑掉，当前字体在列表重建时怎么去留，下拉列表里每一行是怎么画出来的，弹窗的宽度谁定的。行为对照 Qt 6.9.1 源码。"
classes:
  - QFontComboBox
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QFontComboBox：字体下拉框的列表、过滤和绘制

QFontComboBox 是列出系统字体、选完直接给 QFont 的下拉框，您在字体设置那一栏摆的就是它。普通的选择归 QComboBox 管，要弹对话框挑字体的用 QFontDialog，它们的分工写在手册的 [QComboBox](/beginner/03-qtwidgets/27-qcombobox) 与 [QFontDialog](/beginner/03-qtwidgets/65-qfontdialog) 一页里，咱们这一页只看字体下拉框自己的事。

创建它您只要一行的事，您把父对象一起传了进去，列表就由它自己填好了：

```cpp
auto *fontCombo = new QFontComboBox(this);
connect(fontCombo, &QFontComboBox::currentFontChanged,
        this, &EditorWindow::applyFont);
```

## 出厂就配好的那几样

您 new 出来一个 QFontComboBox，一句配置都没写过的，它就已经是可编辑的了，列表也填满了。构造函数里的这几件事是挨个发生的（`qfontcombobox.cpp:402–417`）：把控件当前的 `font()` 记成了初始字体，`setEditable(true)` 打开了编辑，挂一枚 `QStringListModel` 当它的数据源，装上自家的 `QFontFamilyDelegate`，视图设了 `uniformItemSizes`，最后的 `setWritingSystem(QFontDatabase::Any)` 触发了头一轮的填列表。

末尾它还接了两根线，`currentTextChanged` 通向私有的槽，qApp 的 `fontDatabaseChanged` 通向 `updateModel`（`qfontcombobox.cpp:414–417`）。咱们程序跑着的时候系统装了新字体，列表自己就刷新了，您不用动手。

因为它的模型是一枚单列的 `QStringListModel`，`DisplayRole` 里装的就是家族名，所以 QComboBox 那套 `setModelColumn` 在这里没有第二列可喂，`currentData()` 默认的角色上也没存过东西。取选中值的路子就是 `currentText()` 和 `currentFont()`，您走它们就够了。

## setFontFilters 背后的两道掩码检查

您调了 `setFontFilters(QFontComboBox::MonospacedFonts)`，列表立刻就只剩等宽字体了，这件事是同步完成的。`setFontFilters` 把掩码存进了私有的成员，跟着就调了 `updateModel`（`qfontcombobox.cpp:482–484`），真正的过滤在 `updateModel` 里走（`qfontcombobox.cpp:286–349`）：起点是 `QFontDatabase::families(system)`，循环里头一步跳过私有的家族，接着过两道掩码的检查（`qfontcombobox.cpp:312–319`）：

```cpp
if ((filters & scalableMask) && (filters & scalableMask) != scalableMask)
    if (bool(filters & QFontComboBox::ScalableFonts) != QFontDatabase::isSmoothlyScalable(family))
        continue;
if ((filters & spacingMask) && (filters & spacingMask) != spacingMask)
    if (bool(filters & QFontComboBox::MonospacedFonts) != QFontDatabase::isFixedPitch(family))
        continue;
```

两道检查的门槛是同一个写法：掩码设了位、又没设全，才真的开查。您把 `MonospacedFonts | ProportionalFonts` 一起传进去，间距的掩码设全了，这道检查就整个跳过了，效果等同不过滤。流传的解释把它说成二者并集为全集，根子其实在短路里的，短路把判定整个跳了过去。

还有一层咱们要认清楚，QFontDatabase 这边的接口里没有“比例字体”的独立查询，`ProportionalFonts` 只是把 `isFixedPitch()` 的结果反过来用了，要等宽就收为真的，要比例就收为假的。可缩放的那一侧走的是 `isSmoothlyScalable()`，它是平滑缩放的那一档，比 `isScalable()` 的口径更严，位图可缩放的字体算不进来。现代系统装的多是 TrueType 和 OpenType，您拿 `NonScalableFonts` 去筛基本筛不出东西，真正能缩小列表的还是等宽和比例的取值。

## 换了委托或模型，书写系统过滤就哑了

`setWritingSystem()` 您明明调了，列表却纹丝不动的话，多半是您换过委托。这个枚举值寄存在 `QFontFamilyDelegate` 的成员里，`setWritingSystem` 拿 `qobject_cast` 去找它的，找不到就静默地跳过，`updateModel` 还是照跑的（`qfontcombobox.cpp:444–448`）。`writingSystem()` 读回来也是一样的，拿不到委托就还您一个 `QFontDatabase::Any`（`qfontcombobox.cpp:453–458`）。您 `setItemDelegate` 换成自己的委托之后，书写系统的过滤就整条失效了，没有警告的输出也没有断言，它只在出厂的那枚私有委托在位时才工作。

模型那边还守着一道的。`updateModel` 的开头认准的是 `QStringListModel`，看到别的类型就直接返回了（`qfontcombobox.cpp:296–298`），您 `setModel` 换了数据源，字体列表的整套私有机制就退场了，列表从此归您管。想自己接管的话，`QFontDatabase::families(WritingSystem)` 这个重载返回的就是支持指定书写系统的家族，您把结果灌回自己的模型就收工了。

## 当前字体在列表重建时的去留

您在运行中切过滤器，选中的字体会不会掉，答案是掉不掉看它在不在新的结果里。`updateModel` 填列表以前的动作是这样的，它拿 `QFontInfo` 解析出的当前家族去结果里找，家族名带了 “ [风格]” 后缀的形式它也认（`qfontcombobox.cpp:324–326`），找到了就记下偏移，填完的 `setCurrentIndex` 把选中项放回了原位（`qfontcombobox.cpp:347`）。填列表那一下的模型信号被 `QSignalBlocker` 拦着，所以选中项不会被重置打断（`qfontcombobox.cpp:328–339`）。家族掉出过滤的结果才落到第一条并触发 `currentFontChanged`，整份列表被筛空了才把 `currentFont` 重置成空的 `QFont` 再发一次信号（`qfontcombobox.cpp:341–346`）。

`setCurrentFont()` 走的是同一条路。字体和当前的不同时，它改了成员、调了 `updateModel`、补发了信号（`qfontcombobox.cpp:507–515`）。您传一个列表里没有的家族，`updateModel` 找不到偏移的，选中项就落到了第一条，条目上的家族名顺着 `currentTextChanged` 把成员改掉，`currentFontChanged` 跟着就发了。所以从配置文件恢复字体的时候，您要在 `setCurrentFont` 之后对一下 `currentFont().family()` 和预期，对不上的话就是您的机器没装那个字体，它是不报错的。

## 下拉列表里每一行是怎么画的

列表打开时您看到的每一行，左边是一枚小小的图标，中间是放大的家族名，右边是一段示例的文字，这些都出自那枚私有的委托。名称的字号放大到了行字体的一点五倍（`qfontcombobox.cpp:201`），名称用不用家族自己的字体有一条门槛，`writingSystemForFont` 查出这个家族支持的书写系统，拉丁在其中才换成家族自己的字体（`qfontcombobox.cpp:206–208`），纯中文字体的名称就用控件的字体显示了。图标的选择是按可缩放与否来的，在位图和 TrueType 的两枚里挑（`qfontcombobox.cpp:226–229`）。

右侧的那段示例文字，默认取的是 `QFontDatabase::writingSystemSample(system)`（`qfontcombobox.cpp:260`），解析出的书写系统偏向系统界面的语言，简体繁体是互为回退的（`qfontcombobox.cpp:121–129`）。解析成了 Any 又没有自设示例的行，右侧那截就干脆不画了（`qfontcombobox.cpp:257`）。所以您看到的行内预览是按行现算的，每行都现构了 QFont 再做度量的，官方的委托没有做缓存，几百个字体的机器扛得住，低端设备上您再把度量缓存起来也不迟。

## 弹窗宽度与控件本身的宽度

您把控件拉宽了，弹出的列表也跟着变宽了，可是它总比控件宽出一截的。`event()` 里拦下了 Resize，把弹窗的窗口定宽成了 `qMin(width() * 5 / 3, 屏幕的可用宽)`（`qfontcombobox.cpp:532–539`）。`sizeHint()` 的宽度也有讲究，按 14 个 `m` 字符的横向宽度来定（`qfontcombobox.cpp:544–550`），字体家族名普遍比普通的选项长，这个宽度就是给它们留的。

您嫌它宽，想把弹窗压得和控件一样宽的话，官方是没有留接口的，咱们能做的是不动它，或者在布局里控制控件自己的宽度，弹窗是跟着它走的。

## 示例文字与显示字体，6.3 起有官方接口

列表行里的示例文字和名称字体，您想改又不想动委托的话，6.3 起有现成的口子。`setSampleTextForSystem()` 是按书写系统换示例文字的，`setSampleTextForFont()` 是按家族换的，它的级别更高（`qfontcombobox.cpp:565–599` 附近），`setDisplayFont()` 给指定的家族指定显示的字体。三份表都由那枚私有的委托当场消费，名称的字体头一步查 `displayFontForFontFamily`（`qfontcombobox.cpp:210`），示例文字从家族的映射查起，落空了再落到书写系统的映射（`qfontcombobox.cpp:256`）。您只想给少数几个字体换个示例文案，靠它们就够收工了。

## 跑一跑配套的工程

配套的入门示例在 `src/examples/beginner/03-qtwidgets/28-qfontcombobox-beginner/`，咱们用下面的命令构建它，构建完了再运行：

```text
cmake -S src/examples/beginner/03-qtwidgets/28-qfontcombobox-beginner -B build/28-qfontcombobox-beginner
cmake --build build/28-qfontcombobox-beginner
./build/28-qfontcombobox-beginner/28-qfontcombobox-beginner
```

这是个 GUI 的程序，您跑起来会看到窗口左侧的字体设置面板，字体、过滤器、书写系统、大小、粗体斜体的控件都在那里了，右侧是一块预览的区域。您切过滤器的时候，字体列表立刻就收窄了。您切书写系统的话，列表就再筛一轮了。随便动了其中的一项，右侧预览的字体当场就换，左下角的状态栏给出了三个值，它们来自 `QFontInfo` 的解析，写的是 family、styleName 和 pointSize。您把过滤器从“全部字体”的位置切到“等宽字体”，再切回去的，选中项多半还停在原来的字体上，本页讲过的偏移恢复就在您眼前重演了。

## 另见

- [速查：QFontComboBox](/cheatsheet/03-qtwidgets/28-qfontcombobox)，创建、过滤、书写系统和字体信号怎么写的速查卡。
- [手册：QComboBox](/beginner/03-qtwidgets/27-qcombobox)，普通下拉框的可编辑、模型和委托那一套。
- [手册：QFontDialog](/beginner/03-qtwidgets/65-qfontdialog)，弹对话框挑字体的另一条路。
- [教程：为字体选择提供可读的样张：QFontComboBox 和 QLabel](/gui/06-choosing-controls/11-fontcombobox-samples)，选完字体当场看样张的搭配。
- [文档：QFontComboBox（Qt 6）](https://doc.qt.io/qt-6/qfontcombobox.html)，[QFontDatabase（Qt 6）](https://doc.qt.io/qt-6/qfontdatabase.html)。
