---
title: "正则与文本处理"
description: "说实话，在 Qt5 时代我也还在用 QRegExp，毕竟老习惯难改。但后来项目里遇到一个复杂的文本解析需求，正则写了一百多字符，调试起来简直要命。"
current_status:
  title: 待改编为手册
  detail: 您读到的是原教程合并版，尚未按手册格式改写。
  variant: draft
---


# 正则与文本处理


## 1. 前言

说实话，在 Qt5 时代我也还在用 QRegExp，毕竟老习惯难改。但后来项目里遇到一个复杂的文本解析需求，正则写了一百多字符，调试起来简直要命。那时才发现 QRegularExpression 不仅性能更好，语法也更接近现代正则标准，而且早已不是什么"新东西"了——Qt6 里 QRegExp 直接被扔到了 Qt5Compat 模块，这意味着官方已经明确告诉你：别用了。

正则表达式这东西，学会之前觉得玄学，学会之后简直是文本处理的瑞士军刀。无论是验证邮箱格式、从日志中提取 IP 地址，还是批量重命名文件，一行正则能顶几十行 if-else。但正则也因为其"写时爽，读时火"的恶名被人诟病——尤其是那些一长串符号没有注释的魔法字符串，三个月后连你自己都看不懂。

所以这篇入门文章我会尽量把基础打扎实，不仅告诉你怎么写，更重要的是怎么写得能看懂、怎么调试、怎么避免那些坑。我们不会讲所有正则语法——那够写一本书——但会覆盖日常开发中 80% 的场景。

## 2. 环境说明

本文基于 Qt 6.10+，所有示例使用 CMake 3.26+ 构建系统。QRegularExpression 属于 Qt Core 模块，不需要额外链接其他组件。如果你还在使用 QRegExp，现在是时候迁移了——Qt6 中 QRegExp 已被移至 Qt5Compat 模块。

## 3. 核心概念

### 3.1 从 QRegExp 到 QRegularExpression

先说清楚这个历史包袱。QRegExp 是 Qt 早期的产物，它的正则引擎自己实现了一套，功能和性能都有限。QRegularExpression 从 Qt5 引入，底层用的是 PCRE（Perl Compatible Regular Expressions）库，功能更强大，语法更标准，性能也更好。

Qt6 之后，官方直接把 QRegExp 踢出了核心模块。如果你还在用：

```cpp
#include <QRegExp>  // Qt6 下这个头文件不在 Core 里了
```

你需要链接 Qt5Compat 模块，或者直接改用 QRegularExpression。我强烈建议后者，因为早晚会改，不如趁早。

### 3.2 QRegularExpression 基础用法

最简单的用法就是创建一个正则对象，然后用它匹配字符串：

```cpp
#include <QRegularExpression>

// 创建正则对象，匹配数字
QRegularExpression re("\\d+");
if (re.isValid()) {
    qDebug() << "正则表达式有效";
} else {
    qDebug() << "错误:" << re.errorString();
}

// 匹配字符串
QString text = "价格：123元";
QRegularExpressionMatch match = re.match(text);
if (match.hasMatch()) {
    qDebug() << "匹配到:" << match.captured(0);  // "123"
}
```

这里有个细节要注意：正则字符串里的反斜杠需要转义，所以 `\\d+` 实际上是正则引擎看到的 `\d+`（一个或多个数字）。如果你觉得两层反斜杠很烦，可以用 C++11 的原始字符串字面量：

```cpp
QRegularExpression re(R"(\d+)");  // 原始字符串，不需要转义反斜杠
```

说到 QRegularExpression 和 QRegExp 的区别，核心在于两点：底层引擎不同，QRegExp 用的是 Qt 自研引擎，QRegularExpression 用的是 PCRE，后者的语法更标准、功能更完整（比如支持命名捕获组、向前/向后断言等），性能也更好。Qt6 把 QRegExp 移出核心模块已经是很明确的信号了。

### 3.3 匹配模式

`match()` 方法默认是从字符串开头开始查找第一个匹配项，`globalMatch()` 则会找出字符串中所有匹配项。

```cpp
QString text = "abc123def456";
QRegularExpression re("\\d+");

// 单次匹配
QRegularExpressionMatch match1 = re.match(text);
qDebug() << match1.captured(0);  // "123"，第一个匹配

// 全局匹配 - 找所有匹配项
QRegularExpressionMatchIterator it = re.globalMatch(text);
while (it.hasNext()) {
    QRegularExpressionMatch match = it.next();
    qDebug() << match.captured(0);  // 输出 "123" 然后 "456"
}
```

`globalMatch()` 这个方法特别有用，比如从日志里提取所有时间戳、所有 IP 地址这类场景。

我们看一个实际的练习：从文本中提取所有邮箱地址。

