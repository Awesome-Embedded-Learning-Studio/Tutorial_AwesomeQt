---
title: "QRegularExpression：匹配、捕获和回溯"
description: "写错的正则为什么不当场报错，match 找的是包含还是全等，交替分支的顺序怎么左右结果，\\w 为什么不认汉字，嵌套量词的回溯有多贵，JIT 要不要您手动开。行为对照 Qt 6.9.1 源码。"
classes:
  - QRegularExpression
  - QRegularExpressionMatch
  - QRegularExpressionMatchIterator
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# QRegularExpression：匹配、捕获和回溯

QRegularExpression 管的是正则匹配，您给它一个模式和一段文本，它回来告诉您有没有命中、命中在哪，底下垫的是 PCRE2 引擎。简单的查找和分割用不上它，`QString::indexOf()` 和 `split()` 就够了，校验用户往输入框里敲的东西用的是 `QRegularExpressionValidator`，它底下垫的也是同一个类。

创建它您只要一行，模式您用原始字符串包起来，反斜杠就不用写成两个了：

```cpp
#include <QRegularExpression>

QRegularExpression re(R"((?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2}))");
QRegularExpressionMatch m = re.match("今天是 2025-03-17");
if (m.hasMatch())
    qDebug() << m.captured("year");  // "2025"
```

## 写错的正则不会当场报错

构造函数把括号少写了一半，程序照样是能跑起来的，而头一次的匹配全部失败，咱们容易在这里愣住。原因在于构造的时候只把字符串存了下来，真正的编译推迟到头一次用到它：`isValid()` 和 `match()` 都会调 `compilePattern()`，`pcre2_compile_16()` 的调用就藏在里面（`qregularexpression.cpp:885–915`）。编译失败的时候没有异常，`isValid()` 返回的只是空指针检查（`qregularexpression.cpp:1525–1528`），所以错误文本您要从 `errorString()` 拿（`qregularexpression.cpp:1537–1540`），错在模式里的第几个字符要从 `patternErrorOffset()` 拿（`qregularexpression.h:66`、`qregularexpression.cpp:1571`）。

配套的入门工程里故意构造了两个坏模式，您跑起来看到的是这样：

```text
检测到无效正则表达式！
错误信息: "missing terminating ] for character class"
另一个错误:
错误信息: "\\ at end of pattern"
```

模式如果是用户输进来的，您构造完就要查一次 `isValid()`，坏了就用 `errorString()` 和 `patternErrorOffset()` 把原因和位置报给用户，别等到匹配全部落空了才回头找原因。

## match 找的是包含，验证全等要您自己锚

`match()` 回答的问题是文本里有没有一段东西符合模式，整段符不符合它是没有保证的，所以您要分清楚。入门工程里的电话号码例子，两串文本都过了同一个模式的检查：

```text
验证字符串: "123-4567"
  包含电话号码格式 ✓
验证字符串: "我的电话是123-4567，谢谢"
  包含电话号码格式 ✓
```

因为它默认是从头扫到尾的，任何位置命中就算数（`match()` 的签名在 `qregularexpression.cpp:1587–1596`）。要整段都合格才算数的话，您得用 `^` 和 `$` 把两头都锁上，锚了之后同样的文本就过不了了：

```text
"123-4567" -> 有效 ✓
"我的电话是123-4567，谢谢" -> 无效 ✗
```

多行文本里您还想逐行验证的话，您就开 `MultilineOption`，`^` 和 `$` 于是按每一行的头尾来算（`qregularexpression.h:37`）。只想锚住起点的话，`AnchorAtOffsetMatchOption` 这个匹配选项是给它的（`qregularexpression.h:81`），不过起点它锚得住，而结尾是锚不住的。

## 交替分支的顺序左右着结果

颜色代码的模式想同时收下 `#RGB` 和 `#RRGGBB` 两种写法，咱们要的是都收全，入门工程写的是三位的分支在左、六位的在右，而真跑起来六位的颜色只被吃进去了一半：

```text
颜色代码提取:
   "#ffffff"
   "#000"
   "#FF5"
```

