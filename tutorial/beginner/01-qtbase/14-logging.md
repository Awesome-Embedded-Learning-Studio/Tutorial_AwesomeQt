---
title: "日志：级别、类别与消息处理器"
description: "qCDebug 关掉时参数还执行不执行，QT_NO_DEBUG_OUTPUT 在编译期做了什么，发布构建里文件名和行号为什么是空的，类别名和过滤规则的写法，消息处理器怎么装。行为对照 Qt 6.9.1 源码。"
classes:
  - QLoggingCategory
  - QMessageLogger
  - QMessageLogContext
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# 日志：级别、类别与消息处理器

日志是您在程序外面看程序里面的一扇窗，Qt 把它分成了两层：`qDebug`、`qInfo`、`qWarning`、`qCritical`、`qFatal` 这组宏管级别，`QLoggingCategory` 管的是类别，您给每个模块起一个名字，就能单独开关它的输出。咱们的示例里两个层是叠着用的，您也可以只用级别这一层。

您建一个类别用 `Q_LOGGING_CATEGORY`，输出的时候在普通宏的前面加一个 `C` 就行：

```cpp
#include <QDebug>
#include <QLoggingCategory>

Q_LOGGING_CATEGORY(networkLog, "app.network")

void connectToServer(const QUrl &url) {
    qCDebug(networkLog) << "开始连接服务器" << url;
    qCWarning(networkLog) << "连接失败，重试第" << retryCount << "次";
}
```

## qCDebug 关掉时，参数一行都不执行

您在一段性能敏感的循环里写了 `qCDebug(perfLog) << item.id << item.name`，它在发布版里被规则关掉了，您可能担心参数还是会被求值。咱们展开宏看，`qCDebug` 其实是一个 for 循环，循环头里做的头一件事就是检查类别开没开（`qloggingcategory.h:153–155`），类别关着的时候循环体一次也不进，所以 `<<` 后面的参数整个不执行。文档在 `qCDebug` 的说明里也写了同一句话，输出关闭时您的参数就不会被处理（`qloggingcategory.cpp:400–401`）。

```cpp
#define QT_MESSAGE_LOGGER_COMMON(category, level) \
    for (QLoggingCategoryMacroHolder<level> qt_category((category)()); qt_category; \
         qt_category.control = false) \
        QMessageLogger(QT_MESSAGELOG_FILE, QT_MESSAGELOG_LINE, \
                       QT_MESSAGELOG_FUNC, qt_category.name())
```

`qt_category` 的真假来自成员 `control`，您构造它的时候，它按级别调 `isDebugEnabled()` 一类的检查把自己设好（`qloggingcategory.h:63–67`、`qloggingcategory.h:74–86`）。它是假的话 `operator bool` 返回 false，循环就被跳过了（`qloggingcategory.h:89`）。

不带类别的 `qDebug` 不一样，它没有循环头可以拦您的参数，求值的过程也躲不开。您写下的 `qDebug` 展开成 `QMessageLogger(...).debug`（`qlogging.h:165–169`），流对象是照建不误的，`<<` 后面的参数每一次都会求值。所以昂贵的日志参数，您要么搬进带类别的宏，要么自己用 `if` 把它包起来：

```cpp
if (mainLog().isDebugEnabled()) {
    qCDebug(mainLog) << "当前所有订单:" << getAllOrders();
}
```

## 编译期把日志整句去掉

运行时关掉只是不输出而已，您想让这些代码干脆不进二进制，不过要在编译时定义宏。定义了 `QT_NO_DEBUG_OUTPUT` 之后，您的 `qDebug` 被重新定义成 `while (false) QMessageLogger().noDebug`（`qlogging.h:171–176`），整个语句就永远不执行了。而 `qInfo` 和 `qWarning` 分别归 `QT_NO_INFO_OUTPUT` 和 `QT_NO_WARNING_OUTPUT` 管（`qlogging.h:177–184`），带类别的宏走的是另一条路，对应级别的模板常量被特化成了 `false`，您的循环头同样进不去（`qloggingcategory.h:92–101`）。

```cmake
target_compile_definitions(MyApp PRIVATE QT_NO_DEBUG_OUTPUT)
```

`qCritical` 和 `qFatal` 没有对应的宏，因为程序要靠它们报无法继续的错误，所以它们在任何配置里都给您保留着。

## 发布构建里，文件名和行号是空的

