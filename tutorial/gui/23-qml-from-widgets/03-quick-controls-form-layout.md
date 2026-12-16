---
title: "用 Qt Quick Controls 摆放表单，比较两种界面的布局方式"
description: "用 GridLayout 加 TextField、Button、Label 摆一个阅读偏好表单，和 QFormLayout、QGridLayout 的写法对照。"
current_status:
  title: 示例有试跑记录
  detail: 第 23 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt Quick Controls 摆放表单，比较两种界面的布局方式

想把偏好表单搬进 QML 的您，打开类型清单找不到 `QFormLayout` 的影子，这一篇咱们就从这儿说起。Widgets 里那个管标签加输入框的专用布局，分工咱们在[表单里的长标签：QFormLayout 的换行与对齐](/gui/05-stretchable-window/03-long-labels-in-qformlayout)那篇里讲过，QML 里没有完全对得上的类型，咱们拿 `GridLayout` 摆成两列来补位。学完您能用 Qt Quick Controls 的 `TextField`、`Button`、`Label` 配上 Qt Quick Layouts 摆出一个表单，也知道两边的布局思路怎么对照。

## 表单在 QML 里的摆法

Widgets 的 `QFormLayout` 是“一行一个标签加一个输入控件”的专用布局，QML 这边没有完全对得上的类型，咱们通行的做法是拿 `GridLayout` 摆成两列，左列放的是标签，右列放输入的控件，而标签列会自己把对齐做好。表单的声明咱们写在 `PreferencesForm.qml` 里：

```qml
import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: pageRoot

    property alias sizeField: sizeField

    width: 360
    height: 200

    GridLayout {
        id: form

        columns: 2
        columnSpacing: 8
        rowSpacing: 8
        anchors.fill: parent
        anchors.margins: 12

        Label {
            objectName: "sizeLabel"
            text: "字号"
        }

        TextField {
            id: sizeField

            objectName: "sizeField"
            text: "16"
            Layout.fillWidth: true
        }

        Label {
            objectName: "intervalLabel"
            text: "幻灯片间隔（秒）"
        }

        TextField {
            objectName: "intervalField"
            text: "5"
            Layout.fillWidth: true
        }

        Button {
            id: applyButton

            objectName: "applyButton"
            text: "应用"
            Layout.columnSpan: 2
            Layout.alignment: Qt.AlignRight

            onClicked: console.log("应用：字号 =", sizeField.text)
        }
    }
}
```

您把这段和 Widgets 版并排读，分工的对应就出来了。`GridLayout` 的 `columns: 2` 对应 `QGridLayout` 的列数，子对象声明的次序就是它们进网格的次序，一行放满了就自动换行。`Layout.fillWidth: true` 是 Qt Quick Layouts 的附加属性，对应的则是 `QGridLayout` 里 stretch 那一列的语义，输入控件靠它占满标签以外的宽度。`Layout.columnSpan: 2` 对应的是 `addWidget` 的跨列参数，应用按钮靠它横跨了整整两列，摆的位置咱们放在右端。控件本身的对应更直接：`TextField` 对应的是 `QLineEdit` 的位置，`Label` 对应的则是 `QLabel` 的位置。`Button` 对应的是 `QPushButton`，`onClicked` 处理器对应的则是咱们在 connect 里写过的连接写法。

嵌套的思路两边也是通的。Widgets 里咱们把 `QHBoxLayout` 塞进 `QVBoxLayout`，QML 里对应的就是 `RowLayout`、`ColumnLayout` 往 `GridLayout` 里放，嵌套一层就管一段的活。外距和间距这两件事也都算在布局头上的，`anchors.margins` 是对外的边距，`columnSpacing`、`rowSpacing` 是格与格之间的，排查的顺序咱们在[从外边距到行间距，找出多嵌套的一层布局](/gui/05-stretchable-window/05-find-the-extra-nested-layout)那篇里学过，在这里咱们同样适用。控件想多占地方的时候，QML 靠的是 `Layout.fillWidth` 这类附加属性，Widgets 靠的是 `QSizePolicy`，两边的名词不同，管的是同一件事。

## 打印几何，看布局何时定下来

布局给的几何咱们打印出来验，QML 里读的是 `x`、`y`、`width`、`height`：

```qml
    function printGeometry() {
        console.log("sizeField:", sizeField.x, sizeField.y,
                    sizeField.width, sizeField.height)
        console.log("applyButton:", applyButton.x, applyButton.y,
                    applyButton.width, applyButton.height)
        console.log("form 内容尺寸:", form.implicitWidth, form.implicitHeight)
    }

    Component.onCompleted: printGeometry()

    Timer {
        interval: 200
        running: true

        onTriggered: pageRoot.printGeometry()
    }
```

示例程序笔者在 Qt 6.12.0、GCC 16.2.1 的 Linux 机器上编译运行过，环境变量给的是 `QT_QPA_PLATFORM=offscreen` 加软件渲染的组合，行为基线按 Qt 6.9.1 的文档核对。两次打印的窗口时序咱们交代明白：第一轮在 `Component.onCompleted` 里打，那时 `QQuickWidget` 还没把根对象撑到视图的尺寸，网格按 QML 声明的 360×200 排布。窗口显示了起来，根对象被撑到视图的 380×300，第二轮打印咱们隔了两百毫秒，等布局走完了之后才读出来。数字随您的窗口尺寸而异，形状是下面这样的，咱们按原样贴：

```text
sizeField: 104 14 232 25
applyButton: 256 136 80 26
form 内容尺寸: 224 92
sizeField: 104 27 252 25
applyButton: 276 202 80 26
form 内容尺寸: 224 92
```

头一轮是 `Component.onCompleted` 打的，几何已经有一份了，可它还不是最终的。第二轮隔了两百毫秒，输入控件的宽从 232 变到了 252，按钮的纵坐标也从 136 挪到了 202。原因咱们看得出来：QML 的根对象被 `QQuickWidget` 撑到了和视图一样大，装载之后的那一次尺寸变化，把 `anchors.fill: parent` 的网格整个重排了，控件的位置和宽度跟着新尺寸走。咱们要拿来做依据的数字，得等布局稳定了之后再读，构造完成的时机读到的只能当参考。在这一点上 QML 和 Widgets 是同一种脾气的，布局对窗口变化的响应，咱们在[窗口拉宽以后，怎样让预览区多分到空间](/gui/05-stretchable-window/01-preview-gets-the-extra-space)那篇里就见过了，到这里换了一种语言也照样成立。

## 官方文档参考

- [Qt 文档 · Qt Quick Layouts](https://doc.qt.io/qt-6/qtquicklayouts-index.html)：QML 布局类型的总览，`GridLayout` 住在这里。
- [Qt 文档 · TextField](https://doc.qt.io/qt-6/qml-qtquick-controls-textfield.html)：单行输入控件，对应 `QLineEdit` 的位置。
- [Qt 文档 · Button](https://doc.qt.io/qt-6/qml-qtquick-controls-button.html)：按钮控件与 `onClicked` 处理器。
