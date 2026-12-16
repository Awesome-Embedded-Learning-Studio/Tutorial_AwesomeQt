---
title: "QListWidget：便捷列表控件"
description: "Qt 的 Model/View 架构把数据和显示分离得很好，但不可否认，当你只是想快速搞一个列表出来——显示几个选项、让用户点选、显示一些图标——直接上手 QStringListModel 加 QListView 那套东西确实有点重。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QListWidget：便捷列表控件


## 1. 前言 / 最快上手列表的方案

Qt 的 Model/View 架构把数据和显示分离得很好，但不可否认，当你只是想快速搞一个列表出来——显示几个选项、让用户点选、显示一些图标——直接上手 QStringListModel 加 QListView 那套东西确实有点重。QListWidget 就是为此而生的便捷封装：它把 Model 和 View 合并成一个控件，内部帮你管理了一个 QListModel，你不需要自己创建 Model、不需要理解 index、不需要操心 data role，直接 addItem 往里塞条目就行。

说白了，QListWidget 适合的场景是数据量不大、不需要跨控件共享数据、不需要自定义 Model 逻辑的情况。一个文件选择列表、一个选项配置面板、一个简单的收藏夹列表——这些场景下 QListWidget 的开发效率远高于自己搭建 Model/View。代价是灵活性受限——你不能给多个 View 共享同一个 Model，也没法很方便地在 Model 层做排序过滤。但对于大量实际项目中的简单列表需求来说，这点代价完全可以接受。

今天的内容围绕四个方面展开。先看 QListWidget 添加条目的三种方式——addItem、addItems、insertItem，再看获取当前选中和多项选中的 currentItem 和 selectedItems 方法，然后研究 QListWidgetItem 的图标、复选框和自定义数据能力，最后把 itemDoubleClicked 和 itemChanged 这两个最常用的信号串起来做一个完整的交互示例。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QListWidget 和 QListWidgetItem 都在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QListWidget、QListWidgetItem、QLabel、QPushButton、QVBoxLayout、QHBoxLayout 和 QInputDialog。

## 3. 核心概念讲解

### 3.1 addItem / addItems / insertItem 添加条目

QListWidget 提供了三种方式往列表中添加条目，它们的区别在于插入位置和批量能力。

addItem 是最基础的单条添加方法。它接受一个 QListWidgetItem 指针或者一个 QString 字符串。传 QString 时 QListWidget 内部会自动创建一个 QListWidgetItem 对象，设置好文本后追加到列表末尾。传 QListWidgetItem 指针时你可以提前配置好图标、复选框状态、自定义数据等属性，然后一次性塞进去。不管哪种形式，addItem 总是把新条目追加到列表的最底部。

```cpp
auto *listWidget = new QListWidget;

// 方式一：传 QString，最简形式
listWidget->addItem("苹果");
listWidget->addItem("香蕉");
listWidget->addItem("橘子");

// 方式二：传 QListWidgetItem，可以附带更多属性
auto *item = new QListWidgetItem("西瓜");
item->setIcon(QIcon::fromTheme("document-open"));
item->setCheckState(Qt::Checked);
listWidget->addItem(item);
```

addItems 是批量添加方法，接受一个 QStringList。它内部遍历列表，对每个字符串调用一次 addItem。当你有一组纯文本数据需要快速填入列表时，addItems 是最简洁的写法——一行代码搞定。

```cpp
const QStringList fruits = {"苹果", "香蕉", "橘子", "葡萄", "芒果", "荔枝"};
listWidget->addItems(fruits);
```

insertItem 和 addItem 的区别在于它可以指定插入位置。它接受一个行号（int row）和一个 QListWidgetItem 或 QString，把新条目插入到指定行号的位置，原来该行及之后的条目依次后移。行号从 0 开始，如果行号等于 count()（即当前条目总数），效果等同于 addItem——追加到末尾。如果行号大于 count()，不会报错，Qt 会自动把它截断到 count()，等效于追加。

```cpp
// 在第 0 行插入一个条目（置顶）
auto *topItem = new QListWidgetItem("置顶条目");
listWidget->insertItem(0, topItem);

// 在第 2 行插入
listWidget->insertItem(2, "插入到第三行");
```

