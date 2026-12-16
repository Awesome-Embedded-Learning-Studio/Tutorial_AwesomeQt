---
title: "一张状态对照图：按钮同时获得焦点、悬停和选中时怎样画"
description: "咱们用样式表的伪类叠加做一组实验，抓取按钮在无状态、选中、焦点和选中加焦点四种组合下的像素，弄清多条规则相遇时谁说了算。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 一张状态对照图：按钮同时获得焦点、悬停和选中时怎样画

给按钮配了选中色的读者多半见过这样的画面：列表里的按钮明明有焦点，可选中的底色一铺上去，焦点提示就看不见了。显示器是没有毛病的，毛病出在两条样式规则相遇的时候，咱们没有说好谁让谁。咱们今天做一组实验，让按钮在无状态、选中、焦点、选中加焦点的组合下各画一遍，像素抓下来由咱们对颜色，把谁说了算的次序弄清楚。您写过样式表的基本选择器就够了，第十三卷第 2 篇的[《一份 Qt 样式表（QSS）影响了哪些子控件：选择器与状态组合》](/gui/13-style-and-custom-widgets/02-qss-selectors-and-states)讲过伪类的写法，读过它再进来就省力了。等您读完，手里会有一张实测的状态对照表，还会知道双状态的规则该怎么写才不会被单状态的规则盖掉。

## 伪类叠加的次序写在哪

伪类叠加的胜负，Qt 是按规则的分量算的，出场次序只在分量打平的时候才轮得到说话。笔者对照过 Qt 6.9.1 的源码：`qtbase/src/gui/text/qcssparser.cpp` 里 `Selector::specificity()`（第 1979 到 1991 行）给每条选择器算一个分量，元素名计的是 1 分，伪类或者属性选择器计的是 16 分，id 计的更多，到了 256 分。`StyleSelector::matchRule()`（第 2214 到 2232 行）把分量乘上了权重再参与排序，只有分量相同的规则才按书写的次序定胜负。所以 `QPushButton:checked:focus` 的分量是 32，天然压过分量 16 的 `QPushButton:checked`，写在前面也照样会赢的。悬停的 `:hover` 同样计 16，它跟 `:focus`、`:checked` 组合出来的分量是咱们推算的依据，不过悬停是没法从代码里直接设的，矩阵里的悬停格咱们只能按分量推断，实测的是下面四种组合。

## 抓像素做实验

画面在 offscreen 平台上是看不见的，可像素是抓得下来的。咱们写一组按钮，每种组合配好了自己的底色，`grab()` 之后由咱们取角落的像素值来对颜色。样式表咱们故意把双状态的规则写在最前面，单状态的规则跟在后面，赢的要是更具体的那个：

```cpp
#include <QApplication>
#include <QPushButton>
#include <QVBoxLayout>
#include <QWidget>
#include <cstdio>

static void dumpProbe(const char* tag, QPushButton* b)
{
    const QImage img = b->grab().toImage();
    const int y = img.height() / 2 + 8;
    const QColor probe = img.pixelColor(8, y);
    std::printf("%-26s probe(8, %d) = %s\n", tag, y, qUtf8Printable(probe.name()));
}

int main(int argc, char* argv[])
{
    QApplication app(argc, argv);

    // 双状态规则写在最前，单状态规则写在后面：赢的该是更具体的那个
    app.setStyleSheet(QStringLiteral(
        "QPushButton { background-color: #E0E0E0; border: none; }\n"
        "QPushButton:checked:focus { background-color: #B23A2F; }\n"
        "QPushButton:checked { background-color: #3C7F5A; }\n"
        "QPushButton:focus { background-color: #1E64C8; }\n"));

    QWidget window;
    auto* layout = new QVBoxLayout(&window);
    auto* plain = new QPushButton(QStringLiteral("普通"), &window);
    auto* checked = new QPushButton(QStringLiteral("选中"), &window);
    checked->setCheckable(true);
    checked->setChecked(true);
    auto* focused = new QPushButton(QStringLiteral("焦点"), &window);
    auto* both = new QPushButton(QStringLiteral("选中加焦点"), &window);
    both->setCheckable(true);
    both->setChecked(true);
    layout->addWidget(plain);
    layout->addWidget(checked);
    layout->addWidget(focused);
    layout->addWidget(both);
    window.resize(220, 240);
    window.show();
    window.activateWindow();
    focused->setFocus();
    QApplication::processEvents();

    dumpProbe("plain", plain);
    dumpProbe("checked", checked);
    dumpProbe("focused", focused);

    both->setFocus();
    QApplication::processEvents();
    dumpProbe("checked + focused", both);
    std::printf("both hasFocus = %d, window isActive = %d\n",
                both->hasFocus(), int(window.isActiveWindow()));
    return 0;
}
```