`#FF5733` 出来的是 `#FF5`。交替分支是从左往右试的，`{3}` 分支在 `#FF5733` 的开头就命中了，引擎拿了它就收工，不再去看右边的 `{6}`。入门工程的源码注释里写着支持六位色值，输出是对不上的，差就差在分支的顺序上。您要两种都收全，就把长的分支写在左边，写成 `{6}|{3}` 就好了。

## 贪婪量词把两段 HTML 吃进一个匹配

量词默认是贪婪的，能多吃的地方它就多吃，咱们看同一串文本在这两边的结果。`.*` 一个匹配就吞到了结尾：

```text
贪婪匹配结果:
   "<div>内容1</div><div>内容2</div>"
```

咱们在量词后面加一个 `?`，它就变成懒惰的了，在头一个能停的地方就停：

```text
非贪婪匹配结果:
   "<div>内容1</div>"
   "<div>内容2</div>"
```

`InvertedGreedinessOption`（`qregularexpression.h:39`）能把整个模式里的贪婪和懒惰对调过来，您想让默认懒惰、个别地方才贪婪的话，用它比您到处加 `?` 要整齐。

## 捕获组用名字取，改模式就少动代码

您按编号取组的话，中间插了一个组，后面的编号全要跟着挪，而按名字取就没有这个问题。`captured("year")` 底下拿的是名字查编号（`qregularexpression.cpp:1019`），名字和编号的对应存在模式里。配套工程里咱们用两种写法把同一个日期模式各取了一遍，取到的值是一样的：

```text
年份 (captured 1): "2025"
...
年份: "2025"
```

模式的整体情况有两个函数可以查：`captureCount()` 返回捕获组的个数（`qregularexpression.cpp:1454`），`namedCaptureGroups()` 返回名字的清单（`qregularexpression.cpp:1486`）。清单里装的是 `captureCount() + 1` 个名字，排头的是空串，跟着才是您起的名字，咱们本机实测是空串、`year`、`month`、`day` 排的。

## \w 默认不认汉字

`\w` 在默认的选项下只认 ASCII 的字母、数字和下划线，汉字是不在里头的，咱们拿它写用户名之类的判断就会一直判成不合格：

```text
w-chinese: "abc"
w-unicode: "中文abc"
```

头一行是默认的行为，汉字全被跳过去了。您给模式配上 `UseUnicodePropertiesOption`（`qregularexpression.h:41`）之后，`\w` 改按 Unicode 的字符属性来判断，所以第二行就把汉字收进来了。邮箱、URL 这类本来就不该收汉字的模式不用动它，用户名、昵称这类要收的才开。

## 嵌套量词的回溯能把一次 match 拖到几十毫秒

`(a+)+` 这类量词套量词的模式，碰到匹配不上的输入会把各种分组方式挨个试一遍，试的次数跟着输入长度往上翻，咱们跑一遍就看出差别了。进阶工程实测的模式是 `(a+)+$`，输入是二十五个 a 和一个 b 组成的串，匹配失败这一次花的是二十多毫秒，同样的输入把里层的量词写成占有的 `(a++)+$`，一次就出结果了。占有的量词吃进去就不回头，引擎也就不再替它改主意了。这是本机的数字，您机器上打出来是几就是几，两个数字的差距才是要看的。

防的法子在模式这一层：量词不套量词，该占有的地方写成 `a++` 或者套原子分组 `(?>(...))`。超时的功能 Qt 没有交出来，`qregularexpression.h` 里翻不到任何带 timeout 的成员，PCRE2 内部的匹配上限 Qt 也没有暴露成接口，所以您把模式写得安全是手里唯一的防线。会拿用户输入去建模式的场合，上面的防线更要过一遍。

## JIT 在 Release 构建里自动开

JIT 编译不是您手动开的东西。`compilePattern()` 编完模式就顺手调了 `optimizePattern()`，`pcre2_jit_compile_16()` 的调用就在里面（`qregularexpression.cpp:1004–1011`），而要不要做这件事是 `isJitEnabled()` 决定的（`qregularexpression.cpp:974–988`）：Debug 构建一律不做，macOS 在 Rosetta 底下是不做的，其余的构建默认做。Debug 构建里您想要 JIT 的话，您就调一次 `optimize()`（`qregularexpression.h:130`）。它管不了模式对不对，`isValid()` 该查的还是要查。

