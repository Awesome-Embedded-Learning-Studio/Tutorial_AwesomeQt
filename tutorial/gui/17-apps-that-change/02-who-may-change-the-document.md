---
title: "谁能改动当前文档：区分界面状态、业务数据和持久化记录"
description: "咱们把窗口里的改动按落点分成界面状态、业务数据和持久化记录三层，用字号和文档内容对照各自归谁管，再列出哪些动作必须经过 maybeSave()，实验里每个动作都打印了它落在哪一层。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 谁能改动当前文档：区分界面状态、业务数据和持久化记录

窗口里的改动其实有三个落点，您在输入框里敲的数字、用户往正文里打的字、应用按钮写下的设置文件，去的地方各不相同，管它们的规范也各有一套。可代码写乱了的时候，咱们常见的景象是三层搅在一处，控件顺手改了业务数据，关窗的检查漏掉了该问的问题。咱们本篇要办的拢共两件事，把三层分开、给每层指派一个管事的，再把必须经过 `maybeSave()` 的改动列了出来。您跟着做完，手里有一张归属表和一个逐动作打印落点的实验，往后您加新功能的时候，您只要问它落在哪一层，问它动没动过业务数据的，答案就自己站出来说了话。

您带着前两卷的底子来就够了：[临时预览和已应用的字号分别存在哪里](/gui/08-window-commands-dialogs/09-preview-versus-applied-state)分好的两个状态，还有[关闭改过的文档](/gui/09-documents-and-files/09-close-modified-document)里问过路的 `maybeSave()`。行为笔者按 Qt 6.9.1 的官方文档核对，本篇的实验代码笔者在 Qt 6.12.0（Linux）上编译运行过，日志笔者按原样贴出来。

## 三层各归各主

界面状态住的是控件自己的地盘。预览的字号住在输入框里，输入框里此刻显示什么、按钮是按下还是松开、标签页停在哪一张，这些都归界面状态管的，管事的就是控件本身。它改多少下都行的，咱们管的业务数据连一根汗毛都不掉，用户把输入框从 12 拨到了 20 再拨回来，文档里的字一个都没有变过，取消能退回去靠的正是这一点。咱们给它定的规范是，界面状态只许落在控件的地盘上，越出去改正文的，越出去写文件的，都是违规的改法。

业务数据住的是 `central_text_` 的文档对象里。用户敲的每一个字、删掉的每一段，真正的主人在 `QTextEdit` 背后的 `QTextDocument` 那里，咱们问一声 `document()->isModified()`，它就把改没改过的答案给了咱们。这一层是咱们最要当心的一层，因为它是丢不起的，用户打了半页的字，一次误操作的清空就全没了。咱们给它定的规范是，咱们谁要覆盖它，咱们谁要扔掉它，谁都得过 `maybeSave()` 的问话。

持久化记录住的是磁盘。已经应用的字号写在偏好文件里，文档的正文写在它自己的文件里。这一层是最慢也最结实的，前两层没了它还在。咱们上一篇提取出来的 `PreferencesStore` 就是往这一层写的专职通道，文档正文的保存走的是写文件的路。三层各自的管事人咱们列成一张表，表里的具体成员是阅读器工程的示例，您对照自己的代码看就好：

| 层 | 管事的 | 阅读器里的示例（示例标注） | 谁能改它 |
| --- | --- | --- | --- |
| 界面状态 | 控件自己 | `font_size_spin_` 的当前值、`preview_label_` 的文字、`doc_tabs_` 停在哪一张标签 | 控件的信号槽，改了不用问谁 |
| 业务数据 | `QTextDocument` | `central_text_` 背后的文档正文与它的修改标记 | 必须走 `maybeSave()` 过问之后的路径 |
| 持久化记录 | 磁盘上的文件 | `PreferencesStore` 写的偏好 ini、`document_path_` 指着的文档文件 | 只有明确提交的动作：应用、保存、另存 |

## 字号和文档，走的路不一样

