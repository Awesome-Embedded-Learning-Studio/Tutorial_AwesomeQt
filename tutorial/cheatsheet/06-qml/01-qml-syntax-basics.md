---
title: "QML 语法基础 速查"
description: "搭一个 QML 工程要哪几件文件、对象和属性怎么写、id 怎么起名、color 怎么给值，笔者按用法逐个讲。"
classes:
  - QQmlApplicationEngine
  - QQmlEngine
  - QColor
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QML 语法基础 速查

QML 的文档是一棵对象树，您声明对象、给属性赋值，创建和求值的事都归引擎去办。笔者在本页按用法把工程搭法、对象声明、`id`、基础类型和信号处理器的写法过一遍，行为上的机理，比如绑定怎么断、引擎怎么挑版本，笔者放在手册页里，本页您只看怎么写。

## 搭一个 QML 工程

工程要的东西是三件，`CMakeLists.txt`、`main.cpp` 和一份 `.qml` 文件咱们都得备上。CMake 里您声明用 Quick 模块，把 `.qml` 文件收进模块的活交给 `qt_add_qml_module`，链接写上就齐了：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Quick)

qt_add_executable(QmlSyntaxDemo main.cpp)

qt_add_qml_module(QmlSyntaxDemo
    URI QmlSyntaxDemo
    VERSION 1.0
    QML_FILES Main.qml
)

target_link_libraries(QmlSyntaxDemo PRIVATE Qt6::Quick)
```

`URI` 定的是模块路径，资源地址也是跟着它走的，您的 `Main.qml` 就住在 `qrc:/QmlSyntaxDemo/Main.qml`。C++ 那边的入口咱们用 `QQmlApplicationEngine` 来加载：

```cpp
#include <QGuiApplication>
#include <QQmlApplicationEngine>

int main(int argc, char *argv[])
{
    QGuiApplication app(argc, argv);
    QQmlApplicationEngine engine;
    engine.loadFromModule("QmlSyntaxDemo", "Main");
    return app.exec();
}
```

加载没成的时候引擎会发 `objectCreated` 信号，对象参数到您手里是空指针的，您连上它做退出处理，程序就不会对着空窗口干耗着了。

## 声明对象和给属性赋值

对象咱们照类型名加大括号的样子写，属性赋值用的是冒号，右边您给字面量或者表达式都行，子对象直接嵌在大括号的里面，多个属性之间您换行就行，逗号是不用的：

```qml
import QtQuick

Window {
    width: 400
    height: 300
    visible: true
    title: "Hello QML"

    Text {
        anchors.centerIn: parent
        text: "Hello, World!"
        font.pixelSize: 24
    }
}
```

`import QtQuick` 在 Qt 6 里您写成不带版本号的样子就是正常的，引擎会替您取机器上最新的版本。子对象的坐标是相对父对象算的，您挪一个容器，它里面的东西就跟着动了。

## id 的起名和引用

`id` 是您在文档里引用对象的名字，写的时候您不加引号，名字的开头您用小写字母或下划线，后面的字符您用字母、数字、下划线，同一份文档里咱们不许给它起重了名：

```qml
Rectangle {
    id: backgroundRect
    anchors.fill: parent

    Text {
        text: "Width: " + backgroundRect.width   // 用 id 引用别的对象
    }
}
```

它的作用域只在当前的文档里，跨文档传数据您走属性导出或者 C++ 后端的路子。

## 基础类型的写法

数值上 `int` 和 `real` 咱们分工着用，颜色您给十六进制、SVG 颜色名或者 `Qt.rgba()` 三种里的任何一种，照下面的样子写就对了：

```qml
Item {
    property int count: 42
    property real ratio: 0.618
    property string label: "Ready"
    property bool busy: false
    property color theme: "#FF5722"
}
```

8 位十六进制 `#AARRGGBB` 的头两位是透明度，`#80FF5722` 在您眼里就是半透明的橙红，这和 CSS 把 alpha 放最后的习惯是反的，您从 CSS 过来的话留意别写反了。

## 信号处理器

信号处理器咱们写成 `on信号名` 的样子，里面装的是 JavaScript 代码，您改属性、调函数都行：

```qml
MouseArea {
    anchors.fill: parent
    onClicked: console.log("clicked at", mouseX, mouseY)
}
```

处理器里的赋值会摘掉属性上已有的绑定，`text: "Width: " + root.width` 这样的绑定您写在了声明处，处理器里就别再给同一个属性赋值了，赋了绑定就断了，效果和代价的说明在手册页里。

## 另见

- [手册：QML 语法基础](/beginner/06-qml/01-qml-syntax-basics)，import 版本、除法不截断、绑定被摘和 id 检查的机理。
- [手册：属性绑定与响应式数据流](/beginner/06-qml/02-property-binding)，绑定怎么追踪、什么情况下断。
- [文档：QQmlApplicationEngine（Qt 6）](https://doc.qt.io/qt-6/qqmlapplicationengine.html)，加载入口和失败信号。
- [文档：QML 基础类型（Qt 6）](https://doc.qt.io/qt-6/qtqml-typesystem-basictypes.html)，基础类型的完整清单。
