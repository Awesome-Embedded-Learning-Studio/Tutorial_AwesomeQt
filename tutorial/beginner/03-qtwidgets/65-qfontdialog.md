---
title: "QFontDialog：取消的返回值、过滤掩码和内置的书写系统"
description: "用户点了取消交回的字体为什么照样完整，六枚选项怎么组成两对掩码，书写系统过滤为什么不用写代码，NoButtons 混进 getFont 会出什么怪结果。行为对照 Qt 6.9.1 源码。"
classes:
  - QFontDialog
  - QFont
  - QFontDatabase
  - QFontInfo
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QFontDialog：取消的返回值、过滤掩码和内置的书写系统

QFontDialog 管的是字体的挑选，您把字族、字号、粗体斜体在同一个对话框里调完，它交回一只完整的 QFont。旁边的分工是这样的：表单里常驻的字体下拉框用 QFontComboBox，挑颜色的用 QColorDialog，模态和返回值的底子在手册的 [QDialog](/beginner/03-qtwidgets/60-qdialog) 一页里。

您用一行代码就能弹出它，用户选完了，字体就跟着 `ok` 标志交了回来：

```cpp
#include <QFontDialog>

bool ok = false;
QFont font = QFontDialog::getFont(&ok, m_edit->font(), this,
                                  QStringLiteral("选择正文字体"));
if (ok)
    m_edit->setFont(font);
```

## 用户点了取消，交回的 QFont 照样是完整的

您把返回值不查就用上了，用户点的其实是 Cancel，界面的字体却照样换了。交回的链子在源码里是这样的：私有实现把对话框 `exec()` 完了，`ok` 指针非空就按 exec 的结果填写（qfontdialog.cpp:367–369），结果为真的话返回 `selectedFont()`，为假就返回您传进去的 initial（qfontdialog.cpp:370–374）。带 initial 的重载交回您传的字体，不带的交回默认构造的 QFont（qfontdialog.cpp:352–356）。

`done()` 的 Rejected 岔上做的还有一件事，`d->selectedFont` 被清成了默认构造的 QFont（qfontdialog.cpp:993），所以您取消之后马上调 `selectedFont()`，读到的是空的。咱们要做的是一句话，`ok` 为真才用交回的字体，为假的时候什么都不动，别把取消交回的原字体当成您的新选择。

## 六枚选项是两对掩码，两位同亮时过滤整段跳过

六个选项的取值在 qfontdialog.h:27–34，笔者列在下面的表里，两枚 DontUse 开头的选项与过滤无关，管过滤的是后面的四枚：

| 选项 | 值 |
| --- | --- |
| NoButtons | 0x00000001 |
| DontUseNativeDialog | 0x00000002 |
| ScalableFonts | 0x00000004 |
| NonScalableFonts | 0x00000008 |
| MonospacedFonts | 0x00000010 |
| ProportionalFonts | 0x00000020 |

过滤的执行点在 `updateFamilies()` 里（qfontdialog.cpp:444 起）。您看函数进门的时候，它把 ScalableFonts 与 NonScalableFonts 合成了 scalableMask，再合成了 spacingMask，spacingMask 的成员，是 ProportionalFonts 与 MonospacedFonts 的两位，出处写的是 qfontdialog.cpp:450–451，字体族来自 `QFontDatabase::families(writingSystem)` 的调用（qfontdialog.cpp:455），标了私有的字体族一律不进列表（qfontdialog.cpp:457–458）。掩码只亮了其中一位时，过滤才动了起来，ScalableFonts 单亮的话，`isSmoothlyScalable()` 不达标的就跳过，MonospacedFonts 单亮的话，`isFixedPitch()` 不达标的也跳过（qfontdialog.cpp:460–467）。

两位一起亮的话，掩码就全开了，过滤就整段跳过了，列表回到了全量。您想恢复全量的话，清空选项的做法比凑齐两位直白。

设置的时机也有讲究，您要在显示以前把选项设好，显示中途改是不保证当场生效的（qfontdialog.cpp:878–880）。NoButtons 值得您单独看一句，它亮起时按钮盒整个被藏掉了（qfontdialog.cpp:892），文档写明它的正业是给 `open()` 的活对话框用的（qfontdialog.cpp:836）。

## 书写系统过滤是内置的，不用您写一行

