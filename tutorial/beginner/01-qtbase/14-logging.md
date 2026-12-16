---
title: "日志"
description: "说实话，我刚开始学 Qt 的时候，真的不喜欢写日志。那时候我总觉得「反正有断点可以调试，为什么要费劲打日志？」。直到有一天，我在现场调试一个客户的随机崩溃问题，那个崩溃在开发环境死活复现不出来，而客户环境又不能随便断点调试。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# 日志


## 1. 前言 - 调试离不开日志

说实话，我刚开始学 Qt 的时候，真的不喜欢写日志。那时候我总觉得「反正有断点可以调试，为什么要费劲打日志？」。直到有一天，我在现场调试一个客户的随机崩溃问题，那个崩溃在开发环境死活复现不出来，而客户环境又不能随便断点调试。那一刻我才真正明白，日志是程序员的「黑匣子」。

Qt 提供了一套完整的日志系统，从最简单的 `qDebug()` 到工程级的 `QLoggingCategory`，可以满足从快速调试到生产环境监控的所有需求。而且 Qt 的日志系统设计得很聪明——它可以在编译时完全移除调试输出，不占用任何运行时开销。这一点对发布版本的性能优化来说太重要了。

我们在实际开发中，日志不仅仅是调试工具，更是系统运行状态的「心电图」。良好的日志习惯可以在问题发生时帮助你快速定位，也能让你在分析用户问题时多一份底气。

## 2. 环境说明

本文档基于 Qt 6.x 编写，所有示例代码和 API 调用都已验证兼容 Qt 6.2+ 版本。Qt 6 在日志系统上与 Qt 5 基本保持兼容，但有一些细微改进，比如 `QLoggingCategory` 的默认行为有所调整，日志规则文件的解析也更加严格。不过如果你从 Qt 5 迁移过来，几乎不需要修改任何代码。另外，Qt 的日志系统在所有平台上都是一致的，无论是 Windows、Linux 还是 macOS，日志 API 的行为完全相同，你写一次代码就能在所有平台上用同样的方式调试。

## 3. 核心概念讲解

### 3.1 基础日志宏 - qDebug/qWarning/qCritical

Qt 提供了一组简单的宏用于输出不同级别的日志信息。这些宏的设计初衷是让你快速输出调试信息，而不需要任何复杂的配置。

最基础的是 `qDebug()`，用于输出调试信息：

```cpp
qDebug() << "用户登录成功，用户ID:" << userId;
qDebug() << "当前配置项数量:" << configList.size();
```

`qDebug()` 的使用方式和 C++ 的 `std::cout` 非常相似，支持链式调用和多种类型的自动转换。Qt 内置的大部分类型都可以直接输出，包括 `QString`、`QByteArray`、`QList` 等容器。

当你需要输出警告信息时，使用 `qWarning()`：

```cpp
qWarning() << "配置文件不存在，将使用默认配置";
qWarning() << "网络请求超时，URL:" << url;
```

`qWarning()` 会输出带有「warning」标识的日志，通常用于那些程序可以继续执行但需要关注的情况。对于更严重的错误，使用 `qCritical()`：

```cpp
qCritical() << "数据库连接失败，程序无法继续";
qCritical() << "内存不足，无法分配" << size << "字节";
```

`qCritical()` 表示严重的错误情况，但程序仍然可以继续运行（如果选择的话）。如果错误严重到程序必须立即终止，使用 `qFatal()`：

```cpp
qFatal("检测到关键数据损坏，程序必须终止");
// qFatal 会调用 abort()，程序不会继续执行
```

### 3.2 日志级别与编译时控制

Qt 日志系统的一个强大特性是可以在编译时完全移除特定级别的日志。这对于发布版本的性能优化非常重要——你可以在开发时启用详细的调试日志，而在发布时完全移除它们，不占用任何 CPU 或存储资源。

在 `.pro` 文件中：

