---
title: "用留白和对齐把标签、输入框和说明放成一组"
description: "回到阅读器设置窗口，用 setContentsMargins、setSpacing 和对齐让字号标签、输入框、应用按钮聚成一团，说明文字落进这团下面，改前改后您能亲眼比出分组感。"
current_status:
  title: 示例有试跑记录
  detail: 第 4 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 用留白和对齐把标签、输入框和说明放成一组

您在第一卷已经把设置窗口摆出来了，SettingsWindow 类您也建过了，QVBoxLayout 和 QHBoxLayout 您也排过控件了。这一篇咱们还是对着那个窗口干活，不过咱们这次要把眼睛从控件本身挪到控件的间距上。咱们学完之后，您手上的窗口会多出一条说明文字，读者的眼睛会把挨得近的字号标签、输入框和按钮归成一团，窗口跟屏幕边缘的呼吸空间也是您自己定的，不再由布局类默认代劳了。本篇的片段笔者在 Qt 6.12.0（Linux）上编译运行过，文里贴的坐标都是笔者机器上的真实输出。

## 布局默认给了您什么

咱们从现状看起。第一卷那版的窗口里，字号标签、输入框和增大按钮横着排成了一行，这一行的底下跟着预览文字。您要是打印过布局的参数，会看到默认值是这样的。下面这组数来自笔者只摆了字号一行的最小窗口，咱们没把预览文字摆进去，所以 y 全是 11。您在带预览的真窗口里打印的话，y 就跟着变了，x 的关系不变：

```text
margins = (11, 11, 11, 11), spacing = 6
size_label     x=11 y=11 w=24 h=26
font_size_spin x=41 y=11 w=56 h=26
apply_button   x=103 y=11 w=80 h=26
```

11 像素是笔者打印出来的布局默认边距，文档没把这个数写死了，6 像素是默认的行内间距。它们能用了，不过咱们这一卷要问的是另一件事：这一行控件和窗口里别的东西，隔着多远才被读者看成一团？间距小到 6 像素的几个控件，读者扫一眼会当成一堆，而这一堆跟外面的东西隔开到 20 像素以上，边界就出来了。留白不是浪费的空地，它替您画了看不见的圈。

## 把一组控件圈起来

构造函数咱们只动三处：窗口边距、行内间距、还有新增的说明文字：

```cpp
SettingsWindow::SettingsWindow(QWidget* parent) : QWidget(parent)
{
    setWindowTitle(QStringLiteral("阅读器设置"));

    preview_label_ = new QLabel(QStringLiteral("窗外下着雨，图书馆里很安静。"), this);

    auto* size_label = new QLabel(QStringLiteral("字号"), this);
    font_size_spin_ = new QSpinBox(this);
    font_size_spin_->setRange(8, 48);
    font_size_spin_->setValue(12);
    font_size_spin_->setSuffix(QStringLiteral(" 磅"));

    increase_button_ = new QPushButton(QStringLiteral("增大字号"), this);

    auto* size_row = new QHBoxLayout;
    size_row->setSpacing(6);
    size_row->addWidget(size_label);
    size_row->addWidget(font_size_spin_);
    size_row->addWidget(increase_button_);

    auto* hint_label = new QLabel(QStringLiteral("改动立即作用于预览文字"), this);

    auto* main_layout = new QVBoxLayout(this);
    main_layout->setContentsMargins(24, 16, 24, 16);
    main_layout->setSpacing(12);
    main_layout->addWidget(preview_label_);
    main_layout->addLayout(size_row);
    main_layout->addWidget(hint_label);

    applyFontSize(font_size_spin_->value());
}
```

`setContentsMargins(24, 16, 24, 16)` 把窗口四周的留白改成了左 24、上 16、右 24、下 16。咱们给左右多留一点，是因为中文正文贴着窗口边框看久了会难受。上下咱们少留一点，矮窗口的边距全拉大了反而显得空。这些数字是您替读者决定的呼吸空间，您改哪一个数字，窗口都跟着变了样，您不妨自己拖一拖试。`main_layout->setSpacing(12)` 管的是竖排三行之间的距离，预览的文字离字号那行 12 像素，字号那行离说明文字的距离也是 12 像素。