您想只看支持简体中文的字体，源码就不用动了，非原生对话框的左下角自带了一只 Writing System 下拉框。init 摆出了它（qfontdialog.cpp:196），私有类把书写系统默认成了 Any（qfontdialog.cpp:76–77），下拉框的内容是逐项填进去的，来源是 WritingSystem 枚举的全集（qfontdialog.cpp:223–229）。您选中一项，`writingSystemHighlighted()` 把序号转回了 WritingSystem，换掉了样张的文字，重跑了 `updateFamilies()`（qfontdialog.cpp:651–655），`families(writingSystem)` 的参数变了，字族列表就当场收窄了。同一个查询您在自己代码里也能直接调，`QFontDatabase::families()` 是 public static 的（qfontdatabase.h:85），拿到的列表与对话框内部用的是同一份。

样张的文字里还藏着一个小机关。init 里的样张（qfontdialog.cpp:193）是 “AaBbYyZz”，而 `writingSystemSample()` 给 Any 与 Symbol 备的样张却是 “AaBbzZ”，出处写的是 qfontdatabase.cpp:2091–2094。您把下拉框切到别的书写系统再切回 Any，样张就从 AaBbYyZz 变成了 AaBbzZ，您没有改过任何代码，切换前后的样张来自两个不同的赋值来源。

## 列表里的回车、样张和信号的发与不发

键盘的行为是 `eventFilter()` 管的。光标停在字号框里的时候，您按上下与翻页键，按键被转交给了字号列表，列表替您翻（qfontdialog.cpp:389–401）。光标停在字族或样式列表里的时候，您按回车，对话框就当场 accept 关闭了（qfontdialog.cpp:402–407）。

`currentFont()` 在非原生路径上读的就是样张编辑框的字体（qfontdialog.cpp:798–807）。您换字族、换样式、换字号，最后都汇进了 `updateSampleFont()`，新字体与样张手里的一样时 `currentFontChanged` 就一声不吭，不同了才发（qfontdialog.cpp:639–646）。样式名还有一处贴心的重试，`setCurrentFont()` 带来的样式名在列表里找不到时，`updateStyles()` 就拿名字做了替换再搜一轮，Italic 换成了 Oblique，Regular 换成了 Normal，四个方向各试了一遍（qfontdialog.cpp:550–568），字体厂起名没有统一的标准，Qt 用四个替换把常见的别名兜住了。

## 两只信号各管一段，浏览归 currentFontChanged，定稿归 fontSelected

`currentFontChanged` 是浏览态的，您按住上下键扫列表时它发得很勤，信号文档也提醒了，选择过程中的字体可能与最终的选择不同。定稿的信号是 `fontSelected`，只有 `done()` 的 Accepted 岔上发的（qfontdialog.cpp:991），发出以前若定稿字体与样张的不同，您还能看到一次补发的 `currentFontChanged`（qfontdialog.cpp:986–989）。您接实时预览挂浏览态的，接定稿动作挂定稿的，别把两处接混了。

`open(QObject *receiver, const char *member)` 是 QFontDialog 自己补的便捷口，笔者对着实现看过，它拿 SIGNAL 宏把您的槽接在了 `fontSelected` 上，连接对象存了下来，`done()` 收尾时就自动断开了（qfontdialog.cpp:907–914）。一只不落地的浮动字体面板，靠的就是 NoButtons、`open()`、`currentFontChanged` 三样的组合。

## NoButtons 传给 getFont，ok 与字体两头都不可信

笔者从 getFont 的实现里，原样摘出了这么一行（qfontdialog.cpp:367）：

```cpp
int ret = (dlg->exec() || (options & QFontDialog::NoButtons));
```

您把 NoButtons 传进 getFont，按钮盒被藏掉了，Esc 与关窗走的都是 Rejected，可这行的 `||` 把 NoButtons 位当真值顶了上去，exec 返回 0 也被顶成了真，`*ok` 就报了 true，返回的条件同样放行，交回的是 `selectedFont()`。而 Rejected 岔上，selectedFont 已经清成了默认构造的空 QFont 了，出处写的是 qfontdialog.cpp:993，所以 ok 报了真，字体却是空的，两头您都不能信。NoButtons 的正业写在枚举文档里，是给 `open()` 的活对话框用的（qfontdialog.cpp:836），您别把它混进 getFont。

## 想往列表里塞自己的字体集，Qt 没留口子