```cpp
QString text = "联系我：alice@example.com 或 bob@test.org";
QRegularExpression emailRe(R"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})");
QRegularExpressionMatchIterator it = emailRe.globalMatch(text);
while (it.hasNext()) {
    QRegularExpressionMatch match = it.next();
    qDebug() << "找到邮箱:" << match.captured(0);
}
```

关键方法就是 `globalMatch()` 做全局迭代、`it.hasNext()` 判断是否还有下一个匹配、`match.captured(0)` 取完整的匹配文本。

### 3.4 捕获组

捕获组是正则表达式最强大的功能之一，允许你从匹配结果中提取特定部分。捕获组用圆括号 `()` 定义：

```cpp
// 匹配日期格式 YYYY-MM-DD
QRegularExpression dateRe(R"((\d{4})-(\d{2})-(\d{2}))");
QString text = "今天是2025-03-17";

QRegularExpressionMatch match = dateRe.match(text);
if (match.hasMatch()) {
    qDebug() << "完整日期:" << match.captured(0);  // "2025-03-17"
    qDebug() << "年份:" << match.captured(1);       // "2025"
    qDebug() << "月份:" << match.captured(2);       // "03"
    qDebug() << "日期:" << match.captured(3);       // "17"
}
```

`captured(0)` 永远是整个匹配的字符串，`captured(1)`、`captured(2)` 依次是各个捕获组。如果你觉得记数字很麻烦，可以给捕获组命名：

```cpp
// 命名捕获组
QRegularExpression dateRe(R"((?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2}))");
QRegularExpressionMatch match = dateRe.match("今天是2025-03-17");

if (match.hasMatch()) {
    qDebug() << "年份:" << match.captured("year");   // 比 captured(1) 清晰多了
    qDebug() << "月份:" << match.captured("month");
    qDebug() << "日期:" << match.captured("day");
}
```

命名捕获组虽然在入门层显得有点"高级"，但我还是强烈推荐一开始就养成这个习惯。一周后你再看代码，`captured("year")` 比 `captured(1)` 友好太多了。

### 3.5 常用正则模式速查

这里列几个开发中常用的模式，建议收藏：

```cpp
// 邮箱地址（简化版）
QRegularExpression emailRe(R"([\w.%+-]+@[\w.-]+\.[a-zA-Z]{2,})");

// IPv4 地址
QRegularExpression ipv4Re(R"((\d{1,3}\.){3}\d{1,3})");
// 注意：这个不验证每个数字是否在 0-255 范围内

// URL（http/https）
QRegularExpression urlRe(R"(https?://[^\s/$.?#].[^\s]*)");

// 手机号（中国大陆，简化版）
QRegularExpression phoneRe(R"(1[3-9]\d{9})");

// 十六进制颜色代码 (#RGB 或 #RRGGBB)
QRegularExpression colorRe(R"(#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}))");

// 匹配空白行（纯空白或空行）
QRegularExpression blankLineRe(R"(^\s*$)");

// 匹配双引号字符串（支持转义）
QRegularExpression quotedStringRe(R"("([^"\\]|\\.)*")");
```

这些模式覆盖了大部分日常文本处理需求。但记住：正则表达式不是万能的，比如解析 HTML/XML 这种结构化文本，用专门的解析器更好。

## 4. 踩坑预防

正则表达式有几个经典的坑，新手几乎都会踩一遍。

第一个是忘记检查正则表达式有效性。`QRegularExpression` 的构造函数不会抛异常——如果你的正则语法写错了（比如括号不匹配），它只是默默变成一个无效对象，后续的匹配全部失败，没有任何明显错误信息。调试的时候你会一脸懵，以为是数据的问题，结果是正则本身就坏了。所以每次创建正则对象后，特别是模式来自用户输入的场景，务必检查 `isValid()`，有问题的话用 `errorString()` 和 `errorOffset()` 拿到具体的错误描述和位置。

第二个坑是混淆「子串匹配」和「全字符串匹配」。`match()` 检查的是字符串中是否包含匹配模式的内容，而不是整个字符串是否完全符合模式。比如你用 `\d{3}-\d{4}` 匹配电话号码，`"我的电话是123-4567，谢谢"` 也会匹配成功，因为字符串里确实包含了这个模式。如果你要验证整个字符串的格式，需要用 `^...$` 锚定首尾，写成 `^\d{3}-\d{4}$`，这样只有全字符串符合格式才算匹配。

第三个坑是贪婪匹配。正则默认是贪婪的，会尽可能多地匹配内容。比如用 `<div>.*</div>` 匹配 `"<div>内容1</div><div>内容2</div>"`，贪婪模式下 `.*` 会一直吃到最后一个 `</div>`，结果一个匹配就把两段 div 都吞进去了。解决方法是在量词后面加 `?` 变成非贪婪模式：`<div>.*?</div>`，这样匹配到第一个 `</div>` 就停下来。需要精确控制匹配范围时，优先用非贪婪量词 `*?`、`+?`、`??`。

