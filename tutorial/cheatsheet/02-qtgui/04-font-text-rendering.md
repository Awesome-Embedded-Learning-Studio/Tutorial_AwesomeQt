---
title: "QFont 速查"
description: "QFont 怎么创建和调属性，QFontMetrics 怎么量尺寸，drawText 怎么对齐和折行，QTextDocument 怎么渲染富文本，笔者按用法逐个讲。"
classes:
  - QFont
  - QFontMetrics
  - QPainter
  - QTextDocument
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QFont 速查

QFont 描述的是您想用的字体，量尺寸的活归 QFontMetrics，画出去用的是 QPainter 的 `drawText()`，富文本就归了 QTextDocument。笔者在本页按用法把它们常用的 API 讲一遍，表现为什么会这样、哪一步会出事，笔者都写在手册页里了，本页您只看怎么用。

## 创建，连同最常调的属性

族名和点字号您传进构造函数就够了，其余的属性用 setter 一个一个加上去：

```cpp
#include <QFont>

QFont font("Sans", 14);        // 通用族名 + 点字号
font.setBold(true);            // 加粗
font.setItalic(true);          // 斜体
font.setUnderline(true);       // 下划线
font.setStrikeOut(true);       // 删除线
font.setLetterSpacing(QFont::AbsoluteSpacing, 2);   // 字母间距 2 像素
```

族名您就填 `Sans`、`Serif`、`Monospace` 当中的通用名，交给各平台自己映射就行了。读属性的时候用的是 `family()`、`pointSize()`、`bold()`、`italic()` 这些 getter。

## 量尺寸，QFontMetrics

给一个 QFont 您就能构造出度量对象，量出来的都是像素：

```cpp
#include <QFontMetrics>

QFontMetrics fm(QFont("Sans", 14));
int w = fm.horizontalAdvance("您好");   // 文字排版占的宽度
int h = fm.height();                    // 字体高度
int ls = fm.lineSpacing();              // 推荐行距
QRect r = fm.boundingRect("您好");      // 围住文字的紧凑矩形
```

逐行排版的时候 y 每次加 `lineSpacing()`，画的时候您给 y 补一个 `fm.ascent()`，文字的顶就贴到了您要的位置上。

## 在矩形里画对齐的文字

您把矩形和对齐标志交给 `drawText()`，定位和折行它就替您算好了：

```cpp
#include <QPainter>

painter.setFont(QFont("Sans", 14));
painter.drawText(rect(), Qt::AlignCenter, "居中的一行");
painter.drawText(QRect(10, 40, 200, 60),
                 Qt::TextWordWrap | Qt::AlignTop, longText);
```

常用的标志有 `Qt::AlignLeft`、`Qt::AlignHCenter`、`Qt::AlignRight`、`Qt::AlignTop`、`Qt::AlignVCenter`、`Qt::AlignBottom`，折行您就加上 `Qt::TextWordWrap`。要知道文字实际占了多大，您传一个 `QRect` 指针当最后一个参数，它就给您填回来：

```cpp
QRect used;
painter.drawText(area, Qt::TextWordWrap, text, &used);
```

## 富文本，QTextDocument

一段里您要加粗、变色、混字号，您就把 HTML 子集交给 QTextDocument，画的时候再让它上画笔：

```cpp
#include <QTextDocument>

QTextDocument doc;
doc.setDocumentMargin(0);                 // 默认自带 4 像素边距
doc.setHtml("<h2>标题</h2><p>正文，<b>加粗</b>。</p>");
doc.setTextWidth(300);                    // 定宽，超了它自己折行
painter.translate(10, 10);
doc.drawContents(&painter);
```

`size()` 返回的是渲染完的实际尺寸，气泡和卡片的高度您照它来定。内容不变的文档您存成成员变量，内容变了才调 `setHtml()`，重绘的时候就只做 `drawContents()` 了。

## 另见

- [手册：QFont](/beginner/02-qtgui/04-font-text-rendering)，y 坐标为什么是基线、行距怎么拼出来、字体替换和富文本的机制。
- [文档：QFont（Qt 6）](https://doc.qt.io/qt-6/qfont.html)，[QFontMetrics](https://doc.qt.io/qt-6/qfontmetrics.html)，[QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)，[QPainter](https://doc.qt.io/qt-6/qpainter.html)。
