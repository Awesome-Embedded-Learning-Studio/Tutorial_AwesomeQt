---
title: "组件样张也要放进真实窗口：换主题、放大字体和切换语言"
description: "咱们把 ThemeTokens 的样张页挂进 ReaderWindow，换浅色深色主题、放大字体、换长译文和 RTL，用打印出来的几何和颜色逐项查样张在哪里走了样。"
current_status:
  title: 示例有试跑记录
  detail: 第 14 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 组件样张也要放进真实窗口：换主题、放大字体和切换语言

样张页在您自己的测试程序里看着体面，可它进了真实的应用窗口还能不能站住，那就是另一回事了。真实窗口里有菜单栏、标签区、共享的调色板，还有一门可能变长的译文，样张进了这样的环境才见真章。咱们在这一篇把第 3 篇定下、第 7 篇接着用的那套 `ThemeTokens` 令牌生成的样张，挂进沿用了好几句的 `reader-window` 工程里，然后挨个试了换主题、放大字体、换长译文和切 RTL，换一处咱们就量一处，把几何和颜色都打印了下来。有一条基线咱们交代在前面，12 磅是阅读器的起点档，咱们在窗口创建之前就把它设成了应用字体，下面的四个模式用的都是同一条基线了。您跟着做完，手里会多一份能重复执行的走查清单。本篇的数字都出自笔者在 Qt 6.12.0（Linux，offscreen 平台）上的实测，在您的机器上会随字体和样式变。

## 样张页要住进真正的窗口

咱们的 `ReaderWindow` 里已经有正文区 `central_text_` 和标签区 `doc_tabs_`，咱们把样张页当一个普通页签加进去，让它跟正文共用的是同一棵控件树，共用的还有一份应用调色板：

```cpp
QWidget* ReaderWindow::addSamplesPage(const QString& title)
{
    auto* page = new QWidget(this);
    auto* form = new QFormLayout(page);
    form->setContentsMargins(16, 16, 16, 16);
    auto* apply_button = new QPushButton(QStringLiteral("应用"), page);
    auto* scope_box = new QCheckBox(QStringLiteral("只应用于本文档"), page);
    auto* keyword_edit = new QLineEdit(page);
    keyword_edit->setPlaceholderText(QStringLiteral("搜索关键词"));
    auto* hint_label = new QLabel(QStringLiteral("字号立即生效"), page);
    form->addRow(QStringLiteral("操作"), apply_button);
    form->addRow(QString(), scope_box);
    form->addRow(QStringLiteral("关键词"), keyword_edit);
    form->addRow(QString(), hint_label);
    doc_tabs_->addTab(page, title);
    return page;
}
```

咱们在样张页里放了四件东西，让它们各管一种典型的情况：按钮看描边和底色，复选框看的是文字宽度，输入框看占位文字的排布，标签看的是一行提示能长到什么程度。实验的主干是一段打印函数，它把页面、按钮和三件小控件各自的几何报出来，连两个颜色角色也一起报了出来：

```cpp
std::printf("[%s] page %dx%d, button %dx%d at (%d,%d)\n", tag,
            g.width(), g.height(),
            button->geometry().width(), button->geometry().height(),
            button->geometry().x(), button->geometry().y());
const QColor wc = page->palette().color(QPalette::Window);
const QColor base = page->palette().color(QPalette::Base);
std::printf("[%s] window #%02x%02x%02x, base #%02x%02x%02x\n", tag,
            wc.red(), wc.green(), wc.blue(), base.red(), base.green(), base.blue());
```

有一个细节您得留意，样张页要真的显示出来再量。您打开窗口时，标签区默认停在了第一页，样张页就躲在了后面，量出来的几何全是占位的默认值。咱们把页签切到样张页之后再量，量出的读数才有意义。

> 配图待制作：咱们截的样张页在浅色与深色主题下的并排截图（对照：两套 `ThemeTokens` 令牌生成的调色板读数）

## 换主题动的是颜色，不是几何

`makePalette()` 按深浅两套令牌各生成了一份 `QPalette`，咱们把它设到应用上，让整棵控件树一起换了装：

```cpp
const ThemeTokens tokens = tokensFor(true);
// tokensFor 是本篇为深浅两套主题写的辅助函数，字段照第 3 篇的 struct 填
app.setPalette(makePalette(tokens));
```

笔者把两轮都跑了一遍，打印是干净的：

```text
[light] page 716x415, button 630x32 at (70,16)
[light] window #f3f3f1, base #ffffff
[dark] page 716x415, button 630x32 at (70,16)
[dark] window #1e1e1e, base #262626
```