```text
DEFINES += QT_NO_DEBUG_OUTPUT   # 移除所有 qDebug
DEFINES += QT_NO_WARNING_OUTPUT # 移除所有 qWarning
DEFINES += QT_NO_INFO_OUTPUT    # 移除所有 qInfo
```

在 CMake 中：

```cmake
target_compile_definitions(MyApp PRIVATE
    QT_NO_DEBUG_OUTPUT   # 发布版本通常会定义这个
)
```

定义这些宏后，相应的日志调用会在编译时被完全移除，就像它们从未存在过一样。这一点比传统的 `#ifdef DEBUG` 包裹日志要优雅得多，因为你的代码保持干净，不需要到处是预处理器指令。

### 3.3 QLoggingCategory - 分类日志

当项目变得复杂之后，所有日志混在一起会很难阅读。你可能想只看网络模块的日志，或者暂时忽略某个模块的冗余输出。这时候就需要 `QLoggingCategory` 登场了。它允许你为不同模块或子系统定义独立的日志类别，每个类别可以单独控制开关和级别。

首先声明一个日志类别：

```cpp
// 在头文件或源文件顶部
Q_LOGGING_CATEGORY(networkLog, "network")
Q_LOGGING_CATEGORY(databaseLog, "app.database")
Q_LOGGING_CATEGORY(uiLog, "ui.performance")
```

`Q_LOGGING_CATEGORY` 宏会创建一个 `QLoggingCategory` 对象，第一个参数是变量名，第二个参数是类别的字符串标识。建议类别名用点号分层，比如 `app.database` 表示应用层的数据库模块。

然后使用这个类别输出日志：

```cpp
qCDebug(networkLog) << "开始连接服务器" << serverUrl;
qCWarning(networkLog) << "连接失败，重试第" << retryCount << "次";
qCCritical(databaseLog) << "数据库查询失败:" << query.lastError();
```

`qCDebug`、`qCWarning`、`qCCritical` 是带类别的日志宏，它们的使用方式和普通日志宏完全一样。

现在回头想想 `qDebug()` 和 `qCDebug(category)` 的本质区别：前者是全局的、无差别的日志输出，后者则把日志绑定到一个命名类别上，让你可以按模块精确控制哪些日志输出、哪些静默。如果你在开发一个有网络、数据库、UI 三个模块的应用，合理的做法是为每个模块定义一个日志类别（比如 `app.network`、`app.database`、`app.ui`），这样在调试网络问题时可以只开网络模块的日志，不会被其他模块的输出淹没。

### 3.4 日志规则与运行时控制

定义了日志类别后，你可以通过多种方式控制它们的输出行为，而不需要重新编译程序。

通过环境变量控制是最直接的方式：

```bash
# 启用所有调试日志
QT_LOGGING_RULES="*.debug=true"

# 只启用 network 模块的调试日志
QT_LOGGING_RULES="network.debug=true;*.debug=false"

# 禁用特定警告
QT_LOGGING_RULES="app.database.warning=false"
```

规则语法是 `类别名.级别=true/false`，其中 `*` 通配符可以匹配所有类别。级别包括 `debug`、`info`、`warning`、`critical`。

也可以通过代码控制：

```cpp
// 启用特定类别的调试输出
QLoggingCategory::setFilterRules("network.debug=true");

// 或者直接操作类别对象
if (networkLog().isDebugEnabled()) {
    // 做一些耗时但只在调试时需要的事情
}
```

这种运行时控制能力让你在现场调试时可以临时启用某些模块的详细日志，而不需要重新编译或重启整个系统。对于一些难以复现的 bug，这种能力是救命稻草。

### 3.5 自定义日志格式

Qt 默认的日志格式已经很好用了，但有时候你可能想要自定义，比如添加时间戳、线程 ID，或者改变输出颜色。Qt 6 允许你安装自定义的消息处理器：

