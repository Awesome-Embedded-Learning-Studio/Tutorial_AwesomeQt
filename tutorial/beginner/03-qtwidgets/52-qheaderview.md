---
title: "QHeaderView：表头控件"
description: "前面几篇我们在用 QTableWidget、QTableView、QTreeView 的时候已经频繁接触到了 QHeaderView——horizontalHeader() 和 verticalHeader() 返回的就是它。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QHeaderView：表头控件


## 1. 前言 / 表头远不止一行文字

前面几篇我们在用 QTableWidget、QTableView、QTreeView 的时候已经频繁接触到了 QHeaderView——horizontalHeader() 和 verticalHeader() 返回的就是它。但我们之前只是把它当作一个"设置列宽策略"和"隐藏行号"的工具来用，并没有真正深入它本身的能力。实际上 QHeaderView 是 Qt Model/View 架构中一个非常独立的控件，它负责在 QTableView 的顶部和左侧、QTreeView 的顶部渲染那一排表头，同时承载了列宽调整、列排序指示、列显示/隐藏、甚至自定义绘制等一系列功能。如果你在做数据密集型的界面——比如报表系统、数据分析面板、配置管理器——对表头的精细控制几乎是刚需。

QHeaderView 的设计哲学和 Qt 的其他 View 类一脉相承：它不持有数据，而是通过 Model 的 headerData 方法来获取每个表头分区的文本、图标、对齐方式等信息。这使得它天生就支持动态更新——当 Model 的 headerData 发生变化时，QHeaderView 会自动刷新显示。它也天生支持和 QSortFilterProxyModel 配合——排序状态的变化会自动反映在表头的排序指示器上。

今天的内容从四个方面展开。先看 setSectionResizeMode 的四种列宽策略以及它们的组合使用方式，然后研究 setSortIndicator 和排序指示器，接着用 hideSection 和 showSection 控制列的显示与隐藏，最后通过继承 QHeaderView 并重写 paintSection 实现自定义表头绘制。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QHeaderView 在 QtWidgets 模块中，链接 Qt6::Widgets 即可。示例代码涉及 QHeaderView、QTableView、QStandardItemModel、QPainter、QStyleOptionHeader、QPushButton、QLabel、QComboBox、QVBoxLayout 和 QHBoxLayout。

## 3. 核心概念讲解

### 3.1 setSectionResizeMode 四种列宽策略

setSectionResizeMode 是 QHeaderView 最核心的方法之一，它决定了每个表头分区（section）的宽度调整策略。理解这四种模式的区别和组合使用方式，是做好表格布局的基础。

Interactive 是默认模式。在这种模式下，用户可以通过鼠标拖拽表头分区之间的分隔线来手动调整列宽，程序也可以通过 resizeSection(logicalIndex, size) 在代码中设置列宽。列宽不会根据内容自动变化——一旦用户或者代码设定了一个值，它就保持不变，直到下一次被手动改变。这种模式给用户最大的自由度，适合大部分通用场景。

Fixed 模式把列宽锁定为一个固定值。你需要先通过 resizeSection 或者 setSectionResizeMode 之后调用 resizeSection 来设定宽度，之后用户不能拖拽调整，内容超出的部分会被截断。这种模式适合宽度已经确定的列——比如状态列（固定 80 像素）、操作按钮列（固定 100 像素）。它在 UI 布局中的角色类似于 HTML 的 `width: 120px; min-width: 120px; max-width: 120px;`。

```cpp
auto *header = tableView->horizontalHeader();

// 第一列固定 100 像素，不可拖拽
header->setSectionResizeMode(0, QHeaderView::Fixed);
header->resizeSection(0, 100);
```

ResizeToContents 模式根据列中所有条目的内容宽度自动计算列宽——它遍历 Model 中该列的所有数据项，计算每个数据项的文本宽度（考虑 delegate 的 sizeHint），取最大值作为列宽。同时它也会考虑表头文本自身的宽度——取"内容最大宽度"和"表头文本宽度"中的较大者。这种模式适合数据长度变化不大、但你想让每列恰好容纳内容的场景——比如 ID 列、状态列。

```cpp
// 第二列根据内容自适应
header->setSectionResizeMode(1, QHeaderView::ResizeToContents);
```

Stretch 模式让列自动拉伸以占满 QHeaderView 的可用空间。如果有多个列被设为 Stretch，它们会平分剩余空间。这种模式适合"弹性布局"——让表格的宽度被充分利用，不会在右侧留出一块空白。最常见的做法是让一个描述性的长文本列设为 Stretch，其他列用 Fixed 或者 ResizeToContents 保持紧凑。

