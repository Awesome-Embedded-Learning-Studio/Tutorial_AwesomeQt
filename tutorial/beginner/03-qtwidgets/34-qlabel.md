---
title: "QLabel：文本格式、伙伴快捷键和链接权限"
description: "含尖括号的文字为什么显示不全，setBuddy 配好的 Alt 快捷键为什么失效，链接点了没反应是谁拦的，wordWrap 的宽度提示从哪来。行为对照 Qt 6.9.1 源码。"
classes:
  - QLabel
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QLabel：文本格式、伙伴快捷键和链接权限

QLabel 管的是静态的显示，您的文字、图片和动画都归它，用户的输入得靠 QLineEdit 接，按钮一类的活归 QAbstractButton。显示控件里 QProgressBar 和 QDial 管的是数字与刻度，文字和图像的活归 QLabel。它的行为全由几个标志位决定，本页挑了几处最能让您愣一下的顺着走。

创建它您只要把文字和父对象传进去，剩下的格式和对齐您顺手一起设好：

```cpp
#include <QLabel>

auto *label = new QLabel("名称：", this);
label->setTextFormat(Qt::PlainText);
label->setWordWrap(true);
label->setAlignment(Qt::AlignLeft | Qt::AlignVCenter);
connect(label, &QLabel::linkActivated, this, &MainWindow::openLink);
```

## setText 自己认格式，认错的字符是尖括号

您把一段带尖括号的文字交给 `setText()`，界面上的字少了一截，`std::vector<int>` 出来成了 `vectorint>` 的样子。这不是坏事了，`setText()` 收到您的文字后要认一遍格式，判定的代码写在 `qlabel.cpp:245–252` 里：`textformat` 是 `Qt::AutoText`（出厂默认）的时候，它把 `Qt::mightBeRichText()` 的结果记进 `effectiveTextFormat`，后面的渲染管线全听它的。

`mightBeRichText()` 是一套快的启发式，它的注释自己写明只看换行符之前有没有像标签的东西，只保证常见的情况（`qtextdocument.cpp:63–66`）。它进场就跳过前导的空白（`qtextdocument.cpp:79–80`），而扫到的开头是 `<!doc` 时就判成富文本（`qtextdocument.cpp:98–99`），然后往前一个字符一个字符地扫，扫到了 `<` 或者换行符就停下来（`qtextdocument.cpp:101–106`）。只查第一行是个容易忽略的性质，您把 `<b>` 写在第二行的开头，它就看不见了，整段照纯文本画了，尖括号原样印了出来。真扫到了 `<`，它抽出标签名去查 HTML 的元素表，表里没有的就判回纯文本（`qtextdocument.cpp:107–127`），`1 < 2 > 0` 抽出来的标签名是 2，元素表里没有它的名字，所以这串算式反而能原样显示了。

怎么写其实不难：内容确定是纯文本的，您显式 `setTextFormat(Qt::PlainText)`。要渲染 HTML 的，您就显式 `Qt::RichText`。真的拿不准才留在 `AutoText`。改完的 `setTextFormat()` 会把旧文本清掉，重走一遍判定的流程，所以它随时可以改。

## 纯文本的标签连文本控件都不建

列表里摆的标签一多，窗口变卡了，您可能会去怀疑绘制，其实开销的差别在创建的一头。私类里的判据是一个叫 `needTextControl()` 的函数（`qlabel_p.h:62–68`），它看的条件是文本标签的格式是不是纯文本，而交互标志里带没带可选中、焦点策略是不是 `NoFocus`，条件满足其中之一的才建 QWidgetTextControl，也就是富文本管线内部用的那个文本控件。纯文本加默认标志的 QLabel 一条都不占，绘制走的是最省的路径，原文直接交给样式画出去了。

默认的交互标志是 `LinksAccessibleByMouse`（`qlabel_p.h:106–108`），所以默认的富文本标签要建控件，而纯文本的标签不用。用户的输入又常带尖括号，`AutoText` 就会把这些标签成批地拖进重的管线里去。您能确定是纯文本的，照上一节说的显式写 `Qt::PlainText`，铺了几十个也不心疼。

## setBuddy 的快捷键长在文本的 & 上

您写了 `nameLabel->setBuddy(nameEdit)`，按了 Alt+N 焦点却不动，头一眼要看的是当前文本里有没有 `&`。快捷键不是 `setBuddy()` 注册出来的，真正的注册发生在文本这一头。文本里没有 `&` 的话 `updateShortcut()` 原样返回（`qlabel.cpp:1179–1185`），有 `&` 的时候它才把 `QKeySequence::mnemonic()` 的结果 `grabShortcut()` 进去。`mnemonic()` 取的是 `&` 后头的第一个可打印字符，转成了大写配成 Alt 加键（`qkeysequence.cpp:932–963`），连着的两个 `&` 表示的是字面上的 `&`，是不会有快捷键的。快捷键命中了之后，QLabel 收到的就是 `QEvent::Shortcut`，它把焦点交给了伙伴，伙伴是按钮的话还会替您触发一次点击（`qlabel.cpp:925–941`）。

