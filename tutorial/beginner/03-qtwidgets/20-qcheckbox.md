---
title: "QCheckBox：复选框"
description: "如果你觉得 QCheckBox 就是\"可以同时选多个的 QRadioButton\"，那只能说你对了一半。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# QCheckBox：复选框


## 1. 前言 / 为什么 QCheckBox 比 QRadioButton 复杂

如果你觉得 QCheckBox 就是"可以同时选多个的 QRadioButton"，那只能说你对了一半。QCheckBox 确实不像 QRadioButton 那样有自动互斥的限制——每个 QCheckBox 都是独立的，选中一个不会影响其他的。但 QCheckBox 有一个 QRadioButton 完全不具备的能力：三态模式。三态复选框除了"选中"和"未选中"之外还有第三个状态——"部分选中"（`Qt::PartiallyChecked`），这个状态在表示"子项中有一部分被选中"这种层级关系时特别有用，比如你在一个文件管理器里选中了一个文件夹下的部分文件，文件夹的复选框就应该显示为半选中状态。

三态模式引入了一个新的信号选择问题：`toggled(bool)` 只能表达选中/未选中两种状态，无法处理"部分选中"。所以 QCheckBox 还有另一个信号 `checkStateChanged(Qt::CheckState)`，它的参数直接是 `Qt::CheckState` 枚举值（`Qt::Unchecked`、`Qt::PartiallyChecked`、`Qt::Checked`）。这两个信号的选择和配合是很多开发者会困惑的地方。再往深了走，复选框在层级结构中的应用——比如 QTreeWidget 中的父子节点联动——是一个在实际项目中高频出现但很少有教程系统讲解的话题。这篇文章我们就把 QCheckBox 的四个核心维度讲透：三态复选框的工作机制、两个信号的区别与选择、全选/全不选的批量操作逻辑、以及与 QTreeWidget 结合的层级复选实现。

## 2. 环境说明

本篇代码基于 Qt 6.9.1，CMake 3.26+，C++17 标准。QCheckBox 和 QTreeWidget 都属于 QtWidgets 模块，链接 Qt6::Widgets 即可。QCheckBox 在所有桌面平台上的行为一致，三态复选框的"部分选中"视觉表现（通常是一个灰色填充的方块或一条横线）由 QStyle 绘制。

## 3. 核心概念讲解

### 3.1 三态复选框：setTristate(true) 与 Qt::PartiallyChecked

默认情况下，QCheckBox 是两态的——它只有"选中"（`Qt::Checked`）和"未选中"（`Qt::Unchecked`）两种状态。用户点击复选框时在这两个状态之间来回切换。调用 `setTristate(true)` 之后，QCheckBox 进入三态模式，增加了第三个状态"部分选中"（`Qt::PartiallyChecked`），用户点击时在 未选中→部分选中→选中 三个状态之间循环。

```cpp
auto *checkbox = new QCheckBox("全选");
checkbox->setTristate(true);
```

三态复选框的典型使用场景是"父-子"层级选择。假设你有一组子项复选框（比如"选项 A""选项 B""选项 C"），还有一个"全选"复选框作为父项。当所有子项都被选中时，"全选"显示为选中状态；当所有子项都未选中时，"全选"显示为未选中状态；当部分子项被选中时，"全选"显示为部分选中状态。这个"部分选中"的视觉反馈让用户一眼就能看出不是所有子项都被选中了。

```cpp
// 设置三态复选框的状态
checkbox->setCheckState(Qt::Unchecked);          // 未选中
checkbox->setCheckState(Qt::PartiallyChecked);   // 部分选中
checkbox->setCheckState(Qt::Checked);            // 全部选中
```

`Qt::CheckState` 是一个枚举，定义在 `Qt` 命名空间中，有三个值：`Qt::Unchecked`（值为 0）、`Qt::PartiallyChecked`（值为 1）、`Qt::Checked`（值为 2）。注意 `setCheckState()` 和 `setChecked()` 的区别——`setChecked(bool)` 只能设置选中和未选中两个状态，而 `setCheckState(Qt::CheckState)` 可以设置所有三个状态。在两态模式下调用 `setCheckState(Qt::PartiallyChecked)` 实际上不会生效——你必须先调用 `setTristate(true)` 开启三态模式。