```cpp
// 最后一列拉伸占满剩余空间
header->setSectionResizeMode(3, QHeaderView::Stretch);
```

在实际项目中，混合使用多种策略是最常见的做法。下面这个组合在员工管理表格中非常典型：编号列和状态列用 ResizeToContents 保持紧凑，部门列用 Fixed 固定宽度防止太宽，描述列用 Stretch 弹性填充剩余空间。这样无论窗口怎么缩放，布局都始终合理。

```cpp
header->setSectionResizeMode(0, QHeaderView::ResizeToContents);  // 编号
header->setSectionResizeMode(1, QHeaderView::ResizeToContents);  // 姓名
header->setSectionResizeMode(2, QHeaderView::Fixed);             // 部门
header->resizeSection(2, 120);
header->setSectionResizeMode(3, QHeaderView::ResizeToContents);  // 职位
header->setSectionResizeMode(4, QHeaderView::ResizeToContents);  // 工龄
header->setSectionResizeMode(5, QHeaderView::Stretch);           // 备注
```

setSectionResizeMode 有两个重载。单参数版本 setSectionResizeMode(ResizeMode mode) 把所有列设为同一种模式。双参数版本 setSectionResizeMode(int logicalIndex, ResizeMode mode) 只影响指定列。如果你先调用单参数版本设了一个全局默认，再对某些列单独调用双参数版本覆盖，后面的调用会覆盖前面的设置——顺序很重要。

还有一个容易忽略的辅助方法 setStretchLastSection(bool)。当它设为 true 时，最后一列自动拉伸占满剩余空间——效果等同于对最后一列单独设 Stretch。这是一个快捷方式，在你不确定最后一列的索引时用起来很方便。

```cpp
// 快捷方式：让最后一列自动拉伸
header->setStretchLastSection(true);
```

setMinimumSectionSize(int size) 和 setMaximumSectionSize(int size) 设置所有列的最小和最大宽度约束。即使列的模式是 Stretch 或者用户手动拖拽，列宽也不会小于最小值或者大于最大值。这在防止某些列被挤压到不可读，或者被拉伸到离谱的宽度时非常有用。

```cpp
header->setMinimumSectionSize(50);   // 最窄 50px，保证能看见
header->setDefaultSectionSize(120);  // 默认宽度 120px
```

### 3.2 setSortIndicator 排序指示

当 QTableView 或者 QTreeView 配合 QSortFilterProxyModel 使用排序功能时，表头上会显示一个排序指示器——一个小箭头，告诉用户当前按哪一列排序、是升序还是降序。这个指示器由 QHeaderView 自动管理，你通常不需要手动控制它。但在某些场景下——比如你需要编程触发排序、或者需要自定义排序指示器的行为——就需要了解 setSortIndicator 的用法。

setSortIndicator(int logicalIndex, Qt::SortOrder order) 手动设置排序指示器。logicalIndex 是排序列的逻辑索引（注意是逻辑索引，不是视觉位置），order 是 Qt::AscendingOrder（升序）或者 Qt::DescendingOrder（降序）。调用这个方法后，QHeaderView 会在对应列的表头右侧画一个方向箭头，同时发射 sortIndicatorChanged(int logicalIndex, Qt::SortOrder order) 信号。

```cpp
auto *header = tableView->horizontalHeader();

// 手动设置排序指示器：按第三列升序
header->setSortIndicator(2, Qt::AscendingOrder);
header->setSortIndicatorShown(true);
```

sortIndicatorChanged 信号是连接排序逻辑的关键。如果你使用 QSortFilterProxyModel，通常的做法是把这个信号连接到 proxy model 的 sort 方法上。但实际上 QTableView 的 setSortingEnabled(true) 已经帮你做了这件事——它会自动连接信号并调用 proxy model 的 sort。只有在你不使用 setSortingEnabled 而是手动管理排序时，才需要直接操作 setSortIndicator。

```cpp
// 常规做法：一行代码开启排序，表头自动处理指示器
tableView->setSortingEnabled(true);

// 等价的手动做法
connect(header, &QHeaderView::sortIndicatorChanged,
        [proxyModel](int column, Qt::SortOrder order) {
    proxyModel->sort(column, order);
});
```