文本是会流动的，注册也是跟着走的。换文本的 `setText()` 要经过 `clearContents()`，它会把旧的 `shortcutId` 释放掉（`qlabel.cpp:1266–1290`），末尾再按新的文本重抓一遍。`setPixmap()` 的文档自己写明会禁用伙伴快捷键（`qlabel.cpp:305–307`），换动画的道理是同样的，因为它们走的都是这同一个清空的流程。您换掉文本之后 Alt 失效了，多半就是新文本里丢了 `&`，而且是不会给您任何警告的。

所以动态换文本的标签，您每次都要确认新文本里的 `&` 还在，`&&` 的转义也要跟着新文本一起想。

## 链接点不动，是权限或者 openExternalLinks 在拦

您连了 `linkActivated`，鼠标点了链接却一点反应都没有。富文本标签默认的交互标志是 `LinksAccessibleByMouse`（`qlabel_p.h:108`），默认状态下的链接本来点得动，问题多半出在标志被您改小了。鼠标事件的闸门在 `sendControlEvent()` 里（`qlabel.cpp:1555–1563`）：而标签不是文本标签、控件没有建起来、或者标志恰好是 `NoTextInteraction` 的，事件就被 ignore 原路退回给了父控件，`linkActivated` 也就一声不响了。

另一处的分岔在 `openExternalLinks` 上，您激活了链接之后，走向您能在 `qwidgettextcontrol.cpp:2968–2972` 里看到：

```cpp
if (openExternalLinks)
    QDesktopServices::openUrl(href);
else
    emit q_func()->linkActivated(href);
```

您开了它，点击就直接交给系统的打开器了，`linkActivated` 就不再发了，两件事只成了一件。链接的地址来自文本、文本又来自用户的时候，本地的路径和没审过的协议都会原样送进 `QDesktopServices`，所以来源不可控的标签您别开 `openExternalLinks`，接了 `linkActivated` 自己审一遍，再由您决定开不开。

## wordWrap 不静默失效，宽度没定时它按 80 字报宽

`setWordWrap(true)` 之后标签在布局里占的宽看着不太对，您可能以为换行没生效。机制上它做的是一件事而已，把对齐标志里的 `TextWordWrap` 位拨上或者拨下（`qlabel.cpp:436–445`），剩下的全是尺寸提示的事。布局还没给标签定宽的时候，`sizeHint()` 自己挑的目标宽度，开了换行取的是平均字符宽乘 80 和最大允许宽里较小的一个，量完了还可能再折半（`qlabel.cpp:588–598`）。您看到的现象由此而来，折行的标签在定宽之前报的宽约是一行 80 字，它是从不悄悄失效的，只是提示的宽和您预期的不一样。

省略号这件事 QLabel 是完全不管的，头文件里一个 elide 的接口都没有。要截断的话，您用 `QFontMetrics::elidedText()`（`qfontmetrics.h:70`），按给定的宽度返回含省略号的串，方向有靠左、居中、靠右的三档，文件路径类的内容用中间的档能保住两头。它是静态的一次性计算，窗口缩放了它是不会自动重截的，您在 `resizeEvent()` 里重算一次就行。

## 跑一跑配套的工程

入门示例是一个四分区的窗口，笔者把本页的几处行为摆到了一个界面上。

```bash
cmake -S src/examples/beginner/03-qtwidgets/34-qlabel-beginner -B build/qlabel-beginner
cmake --build build/qlabel-beginner
./build/qlabel-beginner/34-qlabel-beginner
```

- 文本显示区：三只标签摆着同一段带标签的文字，纯文本的那只原样印出尖括号，富文本的那只渲染出了标题和链接。您把鼠标移到链接上，底部的信息标签跟着变了，点下去它记下您点的地址。
- 对齐与换行区：两段相同的长文本摆在一起，关了换行的那只撑宽了布局，开了换行的那只在固定的宽度里折成了多行，您拖动窗口就能看到两种走法。
- 伙伴控件区：姓名、邮箱、年龄的三组输入，您按 Alt 加对应的字母，焦点直接跳进了旁边的输入框，提示的文字写明了各组的键。
- 图片显示区：一张原图和一张按固定尺寸缩放过的图并排摆着，缩放前后细节的差别您用眼睛就能看到。

## 另见

- [速查：QLabel](/cheatsheet/03-qtwidgets/34-qlabel)，创建、图片、对齐、伙伴控件和超链接的速查卡。
- [手册：QAbstractButton 基类](/beginner/03-qtwidgets/12-qabstractbutton-base)，显示控件的对头，接收输入的按钮们怎么分工。
- [教程：焦点落在谁身上：Tab 顺序、标签助记键和焦点代理](/gui/07-input-and-accessibility/02-focus-tab-order-and-mnemonics)，`setBuddy` 和助记键的完整用法。
- [教程：窗口拉宽以后，怎样让预览区多分到空间](/gui/05-stretchable-window/01-preview-gets-the-extra-space)，换行能救长说明文字的道理。
- [教程：换成长译文和从右向左的文字，再验一次布局](/gui/05-stretchable-window/11-long-translations-and-rtl)，长译文压给标签之后布局的变化。
- [文档：QLabel（Qt 6）](https://doc.qt.io/qt-6/qlabel.html)，[QMovie](https://doc.qt.io/qt-6/qmovie.html)，[QPixmap](https://doc.qt.io/qt-6/qpixmap.html)，[QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)。