您在发布版里写了个自定义处理器，读 `context.file` 想打出日志的位置，读到的是空指针，行号也成了 0。原因在于位置信息是由三个宏提供的，而且默认只有在调试构建里才打开，咱们没定义 `QT_NO_DEBUG` 的时候 `QT_MESSAGELOGCONTEXT` 生效，三个宏会把 `__FILE__`、`__LINE__` 和函数名填进您的上下文，定义了 `QT_NO_DEBUG` 的话，这些值在您的程序里全变成空指针和 0（`qlogging.h:147–163`）。

您想在发布版里保留位置，就要显式把 `QT_MESSAGELOGCONTEXT` 定义回您的构建里，代价是您的二进制里多出一堆路径字符串：

```cmake
target_compile_definitions(MyApp PRIVATE QT_MESSAGELOGCONTEXT)
```

## 类别出厂全开，qt 打头的调试默认关

咱们用 `Q_LOGGING_CATEGORY` 建的类别，出厂的状态就是 debug、warning、critical 全开（`qloggingcategory.cpp:172–185`），构造函数里那个 `0x01010101` 就是把三个开关位一起置真的写法。所以您的示例程序一行规则不设，`qCDebug` 的输出也照出。

Qt 自己内部的类别是另一个待遇：名字叫 `qt` 或者以 `qt.` 开头的类别，它的 debug 位在默认过滤器里被硬性关掉（`qloggingregistry.cpp:444–463`），您要用 `QT_LOGGING_RULES` 才能把它重新打开。给自己的类别起名时，您要避开 `debug`、`info`、`warning`、`critical` 这些词（`qloggingcategory.cpp:51` 的说明里点了名），用您的应用名加模块名分层，您会得到 `app.network`、`app.database` 这样的名字。

## 过滤规则从哪来，分号只有环境变量认

您想不重编译就开关某一类日志，Qt 给了四条路，它们都汇进同一套规则：`QT_LOGGING_RULES` 环境变量、`QT_LOGGING_CONF` 指到的配置文件、Qt 安装和应用数据目录下的 `qtlogging.ini`，还有代码里的 `QLoggingCategory::setFilterRules()`。规则的写法您照 `类别.级别=true/false` 来，`*` 在您的规则里当通配符用。多条规则并用的时候，只有环境变量那一路是认分号的，因为环境变量在解析前把分号统一换成了换行（`qloggingregistry.cpp:292`），而 `setFilterRules()` 交给一个按行解析的解析器（`qloggingregistry.cpp:373–380`），分号留在里面就坏了，您的整串规则一条也进不去。

咱们在 6.12 上把一串带分号的规则交给 `setFilterRules()`，输出里多了一行提示，您的整串规则一条都没生效：

```text
[qt.core.logging][WARN] Ignoring malformed logging rule: '*.debug=false;app.database.debug=true'
```

您把同一个字符串交给环境变量就没有这个问题了，类别开关按您的预期生效：

```bash
QT_LOGGING_RULES='*.debug=false;app.database.debug=true'
```

规则和类别的匹配是逐条过一遍的，后面匹配上的规则会推翻前面的结果（`qloggingregistry.cpp:468–476`），所以您把宽的 `*.debug=false` 放在前，窄的 `app.database.debug=true` 放在后，窄的规则说了算。多个来源的规则也叠着算，环境变量里的排在最后。

## 消息处理器要装一次，也要防自己递归

日志的去向归消息处理器管，默认的那个按您的操作系统把消息送进不同的出口（`qlogging.cpp:2216–2221`）。您调 `qInstallMessageHandler()` 换成自己的函数，它能拿到级别、类别和您的消息全文，返回值是前一个处理器的指针，您传 `nullptr` 就恢复了默认（`qlogging.cpp:2357–2363`）：

```cpp
QtMessageHandler old = qInstallMessageHandler(fileHandler); // 换上自己的
// ...
qInstallMessageHandler(old); // 或者传 nullptr 回默认
```

处理器可能同时被您的多个线程调用，文档要求它是可重入的，所以写文件这样的共享出口您要自己加锁（`qlogging.cpp:2229–2232`）。处理器里再调 Qt 的日志函数也不怕无限递归，`qt_message_print` 进来时拿了把重入锁，拿不到就把您的消息降级写到标准错误（`qlogging.cpp:2108–2120`）。不过您在处理器里别调任何可能再打日志的 Qt 函数，只用 `fprintf`、`fwrite` 这类 C 标准库函数对您最稳。