setSortIndicatorShown(bool) 控制排序指示器是否可见。默认是 true。如果你不想在表头上显示排序箭头（但仍然保持排序功能），可以把它设为 false。某些 UI 设计风格中，排序状态可能通过其他方式传达给用户（比如在状态栏显示"按 X 列升序排列"），此时隐藏表头上的排序指示器会更清爽。

sortIndicatorSection() 返回当前排序指示器所在的列索引，sortIndicatorOrder() 返回当前的排序方向。这两个方法在保存/恢复表格的排序状态时很有用——你可以把它们记录到 QSettings 中，下次打开程序时恢复。

```cpp
// 保存排序状态
int sortCol = header->sortIndicatorSection();
Qt::SortOrder sortOrder = header->sortIndicatorOrder();

// 恢复排序状态
header->setSortIndicator(sortCol, sortOrder);
```

有一个细节需要注意：setSortIndicator 并不会实际触发 Model 的排序——它只是在视觉上更新了表头的箭头。真正的排序操作需要你自己在 sortIndicatorChanged 的槽函数中调用 Model 的 sort 方法，或者用 setSortingEnabled(true) 让 Qt 自动帮你连接。如果你只调了 setSortIndicator 而没有排序逻辑，箭头会变但数据不会重排——这是一个常见的困惑点。

### 3.3 hideSection / showSection 列的显示与隐藏

QHeaderView 提供了 hideSection(int logicalIndex) 和 showSection(int logicalIndex) 来控制单个表头分区的显示与隐藏。当一个列被隐藏后，它在 QTableView 中完全不可见——列数据仍然存在于 Model 中，只是 View 不渲染它。隐藏列不会影响 Model 的列索引——Model 中的第 3 列永远 是第 3 列，不管第 1 列是否被隐藏。

```cpp
auto *header = tableView->horizontalHeader();

// 隐藏第二列（索引 1）
header->hideSection(1);

// 之后如果需要显示
header->showSection(1);
```

isSectionHidden(int logicalIndex) 返回指定列是否被隐藏。这在你需要遍历所有可见列做某些操作时很有用——先检查 isSectionHidden，跳过被隐藏的列。

```cpp
// 遍历所有可见列
for (int col = 0; col < model->columnCount(); ++col) {
    if (!header->isSectionHidden(col)) {
        // 处理可见列
    }
}
```

sectionsHidden() 返回是否有任何列被隐藏。这是一个快速检查——如果你从来没有隐藏过任何列，这个方法返回 false。

这里有一个非常重要的概念区分：逻辑索引（logical index）和视觉索引（visual index）。逻辑索引是 Model 中列的固定编号——Model 的第 0 列永远是第 0 列。视觉索引是列在 QHeaderView 中从左到右的实际显示位置。当用户通过拖拽表头来重新排列列的顺序时，逻辑索引不会变，但视觉索引会变。当一个列被隐藏时，它的逻辑索引仍然存在，但它没有视觉索引（因为它不可见）。

```cpp
// 逻辑索引 <-> 视觉索引 转换
int visualPos = header->visualIndex(2);  // 第 2 列在视觉上的位置
int logicalIdx = header->logicalIndex(1);  // 视觉上第 1 个位置的逻辑列号
```

logicalIndex(int visualIndex) 把视觉位置转换成逻辑索引，visualIndex(int logicalIndex) 做反向转换。这两个方法在处理用户拖拽重排列顺序后、需要知道"用户看到的第一列对应 Model 中的哪一列"时非常关键。

sectionsMovable() 控制用户是否可以拖拽表头来重新排列列的顺序。默认是 false。如果你把它设为 true，用户可以拖拽表头分区来交换列的显示位置——这在数据分析类应用中是一个非常实用的交互方式，让用户自己决定哪些列放在最前面。

```cpp
header->setSectionsMovable(true);  // 允许拖拽重排列顺序
```

moveSection(int from, int to) 在代码中移动列的位置——from 是当前的视觉位置，to 是目标视觉位置。swapSections(int first, int second) 交换两个视觉位置的列。这些方法不会改变 Model 中的数据排列，只改变 View 中的显示顺序。

### 3.4 自定义表头绘制（继承 + paintSection）

当 QHeaderView 默认的渲染效果无法满足你的 UI 设计需求时，可以通过继承 QHeaderView 并重写 paintSection 来完全接管表头的绘制。常见的自定义绘制需求包括：在表头中画一个小的筛选图标、给表头加特殊的背景渐变、在排序箭头旁边画一个额外的状态指示器、或者完全改变表头的布局方式。

