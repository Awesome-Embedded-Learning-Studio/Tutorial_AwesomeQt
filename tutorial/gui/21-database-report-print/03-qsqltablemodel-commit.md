---
title: "用 QSqlTableModel 编辑记录，选择逐行提交还是统一提交"
description: "咱们把 reading 表接上 QSqlTableModel 和 QTableView，做一组无界面的对照实验，看两种提交策略下 setData 之后的数据库里到底是什么，revertAll 又退回了什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 21 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 用 QSqlTableModel 编辑记录，选择逐行提交还是统一提交

开库、绑定、事务这些活儿前两篇都练过了，现在咱们把表直接搬上界面：`QSqlTableModel` 把一张数据库表包装成模型，咱们把 `QTableView` 摆上去，用户双击单元格就能改单元格里的值，而改了之后什么时候写进数据库，是咱们用提交策略来决定的。您读完的时候，手上有两种策略各自的真实行为记录，还有一条从[《从 QTableWidget 的单元格迁到自定义表格模型》](/gui/11-views-of-one-dataset/06-from-qtablewidget-to-model)延续过来的对照线：第十一卷的模型数据源头在您手里，这一卷的模型连数据源头都替您接管了。

这一篇的实验笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译并运行过，平台照旧跑的是 offscreen，源码层的核对用的是 Qt 6.9.1 的 `qtbase/src/sql/models/qsqltablemodel.cpp`。实验用的库在 `/tmp/data-lab-model.sqlite`，表还是咱们那个 `reading`，咱们给 `data-lab` 窗口添了两个成员，模型咱们叫 `model_`，视图咱们叫 `table_view_`，再配上咱们写的 `applyEdits()` 和 `revertEdits()` 两个槽，编辑界面的骨架就齐了。片段为了打印方便，把模型摆在了 `main()` 里，接进窗口的写法是一样的。

## 把表接上视图

接表的代码短得让人不放心，咱们摆出来看：

```cpp
QSqlTableModel model(nullptr, db);
model.setTable(QStringLiteral("reading"));
model.select();
table_view_->setModel(&model);
```

构造函数里的 `db` 咱们要特意说一下。`QSqlTableModel` 不传连接的话，用的是默认连接，也就是连接名为空的这个连接。咱们在第一篇里把连接起名叫 `"reader"`，忘了传它的话，咱们的 `select()` 就在一栋不存在的“默认连接的表”上打起转来了，报回来的错是 `Unable to find table reading`，而表明明在咱们的库里躺着。笔者把这一弯路原样记下来，您以后见到同款报错，回头查的就是构造函数里传没传连接。

## 两种提交策略，改完之后库里是什么

`QSqlTableModel` 的提交策略咱们要挑的是 `OnRowChange` 和 `OnManualSubmit` 其中之一，咱们把同一个改标题的动作在两档下各跑一遍，数据库里的值另用 `QSqlQuery` 查出来对证。

`OnRowChange` 档的实验咱们改完立刻去查库里的值：

```cpp
QSqlTableModel model(nullptr, db);
model.setTable(QStringLiteral("reading"));
model.setEditStrategy(QSqlTableModel::OnRowChange);
model.select();
const bool accepted = model.setData(model.index(0, 1),
                                    QStringLiteral("OnRowChange 改过的标题"));
std::printf("row change: setData accepted = %s\n",
            accepted ? "true" : "false");
std::printf("row change: db title = %s\n",
            dbTitle(db, 1).toUtf8().constData());
```

咱们看到的输出和直觉相反，`setData` 认了修改，数据库里却还是旧的：

```text
row change: setData accepted = true
row change: db title = Qt 6 入门
```

实验咱们确认没有做错，这是 `OnRowChange` 的真实脾气。改过的值咱们要看明白，它是落在模型的一行缓存里的，等这一行被提交的时候才写库，而提交的时机由使用它的视图在用户编辑完成时触发。咱们这段代码没有视图，模型到作用域结束的时候都没有等到提交，修改就这么丢了，下一个实验块开头的查询替咱们对证了这一点（库里还是原文）。Qt 6.9.1 的源码在 `qsqltablemodel.cpp:514` 附近把这层写得很直白，`OnRowChange` 的注释写着 “Changes are not submitted automatically” 的原话，也就是说这一档的修改不会自动提交。所以 `OnRowChange` 适合的场景是有视图在场的编辑界面，交给视图去催提交就行了，而逻辑代码里想自己作主的您，就往下面的第二档走。