还有一个容易忽略的细节：在两态模式下，用户点击复选框会在选中和未选中之间切换。在三态模式下，用户点击的循环顺序是 未选中→部分选中→选中→未选中。但在大多数实际应用中，你不希望用户手动触发"部分选中"状态——这个状态应该由程序根据子项的选中情况自动计算。所以常见做法是在 `checkStateChanged` 信号的处理中拦截用户操作：如果用户点击了处于"部分选中"状态的复选框，根据点击后的状态来决定是全选还是全不选，然后把所有子项同步到对应状态。

```cpp
connect(parentCheck, &QCheckBox::checkStateChanged, this, [this](Qt::CheckState state) {
    // 用户手动点击时，只处理"全选"和"全不选"两种情况
    // "部分选中"只由程序根据子项状态自动设置
    if (state == Qt::Checked) {
        setAllChildrenChecked(true);
    } else if (state == Qt::Unchecked) {
        setAllChildrenChecked(false);
    }
    // Qt::PartiallyChecked 由程序自动设置，不在这里处理
});
```

### 3.2 checkStateChanged(Qt::CheckState) vs toggled(bool) 信号区别

QCheckBox 从 QAbstractButton 继承了 `toggled(bool)` 信号，同时自己提供了 `checkStateChanged(Qt::CheckState)` 信号。这两个信号的区别在于它们对三态模式的支持程度不同。

`toggled(bool)` 只关心选中/未选中两种状态。参数 `true` 表示选中，`false` 表示未选中或部分选中——也就是说，它把 `Qt::PartiallyChecked` 和 `Qt::Unchecked` 混为一谈了。在两态模式下用 `toggled(bool)` 没有任何问题，但在三态模式下你会丢失"部分选中"这个信息。

```cpp
connect(checkbox, &QCheckBox::toggled, this, [](bool checked) {
    // 三态模式下: checked 为 true 表示 Checked
    // checked 为 false 表示 Unchecked 或 PartiallyChecked——你分不清
    qDebug() << "toggled:" << checked;
});
```

`checkStateChanged(Qt::CheckState)` 的参数直接是类型安全的 `Qt::CheckState` 枚举值，而不是旧的 `stateChanged(int)` 那样的整数。这个信号在三个状态之间切换时都会触发，你能精确知道当前是哪个状态。

```cpp
connect(checkbox, &QCheckBox::checkStateChanged, this, [](Qt::CheckState state) {
    switch (state) {
        case Qt::Unchecked:
            qDebug() << "未选中"; break;
        case Qt::PartiallyChecked:
            qDebug() << "部分选中"; break;
        case Qt::Checked:
            qDebug() << "全部选中"; break;
    }
});
```

实际项目中的选择建议是这样的：如果你的复选框是两态的（没有调用 `setTristate(true)`），用 `toggled(bool)` 更方便——你只需要一个 bool 值。如果你的复选框是三态的，或者你需要在信号处理中区分"部分选中"状态，就必须用 `checkStateChanged(Qt::CheckState)`。同一个复选框上这两个信号可以同时使用，但通常你只需要选一个。

有一个值得注意的细节：在两态模式下，`checkStateChanged` 和 `toggled(bool)` 的触发时机完全一致——它们都在 `setChecked()` 或用户点击改变状态时触发。但在三态模式下，从 `Checked` 切换到 `PartiallyChecked` 时，`toggled(bool)` 会收到 `false`（因为它把 PartiallyChecked 视为"非选中"），而 `checkStateChanged` 会收到 `Qt::PartiallyChecked`。所以如果你用 `toggled(bool)` 来监听三态复选框，当用户从"选中"切换到"部分选中"时，你的逻辑会误以为复选框被取消了——这可能不是你想要的行为。

另外，Qt 6.9 中旧的 `stateChanged(int)` 信号已被标记为 deprecated，推荐使用类型安全的 `checkStateChanged(Qt::CheckState)` 替代。两者的行为完全一致，只是参数类型不同——新信号的参数是枚举类型而不是整数，编译器可以帮你做类型检查。

### 3.3 复选框组实现"全选/全不选"逻辑

"全选/全不选"是复选框组最常见的交互模式。一个"全选"复选框控制下面所有子项复选框的选中状态，同时子项的变化也会反向影响"全选"的状态。这个双向同步逻辑看起来简单，但实现时有一些微妙的地方需要处理。