我们再看一个调试场景。下面这段代码，程序输出"密码格式错误"，但开发者困惑为什么：

```cpp
QString password = "abc123";
QRegularExpression passwordRe("[A-Za-z0-9]{8,}");  // 至少8位字母数字
if (passwordRe.match(password).hasMatch()) {
    qDebug() << "密码格式正确";
} else {
    qDebug() << "密码格式错误";
}
```

问题出在 `match()` 是子串匹配。`"abc123"` 虽然只有 6 个字符不满足 `{8,}`，但如果你仔细看——实际上 `match()` 在这里确实找不到 8 个连续的字母数字字符，所以返回"格式错误"是正确的行为。但真正的坑在于：如果你把密码换成 `"abc123456789"`（13 个字符），即使外面加了别的字符比如 `"abc123456789!!!"`，`match()` 也会返回成功。这又回到了前面说的：验证完整格式要用 `^...$` 锚定。正则写成 `^[A-Za-z0-9]{8,}$` 才能保证整个密码字符串都符合要求。

## 5. 练习项目

做一个日志分析工具——实现一个简单的命令行程序，可以从日志文件中提取特定信息。功能包括提取所有时间戳、提取所有 IP 地址、统计错误日志数量、根据正则表达式过滤日志行。

完成标准：程序能够读取一个文本格式的日志文件，使用 QRegularExpression 实现上述提取功能，将结果打印到控制台。时间戳格式至少支持两种常见格式（如 `[2025-03-17 10:30:00]` 和 `17/Mar/2025:10:30:00`），IP 地址提取能够识别 IPv4 格式，错误日志通过包含 "ERROR" 或 "WARN" 关键字来识别。

几个提示：用 QFile 和 QTextStream 逐行读取日志文件，为每种格式创建专门的 QRegularExpression 对象，`globalMatch()` 配合循环处理每一行中的多个匹配项，可以用 `QHash<QString, int>` 统计不同错误类型的出现次数，记得检查每个正则对象的 `isValid()`。

## 6. 官方文档参考链接