`OnManualSubmit` 档的实验里，修改咱们攒在缓存里，`submitAll()` 咱们调它一次就交齐：

```cpp
QSqlTableModel model(nullptr, db);
model.setTable(QStringLiteral("reading"));
model.setEditStrategy(QSqlTableModel::OnManualSubmit);
model.select();
model.setData(model.index(0, 1), QStringLiteral("缓存里的标题一"));
model.setData(model.index(1, 1), QStringLiteral("缓存里的标题二"));
std::printf("manual: db before submit = %s | %s\n",
            dbTitle(db, 1).toUtf8().constData(),
            dbTitle(db, 2).toUtf8().constData());
const bool ok = model.submitAll();
std::printf("manual: submitAll = %s, error = %s\n",
            ok ? "true" : "false",
            model.lastError().text().toUtf8().constData());
std::printf("manual: db after submit = %s | %s\n",
            dbTitle(db, 1).toUtf8().constData(),
            dbTitle(db, 2).toUtf8().constData());
```

```text
manual: db before submit = Qt 6 入门 | 机械设计手册
manual: submitAll = true, error =
manual: db after submit = 缓存里的标题一 | 缓存里的标题二
```

咱们看到提交之前库里没动，`submitAll()` 之后两行就一起进去了，而 `submitAll()` 的返回值配上 `lastError()` 就是咱们给用户报错的原材料，失败时模型自己回滚到提交前的样子，这一点 doc.qt.io 的 `QSqlTableModel::submitAll()` 文档写明了。

## revertAll 把没提交的修改退回

`OnManualSubmit` 档攒下的修改没交之前，咱们调一声 `revertAll()` 就全退回：

```cpp
model.setData(model.index(0, 1), QStringLiteral("马上要退回的标题"));
std::printf("revert: model title = %s\n",
            model.data(model.index(0, 1)).toString().toUtf8().constData());
model.revertAll();
std::printf("revert: model title = %s, db title = %s\n",
            model.data(model.index(0, 1)).toString().toUtf8().constData(),
            dbTitle(db, 1).toUtf8().constData());
```

```text
revert: model title = 马上要退回的标题
revert: model title = 缓存里的标题一, db title = 缓存里的标题一
```

退回之后模型显示的是“缓存里的标题一”，您看着可能陌生，其实是 `revertAll()` 撤掉缓存修改之后按数据库重新取了一遍，而库里那行正是上一个实验块 `submitAll()` 写进去的值。咱们把这个输出当镜子照了一遍：`revertAll()` 撤的是还没提交的，已经提交的它管不了，所以编辑界面上您那个放弃修改的按钮，它的边界就在这里了，您记下就好。

## 和第十一卷的模型对照着看

两条线的分工咱们摆在一处看就清楚了。第十一卷的自定义模型，数据是咱们自己的结构，`data()` 里每个字段怎么读、`setData()` 里怎么校验，全是咱们的代码在管。`QSqlTableModel` 反过来则全包了，表结构、查询、连写入的 SQL 都替您写好了，您能决定的只剩提交策略和排序过滤这一圈开关。代价也在这句话里：字段级别的校验、跨表的联动，`QSqlTableModel` 就不趁手了，真遇到的话您再回第十一卷的路上去。视图这边倒是通的，两种模型都是 `QAbstractTableModel` 的子孙，`QTableView` 摆上去的效果是一模一样的，您在两种写法之间搬家，界面的代码一行都不用改。

## 参考链接

- [QSqlTableModel（Qt 6 文档）](https://doc.qt.io/qt-6/qsqltablemodel.html) -- 提交策略、`submitAll()` 与 `revertAll()` 的官方说明。
- [QTableView（Qt 6 文档）](https://doc.qt.io/qt-6/qtableview.html) -- 模型视图接法与编辑触发方式。

界面这一侧把提交的时机管住了，两种模型的接线在您手里是同一套，往后换数据源头也不用改界面的代码。
