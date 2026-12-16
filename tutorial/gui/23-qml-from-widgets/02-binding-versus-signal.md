---
title: "属性绑定和信号处理各适合表达哪一种变化"
description: "声明式绑定让字号一变预览就跟着走，命令式的信号处理器管一次性的动作，赋值还会悄悄打断绑定。"
current_status:
  title: 示例有试跑记录
  detail: 第 23 章 · 第 2 节 · Qt 6.12.0
  variant: verified
---

# 属性绑定和信号处理各适合表达哪一种变化

您手头的字号有两条改法，一条是拖输入框的箭头，预览就自己跟着走了，另一条是咱们点一下按钮，字号就掉到一个固定的数上。这两类的改法在 QML 里对应的是两套机制，绑定的联动与信号处理器的一次性动作。接下来咱们把两类表达摆在一起实验，学完您能说出它们各管什么，也能亲手看一眼赋值是怎么把绑定打断的。

## 绑定管的是“一直保持一致”

上一篇 `Text` 的字号咱们写的是 `font.pointSize: pane.fontSize`，这行声明的意思是不管 `pane.fontSize` 什么时候变、被谁变，预览的字号都得跟它保持一致。这样的联系一经声明就长期有效，咱们不用自己写任何更新代码。它对应的 Widgets 心智是“数据变了要通知所有看数据的地方”，只不过在 QML 里通知和更新这两件事都由引擎替咱们做了。

实验的场景咱们搭成一个预览区加两个按钮：咱们用一个按钮把 `fontSize` 改成 20，另一个按钮就用命令式赋值把预览的字号缩到 8。

```qml
import QtQuick
import QtQuick.Controls

Item {
    id: pageRoot

    property int fontSize: 12

    width: 340
    height: 240

    Rectangle {
        id: previewArea

        width: 320
        height: 120
        color: "#f5f2ea"
        anchors.top: parent.top
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.margins: 10

        Text {
            id: preview

            objectName: "preview"
            text: "窗外下着雨，图书馆里很安静。"
            font.pointSize: pageRoot.fontSize
            anchors.centerIn: parent
        }
    }

    Button {
        id: shrinkButton

        objectName: "shrinkButton"
        text: "缩到 8 磅"
        anchors.top: previewArea.bottom
        anchors.left: previewArea.left
        anchors.margins: 10

        onClicked: preview.font.pointSize = 8
    }

    Button {
        id: bumpButton

        objectName: "bumpButton"
        text: "fontSize 改 24"
        anchors.top: previewArea.bottom
        anchors.right: previewArea.right
        anchors.margins: 10

        onClicked: pageRoot.fontSize = 24
    }

    Component.onCompleted: {
        console.log("1 初始 pointSize =", preview.font.pointSize)
        pageRoot.fontSize = 20
        console.log("2 fontSize 改 20 后 pointSize =", preview.font.pointSize)
        shrinkButton.clicked()
        console.log("3 按了缩小按钮后 pointSize =", preview.font.pointSize)
        bumpButton.clicked()
        console.log("4 再改 fontSize 24 后 pointSize =", preview.font.pointSize)
    }
}
```

示例程序笔者在 Qt 6.12.0、CMake 4.4.4 的 Linux 机器上编译运行过，跑的还是 `QT_QPA_PLATFORM=offscreen` 加软件渲染那套，行为基线笔者按 Qt 6.9.1 的文档核对。四步的输出原样贴在下面：

```text
1 初始 pointSize = 12
2 fontSize 改 20 后 pointSize = 20
3 按了缩小按钮后 pointSize = 8
4 再改 fontSize 24 后 pointSize = 8
```

第 2 步是绑定在干活的，咱们只改了 `fontSize`，预览就自己到了 20。第 3 步是命令式赋值在干活了，`onClicked` 处理器把字号直接写成了 8，这就是咱们常说的“点按钮才动”的那类变化。第 4 步咱们就看出事了：`fontSize` 明明改到了 24，预览却停在 8 不动了。绑定的联系被第 3 步那句赋值打断，赋值把 `font.pointSize` 上原来的绑定关系覆盖成了一个固定值，从那以后 `fontSize` 再怎么变都与它无关了。这样的打断不报任何错误，界面看起来也还是一切正常的，要等下一次该联动的变化没跟上才露出来，所以它是出了名的难查。

## 信号处理器管的是“这一次的动作”

`onClicked` 这样的处理器适合表达的是一次性的、有明确时机的动作。它和绑定的分工咱们可以这样看：只要两个值要长期一致，咱们就声明绑定。只要变化是由用户的某个动作或者某条消息触发，做一次就完事了，咱们就写信号处理器。C++ 时代咱们在 connect 里写的 lambda，对应的就是这里的处理器体。

依赖是怎么来的，咱们也值得看一眼。绑定的依赖没有咱们手工登记的份，引擎在算一遍表达式的时候就顺手记下了：表达式里读过谁的属性，谁的值一变就通知这重算。所以 `font.pointSize: pageRoot.fontSize` 的依赖就是 `pageRoot` 的 `fontSize` 这一项，咱们在表达式里多读一个属性，依赖也就多一项了。您想让一个绑定跟着两个值走，您把两个都写进表达式里，它就都认了。额外的连线代码一行也不用添。

打断绑定的事故还有一个高发的位置，咱们要把它说清。布局属性也在可绑定的名单里，`anchors.top`、`width` 这些属性咱们同样能写绑定。可有的写法喜欢在处理器里给几何属性赋值，比如按下的时候把宽度改成某个值，赋值落下去的那一刻，原来声明好的几何绑定就没了，这个控件的位置在窗口缩放之后就再也不跟布局走了。Widgets 里 connect 建立的联系是永久的，要断开就得显式调 `disconnect()` 的，QML 的绑定却在每一次命令式赋值时都悬着一线，这是两种机制在性格上最不一样的地方，咱们写处理器的时候心里要带着它。

## 打断了的绑定还能接回去

如果咱们确实要保留绑定，但又想在某个时机由咱们来写值，那 `Binding` 元素是能把绑定重新声明出来的。咱们把同样的实验换上 `Binding` 再跑一遍：

```qml
    Binding {
        target: preview
        property: "font.pointSize"
        value: pageRoot.fontSize
    }

    Component.onCompleted: {
        console.log("1 初始 pointSize =", preview.font.pointSize)
        preview.font.pointSize = 8
        console.log("2 命令式赋值 8 后 pointSize =", preview.font.pointSize)
        pageRoot.fontSize = 24
        console.log("3 再改 fontSize 24 后 pointSize =", preview.font.pointSize)
    }
```

这一轮的输出咱们原样贴在下面：

```text
1 初始 pointSize = 12
2 命令式赋值 8 后 pointSize = 8
3 再改 fontSize 24 后 pointSize = 24
```

命令式赋值照样生效了，字号也停在了 8。可咱们到第 3 步一看，咱们把 `fontSize` 一改，绑定就又把预览接管了，24 也跟了上去。绑定的表达能力因为 `Binding` 元素的存在而恢复了，咱们在“有时要临时改值、总体还要联动”的场景里靠的就是它。

## 官方文档参考

- [Qt 文档 · QML 属性绑定](https://doc.qt.io/qt-6/qtqml-syntax-propertybinding.html)：绑定的声明方式与赋值打断绑定的说明。
- [Qt 文档 · Binding](https://doc.qt.io/qt-6/qml-qtqml-binding.html)：`Binding` 元素的用法，它归 QtQml 模块。
