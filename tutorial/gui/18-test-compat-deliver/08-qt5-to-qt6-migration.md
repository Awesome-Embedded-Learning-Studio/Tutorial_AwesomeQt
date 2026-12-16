---
title: "从 Qt 5 迁到 Qt 6：给 Qt5Compat 的临时用法找替代方案"
description: "咱们把 QTextCodec 和 QRegExp 这样的 Qt 5 老写法在 Qt 6 里编起来，看 Qt5Compat 能顶住哪些，再逐个换成 QStringConverter 与 QRegularExpression 的原生写法。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 8 节 · Qt 6.12.0
  variant: verified
---

# 从 Qt 5 迁到 Qt 6：给 Qt5Compat 的临时用法找替代方案

您手里要是有一段 Qt 5 年代的老代码，或者您从老项目里继承了一堆旧写法，把它们丢到 Qt 6 的编译器底下，报错就在那几行等着您了。咱们就拿两处最常见的旧写法（`QTextCodec` 做编码转换、`QRegExp` 做正则匹配）做个对照实验，看看兼容模块 Qt5Compat 能替咱们顶住哪些，再把它们逐个换成 Qt 6 的原生替代。您读完之后，能说清哪些写法在 Qt 6 里已经没有原生的了，兼容模块给的缓冲有多长，替换的时候您手边该用哪些类。

## 兼容模块能顶住哪些

咱们给迁移立一个事实基础：Qt 6 把一部分 Qt 5 的类搬出了主模块，集中放进了兼容模块 Qt5Compat（文档里叫 Qt 5 Core Compatibility APIs），咱们要找的 `QTextCodec` 和 `QRegExp` 两个类都住在里头。它们的源码住处咱们在 qt_src/qt6.9.1 里能找到，咱们要找的 qregexp.h 和 qstringref.h，都住在 text/ 子目录里等着咱们，编码的实现则住在 codecs/ 下面，行为基线咱们按 6.9.1 的源码核对。咱们写一段典型的 Qt 5 风格代码，再让兼容模块把咱们这段代码编起来：

```cpp
#include <QCoreApplication>
#include <QTextCodec>
#include <QRegExp>
#include <QTextStream>

int main(int argc, char* argv[])
{
    QCoreApplication app(argc, argv);
    QTextStream out(stdout);

    QTextCodec* codec = QTextCodec::codecForName("UTF-8");
    const QString decoded = codec->toUnicode(QByteArray("你好"));
    out << "decoded: " << decoded << "\n";

    QRegExp rx(QStringLiteral("(\\d+)-(\\d+)"));
    if (rx.exactMatch(QStringLiteral("16-20")))
        out << "matched: " << rx.cap(1) << " " << rx.cap(2) << "\n";
    return 0;
}
```

构建脚本里咱们要把兼容模块显式请进来，`find_package` 和链接两处咱们都得带上它：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core Core5Compat)
qt_add_executable(migrate-demo old_style.cpp)
target_link_libraries(migrate-demo PRIVATE Qt6::Core Qt6::Core5Compat)
```

笔者在 Qt 6.12.0（Linux）、CMake 4.4.4 上编译运行过这段代码，输出的两行如下：

```text
decoded: 你好
matched: 16 20
```

老写法在兼容模块的庇护下照常干活了。这一步的价值咱们要看清，兼容模块给您的只是缓冲，真正的终点在原生类那边。文档把 Qt5Compat 定位成迁移用的过渡设施，新的代码咱们不该再往里写，因为它带的这些类不再演进，出了问题也不会有人修。所以咱们的真正目标在下一步，把兼容模块的依赖一个一个换成原生类，让兼容模块从咱们的链接列表里彻底消失。

> 配图待制作：兼容模块托底与原生替换两条路径的对照图（对照：咱们带着 Qt5Compat 的运行，与替换后不依赖它的运行）

## 逐个换成原生写法

咱们从编码转换换起。`QTextCodec` 管的是 Unicode 与各种本地编码之间的转换，Qt 6 的主模块用 `QStringConverter` 和 `QStringEncoder`、`QStringDecoder` 接了它的活，常见的 UTF-8 场景连对象都不用建，咱们一行 `QString::fromUtf8` 就够了：

```cpp
const QString decoded = QString::fromUtf8(QByteArray("你好"));
```

正则这边咱们把 `QRegExp` 换成 `QRegularExpression`，接口的样子有些变化，匹配咱们改用 `match()` 加返回的 `QRegularExpressionMatch` 对象，捕获组的名字从 `cap()` 换成了 `captured()`：

```cpp
const QRegularExpression rx(QStringLiteral("(\\d+)-(\\d+)"));
const QRegularExpressionMatch match = rx.match(QStringLiteral("16-20"));
if (match.hasMatch())
    out << "matched: " << match.captured(1) << " " << match.captured(2) << "\n";