有一个细节需要了解：当你用 addItem 或 insertItem 传入 QListWidgetItem 指针时，QListWidget 会接管这个条目的所有权。这意味着你不需要手动 delete 这个 item——QListWidget 析构时会自动销毁它管理的所有 QListWidgetItem。如果你在 QListWidget 存活期间手动 delete 了一个 item，你需要先调用 takeItem 把它从列表中取出来（takeItem 返回 item 的指针并从列表中移除，但不 delete），然后再 delete。直接 delete 一个还在列表中的 item 会导致 QListWidget 内部状态不一致。

takeItem(int row) 是和 insertItem 对应的移除方法。它从列表中取出指定行号的条目，返回 QListWidgetItem 指针，调用者负责后续的 delete。如果行号越界，返回 nullptr。

```cpp
// 取出并删除第 3 行
QListWidgetItem *taken = listWidget->takeItem(3);
delete taken;
```

count() 方法返回当前列表中的条目总数，它等价于 model()->rowCount()——因为 QListWidget 内部就是靠一个 model 在管理数据。

### 3.2 currentItem / selectedItems 获取选中

QListWidget 的选中行为取决于它的 selectionMode 属性。默认是 QAbstractItemView::SingleSelection——同一时间只能选中一个条目。还有 ExtendedSelection（支持 Ctrl/Shift 多选）、MultiSelection（点击即切换选中状态，不需要修饰键）和 NoSelection（禁止选中）。我们最常用的是 SingleSelection 和 ExtendedSelection。

currentItem() 返回当前条目——也就是列表中当前获得焦点的那一个条目（通常有一个虚线框包围）。在 SingleSelection 模式下，当前条目就是选中条目。但在 ExtendedSelection 模式下，当前条目和选中条目可以不同——你可以按住 Ctrl 点击多个条目全部选中，但"当前条目"只有最后一个被点击的那个。currentRow() 是 currentItem() 的便捷版本，直接返回行号（int），不需要再调 row()。

```cpp
// SingleSelection 模式下获取选中条目
QListWidgetItem *current = listWidget->currentItem();
if (current) {
    qDebug() << "当前选中:" << current->text();
}

// 也可以用 currentRow() 获取行号
int row = listWidget->currentRow();
if (row >= 0) {
    qDebug() << "当前行号:" << row;
}
```

selectedItems() 返回所有被选中的条目列表（QList<QListWidgetItem *>）。在 SingleSelection 模式下这个列表最多有一个元素，和 currentItem() 返回的是同一个条目。在 ExtendedSelection 或 MultiSelection 模式下，这个列表可能包含多个条目。selectedItems() 是处理多选场景的核心方法。

```cpp
// 设置为多选模式
listWidget->setSelectionMode(
    QAbstractItemView::ExtendedSelection);

// 获取所有选中条目
const auto selected = listWidget->selectedItems();
for (const auto *item : selected) {
    qDebug() << "选中:" << item->text()
             << "行号:" << item->row();
}
```

有一个容易忽略的问题：当列表为空时，currentItem() 返回 nullptr，currentRow() 返回 -1。所以在使用返回值之前一定要做判空检查，否则对 nullptr 调用 text() 直接崩溃。

还有一个相关的信号是 currentItemChanged(QListWidgetItem *current, QListWidgetItem*previous)，它在当前条目变化时发射，参数分别是新的当前条目和之前的当前条目。这个信号在实现"选中条目变化时更新右侧详情面板"这种联动逻辑时非常有用。两个参数都可能为 nullptr——current 为 nullptr 表示没有条目被选中（比如列表被清空），previous 为 nullptr 表示之前没有选中任何条目。

### 3.3 QListWidgetItem 图标 / 复选框 / 自定义数据

QListWidgetItem 不只是一个文本容器——它支持图标、复选框和任意自定义数据，这让 QListWidget 的表现力远超纯文本列表。

setIcon(QIcon) 给条目设置一个图标，图标显示在文本左侧。图标来源可以是资源文件中的图标、系统主题图标（QIcon::fromTheme）、或者程序生成的 QPixmap。图标大小可以通过 QListWidget 的 setIconSize(QSize) 统一控制，默认是 16x16 像素。如果你设了 setIconSize(QSize(32, 32))，所有条目的图标都会被缩放到 32x32。

