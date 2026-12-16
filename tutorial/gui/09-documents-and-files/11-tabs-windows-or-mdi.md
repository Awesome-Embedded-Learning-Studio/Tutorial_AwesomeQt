---
title: "多份文档放在标签页、独立窗口还是 QMdiArea 子窗口里"
description: "咱们把三种多文档的排法摆在一起比过，然后动手把阅读器的中央控件换成 doc_tabs_，一个标签一份文档，关标签的检查沿用 maybeSave。"
current_status:
  title: 示例有试跑记录
  detail: 第 9 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 多份文档放在标签页、独立窗口还是 QMdiArea 子窗口里

第九卷到这里之前的十篇里，咱们的故事都是一份文档配一个窗口的写法，`document_path_` 是窗口自己的成员，`maybeSave()` 问的也是窗口里的内容。读者真的用起来就会问，想同时读两本书怎么办，三份文档来回切换又怎么办。摆在咱们面前的排法有三种，标签页是主流编辑器的做法，一份文档占的是一张标签的位子，切换也是都在同一个窗口里头完成的。独立窗口是老派的做法，每份文档都要开一个自己的 `QMainWindow`，多个窗口在桌面上各自为政地开着。`QMdiArea` 是折中的做法，主窗口里圈出一块子窗口的区域，每份文档是区域里的一个小窗口。这一篇咱们把三种排法的取舍摆在一起比一比，然后动手改咱们的阅读器，中央控件就换成 `doc_tabs_`（一个 QTabWidget 类型的成员），改动有哪些、路径存在哪、关标签的检查怎么沿用 `maybeSave()`，正文里咱们一处不落地交代清楚。您读完之后，手里有一个能同时开两份文档的小阅读器，改过的标签关的时候会问，没改过的直接放行。

## 三种排法，各有各的地盘

取舍咱们不空对空地谈，三种排法各自伺候什么样的用法，咱们一个个说。标签页伺候的是频繁切换的用法，用户的几份文档都在手边，点一下标签就换过来了，桌面上也只占一个窗口的位置。代价咱们也摆在明处，两份文档没法并排地看，对照阅读的读者会觉得挤。独立窗口伺候的是并排与多屏的用法，用户可以把两份文档各拖到一个显示器上慢慢地对照。代价是任务栏上的窗口会成堆，切换的成本回到了桌面系统手里，而且菜单栏、工具栏每个窗口都带一份，屏幕的边角全是重复的东西。`QMdiArea` 伺候的是想把多份文档圈在主窗口的管理里的用法，子窗口可以一级一级地叠着排下来，也可以平铺开来摆成一片的阵形，主窗口的菜单也能统一调度它们。代价是子窗口的体验跟现代桌面的窗口管理是两套做法，用户在子窗口里最大化、拖动边角的时候，跟他在桌面上养成的习惯对不上。这些代价与用法都是咱们从排法本身推出来的，笔者没有做过三种排法的对照实测，您照着自家读者最常做的动作来挑就够了。第八卷第 7 篇比过 `QTabWidget`、`QStackedWidget` 和 `QToolBox` 在控件层的取舍，这一篇比的是文档级的排法，判断的思路是相通的，您按用户最常做的动作来选就够了。

> 配图待制作：同一份双文档场景下标签页、独立窗口、QMdiArea 三种排法的窗口示意（对照：三种排法里同一份文档所处的位置）咱们给阅读器选的是标签页，阅读器的读者切换多、对照少，标签页的地盘正好合适。

## 中央控件换防，路径跟着标签走

改法咱们现在动手交代。类名有一处要交代来历：演示工程里窗口类咱们另起了 `TabsWindow` 这个名字，它是演示用的变体类，咱们没有把 `ReaderWindow` 改名。您在自己的 reader-window 工程里做的是原地改造，`ReaderWindow` 的类名不用换，换的只是它的中央控件和成员。原来 `central_text_` 是一个人坐在中央位子上的，现在换 `doc_tabs_` 来坐了，每张标签里放一份文档自己的 `QTextEdit`，路径也不再是窗口的单一成员，而是跟着标签走的一份映射：

```cpp
TabsWindow::TabsWindow()
{
    doc_tabs_ = new QTabWidget(this);
    doc_tabs_->setObjectName(QStringLiteral("doc_tabs_"));
    doc_tabs_->setTabsClosable(true);
    setCentralWidget(doc_tabs_);
    connect(doc_tabs_, &QTabWidget::tabCloseRequested,
            this, &TabsWindow::closeTab);
}

void TabsWindow::addDocument(const QString& path)
{
    QFile file(path);
    if (!file.open(QIODevice::ReadOnly | QIODevice::Text)) {
        std::fprintf(stderr, "打不开 %s，不建标签\n",
                     path.section(QLatin1Char('/'), -1).toUtf8().constData());
        return;
    }
    auto* editor = new QTextEdit(this);
    editor->setPlainText(QString::fromUtf8(file.readAll()));
    editor->document()->setModified(false);
    const QString name = path.section(QLatin1Char('/'), -1);
    doc_tabs_->addTab(editor, name);
    paths_.insert(editor, path);
}
```

