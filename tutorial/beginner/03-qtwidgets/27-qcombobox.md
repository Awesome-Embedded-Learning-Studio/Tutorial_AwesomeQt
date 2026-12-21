---
title: "QComboBox：下拉选项、可编辑框和自定义模型"
description: "加进头一个选项时 currentIndex 为什么自己动了，insertItem 的索引越了界会怎样，setCurrentText 匹配不上时的下场，setModel 对旧模型做了什么，可编辑模式的行内补全。行为对照 Qt 6.9.1 源码。"
classes:
  - QComboBox
  - QStandardItemModel
  - QCompleter
  - QLineEdit
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QComboBox：下拉选项、可编辑框和自定义模型

QComboBox 收起来只占一行的高度，点开的时候给您一份列表，您让它管的事是从一组现成的选项里挑一个。要把选项摊开摆成看得见的按钮，那是 QRadioButton 和 QCheckBox 的地盘，要摆成常驻的滚动列表，手册里另有一页讲了 QListWidget。

创建它只要几行的工夫，文本、用户数据、插入位置在添加的那一步就能带上了，您看下面的样子：

```cpp
auto *combo = new QComboBox(this);
combo->addItem("北京", "BJ");          // 文本之外还挂了一份用户数据
combo->addItems({"上海", "广州"});
combo->insertItem(0, "全部", "ALL");   // 插到列表的最上面
connect(combo, &QComboBox::currentIndexChanged,
        this, &SettingsDialog::cityChanged);
```

它平时的用法就这几行，几处容易让人愣一下的行为，咱们在本页逐个走一遍，走完了您再看页尾配套的工程。

## 加进头一个选项，currentIndex 自己动了

您在窗口的构造函数里往空的组合框里 addItem，您的信号还没来得及连上呢，`currentIndexChanged` 就已经发出去了。加进头一个选项的时候，`currentIndex` 就自动地从 -1 挪到了 0。咱们对着源码看，这事在 qcombobox.cpp:1145–1159 写得很明白了，只要组合框之前是空的、也没设过占位文本的时候，它就调 `setCurrentIndex(0)` 把当前项放上去的。

后果是您连在 `currentIndexChanged` 上的槽函数，会在您没打算的时候跑一次，初始化阶段的逻辑就提前生效了。要避开的话，两条路您任选一条，把选项加完了再连信号是一条，初始化的那几句用 `blockSignals(true)` 包起来是另一条。

## insertItem 的索引越了界，选项被收进边界

您想把一项插到指定的位置上，用的是 `insertItem`，索引越了界它也不炸。实现的第一句就是 `qBound(0, index, itemCount)`，索引被收进了 0 和当前项数之间的范围，写大了的自动追加到末尾（qcombobox.cpp:2341–2343）。所以索引写大了选项不会消失，它会落在列表的最后，您期望它出现在别处的话，顺序就错了。

再说它的第三个参数，您传入的用户数据存在 `Qt::UserRole` 上（qcombobox.cpp:2347–2349），之后您用 `currentData()` 取出来的正是它。

## setCurrentText 找不到匹配，就什么都不做

您想在程序里把当前项设成某个文本，写的是 `setCurrentText("广州")`。它没有匹配上的时候，是既不报错、也不改当前项的，界面上什么痕迹都不留。实现的写法是这样的，可编辑的时候走的是 `setEditText`，不可编辑的时候走的是 `findText` 加一遍查找，查到了才 `setCurrentIndex`（qcombobox.cpp:2190–2199）。而 `findText` 的默认匹配旗标带着 `MatchCaseSensitive`，大小写对不上的时候是查不到的（qcombobox.cpp:1588）。

所以设完之后您要读一次 `currentIndex()` 核一下，或者文本本来就从您自己维护的数据里来，那您直接用索引设是更稳的。

## currentData 取的是 UserRole 上存的东西

您给选项挂了编码、地区之类的内部值，取出来用的就是 `currentData()`。它默认读的角色是 `Qt::UserRole`（qcombobox.h:136），实现里您能看到的就一行，把当前项那枚模型索引上的该角色数据拿回来（qcombobox.cpp:2277–2280）。选项上没存过该角色的话，您拿到的是一枚无效的 QVariant，`toString()` 出来的就是空串，用之前您值得判一下 `isNull()`。

