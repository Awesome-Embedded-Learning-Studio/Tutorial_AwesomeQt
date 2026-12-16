---
title: "用模型测试检查空表、越界索引和连续删除"
description: "用 Qt Test 给 PhotoModel 配上三个用例，再请 QAbstractItemModelTester 守着每一次信号，空表和越界的答案都打印给您看。"
current_status:
  title: 示例有试跑记录
  detail: 第 11 章 · 第 14 节 · Qt 6.12.0
  variant: verified
---

# 用模型测试检查空表、越界索引和连续删除

这一卷咱们给相册模型添了不少本事，排序筛选接了代理，增删行带着选区走的，树模型按年月分组还能懒加载的呢。这些代码都有一条共同的软肋，模型对外的约定是靠信号送出去的，写错一行 begin 和 end 的区间，界面上的毛病要等用户点出来才现形。这一篇咱们给 PhotoModel 配上真正的测试，咱们用 Qt Test 写用例，空表答什么、越界索引答什么、连删两行以后行号跟记录还对不对得上，跑给您看。Qt Test 本身在第十六卷才正式地讲，这里咱们最少限度地用一下，会写类、会挂槽、会跑命令的，这几样就够本篇用了。您读完这一篇，手里多了一个能跑的测试工程，八个用例都通过了的输出贴在下面，模型改坏的时候它会拦在您交付之前。本篇的输出出自笔者在 Qt 6.12.0（Linux）上编译运行的工程，QAbstractItemModelTester 的行为，笔者在 Qt 6.9.1 的源码 `qtbase/src/testlib/` 和官方文档上都核对过了。

## 三个用例，问最要命的三个问题

测试写在 `test_photo_model.cpp` 里的，咱们给类挂上 Q_OBJECT 之后，用例就是 private slots 里的普通成员函数，Qt Test 按槽名一个个地跑。咱们头一个用例问的是空表，模型一条数据都没有的时候，rowCount 答零、索引答无效、data 答空的 QVariant：

```cpp
void PhotoModelTest::emptyModelReportsNothing()
{
    PhotoModel model;
    QCOMPARE(model.rowCount(), 0);
    QCOMPARE(model.columnCount(), 4);
    // 空表的 0 行 0 列，索引就是无效的。
    QVERIFY(!model.index(0, 0).isValid());
    QCOMPARE(model.data(model.index(0, 0)), QVariant());
}
```

空表是最容易漏的场景，视图刚建好、数据还没进来的时候，界面拿到的全是这一套答案，答错了串行和崩溃都在后头等着。咱们第二个用例问的是越界，模型里只有一条数据的，偏偏去问 -1 行、第 1 行、第 4 列：

```cpp
QVERIFY(!model.index(-1, 0).isValid());
QVERIFY(!model.index(1, 0).isValid());
QVERIFY(!model.index(0, 4).isValid());
QCOMPARE(model.data(model.index(1, 0)), QVariant());
QCOMPARE(model.data(model.index(0, 0), Qt::ToolTipRole), QVariant());
```

负数行、越过的行、没有的第 4 列，索引都得是无效的，无效索引交给 data 也得答无效的 QVariant，连没定义过的角色都要守住约定。第三个用例问的是第九篇那套增删的功夫，咱们拿四条记录连着删掉最前面两行的话，剩下的行号跟记录必须还对得上：

```cpp
model.removePhoto(0);
model.removePhoto(0);
QCOMPARE(model.rowCount(), 2);
QCOMPARE(model.photoAt(0).title, QStringLiteral("丙"));
QCOMPARE(model.data(model.index(0, 1)).toString(), QStringLiteral("丙"));
```

咱们删掉了甲和乙，丙丁就挪上来了，0 行 1 列读出来的必须是丙的标题，行号和记录的对应关系错不得，视图和代理全指着这一层的关系吃饭。

## 请 QAbstractItemModelTester 守着每一声信号

咱们手写的用例只能查设计时想到的问题，模型约定的细节有一大串，hasChildren 要跟 rowCount 对得上、增删信号的区间要跟数据的实际变动一致，自己一条条写用例太苦了。Qt Test 里有一个现成的守卫，咱们把 QAbstractItemModelTester 挂上模型之后，模型的每一次变动它都会重查一遍约定，官方文档写明它的检查在模型每次被修改之后都会自动重跑，还会故意做些不合法的修改试探模型该不该拒绝。咱们用起来就是一行：