`setTabsClosable(true)` 给每张标签画上了关闭的小钮，点它发出的是 `tabCloseRequested`，带的是标签的序号。咱们在 `closeTab()` 里拿序号取出编辑器，路径从 `paths_` 的映射里查出来，询问的逻辑跟上一篇的 `maybeSave()` 是同一套，只是问的对象从窗口成员换成了传进来的参数：

```cpp
void TabsWindow::closeTab(int index)
{
    auto* editor = qobject_cast<QTextEdit*>(doc_tabs_->widget(index));
    if (editor == nullptr) {
        return;
    }
    if (maybeSaveTab(editor, paths_.value(editor))) {
        doc_tabs_->removeTab(index);
        paths_.remove(editor);
        editor->deleteLater();
        std::fprintf(stderr, "标签关了，还剩 %d 个\n", doc_tabs_->count());
    } else {
        std::fprintf(stderr, "关标签被取消，还剩 %d 个\n", doc_tabs_->count());
    }
}
```

`maybeSaveTab()` 里问的还是保存、放弃、取消的三选一，保存的话就写文件，放弃的话就直接过，取消的话就不关了，上一篇定的检查原样搬了过来，这一篇咱们不再重复它的内部。实验的工程叫 tabs-windows-or-mdi，窗口里开了两份文档，实验代码把头一份改了一下，然后替用户点了放弃，咱们机器上的输出是这样：

```text
标签关了，还剩 1 个
标签关了，还剩 0 个
```

咱们带您读一遍。头一份改过了，`maybeSaveTab()` 问了，实验替用户点的放弃，问完就放行了，标签关掉了，剩下的移到了 0 号位。第二份是没有改过的，`maybeSaveTab()` 看了一眼改动标记就放行，连问都没有问一声的，这里用的正是上一篇讲的那个道理，干净文档的关闭不需要用户停下来。您要是在这里选了独立窗口的排法，`maybeSave()` 挂在每个窗口自己的 `closeEvent()` 里就够了吗，不够的，咱们还得加一个窗口清单，“退出程序”要关完所有窗口的任务交给它管着，所有的窗口都要关完。清单由谁来维护的问题、窗口之间共不共享会话状态的问题，都是标签页里不存在的。`QMdiArea` 的排法咱们没有在本篇里展开工程，它要跟子窗口的 `closeEvent` 打交道，拦下的套路跟上一篇是同一个，您要往这个方向走，把本篇的检查逻辑搬到子窗口里就行。

## 第九卷到这里收束

这一卷的故事咱们走完了，回头看咱们的阅读器这一路添出来的东西。字号从窗口里的一个数字变成了存进 `QSettings` 的设置，文件从菜单里的一条命令变成了带路径、带权限检查的打开与读取，大文本有了按行读的路子，阅读进度住进了 JSON，书签从别人的 XML 目录里一枚一枚收了进来，保存有了 `QSaveFile` 这一层保护，改过的文档在关窗时有人拦着，别人动磁盘上的文件也有人看着。到了这一篇，一份文档一个窗口的阅读器改成了能同时开多份的排法，路径是跟着标签走的，检查也是跟着标签走的。第十卷咱们换到编辑的内部去，打头的就是[《便笺、日志和富文本编辑器：QPlainTextEdit 与 QTextEdit》](/gui/10-text-editing-and-search/01-plaintextedit-versus-textedit)这一篇，光标、查找、撤销的这些活儿，都在文档结构的深处等着咱们去。

## 官方文档参考

`tabCloseRequested` 的行为笔者按 Qt 6.9.1 的文档核对过，实验输出出自 Qt 6.12.0（Linux）上编译运行的工程。下列文档笔者都打开看过：

- [Qt 文档 · QTabWidget](https://doc.qt.io/qt-6/qtabwidget.html)：`setTabsClosable` 与 `tabCloseRequested` 的说明。
- [Qt 文档 · QMdiArea](https://doc.qt.io/qt-6/qmdiarea.html)：子窗口区域的级联、平铺与 `subWindowActivated` 的说明。
- [标签页、堆叠还是工具箱](/gui/08-window-commands-dialogs/07-tabs-versus-stack-versus-toolbox)：控件层的取舍对照。
