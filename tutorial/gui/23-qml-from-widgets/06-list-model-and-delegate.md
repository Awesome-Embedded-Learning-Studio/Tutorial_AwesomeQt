---
title: "列表怎样复用一套条目外观：模型与委托"
description: "用 ListModel 加 delegate 显示一批照片，数一数委托实例，看 ListView 滚动时怎样入池和复用。"
current_status:
  title: 示例有试跑记录
  detail: 第 23 章 · 第 6 节 · Qt 6.12.0
  variant: verified
---

# 列表怎样复用一套条目外观：模型与委托

16 张照片咱们装进一列，滚到底再滚回来的这一趟，咱们手里只需 12 个条目实例。省下来的这几份创建，靠的是委托的复用。接着咱们把一批照片装进 `ListModel`，用 `ListView` 加 delegate 的组合来显示，学完您能写出最小的列表，也能从打印里数出委托实例的数量，滚动时条目怎样入池、怎样被咱们复用，这些咱们就亲眼看到了。

## 模型管数据，委托管长相

数据的清单咱们用 `ListModel` 写，一条 `ListElement` 就装着一篇照片外观要用的字段。显示交给的是 `ListView`，每行画什么由 `delegate` 声明的，委托里能直接读模型条目的字段名：

```qml
import QtQuick

Item {
    id: pageRoot

    width: 300
    height: 240

    function countDelegates() {
        var n = 0
        for (var i = 0; i < photoList.contentItem.children.length; ++i) {
            if (photoList.contentItem.children[i].objectName === "photoDelegate")
                ++n
        }
        return n
    }

    function countVisible() {
        var n = 0
        for (var i = 0; i < photoList.contentItem.children.length; ++i) {
            var item = photoList.contentItem.children[i]
            if (item.objectName === "photoDelegate" && item.y + item.height > photoList.contentY
                    && item.y < photoList.contentY + photoList.height)
                ++n
        }
        return n
    }

    ListModel {
        id: photoModel

        ListElement { name: "渡轮上的灯"; taken: "2026-05-01" }
        ListElement { name: "雨后的巷子"; taken: "2026-05-03" }
        // ……中间还有 10 条，共 16 张照片，写法相同
        ListElement { name: "傍晚的操场"; taken: "2026-07-01" }
        ListElement { name: "末班车的座位"; taken: "2026-07-04" }
    }

    ListView {
        id: photoList

        objectName: "photoList"
        width: 300
        height: 240
        model: photoModel
        reuseItems: true
        cacheBuffer: 0

        delegate: Text {
            objectName: "photoDelegate"
            text: name + "（" + taken + "）"
            font.pointSize: 12
            height: 30
            verticalAlignment: Text.AlignVCenter

            Component.onCompleted: console.log("delegate 创建:", index)
            ListView.onPooled: console.log("delegate 入池:", index)
            ListView.onReused: console.log("delegate 复用:", index)
        }
    }

    Component.onCompleted: {
        console.log("count =", photoList.count,
                    "实例 =", pageRoot.countDelegates())
        photoList.contentY = 480
        console.log("滚到 480：实例 =", pageRoot.countDelegates(),
                    "视口内 =", pageRoot.countVisible())
        photoList.contentY = 160
        console.log("滚回 160：实例 =", pageRoot.countDelegates(),
                    "视口内 =", pageRoot.countVisible())
    }
}
```

和 Widgets 的对照您可以这么看。模型的一侧，两边是同一个思想的，`ListModel` 对应的是咱们写过的 `PhotoModel`，条目字段对应 `data()` 的角色。委托这一侧对应的则是 Widgets 视图里的 delegate 类，只是 QML 把它写成了内联的一段声明。`count` 是条目的总数，委托的实例数却是另一回事的，视口装得下几行才建几行的，滚大列表不卡的原因就在这里。

## 数一数实例，看入池和复用

实验里咱们给委托的创建、入池、复用三个时机各挂了一行打印的，`reuseItems` 打开了，`cacheBuffer` 设成了 0。示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译运行过，环境是离屏加软件渲染的组合，行为基线按 Qt 6.9.1 的文档核对，输出咱们原样贴：

```text
delegate 创建: 0
delegate 创建: 1
……
delegate 创建: 8
count = 16 实例 = 9
delegate 入池: 1
delegate 入池: 2
……
delegate 入池: 8
滚到 480：实例 = 9 视口内 = 0
delegate 复用: 15
delegate 复用: 14
……
delegate 复用: 8
delegate 创建: 7
delegate 创建: 6
delegate 创建: 5
delegate 入池: 15
delegate 入池: 14
滚回 160：实例 = 12 视口内 = 9
```

咱们按段读一遍。数据是 16 条的，程序起来只建了 9 个实例，视口是 240 像素高、每行 30 像素的，装得下 8 行的，多出来的一个是列表预留的缓冲。咱们滚到 480 之后，离开视口的 8 个实例就进了池子，`ListView.onPooled` 逐个报了名，实例总数没变的，视口内就是零个了。往回滚到 160 的时候，复用开始干活了，8 到 15 这几行直接拿池子里的旧实例换了新内容，`ListView.onReused` 报的就是这一批，只有 5 到 7 是新创建的，池子里的存货不够用了。咱们滚完这一圈，16 条数据的手里一共只有 12 个实例了，复用省的就是这一段。

点击怎么回到数据的那一侧，咱们也补一段写法。咱们在委托里放一个 `MouseArea` 铺满整行的，`onClicked` 里就能读 `index` 了，这个编号就是模型里的行号，咱们拿它去 `ListModel` 里取字段就行：

```qml
        delegate: Text {
            objectName: "photoDelegate"
            text: name + "（" + taken + "）"
            font.pointSize: 12
            height: 30
            verticalAlignment: Text.AlignVCenter

            MouseArea {
                anchors.fill: parent

                onClicked: console.log("点中了第", index, "行")
            }
        }
```

Widgets 那边这一步走的是视图的 `clicked()` 信号带 `QModelIndex`，QML 里把入口放进了委托自己身上，至于谁对应哪一行的问题，咱们就得由 `index` 这个上下文变量来答了。您要在点击里改数据，改的是模型，比如咱们往 `ListModel` 里 `append` 一条、再用 `remove` 掉一条，委托的行列会跟着模型的信号自己重排，咱们不用手工刷新任何一行。

两个参数咱们多交代一句。`reuseItems` 关着的话，出视口的委托就会被销毁，回来的时候全部重建，实例数会抖的，池子省下来的活就没了。`cacheBuffer` 咱们设了 0，它的默认值是 320 像素，6.9.1 的源码里写得很明白，qtdeclarative 的 qquickitemview.cpp 第 17 到 18 行的 `QML_VIEW_DEFAULTCACHEBUFFER` 就是 320。默认值留着的时候，视口外这一段的条目也提前建好了，滚动就更顺滑了，可入池的现象就被它盖住了。咱们要看清复用的机制，就把它临时关掉了。两个参数怎么平衡，就得看您的列表多重、滚得多快了，拿真数据试过了才算数。

## 官方文档参考

- [Qt 文档 · ListView](https://doc.qt.io/qt-6/qml-qtquick-listview.html)：委托的声明与 `reuseItems`、`cacheBuffer` 两个属性的说明。
- [Qt 文档 · Qt Quick 模型与视图](https://doc.qt.io/qt-6/qtquick-modelviewsdata-topic.html)：模型、委托、视图三方分工的总览。