```cpp
// 自定义消息处理器
void myMessageHandler(QtMsgType type, const QMessageLogContext &context, const QString &msg) {
    QByteArray localMsg = msg.toLocal8Bit();
    const char *file = context.file ? context.file : "";
    const char *function = context.function ? context.function : "";

    QString timestamp = QDateTime::currentDateTime().toString("hh:mm:ss.zzz");
    QString threadId = QString::number(quintptr(QThread::currentThreadId()));

    switch (type) {
    case QtDebugMsg:
        fprintf(stderr, "[%s][%s][DEBUG] %s (%s:%u, %s)\n",
                timestamp.toUtf8().constData(),
                threadId.toUtf8().constData(),
                localMsg.constData(), file, context.line, function);
        break;
    case QtWarningMsg:
        fprintf(stderr, "[%s][%s][WARN] %s (%s:%u)\n",
                timestamp.toUtf8().constData(),
                threadId.toUtf8().constData(),
                localMsg.constData(), file, context.line);
        break;
    case QtCriticalMsg:
        fprintf(stderr, "[%s][%s][CRITICAL] %s\n",
                timestamp.toUtf8().constData(),
                threadId.toUtf8().constData(),
                localMsg.constData());
        break;
    case QtFatalMsg:
        fprintf(stderr, "[%s][%s][FATAL] %s\n",
                timestamp.toUtf8().constData(),
                threadId.toUtf8().constData(),
                localMsg.constData());
        break;
    }
}

int main(int argc, char *argv[]) {
    // 安装自定义消息处理器
    qInstallMessageHandler(myMessageHandler);

    // ... 其他代码
}
```

这个自定义处理器会在每个日志输出时被调用，让你完全控制日志的格式和去向。

### 3.6 日志输出到文件

在实际应用中，你可能想要把日志保存到文件而不仅仅是控制台。这同样可以通过自定义消息处理器实现：

```cpp
 QFile *logFile = nullptr;

void fileMessageHandler(QtMsgType type, const QMessageLogContext &context, const QString &msg) {
    if (!logFile) return;

    QString timestamp = QDateTime::currentDateTime().toString("yyyy-MM-dd hh:mm:ss.zzz");
    QString level;

    switch (type) {
    case QtDebugMsg:    level = "DEBUG"; break;
    case QtInfoMsg:     level = "INFO"; break;
    case QtWarningMsg:  level = "WARN"; break;
    case QtCriticalMsg: level = "CRITICAL"; break;
    case QtFatalMsg:    level = "FATAL"; break;
    }

    QString category = context.category ? context.category : "default";

    QTextStream stream(logFile);
    stream << QString("[%1][%2][%3] %4\n")
                  .arg(timestamp)
                  .arg(category)
                  .arg(level)
                  .arg(msg);
    stream.flush();
}

int main(int argc, char *argv[]) {
    logFile = new QFile("app.log");
    logFile->open(QIODevice::Append | QIODevice::Text);
    qInstallMessageHandler(fileMessageHandler);

    // ...
}
```

这样你就有了一个持久化的日志文件，可以用于事后分析和问题追踪。

### 3.7 使用 QLoggingCategory 的代码填空

下面是一个使用 `QLoggingCategory` 的代码片段，补全关键部分就能跑：

```cpp
// 声明一个名为 "app.network" 的日志类别
Q_LOGGING_CATEGORY(networkLog, "app.network");

void NetworkManager::connectToServer(const QUrl &url) {
    qCDebug(networkLog) << "正在连接服务器:" << url;

    bool success = doConnect(url);

    if (!success) {
        qCWarning(networkLog) << "连接失败，将在" << retryInterval << "毫秒后重试";
    }
}
```

第一个空填类别变量名 `networkLog`，第二个空填类别字符串标识 `"app.network"`，后续引用时统一使用变量名。

## 4. 踩坑预防

日志系统虽然用起来简单，但实际工程中有几个性能相关的坑值得注意。

第一个是性能敏感路径的日志输出。如果你在一个循环里每条记录都打一条 debug 日志，即使发布版本通过宏移除了调试输出，字符串构造和类型转换的代码仍然会被编译进去——`qCDebug(perfLog) << "处理项目:" << item.id << item.name << item.data` 这行代码里，`item.id`、`item.name` 这些参数的求值是逃不掉的。所以频繁调用的地方要慎重，日志应该打在循环外面，记录一下总数和耗时就够了。

