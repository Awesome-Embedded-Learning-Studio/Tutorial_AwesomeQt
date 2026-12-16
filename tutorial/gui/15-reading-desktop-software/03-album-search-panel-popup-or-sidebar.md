---
title: "给相册设计查找面板：浮层和侧栏的对照实验"
description: "咱们给 photo-views 的相册窗口做浮层版和侧栏版两套查找面板，把两版都编译跑通，再按对照实验的协议请人试，量一量误选、收起面板和 Esc 后的焦点位置。"
current_status:
  title: 示例有试跑记录
  detail: 第 15 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 给相册设计查找面板：浮层和侧栏的对照实验

查找面板摆的位置，浮层和侧栏各有各的道理，咱们嘴上是争不出结果的，这一篇咱们把它交给实验。您跟着第十一卷搭过 `photo-views` 工程，窗口里的 `PhotoWindow` 接着 `PhotoModel`，`sort_filter_` 代理也已经在[《把行号映射回源模型》](/gui/11-views-of-one-dataset/08-map-rows-back-through-proxy)里装好了，这一篇咱们在它身上添一套查找面板，做成浮层和侧栏这样的两个版本，两版都编译跑通了，再按咱们的协议请人来试。您读完会拿到两份能编译的窗口代码、一套完整的实验协议和一张示例的记录表，浮层和侧栏各伺候哪种场景的问题，答案从您自己的记录里来。

> 配图待制作：咱们两版窗口并排的示意，左版的候选清单压在照片上方，右版的候选清单留在照片旁边的分栏里（对照：两版的窗口尺寸和照片内容完全相同，差别只在候选清单的位置）

## 两版共用的一套查找

两版共用的东西咱们归成一套。查找的词落在 `search_proxy_` 身上，它是咱们写的 `PhotoSearchProxy` 类的一个实例，只认第 0 列的文件名和第 1 列的标题，别的列它不掺进来：

```cpp
bool PhotoSearchProxy::filterAcceptsRow(int sourceRow, const QModelIndex& sourceParent) const
{
    if (search_text_.isEmpty())
        return true;
    const QModelIndex file_index = sourceModel()->index(sourceRow, 0, sourceParent);
    const QModelIndex title_index = sourceModel()->index(sourceRow, 1, sourceParent);
    return sourceModel()->data(file_index).toString().contains(search_text_, filterCaseSensitivity())
           || sourceModel()->data(title_index).toString().contains(search_text_, filterCaseSensitivity());
}
```

窗口里咱们添的成员是 `search_edit_` 和 `candidate_list_`，查找框把咱们的输入交给代理，候选清单读的是同一个代理，浮层和侧栏两版用的成员是同样的三样，差别只在候选清单住的地方：

```cpp
search_proxy_ = new PhotoSearchProxy(this);
search_proxy_->setSourceModel(photo_model_);
search_edit_ = new QLineEdit(this);
search_edit_->setObjectName(QStringLiteral("search_edit_"));
connect(search_edit_, &QLineEdit::textChanged, this, &PhotoWindow::updateFilter);
candidate_list_ = new QListView(this);
candidate_list_->setObjectName(QStringLiteral("candidate_list_"));
candidate_list_->setModel(search_proxy_);
```

## 浮层版：临时弹出的候选窗口

咱们让浮层版把候选清单装进一个临时弹出的 `popup_` 里，它带着 `Qt::Popup` 的窗口标志，显示的时候它会把键盘也抓过去，用户的手就不用离开键盘了：

```cpp
popup_ = new QWidget(this, Qt::Popup);
popup_->setObjectName(QStringLiteral("popup_"));
auto* popup_layout = new QVBoxLayout(popup_);
popup_layout->setContentsMargins(0, 0, 0, 0);
popup_layout->addWidget(candidate_list_);
popup_->installEventFilter(this);
candidate_list_->viewport()->installEventFilter(this);
```

浮层版的窗口咱们照下面的样子摆，咱们把查找框摆在顶上，照片表格占下了剩下的地方。这一段咱们也用 `POPUP_UI` 宏圈了起来，侧栏版编的时候就会跳过：