窗口底色和输入底色换成了令牌指定的深色，深色的这一组令牌咱们照第 3 篇深色预演的那套填的，但是几何一个像素都没挪。咱们还遇到过一个读数的怪脾气，第 3 篇的令牌除了调色板还会翻出一份样式表，两样要是被咱们一起设到应用上，打印出的颜色就不再跟令牌走了，样式表把调色板的读数顶在了前面。这一篇的实验只动了调色板，连令牌里的 base_size 都没进读数，您在核对颜色时记得把两件事分开设、分开量。这个结果咱们看着是个好消息，它说明咱们在第 3 篇里做的那套令牌到调色板的映射没有夹带尺寸。不过它也提醒了咱们，颜色的对错，您在测试程序里同样查得出来，真正要靠真实窗口才能查出来的，是接下来的字体和译文。

## 放大字体，几何要重新核对

字体的切换咱们试的是应用级的 `app.setFont()`，把字体从 12 磅拨到了 18 磅，用的还是那间窗口。这里有一个吃过大亏的时机问题，咱们得交代在前面，`setFont()` 之后布局不是马上落定的，咱们头一轮实验就吃了这个亏，`processEvents` 一跑完咱们就去读几何，读到的其实是没落定的暂态。后来咱们改成了等事件循环安静下来再量，12 磅的基线和拨到 18 磅之后的落定读数是这样的：

```text
[font12] page 716x415, button 630x32 at (70,16)
[font18-app] page 716x393, button 606x43 at (94,16)
[font18-app-again] page 716x393, button 606x43 at (94,16)
[font18-fresh] fresh sizeHint 80x43
```

等布局落定了之后，18 磅的读数是 393 和 606×43，咱们连读了两遍，读数是纹丝没动过的，而一个按 18 磅新造出来的按钮，它的理想高度恰好也是 43，应用级的字体是传到位了的。页面从 415 缩到了 393，因为菜单栏和页签栏的字号也变大了，它们多占的高度是从正文区里扣的。咱们建议的核对法是这样的，换完了字体，您等布局落定了再量，把每个字段的宽高，跟新字号下重新量出来的理想尺寸对一遍，读早了的暂态会把走样的方向都指错。[第七卷讲大字号与关动画的那一篇](/gui/07-input-and-accessibility/12-large-fonts-no-animation-cues)把这个现象的来龙去脉讲得更细，咱们这里只把它记进样张的走查清单。

## 长译文会把窗口往宽里顶

咱们把提示标签和复选框的文字换成了一段更长的英文译文，模拟翻译过来的长句：

```text
[short] page 716x415, button 630x32
[long] page 765x415, button 679x32
```

这回的走样比咱们预想的直接，长文字在咱们手里没有袖手，`QLabel` 默认的设置是不换行，它就把自己的理想宽度报给了布局，窗口的最小宽度被顶到了 765，整间窗口跟着变宽了，按钮和字段也加宽到了 679。咱们头一轮量出“几何纹丝不动、文字被裁掉”的读数，同样是读早了的暂态，布局还没把窗口的宽度谈拢。真正会被裁掉长译文的地方，是您把窗口的宽度定死了的场景，顶不动的部分才会溢出行外。咱们在真实项目里的应对是给可能变长的提示打开 `QLabel` 的 `wordWrap`，或者把这一行的高度让给内容，让布局跟着译文重新协商了一轮的宽度。[第五卷讲长译文与 RTL 的那一篇](/gui/05-stretchable-window/11-long-translations-and-rtl)里有一批更完整的对照实验，样张走查时您按那里的路数再补一轮即可。

## RTL 把整版镜像过来

咱们把布局方向切到从右往左，再量了一次：

```text
[ltr] button 630x32 at (70,16)
[rtl] button 630x32 at (16,16)
```

按钮从标签列的右侧换到了行的起始边，x 从 70 挪到了 16，标签列和字段列整个对调了，镜像是对的。您再看一眼数字本身，输入框里的占位文字和按钮上的字仍旧从左往右读，方向切换动的是版面，动不了文字内部的读写次序。样张走查走到了这一步，咱们要问的已经不再是控件还在不在，而是每一行在镜像之后，读起来的次序还顺不顺。

## 走查清单长什么样

四轮实验都跑完了，咱们手里就有一份可以反复执行的清单了。咱们每换一个环境（深浅主题、大字号、长译文、RTL），就把几何和颜色各打印了一行，而四份输出并排读下来，走样的行当场现形。这套清单的价值在于可重复，样张页换了令牌、加了控件之后，咱们把四个模式重跑一遍，而读数一对照，新引入的问题就藏不住了。样张的令牌从哪里来，咱们在[从设计稿颜色名称到调色板与样式规则的那一篇](/gui/14-design-system-and-motion/07-from-design-names-to-qpalette-qss)里已经交代过了，两篇是配合着用的。