我们来拆解这个逻辑。"全选"复选框（假设叫 `selectAllCheck`）的 `checkStateChanged` 信号需要把所有子项设置为对应状态。子项复选框的 `checkStateChanged` 信号需要检查所有子项的选中情况，然后更新 `selectAllCheck` 的状态——如果所有子项都选中了，`selectAllCheck` 设为 `Checked`；如果所有子项都没选中，设为 `Unchecked`；否则设为 `PartiallyChecked`。

```cpp
// "全选"被点击：同步所有子项
connect(selectAllCheck, &QCheckBox::checkStateChanged, this,
        [this](Qt::CheckState state) {
    // 防止循环更新
    m_updating = true;

    if (state == Qt::Checked) {
        for (auto *child : m_childChecks) {
            child->setChecked(true);
        }
    } else if (state == Qt::Unchecked) {
        for (auto *child : m_childChecks) {
            child->setChecked(false);
        }
    }
    // PartiallyChecked 不处理——它只由 updateParentState() 设置

    m_updating = false;
});

// 每个子项变化时：更新"全选"的状态
for (auto *child : m_childChecks) {
    connect(child, &QCheckBox::checkStateChanged, this,
            [this](Qt::CheckState /*state*/) {
        if (!m_updating) {
            updateParentState();
        }
    });
}
```

这里面有一个关键点：防止循环更新。当"全选"被点击时，它会设置所有子项的状态，而每个子项的 `checkStateChanged` 信号又会尝试更新"全选"的状态——这就形成了循环调用。解决方案是引入一个 `m_updating` 标志位：当"全选"在更新子项时设为 true，子项的信号处理中检查这个标志位，如果为 true 就跳过更新"全选"的逻辑。

```cpp
/// @brief 根据 children 的选中情况更新 parent 的状态
void updateParentState()
{
    int checkedCount = 0;
    for (const auto *child : m_childChecks) {
        if (child->isChecked()) {
            ++checkedCount;
        }
    }

    m_updating = true;  // 防止 parent 变化再次触发 children 更新

    if (checkedCount == 0) {
        selectAllCheck->setCheckState(Qt::Unchecked);
    } else if (checkedCount == static_cast<int>(m_childChecks.size())) {
        selectAllCheck->setCheckState(Qt::Checked);
    } else {
        selectAllCheck->setCheckState(Qt::PartiallyChecked);
    }

    m_updating = false;
}
```

`updateParentState()` 中也需要设置 `m_updating = true`，因为修改 `selectAllCheck` 的 `setCheckState()` 会触发它的 `checkStateChanged` 信号，而这个信号的处理函数会遍历所有子项调用 `setChecked()`——如果不拦截，又是一个循环。这个双向同步逻辑写正确之后是非常稳固的，但第一次写的时候很容易在循环更新的坑里转半天。

### 3.4 与 QTreeWidget 结合的层级复选

QTreeWidget 中的层级复选是"全选/全不选"逻辑的升级版——它不是一层父子关系，而是多层嵌套的树形结构。父节点的选中状态取决于所有子节点（包括间接子节点）的选中情况，子节点的变化需要冒泡影响到所有祖先节点。

QTreeWidget 的每个 QTreeWidgetItem 都有内置的复选框支持——调用 `setCheckState(column, Qt::CheckState)` 就可以在指定列显示一个复选框。不需要手动创建 QCheckBox 控件。

```cpp
// 创建顶层项（父节点）
auto *parentItem = new QTreeWidgetItem({"项目组 A"});
parentItem->setCheckState(0, Qt::Unchecked);

// 创建子项
auto *child1 = new QTreeWidgetItem({"文件 1"});
child1->setCheckState(0, Qt::Unchecked);
parentItem->addChild(child1);

auto *child2 = new QTreeWidgetItem({"文件 2"});
child2->setCheckState(0, Qt::Unchecked);
parentItem->addChild(child2);

treeWidget->addTopLevelItem(parentItem);
```

用户点击树形控件中的复选框时，Qt 不会自动同步父子节点的状态——这个逻辑需要你自己在 `QTreeWidget::itemChanged` 信号的处理器中实现。信号处理器需要做两件事：第一，当某个节点被点击时，把它的所有子节点设置为相同的状态（向下传播）；第二，根据所有子节点的状态更新父节点的状态（向上冒泡）。

```cpp
connect(treeWidget, &QTreeWidget::itemChanged,
        this, [this](QTreeWidgetItem *item, int column) {
    if (column != 0) return;  // 只处理第 0 列
    updateChildren(item, item->checkState(0));
    updateParent(item->parent());
});
```