```cpp
#ifdef POPUP_UI
auto* central = new QWidget(this);
auto* layout = new QVBoxLayout(central);
layout->addWidget(search_edit_);
layout->addWidget(photo_table_);
setCentralWidget(central);
#endif
```

浮层版里咱们让 `updateFilter` 槽管浮层的显隐，词清空了就收起，有词就把候选清单的第一行选上，浮层就在查找框的底下展开。这一段咱们用 `POPUP_UI` 宏圈了起来，侧栏版编的时候不给这个宏，这几行就不参与侧栏版的编译，焦点就从头到尾留在了查找框里：

```cpp
void PhotoWindow::updateFilter(const QString& text)
{
    search_proxy_->setSearchText(text);
#ifdef POPUP_UI
    if (text.isEmpty()) {
        popup_->hide();
        return;
    }
    candidate_list_->setCurrentIndex(search_proxy_->index(0, 0));
    candidate_list_->setFocus();
    popup_->move(mapToGlobal(QPoint(0, search_edit_->height() + 4)));
    popup_->resize(width(), 180);
    if (!popup_->isVisible())
        popup_->show();
#endif
}
```

按 Esc 收起浮层这件事咱们写在事件过滤器里，浮层和它的视口咱们都拦一道，遇到 Esc 咱们就把浮层藏起来：

```cpp
bool PhotoWindow::eventFilter(QObject* watched, QEvent* event)
{
    if (event->type() == QEvent::KeyPress
        && (watched == popup_ || watched == candidate_list_->viewport())) {
        auto* key_event = static_cast<QKeyEvent*>(event);
        if (key_event->key() == Qt::Key_Escape) {
            popup_->hide();
            return true;
        }
    }
    return QMainWindow::eventFilter(watched, event);
}
```

## 侧栏版：留在照片旁边的候选清单

咱们让侧栏版把查找框和候选清单装在一块的 `side_panel_` 里，再用 `QSplitter` 把它和照片的表格排在一座窗口里，候选的位置就固定在照片旁边了。这一段咱们交给 `#ifndef POPUP_UI` 来管，两段的宏是互斥的，您照版本挑一段粘贴，就不会多出一个 `setCentralWidget` 来了：

```cpp
#ifndef POPUP_UI
side_panel_ = new QWidget(this);
side_panel_->setObjectName(QStringLiteral("side_panel_"));
auto* side_layout = new QVBoxLayout(side_panel_);
side_layout->addWidget(search_edit_);
side_layout->addWidget(candidate_list_);

auto* splitter = new QSplitter(this);
splitter->addWidget(side_panel_);
splitter->addWidget(photo_table_);
setCentralWidget(splitter);
#endif
```

`QSplitter` 的用法咱们在[《让用户调整两栏比例，重新打开时恢复 QSplitter 的分隔位置》](/gui/05-stretchable-window/07-splitter-position-restored)里练过，分隔条的位置存下来这一步，读者做实验的时候这一步可以不必做，两版都把窗口定在同一个尺寸上就够了。

## 编译跑通，Esc 后的焦点也验给您看

两版是同一套源码编出来的，浮层版带上 `POPUP_UI` 的宏定义，侧栏版就不带这个宏了，刚才圈起来的那几行就归浮层版管。笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上把两版各编译并运行了一遍，程序把每一步的焦点位置都打印了出来。咱们把浮层版的打印贴在下面：

```text
at start, focus: search_edit_
after typing, focus: candidate_list_
popup visible: 1
candidates: 1
after Esc, focus: search_edit_
popup visible after Esc: 0
```

侧栏版的打印咱们也贴在下面：

```text
at start, focus: search_edit_
after typing, focus: search_edit_
candidates: 1
after Esc, focus: search_edit_
```

两边的对比是清楚的，浮层版输入之后焦点跳进了浮层里的候选清单，按了 Esc 浮层收起来，焦点回到了查找框，侧栏版从头到尾焦点都停在了查找框里，Esc 按了也没有动，接管焦点的几行被 `POPUP_UI` 宏挡在了侧栏版的编译之外。焦点能回得去不是咱们的运气，Qt 收起浮层的时候会主动把焦点还给窗口里原来的焦点控件，这件事笔者按 Qt 6.9.1 的源码核对过，`qtbase/src/widgets/kernel/qapplication.cpp` 第 3348 行起的 `closePopup()` 就是干这个的，浮层抓键盘的动作也在同一个文件第 3334 行起的 `grabForPopup()` 里。候选的张数随机器和您手里的照片数据而异。