paintEvent 和 paintSection 是两个可以重写的绘制入口。paintSection(QPainter *painter, const QRect &rect, int logicalIndex) 负责绘制单个表头分区。QPainter 是绘图画布，QRect 是这个分区的矩形区域，logicalIndex 是这个分区对应的逻辑列号。你可以在 paintSection 中读取 Model 的 headerData 获取表头文本和其他属性，然后用 QPainter 自由绘制。

```cpp
class ColoredHeaderView : public QHeaderView
{
    Q_OBJECT

public:
    explicit ColoredHeaderView(Qt::Orientation orientation,
                                QWidget *parent = nullptr)
        : QHeaderView(orientation, parent)
    {
        // 启用鼠标悬停追踪
        setAttribute(Qt::WA_Hover);
    }

protected:
    void paintSection(QPainter *painter, const QRect &rect,
                      int logicalIndex) const override
    {
        if (!rect.isValid()) return;

        painter->save();

        // 自定义渐变背景
        QLinearGradient gradient(rect.topLeft(), rect.bottomLeft());
        gradient.setColorAt(0.0, QColor("#F8F9FA"));
        gradient.setColorAt(1.0, QColor("#E9ECEF"));
        painter->fillRect(rect, gradient);

        // 底部分隔线
        painter->setPen(QPen(QColor("#DEE2E6"), 1));
        painter->drawLine(rect.bottomLeft(), rect.bottomRight());

        // 右侧分隔线
        painter->drawLine(rect.topRight(), rect.bottomRight());

        // 获取表头文本
        QString text = model()->headerData(
            logicalIndex, orientation(), Qt::DisplayRole).toString();

        // 绘制文本
        painter->setPen(QColor("#212529"));
        painter->setFont(QFont("sans-serif", 10, QFont::Bold));
        painter->drawText(rect.adjusted(8, 0, -8, 0),
                          Qt::AlignVCenter | Qt::AlignLeft,
                          text);

        // 如果有排序指示器，画一个小箭头
        if (isSortIndicatorShown()
            && sortIndicatorSection() == logicalIndex) {
            drawSortIndicator(painter, rect);
        }

        painter->restore();
    }

private:
    /// @brief 绘制排序指示箭头
    void drawSortIndicator(QPainter *painter,
                           const QRect &rect) const
    {
        int arrowSize = 6;
        int x = rect.right() - 16;
        int y = rect.center().y();

        painter->setPen(Qt::NoPen);
        painter->setBrush(QColor("#495057"));

        QPolygon triangle;
        if (sortIndicatorOrder() == Qt::AscendingOrder) {
            triangle << QPoint(x, y + arrowSize)
                     << QPoint(x - arrowSize, y - arrowSize / 2)
                     << QPoint(x + arrowSize, y - arrowSize / 2);
        } else {
            triangle << QPoint(x, y - arrowSize)
                     << QPoint(x - arrowSize, y + arrowSize / 2)
                     << QPoint(x + arrowSize, y + arrowSize / 2);
        }
        painter->drawPolygon(triangle);
    }
};
```

上面这个自定义表头做了几件事情：用线性渐变替代了默认的纯色背景，画了自定义的分隔线样式，用指定的字体绘制了表头文本，还手动绘制了排序指示箭头。整体效果比默认的表头更精致。

这里有几个需要注意的点。首先，painter->save() 和 painter->restore() 是必须的——QHeaderView 在调用 paintSection 时传入的 painter 可能处于某种特定状态（裁剪区域、变换矩阵等），你不应该在 paintSection 结束时留下任何状态污染。其次，rect 参数已经考虑了排序指示器、复选框等附加元素的预留空间——你需要在这个矩形内完成所有绘制。最后，如果你需要处理鼠标事件（比如在表头上画一个筛选按钮，点击后弹出筛选菜单），还需要重写 mousePressEvent 和 mouseReleaseEvent。

将自定义的 QHeaderView 安装到 QTableView 上需要在创建 QTableView 之后手动替换——QTableView 默认创建的水平和垂直 QHeaderView 是内部对象，你需要 new 一个自定义的 QHeaderView 然后通过 setHorizontalHeader 设进去。

```cpp
auto *tableView = new QTableView;
auto *customHeader = new ColoredHeaderView(Qt::Horizontal, tableView);
tableView->setHorizontalHeader(customHeader);
```