向下传播的逻辑比较直观：递归地把所有子节点设为和当前节点相同的状态。

```cpp
/// @brief 向下传播: 设置 item 及其所有子孙节点的 checkState
void updateChildren(QTreeWidgetItem *item, Qt::CheckState state)
{
    m_updating = true;
    for (int i = 0; i < item->childCount(); ++i) {
        auto *child = item->child(i);
        child->setCheckState(0, state);
        updateChildren(child, state);  // 递归处理更深层次
    }
    m_updating = false;
}
```

向上冒泡的逻辑跟前面"全选/全不选"的 `updateParentState()` 类似，但需要递归到顶层。从当前节点的直接父节点开始，统计它所有直接子节点的选中情况，计算父节点应该是什么状态，然后继续向上冒泡到祖父节点。

```cpp
/// @brief 向上冒泡: 根据 children 的选中情况更新 parent 的状态
void updateParent(QTreeWidgetItem *parent)
{
    if (parent == nullptr) return;

    int checked = 0;
    int partially = 0;
    int total = parent->childCount();

    for (int i = 0; i < total; ++i) {
        auto state = parent->child(i)->checkState(0);
        if (state == Qt::Checked) ++checked;
        else if (state == Qt::PartiallyChecked) ++partially;
    }

    m_updating = true;

    if (checked == total) {
        parent->setCheckState(0, Qt::Checked);
    } else if (checked == 0 && partially == 0) {
        parent->setCheckState(0, Qt::Unchecked);
    } else {
        parent->setCheckState(0, Qt::PartiallyChecked);
    }

    m_updating = false;

    // 继续向上冒泡
    updateParent(parent->parent());
}
```

这里同样需要 `m_updating` 标志位来防止循环更新——因为 `setCheckState()` 会再次触发 `itemChanged` 信号。在信号处理器中检查 `m_updating`，如果为 true 就直接 return 跳过处理。

```cpp
connect(treeWidget, &QTreeWidget::itemChanged,
        this, [this](QTreeWidgetItem *item, int column) {
    if (m_updating || column != 0) return;
    updateChildren(item, item->checkState(0));
    updateParent(item->parent());
});
```

层级复选的逻辑写起来代码量不小，但核心就是"向下传播 + 向上冒泡"这两个方向的递归。把这个模式掌握了，无论多深的树形结构都能正确处理。

## 4. 踩坑预防

第一个坑是 `itemChanged` 信号的循环触发。在 QTreeWidget 的层级复选实现中，`setCheckState()` 会触发 `itemChanged` 信号，而信号处理器中又会调用 `setCheckState()`——这会形成无限递归直到栈溢出。解决方案是 `m_updating` 标志位，在信号处理器入口处检查。

第二个坑是 `toggled(bool)` 在三态模式下把 `PartiallyChecked` 当作 `false` 处理。如果你用 `toggled(bool)` 来监听三态复选框，当状态从 Checked 变为 PartiallyChecked 时，你会收到 `false`，你的逻辑可能会错误地认为复选框被取消了。三态复选框务必使用 `checkStateChanged(Qt::CheckState)` 信号。

第三个坑是 `setTristate(true)` 后用户可以手动点击进入 `PartiallyChecked` 状态。如果你不希望用户手动触发这个状态，需要在信号处理中拦截——当检测到用户操作导致 `PartiallyChecked` 时，根据业务逻辑决定是改为 Checked 还是 Unchecked。或者另一个做法是：不在"全选"复选框上使用 `setTristate(true)`，而是自己手动管理——因为 `setCheckState(Qt::PartiallyChecked)` 即使没有 `setTristate(true)` 也能在代码中设置成功，只是用户点击时不会循环到这个状态。

第四个坑是 QTreeWidget 的 `itemChanged` 信号在 `addTopLevelItem()` 或 `addChild()` 时也会触发。当你在初始化阶段构建树形结构时，每一次 `setCheckState()` 调用都会触发 `itemChanged`。如果你的信号处理器在初始化阶段就被连接了，你需要在处理器中判断是否处于初始化状态，或者在构建完整个树之后再连接信号。