```cpp
auto *item = new QListWidgetItem("文档");
item->setIcon(QIcon::fromTheme("text-x-generic"));
listWidget->addItem(item);

// 统一设置图标大小
listWidget->setIconSize(QSize(24, 24));
```

setCheckState(Qt::CheckState) 给条目添加一个复选框。三个可选值是 Qt::Unchecked（未选中）、Qt::PartiallyChecked（半选中）和 Qt::Checked（选中）。复选框显示在图标左侧——如果同时有图标和复选框，从左到右的排列是：复选框、图标、文本。默认情况下条目没有复选框（setFlags 中不包含 Qt::ItemIsUserCheckable），只有当你调用了 setCheckState 之后复选框才会出现。

```cpp
auto *taskItem = new QListWidgetItem("完成教程写作");
taskItem->setCheckState(Qt::Unchecked);
listWidget->addItem(taskItem);

// 另一个已完成的任务
auto *doneItem = new QListWidgetItem("安装 Qt 环境");
doneItem->setCheckState(Qt::Checked);
listWidget->addItem(doneItem);
```

setData(int role, QVariant) 是 QListWidgetItem 最灵活的能力——它允许你往条目中存储任意类型的自定义数据。Qt 定义了一些标准的 Item Data Role，比如 Qt::DisplayRole（显示文本）、Qt::DecorationRole（图标）、Qt::CheckStateRole（复选框状态）等。但你可以用 Qt::UserRole（值为 256）及以上的值来存储自己的数据。

```cpp
auto *item = new QListWidgetItem("Alice");

// 存储自定义数据：用户 ID 和邮箱
item->setData(Qt::UserRole, 1001);                  // 用户 ID
item->setData(Qt::UserRole + 1, "alice@example.com"); // 邮箱
item->setData(Qt::UserRole + 2, 28);                 // 年龄

listWidget->addItem(item);

// 读取自定义数据
int userId = item->data(Qt::UserRole).toInt();
QString email = item->data(Qt::UserRole + 1).toString();
int age = item->data(Qt::UserRole + 2).toInt();
```

data() 返回 QVariant，你需要用 toInt()、toString()、toBool() 等方法提取具体类型的值。QVariant 支持所有 Qt 常用类型，甚至可以存储自定义的 QVariant-registered 类型（通过 Q_DECLARE_METATYPE + qRegisterMetaType）。自定义数据不会显示在界面上——它们纯粹是给程序逻辑用的。最常见的用法是在条目中存储数据库记录的 ID，用户点击条目时取出 ID 去查库。

还有一个有用的方法是 setFlags(Qt::ItemFlags)，它控制条目的交互行为。默认 flags 包含 Qt::ItemIsSelectable | Qt::ItemIsEnabled | Qt::ItemIsDragEnabled。如果你想让某个条目不可选中但仍然可见，去掉 ItemIsSelectable；如果你想让某个条目变灰显示（禁用状态），去掉 ItemIsEnabled；如果你想启用编辑，加上 ItemIsEditable——双击条目就能原地编辑文本。

```cpp
// 设置条目为不可选中但可见（类似分组标题）
auto *header = new QListWidgetItem("-- 水果 --");
header->setFlags(header->flags() & ~Qt::ItemIsSelectable);

// 设置条目可编辑
auto *editable = new QListWidgetitem("双击编辑我");
editable->setFlags(editable->flags() | Qt::ItemIsEditable);
```

### 3.4 itemDoubleClicked / itemChanged 信号

QListWidget 有大量信号，但日常开发中最常用的两个是 itemDoubleClicked 和 itemChanged。

itemDoubleClicked(QListWidgetItem *item) 在用户双击一个条目时发射。参数是被双击的条目指针。这个信号的典型应用场景是"双击打开"——双击文件列表中的文件来打开，双击联系人列表中的联系人来查看详情，双击歌曲列表中的歌曲来播放。它和 currentItemChanged 不一样——currentItemChanged 只要选中变了就触发，而 itemDoubleClicked 专门响应双击操作。

```cpp
connect(listWidget, &QListWidget::itemDoubleClicked,
        [](QListWidgetItem *item) {
    if (item) {
        qDebug() << "双击了:" << item->text();
        // 实际应用中这里执行"打开"操作
    }
});
```