```

这一版咱们不再链接兼容模块，构建脚本里 `find_package(Qt6 REQUIRED COMPONENTS Core)` 就够了。笔者把替换后的程序编译运行了一遍，输出的两行跟上一版一字不差：

```text
decoded: 你好
matched: 16 20
```

行为咱们核对过没有变，依赖变了，这正是迁移想拿到的结果。替换时您要留意两处旧接口的对应关系，`exactMatch()` 在新的类里没有同名物，咱们要用 `match()` 加锚定的正则（`^...$`）来表达全串匹配，语义上的差别得在改代码时自己拿捏。另一处大头是咱们熟悉的 `QTextStream::setCodec()`，迁移文档写明了它在 Qt 6 里被移除，替代它的是 `QTextStream::setEncoding()`，咱们配上 `QStringConverter::Utf8` 这样的枚举值就行。

本地编码那一路的替换咱们也说一下。`QTextCodec` 除了按名字取编码，老代码里还常用 `codecForLocale()` 去拿系统地区的编码，Qt 6 的主模块给这件事配的是 `QStringEncoder` 和 `QStringDecoder`，它们的源码住在 qstringconverter.h 里，路径是 qtbase 的 corelib/text/ 目录，咱们按 6.9.1 的源码核对过。用起来的话，是咱们拿编码名构造一个对象，把它当函数调用就得到转换的结果，分块的流式转换它也接得住。老代码里 `QTextCodec::setCodecForLocale()` 那样的全局设置没有了，全局的口子收掉了之后，咱们按需在转换的地方建对象就好，编码的来源在每个调用点上都看得见了。

## 兼容模块不收的，得当场换

兼容模块的收容名单是有限的，有些旧写法是它根本就不收的，咱们得在迁移动手时就换掉。头一处是随机数的函数，Qt 5 的全局函数 `qrand()` 和 `qsrand()` 在 6.9.1 的源码里已经找不到了，qtbase 里 corelib/global/ 下的 qglobal.h，咱们在里面找不到它们的声明。替代它的是 `QRandomGenerator`，咱们在 6.9.1 的 qrandom.h 里能找到它。桌面相关的查询是另一处，`QDesktopWidget` 在 Qt 6 里整个删掉了，咱们想拿屏幕的信息就得改走 `QGuiApplication::primaryScreen()` 去拿 `QScreen`，笔者在 6.9.1 的 widgets 源码目录里找不到这个类的任何踪影。

迁移动手的路数官方文档也给了，迁移指南建议咱们把老项目升到 Qt 5.15 做起点，再在构建里定义 `QT_DISABLE_DEPRECATED_UP_TO=0x050F00` 这样的宏，让所有过时 API 的使用直接变成编译错误，错误列出来就是您的待办清单。这个宏笔者照着迁移文档的写法引用了，笔者的机器上没有装 Qt 5，所以文中提到的 Qt 5 行为笔者没有在 Qt 5 上编译验证过，它们以文档的说法为准。

## 官方文档参考

兼容模块的定位与 `QTextCodec` 的现状，笔者按 [Qt 文档 · QTextCodec](https://doc.qt.io/qt-6/qtextcodec.html)（该页笔者打开看过）与 [Qt 迁移指南](https://doc.qt.io/qt-6/portingguide.html)（该页笔者打开看过）核对，行为基线是 Qt 6.9.1 的源码与文档，对照实验笔者在 Qt 6.12.0（Linux）上完成。

- [Qt 文档 · QTextCodec](https://doc.qt.io/qt-6/qtextcodec.html)：该类如今住在 Qt5Compat 模块里，CMake 的接入写法在该页头部。
- [Qt 迁移指南](https://doc.qt.io/qt-6/portingguide.html)：Qt 5.15 起点、过时宏与 `QTextStream::setCodec()` 的移除说明。
- `QRegExp`、`QStringRef` 的源码住处与 `QDesktopWidget` 的缺席，笔者核对的是 qt_src/qt6.9.1 里 qt5compat 与 qtbase 的源码树。
