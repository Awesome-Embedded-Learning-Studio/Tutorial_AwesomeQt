---
title: "同一份通讯录，用 QListWidget 还是独立数据模型"
description: "咱们把同一批照片的通讯录各摆一遍，比较记录住在 QListWidget 条目里和住在 PhotoModel 里的差别，看看取回整条记录、排序和第二个视图各自要付的代价。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 同一份通讯录，用 QListWidget 还是独立数据模型

您已经会在窗口里摆控件、连接信号与槽了，也跟着前面的卷把阅读器一路改了过来，手里该有的功夫都在了。这一卷咱们换一份新的家当，做一个看照片的小窗口，里面摆上三张示例的照片，文件名、标题、字节数和拍摄时间都写在了 `Photo` 结构里。摆出这样的通讯录有两条路，一条是把记录塞进 `QListWidget` 的条目里，另一条是写一个自己的 `PhotoModel`。这一篇咱们两条都走一遍，把同一批的记录各取一次，数一数两边的行数，数据该住在控件里还是住在自己的模型里，您读完就能判断了。

## 把记录塞进条目里试试

清单控件的用法咱们在第六卷打过照面，`QListWidget` 一个人就把数据和显示都管了，一个条目摆的是一行字，想让它多带几个字段的话，就把内容塞进条目的数据槽里。咱们把整张的照片记录当成一个 `QVariant` 塞进 `Qt::UserRole`，取的时候再原样掏出来：

```cpp
Q_DECLARE_METATYPE(Photo)

/// @brief 从条目里取出整条记录：字段齐不齐，取决于塞进去的时候是否都记得写。
static Photo recordFromItem(const QListWidgetItem* item)
{
    return qvariant_cast<Photo>(item->data(Qt::UserRole));
}

QListWidget contact_list;
for (const Photo& photo : photos) {
    auto* item = new QListWidgetItem(photo.title, &contact_list);
    item->setData(Qt::UserRole, QVariant::fromValue(photo));
}
const Photo from_item = recordFromItem(contact_list.item(1));
```

`Photo` 这个结构咱们在这一卷里每一篇都用，装的是文件名、标题、字节数和拍摄时间四个字段：

```cpp
struct Photo {
    QString file_name;
    QString title;
    qint64 size_bytes = 0;
    QDateTime taken;
};
```

样例的照片数据咱们在这里一次给全，后面各篇的输出都出自这一批的记录，您照着填就能对上一样的输出：

```cpp
model.addPhoto({QStringLiteral("IMG_2041.jpg"), QStringLiteral("海边栈桥"),
                2341120, QDateTime(QDate(2026, 5, 1), QTime(9, 40))});
model.addPhoto({QStringLiteral("IMG_2042.jpg"), QStringLiteral("晚上的渡轮"),
                1809408, QDateTime(QDate(2026, 5, 1), QTime(19, 22))});
model.addPhoto({QStringLiteral("IMG_2051.jpg"), QStringLiteral("巷口的猫"),
                961340, QDateTime(QDate(2026, 5, 3), QTime(7, 58))});
```

整张的 `Photo` 能装进 `QVariant`，靠的是文件开头那行 `Q_DECLARE_METATYPE(Photo)`，没有这行注册的话，编译器走到 `QVariant::fromValue` 那里就过不去了。咱们拿三张照片跑了一遍，从 1 号条目里把记录掏了出来，看到的是这样的输出：

```text
list: 晚上的渡轮 | 1809408 bytes | 2026-05-01 19:22
```

示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过。您看这行输出，字段倒是齐全的，看着也挺好的，可是齐全是有来路的，塞的时候哪个字段写漏了，掏出来的记录就缺哪块，编译器一声不吭的，缺不缺全凭当时的手顺。

## 数据住进模型，条目只是投影

另一条路是把数据搬进一个自己的类里。咱们照着 [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html) 的指引继承了 `QAbstractTableModel`，数据本身住在模型的 `photos_` 里，要用哪个字段的话，界面就得通过 `data()` 来问了：

```cpp
class PhotoModel : public QAbstractTableModel
{
    Q_OBJECT

public:
    explicit PhotoModel(QObject* parent = nullptr);

    int rowCount(const QModelIndex& parent = QModelIndex()) const override;
    int columnCount(const QModelIndex& parent = QModelIndex()) const override;
    QVariant data(const QModelIndex& index, int role = Qt::DisplayRole) const override;
    bool setData(const QModelIndex& index, const QVariant& value,
                 int role = Qt::EditRole) override;
    Qt::ItemFlags flags(const QModelIndex& index) const override;

    /// @brief 追加一条照片记录，并发出行列插入通知。
    void addPhoto(const Photo& photo);
    /// @brief 取出第 row 行的完整记录，行号越界时返回空记录。
    Photo photoAt(int row) const;

private:
    QVector<Photo> photos_;
};
```