实验里有两处细节是咱们绕出来的，值得跟您交代。头一处出在边框的设置上，笔者试过只给 `background-color` 的版本，融合样式自带的立体底色会叠在咱们设的颜色上面，抓到的像素就对不上号，边框关掉之后按钮就完全交给样式表画了，咱们抓到的颜色才是干净的。另一处出在焦点的分配上，窗口显示之后初始的焦点会落在头一个控件身上，所以焦点要显式地交给目标按钮，咱们调了 `setFocus()`。选中加焦点的那颗还得等前一行的像素抓完，咱们再把焦点挪给它，不过一次只能有一颗控件拿着焦点。笔者在 Qt 6.12.0（Linux、offscreen）上跑出的输出是这样的：

```text
plain                      probe(8, 17) = #e0e0e0
checked                    probe(8, 17) = #3c7f5a
focused                    probe(8, 17) = #1e64c8
checked + focused          probe(8, 17) = #b23a2f
both hasFocus = 1, window isActive = 1
```

四个像素各就各位了，咱们把实测整理成对照表：

| 状态组合 | 匹配的规则 | 抓到的像素 | 设的色值 |
| --- | --- | --- | --- |
| 无状态 | `QPushButton` | `#e0e0e0` | `#E0E0E0` |
| 选中 | `QPushButton:checked` | `#3c7f5a` | `#3C7F5A` |
| 焦点 | `QPushButton:focus` | `#1e64c8` | `#1E64C8` |
| 选中加焦点 | `QPushButton:checked:focus` | `#b23a2f` | `#B23A2F` |

表里的像素是笔者机器上的实测值，色值是咱们自己设的，两边是对得上的，规则就生效了。

胜负手在咱们表格的最后一行里。`QPushButton:checked` 虽然写在双状态规则的后面，可两者的分量不同，次序根本轮不到说话的机会，抓到的像素是双状态的 `#b23a2f`，分量大的规则直接赢了。焦点丢失的事故到这里也就能解释了：您要是没写双状态的规则，选中的分量 16 和焦点的分量 16 打平，排在后面的规则赢，焦点提示就这么被挤掉了。

## 把对照表留下来当验收

表格的价值不止在解释，还在验收上等着咱们。样式被咱们改过一轮之后，咱们照着实验把四种组合重新抓一遍像素，对不上表的就是有规则被人盖掉了。悬停行虽说是推断出来的，分量算法是源码写死的，咱们按表补上 `QPushButton:hover:checked:focus` 这类三状态规则的时候，心里是有底的。悬停真要一起验收的话，就得在真实的窗口里拿鼠标划过去看，offscreen 是没有光标的，剩下的留给您在自己的桌面上验。

> 配图待制作：读者看到的按钮四种状态并排的截图，颜色与对照表一一对应（对照：没写双状态规则时焦点提示被选中底色盖掉的版本）

规则分量的算法，笔者以 Qt 6.9.1 的 `qtbase/src/gui/text/qcssparser.cpp`（第 1979 到 1991 行、第 2214 到 2232 行）为准，实验是笔者在 Qt 6.12.0（Linux、offscreen）上编译运行过的。对照表拿到了手，咱们下一处要过秤的是工具栏，紧凑版和宽松版的尺寸该差多大，咱们到[第 5 篇的两版工具栏](/gui/14-design-system-and-motion/05-compact-and-touch-toolbars)里量。

## 官方文档参考

- [Qt 文档 · QStyleSheet](https://doc.qt.io/qt-6/stylesheet.html)：伪类与伪元素的写法，冲突解决的官方说明。
