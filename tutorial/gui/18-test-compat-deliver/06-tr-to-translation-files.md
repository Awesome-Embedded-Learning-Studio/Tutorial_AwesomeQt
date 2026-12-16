---
title: "从 tr() 到翻译文件：复数、快捷键和运行时切换语言"
description: "咱们讲清什么时候该从 QStringLiteral 改用 tr()，走一遍 lupdate、翻译、lrelease 的流程，复数、快捷键和运行时切换的输出都跑给您看。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 从 tr() 到翻译文件：复数、快捷键和运行时切换语言

全书的界面文案，咱们一直用 QStringLiteral 写中文字面量，咱们的这个写法到今天也没有错，它该留的地方就留着。什么时候才需要改用 tr()，答案落在文案要交给译者的时候：您的程序要出英文版、日文版，文案就不能住在代码里了，咱们得让它住进翻译文件里，让不懂 C++ 的译者也能改得动。改用 tr() 的判据放在头一节，lupdate 提取、译者填词、lrelease 生成、运行时装载的全流程咱们跟着走一遍，复数、快捷键和运行时切换语言这几处容易出错的地方，输出都跑给您看。您带着手头的 reader-window 工程就够了。您读完之后，程序里的文案就分成两类，各住各的家，翻译文件也真的能装上去用。本篇的工具是笔者本机的 Qt 6.12.0 自带的，流程的口径按 Qt 6.9.1 的官方文档核对过。

## 什么时候改用 tr()，什么时候留 QStringLiteral

判据咱们给您立三条。要出别的语言版本的界面文案，您就改用 tr()。带复数变化的文案，您也改用 tr()，因为 tr() 是唯一认得 %n 的入口。您要给译者留上下文说明的文案，同样改用 tr() 的写法。反过来说的话，写进配置文件的键名、打给开发者看的日志、不进界面的内部字符串，都留在 QStringLiteral 的家里就好，它们是咱们用不着译者过目的字符串。两类写法是并存的，前面各卷的 QStringLiteral 咱们不用推翻，改的只是进了界面的那一部分文案。

## 文案集中到一个类里

tr() 是 QObject 的成员函数，它认得一个叫上下文的东西，默认的上下文就是类名。咱们把要翻译的文案集中到一个专门的类里：

```cpp
// app_text.h
#pragma once
#include <QObject>

// 界面文案集中在一个类里，tr() 的上下文就是这个类名 AppText。
class AppText : public QObject
{
    Q_OBJECT
public:
    static QString openDocument();
    static QString importedCount(int count);
    static QString fileMenu();
};

// app_text.cpp
#include "app_text.h"

QString AppText::openDocument()
{
    // 菜单文案带助记符，& 后面的字母是快捷键字母，翻译时可以挪位置但必须保留。
    return tr("打开文档(&O)");
}

QString AppText::importedCount(int count)
{
    // %n 是复数专用占位，lupdate 会把它生成带 numerusform 的条目。
    return tr("%n 个文档已导入", "导入完成后的状态栏提示", count);
}

QString AppText::fileMenu()
{
    return tr("文件(&F)");
}
```

您看 tr() 的第二个参数，它是给译者的话，同一个句子在两处出现、语气又不相同的时候，这句话就能帮译者分清它的用场。tr() 还收一个管数量的参数 n，咱们传给它的是数量，tr() 见了 %n 就知道这是一条复数文案。

## lupdate 提取，译者填词，lrelease 生成

工具链咱们走三步。第一步由 lupdate 扫咱们的源码，把 tr() 里的文案生成 .ts 文件，它是 XML 格式的翻译源文件。第二步的填词由译者来做，咱们把 Qt Linguist 交给译者来填也行，直接编辑 XML 也行的，把译文填进去就完事了。第三步 lrelease 把填好的 .ts 压成紧凑的 .qm，程序运行时装载的就是它。笔者的 PATH 上没有 lupdate 和 lrelease 这一对工具，在 Qt 的安装目录 /usr/lib/qt6/bin 下才找着了它们，笔者本机的 Qt 是 6.12.0，您装的 Qt 选了 Linguist 组件就有同一套。第一步跑下来是这样的：

```text
Updating 'reader_en.ts'...
    Found 3 source text(s) (3 new and 0 already existing)
```

生成的 reader_en.ts 里，`<name>AppText</name>` 就是咱们说过的上下文，tr() 换了住着的类，这里的名字也跟着变，所以文案集中到一个类里再提取，上下文就不容易乱了。复数条目和普通条目的形状不一样，咱们译文的填法也一并贴给您看：

本篇摘的是正文需要的部分，它的文件头部还带着语言标注，咱们在下面把来历一起说清楚，摘录咱们从上下文这一段看起：