setHorizontalHeader(QHeaderView *header) 会替换掉 QTableView 默认的水平表头。QTableView 会接管新 header 的所有权，并在析构时自动 delete 它。同理，setVerticalHeader(QHeaderView*header) 替换垂直表头。替换后，之前通过 horizontalHeader() 设置的属性（比如列宽策略、排序指示器）全部丢失——你需要在新 header 上重新设置。

## 4. 踩坑预防

第一个坑是 paintSection 中忘记调用 painter->save() 和 painter->restore()。QHeaderView 在绘制每个分区时复用同一个 QPainter 对象，如果你在 paintSection 中修改了 QPainter 的状态（画笔、画刷、字体、裁剪区域）而没有恢复，后续分区的绘制会被你的状态污染，导致显示异常。养成习惯：paintSection 的第一行 save，最后一行 restore，中间随意折腾。

第二个坑是 setSectionResizeMode 的单参数版本会覆盖所有列的模式。如果你先对某些列单独设了策略，然后不小心调了一次 setSectionResizeMode(QHeaderView::Interactive)，之前所有的单独设置都会被清掉。双参数版本是安全的——它只影响指定列。

第三个坑是拖拽重排列顺序后，QTableView 的 setColumnHidden 的行为可能和你预期的不一样。setColumnHidden 接受的是逻辑索引——不管用户怎么拖拽列的顺序，逻辑索引永远是 Model 中的列号。如果你用视觉位置去调用 setColumnHidden，隐藏的可能是错误的列。需要用 logicalIndex(visualPos) 做转换。

第四个坑是自定义 QHeaderView 时如果重写了 paintEvent 而不是 paintSection，你需要自己处理所有的表头绘制逻辑——包括每个分区的位置计算、分隔线绘制、排序指示器绘制等。除非你真的需要改变整个表头的布局方式，否则重写 paintSection 更安全也更简单。

第五个坑是 hideSection 之后 Model 的 columnCount 不会变。被隐藏的列仍然存在于 Model 中，index(row, hiddenColumn) 仍然有效。如果你在遍历 Model 数据时忘了考虑隐藏列的逻辑，可能会读取到不应该展示给用户的数据。在 View 层面遍历可见列时用 logicalIndex + isSectionHidden 过滤。

## 5. 练习项目

我们来做一个综合练习：创建一个窗口，中央是一个 QTableView 配合 QStandardItemModel，展示一个 6 列的商品清单数据（编号、名称、分类、单价、库存、备注）。窗口右侧是一个控制面板，包含三组控件。第一组是四个 QPushButton："固定模式"、"自适应模式"、"拉伸模式"、"交互模式"，点击后通过 setSectionResizeMode 切换所有列的列宽策略，方便对比四种模式的效果差异。第二组是六个 QCheckBox，每个对应一列，勾选/取消控制对应列的 hideSection/showSection。第三组是一个 QComboBox 显示所有列名，选中某列后点击旁边的"按此列排序"按钮，调用 setSortIndicator 设置排序指示器并触发 QSortFilterProxyModel 的 sort。表头使用自定义 QHeaderView 子类——在表头文本左侧画一个小的彩色方块，颜色根据列索引从预设的调色板中取（第一列蓝色、第二列绿色、第三列橙色，以此类推）。

提示：自定义 paintSection 中，先用 rect.adjusted() 在左侧预留出 20 像素的方块空间，用 QPainter::drawRoundedRect 画圆角矩形色块，再用剩余空间绘制文本。调色板可以用一个 QColor 数组来维护。

## 6. 官方文档参考链接