itemChanged(QListWidgetItem *item) 在条目的数据发生变化时发射。触发它的操作包括：程序调用 item->setText()、item->setIcon()、item->setCheckState() 等方法改变了条目数据；用户双击编辑了条目文本（前提是 flags 包含 ItemIsEditable）；用户点击了条目的复选框切换了勾选状态。这个信号的参数是发生变化的条目指针。

这里有一个很常见的坑：如果你在 itemChanged 的槽函数中又修改了同一个 item 的属性（比如根据复选框状态改变条目的文本颜色），就会再次触发 itemChanged，导致无限递归。解决方案是在槽函数中临时 blockSignals。

```cpp
connect(listWidget, &QListWidget::itemChanged,
        [listWidget](QListWidgetItem *item) {
    if (!item) return;

    // 临时阻塞信号，避免递归
    listWidget->blockSignals(true);

    if (item->checkState() == Qt::Checked) {
        // 已完成的任务用灰色显示并加删除线
        QFont font = item->font();
        font.setStrikeOut(true);
        item->setFont(font);
        item->setForeground(QColor("#999"));
    } else {
        QFont font = item->font();
        font.setStrikeOut(false);
        item->setFont(font);
        item->setForeground(QColor("#333"));
    }

    listWidget->blockSignals(false);
});
```

blockSignals(true) 会阻止对象发射任何信号，blockSignals(false) 恢复。在这个场景下，我们在修改条目属性之前先 blockSignals(true)，修改完之后再 blockSignals(false)，这样修改操作就不会再次触发 itemChanged 信号了。

除了这两个信号，QListWidget 还有 itemClicked（单击）、itemPressed（鼠标按下）、itemEntered（鼠标进入条目区域，需要开启 MouseTracking）等信号，但使用频率远低于 itemDoubleClicked 和 itemChanged。currentRowChanged(int currentRow) 也很常用——它只传行号，比 currentItemChanged 更轻量，适合只需要知道行号的场景。

## 4. 踩坑预防

第一个坑是 addItem 接管了 QListWidgetItem 的所有权后不要手动 delete。如果你确实需要在运行时移除某个条目，用 takeItem(row) 先把它从列表中取出，拿到指针后再 delete。直接 delete 一个还在列表中的 item 会导致 QListWidget 内部的 model 持有悬空指针，后续访问可能崩溃。

第二个坑是 itemChanged 信号的递归触发。如上面提到的，在 itemChanged 槽函数中修改同一个 item 的属性会再次触发 itemChanged。这个坑非常隐蔽，因为程序不会崩溃也不会报错——只是无限递归调用直到栈溢出。养成习惯：在 itemChanged 槽函数中如果需要修改 item 属性，一律用 blockSignals 保护。

第三个坑是 selectedItems() 和 currentItem() 在 NoSelection 模式下永远返回空。如果你发现怎么点都拿不到选中条目，检查一下 selectionMode 是否被意外设成了 NoSelection。

第四个坑是 setIconSize 只影响显示大小不影响源图像。如果你给一个条目设了一个 256x256 的大图标，然后把 QListWidget 的 iconSize 设为 16x16，QListWidget 会把图标缩放到 16x16 来显示。但源图像的 256x256 像素数据仍然保存在内存中。如果你的列表有几百个条目，每个条目都有一个很大的图标，内存占用会非常可观。建议在添加图标之前就把图片缩放到合适的尺寸。

第五个坑是 QListWidget 的 sortItems() 方法在排序后会改变所有条目的行号。如果你在代码中通过行号来引用条目（比如存了一个 int 变量记住"当前选中的是第 3 行"），排序后这个行号就失效了。更好的做法是通过 item 的指针或者 data(Qt::UserRole) 中的 ID 来标识条目，而不是依赖行号。

## 5. 练习项目