第五个坑是 QTreeWidget 层级复选中"部分选中"的统计逻辑需要同时考虑 `Checked` 和 `PartiallyChecked`。在 `updateParent()` 中，如果某个子节点是 `PartiallyChecked`，父节点就应该是 `PartiallyChecked`——即使其他子节点都是 `Checked`。所以判断条件应该是：所有子节点都是 `Checked` 才设为 `Checked`，所有子节点都是 `Unchecked` 才设为 `Unchecked`，其他情况都是 `PartiallyChecked`。

## 5. 练习项目

我们来做一个综合练习：创建一个窗口，上半部分演示"全选/全不选"逻辑，下半部分演示 QTreeWidget 层级复选。上半部分有一个三态的"全选"QCheckBox，下面有五个普通 QCheckBox（两态）作为子项。点击"全选"时所有子项同步选中，点击"全不选"时同步取消。子项的变化反向影响"全选"的状态（全部选中/部分选中/全不选中）。下半部分是一个 QTreeWidget，包含两级结构：顶层是两个"项目组"节点，每个项目组下有三个"文件"子节点。父子节点之间实现层级复选联动——点击父节点向下传播，子节点变化向上冒泡。窗口底部有一个 QLabel 实时显示选中统计信息（"共选中 X 个项目"）。

几个提示：三态的"全选"用 `setTristate(true)` 和 `checkStateChanged(Qt::CheckState)` 信号；QTreeWidget 用 `itemChanged` 信号配合 `m_updating` 防循环标志；向上冒泡递归调用 `updateParent(parent->parent())`；统计选中数量用 `treeWidget->selectedItems()` 并不合适（那是高亮选择，不是复选框），应该遍历所有顶层和子层 item 检查 `checkState()`。

## 6. 官方文档参考链接