`qFatal` 走完了处理器之后才终止程序：`qt_message_output` 把消息交给处理器，随后发现了 fatal 级别就调 `qt_message_fatal` 结束（`qlogging.cpp:2153–2159`），所以您能在崩溃前把最后一条日志写进文件。咱们示例的处理器里自己调了一次 `abort()`，那是为了演示，您的处理器不写这句，Qt 也会替您终止。

## 不换处理器也能改格式，qSetMessagePattern

您只是嫌默认的格式缺了时间戳，而您又不想写整个处理器，用 `qSetMessagePattern()` 就够了，它改的是默认处理器的输出，占位符支持您要的时间、类别、文件、行号这些字段。运行时您也能用 `QT_MESSAGE_PATTERN` 环境变量改（`qlogging.cpp:2340–2342`），环境变量的设置压过代码里的：

```cpp
qSetMessagePattern("[%{time hh:mm:ss.zzz}][%{category}] %{message}");
```

装了自己的处理器之后，格式就归您自己定了，想用回默认的拼装逻辑，您在处理器里调 `qFormatLogMessage()` 就行（`qlogging.cpp:2234–2235` 的说明）。

## 跑一跑配套的工程

入门示例是咱们准备的控制台程序，它建了四个类别，把基础宏、分类日志、级别检查、网络与数据库的模拟模块、两个工作线程依次过了一遍，日志同时进终端和一个按日期命名的文件。

```bash
cmake -S src/examples/beginner/01-qtbase/14-logging-beginner -B build/14-logging-beginner
cmake --build build/14-logging-beginner
./build/14-logging-beginner/14-logging-beginner
```

您会看到每行的日志都带着时间戳、线程号、类别和级别：

```text
[2026-12-17 16:07:21.419][76d85eed3a40][app.network][DEBUG] 开始连接服务器: "https://example.com/api"
[2026-12-17 16:07:21.419][76d85eed3a40][app.network][WARN ] 连接失败，这是第 1 次重试
[2026-12-17 16:07:21.519][76d85b73a6c0][app.main][DEBUG] 工作线程 "Worker-1" 处理任务 1
```

时间戳是您跑的那一刻，线程号您机器上打出来是几就是几，日期能对上是因为示例的处理器的格式是固定的。

有两个现象值得您留意。头一个是启动时的警告 `QCommandLineParser: option already added: "v"`：示例用 `addVersionOption()` 注册了 `-v`，随后又给自己的 `--verbose` 也注册了一个 `v`，短名遇上了重复，Qt 提醒了一声，您的两个长选项照常能用。另一个是日志文件默认落在您运行命令的目录里，名字带当天的日期，您换一天跑就会多出一个新文件。

您带上规则再跑一次，就能看到上一节的过滤生效：

```bash
QT_LOGGING_RULES='*.debug=false;app.database.debug=true' \
./build/14-logging-beginner/14-logging-beginner
```

debug 级别的行全没了，只剩 `app.database` 的 debug 还在，示例里两处 `isDebugEnabled()` 的检查也分别走进了禁用的分支，您对着输出一眼就能对上。

## 另见

- [速查：日志](/cheatsheet/01-qtbase/14-logging)，各级别宏、分类日志和过滤规则的速查卡。
- [手册：多线程](/beginner/01-qtbase/09-multithreading)，QThread、线程池和 QtConcurrent 的分工，示例里两个工作线程的来历。
- [教程：用分类日志追查只在一台电脑上出现的故障](/gui/18-test-compat-deliver/03-categorized-logging)，QLoggingCategory 在现场排查里的用法。
- [教程：现场报警的确认、恢复与记录，别把确认当成故障消失](/gui/20-devices-and-field-data/08-alarm-ack-restore-log)，把日志当记录用时的状态处理。
- [源码分析：qDebug 与 QLoggingCategory 源码拆解](/expert/01-qtbase/14-logging-expert)，本页几处行为的完整源码走读。
- [文档：QLoggingCategory（Qt 6）](https://doc.qt.io/qt-6/qloggingcategory.html)，[QDebug](https://doc.qt.io/qt-6/qdebug.html)，[QMessageLogger](https://doc.qt.io/qt-6/qmessagelogger.html)，[Qt 调试技术](https://doc.qt.io/qt-6/debug.html)。