第二个坑更隐蔽：如果你在日志语句里放了一个有副作用的表达式，比如 `qCDebug(dbLog) << "当前所有订单:" << getAllOrders()`，即使日志被禁用，`getAllOrders()` 仍然会被调用。这个函数可能触发一次数据库查询，白白浪费性能。正确的做法是先检查日志级别：

```cpp
if (dbLog().isDebugEnabled()) {
    qCDebug(dbLog) << "当前所有订单:" << getAllOrders();
}
```

这样当日志禁用时，`getAllOrders()` 根本不会执行。

第三个坑是信号槽里的日志。高频场景下，如果你在数据接收回调里把整个数据包转成 hex 字符串然后输出，大块数据的 hex 转换和输出会阻塞线程，可能导致消息队列积压甚至死锁。大数据要截断，只输出必要信息——比如只打印前 128 字节的 hex 和总长度，既够调试用又不会拖垮性能。

最后一个容易被忽略的细节是日志类别命名。不要用 `debug`、`info`、`warning`、`critical` 这种保留名作为类别名，也不要用 `qt` 前缀，这些会和 Qt 内部的类别冲突，导致日志规则无法正确生效或产生意外行为。用你自己的应用名作为前缀是最安全的做法，比如 `app.network`、`myapp.database`。

## 5. 练习项目

我们要做一个小型的日志管理系统，既有实用性又能练手。功能是创建一个命令行程序，程序启动时创建日志文件（文件名包含当前日期），定义至少三个不同的日志类别（如 `main`、`worker`、`network`），支持通过命令行参数控制不同模块的日志级别（如 `--verbose=network,worker`），日志输出同时写入控制台和文件，并实现日志文件轮转（单个文件不超过 1MB，自动创建新文件）。

完成标准：你的程序应该能正确解析命令行参数、按类别输出不同级别的日志、日志文件格式统一清晰、文件轮转逻辑正确，代码结构良好，没有内存泄漏或性能问题。

几个提示：使用 `qInstallMessageHandler` 实现同时输出到控制台和文件，命令行参数可以用 `QCommandLineParser` 解析，文件轮转可以在写入前检查当前文件大小超过限制就关闭当前文件并创建新文件，考虑使用 `QElapsedTimer` 在每条日志中加入时间戳，日志规则可以通过 `QLoggingCategory::setFilterRules` 设置。

## 6. 官方文档参考