[Qt 文档 · QCheckBox](https://doc.qt.io/qt-6/qcheckbox.html) -- 复选框

[Qt 文档 · QTreeWidget](https://doc.qt.io/qt-6/qtreewidget.html) -- 树形控件

[Qt 文档 · QTreeWidgetItem](https://doc.qt.io/qt-6/qtreewidgetitem.html) -- 树节点项（setCheckState）

[Qt 文档 · Qt::CheckState](https://doc.qt.io/qt-6/qt.html#CheckState-enum) -- 复选状态枚举

[Qt 文档 · QAbstractButton](https://doc.qt.io/qt-6/qabstractbutton.html) -- 按钮基类（toggled 信号）

---

到这里，QCheckBox 的四个核心维度我们就全部讲完了。三态复选框通过 `setTristate(true)` 引入了 `PartiallyChecked` 状态，让复选框能够表达"部分选中"这种层级语义；`checkStateChanged(Qt::CheckState)` 和 `toggled(bool)` 的选择取决于你是否需要处理三态；全选/全不选的批量逻辑核心是"向下传播 + 向上冒泡 + 防循环标志位"这个模式；而 QTreeWidget 的层级复选把这个模式扩展到了多层树形结构。QCheckBox 看起来是"勾一个框"这么简单的操作，但它在层级选择和批量操作场景下的实现复杂度远超表面。

## 进阶：QCheckBox 进阶


入门篇 QCheckBox 基础 把 setTristate 的三态模式、checkStateChanged 与 toggled 的取舍、全选/全不选连同层级复选过了一遍，摆扁平列表够用。[3.19 QRadioButton 进阶](19-qradiobutton) 收尾预告过，三态的传播、PartiallyChecked 在树形结构里的冒泡、blockSignals 防递归都在本篇展开。为什么值得单独一篇，咱们把入门篇的“向下传播 + 向上冒泡”搬进一棵三层权限树，m_updating 守卫没跟着一起搬，勾一下角色节点想全选，程序当场没了动静，itemChanged 一层勾起一层，传播链自己咬住了自己。死循环只是最先碰到的一个难题，后面还有中间态算错、静默设值找错对象、深树冒泡拖慢，全都藏在多层嵌套里。

笔者把多层树里最容易把人问住的三个场面摆出来。想静默地给节点设状态，对 QTreeWidgetItem 调 blockSignals，编译器当场报错，树节点根本不是 QObject。点一个角色节点想全选，九个权限全亮了，角色节点却停在半选，算它状态的那次冒泡跑在子节点改完之前。用 blockSignals 把树的信号一挡到底做完批量更新，恢复后发现靠这些信号刷新的别处界面没了动静，block 期间被挡掉的不止 itemChanged 一个。三个场面各有一套根因，本篇讲四件事：父节点的状态怎么从子孙算出来，传播的次序怎么排，blockSignals 的正确对象与作用域怎么拿捏，深树频繁勾选时冒泡的开销怎么压下去。

### 第三态是算出来的：子孙全亮，父节点才给 Checked

咱们回到规则本身。入门篇的两层联动里，全选框看子项，子项全亮给 Checked、全灭给 Unchecked、有亮有灭给 PartiallyChecked，一层的布尔值就够算。树一旦多出层次，PartiallyChecked 自己也成了输入：一个子节点可能因为它的子孙混合了选中和未选中，自己就处于半选，那么它算选中还是没选中？拿 bool 去套就翻车了。[3.12 QAbstractButton 基类进阶](12-qabstractbutton-base) 讲过第三态的来历，PartiallyChecked 在 isChecked() 眼里报 true，旧的 stateChanged 自 Qt 6.9 起废弃，由 checkStateChanged 接替，本篇的判断一律落在 Qt::CheckState 枚举上，Unchecked、PartiallyChecked、Checked 三个值，谁也不折算成 bool。

父节点该设成什么，咱们用一张表说全：

| 子节点的状态分布 | 父节点设成 |
| --------------- | --------- |
| 全部是 Checked | Checked |
| 全部是 Unchecked | Unchecked |
| 其余任何组合，混了选中与未选中，或子节点里有 PartiallyChecked | PartiallyChecked |

咱们把规则写成代码，就是一次递归汇总：

```cpp
Qt::CheckState computeParentState(QTreeWidgetItem* parent)
{
    if (parent->childCount() == 0) {
        return parent->checkState(0);
    }

    int checked = 0;
    int unchecked = 0;

    for (int i = 0; i < parent->childCount(); ++i) {
        auto childState = computeParentState(parent->child(i));
        if (childState == Qt::Checked) ++checked;
        else if (childState == Qt::Unchecked) ++unchecked;
        // PartiallyChecked 既不算 checked 也不算 unchecked
    }

    int total = parent->childCount();
    if (checked == total) return Qt::Checked;
    if (unchecked == total) return Qt::Unchecked;
    return Qt::PartiallyChecked;
}
```

computeParentState(parent->child(i)) 这一行把递归带了下去：子节点自己有孩子时，它先把子节点当成一个父节点，把孙辈全部算完再报上来。报上来的咱们叫它有效状态，无论树多深，每个节点拿到的都是整棵子树的综合结果，第三态的语义在每一层都成立。配套示例的树只有三层，角色、模块、权限各占一层，递归的好处看不出来，您在权限底下再垫一层新条目，模块那层照样算得对，汇总代码一行不用改。

次序是另一个容易出错的地方，开篇第二个场面就出在这里。向下传播与向上冒泡两步都得做，先做哪个却不能随便。咱们假如让冒泡跑在传播前面，父节点算状态时它名下的孩子还没改完，computeParentState 读到的是旧摊子，算出来的档位（Qt::CheckState 的取值）与传播后的实情对不上。传播做完又没人补算，错档就停在那里。明明子孙全亮，角色节点显示的可能是半选，也可能是空选，取决于冒泡那一瞬孩子改到了哪一步。配套示例在 onItemChanged 里给的次序是先用 propagateToChildren 把整棵子树改完，再用 bubbleToParents 从当前节点逐层向上算，两步各走一遍，冒泡读到的就永远是改完的终态。

配套示例（examples/advanced/03-qtwidgets/20-qcheckbox-advanced/，可执行文件 20-qcheckbox-advanced）就是一棵 Administrator、Editor、Viewer 三个角色下挂三个模块、每个模块下挂 View、Edit、Delete 三个权限的树，咱们拿三个实验把规则摸实。勾选 Administrator，九个权限一次全亮，角色节点保持全选，这是全 Checked 才给 Checked。勾亮某个模块下的 View，它所在的模块当场变成半选，Administrator 跟着半选，半选沿路径一层层冒上去，Editor 与 Viewer 纹丝不动。这个半选只是勾亮那一刻的瞬时态，把 View 再取消，模块与 Administrator 又退回全灭。再做一个破坏性实验，把 onItemChanged 里 propagateToChildren 与 bubbleToParents 两行对调，重新编译后点一个此前一项未选的模块节点，三个权限全亮了，角色节点却空着，冒泡先跑，computeParentState 读到的还是传播前的全灭权限层，给角色算了个全不选。要是点之前那个模块已有亮着的权限，角色停的就是半选，同样是旧摊子算出来的。改回来，一切如常。

### blockSignals 挡的是树，一挡就是全部信号

防递归这头，入门篇给的办法是 m_updating 标志位，咱们在信号处理器入口查标志，正在更新就提前返回。小树里它工作得很好，但标志是处理器手工维护的一件全局状态，多线程或嵌套调用的场景下可能状态不一致。Qt 另有现成的工具，QObject::blockSignals(bool)，传 true 让对象停止发射一切信号，传 false 恢复。

用之前有一个对象得认清楚，就是开篇第一个场面里编译报错的来处。QTreeWidgetItem 不是 QObject，qtreewidget.h 里它的声明连基类都没有，blockSignals 这个方法它天生没有，您对着 item 调，编译器当场拒绝。itemChanged 的发射方另有其人：您在节点上改状态，setCheckState 一路调到模型，模型的数据变更最后由 QTreeWidget 在 emitItemChanged 里把 itemChanged emit 出来，写在 qtreewidget.cpp 里。所以要静默的是树，不是节点：

```cpp
void setCheckStateSilent(QTreeWidgetItem* item, int column, Qt::CheckState state)
{
    // QTreeWidgetItem 不是 QObject，不能直接 blockSignals
    // 但 TreeWidget 本身是 QObject，我们可以 block TreeWidget 的信号
    auto *tree = item->treeWidget();
    tree->blockSignals(true);
    item->setCheckState(column, state);
    tree->blockSignals(false);
}
```

批量的活它也接得住。点一下“全选”要改几十上百个节点，与其让每个 itemChanged 都进处理器跑一遍标志判断，不如在开始更新前把树的信号 block 住，全部设完再放开，一条信号都不用白跑。配套示例是两件工具搭着用的：onItemChanged 入口先用 m_updating 挡住重入，propagateToChildren 与 bubbleToParents 内部的每一处 setCheckState 又各自用最小作用域的 blockSignals 包住，一道防整体重入，一道管单次设值的静默。您要是嫌两道累赘，留 blockSignals 一道也能防住，前提是作用域圈得对，圈不对就引出下一个麻烦。

blockSignals 的脾气是一挡挡全部。它拦的不只是 itemChanged，itemSelectionChanged、itemExpanded 一类信号在 block 期间同样发不出去，信号发射的必经之路 doActivate 进门第一件事就是查 blockSig 标志，查到被挡就直接返回。您要是让界面靠那些信号驱动别处的刷新，block 一大段，刷新就漏一段。开篇第三个场面就是它：批量更新一路 block 到底，恢复之后那块界面没了动静。对策是把作用域压到最小，只包住要静默的那一次设值：

```cpp
// 正确：最小作用域
tree->blockSignals(true);
parent->setCheckState(0, Qt::PartiallyChecked);
tree->blockSignals(false);

// 错误：作用域太大，其他信号也被阻止了
tree->blockSignals(true);
updateAllChildren(parent, state);   // 这里面可能触发了其他需要信号的操作
updateAllParents(parent->parent()); // 同上
tree->blockSignals(false);
```

#### 一道调试题：逐层挡信号的冒泡，窗口开在哪

咱们再看一段向上冒泡的实现，它在 itemChanged 的处理器里被调用，跑起来偶尔会重入，您先自己找找毛病：

```cpp
void updateParentState(QTreeWidgetItem* parent)
{
    if (!parent) return;

    tree->blockSignals(true);
    parent->setCheckState(0, computeState(parent));
    tree->blockSignals(false);

    updateParentState(parent->parent());  // 递归向上冒泡
}
```

咱们把毛病定位到 unblock 的时机上。每一层递归都自己 block 再自己 unblock，unblock 一执行完，树就回到了可发信号的状态，而后面还有一整条递归路径要走。递归本身不改状态还好，路径上任何一层在 unblock 之后调了会改 checkState 的代码，itemChanged 立刻发射，处理器里没有防重入的判断，整条传播链重跑一遍，跑的过程中再有设值，就再进一次。修法是把挡信号的责任从每一层收拢到最外层入口，进了处理器先 blockSignals(true)，所有层全部做完再 blockSignals(false)，可发信号的窗口从头到尾就没开过。作用域的大小以一组联动为边界来定，向下传播加冒泡是一次不可分的更新，组内一次挡完，组外一概不挡，与前面说的最小作用域并不冲突，那里拦的是另一头，把与设值无关的动作圈进 block 区间，白闷掉别的信号。配套示例的 m_updating 加的正是同一道保险，只是它挡在处理器入口，连重入的机会都不给。

### 深树频繁勾选：把子树遍历换成沿路径计数

树一深，咱们就得把冒泡的代价算一算。叶子节点每变一次，从它到根的路径上每个祖先都要重算状态，深度 N 的树一次变化带来 O(N) 级别的计算量。权限树、配置树通常毫无压力，怕的是文件系统完整目录树那种非常深的树，用户频繁切换叶子的选中状态，冒泡一次接一次，开销就攒起来了。

优化有两条路。一条是延迟冒泡，变化发生时不立刻算祖先，只把祖先标成待更新，攒到下一次事件循环统一算，QMetaObject::invokeMethod 配合 Qt::QueuedConnection 就能搭出来。另一条是缓存，咱们给每个节点记两个数，子树里选中的叶子数与叶子总数，算父节点时看这两个数就定，不用再遍历子孙：

```cpp
struct NodeCache {
    int checked_count = 0;   // 子树中 checked 的叶子数量
    int total_count = 0;     // 子树中叶子总数
};

// 叶子节点变化时，只需沿路径向上更新缓存
void updateCache(QTreeWidgetItem* node, int delta)
{
    auto* cache = getNodeCache(node);
    cache->checked_count += delta;

    auto* parent = node->parent();
    if (parent) {
        updateCache(parent, delta);
    }
}

// 根据 O(1) 缓存计算父节点状态
Qt::CheckState stateFromCache(const NodeCache& cache)
{
    if (cache.checked_count == 0) return Qt::Unchecked;
    if (cache.checked_count == cache.total_count) return Qt::Checked;
    return Qt::PartiallyChecked;
}
```

缓存的收益在复杂度上看得清楚。逐层现算时，每到一个祖先都要把它的孩子各问一遍，深度 N、每个节点 M 个孩子的树，一次冒泡是 O(N * M) 的量级，换成缓存后每层只做 O(1) 的加减，整条路径 O(N) 收工。几千个节点的树，差别跑得出来。计数挂在哪儿，咱们也有现成的位置，QTreeWidgetItem 本身能存自定义数据，setData 塞一个 QVariant 进去，把 NodeCache 的两个整数装在里面随节点走，不用另开一张映射表。配套示例满打满算三十九个节点，直接现算就够快，缓存留给深树再上不迟。

### 官方文档参考

本篇基于 Qt 6.5+ / CMake 3.26+ / C++17。QCheckBox 与 QTreeWidget 属于 QtWidgets 模块，QTreeWidgetItem 的身份与 itemChanged 的发射路径对照 qtbase 源码核过，示例可在任何支持 Qt 6 的桌面平台上编译运行。

[Qt 文档 · QCheckBox](https://doc.qt.io/qt-6/qcheckbox.html) -- 复选框，三态模式说明

[Qt 文档 · QTreeWidget](https://doc.qt.io/qt-6/qtreewidget.html) -- 树形控件，itemChanged 信号

[Qt 文档 · QTreeWidgetItem](https://doc.qt.io/qt-6/qtreewidgetitem.html) -- 树节点项，setCheckState / checkState

[Qt 文档 · QObject::blockSignals](https://doc.qt.io/qt-6/qobject.html#blockSignals) -- 信号阻塞方法

[Qt 文档 · Qt::CheckState](https://doc.qt.io/qt-6/qt.html#CheckState-enum) -- 复选状态枚举

---

19 篇预告的三态话头到这里兑现了。想再动手的，请您把配套示例（examples/advanced/03-qtwidgets/20-qcheckbox-advanced/，可执行文件 20-qcheckbox-advanced）完整玩一轮。勾选 Administrator 看九个权限一次点亮，再勾亮某个 View，看半选怎样从权限层冒到角色层，又随着取消退回全灭，路径一步步追得到。把 onItemChanged 里两行对调再编译，停错的角色状态摆在眼前，次序的分量不用多讲。想练缓存的，拿 setData 给每个节点挂一份计数，勾选前后 qDebug 打出来对一对。下一篇 [3.21 QCommandLinkButton 进阶](21-qcommandlinkbutton) 讲按钮五连的收尾 QCommandLinkButton，平台样式适配与 description 的布局行为在那边展开。
