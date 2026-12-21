---
title: "QML 语法基础：对象树、id 和 JavaScript 表达式"
description: "import 不带版本号时引擎替您挑哪一版，属性右边的除法为什么不截断，信号处理器里赋一次值绑定就断，id 的写法检查，color 类型的底层是 QColor，加载失败时 objectCreated 给的是什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QQmlApplicationEngine
  - QQmlEngine
  - QColor
  - QGuiApplication
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QML 语法基础：对象树、id 和 JavaScript 表达式

QML 是一种声明式的界面语言，您在文档里写的是界面长什么样子，对象的创建和属性的落地都归引擎来管。它和 QtWidgets 的分工是这样的：widgets 的写法您在 C++ 里逐个 new 控件、摆布局，QML 里您把界面写成对象树的文档，逻辑就用 JavaScript 表达式贴在属性的旁边，重活咱们还是交给 C++ 后端来做。语言本身是薄的一层，`qtdeclarative` 里的引擎和 Qt Quick 模块才是它的地基，本页讲的是您会碰到的几处语法问题。

搭一个能跑的 QML 工程，您要的文件是三件，`CMakeLists.txt`、`main.cpp` 和一份 `Main.qml` 咱们都得备上，CMake 的关键写法咱们照下面的来：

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

`qt_add_qml_module` 会把您写的 `.qml` 文件收进一个 QML 模块，`URI` 定的是模块的导入路径，资源地址也是跟着它走的，`Main.qml` 对应的资源地址就是 `qrc:/QmlSyntaxDemo/Main.qml`。C++ 那边的入口是很短的，咱们用 `QQmlApplicationEngine` 来加载：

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

## import 不带版本号，引擎替您挑最新的

`import QtQuick` 这样的导入语句，您在 Qt 6 里写成不带版本号的样子是正常的，老文章里 `import QtQuick 2.15` 的写法还能用，不过它已经不再是必须的。版本号省掉了以后，引擎拿的是哪一版，您可能会疑惑，答案在引擎的模块锁入逻辑里，没有大版本号的时候，它就调 `latestModuleVersion()` 把该模块已注册的最新版本取出来用（`qqmlimport.cpp:1805–1810`）。

所以咱们写 Qt 6 的新工程时，导入语句就直接用 `import QtQuick` 的样子，版本号咱们不带。您要是锁了版本，比如写的是 `import QtQuick 6.9`，机器上装的模块版本低于它的话，加载就会报出模块版本未安装的错。

## 属性右边的表达式走 JavaScript，除法不截断

属性赋值的冒号右边，您可以写字面量或者表达式，`width: parent.width * 0.5` 是常见的一种。从 C++ 过来的咱们容易按整数除法的习惯去读 `3 / 2`，算出来的结果却是 1.5，因为表达式的求值走的是引擎里的 JavaScript 运行时，它的除法实现在拿整数分支之前判断的是两个操作数能不能整除，除不尽的时候走的就是 `double`（`qv4runtime.cpp:2155–2173`）。

```qml
Rectangle {
    property int half: 3 / 2        // 1.5 赋给 int，小数被截掉
    property real ratio: 3 / 2      // 1.5
}
```

上面的写法还有一个连带的效果，`half` 声明的是 `int`，1.5 落进去的时候小数部分就被截掉了，属性的值变成 1。您在表达式里做整数计数没问题，除法一旦出现在绑定里的话，右边算出来的就是浮点数，落进 `int` 属性的时候值就被截掉了。

## 信号处理器里赋一次值，绑定就摘了

从声明式转过来的您最容易碰上的是一处这样的现象，您在声明处写的 `text: "Width: " + backgroundRect.width` 是一条绑定，父对象的宽度变了文字会跟着变，可是您在信号处理器里写了 `statusLabel.text = "..."` 这样的赋值以后，文字就再也不跟着宽度变了。

原因在属性的写入路径上，引擎的写入函数进来头一件事就是把该属性上现有的绑定摘掉，除非调用方特意带上 `DontRemoveBinding` 的标志（`qqmlproperty.cpp:1297–1303`，摘绑定的实现在 `qqmlproperty.cpp:1254–1262`）。信号处理器里的赋值走的正是普通的写入路径，绑定被摘了以后，属性就只剩您赋的那个定值了。

```qml
Text {
    id: statusLabel
    text: "Width: " + backgroundRect.width   // 绑定
}

MouseArea {
    onClicked: statusLabel.text = "Clicked"  // 赋一次值，绑定就被摘掉了
}
```

所以咱们要养成一个习惯，想让一个属性的值持续跟着别的属性变，绑定的写法就放在声明处，处理器里您不再给它赋值。确实需要在处理器里改状态的，您把状态收进一个自定义属性，界面上的属性用绑定去读它，这样赋值和绑定的分工就清楚了。

## id 写成什么样子才合法

