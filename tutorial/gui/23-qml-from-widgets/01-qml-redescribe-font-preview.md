---
title: "用 QML 重新描述字号预览窗，辨认对象、属性和作用域"
description: "把 Widgets 版的字号预览窗用 QML 重说一遍：对象怎么声明、属性怎么写、id 和作用域对应到 C++ 里的什么。"
current_status:
  title: 示例有试跑记录
  detail: 第 23 章 · 第 1 节 · Qt 6.12.0
  variant: verified
---

# 用 QML 重新描述字号预览窗，辨认对象、属性和作用域

您在[给阅读器摆上预览文字和字号输入框](/gui/01-first-window/04-preview-and-font-size)那篇里用 Widgets 摆过同一扇窗，笔者假设您还记得 `SettingsWindow` 里那两行控件和布局的写法。这一卷咱们换一种语言，把同样的界面用 QML 说出来，学完您能辨认对象、属性、id 和作用域各自对应到 C++ 世界的什么，也能亲手跑一个 QQuickWidget 里的最小场景，把属性值的打印对一遍。

## 同一扇窗，换 QML 来说

QML 是 Qt 的一种声明式界面语言，咱们不再用 `new QLabel(...)` 一条条建对象，而是像列清单一样把它们逐个写下来。Widgets 版的预览区是一个 `QLabel`，到了 QML 里对应的是 `Text`。Widgets 版的字号输入框是 `QSpinBox`，咱们在 QML 里用 `SpinBox` 替上，它也是 Qt Quick Controls 里的成品控件。咱们把预览区包进一个可复用的组件 `PreviewPane.qml`，根对象用最普通的 `Rectangle`：

```qml
import QtQuick

Rectangle {
    id: pane

    property int fontSize: 12
    property alias text: preview.text

    width: 320
    height: 120
    color: "#f5f2ea"

    Text {
        id: preview

        objectName: "preview"
        text: "窗外下着雨，图书馆里很安静。"
        font.pointSize: pane.fontSize
        anchors.centerIn: parent
    }

    onFontSizeChanged: console.log("pane.fontSize =", fontSize,
                                   "preview.font.pointSize =", preview.font.pointSize)
}
```

窗口本体咱们写在 `FontPreviewWindow.qml` 里，根对象用的是 `Item`，底下挂了一个预览区和一个 `SpinBox`：

```qml
import QtQuick
import QtQuick.Controls

Item {
    id: windowRoot

    width: 340
    height: 220

    PreviewPane {
        id: pane

        objectName: "previewPane"
        anchors.top: parent.top
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.margins: 10
    }

    SpinBox {
        id: sizeSpin

        objectName: "sizeSpin"
        from: 8
        to: 48
        value: 12
        anchors.top: pane.bottom
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.margins: 10

        onValueModified: pane.fontSize = value
    }

    Component.onCompleted: {
        console.log("窗口子对象数 =", children.length,
                    "pane.fontSize =", pane.fontSize)
        sizeSpin.value = 16
        pane.fontSize = sizeSpin.value
    }
}
```

## 一行一行的对应关系

您把两边的代码并排看，对应关系自然就出来了。QML 里的一个块，比如 `Text { ... }` 这样的写法，对应的是 Widgets 里的对象创建加上一串 setter。`text:` 和 `font.pointSize:` 这些写法就是 `setText()` 和字体设置的声明式版本，咱们把它们声明出来以后，设值的时机就归 Qt 自己安排了。`SpinBox` 的 `from`、`to`、`value` 对应 `QSpinBox` 的 `setRange()` 和 `setValue()`，连数值范围 8 到 48 磅咱们都是从 Widgets 版里复制过来的。

id 是 QML 特有的东西，它其实不靠字符串来标识，而是文件作用域里直接可用的一个名字。咱们在 C++ 里想拿一个控件，手里得拿着成员变量的指针，引用也得由咱们一路传给窗口。QML 里的 `preview`、`pane`、`sizeSpin` 这些名字在本文件里随处可用，出了这个文件别人就看不见了。您想让 QML 的对象被 C++ 找到，走的还是 `objectName` 加 `findChild()` 的老路，咱们在预览区和输入框上都写了 `objectName`，就是为了这个。全卷的 `objectName` 字符串咱们统一写成和 id 一致的样子，这个约定只是给 C++ 侧对号方便的习惯，两套命名本来是互不相干的，您起成别的名字也不算错，id 依 QML 的惯例用小驼峰。作用域还有另一层意思：`PreviewPane.qml` 是一个独立的文件，窗口那边能拿它的 `fontSize` 属性用，却拿不到它内部的 `preview`，除非咱们像这样用 `property alias` 把内部对象的属性引出去。这样的分界和 C++ 头文件里公开成员、实现细节留在 .cpp 里的做法是一个意思。

