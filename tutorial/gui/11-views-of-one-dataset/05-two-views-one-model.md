---
title: "让 QListView 和 QTableView 显示同一批照片"
description: "咱们把同一个 PhotoModel 接给 QListView 和 QTableView，改一处标题看两个视图一起换字，验证两个视图读到的是同一份数据。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 让 QListView 和 QTableView 显示同一批照片

您跟着第一篇把数据搬进了 `PhotoModel`，那一篇说过模型是不怕多接几个视图的，这一篇咱们就把话兑现。窗口还是原来的那一座，咱们让 `QListView` 摆一份一行一条的清单，让 `QTableView` 摆一份四列齐全的表格，两把视图接的是同一个模型对象。您读完会看到改一处数据两把视图一起换字，也会明白这背后的道理，视图自己是不存数据的，它只是隔着一层的接口在问模型。

## 同一个模型接两把视图

接法就一句 `setModel()` 的事，咱们让两个视图各接一次，接下的都是同一个指针：

```cpp
PhotoWindow::PhotoWindow(QWidget* parent) : QMainWindow(parent)
{
    photo_model_ = new PhotoModel(this);
    photo_list_ = new QListView(this);
    photo_list_->setObjectName(QStringLiteral("photo_list_"));
    photo_table_ = new QTableView(this);
    photo_table_->setObjectName(QStringLiteral("photo_table_"));
    photo_list_->setModel(photo_model_);
    photo_table_->setModel(photo_model_);
    auto* central = new QWidget(this);
    auto* layout = new QVBoxLayout(central);
    layout->addWidget(photo_list_);
    layout->addWidget(photo_table_);
    setCentralWidget(central);
    loadSamples();
}
```

类的成员咱们是这么安排的，`photo_model_`、`photo_list_`、`photo_table_` 都是窗口的成员，生老病死全挂在窗口的对象树上，这是第二卷里就说过的安排。两个视图拿的都是同一个模型指针，它们之间没有任何的相互引用，谁也不知道对方的存在，中间牵线的是模型发出的那几个信号。

数据是怎么走到屏幕上的，咱们顺着一次显示捋一遍。视图要画一个格子的时候，就拿着行列号造出一个 `QModelIndex` 出来的，向模型要 `data()` 的回答，拿到什么就画什么。数据变了的话，模型就发出了 `dataChanged()` 的信号，视图听了就重画。行数变了的话，模型的行插入的信号头一个到，视图听了就跟着调自己的布局。在整条的路上，视图是没有存过一份数据的，这就是两个视图能一直对得上的原因。

`QListView` 只认第 0 列的，把文件名的那一列摆了出来，`QTableView` 把四列全摆上了，文件名、标题、大小、拍摄时间各占了一列。数据还是 `photos_` 里的三张照片，两个视图谁也没有私藏一份的，这个说法咱们当场验，两个视图报出来的模型指针和行数打印在同一行里：

```cpp
std::printf("same model: %d\n",
            window.photoList()->model() == window.photoTable()->model() ? 1 : 0);
std::printf("rows: list=%d table=%d\n",
            window.photoList()->model()->rowCount(),
            window.photoTable()->model()->rowCount());
```

示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，输出的样子是这样：

```text
same model: 1
rows: list=3 table=3
```

## 改一处，两边一起变

共享的滋味要靠改动来尝。咱们在 1 号照片的标题上执行一次 `setData()`，改完了，咱们分别从两个视图那边把标题读了出来：

```cpp
const QModelIndex title_index = model->index(1, 1);
std::printf("before: list=%s table=%s\n",
            window.photoList()->model()->data(title_index).toString()
                .toUtf8().constData(),
            window.photoTable()->model()->data(title_index).toString()
                .toUtf8().constData());
model->setData(model->index(1, 1), QStringLiteral("渡轮上的灯"));
std::printf("after : list=%s table=%s\n",
            window.photoList()->model()->data(title_index).toString()
                .toUtf8().constData(),
            window.photoTable()->model()->data(title_index).toString()
                .toUtf8().constData());
```

咱们把前后两次的输出放在一起看：

```text
before: list=晚上的渡轮 table=晚上的渡轮
after : list=渡轮上的灯 table=渡轮上的灯
```

`setData()` 咱们只调了一次，改动只落在模型手里的 `photos_` 上，可两个视图都读出了新标题。推出去的数据也不是模型挨个通知视图的，`setData()` 里那句 `emit dataChanged(...)` 才是真正的信号弹，接了这个模型的所有视图都听着这个信号，谁听见了谁就刷新自己的画面。这也算是回答了一个老问题，为什么模型要求增删行必须包在 `beginInsertRows()` 和 `endInsertRows()` 里，通知少发了，总有一个视图要蒙在旧的数据里。

## 数据会变长，两个视图一起长

看照片的窗口不会只有三张照片，数据是会长大的。`loadSamples()` 里咱们是一句一句 `addPhoto()` 往模型里送的，每送了一句，`beginInsertRows()` 和 `endInsertRows()` 这一对调用就把插入的事报了出去，两个视图各自听到了 `rowsInserted()`，各自把自己的行数加上。咱们跑出来的行数输出是 list=3 table=3，两边同时到的位。要是哪一段加行的代码跳过了这一对调用，视图拿到的行数就和真实的数据对不上了，文档的原话说得重，视图可能进入无效的状态，这在界面上就是显示错乱或者崩溃的路子。

外观的设置是各归各的。表格的列宽、清单的每行高度，都留在视图自己的属性里，模型只负责出数据的，不管显示的长相。这个分界在调样式的时候很省心，您改一个视图的观感，惊动不了另一个，也惊动不了数据。

## 同一份数据，两种长相

看惯了之后，您会发现这里头的路子是越走越宽的。清单视图伺候窄窗口里的快速翻找，表格视图伺候四列对照的核对，同一批的照片不用为两种的长相准备两份数据，连一行的“两处同步”胶水代码都不用写的，同步这件事 Qt 在模型的信号里就办完了。要是哪天手滑在窗口里建了两个 `PhotoModel` 各接一把视图，同步就断了，两个视图就各说各话了，这个错是不报编译错误的，只在用户改了标题没另一处跟着变的时候露出来。

## 官方文档参考

- [Qt 文档 · QAbstractItemView](https://doc.qt.io/qt-6/qabstractitemview.html)：视图通过模型接口取数与 `dataChanged` 触发刷新的说明，笔者核对的是 Qt 6 文档当前版本。