我们来做一个综合练习：创建一个"待办任务管理器"窗口。中央是一个 QListWidget，显示任务列表。每个任务条目有复选框（表示完成状态）、任务名称和一个自定义数据（存储优先级 1-3）。窗口上方有一行输入框和"添加任务"按钮，点击后把输入框中的文字作为新任务追加到列表末尾，默认未选中、优先级为普通。右键点击条目弹出上下文菜单，包含"设为高优先级"（条目文字变红）、"设为普通优先级"（恢复正常色）、"删除"三个操作。双击条目弹出一个 QInputDialog 让用户修改任务名称。勾选/取消勾选复选框时，已完成的任务显示灰色文字加删除线，未完成的恢复正常样式（用 itemChanged 信号 + blockSignals 实现）。窗口底部有一个 QLabel 实时显示当前任务总数和已完成数量（用 itemChanged 信号驱动更新）。

## 6. 官方文档参考链接

[Qt 文档 -- QListWidget](https://doc.qt.io/qt-6/qlistwidget.html) -- 便捷列表控件

[Qt 文档 -- QListWidgetItem](https://doc.qt.io/qt-6/qlistwidgetitem.html) -- 列表条目

[Qt 文档 -- QAbstractItemView::SelectionMode](https://doc.qt.io/qt-6/qabstractitemview.html#SelectionMode-enum) -- 选中模式枚举

[Qt 文档 -- Qt::ItemDataRole](https://doc.qt.io/qt-6/qt.html#ItemDataRole-enum) -- 数据角色枚举（UserRole 在此）

---

到这里，QListWidget 的核心用法就全部讲完了。addItem 和 addItems 让你快速填充列表数据，currentItem 和 selectedItems 让你精确获取用户选中了什么，QListWidgetItem 的图标、复选框和 setData(Qt::UserRole, ...) 让每个条目都能承载远超纯文本的信息量，itemDoubleClicked 和 itemChanged 信号则覆盖了最常见的交互需求。当你的列表需求不涉及复杂的自定义 Model 逻辑时，QListWidget 就是效率最高的选择。

## 进阶：QListWidget 进阶


[3.45 QFrame 进阶](../../legacy/advanced/03-qtwidgets/45-qframe-advanced) 结尾把话递了过来：列表部件怎么把条目管起来，本篇接着看。入门篇您用 QListWidget 列过字符串、配过图标，currentRow 一改界面跟着动。进阶篇咱们把它的底翻开：条目存在哪，currentRow 那串信号谁发的，setItemWidget 之后行高为什么老出事，拖放重排时模型里发生了什么。源稿把笔墨压在演示代码上，机制层几乎没碰，本篇按源码重排，改准的地方随文给行号。

本篇引用以 qlistwidget.cpp 与 qlistwidget.h 为主，咱们把私有模型补到 qlistwidget_p.h，拖放与布局补 qlistview.cpp 与 qabstractitemview.cpp，MIME 格式名补 qabstractitemmodel.cpp。配套示例的完整玩法放在结语，正文引用文件名加行号。

### 构造时就定下的事：QListView 挂一个私有 QListModel

咱们从构造读起。QListWidget 的构造只有一行正事，基类 QListView 加一个 setup()，出处 qlistwidget.cpp 第 1354-1359 行。setup 头一件事是 new 一个 QListModel 挂上去，出处第 1069-1073 行。QListModel 不在公开头文件里，声明藏在 qlistwidget_p.h 第 44 行，内部只有一个 QList<QListWidgetItem*> 容器装行指针（第 102 行）。QListWidget 带的是自家的轻量模型，没借 QStandardItemModel 的光，setModel 里那句断言也把换模型的路堵上了，出处 qlistwidget.cpp 第 1884-1886 行。所有权也顺带交代，QListWidget 析构时连条目一起收，文档写在第 1362 行。

条目的数据也存在条目自己身上。私有结构 values 是一个 QList<QWidgetItemData>，每项是角色加值的一对（qlistwidget_p.h 第 139 行）。咱们跟着 setData 看它怎么存，它顺着容器找角色，找到改值，没找到追加，EditRole 顺手折算成 DisplayRole，出处 qlistwidget.cpp 第 656-679 行，改完通知模型发 dataChanged。模型的 data 干脆把活儿整个转回给条目（第 178-183 行）。三个构造函数给条目的默认 flags 一致，Selectable、UserCheckable、Enabled、DragEnabled（第 550-557、577-581、612-615 行），里头没有 Editable，双击默认改不动文字。拿列表指针构造的条目，还会顺手把自己追加到模型末尾，出处第 556-557 行。

### currentRow 那组信号，是选择模型替您转发的

setup 还接了一批视图信号，pressed 与 clicked 经它转手，发出时就成了 itemPressed、itemClicked，doubleClicked 和 activated 同理，出处 qlistwidget.cpp 第 1074-1087 行。currentRow 这边走得更绕。QListWidget::setSelectionModel 里接了两条线（第 1375-1392 行）：选择模型的 currentChanged 转给私有类的 emitCurrentItemChanged，selectionChanged 走短线，直接发 itemSelectionChanged。emitCurrentItemChanged 依次发三个信号，currentItemChanged 打头，currentTextChanged 居中，currentRowChanged 收尾，出处第 1138-1155 行。入门篇您连的 currentRowChanged(int)，就是打这儿发出来的。

顺着这路信号还有两个顺手的东西。currentRow 是带 NOTIFY 的属性，您 setCurrentRow(2) 换行，读 currentRow() 问行，都走它，出处 qlistwidget.h 第 167 行。想让某行滚进视野，scrollToItem(item) 默认给 EnsureVisible（第 229 行），不用自己去算滚动条。

这里有个连锁要留神。您在 currentItemChanged 的槽里再改一次模型，后两个信号读到的是改过之后的状态，源码注释专门拿持久索引防了这一手（第 1146-1152 行）。selectedItems 走的也是选择模型，selectedIndexes() 拿到行号，再回模型取条目（第 1709-1721 行）。一次能回来几个由 selectionMode 决定，QListView 构造里默认给了 SingleSelection，出处 qlistview.cpp 第 144-152 行，您换成 ExtendedSelection，selectedItems 才可能一次回一串。ListMode 还有个默认藏着的：橡皮筋选框不显示，私有构造里 showElasticBand 是 false（第 1759-1772 行），您想看到那根框，就调 setSelectionRectVisible(true)，出处第 1692-1710 行。

### setItemWidget：行高跟条目的 sizeHint 走，widget 只是铺上去

setItemWidget 本体三行，转手给基类的 setIndexWidget，出处 qlistwidget.cpp 第 1698-1703 行。setIndexWidget 值得咱们停下来读一遍，出处 qabstractitemview.cpp，第 3325-3353 行。

```cpp
// setIndexWidget 的核心动作（qabstractitemview.cpp 第 3338-3351 行，摘录）
if (widget) {
    widget->setParent(viewport());
    d->persistent.insert(widget);
    d->addEditor(index, widget, true);
    widget->installEventFilter(this);
    widget->show();
    dataChanged(index, index); // update the geometry
    if (!d->delayedPendingLayout) {
        widget->setGeometry(visualRect(index));
        d->doDelayedItemsLayout();  // relayout due to updated geometry
    }
}
```

widget 被过继给 viewport，注册成该索引的静态 editor，再按条目当前的 visualRect 摆好几何。您注意到没有，它全程没碰条目的 sizeHint。行高从哪来？QListView 布局时问委托要 sizeHint，委托回模型查 SizeHintRole，QListModel 又转给条目（qlistwidget.cpp 第 178-183 行）。所以您挂了一张 60 像素高的卡片，条目自己的 hint 还是默认值，卡片就被压进一行矮格子里，下半截裁掉。解法是挂之前给条目 setSizeHint(card->sizeHint())，示例正是这个次序（widget.cpp 第 107-113 行）。撤除有现成的 removeItemWidget，本质是拿空指针再设一遍（qlistwidget.h 第 264 行）。

widget 的身份也容易误会，别当它是 item 的子对象，setParent 给的是 viewport。行删掉时它确实跟着没，依据是视图的 rowsAboutToBeRemoved 槽，它会遍历 editor 哈希，把删除区间里的静态 editor 顺手释放，出处 qabstractitemview.cpp 第 3547-3570 行。量级的事顺便说清：每挂一个 widget 就多一棵真控件树，滚动经过的每一项都要显示隐藏，条目数上了几百，咱们该换 QStyledItemDelegate 重写 paint，委托只画不建控件。文档对 setItemWidget 的告诫同向，只放静态内容，动态内容用 QListView 配委托（qlistwidget.cpp 第 1688-1693 行）。

交互也跟着换主。挂上去的控件树自己消化鼠标事件，视图看不见那些按压，您点卡片上的按钮，列表既不选中那一行，也不发 itemClicked，选区要靠条目自己露出来的区域去点。事件过滤器装在 widget 一层（qabstractitemview.cpp 第 3342 行），拦的是焦点切换这类编辑器事务，不管选区。示例的 X 按钮正吃了这个特性，点按钮直接删行，那一行不会因此被选中（widget.cpp 第 36、43-55 行）。

### InternalMove 重排：moveRow 发 rowsMoved，还有一条后备路径

setDragDropMode(InternalMove) 一行把拖出和接收同时打开，实现是 setDragEnabled(true)，紧接 setAcceptDrops(true)，出处 qabstractitemview.cpp 第 1528-1534 行。源稿说成默认如此，笔者对着源码核过，改准为这一次调用的效果。

松手后的事在 QListView::dropEvent，出处 qlistview.cpp 第 883-948 行。事件源是自己且是移动时，它把选中项按行号排好，逐个调 model()->moveRow，QListModel::moveRows 里走 beginMoveRows，挪容器，收尾发布，出处 qlistwidget.cpp 第 261-292 行，模型发出的就是 rowsMoved。您在外部另维护一份 QVector，连模型的 rowsMoved 信号最省事，槽里按 count() 重读一遍就是新顺序。

咱们把 moveRow 的调度摘出来看（qlistview.cpp 第 914-927 行）。

```cpp
// QListView::dropEvent 的搬移调度（qlistview.cpp 第 914-927 行，摘录）
for (const QPersistentModelIndex &pIndex : std::as_const(persIndexes)) {
    // only generate a move when not same row or behind itself
    if (r != pIndex.row() && r != pIndex.row() + 1) {
        // try to move (preserves selection)
        const bool moved = model()->moveRow(QModelIndex(), pIndex.row(), QModelIndex(), r);
        if (!moved)
            continue; // maybe it'll work for other rows
        dataMoved = true; // success
    } else {
        // move onto itself is blocked, don't delete anything
        dataMoved = true;
    }
    r = pIndex.row() + 1;   // Dropped items are inserted contiguously and in the right order.
}
```

摘录里有两层保护值得认。落到自己身上或紧挨着自己后面的位置不发搬移，源码注释把它标成 blocked，也不删任何东西。搬移用的 moveRow 保选区，注释那句 preserves selection，就是您不用替选区操心的理由。

落点压在选中条目身上时走不到 moveRow，退回 QAbstractItemView::dropEvent 的老路（第 940-946 行），模型按 MIME 数据插入新行，源行由启动拖动那头的 clearOrRemove 收掉，出处 qabstractitemview.cpp 第 3896 行，这时您收到的是 rowsInserted 加 rowsRemoved。外部副本要么两种信号都接，要么干脆不存副本、用时现读，笔者更倾向后者。

另有一路您也容易认错：movement 的 Free 与 Snap 管的是 IconMode 的自由摆放，图标视图里拖着走只挪视觉位置、发 indexesMoved，行序不动（qlistview.cpp 第 2936-2960 行）。ListMode 下 movement 默认 Static，布局仍是纵向流，切 Free 或 Snap 看不出差异。setMovement 还有个副作用，值给到非 Static，dragEnabled 会跟着打开，viewport 的 acceptDrops 也是，出处第 193-204 行。

### MIME 三件套：默认私有格式，进出都能改

mimeTypes 默认返回 Qt 的私有格式，全名以 application/ 打头，后跟 x-qabstractitemmodeldatalist，出处 qlistwidget.cpp 第 1770-1772 行，格式名登记在 qabstractitemmodel.cpp，第 2120 行。这个格式 Qt 家里互相认，文件管理器不认。想让条目拖出去变成文件，子类化 QListWidget 重写受保护的虚函数 mimeData，把选中项的路径装进 QUrl 列表（声明在 qlistwidget.h 第 249 行，默认实现在 qlistwidget.cpp 第 1785-1801 行）。反过来接收外部文件，您重写 dropMimeData 处理 hasUrls，声明在 qlistwidget.h 第 251 行，默认实现出处第 1812-1823 行。

支持的动作默认就带移动。supportedDropActions 的默认也在这儿定，基类给 CopyAction，QListWidget 再或上 MoveAction，出处 qlistwidget.cpp 第 1837-1841 行。基类的默认在 qabstractitemmodel.cpp，第 2252-2255 行。您只想给复制，就重写 supportedDropActions，让它只返回 Qt::CopyAction。QListWidget::dropEvent 只是转手 QListView::dropEvent（第 1827-1831 行），想拦拖放别在这一层做。

### sortItems 与大列表的布局开关

sortItems 默认升序（qlistwidget.h 第 202 行的默认参数），实现存下您给的顺序再调模型的 sort（qlistwidget.cpp 第 1588-1593 行）。QListModel::sort 把指针和原始行号配成对，交给 std::stable_sort（第 295-320 行），相等的条目保持原序，排序经 layoutAboutToBeChanged 与 layoutChanged 一对信号发布，没有删行插行。比较器是 operator<，拿 DisplayRole 走 variantLessThan（第 698-702 行），也就是按显示文本比。sortingEnabled 默认 false，您把它开成 true 之后，插入即自动排序。

布局开关都在 QListView 身上。uniformItemSizes 默认 false，条目等高时开成 true，布局直接复用第一项的缓存尺寸，跳过逐项算 sizeHint（qlistview.cpp 第 2484、2750 行）。layoutMode 默认 SinglePass 一次布完，您改成 Batched 后按 batchSize 分批布局，批间回事件循环，可见条目早早能交互，batchSize 默认给 100，出处第 303-312、352-372 行。批量 addItem 前后用 setUpdatesEnabled 包一层是通用手段，省的是逐次重绘。这几个开关救的是布局与绘制，救不了内存，几万条往上就得 QListView 配自定义模型了。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为在 6.9.1 源码核对。QListWidget 属 QtWidgets，链接 Qt6::Widgets 即可，拖放另涉 QtGui 的 QMimeData 与 QDrag。

[Qt 文档 · QListWidget](https://doc.qt.io/qt-6/qlistwidget.html) -- setItemWidget 与 currentRowChanged 的定义处

[Qt 文档 · QListWidgetItem](https://doc.qt.io/qt-6/qlistwidgetitem.html) -- 条目的 flags 与 sizeHint 所属

[Qt 文档 · QListView](https://doc.qt.io/qt-6/qlistview.html) -- uniformItemSizes、batchSize 与 selectionRectVisible

[Qt 文档 · QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html) -- DragDropMode 枚举与 setIndexWidget

[Qt 文档 · QMimeData](https://doc.qt.io/qt-6/qmimedata.html) -- setUrls 与 hasUrls，外部拖放的数据载体

---

私有模型、信号转发、行高归属，加上 moveRow 与 MIME，还有布局开关，都对上了号。QListWidget 把模型藏起来换省心，代价是模型一层您碰不着，条目一多，内存头一个顶不住。把这层壳翻到底正是下一篇的事，[3.47 QListView 进阶](47-qlistview)，咱们接着看。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/46-qlistwidget-advanced/，可执行文件 46-qlistwidget-advanced）。窗口一张列表五张卡片，构造里那几行配置值得您回头对照正文，InternalMove 开重排，单选加 40 像素网格，出处 widget.cpp 第 71-77 行。addCard 三步走，建条目、设 sizeHint(QSize(0, 40))、再挂 CardWidget（第 104-114 行），行高的归属就这么演给您看。卡片右上的 “X” 按钮靠 itemWidget 反查自己属于哪一行（第 43-55 行），行一删，widget 会被视图一并回收，依据就是 rowsAboutToBeRemoved 那个槽。底部标签连着 currentRowChanged，行一变就报数（第 89-90、131-145 行）。顶部按钮在 Free 与 Snap 之间切 movement（第 116-129 行），不过示例是 ListMode，切换看不出差异，自由摆放要 IconMode 才登场。

完成标准照旧。QListWidget 的模型是哪个类、声明在哪个头文件，您说得出。currentRowChanged 从哪条内部信号转来，您数得出。挂了 itemWidget 的行高度由谁定，您答得上。内部重排在模型里发哪个信号，后备路径发哪两个，您对得出。