- [Qt 文档 · QRegularExpression Class](https://doc.qt.io/qt-6/qregularexpression.html) —— QRegularExpression 完整 API 参考，包含所有匹配选项和枚举类型
- [Qt 文档 · QRegularExpressionMatch Class](https://doc.qt.io/qt-6/qregularexpressionmatch.html) —— 匹配结果类，讲解如何访问捕获组和匹配位置

## 进阶：正则进阶：命名捕获与性能分析


### 1. 前言 / 正则表达式的「威力」和「陷阱」只有一线之隔

入门篇我们聊了 QRegularExpression 的基本用法——模式匹配、捕获组、全局搜索。说实话，写几个正则匹配邮箱、提取 URL 确实不难。但当你需要处理复杂文本格式、需要在正则和手动解析之间做性能抉择、需要理解为什么某个正则表达式在处理 100 字符的输入时只要 1ms 但处理 1000 字符的输入时却要 10 秒——入门知识就完全不够了。

我之前在一个日志分析工具里踩过一个经典的坑：用 `(.+)*` 模式匹配一行日志，输入 50 个字符时瞬间完成，输入 60 个字符时直接卡死。这就是正则引擎的灾难性回溯（catastrophic backtracking），也是正则性能分析中最重要的话题。这篇我们把这块知识彻底讲透。

### 2. 环境说明

本篇基于 Qt 6.5+，CMake 3.26+，C++17 标准。QRegularExpression 基于 PCRE2 引擎，支持完整的 Perl 兼容正则语法。所有示例只依赖 QtCore 模块，控制台程序即可验证。

### 3. 核心概念讲解

#### 3.1 命名捕获组——让正则可读可维护

当正则表达式包含多个捕获组时，用数字索引（\1, \2）引用捕获内容容易出错——一旦修改正则添加或删除了分组，所有数字索引都要调整。命名捕获组解决了这个问题。

```cpp
QRegularExpression re(
    R"((?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2}))"
);

auto match = re.match("2026-05-14");
if (match.hasMatch()) {
    QString year = match.captured("year");    // "2026"
    QString month = match.captured("month");  // "05"
    QString day = match.captured("day");      // "14"
}
```

命名捕获组用 `(?<name>pattern)` 语法定义，通过 `match.captured("name")` 引用。这在解析复杂格式（日志行、配置文件、协议报文）时非常有用——每个字段都有语义化的名字，代码可读性大幅提升。

#### 3.2 灾难性回溯——正则性能的第一杀手

正则引擎在匹配失败时会尝试不同的回溯路径。对于某些模式，回溯路径的数量是输入长度的指数函数。最经典的例子是嵌套量词：

```cpp
// 危险模式：嵌套量词导致指数级回溯
QRegularExpression re("(a+)+b");

// 输入 "aaaaaaaaaaaaaaaaaaaac"（20 个 a + 1 个 c）
// 没有 'b' 可以匹配，但引擎会尝试所有可能的 a 分组方式
// 时间复杂度：O(2^n)
```

这个正则在输入长度 20 时可能需要数百万次回溯尝试。输入长度 30 时可能需要等待数分钟。这不是夸张——这是正则引擎的固有行为。

解决方案是使用占有量词（possessive quantifier）或原子分组来阻止不必要的回溯：

```cpp
// 安全：占有量词 a++ 匹配后不回退
QRegularExpression re("(a++)+b");

// 或者用原子分组
QRegularExpression re("(?>(a+)+)b");
```

#### 3.3 JIT 编译——PCRE2 的性能加速

QRegularExpression 支持通过 `setPatternOptions(QRegularExpression::UseUnicodePropertiesOption)` 等选项配置模式，但更重要的是 JIT 编译。从 Qt 6 开始，QRegularExpression 在首次匹配时会自动触发 PCRE2 JIT 编译（如果可用），将正则表达式编译为机器码，后续匹配速度可以提升 2-10 倍。

JIT 编译对简单的正则没有明显的加速效果（编译本身也需要时间），但对复杂正则或在循环中高频调用的正则，加速效果显著。你可以用 `isValid()` 检查正则是否编译成功，但没有直接的 API 检查 JIT 是否启用——它由 PCRE2 库自动管理。

#### 3.4 正则与手动解析的选择

不是所有文本处理都适合用正则。正则的 overhead 在于：编译模式 + 执行匹配 + 构建捕获结果。对于简单的字符分割、前缀检查、单字符查找，QString 的 `split()`、`startsWith()`、`indexOf()` 通常更快。

现在有一道调试题。下面两种实现哪个更快？

```cpp
// 方案 A：正则
QRegularExpression re("\\d+");
auto match = re.match(input);
bool isNumber = match.hasMatch() && match.capturedLength() == input.length();

// 方案 B：手动检查
bool isNumber = !input.isEmpty() && std::all_of(input.begin(), input.end(), [](QChar c) {
    return c.isDigit();
});
```

方案 B 更快。方案 A 需要编译正则 + 执行匹配 + 构建结果对象，开销远大于简单的字符遍历。正则适合模式复杂、可读性重要的场景；手动解析适合简单判断、性能敏感的场景。

### 4. 踩坑预防

第一个坑就是灾难性回溯。前面详细讲过了，但后果必须强调：不是「慢一点」而是「直接卡死」。用户体验是程序完全无响应，只能 kill。解决方案是：避免嵌套量词（`(x+)+` 模式），使用占有量词（`x++`），对用户输入的正则设置匹配超时。

第二个坑是正则表达式编译开销。每次创建 QRegularExpression 对象都会编译正则模式。如果你在循环中创建了 10000 个相同模式的 QRegularExpression 对象，就是 10000 次编译。解决方案是将 QRegularExpression 对象声明为 static 或成员变量，只编译一次。

第三个坑是 Unicode 处理的陷阱。`\w` 默认只匹配 ASCII 字母数字和下划线，不匹配中文字符。如果你的正则需要匹配 Unicode 字符，必须使用 `\p{L}`（任何语言的字母）或设置 `UseUnicodePropertiesOption` 选项。后果是中文用户名验证失败，只报告「格式不正确」。

### 5. 练习项目

练习项目：日志行解析器。用命名捕获组实现一个高性能的日志格式解析器。

具体要求是：解析格式为 `[时间戳] [级别] [模块] 消息` 的日志行，提取每个字段。实现正则和手动解析两个版本，用 QElapsedTimer 对比 100 万行的解析性能。完成标准是命名捕获正确提取所有字段、两个版本结果一致、性能对比报告清晰。

提示几个关键点：用 `(?<name>...)` 命名捕获，static QRegularExpression 避免重复编译，手动解析用 indexOf + mid。

### 6. 官方文档参考链接

[Qt 文档 · QRegularExpression](https://doc.qt.io/qt-6/qregularexpression.html) -- 正则表达式类参考

[Qt 文档 · QRegularExpressionMatch](https://doc.qt.io/qt-6/qregularexpressionmatch.html) -- 匹配结果类

---

到这里，正则表达式的进阶知识就拆完了。命名捕获组的可维护性、灾难性回溯的根因和解决方案、JIT 编译的加速原理——这些知识让你在处理复杂文本时能做出正确的技术选择。