真正的分组感来自 `size_row->setSpacing(6)`。字号标签、输入框和增大按钮在 size_row 里挨得只剩 6 像素的间隙，而它们跟预览文字隔了 12 像素。同一个界面里出现了两种间距，读者的眼睛就自动把挨得近的归成一堆了。这样的判断不是工程师的怪癖，它来自视觉感知里最基本的规律，咱们下一篇讲格式塔分组时再把它论证一遍。

说明文字咱们放在最底下。它比预览文字矮了一截，字号咱们不动，排版上让它自己落在一组的下方就够了。这里有个值得您停一停的细节：这行的意思是“改动立即生效”，可它离字号那行只有 12 像素的距离，读者会把它读成对字号一组的注解。您之后要是还打算加别的设置项，注解想跟着整组走而不是跟着一行走，就得靠分组框这样的手段，或者把间距再拉开了，那是第 2 篇的实验和第三卷[设置项平铺与分组的对照实验](/gui/03-task-and-structure/14-flat-versus-grouped-settings)里的事了。

> 配图待制作：读者看到的改动前后的设置窗口截图（对照：默认边距间距的旧版与 24/16 边距加双档间距的新版）

## 对齐是留白的骨架

留白决定了东西隔多远，对齐决定了它们沿着哪条线站。您跑一下改完的窗口就能看到，输入框和按钮的高度都是 26 像素，字号标签的高度也是 26，一行里的控件天然站平了。站平了不是巧合，因为 QHBoxLayout 把子控件在竖直方向居中对齐了，您不用自己算。

真正要您动手的是横向的对齐。假如哪天预览文字换成右对齐的数值行，或者您想给说明文字拉开一个字的缩进，QLabel 自己管自己的对齐：

```cpp
hint_label->setAlignment(Qt::AlignLeft | Qt::AlignVCenter);
```

这一句在多数窗口里其实可以不写，QLabel 默认就是左对齐加竖直居中的。笔者把它写出来，是想提醒您一件事：对齐的默认值归控件自己管，而留白的默认值归布局管，两套默认值出自不同的类。您调排版的时候想清楚这次动的是控件的对齐还是布局的间距，找对了地方就不用到处试。

## 构建一下，亲手量一量

CMakeLists.txt 咱们不用动，settings_window.h 里咱们也没加成员，hint_label 是构造函数里的局部变量，进了布局之后它的归宿由布局安排。您照旧构建运行就能看到：

> 配图待制作：读者看到的成品设置窗口运行截图（对照：字号标签、输入框、按钮与说明文字的实际间距）

想量得准一点的话，您可以把这一段临时塞进构造函数的末尾，跑完了再删掉：

```cpp
printf("size_label x=%d, font_size_spin x=%d, increase_button x=%d\n",
       size_label->x(), font_size_spin_->x(), increase_button_->x());
```

笔者机器上打印的是 24、54、116。咱们把三个数一减，行内间距 6 像素和边距 24 像素都躺在打印结果里了。您换一台缩放比例不同的显示器再跑，数字就会不一样了，不过两个间距之间的差值关系不变，这正是布局类替咱们扛住的部分。

## 官方文档参考

行为笔者以 Qt 文档（[Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html)）核对，代码笔者在 Qt 6.12.0（Linux）上编译运行过。

- [Qt 文档 · Layout Management](https://doc.qt.io/qt-6/layout.html)：布局类的总览，边距与间距的默认值说明。
- [Qt 文档 · QLabel](https://doc.qt.io/qt-6/qlabel.html)：文字对齐的默认值与 setAlignment 的用法。

分组感立住了，不过“挨得近就算一组”是眼睛的规律，值得咱们专门用实验验证一遍。下一篇咱们就来做这件事。