咱们看进阶工程的结果，它对一万条文本各跑了一遍匹配，开与不开都在一毫秒上下的水平，所以简单模式上加速是看不出来的，它省的是复杂模式在大量调用里的功夫。

## 跑一跑配套的工程

入门示例是您编译完就能跑的控制台程序，基础匹配、捕获组、全局匹配、常用模式、贪婪与懒惰、锚定验证、坏模式的报错各演示一段：

```bash
cmake -S src/examples/beginner/01-qtbase/15-regex-beginner -B build/15-regex-beginner
cmake --build build/15-regex-beginner
./build/15-regex-beginner/15_regex_beginner
```

- 基础匹配那一段，您看到 `匹配到数字: "123"`，位置和长度各是一行。
- 捕获组那一段，编号取的和名字取的各来一遍，取到的都是 `2025`、`03`、`17`。
- 颜色代码那一段，`#FF5733` 只出来 `#FF5`，原因在交替分支那一节。
- 坏模式那一段，两条英文的 PCRE2 报错各对应一个故意写坏的正则。

进阶示例用命名捕获组拆给您看的是 URL、邮箱和日志行，还对比了 JIT 的耗时，最后跑一遍灾难回溯的演示：

```bash
cmake -S src/examples/advanced/01-qtbase/15-regex-advanced -B build/15-regex-advanced
cmake --build build/15-regex-advanced
./build/15-regex-advanced/15-regex-advanced
```

- URL 那一段，端口、查询串这些可有可无的部分，缺了就打出 `(default)`、`(none)`。
- 日志行那一段，您会看到四行日志只拆出了一行，级别是 `DEBUG`。其余三行的级别末尾各带一个空格，写成 `INFO`、`WARN`、`CRIT` 加空格的样子，而 `\w` 吃不进空格，模式的 `(?P<level>\w+)` 就只认得住没有补空格的那一行。您解析日志的时候，级别的模式写成 `\w+ ?` 或者 `\S+` 就全认得了。
- 回溯那一段，`无超时: 耗时 37 ms (匹配: 否 )`，数字随机器变，毫秒级和零毫秒级的对比就是上面那一节说的事。

## 另见

- [速查：QRegularExpression](/cheatsheet/01-qtbase/15-regex)，匹配、捕获和常用选项的速查卡。
- [手册：QString：字面量编码、字符串视图和编码转换](/beginner/01-qtbase/03-string-encoding)，正则的输入输出都是 QString，编码怎么转。
- [手册：现代Qt开发教程（新手篇）5.25--Qt5Compat 兼容层与迁移指南](/beginner/05-other-modules/25-qt5compat-migration)，QRegExp 的过渡用法和去处。
- [教程：输入到一半的内容算不算错：QLineEdit、校验器和正则表达式](/gui/06-choosing-controls/09-lineedit-validators-and-regex)，正则接到输入框上校验半截输入。
- [教程：查找、替换和高亮：给 QRegularExpression 准备一组反例](/gui/10-text-editing-and-search/04-find-replace-highlight)，正则在编辑器里怎么用、怎么失手。
- [教程：从 Qt 5 迁到 Qt 6：给 Qt5Compat 的临时用法找替代方案](/gui/18-test-compat-deliver/08-qt5-to-qt6-migration)，QRegExp 迁到 QRegularExpression 的路线。
- [源码分析：QRegularExpression 封装 PCRE2 源码拆解](/expert/01-qtbase/15-regex-pcre-expert)，懒编译、JIT 和线程安全的底层来路。
- [文档：QRegularExpression（Qt 6）](https://doc.qt.io/qt-6/qregularexpression.html)，[QRegularExpressionMatch](https://doc.qt.io/qt-6/qregularexpressionmatch.html)，[QRegularExpressionMatchIterator](https://doc.qt.io/qt-6/qregularexpressionmatchiterator.html)。
