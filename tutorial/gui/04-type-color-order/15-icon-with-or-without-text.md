---
title: "图标旁边要不要写字：识别、歧义与工具提示"
description: "用 QToolButton 的四种图文排布做个对照实验，量一量各种排布的尺寸代价，聊聊哪些图标敢单独出门、工具提示兜哪些底。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 15 节 · Qt 6.12.0
  variant: verified
---

# 图标旁边要不要写字：识别、歧义与工具提示

工具栏上排一排图标是省地方的好办法，可是每个用软件的人都碰见过类似的场景：一排小图标里有一个咱们不敢点，因为咱们猜不准它是保存还是导出。本篇咱们把 `QToolButton` 的四种图文排布做成对照实验，量一量各自的尺寸代价，再谈谈咱们的判断办法：哪些图标敢单独出门，哪些必须带着字的，工具提示又能兜住哪些的底。

## 四种排布，咱们摆在一起量

`QToolButton` 的图文排布由 `toolButtonStyle` 属性管。取值有四档的：`Qt::ToolButtonIconOnly` 是只显图标的，`Qt::ToolButtonTextOnly` 是只显文字的，`Qt::ToolButtonTextBesideIcon` 把文字放在图标的旁边，`Qt::ToolButtonTextUnderIcon` 则把文字放在图标的底下。文档写明它的默认值是只显图标，这一点咱们后面会用到。程序里咱们给四个按钮装上同一枚图标和同一份文字，把各自的 `sizeHint` 量出来：

```cpp
#include <QApplication>
#include <QStyle>
#include <QToolButton>
#include <QWidget>
#include <cstdio>

static QToolButton* makeButton(QWidget* parent, const QString& text,
                               Qt::ToolButtonStyle style)
{
    auto* b = new QToolButton(parent);
    b->setIcon(parent->style()->standardIcon(QStyle::SP_DialogSaveButton));
    b->setText(text);
    b->setToolButtonStyle(style);
    return b;
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    QWidget bar;
    QToolButton* iconOnly = makeButton(&bar, QStringLiteral("保存"), Qt::ToolButtonIconOnly);
    QToolButton* textOnly = makeButton(&bar, QStringLiteral("保存"), Qt::ToolButtonTextOnly);
    QToolButton* beside = makeButton(&bar, QStringLiteral("保存"), Qt::ToolButtonTextBesideIcon);
    QToolButton* under = makeButton(&bar, QStringLiteral("保存"), Qt::ToolButtonTextUnderIcon);
    iconOnly->setToolTip(QStringLiteral("保存当前文件"));

    bar.show();

    std::printf("IconOnly        sizeHint %dx%d\n", iconOnly->sizeHint().width(), iconOnly->sizeHint().height());
    std::printf("TextOnly        sizeHint %dx%d\n", textOnly->sizeHint().width(), textOnly->sizeHint().height());
    std::printf("TextBesideIcon  sizeHint %dx%d\n", beside->sizeHint().width(), beside->sizeHint().height());
    std::printf("TextUnderIcon   sizeHint %dx%d\n", under->sizeHint().width(), under->sizeHint().height());
    return 0;
}
```

笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 上编译，并用 `QT_QPA_PLATFORM=offscreen` 运行了它，数值如下（这是默认样式下的量，您机器上的字体和样式会让数字略有出入，不过比例关系是稳的）：

```text
IconOnly        sizeHint 24x23
TextOnly        sizeHint 38x25
TextBesideIcon  sizeHint 58x25
TextUnderIcon   sizeHint 38x45
```

> 配图待制作：咱们四个工具按钮的四种图文排布并排截图（对照：咱们拿同一枚保存图标配上同一份保存文字）

## 尺寸的代价与识别的条件

尺寸的差距咱们一眼就看清楚了。只显图标的按钮最窄，二十四像素就够宽了，文字放旁边的话宽度直接被撑到五十八像素，翻了不止一倍，文字放底下的话宽度省回来了，高度却涨到了四十五像素。工具栏横向排开的时候，旁边的字吃的是横向空间，底下的字吃的是纵向空间，一排下来差别是实打实的。这也是 Qt 把默认值定成只显图标的原因，工具栏的党争里地方是最金贵的。

识别的判断要拿另一套眼光来算。咱们能不能认出一枚图标，靠的是它跟咱们经验里的图形对得上，这个过程就是辨认了，第三卷有一篇专门讲辨认和回忆的差别，辨认比回忆要省力的，这正是图标存在的理由。可是辨认的前提是图形在读者的经验库里，保存的软盘、复制的两张纸属于大多数读者都存过的图形，而抽象业务里的图标（同步、归档、发布）画出来往往谁也不认得。歧义还有更扎手的一种：图形咱们认出来了，含义却猜岔了，那个向上的箭头是上传的意思，还是置顶的意思，这类猜错的代价是误操作，比看不懂的代价还要贵。

## 咱们的判断办法

把尺寸和识别放在一起考虑的话，笔者的做法是这样的。高频且图形有共识的操作（新建、打开、保存、复制、粘贴）敢只显图标，读者认得快，工具栏也排得下的。低频的、图形没有共识的、含义容易猜岔的操作必须带字，省下来的地方抵不上猜错一次的代价。拿不定的话有一个便宜的测法：咱们把图标单独拿给没碰过这个软件的同事看，让他猜猜含义的话，猜错的人数就是答案的一半。

工具提示兜的是另一层底。`setToolTip` 挂上去的那句短话，它是等鼠标悬停了一小会儿才出现的，显示的时长默认按文字的长短算（口径是笔者对照 Qt 文档的 QToolTip 页核的，页面标注的版本是 Qt 6.12 的文档），它救不了咱们点击之前的犹豫，因为它来得太慢了，读者不知道按钮是干什么的才肯悬停去等提示。所以咱们的定位是这样的：文字的排布解决看的时候明不明白，工具提示解决的是用的时候记不记得，只显图标的按钮一定要配工具提示，带字的按钮配一句补充说明也不亏。还有一层是文档写明的事实：工具栏里的按钮放在 `QMainWindow` 里时会自动跟随主窗口的 `toolButtonStyle` 设置，咱们在主窗口统一控排布，单个按钮的设置就会被覆盖，这个入口在做紧凑模式的开关时是有用的。

## 官方文档参考

排布属性与跟随行为笔者对照 Qt 文档核对过，尺寸则是笔者在 Qt 6.12.0（Linux，offscreen）上实测的。

- [Qt 文档 · QToolButton](https://doc.qt.io/qt-6/qtoolbutton.html)：`toolButtonStyle` 的四种取值、默认值与跟随主窗口的行为。
- [Qt 文档 · QToolTip](https://doc.qt.io/qt-6/qtooltip.html)：工具提示的显示时长口径（默认按文字长度计）。
- 识别与回忆的机理，咱们在第三卷的[《一屏要放多少命令：从菜单里辨认和凭记忆输入的区别》](/gui/03-task-and-structure/07-recognition-versus-recall)里展开过，本篇不再重复。
