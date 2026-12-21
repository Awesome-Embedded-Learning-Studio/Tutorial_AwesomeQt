---
title: "QFontComboBox 速查"
description: "QFontComboBox 怎么创建、怎么按类型和书写系统过滤字体、怎么取与设当前字体、怎么换列表行里的示例文字，笔者按用法逐个讲。"
classes:
  - QFontComboBox
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QFontComboBox 速查

QFontComboBox 是列出系统字体、选完直接给 QFont 的下拉框，您把它摆进字体设置的一栏里就够用了。笔者在本页按用法把它的 API 讲一遍，过滤、书写系统、当前字体和列表的外观依次往后排。它的列表怎么填、过滤怎么判、选中怎么恢复，这些机制都放在了手册页里，本页您只看怎么写。

## 创建

创建的时候您把父对象一起传进去，字体列表它就自己填好了，不用您去遍历 `QFontDatabase::families()`：

```cpp
#include <QFontComboBox>

auto *fontCombo = new QFontComboBox(this);
connect(fontCombo, &QFontComboBox::currentFontChanged,
        this, &SettingsDialog::applyFont);
```

它出厂就是可编辑的了，用户敲家族名的时候有行内的补全。选中的字体变化时它发出 `currentFontChanged(const QFont &)`，参数是现成的 QFont，您不用拿名字再构造。您要接 QComboBox 那边的 `currentIndexChanged` 也行，不过取值用 `currentText()` 和 `currentFont()` 就够了，单列的模型上 `currentData()` 没存过东西。

## 过滤字体类型：setFontFilters

列表里西文、中文、符号的字体混在一起，您想收窄范围就用 `setFontFilters()`，可用的值有 `AllFonts`（默认）、`ScalableFonts`、`NonScalableFonts`、`MonospacedFonts`、`ProportionalFonts`：

```cpp
fontCombo->setFontFilters(QFontComboBox::MonospacedFonts);          // 代码编辑器挑等宽
fontCombo->setFontFilters(QFontComboBox::ProportionalFonts);        // 正文排版挑比例
fontCombo->setFontFilters(QFontComboBox::MonospacedFonts
                          | QFontComboBox::ScalableFonts);          // 组合着用
```

调用是同步的，您调完了列表立刻就变了。等宽和比例一起传等于不过滤，这是掩码检查短路的效果，您别这么组合。`NonScalableFonts` 在现代的系统上基本筛不出东西，常用的就是等宽和比例的取值。

## 按书写系统收窄：setWritingSystem

您要保证选出来的字体能显示中文，就在过滤之上再叠一道 `setWritingSystem()` 的调用，过滤的结果取的是交集的：

```cpp
fontCombo->setWritingSystem(QFontDatabase::SimplifiedChinese); // 只留支持简体的家族
```

书写系统的枚举值在 Qt 6 里叫 `SimplifiedChinese`，Qt 5 那个 `SimplifiedChineseScript` 的名字已经没有了。枚举的全集在 `QFontDatabase::WritingSystem` 里，`writingSystems()` 能列出您的机器支持的书写系统。这个属性只在出厂那枚私有的委托在位时才工作，您换过委托它就失效了。

## 取与设当前字体：currentFont 与 setCurrentFont

`currentFont()` 返回选中的 QFont，`currentFontChanged` 信号带的也是它。您从配置的文件里恢复上次的选择用 `setCurrentFont()`：

```cpp
QString saved = settings.value("font/family").toString();
fontCombo->setCurrentFont(QFont(saved));
if (fontCombo->currentFont().family() != saved) {
    // 您的机器没装那个字体，选中项落到了第一条
}
```

`setCurrentFont` 是不报错的，列表里没有那个家族时选中项落到了第一条，并发出 `currentFontChanged` 的信号，所以恢复以后您对一下 `family()` 和预期。返回的 QFont 只保证家族是对的，字号、粗细的这些属性您拿到手自己设。存配置时您写 `currentFont().family()`，`currentText()` 就不要写进去了，显示的名是跟着系统的语言走的。

## 列表行里的示例文字与显示字体

列表的每一行右边带一段示例文字，名称用家族自己的字体画。您想改这几样的话，Qt 6.3 起就不用动委托了：

```cpp
fontCombo->setSampleTextForSystem(QFontDatabase::SimplifiedChinese,
                                  QStringLiteral("永东国爱汉"));
fontCombo->setSampleTextForFont("Consolas",
                                QStringLiteral("if (x > 0) return;"));
fontCombo->setDisplayFont("Consolas", QFont("Consolas"));
```

`setSampleTextForFont` 的级别高于 `setSampleTextForSystem`，您只给少数几个家族换文案的话，用它就够了。三份表都由出厂的委托消费，您换了委托这些设置就没人读了。

| 用法 | 关键调用 | 效果 |
| --- | --- | --- |
| 创建并接信号 | `currentFontChanged` | 列表自动填，选完给 QFont |
| 按类型过滤 | `setFontFilters()` | 列表立刻收窄，同步生效 |
| 按书写系统过滤 | `setWritingSystem()` | 和类型过滤取交集 |
| 取设当前字体 | `currentFont()`、`setCurrentFont()` | 设列表外的家族会落到第一条 |
| 改行内预览 | `setSampleTextForSystem()` 等 | Qt 6.3 起，默认委托在位时生效 |

## 另见

- [手册：QFontComboBox](/beginner/03-qtwidgets/28-qfontcombobox)，两道掩码检查、委托换了之后过滤为什么哑、列表每一行怎么画的机制讲解。
- [文档：QFontComboBox（Qt 6）](https://doc.qt.io/qt-6/qfontcombobox.html)，[QFontDatabase（Qt 6）](https://doc.qt.io/qt-6/qfontdatabase.html)。