```cpp
new QAbstractItemModelTester(&model,
                             QAbstractItemModelTester::FailureReportingMode::Fatal,
                             this);
```

报告的模式有 QtTest、Warning、Fatal 三档，咱们挑了 Fatal，约定要是破了，进程就当场停了下来，坏在哪里咱们马上就知道了。它守着的时候，增删行的用例就加了一把劲，咱们把删哪一行做成了数据驱动的三组，删头、删中、删尾各跑了一遍，tester 在旁边盯着咱们每一声 begin 和 end：

```text
********* Start testing of PhotoModelTest *********
Config: Using QtTest library 6.12.0, Qt 6.12.0 (x86_64-little_endian-lp64 shared (dynamic) release build; by GCC 16.2.1 20260810), arch unknown
PASS   : PhotoModelTest::initTestCase()
PASS   : PhotoModelTest::emptyModelReportsNothing()
PASS   : PhotoModelTest::outOfBoundsAnswersInvalid()
QWARN  : PhotoModelTest::consecutiveRemovalKeepsAlignment() Trying to construct an instance of an invalid type, type id: 4097
PASS   : PhotoModelTest::consecutiveRemovalKeepsAlignment()
PASS   : PhotoModelTest::removalFromEveryPosition(删头一行)
PASS   : PhotoModelTest::removalFromEveryPosition(删中间一行)
PASS   : PhotoModelTest::removalFromEveryPosition(删末尾一行)
PASS   : PhotoModelTest::cleanupTestCase()
Totals: 8 passed, 0 failed, 0 skipped, 0 blacklisted, 2ms
********* Finished testing of PhotoModelTest *********
```

八个用例全都过了的，这声 QWARN 要交代给您，它是 tester 自己拿没有定义的数据类型去探测 data 的时候带出来的，探测的目的是确认模型对陌生角色的回答合乎规范的，咱们答了空的 QVariant，用例也照样过了，这声警告随环境与角色实现而异，您的机器上没有它也属正常，用例的判定不受它影响。tester 也守得住懒加载的，它有个 `setUseFetchMore()` 的开关， Qt 6.4 起才有的，默认就是开着的，tester 会主动去向模型问 canFetchMore 和 fetchMore 的，上一篇的树模型要加测试的话，从这里进门就行了。

## 第十一卷到这里收束

这一卷的故事走完了，回头看咱们手里添的东西。数据从 QListWidget 的条目里搬了出来，住进了自己的模型，容器咱们按查找的姿势挑过，一份记录靠角色摆出了好几种样子，两个视图共用着一份相册的，选中的行号理清了坐标系，排序和筛选垫上了代理，增删行的通知和选区的去处都验证过，校验进了编辑器，列宽也各归了各位，树和列视图让您按需展开。这一篇咱们把测试补上了，模型的约定有机器守着，下一卷咱们就去画布上，从画第一个像素的地方讲起。

## 官方文档参考

- [Qt 文档 · Qt Test](https://doc.qt.io/qt-6/qttest-index.html)：测试类的写法与 QTEST_MAIN，第十六卷会系统地讲。
- [Qt 文档 · QAbstractItemModelTester](https://doc.qt.io/qt-6/qabstractitemmodeltester.html)：挂接方式、三档报告模式与检查范围的说明，笔者打开核对的是 Qt 6 文档当前版本，`setUseFetchMore()` 的 since 标注也在这一页核对过。
- [Qt 文档 · QAbstractItemModel](https://doc.qt.io/qt-6/qabstractitemmodel.html)：模型约定的原文，tester 查的就是这些内容。
- [增删行或批量刷新后，怎样保留用户的选区](/gui/11-views-of-one-dataset/09-keep-selection-after-changes)：连续删除用例查的对应关系，根子在那一篇的 begin 和 end 纪律上。
- [从 QTreeWidget 到 QTreeView，按需展开很深的目录](/gui/11-views-of-one-dataset/12-from-qtreewidget-to-qtreeview)：懒加载的模型要进测试，从 `setUseFetchMore()` 这一步进门。