[Qt 文档 -- QHeaderView](https://doc.qt.io/qt-6/qheaderview.html) -- 表头控件

[Qt 文档 -- QTableView](https://doc.qt.io/qt-6/qtableview.html) -- Model 驱动表格视图

[Qt 文档 -- QStyleOptionHeader](https://doc.qt.io/qt-6/qstyleoptionheader.html) -- 表头绘制选项

[Qt 文档 -- QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html) -- 抽象 View 基类

---

到这里，QHeaderView 的核心用法就全部讲完了。setSectionResizeMode 提供了四种灵活的列宽策略和它们的混合组合方式，setSortIndicator 和排序指示器让用户直观地看到当前的排序状态，hideSection/showSection 配合逻辑索引和视觉索引的概念实现了列的动态显示隐藏，自定义 paintSection 让你完全掌控表头的渲染效果。当你需要对表格的表头做精细控制时，QHeaderView 提供的能力远比你想象的丰富。

## 进阶：QHeaderView 进阶


[3.51 QTableView 进阶](51-qtableview) 结尾说，49 篇预告过的表头深水区在本篇，51 自己只摸了表头最外层的开关。深水区咱们这就潜下去。49 留的原话是尺寸精度、隐藏列与保存恢复状态，51 又补了一句藏列的记录跟着表头走，两句预告本篇都兑现。51 讲过的换头五接线、藏列转手、角钮，本篇只挂链不重讲。

引用文件咱们交代清楚。表头本体读 qheaderview.cpp 与 qheaderview.h，私有默认值在 qheaderview_p.h，视图侧的接线落到 qtableview.cpp。配套示例是一只分组表头 GroupHeaderView，完整玩法放结语，正文引用文件名加行号。

### 列号有两套，没人拖过列时连映射表都不建

两套编号咱们说定。模型给列发的编号叫 logicalIndex，屏幕上排第几个叫 visualIndex，表头管的就是这两套编号的换算。有人想当然觉得表头随时维护着一张映射表，实现比这懒得多，也聪明得多：

```cpp
// visualIndex 的直通捷径（qheaderview.cpp 第 1083-1088 行，摘录）
if (d->visualIndices.isEmpty()) { // nothing has been moved, so we have no mapping
    if (logicalIndex < d->sectionCount())
        return logicalIndex;
} else if (logicalIndex < d->visualIndices.size()) {
```

映射数组为空就把 logical 原样奉还，两套编号此时是同一个数。moveSection 一来才 initializeIndexMapping（第 750 行），visualIndices 与 logicalIndices 一对数组互相反查，搬完 emit sectionMoved（第 781 行）。您在代码里换列调 moveSection 或 swapSections，用户拖列换位得开 setSectionsMovable(true)，出厂是 false（qheaderview_p.h 第 67 行），树侧默认打开的那层 49 篇讲过。拖动还有个第 0 列豁免，私有的 allowUserMoveOfSection0 注释写明树视图为假、表格为真（第 73 行），所以树的第一列默认拖不动，放开它靠 setFirstSectionMovable。想问用户动没动过列，sectionsMoved 的实现，就是查映射数组空不空（第 1740-1744 行）。

查坐标咱们有三件套，sectionSize 问宽，sectionPosition 给内容坐标，sectionViewportPosition 给视口坐标，声明在 qheaderview.h 第 68-70 行。位置是内容坐标，视口坐标等于位置减 offset（qheaderview.cpp 第 678-697 行）。示例的分组表头就靠它们现算跨度，起点取首列的 sectionViewportPosition，宽度把组内各列 sectionSize 逐个加起来，出处 group_header_view.cpp 第 64-69 行。分组的记录用的是模型列号，用户一旦拖列换位，分组还指着旧列，视觉就错了，示例干脆 setSectionsMovable(false) 关掉换位，出处第 19 行。

### 调宽模式五个值，Stretch 的分配算法值得读一遍

枚举咱们翻 qheaderview.h 第 40-47 行，Interactive 手动可拖，Stretch 平分剩余宽度，Fixed 固定不可拖，ResizeToContents 按内容算，Custom 只是 Fixed 的别名。全局 setSectionResizeMode 重置两个私有计数器，拉伸列数与按内容列数各归各（qheaderview.cpp 第 1231-1236 行），几何一变，私有侧靠计数决定要不要重排。单列版 setSectionResizeMode(logical, mode) 逐列增减计数（第 1264-1290 行），可以让一列 Stretch 配其余 Interactive。有一处例外，stretchLastSection 开着时，末列自己设的模式被无视（第 1256-1258 行的文档注释），这个属性出厂 false（qheaderview_p.h 第 70 行）。

Stretch 怎么分宽度，笔者把私有 resizeSections 的分配段翻给您看：

```cpp
// 拉伸列的分配（qheaderview.cpp 第 3735-3739 行，摘录）
if (numberOfStretchedSections > 0 && lengthToStretch > 0) {
    int hintLengthForEveryStretchedSection = lengthToStretch / numberOfStretchedSections;
    stretchSectionLength = qMax(hintLengthForEveryStretchedSection, q->minimumSectionSize());
    pixelReminder = lengthToStretch % numberOfStretchedSections;
}
```

咱们把分配读完。非拉伸列的尺寸从可用长度里逐个扣掉，剩下长度除以拉伸列数得基准，每列下限守 minimumSectionSize，取余的零头在后面的循环里逐列加一像素（第 3769-3771 行）。三列分十像素，基准三像素，最前面的列多拿那一像素。零头不走四舍五入，排在前面的列吃加成。

出厂尺寸有两个来路。defaultSectionSize 跟样式走，横表头问 PM_HeaderDefaultSectionSizeHorizontal，竖表头问 Vertical（第 4033-4042 行），您调 setDefaultSectionSize 就立起自定义标志，resetDefaultSectionSize 把裁定权交还样式，出处第 1581-1601 行。minimumSectionSize 出厂 -1，真取值时横表头按字体最宽字符加两倍 PM_HeaderMargin，竖表头按字高加边距（第 1613-1621 行），所有调宽模式都守住下限。

### resizeSection 是唯一写入口，程序与拖动同一条路

您在代码里调 resizeSection，进来就被 qBound 夹在最小与最大尺寸之间（qheaderview.cpp 第 860-871 行）。列若正藏着，尺寸不进条目表，改存 hiddenSectionSize 映射（第 871-874 行），等它重见天日再放回去。末列若在被拉伸，尺寸记进 lastSectionSize（第 892-893 行），视口一变它接着吃剩余宽度。收尾 emit sectionResized（第 933 行），分组表头正是接它得知列宽变了，一接到就重绘（group_header_view.cpp 第 21-22、89-90 行）。

用户拖动没有旁门，mouseMoveEvent 里那段非级联分支咱们看一眼：

```cpp
// 拖动调宽的落点（qheaderview.cpp 第 2704-2707 行，摘录）
int delta = d->reverse() ? d->firstPos - pos : pos - d->firstPos;
int newsize = qBound(minimumSectionSize(), d->originalSize + delta, maximumSectionSize());
resizeSection(d->section, newsize);
```

走起来也有门槛，mousePressEvent 要命中列间 handle 且该列模式是 Interactive，才进 ResizeSection 状态（第 2643-2670 行），Fixed 连 handle 都不认。手势拿按下时记下的 originalSize 加位移，再夹一次上下限，最后还是调 resizeSection。所以您接管 sectionResized 重算分组时，分不清这次调用来自代码还是手势，也不需要分，两条路在同一个函数会合。

### 精度旋钮拧在表头，用在视图

ResizeToContents 的精度出厂一千，出处 qheaderview_p.h 第 87 行，51 篇改准过百万行的老说法。旋钮咱们拧过三个档，正数就是最多考虑多少行，0 只看可见区，-1 全量（qheaderview.cpp 第 1315-1331 行）。

有意思的地方笔者留到现在，表头自己不扫模型，算尺寸时它把问题转给所在视图的 sizeHintForColumn 或 sizeHintForRow（viewSectionSizeHint，第 4138-4144 行）。数行数的活落在 QTableView::sizeHintForColumn，循环里数到精度值就 break（qtableview.cpp 第 2499-2507 行起）。您重写视图的 sizeHintForColumn，旋钮就没了着力点，官方文档也写明了。

### 隐藏列的尺寸有记忆，存在一张映射里

头文件里的 hideSection 与 showSection，只是 inline 转手，出处 qheaderview.h 第 227-230 行，真活在 setSectionHidden。藏列那几行笔者抄在下面：

```cpp
// 藏列时把尺寸存起来（qheaderview.cpp 第 1023-1026 行，摘录）
int size = d->headerSectionSize(visual);
if (!d->hasAutoResizeSections())
    resizeSection(logicalIndex, 0);
d->hiddenSectionSize.insert(logicalIndex, size);
```

条目随后按 0 长计入总长（第 3754-3756 行），sectionSize 对隐藏列直接报 0（第 633-638 行），length() 因此不含隐藏列。showSection 时把存的尺寸放回去，查无此记录就用 defaultSectionSize 兜底，出处第 1033-1036 行。想问表头有没有藏列，sectionsHidden 查的就是映射空不空，出处第 1752-1757 行。51 讲过 QTableView 那批藏列函数全是转手到这层，模型侧的世界您去看，一个字都不改。

### 箭头是显示件，排序的接线在视图手里

showSortIndicator 出厂 false，出处 qheaderview_p.h 第 55 行。点击翻转的判定咱们翻 mouseReleaseEvent 看，门槛是 clickableSections 加按下同一列，并不检查箭头显示开关（qheaderview.cpp 第 2848-2851 行），翻转逻辑 flipSortIndicator 默认升序起跳，模型 headerData 里的 InitialSortOrderRole 能改每列的初值，出处第 3853-3883 行。

setSortIndicator 只改内部状态再 emit sortIndicatorChanged（第 1404-1438 行），传 -1 可以把箭头收掉。咱们看到接信号去排序的是视图，QTableViewPrivate::sortIndicatorChanged 就一句 model->sort，出处 qtableview.cpp 第 1020-1023 行，接线只在 setSortingEnabled(true) 时建立，出处第 2730-2745 行。

配套示例正好停在这个断层上。GroupHeaderView 自己开了箭头显示，出处 group_header_view.cpp 第 18 行，窗口却没调 setSortingEnabled，您点表头，箭头会翻，数据纹丝不动。补一句 tableView->setSortingEnabled(true)，接线一通，排序才接活。

### saveState 存下整套状态，恢复时还会代发一次排序信号

saveState 返回 QByteArray，里面是 QDataStream 序列化的私有数据，开头一个 VersionMarker 加版本号 0，出处 qheaderview.cpp 第 1808-1821 行。写进去的不止列宽，write 函数咱们数过（第 4199-4240 行），视觉映射、隐藏列的位图与尺寸记忆、总长、可拖可点、末列拉伸、两个计数器、默认与最小尺寸、对齐、全局调宽模式、每列条目、精度，全在。

restoreState 依次尝试 Qt_5_0 与 Qt_6_0 两种流版本，标记对不上直接返回 false（第 1827-1858 行）。有一处行为您得心里有数，恢复完成时它 emit 一次 sortIndicatorChanged（第 1849 行），视图若已接着排序线，恢复状态当场触发一次排序，想只还原外观的场合记得留意时序。

### offset 是表头自己的滚动刻度

表头也会滚，咱们从总长看起。length() 给内容方向的总长（qheaderview.cpp 第 489-497 行），offset 出厂 0（qheaderview_p.h 第 52 行），setOffset 用 viewport()->scroll 挪内容，出处 qheaderview.cpp 第 423-441 行，setOffsetToLastSection 拿总长减视口尺寸，出处第 475-485 行。滚动条联动在私有 setScrollOffset，逐项滚动模式拿 setOffsetToSectionPosition 对齐到列起点，出处第 4163-4173 行。

一个冷细节，拖动调宽顶到边缘触发自动滚动时，setOffset 会把鼠标光标反向顶回 handle 上（第 442-448 行），不然您拖着的列会从光标底下溜走。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17，行为咱们在 6.9.1 源码核对过。QHeaderView 在 QtWidgets，应用链接 Qt6::Widgets 即可。

[Qt 文档 · QHeaderView](https://doc.qt.io/qt-6/qheaderview.html) -- 本篇主角，调宽模式、视觉映射与状态存取的定义处

[Qt 文档 · QTableView](https://doc.qt.io/qt-6/qtableview.html) -- setSortingEnabled 的接线与 sizeHintForColumn 的精度消费

[Qt 文档 · QSortFilterProxyModel](https://doc.qt.io/qt-6/qsortfilterproxymodel.html) -- 排序比较的定制入口，49 篇讲过 lessThan

[Qt 文档 · QDataStream](https://doc.qt.io/qt-6/qdatastream.html) -- saveState 字节数组的序列化格式

[Qt 文档 · QStyle](https://doc.qt.io/qt-6/qstyle.html) -- PM_HeaderDefaultSectionSize 系列像素度量的出处

---

表头的深水区咱们潜完了。下一站 [3.53 QColumnView 进阶](53-qcolumnview)，条目视图家族的最后一位，浏览器式的分栏形态在那里等着。

想动手的，您把示例跑起来（examples/advanced/03-qtwidgets/52-qheaderview-advanced/，可执行文件 52-qheaderview-advanced），四列两组的分组表头。做三个实验。拖动列宽，分组条跟着伸缩，sectionResized 到重绘的路径就在眼前。点表头，箭头翻了数据没动，补一句 setSortingEnabled(true) 再点，排序接活，断层自己补上了。把 Contact 组的 Email 列用 horizontalHeader()->hideSection(2) 藏起来，分组条缩到只剩 Phone 那一列宽，再把 saveState 的返回值存下来，hideSection 与 restoreState 走一个来回，尺寸记忆与状态恢复都能亲眼看到。

完成标准照旧。logical 与 visual 什么时候是同一个数，您说得出。三列 Stretch 分十像素各得多少，您算得开。程序调宽与用户拖动在哪里会合，您指得出。点表头翻箭头为什么数据不动，您讲得清。恢复状态为什么可能触发一次排序，您有数。
