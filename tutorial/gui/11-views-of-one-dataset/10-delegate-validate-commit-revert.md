---
title: "把校验放进单元格编辑器：委托、提交与回退"
description: "用 QStyledItemDelegate 给大小列造一个带校验的编辑器，回车提交、零值拦下、Esc 回退，三条路径都打印给您看。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 把校验放进单元格编辑器：委托、提交与回退

用户双击大小列的单元格，进去改数字的时候敲了个 0，又按了回车，一行照片的大小就变成了 0 字节，列表一刷新它显示成了 0.0 MB。校验不该发生在数据已经写回来之后的，所以咱们要把关卡修到编辑器的出口上。这一篇咱们给大小列挂一个 QStyledItemDelegate 的子类，编辑器、带进来的旧值、提交时的校验、回退时的动作，咱们都亲手走一遍。您读完这一篇，大小列的编辑器里会带着原始字节数进来，合法的数字按回车就进了模型，零值会在关口上被咱们拦下来，Esc 一按就原样退回了，三条路径的输出咱们都贴在下面了。本篇的输出出自笔者在 Qt 6.12.0（Linux）上编译运行的工程，回车提交是队列连接的一个细节，笔者在 Qt 6.9.1 的源码 `qtbase/src/widgets/itemviews/qabstractitemdelegate.cpp` 里核对过。

## 委托管的是编辑器的三件事

QStyledItemDelegate 是 Qt 给条目画皮、配编辑器的默认委托，表格每一列的编辑器都归它管，咱们要改的只是三件事：编辑器造什么样、旧值怎么带进去、新值怎么交回去。它们各有对应的虚函数，咱们在 `createEditor()` 里造编辑器，在 `setEditorData()` 里把模型的数据装进去，在 `setModelData()` 里于提交的关口上把编辑器的内容写回模型。咱们给大小列写的委托是这样的：

```cpp
QWidget* SizeDelegate::createEditor(QWidget* parent,
                                    const QStyleOptionViewItem& option,
                                    const QModelIndex& index) const
{
    Q_UNUSED(option);
    Q_UNUSED(index);
    auto* editor = new QLineEdit(parent);
    // 0 到 100 MB 的范围，敲字母进不了框，0 会放进来给第二道关口去拒。
    editor->setValidator(new QIntValidator(0, 104857600, editor));
    return editor;
}

void SizeDelegate::setEditorData(QWidget* editor,
                                 const QModelIndex& index) const
{
    // EditRole 取到的是原始字节数，编辑器里改数字比改“3.0 MB”踏实。
    const QVariant value = index.data(Qt::EditRole);
    auto* line = qobject_cast<QLineEdit*>(editor);
    if (line != nullptr)
        line->setText(value.toString());
}
```

装进编辑器的值来自 EditRole，所以咱们的大小列在模型里要为这个角色返回原始的字节数，屏幕上那个带单位的 3.0 MB 是给人看的，编辑器里改的是 3145728 本身。编辑器是输入框配了 QIntValidator，字母根本进不来的，校验器的三种状态咱们在第六卷《输入到一半的内容算不算错：QLineEdit、校验器和正则表达式》里已经掰过，这里不重复了，只提一句用法上的分别：校验器管的是敲进去的每个瞬间，提交的关卡还要再过一道。

挂委托的写法也很省事，咱们只要大小列有自己的编辑器，别的列不动它：

```cpp
size_delegate_ = new SizeDelegate(this);
photo_table_->setItemDelegateForColumn(2, size_delegate_);
```

## 模型这边要补的三处

委托只是把数据搬进搬出的工人，大小列得有编辑的门，门是模型开的。01 到 09 篇传下来的 PhotoModel 只放行了标题列的编辑，它的 `flags()` 没有给大小列 `Qt::ItemIsEditable`，所以视图根本就不进编辑态。它的 `setData()` 也不认第 2 列，咱们就算进了编辑态也没人收数的。它的 `data()` 还缺大小列的 EditRole 分支，编辑器里带不出旧值来的。三处改动咱们补上了，实验才跑得起来的：

```cpp
// data()：大小列对 EditRole 交出原始字节数，编辑器里带旧值全靠它。
if (role == Qt::EditRole && index.column() == 2)
    return photo.size_bytes;

// setData()：认下大小列，把数字写回 photos_。
if (index.column() == 2) {
    photos_[index.row()].size_bytes = value.toLongLong();
    emit dataChanged(index, index, {Qt::DisplayRole, Qt::EditRole});
    return true;
}

// flags()：给大小列也挂上可编辑。
if (index.isValid() && (index.column() == 1 || index.column() == 2))
    base |= Qt::ItemIsEditable;
```

