---
title: "复制一段带格式的文字，粘贴时保留哪些内容"
description: "咱们把剪贴板里的格式清单摊开看，分清纯文本、富文本与 HTML 三种格式在粘贴时各丢了什么，再自己决定粘贴时挑哪一种。"
current_status:
  title: 示例有试跑记录
  detail: 第 10 章 · 第 7 节 · Qt 6.12.0
  variant: verified
---

# 复制一段带格式的文字，粘贴时保留哪些内容

用户从字处理软件里复制了一句加粗的话，粘进咱们阅读器的笔记里，加粗却没了，这样的报告您多半也收到过。问题其实出在粘贴那一步：剪贴板上装的不只是一段文字，还是格式的清单，至于粘贴时留下清单里的哪几项，控件按自己挑格式的次序来定。咱们把清单摊开了看，看清楚纯文本、富文本与 HTML 三种格式在粘贴时各丢了什么，学会了再自己拍板。您看过[便笺、日志和富文本编辑器](/gui/10-text-editing-and-search/01-plaintextedit-versus-textedit)里两种编辑控件的分工，也建过多文件的 CMake 工程，这些就是咱们要用的底子。您把输出跑完一遍，就能说出一次复制粘贴各损失了什么，还能在粘贴的地方换成自己挑的格式。

## 剪贴板上装的其实是一份格式清单

剪贴板是归 `QClipboard` 管的，咱们在程序里用 `QApplication::clipboard()` 拿到它。它收发的东西是 `QMimeData`，也就是按类型名分格装好的一份数据（MIME type 就是类型的名字，`text/plain` 是咱们常见的一个）。咱们不放真文字也能做实验，手工 `new` 出来的 `QMimeData` 也一样能用，把纯文本和 HTML 两种格式塞了进去，再交给了剪贴板：

```cpp
QMimeData* handmade = new QMimeData;
handmade->setText(QStringLiteral("重点与次要"));
handmade->setHtml(QStringLiteral("<p><b>重点</b>与<em>次要</em></p>"));
QApplication::clipboard()->setMimeData(handmade);

const QMimeData* mime = QApplication::clipboard()->mimeData();
for (const QString& f : mime->formats())
    fprintf(stderr, "  format: %s\n", f.toUtf8().constData());
```

咱们在 Qt 6.12.0（Linux）上编译跑出来的清单是下面这样的，同一个句子的两种写法并排躺在上面：

```text
--- handmade mime ---
formats count = 2
  format: text/plain
  format: text/html
hasHtml = 1, text = 重点与次要
```

这里的实验是拿进程内的剪贴板做的，offscreen 平台够用了，可它跟系统的剪贴板是两回事。您要看跟其他应用互拷的效果，那就得在桌面上跑了。

## QTextEdit 复制时放进了哪些格式

咱们再让 `QTextEdit` 自己复制一次，看它往清单里放了什么。把一段带加粗的文字灌给它，拿 `QTextCursor` 选中了全文，再调它的 `copy()`：

```cpp
QTextEdit source;
source.setHtml(QStringLiteral("<p>这个词条要<b>加粗</b>显示</p>"));
QTextCursor cursor = source.textCursor();
cursor.select(QTextCursor::Document);
source.setTextCursor(cursor);
source.copy();
```

咱们的清单一下长到了四项。笔者在 Qt 6.9.1 的 qwidgettextcontrol.cpp 里核对过，`QTextEdit` 复制时构造的是 `QTextEditMimeData`，它声明支持的格式有纯文本、HTML、Markdown 和 OpenDocument 四种，用到了哪种才把哪种真的算出来：

```text
--- copied from QTextEdit ---
formats count = 4
  format: text/plain
  format: text/html
  format: text/markdown
  format: application/vnd.oasis.opendocument.text
html head = <!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.0//EN" "http://www.w3.org/TR/REC-html40/strict.dtd">
<html
```

清单上的每一种格式，都是同一段文字的一种写法。粘贴的控件挑中了哪一种，就决定了格式能活下来多少，咱们看得到的损失也从这里数起。

## 粘贴的时候是谁在拍板

拍板的代码在粘贴这一步。笔者把 Qt 6.9.1 的 `insertFromMimeData` 源码读过，`QTextEdit` 挑格式的顺序是这样的：清单的第一项若是 Markdown 就按 Markdown 解，其次认老版本 Qt 的富文本格式，然后是 HTML（控件允许富文本时才认的），全都落空了才退回纯文本。`QPlainTextEdit` 是不收富文本的，拿到的永远只有纯文本。咱们把同一份剪贴板分别粘进了两个控件，对着输出看它们的差别：

```text
--- paste into QTextEdit ---
plain = 这个词条要加粗显示
html keeps bold (weight 700) = 1
--- paste into QPlainTextEdit ---
plain = 这个词条要加粗显示
```

文字两处都在的，加粗只在 `QTextEdit` 里活着：它转出的 HTML 里带着 `font-weight:700`。粘进 `QPlainTextEdit` 的文字格式全丢了，因为纯文本的写法里根本没有格式可丢。还有一档损失值得您留意：就算粘贴进了富文本控件，HTML 也是被解析进 Qt 的文档模型再存起来的，模型装不下的写法（脚本、外链的样式表这类）在粘贴时就断了。清单上没有 HTML 的时候，富文本控件也不挑了，咱们补了一个纯文本的实验，加粗就是无从谈起的了：

```text
--- paste plain-only into QTextEdit ---
plain = 只有纯文本
html keeps bold (weight 700) = 0
```

## 想自己拍板，就重写粘贴这一步

控件的默认顺序不合咱们的心意时，`QTextEdit` 留了口子：`insertFromMimeData` 是虚函数，咱们在子类里重写它，格式就由咱们挑了。比如笔记类的编辑器想把格式剥干净，收到带 HTML 的数据也只取纯文本：

```cpp
class PlainPasteEdit : public QTextEdit {
protected:
    void insertFromMimeData(const QMimeData* source) override {
        QMimeData plain;
        plain.setText(source->text());
        QTextEdit::insertFromMimeData(&plain);
    }
};
```

反向的需求也有，比如只收 HTML 拒收纯文本的排版编辑器，那咱们就在重写里检查 `source->hasHtml()`，条件不满足了就什么也不插。入场的检查也有对应的位置，`canInsertFromMimeData` 同样是虚函数给咱们留着的，它回答的正是“手里的数据收不收”。有了这样两个函数，清单也摊在了眼前，粘贴的策略就全在咱们手里了。您把这段放在桌面上跟字处理软件对拷一轮，各损失了什么就都在眼前了。

## 官方文档参考

核对的出处与编译版本的说明，咱们收在“粘贴的时候是谁在拍板”一节里了，咱们在这里只给文档留个入口。

- [Qt 文档 · QClipboard](https://doc.qt.io/qt-6/qclipboard.html)：剪贴板的读写与模式。
- [Qt 文档 · QMimeData](https://doc.qt.io/qt-6/qmimedata.html)：格式清单与按类型取数据。
