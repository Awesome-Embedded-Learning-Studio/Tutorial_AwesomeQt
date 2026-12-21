---
title: "日志 速查"
description: "qDebug 这组级别宏、QLoggingCategory 分类日志、过滤规则和自定义消息处理器的写法，笔者按用法逐个讲。"
classes:
  - QLoggingCategory
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# 日志 速查

日志的 API 分成两级，您日常接的是 `qDebug`、`qInfo`、`qWarning`、`qCritical` 这组级别宏，模块多了再上 `QLoggingCategory` 按类别开关。笔者在本页按用法把创建、分类、规则和自定义处理器的写法讲一遍，这些表现背后的机制都在手册页里。

## 各级别的宏，按严重程度挑一个用

您要输出一条日志，就按严重程度在五个宏里挑：调试信息您用 `qDebug`，普通的进展用 `qInfo`，可以继续但要关注的情况您用 `qWarning`，严重的错误用 `qCritical`，而 `qFatal` 只给程序活不下去的情形，它走完处理器就让程序终止了：

```cpp
qDebug() << "用户登录成功，用户ID:" << userId;
qWarning() << "配置文件不存在，将使用默认配置";
qCritical() << "数据库连接失败";
```

写法和 `std::cout` 一样是链式的，Qt 内置的类型您都能直接接在后面。默认的类别不带名字，您在输出里看到的类别就是 `default`。

## 分类日志：Q_LOGGING_CATEGORY 和 qCDebug

您给一个模块建类别，就用 `Q_LOGGING_CATEGORY` 定好您的变量名和字符串名，输出时用带 `C` 的宏：

```cpp
Q_LOGGING_CATEGORY(networkLog, "app.network")

qCDebug(networkLog) << "开始连接服务器" << url;
qCWarning(networkLog) << "连接失败，重试第" << retryCount << "次";
```

类别名建议您用应用名加模块名分层，您会得到 `app.network`、`app.database` 这样的名字，`debug`、`info`、`warning`、`critical` 这些级别的词您要避开，名字您也别拿 `qt` 开头。类别关着的时候，`qCDebug` 后面的参数一行都不执行，所以昂贵的参数放在带类别的宏里比放在 `qDebug` 里划算。

## 运行时开关类别：QT_LOGGING_RULES 和 setFilterRules

您想不重编译就开关某类日志，就在您的环境变量里写规则，格式您照 `类别.级别=true/false` 来写，`*` 是当通配符用的：

```bash
# 全部类别关掉 debug
QT_LOGGING_RULES='*.debug=false'
# 全关 debug，只留 app.database 的
QT_LOGGING_RULES='*.debug=false;app.database.debug=true'
```

代码里等价的写法是 `QLoggingCategory::setFilterRules("*.debug=false")`，不过代码这一路不认分号，您要一条一行地写或者用换行隔开，只有环境变量那一路是认分号分隔的。您想判断某类日志开没开，`networkLog().isDebugEnabled()` 就是干这个的，为真再构造您的昂贵参数。

## 编译期移除日志：QT_NO_DEBUG_OUTPUT

发布版您想让调试输出连代码都不进二进制，就给您的目标加编译定义：

```cmake
target_compile_definitions(MyApp PRIVATE
    QT_NO_DEBUG_OUTPUT    # 移除 qDebug 和 qCDebug
    QT_NO_INFO_OUTPUT     # 移除 qInfo 和 qCInfo
    QT_NO_WARNING_OUTPUT  # 移除 qWarning 和 qCWarning
)
```

定义了之后相应的调用在您的程序里整体失效，而 `qCritical` 和 `qFatal` 没有对应的开关，任何配置里都给您保留着。

## 自定义格式：qSetMessagePattern

您只想给默认输出加时间戳和类别，装处理器之前用这个就够了：

```cpp
qSetMessagePattern("[%{time hh:mm:ss.zzz}][%{category}] %{message}");
```

占位符您还能用 `%{file}`、`%{line}`、`%{function}`、`%{threadid}`。运行时您想改格式就用 `QT_MESSAGE_PATTERN` 环境变量，它的设置压过代码里的。

## 日志写进自己的去处：qInstallMessageHandler

您要写文件、转 JSON 或者送进采集系统，装一个自己的处理器：

```cpp
void fileHandler(QtMsgType type, const QMessageLogContext &context, const QString &msg) {
    FILE *out = stderr; // 换成您打开的日志文件也行
    fprintf(out, "[%s][%s] %s\n", context.category, levelName(type),
            msg.toUtf8().constData());
    fflush(out);
}

qInstallMessageHandler(fileHandler);
```

处理器可能被您的多个线程同时调用，共享的出口您要自己加锁。处理器里您别调 Qt 的日志函数，只用 `fprintf`、`fwrite` 这类 C 标准库函数对您最稳。`qInstallMessageHandler(nullptr)` 恢复的是默认处理器，返回值是您换下来的处理器。

## 速览

| 需求 | 写法 |
| --- | --- |
| 调试、信息、警告、错误、致命 | `qDebug` `qInfo` `qWarning` `qCritical` `qFatal` |
| 按模块开关 | `Q_LOGGING_CATEGORY` 加 `qCDebug` 等带 `C` 的宏 |
| 运行时过滤 | `QT_LOGGING_RULES` 环境变量或 `setFilterRules()` |
| 编译期移除 | `QT_NO_DEBUG_OUTPUT` 等编译定义 |
| 改默认格式 | `qSetMessagePattern()` 或 `QT_MESSAGE_PATTERN` |
| 接管输出去向 | `qInstallMessageHandler()` |

## 另见

- [手册：日志](/beginner/01-qtbase/14-logging)，qCDebug 的参数求值、发布构建里的位置信息和过滤规则从哪来。
- [文档：QLoggingCategory（Qt 6）](https://doc.qt.io/qt-6/qloggingcategory.html)，[QDebug](https://doc.qt.io/qt-6/qdebug.html)。