## 构建一下，看属性怎样流动

C++ 侧的壳子咱们照旧给一个 `QMainWindow`，中央控件换成了 `QQuickWidget`，由它装载 QML 场景并把画面画进 Widgets 的窗口里：

```cpp
QmlLabWindow::QmlLabWindow(QWidget* parent) : QMainWindow(parent)
{
    setWindowTitle(QStringLiteral("QML 试验台"));
    quick_widget_ = new QQuickWidget(this);
    quick_widget_->setResizeMode(QQuickWidget::SizeRootObjectToView);
    setCentralWidget(quick_widget_);
}

void QmlLabWindow::load(const QUrl& source)
{
    quick_widget_->setSource(source);
}
```

模块咱们交代一句：本机装好了 `Qt6Qml`、`Qt6Quick`、`Qt6QuickWidgets`、`Qt6QuickControls2` 四个开发包，咱们在 CMake 里写上 `find_package(Qt6 REQUIRED COMPONENTS Widgets QuickWidgets QuickControls2)` 就能找到它们，QML 语言本身归的是 `Qt6Qml` 管。授权笔者在 doc.qt.io 的 [Qt Qml](https://doc.qt.io/qt-6/qtqml-index.html)、[Qt Quick](https://doc.qt.io/qt-6/qtquick-index.html) 和 [Qt Quick Widgets](https://doc.qt.io/qt-6/qtquickwidgets-index.html) 三个模块页都看过，除了商业授权，这三者自 Qt 5.4 起也按 LGPL v3 或 GPL v2 提供了。[Qt Quick Controls](https://doc.qt.io/qt-6/qtquickcontrols-index.html) 的页面咱们单独看过，写的是 LGPL v3 或 GPL v2，没有 5.4 起的限定。QML 里 `console.log` 的输出，默认的日志规则会把它们滤掉，所以示例程序给日志装了一个最简消息处理器，把打印转到标准错误的：

```cpp
// 示例程序装了一个最简消息处理器，把 QML 的 console 打印原样转到 stderr。
void relayMessage(QtMsgType type, const QMessageLogContext& context, const QString& message)
{
    Q_UNUSED(type)
    Q_UNUSED(context)
    std::fprintf(stderr, "%s\n", message.toUtf8().constData());
}
```

示例工程 qml-lab 是笔者在 Qt 6.12.0、CMake 4.4.4、GCC 16.2.1 的 Linux 机器上编译并运行的，环境变量咱们给了 `QT_QPA_PLATFORM=offscreen` 和 `QT_QUICK_BACKEND=software`，画面走的是软件渲染，证据咱们以打印为准。程序起来的时候窗口会自己把字号改到 16，输出是下面的样子：

```text
窗口子对象数 = 2 pane.fontSize = 12
pane.fontSize = 16 preview.font.pointSize = 12
C++ 读回 preview.font.pointSize = 16
```

咱们逐行看。头一行是 `Component.onCompleted` 打的，它相当于构造函数收尾的时机，窗口的两个子对象都在，字号在咱们眼里还停在初值 12。第二行有意思了：`pane.fontSize` 已经是 16，可紧跟着的 `preview.font.pointSize` 还是 12。这是同一轮属性修改内部的次序，pane 自己的处理器排在前面，它看到的是新值，而 preview 那边的绑定还没轮到重算。您要判断最终结果，咱们就得等这一轮传完，末一行是 C++ 侧隔了一会儿用 `findChild()` 拿到预览对象再读的，16 磅就已经到位了。

Widgets 版的那个老现象咱们也对上了。Widgets 里改输入框的数值，预览是不动的，因为您还没用 connect 把两者连起来。QML 里咱们只在 `SpinBox` 的 `onValueModified` 处理器里写了一句 `pane.fontSize = value`，预览就跟着走了，因为预览的字号写成了对 `pane.fontSize` 的引用。这样一直保持一致的写法叫属性绑定，它适合什么、信号处理器又适合什么，下一篇咱们把两者摆在一起比。

## 官方文档参考

- [Qt 文档 · QQuickWidget](https://doc.qt.io/qt-6/qquickwidget.html)：在 Widgets 窗口里装 QML 场景的控件，本篇程序的壳。
- [Qt 文档 · Qt Quick](https://doc.qt.io/qt-6/qtquick-index.html)：QML 界面类型库的总览，`Text`、`Rectangle` 住在这里。
- [Qt 文档 · Qt Quick Controls](https://doc.qt.io/qt-6/qtquickcontrols-index.html)：`SpinBox` 一类成品控件的目录。