咱们拿字号和文档内容做个对照，三层的分工就看清楚了。字号走的路，咱们从预览看到应用，动的是界面状态加持久化记录，业务数据是从头到尾没人碰过的。用户把预览拨到了 20，输入框和预览标签换了个数。用户接着点了应用，把 20 提交了下去，`applied_size_` 换了主，`PreferencesStore` 把它写进了偏好文件。整条路上咱们没有一步需要问“字号要不要保存”，因为业务数据是压根没参与的，这也就是设置窗口从不用挂 `maybeSave()` 的缘故。

文档走的路就沉了。用户敲字动的是业务数据，`isModified()` 的旗子跟着举了起来。往后只要有人想把这一层覆盖了，有人想把它扔了，就得过 `maybeSave()` 的问话：[多份文档放在标签页、独立窗口还是 QMdiArea 子窗口里](/gui/09-documents-and-files/11-tabs-windows-or-mdi)那篇里关一张标签的时候咱们问了，换一份文档的时候咱们问了，关窗的时候更是要问的。问的内容咱们也归归类，它问的是业务数据的去向，用户答了存，咱们就把业务数据搬进持久化记录。用户答了不存，咱们就把业务数据扔掉，界面状态跟着换新的主人。字号从来不过这道问话，文档从来躲不过它，界线就画在这里了。

## 实验里每个动作报一声自己落在哪层

书里的实验咱们已经替您跑过了。窗口是离屏运行的，`maybeSave()` 的问话在真程序里是 `QMessageBox`，离屏是弹不出来的，实验里咱们换成了预设答案，这一点咱们得跟您交代清楚。每个动作都在打印里报了它落在哪一层，笔者按原样贴在下面：

```text
startup: applied=12 from settings
--- preview and apply the font size ---
preview: 20 -> layer: ui only
apply: 20 -> layer: ui applied + preference file
--- edit the document, then load another one ---
maybeSave: document clean -> no question, layer untouched
load: /tmp/gui-snippets-batch9/who-may-change/doc.txt -> business data replaced, window follows
type: 10 chars -> layer: business data, modified=1
maybeSave: modified -> saved to /tmp/gui-snippets-batch9/who-may-change/doc.txt, disk now holds it
load: /tmp/gui-snippets-batch9/who-may-change/doc.txt -> business data replaced, window follows
```

随机器而异。打印里的两条绝对路径是笔者临时工程里的位置，您机器上跑出来的是您自己的路径。

咱们逐段对。开窗的那一行，`applied_size_` 从设置文件里读到了 12，持久化记录喂了界面状态一口。字号的两行打印，预览 20 只报了 `ui only`，应用 12 报了界面加偏好文件，业务数据是没有在打印里出现的，因为它真的没有被人碰。文档的那一段值得您多看两眼，第一次装文档之前 `maybeSave` 报了文档是干净的，咱们连问话都没有问。敲了十个字符之后 `modified=1` 就举起来了。第二次装文档的时候，`maybeSave` 把改过的正文存进了文件，然后业务数据才被换掉了。您把日志拿来对着上面的表，每个动作都能找到它自己的那一层。

还有一个咱们自己会犯的错要交代。界面状态最容易越界的地方是取消按钮，有人是图省事的，取消的时候直接把文档 `clear()` 了再重装，业务数据就这么替用户扔了，问话也跳过去了。取消该退的只是预览的数，退出的时候该不该问，就轮到 `maybeSave()` 来说话了，两码事咱们别并成一步。

## 官方文档参考

`QTextDocument` 的修改标记与 `QTextEdit` 的关系，笔者按 Qt 6.9.1 文档核对过。下列文档笔者都打开看过：

- [Qt 文档 · QTextDocument](https://doc.qt.io/qt-6/qtextdocument.html)：`isModified()` 与 `setModified()` 的语义。
- [Qt 文档 · QTextEdit](https://doc.qt.io/qt-6/qtextedit.html)：`document()` 给出它背后的文档对象。