## setModel 是整包换掉数据源

您要挂自己的模型，走的是 `setModel`。它替换的是整个数据源，之前 `addItem` 加进去的项跟着旧模型一起没了。还有一层容易忽略的，旧模型的父亲如果是这个 QComboBox，`setModel` 会把它直接 delete 掉的（qcombobox.cpp:2086–2091），您手里还捏着那枚指针的话，再用就是悬垂的了。

`clear()` 走的也是模型，它对整个模型调的是 `removeRows`（qcombobox.cpp:2968–2973），所以挂了自定义模型之后，清空和加项都该走模型的接口。可编辑的组合框换模型的时候，行编辑框上挂着的补全器也跟着换成新模型（qcombobox.cpp:2084–2086），您不用自己再设一遍。

## 可编辑模式装的是一枚行编辑框，补全默认不出列表

您调了 `setEditable(true)`，组合框里就装进了 QLineEdit 的（qcombobox.cpp:1829–1831），`currentText()` 从此返回的就是用户敲的文本，可能不在列表里了，依赖现成有效选项的逻辑就得自己校验。行编辑框还配了一枚默认的补全器，模型用的是组合框自己的模型，匹配是大小写不敏感的，完成模式是行内的 `QCompleter::InlineCompletion`（qcombobox.cpp:1898–1903），补全的落点就是输入框本身，第二份列表它是不会弹出来的。

用户敲一段新文本按回车的时候，要不要把它变成新选项的判断，落在了插入策略上的，默认的策略是 `InsertAtBottom`（qcombobox_p.h:395）。您不想让用户的输入混进预设列表，就把策略设成了 `NoInsert`，回车的处理进门见到该策略就直接返回（qcombobox.cpp:1352–1361），敲进去的什么都不会加进列表。

## 跑一跑配套的工程

入门示例是咱们给您备好的一个“城市信息选择器”的窗口，三个分组框各演示了一类用法，底下还有一个只读的日志区。

```bash
cmake -S src/examples/beginner/03-qtwidgets/27-qcombobox-beginner -B build/27-qcombobox-beginner
cmake --build build/27-qcombobox-beginner
./build/27-qcombobox-beginner/27-qcombobox-beginner
```

窗口起来的时候您看到的是三个分组框加一个日志区。最上面的分组框是只读的下拉框，最顶上的项是“全部城市”，您换一个城市，旁边的标签就换成它的编码。中间的分组框是可编辑的下拉框，框里有占位文本的提示，您敲一个列表里没有的城市名，标签跟着显示敲进去的文本，列表是不会多出新项的，因为它设的就是 `NoInsert`。最下面的分组框用 QStandardItemModel 挂数据，标签里同时给出编码和地区，两者的值来自模型的两个自定义角色。底部的日志区把您每次切换都记成一行，还带了时间戳。

## 另见

- [速查：QComboBox](/cheatsheet/03-qtwidgets/27-qcombobox)，添加、取值、可编辑和换模型的速查卡。
- [手册：Model/View 架构](/beginner/03-qtwidgets/03-model-view)，QComboBox 的数据源为什么是一个模型。
- [手册：QLineEdit](/beginner/03-qtwidgets/22-qlineedit)，可编辑模式下藏在里面的输入框。
- [手册：QListWidget](/beginner/03-qtwidgets/46-qlistwidget)，摊开摆的列表控件。
- [教程：单选按钮还是下拉框：QRadioButton 与 QComboBox 的可见选项](/gui/06-choosing-controls/04-radiobutton-versus-combobox)，选项摊开和藏起来各适合什么场景。
- [文档：QComboBox（Qt 6）](https://doc.qt.io/qt-6/qcombobox.html)，[QStandardItemModel](https://doc.qt.io/qt-6/qstandarditemmodel.html)，[QCompleter](https://doc.qt.io/qt-6/qcompleter.html)，[QLineEdit](https://doc.qt.io/qt-6/qlineedit.html)。