`id` 是您在一份 QML 文档里引用对象的名字，它的写法引擎是有检查的，写错了编译的时候就会被拦下来。检查的规则咱们可以列成下面的样子，空的不行，字母开头的要求是小写，下划线开头的也可以，后面的字符只能是字母、数字和下划线（`qqmlirbuilder.cpp:1496–1507`）。同一份文档里每个 `id` 必须是唯一的，这个约束写进了 QML 语言本身（`syntax.duplicate-ids.qdoc:19`）。

```qml
Rectangle {
    id: backgroundRect    // 合法
}

// id: Background          拦：大写开头
// id: 1stRow              拦：数字开头
// id: my-bg               拦：连字符不在允许的字符里
```

`id` 的值您不加引号，直接写 `id: myButton` 就是对的。它的作用域是文档内的，出了该文件的话，别的文档就看不到它，您要跨文档传数据的话，走的是属性导出或者 C++ 后端的路子，`id` 在这里帮不上您。

## color 类型的底层是 QColor，#AARRGGBB 的 alpha 在最前面

`color` 是 QML 给界面准备的类型，引擎校验它的属性赋值时用的元类型就是 `QMetaType::QColor`（`qqmlpropertyvalidator.cpp:470–476`），创建对象的时候也是按 `QColor` 建的值（`qqmlobjectcreator.cpp:504–509`）。所以颜色字符串的解析咱们可以追到 `QColor::fromString()` 的路子上，十六进制的格式有 `#RGB`、`#RRGGBB`、`#AARRGGBB` 几种，`"steelblue"` 这样的 SVG 颜色名它也是认的（`qcolor.cpp:978–987`）。

```qml
Rectangle {
    color: "#80FF5722"     // 8 位：头两位 80 是 alpha，半透明的橙红
    // color: "#FF5722"    // 6 位：不带 alpha，不透明的橙红
    // color: "steelblue"  // SVG 颜色名
    // color: Qt.rgba(1.0, 0.34, 0.13, 0.5)
}
```

从 CSS 过来的您要留意一个次序上的差别，8 位十六进制写法的 alpha 是在最前面的，`#80FF5722` 的头两位管透明度，这和 CSS 里 `rgba(r, g, b, a)` 把 alpha 放最后的习惯是反的。解析的实现里 8 位长度的分支，头两位十六进制读出来就填给了 alpha（`qcolor.cpp:68–72`）。您想要更亮更暗的变体颜色，`Qt.lighter()` 和 `Qt.darker()` 也是现成的。

## 加载失败时 objectCreated 给您的对象是空指针

`engine.load()` 调完了，结果您不是立刻就知道的，组件的加载是异步完成的，惯用的判断咱们挂在信号上。引擎在加载收尾的地方按组件的状态分派，出错的时候它把错误打出来，发出的 `objectCreated` 信号里对象是空指针的，跟着一个 `objectCreationFailed` 也会发到您这儿（`qqmlapplicationengine.cpp:147–155`）。创建成功的时候，信号里带的就是新对象（`qqmlapplicationengine.cpp:157–171`）。

```cpp
QObject::connect(&engine, &QQmlApplicationEngine::objectCreated, &app,
    [](QObject *obj, const QUrl &objUrl) {
        if (!obj)
            QCoreApplication::exit(-1);   // 空指针就是加载没成
    });
```

所以咱们判断加载失败看的是 `objectCreated` 带来的对象，别指望 `load()` 的返回值，它压根就没有返回值给您。判断没写的话，QML 文件里有个语法错的程序也会照常启动，窗口就是出不来的，您对着一个空进程排查，比看到退出码的排查要绕得多。

## 另见

- [速查：QML 语法基础](/cheatsheet/06-qml/01-qml-syntax-basics)，工程搭法和常用语法的速查卡。
- [手册：属性绑定与响应式数据流](/beginner/06-qml/02-property-binding)，绑定怎么追踪、什么情况下断。
- [教程：用 QML 重新描述字号预览窗，辨认对象、属性和作用域](/gui/23-qml-from-widgets/01-qml-redescribe-font-preview)，对象树和作用域的实际辨认。
- [教程：属性绑定和信号处理各适合表达哪一种变化](/gui/23-qml-from-widgets/02-binding-versus-signal)，绑定和处理器赋值的分工。
- [教程：把 C++ 阅读偏好交给 QML，明确谁拥有对象](/gui/23-qml-from-widgets/04-hand-preferences-to-qml)，跨文档传数据和对象归属。
- [文档：QQmlApplicationEngine（Qt 6）](https://doc.qt.io/qt-6/qqmlapplicationengine.html)，加载入口和失败信号。
- [文档：QML 基础类型（Qt 6）](https://doc.qt.io/qt-6/qtqml-typesystem-basictypes.html)，int、real、string、color 这些类型的说明。
- [文档：Qt Quick（Qt 6）](https://doc.qt.io/qt-6/qtquick-index.html)，类型所在的模块。
