---
title: "从 QTableWidget 的单元格迁到自定义表格模型"
description: "咱们把一份 QTableWidget 摆的照片表格搬到 PhotoModel 上，迁移分四步走，记录散在格子里和住在结构里的取法对照着看。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 从 QTableWidget 的单元格迁到自定义表格模型

您手头要是有个用 `QTableWidget` 摆出来的照片表格，这一篇就是给它搬家用的。`QTableWidget` 上手是快的，一格摆上对应的 `QTableWidgetItem`，写完就能看了，可记录一旦散在了格子里，取回整条的记录、接到第二个的视图、按原始的值排序，这些事就开始费劲了。咱们把同一份三张照片的表格两种写法各走一遍，迁移的路分成四步，每一步的代码都过过编译，您照着走就能把自家的表格搬过来。

## 单元格写法，记录散在格子里

旧写法的样子咱们摆出来，四列对应着 `Photo` 的四个字段，咱们每格手工放一个条目：

```cpp
QTableWidget widget_table(3, 4);
widget_table.setHorizontalHeaderLabels({QStringLiteral("文件名"),
    QStringLiteral("标题"), QStringLiteral("大小"),
    QStringLiteral("拍摄时间")});
for (int row = 0; row < 3; ++row) {
    widget_table.setItem(row, 0, new QTableWidgetItem(photos[row].file_name));
    widget_table.setItem(row, 1, new QTableWidgetItem(photos[row].title));
    widget_table.setItem(row, 2, new QTableWidgetItem(
        QStringLiteral("%1 字节").arg(photos[row].size_bytes)));
    widget_table.setItem(row, 3, new QTableWidgetItem(
        photos[row].taken.toString(QStringLiteral("yyyy-MM-dd HH:mm"))));
}
const QTableWidgetItem* title_cell = widget_table.item(1, 1);
const QTableWidgetItem* size_cell = widget_table.item(1, 2);
std::printf("table widget: %s | %s\n",
            title_cell ? title_cell->text().toUtf8().constData() : "(空)",
            size_cell ? size_cell->text().toUtf8().constData() : "(空)");
```

示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，取 1 号记录的输出是这样：

```text
table widget: 晚上的渡轮 | 1809408 字节
```

麻烦在这儿已经露头了。咱们取一整条的记录，得按列号一格一格 `item(row, col)` 地掏，`title_cell` 是要判空的，字节数到手的是“1809408 字节”的一串文字，想按大小排序的话，咱们还得把文字换回数字。记录的字段数一变，所有的列号都得跟着手工对一遍。

咱们把散着的写法摆远了看，记录变多了之后是撑不住的。字段要加一个的话，所有写列号的地方都得跟着对一遍。换一个排序的要求，格子里的文字还得转回数字去。想给同一批的数据再开一个视图，就得把整张的表格重新填一遍。这些都是拿列号当钥匙的代价，钥匙一多的话，锁就对不上了。

## 迁移分四步

搬家的路咱们走成四步，第二、三、四步各有一个可验证的落点。

- 第一步，把记录装回结构。`Photo` 结构和装它的 `QVector<Photo>` 在第一篇就定好了，散在格子里的值，咱们把它收拢回结构体，这一步是不碰界面的。
- 第二步，把只读的接口立起来。继承 `QAbstractTableModel`，实现 `rowCount()`、`columnCount()` 和 `data()`，列号到字段的对应只写在 `data()` 一处，`headerData()` 把四个列表头也接过去。
- 第三步，把编辑接回去。`flags()` 给标题列加上 `Qt::ItemIsEditable`，`setData()` 只认这一列，改完 `emit dataChanged()`。`QTableWidget` 的用户双击改格子的习惯，迁过来照旧。
- 第四步，视图换接口。窗口里把 `QTableWidget` 换成 `QTableView`，一句 `setModel(photo_model_)` 接上，表头、排序提示这些原来散在各处的配置挪到视图的设置里。

工程这一侧也得配上两处的。咱们在 `photo_model.h` 里写了 `Q_OBJECT` 的声明，`AUTOMOC` 是要开起来的，`qt_add_executable` 的文件清单里也要把头文件列上，这样 moc 才扫得到这个类的。构建脚本上的配置要是少了哪一处，链接的时候报出来的都是元对象或者虚表的错，看着是吓人的，根子却在构建的脚本上，咱们在临时工程里把这些配齐了，编译也就一次过了。

咱们最值得多看一眼的是第三步的代码，编辑权从控件的手里回到了模型的手里：

```cpp
bool PhotoModel::setData(const QModelIndex& index, const QVariant& value, int role)
{
    if (role != Qt::EditRole || !index.isValid() || index.column() != 1)
        return false;
    if (index.row() >= photos_.size())
        return false;
    photos_[index.row()].title = value.toString();
    emit dataChanged(index, index, {Qt::DisplayRole, Qt::EditRole, Qt::ToolTipRole});
    return true;
}
```

迁移的路上咱们也见过几个回头返工的地方，记下来给您省点时间。列号是从 0 起数的，`data()` 里的分支写错了一列，显示就串了行。`setData()` 里改完了数据忘了发 `dataChanged()` 的话，视图是不重画的，用户就以为咱们没有改上他的东西。`flags()` 漏了 `Qt::ItemIsEditable` 的话，双击的时候编辑框压根弹不出来。三处的正解第三步的代码里都有了，比对点拿第一篇的类骨架和这一段对着看的话，毛病就能对出来了。

咱们在迁移里要想的另一件事，是数据从哪里来的。以前的记录是散在格子里的，进了界面才有数据。搬进了模型之后，读文件、解 JSON 的代码都能直接往 `photos_` 里装了，咱们的界面还没有建起来，数据就已经齐了。往 `photos_` 里装记录的路径，[《把阅读进度存成 JSON》](/gui/09-documents-and-files/06-save-progress-as-json)里那套读写是可以直接接过来的。

## 迁完之后取记录的办法

新写法里的一条记录不再靠列号来拼装了，`photoAt()` 把结构直接递了出来，取数据和取显示是各走各的门，咱们两条都试了：

```cpp
const Photo from_model = model.photoAt(1);
std::printf("photo model : %s | %lld bytes | %s\n",
            from_model.title.toUtf8().constData(),
            static_cast<long long>(from_model.size_bytes),
            from_model.taken.toString(QStringLiteral("yyyy-MM-dd HH:mm"))
                .toUtf8().constData());
std::printf("via index   : %s\n",
            model.index(1, 1).data(Qt::DisplayRole).toString()
                .toUtf8().constData());
```

```text
photo model : 晚上的渡轮 | 1809408 bytes | 2026-05-01 19:22
via index   : 晚上的渡轮
```

`photoAt()` 给的是带类型的完整记录，`index()` 给的是显示用的投影，两条路是并存的，咱们想用哪一条的话，看的就是当时的场合。迁移到此没有全完的活儿，编辑的时候想拦下不合法的输入，咱们就得把校验放进委托那一层里去，那是[《把校验放进单元格编辑器：委托、提交与回退》](/gui/11-views-of-one-dataset/10-delegate-validate-commit-revert)那一篇的正题，这一篇的四步走完，那篇的路就已经通了。

## 官方文档参考

- [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)：子类化要点与 `setData()`、`flags()` 配合的说明，笔者核对的是 Qt 6 文档当前版本。