公开面里没有 setFamilies 之类的注入 API，现成的只有 setCurrentFont 与 selectedFont，加上的是两只 getFont。`updateFamilies()` 的注释许了愿，说有特殊需求的时候可以重实现（qfontdialog.cpp:439–442），可它是 QFontDialogPrivate 的函数，您在应用侧够不着。想按自己的规则筛字体，出路是自搭一只基于 QFontDatabase 的选择面板，查询面全是 public static 的函数，families 与 styles、pointSizes 之类的查询，加上的是 isSmoothlyScalable 与 isFixedPitch，声明的出处都在 qfontdatabase.h:85–97。

fixedPitch 位是字体库里每个 family 自带的，出处写的是 qfontdatabase.cpp:1533–1546，`isFixedPitch()` 读的就是它，元数据填错了它也跟着错，所以您要严格的等宽判断，就得拿 QFontMetrics 量每字符的宽度。自搭面板是不缺数据的，Qt 自家对话框调的与您能调的是同一个库。

## 跑一跑配套的工程

笔者给入门示例配了一个带工具栏的窗口，中央摆的是文本编辑区，工具栏上的三个动作各演示一类用法。

```bash
cmake -S src/examples/beginner/03-qtwidgets/65-qfontdialog-beginner -B build/65-qfontdialog-beginner
cmake --build build/65-qfontdialog-beginner
./build/65-qfontdialog-beginner/65-qfontdialog-beginner
```

- 您点“选择字体”，弹出的是标题为“选择字体”的模态对话框，选一只字体点确定，编辑区的字体就换成了新的。您点取消，编辑区就纹丝不动了，示例只在 `ok` 为真的时候应用字体。
- 您点“实时预览”，弹出的是一只没有按钮的浮动对话框，您在里面换字族、换字号，编辑区的字就跟着实时变，对话框关掉以前，它一直给您留着调的余地。
- 您点“等宽字体”，弹的是示例自搭的对话框，字族下拉框里只有 `isFixedPitch()` 过出来的等宽字体，字号、粗体斜体和预览区都在里面，您调整任何一项，预览区的字就实时跟着换。

进阶示例的窗口里的东西更多了，多出的是一只信息面板，还有的是一只 Monospace fonts only 复选框，笔者摆它们是为了下面的看点。

```bash
cmake -S src/examples/advanced/03-qtwidgets/65-qfontdialog-advanced -B build/65-qfontdialog-advanced
cmake --build build/65-qfontdialog-advanced
./build/65-qfontdialog-advanced/65-qfontdialog-advanced
```

- 您点 Pick Font (Static Method)，确认之后预览区换成了新字体，信息面板报出该字体的字族、样式、字号，还有实际匹配到的字体与请求的字体差在哪，QFontInfo 报的是 Qt 实际匹配的结果。
- 您勾上 Monospace fonts only 再点 Pick Font (Dialog Object)，字族列表就收窄到了等宽字体，不勾就是全量。
- 您把对话框左下角的 Writing System 下拉框切到 Cyrillic，字族列表当场就换了，样张换成了西里尔字符，再切回 Any，样张变成了 AaBbzZ，与初始的 AaBbYyZz 不同。

## 另见

- [速查：QFontDialog](/cheatsheet/03-qtwidgets/65-qfontdialog)，getFont、选项和两只信号的速查卡。
- [手册：QColorDialog](/beginner/03-qtwidgets/64-qcolordialog)，取消的空颜色、透明度通道和实时预览。
- [手册：QFontComboBox](/beginner/03-qtwidgets/28-qfontcombobox)，表单里常驻的字体下拉框。
- [手册：QDialog](/beginner/03-qtwidgets/60-qdialog)，模态、返回值和关闭的语义。
- [教程：在 QColorDialog 和 QFontDialog 里试过几套外观，再决定是否保留](/gui/08-window-commands-dialogs/12-colordialog-fontdialog-preview)，实时预览信号的接线与预览态的回退。
- [文档：QFontDialog（Qt 6）](https://doc.qt.io/qt-6/qfontdialog.html)，[QFont](https://doc.qt.io/qt-6/qfont.html)，[QFontDatabase](https://doc.qt.io/qt-6/qfontdatabase.html)，[QFontInfo](https://doc.qt.io/qt-6/qfontinfo.html)。