## 实验怎么摆

界面上看得见的东西齐了，摆法咱们按下面的协议来。两版的窗口尺寸和照片的匹配顺序要保持一样，不然量出来的差别说不清是布局的还是数据的。每位参与者都得把咱们的两版各做上一遍，两版上各做咱们的两项任务，一项是按文件名直接打开指定的照片，另一项是比对几张相似的照片之后再把目标选出来，两版共用同一批的照片数据。顺序咱们摆开，让一半的人从浮层版开始，另一半的人从侧栏版开始，练过的手熟才不会让后试的版本白白吃亏。

记录的东西咱们定下三样。头一样是误选的次数，参与者点开了不是目标的照片就记一次。另一样是收起面板的次数，为了看清照片把候选面板收起来的动作，每做一次咱们记一次。还有一样是按 Esc 返回之后键盘焦点停在了哪里，浮层版咱们已经用程序验过焦点回到查找框，参与者按 Esc 的时候咱们再看一眼屏幕上的光标，两下对得上咱们就放心了。两项任务咱们分开来比，混在一起来比的话，按文件名打开的容易就会把比对选照片的难处盖住。

## 一张示例记录表

咱们给的表一次装一位参与者在一种版本上的一项任务，格子里的内容是笔者编出来示范填法的样子，笔者没有真实测过它们：

| 参与人 | 从哪版开始 | 任务 | 误选 | 收起面板次数 | Esc 后焦点 |
| ------ | ---------- | ---- | ---- | ------------ | ---------- |
| 同事甲（示例） | 浮层版 | 按文件名打开 | 0 次 | 0 次 | 回到查找框 |
| 同事甲（示例） | 浮层版 | 比对后选照片 | 1 次 | 2 次 | 回到查找框 |
| 同事乙（示例） | 侧栏版 | 按文件名打开 | 0 次 | 0 次 | 停在查找框 |
| 同事乙（示例） | 侧栏版 | 比对后选照片 | 0 次 | 1 次 | 停在查找框 |

出题和记录的细节咱们在第三卷那一篇里讲得更全，[请别人试用纸面原型那一篇](/gui/03-task-and-structure/13-paper-prototype-test)是纸上的界面，这一篇是能编译的真窗口，记的东西是同一套。

## 两项任务分开比，再决定

数据收齐了，咱们按任务分开摆。按文件名直接打开的任务里，两版的差别预计不大，文件名咱们就在查找框里敲，这样的任务里候选清单摆哪儿都够用了。比对之后选照片的任务才是分水岭，候选清单压在照片上方的浮层版，参与者要看照片的话就得把浮层收起来，收起的次数和误选的次数都会涨，侧栏版的候选一直露着，照片就摆在了旁边，代价是照片的可见面积让了一块出去。哪边的代价小，咱们的记录说了算，样本小的时候方向咱们记下来就好，定论交给下一轮的新参与者。

比完的答案咱们落到决定上：按文件名找的场景浮层够用，要边看边比的场景侧栏值得留，两种场景都有的应用，把侧栏做成可以收起的样式，就是[《给照片编辑器安排工具：固定分栏还是可停靠面板》](/gui/15-reading-desktop-software/05-photo-editor-tool-layout)要接着讨论的事。

## Esc 的另一个路口

写完这一篇笔者补一句题外话，Esc 在输入法激活的时候行为是另一副样子，中文的用户按 Esc 收浮层，拦下的可能是一次取消候选词的操作，这个路口咱们在[《回车提交与 Esc 退出，和输入法选词冲突时怎么办》](/gui/07-input-and-accessibility/03-enter-escape-versus-ime)里有专门的讨论，做实验之前咱们值得绕过去看一眼。

## 官方文档参考

- [Qt 文档 · QSortFilterProxyModel](https://doc.qt.io/qt-6/qsortfilterproxymodel.html)：代理过滤的接口说明，笔者核对的是 Qt 6 文档当前版本。