这个类咱们要费心写的就是 `data()`，它按列分发着对应的回答，大小和时间戳在 `Qt::UserRole` 里给出的是原始的值，字节的给字节数，时间的给秒数，两处都是排序要用的：

```cpp
QVariant PhotoModel::data(const QModelIndex& index, int role) const
{
    if (!index.isValid() || index.row() >= photos_.size())
        return QVariant();
    const Photo& photo = photos_.at(index.row());
    if (role == Qt::DisplayRole) {
        switch (index.column()) {
        case 0: return photo.file_name;
        case 1: return photo.title;
        case 2: return QStringLiteral("%1 字节").arg(photo.size_bytes);
        case 3: return photo.taken.toString(QStringLiteral("yyyy-MM-dd HH:mm"));
        }
    }
    if (role == Qt::UserRole) {
        // 排序要的是原始值：字节量和时间戳不经过字符串
        switch (index.column()) {
        case 0: return photo.file_name;
        case 1: return photo.title;
        case 2: return photo.size_bytes;
        case 3: return photo.taken.toSecsSinceEpoch();
        }
    }
    return QVariant();
}
```

剩下的模型骨架是薄的，咱们一眼就能看完。行数和列数的实现是一行判断的事，父索引有效的话就返回 0，表格是没有子级的，这么写是照着模型的合同来的：

```cpp
int PhotoModel::rowCount(const QModelIndex& parent) const
{
    return parent.isValid() ? 0 : photos_.size();
}

int PhotoModel::columnCount(const QModelIndex& parent) const
{
    return parent.isValid() ? 0 : 4;
}
```

加行的路径咱们要多说一句，`addPhoto()` 把 `beginInsertRows()` 调在追加的前头，把 `endInsertRows()` 调在追加的后头，次序在文档的子类化一节里是有明文的，跳过了的话，接在模型上的视图是会进到无效的状态里去的：

```cpp
void PhotoModel::addPhoto(const Photo& photo)
{
    const int row = photos_.size();
    beginInsertRows(QModelIndex(), row, row);
    photos_.append(photo);
    endInsertRows();
}
```

取一整条的记录就一句 `photoAt(1)`，返回的是结构本身，四个字段都如数地拿了回来，咱们跑出来的另一半输出是这样的：

```text
model: 晚上的渡轮 | 1809408 bytes | 2026-05-01 19:22
rows=3 columns=4
```

模型这边多出来的行数买到了三样东西。头一样是完整性的保障，记录以 `Photo` 的本来面目进出，字段的增删跟着结构走，编译器也替咱们查漏。第二样是编辑的本事，只要 `setData()` 和 `flags()` 到位了，标题那一栏就能双击改名了，清单做法要做到这一步就得自己造一套编辑框了。第三样在标题里已经写着了，说的是第二个视图，模型不怕多接几个视图的，`QListView` 和 `QTableView` 同时读它是后面[《让 QListView 和 QTableView 显示同一批照片》](/gui/11-views-of-one-dataset/05-two-views-one-model)那一篇的正题，条目里的数据可搬不出第二份像样的显示。

## 数一数两边的行数

代价咱们也量一下，工程里的两个文件加一份入口，行数是这样的：

```bash
wc -l photo_model.h photo_model.cpp main.cpp
```

```text
 39 photo_model.h
 92 photo_model.cpp
 51 main.cpp
182 total
```

清单的做法在同一段程序里只占了十来行，您一看便知，模型这边有一百八十多行的代码。行数随各家的实现而异的，咱们看的只是量级。这个代价怎么权衡，看的是数据的去处，记录要是只陪一行字活一阵子的话，选完就扔的话，塞条目里是最省事的。数据要排序、要筛选、要改、要摆到不止一个地方看的话，那一百八十多行是躲不开的地基，这一卷剩下的篇目都在这块地基上盖房子。照片文件名的整理办法在[《用 QDir 整理照片文件名》](/gui/09-documents-and-files/03-organize-photo-names-with-qdir)里说过，攒出一份真实的 `Photo` 清单之后就轮到本卷登场了。

## 官方文档参考

- [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)：模型接口与 `data()` 按角色取值的说明，笔者核对的是 Qt 6 文档当前版本。
