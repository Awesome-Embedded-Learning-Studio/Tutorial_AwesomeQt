---
title: "Qt Quick Controls 速查"
description: "ApplicationWindow、Button、TextField、ComboBox、CheckBox、Slider、Popup 的声明写法和样式切换，笔者按用法逐个讲。"
classes:
  - ApplicationWindow
  - Button
  - TextField
  - ComboBox
  - CheckBox
  - Slider
  - Popup
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# Qt Quick Controls 速查

Qt Quick Controls 给您的是成品控件，您声明一下就能用，笔者在本页按用法把常碰的几个讲了一遍。它的表现为什么会这样，手册页里有完整的链路，您要看机制就去那一页。

## 创建窗口和第一颗按钮

您要的控件都在 `QtQuick.Controls` 这个导入里，窗口用的是 ApplicationWindow，页眉挂的是 ToolBar，咱们从它起头：

```qml
import QtQuick
import QtQuick.Controls

ApplicationWindow {
    width: 400
    height: 300
    visible: true

    header: ToolBar {
        Button { text: "保存" }
    }
}
```

您在窗口里声明的 Item 归中间的内容区管，`anchors.fill: parent` 填的是页眉和页脚之间的那块。menuBar 和 footer 的两个属性，收的分别是您的菜单栏和页脚。

## Button 的文字、图标和信号

```qml
Button {
    text: "保存"
    icon.name: "document-save"
    checkable: true        // 变成可按住的切换钮
    highlighted: true      // 用主题高亮色画
    onClicked: doSave()
}
```

`onClicked` 接的是单击，可切换的钮另有 `onCheckedChanged`。按下和松开的过程信号是 `onPressed` 和 `onReleased`，长按的是 `onPressAndHold`，您拖出去松开会来 `onCanceled`。

## TextField 的输入约束

```qml
TextField {
    placeholderText: "请输入年龄"
    validator: IntValidator { bottom: 0; top: 120 }
    maximumLength: 3
    echoMode: TextInput.Password   // 密码圆点
    onAccepted: submit()
}
```

validator 限的是格式，maximumLength 限的是长度，echoMode 把您的输入盖成了圆点。`onAccepted` 在合规的输入上按回车才触发，密码框和数字框咱们都这么配。

## ComboBox 的模型和显示字段

```qml
ComboBox {
    textRole: "name"
    model: ListModel {
        ListElement { name: "苹果"; color: "#F44336" }
        ListElement { name: "香蕉"; color: "#FFEB3B" }
    }
    onActivated: function(index) { useColor(model.get(index).color) }
}
```

模型带多个字段的时候，textRole 指定的是显示哪个。`onActivated` 只在用户选中了才来，程序里改 currentIndex 它是不发的。您把 `editable: true` 加上 `onAccepted`，就能收用户的新输入了。

## CheckBox 的三态

```qml
CheckBox {
    text: "全选"
    tristate: true
    onCheckStateChanged: console.log(checkState)
}
```

三个状态是 `Qt.Unchecked`、`Qt.PartiallyChecked`、`Qt.Checked` 的样子，做全选框靠的就是部分选中态的表达。要自己定点击后的走向，您写一个 `nextCheckState` 回调。

## Slider 的范围、步进和回调时机

```qml
Slider {
    from: 0
    to: 100
    value: 50
    stepSize: 5
    live: false        // 拖动过程不动 value，松手才结算
    onValueChanged: apply(value)
}
```

from 和 to 定的是范围，stepSize 定的是步进。live 默认是 true 的，您拖一下 onValueChanged 响一路，重活把它关了。position 属性始终跟您的手，做纯视觉反馈您连 `onMoved`。

## Popup 的弹出和关闭策略

```qml
Popup {
    id: tip
    width: 240
    height: 120
    modal: true
    closePolicy: Popup.CloseOnEscape | Popup.CloseOnPressOutsideParent
    onOpened: console.log("shown")
}

Button {
    text: "说明"
    onClicked: tip.open()
}
```

`open()` 和 `close()` 控制的是弹出和收起。closePolicy 默认是 Esc 加点外部都关的，做不许误触关掉的弹层，您只留 `CloseOnEscape`。

## 样式切换

程序启动以前定的样式，咱们在 C++ 里走 `QQuickStyle::setStyle("Fusion")`，或者咱们运行时带环境变量：

```bash
QT_QUICK_CONTROLS_STYLE=Material ./myapp
```

不设的话用的是 Basic。您改控件的模板属性遇到原生样式不许改的，换 Fusion 或者 Basic 就能改了。

## 常用控件速览

| 控件 | 干什么 | 关键属性 |
| --- | --- | --- |
| `ApplicationWindow` | 带菜单栏、页眉、页脚的窗口 | `menuBar`、`header`、`footer` |
| `Button` | 单击和切换按钮 | `text`、`checkable`、`highlighted` |
| `TextField` | 单行输入 | `validator`、`echoMode` |
| `ComboBox` | 下拉选择 | `model`、`textRole`、`editable` |
| `CheckBox` | 勾选框 | `tristate`、`checkState` |
| `Slider` | 范围取值 | `from`、`to`、`stepSize`、`live` |
| `Popup` | 弹出层 | `modal`、`closePolicy` |

## 另见

- [手册：Qt Quick Controls](/beginner/06-qml/03-qtquick-controls)，窗口区域的拆分、点击信号链路和样式选择的机制讲解。
- [文档：Qt Quick Controls（Qt 6）](https://doc.qt.io/qt-6/qtquickcontrols-index.html)，[Button](https://doc.qt.io/qt-6/qml-qtquick-controls-button.html)，[Popup](https://doc.qt.io/qt-6/qml-qtquick-controls-popup.html)。