以上的改动没补齐的时候，您双击大小格是没有反应的，编辑器就压根不会出现了，这类毛病的根子在模型还是委托，界面上是看不出来的，所以咱们照上面的清单把模型这一侧补齐了，然后咱们才挂上委托。

## 回车、零值和 Esc，三条路径都走一遍

提交和回退的开关都在按键上，咱们把合法的数字按回车、零值按回车、改了数字再按 Esc 的三条路径都跑了一遍，输出是这样的（编译版本 Qt 6.12.0，委托的行为在 6.9.1 上相同）：

```text
改之前，第0行大小是 3145728 字节
编辑器里带来的旧值：3145728
  提交了 2048 字节到第0行
回车之后，第0行大小是 2048 字节
  校验不过，第1行不提交，编辑器留在原地
零值回车之后，第1行大小还是 5242880 字节
Esc 之后，第2行大小还是 2097152 字节
```

头一段是好事的路径。编辑器带着 3145728 进来了，这就是 `setEditorData()` 干的活，咱们把它改成 2048 再按回车，`setModelData()` 把它写回了模型，再读第 0 行的时候，大小真的变成了 2048。第二段是咱们特意设计的坏分支，零能过校验器的那一关，却过不了提交的关口，咱们的 `setModelData()` 里写着不大于零就不写回：

```cpp
void SizeDelegate::setModelData(QWidget* editor, QAbstractItemModel* model,
                                const QModelIndex& index) const
{
    auto* line = qobject_cast<QLineEdit*>(editor);
    if (line == nullptr)
        return;
    bool ok = false;
    const qint64 bytes = line->text().toLongLong(&ok);
    // 校验放在提交的关口上：换算不出数字或者不大于零，就不写回模型。
    if (!ok || bytes <= 0) {
        std::fprintf(stderr, "  校验不过，第%d行不提交，编辑器留在原地\n",
                     index.row());
        return;
    }
    model->setData(index, bytes, Qt::EditRole);
}
```

不写回的话，编辑器就留在原地开着，用户看见自己的改动没有被收下，就可以接着改了，数据其实一点没脏。第三段是后悔的路径，咱们按下 Esc 键之后，编辑器就整个收掉了，敲进去的 999 不会去碰模型，第 2 行的大小还是 2097152。回退不需要咱们写代码，视图在编辑器上挂了自己的事件处理，咱们在 6.9.1 的 `qabstractitemdelegate.cpp` 里读到了这段逻辑，Esc 走的是关闭编辑器加回退缓存的分支，回车的提交则是排进事件队列再执行的，所以实验代码在发完回车之后要转一次事件循环，提交才会真正地发生，这个细节您自己写实验时容易漏掉。

> 配图待制作：咱们走过的编辑器三条路径示意，从打开到提交或回退（对照：回车、零值被拦、Esc 三个出口各自的数据流向）

空输入的下场咱们也交代给您。校验器对空文字答的是中间状态，按回车的话，提交的关口会拿校验器的意见来问，答不到可接受就静默地把回车吞掉了，您会看见编辑器还开着，`setModelData()` 这一关咱们都进不去。所以两道关卡是这么分工的，校验器挡住形状不对的输入，把关的 `setModelData()` 挡住形状合格但业务不许的输入，形状归第六卷的校验器管，业务归咱们自己的委托管。

## 官方文档参考

- [Qt 文档 · QStyledItemDelegate](https://doc.qt.io/qt-6/qstyleditemdelegate.html)：`createEditor()`、`setEditorData()`、`setModelData()` 的分工与默认行为。
- [Qt 文档 · QIntValidator](https://doc.qt.io/qt-6/qintvalidator.html)：范围校验的三种状态，笔者打开核对的是 Qt 6 文档当前版本。
- [输入到一半的内容算不算错：QLineEdit、校验器和正则表达式](/gui/06-choosing-controls/09-lineedit-validators-and-regex)：校验器的三种状态在那一篇里讲过了，本篇只管把它们装进单元格编辑器。
- [增删行或批量刷新后，怎样保留用户的选区](/gui/11-views-of-one-dataset/09-keep-selection-after-changes)：模型收下编辑器写回的数据以后，dataChanged 的报信范围怎么写，上一篇刚交代过。