```xml
<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE TS>
<TS version="2.1" language="en_US">
<context>
    <name>AppText</name>
    <message>
        <source>打开文档(&amp;O)</source>
        <translation>&amp;Open Document</translation>
    </message>
    <message numerus="yes">
        <source>%n 个文档已导入</source>
        <comment>导入完成后的状态栏提示</comment>
        <translation>
            <numerusform>%n document imported</numerusform>
            <numerusform>%n documents imported</numerusform>
        </translation>
    </message>
    <message>
        <source>文件(&amp;F)</source>
        <translation>&amp;File</translation>
    </message>
</context>
</TS>
```

头部的 `language="en_US"` 是 lupdate 从文件名的 `_en` 后缀写进去的，复数选哪条形式靠的就是它，您生成 .ts 时文件名别忘了带地区后缀。

您留心两个地方。复数条目是带着 `numerus="yes"` 标记的，翻译里也对应着两个 numerusform 的条目，因为英文的复数规则是分单复两形的，lrelease 会按目标语言的规则选对相应的形式。各语言的规则在 Qt 文档的 Translation Rules for Plural Forms 一页有总表，咱们选形式的依据就在那里。快捷键的翻译是 &Open Document，助记符的 & 被保留了下来，位置还从句尾挪到了句首，翻译有权挪它的位置，但咱们不能把它弄丢。

咱们走第二步，lrelease 把译文压成了 .qm：

```text
Updating 'reader_en.qm'...
    Generated 3 translation(s) (3 finished and 0 unfinished)
```

## 运行时装上、摘下

装载 .qm 的事交给 QTranslator，咱们装上之后，QCoreApplication 就把它接管过来了。咱们把 .qm 编进了 Qt 资源，程序里装载和摘下都试了一遍：

```cpp
QTranslator translator;
if (!translator.load(QStringLiteral(":/i18n/reader_en.qm"))) {
    qDebug("翻译文件没有找到");
    return 1;
}
app.installTranslator(&translator);
printTexts("装上 reader_en.qm：");
// 运行时摘下翻译，文案当场回到源语言，界面切换语言走的就是这一对动作。
app.removeTranslator(&translator);
printTexts("摘下翻译：");
```

完整的运行输出是三段，笔者在 Qt 6.12.0（Linux）上跑出来的：

```text
未装翻译：
"文件(&F)"
"打开文档(&O)"
"1 个文档已导入"
"5 个文档已导入"
装上 reader_en.qm：
"&File"
"&Open Document"
"1 document imported"
"5 documents imported"
摘下翻译：
"文件(&F)"
"打开文档(&O)"
"1 个文档已导入"
"5 个文档已导入"
```

复数的选择是自动的，咱们看同一个条目的两次输出，n 为 1 时给的是“1 document imported”，n 为 5 时给的是“5 documents imported”，您的代码只管传数量，选哪条复数形式是 lrelease 和 QTranslator 的事。还有一件容易漏的事得提醒您，已经显示在窗口上的文字是不会自己换的，您装上或摘下翻译之后，Qt 给窗口送语言变化的事件，您要在收到事件的地方把文案重新设一遍，界面才真的换了过来。文案的长度变化带来的布局问题，咱们在[《换成长译文和从右向左的文字，再验一次布局》](/gui/05-stretchable-window/11-long-translations-and-rtl)里已经验过一次了，咱们这里就不再重复了。翻译文件怎么带到没有开发环境的电脑上，本卷后面[《把翻译和平台插件带到没有开发环境的电脑上》](/gui/18-test-compat-deliver/10-deploy-translations-and-plugins)有专门的一篇等着它。

## 官方文档参考

- [Qt 文档 · Writing Source Code for Translation](https://doc.qt.io/qt-6/i18n-source-translation.html)：tr() 与 %n 的源码写法，笔者打开核对的是 Qt 6 文档当前版本。
- [Qt 文档 · Translation Rules for Plural Forms](https://doc.qt.io/qt-6/i18n-plural-rules.html)：各语言复数规则的总表，英文两形的依据出自这一页。
- [Qt 文档 · Release managers（Qt Linguist Manual）](https://doc.qt.io/qt-6/linguist-manager.html)：lupdate 与 lrelease 的分工，流程的口径以这一页为准。
- [Qt 文档 · QTranslator](https://doc.qt.io/qt-6/qtranslator.html)：load、installTranslator 与 removeTranslator 的说明。
- [Qt 文档 · Localizing Applications](https://doc.qt.io/qt-6/localization.html)：.qm 的部署方式，翻译随程序分发的做法以这一页为入口。