- [Qt 文档 · QLoggingCategory](https://doc.qt.io/qt-6/qloggingcategory.html) —— QLoggingCategory 类的完整 API 文档，包含所有方法和枚举
- [Qt 文档 · QtGlobal (QtLogging)](https://doc.qt.io/qt-6/qtglobal.html#qtlogging) —— Qt 日志相关的全局宏和函数定义
- [Qt 文档 · QMessageLogger](https://doc.qt.io/qt-6/qmessagelogger.html) —— 消息日志记录器的详细说明
- [Qt 文档 · QDebug](https://doc.qt.io/qt-6/qdebug.html) —— QDebug 类的使用方法和流式输出
- [Qt 文档 · Debugging Techniques](https://doc.qt.io/qt-6/debug.html) —— Qt 调试技术的综合指南，包含日志和其他调试工具

---

到这里，Qt 日志系统的基础你应该已经掌握了。记住几个核心点：用 `QLoggingCategory` 做好日志分类、性能敏感路径慎用日志、发布版本通过宏移除调试输出。这些足够你应对绝大多数开发场景了。接下来我们可以去看看 Qt 的正则表达式和文本处理，或者继续深入国际化和插件系统。你决定。

## 进阶：日志进阶：自定义处理器与分类过滤


### 1. 前言 / 日志系统是生产环境的眼睛

入门篇我们聊了 qDebug/qWarning/qCritical 的基本用法和 QLoggingCategory 的概念。说实话，开发阶段 `qDebug() << "value:" << x` 确实够用了。但到了生产环境，你需要的是：日志写入文件而不是控制台、按模块分类过滤日志级别、日志文件自动轮转防止撑爆磁盘、关键操作的审计日志单独存储——这些入门篇一个都没提到。

我之前在一个 7x24 运行的数据采集系统里踩过一个坑：qDebug 输出全部写到 stdout，被 systemd 收集到了 journal 里，一个月后 journal 文件占了 50GB。更离谱的是排查问题时发现关键错误信息被大量调试日志淹没了，grep 了半天才找到。后来实现了分级日志 + 文件轮转 + 分类过滤，问题才彻底解决。

### 2. 环境说明

本篇基于 Qt 6.5+，CMake 3.26+，C++17 标准。日志相关类（QLoggingCategory）和函数（qDebug/qInstallMessageHandler）属于 QtCore 模块。示例只依赖 QtCore，控制台程序即可验证。

### 3. 核心概念讲解

#### 3.1 qInstallMessageHandler——接管所有日志输出

`qInstallMessageHandler` 允许你安装一个自定义的消息处理函数，接管 Qt 所有日志通道（qDebug、qWarning、qCritical、qFatal）的输出。这是实现自定义日志系统的入口点。

```cpp
void customMessageHandler(QtMsgType type, const QMessageLogContext& context,
                           const QString& msg)
{
    // 根据 type 决定日志级别
    const char* level = "UNKNOWN";
    switch (type) {
    case QtDebugMsg:    level = "DEBUG"; break;
    case QtInfoMsg:     level = "INFO"; break;
    case QtWarningMsg:  level = "WARN"; break;
    case QtCriticalMsg: level = "ERROR"; break;
    case QtFatalMsg:    level = "FATAL"; break;
    }

    // context 包含文件名、行号、函数名
    fprintf(stderr, "[%s] [%s:%u] %s\n",
            level, context.file, context.line,
            msg.toLocal8Bit().constData());
}

// 安装自定义处理器
qInstallMessageHandler(customMessageHandler);
```

QMessageLogContext 提供了日志调用的位置信息：file（文件名）、line（行号）、function（函数名）、category（日志分类）。这些信息在 Release 构建中默认不可用——需要定义 `QT_MESSAGELOGCONTEXT` 宏才能在 Release 中保留位置信息。

#### 3.2 QLoggingCategory——按模块分类控制日志级别

QLoggingCategory 允许你为不同的模块或子系统定义独立的日志分类，每个分类可以独立控制是否输出 Debug/Info/Warning/Critical 级别的日志。

```cpp
// 在头文件中声明分类
Q_DECLARE_LOGGING_CATEGORY(networkLog)
Q_DECLARE_LOGGING_CATEGORY(databaseLog)

// 在 cpp 文件中定义分类
Q_LOGGING_CATEGORY(networkLog, "network")
Q_LOGGING_CATEGORY(databaseLog, "database")

// 使用分类日志
qCDebug(networkLog) << "Sending request to" << url;
qCInfo(databaseLog) << "Query executed in" << elapsed << "ms";
```

日志分类的级别可以在运行时通过环境变量或配置文件控制：

```bash
# 只输出 network 分类的 debug 及以上级别
QT_LOGGING_RULES="network.debug=true"
# 关闭所有 debug 级别
QT_LOGGING_RULES="*.debug=false"
# 组合规则
QT_LOGGING_RULES="network.debug=true;database.warning=true"
```

#### 3.3 日志文件轮转——防止日志撑爆磁盘

生产环境中日志文件必须自动轮转——当文件大小或时间达到阈值时，关闭当前文件，创建新文件继续写入。Qt 本身不提供日志轮转功能，你需要在自定义消息处理器中实现。

常见的轮转策略有两种：按大小轮转（单文件超过指定大小后切换）和按时间轮转（每天一个文件）。按大小轮转适合日志量不确定的场景，按时间轮转适合需要按日期查找日志的场景。

#### 3.4 结构化日志——方便日志分析工具解析

结构化日志将日志信息格式化为机器可解析的格式（如 JSON），方便 ELK Stack、Splunk 等日志分析工具索引和检索。

```cpp
void structuredLogHandler(QtMsgType type, const QMessageLogContext& context,
                           const QString& msg)
{
    QJsonObject log;
    log["level"] = levelToString(type);
    log["message"] = msg;
    log["file"] = QString(context.file);
    log["line"] = context.line;
    log["function"] = QString(context.function);
    log["timestamp"] = QDateTime::currentDateTime().toIso8601String();

    QJsonDocument doc(log);
    fprintf(stderr, "%s\n", doc.toJson(QJsonDocument::Compact).constData());
}
```

现在有一道调试题。下面这段日志处理器代码有什么问题？

```cpp
void myHandler(QtMsgType type, const QMessageLogContext& ctx, const QString& msg)
{
    QFile file("app.log");
    file.open(QIODevice::Append);
    file.write(msg.toUtf8());
    file.close();
}
```

问题在于：每次日志调用都打开和关闭文件，性能极差。如果每秒 1000 条日志，就是每秒 1000 次 open/write/close 系统调用。解决方案是保持文件打开状态（用静态变量或 RAII 包装），只在轮转时关闭旧文件打开新文件。

### 4. 踩坑预防

第一个坑是 Release 构建中 QMessageLogContext 的文件名和行号为空。默认情况下 Release 构建会移除这些信息以减少二进制体积。后果是生产日志没有位置信息，排查问题时无法定位到具体代码行。解决方案是在 CMake 中为目标添加 `QT_MESSAGELOGCONTEXT` 定义：`target_compile_definitions(myapp PRIVATE QT_MESSAGELOGCONTEXT)`。

第二个坑是日志处理器中的死循环。如果你在自定义消息处理器中调用了任何可能触发 Qt 日志的函数（比如 QString 的 arg() 在某些错误情况下会触发 qWarning），就会形成无限递归。后果是栈溢出崩溃。解决方案是在消息处理器中只使用 C 标准库函数（fprintf、fwrite）和原始字节数组，不要调用任何 Qt 函数。

第三个坑是日志文件权限问题。在 Linux 上，如果你的程序以 systemd 服务运行，日志文件需要正确的权限设置。如果文件由 root 创建但你的程序以非 root 用户运行，后续写入会失败。后果是日志静默丢失。解决方案是在程序启动时检查日志文件的权限和所有者，或者用 umask 控制文件创建权限。

### 5. 练习项目

练习项目：分级日志框架。实现一个支持文件输出、分类过滤和大小轮转的日志框架。

具体要求是：LogManager 类在程序启动时安装自定义消息处理器，日志按级别写入不同文件（debug.log、error.log），支持 QLoggingCategory 按模块过滤，单个文件超过 10MB 自动轮转（保留最近 5 个文件）。完成标准是日志格式统一（时间戳 + 级别 + 位置 + 消息）、轮转不丢日志、分类过滤可通过环境变量控制。

提示几个关键点：用静态变量保持文件打开状态，轮转时用 rename 而不是 copy+truncate，QLoggingCategory 的规则可以用 QLoggingCategory::setFilterRules 在代码中设置。

### 6. 官方文档参考链接

[Qt 文档 · QLoggingCategory](https://doc.qt.io/qt-6/qloggingcategory.html) -- 日志分类类参考

[Qt 文档 · qInstallMessageHandler](https://doc.qt.io/qt-6/qtglobal.html#qInstallMessageHandler) -- 消息处理器安装函数

[Qt 文档 · Debugging Techniques](https://doc.qt.io/qt-6/debug.html) -- Qt 调试技术总览

---

到这里，日志系统的进阶知识就拆完了。自定义消息处理器、分类过滤、文件轮转、结构化输出——这些是让日志系统从「能用」变成「好用」的关键。下一篇我们来看正则表达式进阶。
