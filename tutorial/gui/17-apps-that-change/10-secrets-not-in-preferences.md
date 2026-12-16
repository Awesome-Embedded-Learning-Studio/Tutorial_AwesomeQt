---
title: "别把凭据写进偏好设置：本地数据、剪贴板和诊断信息中的隐私"
description: "咱们做一个实验，看令牌进了偏好设置文件以后是什么样子，再把凭据、剪贴板、诊断日志三处的做法和检查表整理出来，给第十七卷收尾。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 10 节 · Qt 6.12.0
  variant: verified
---

# 别把凭据写进偏好设置：本地数据、剪贴板和诊断信息中的隐私

偏好设置文件里都躺了些什么，这个问题您在上一篇看过路径以后，就值得问到根了。这一篇咱们做一个实验：把一个编出来的令牌样例写进 `QSettings`，再原样地把文件读出来，看看用户在磁盘上能看见什么。然后咱们顺着数据会经过的地方，把凭据、剪贴板、诊断日志三处的做法整理成检查表。您手头那套本卷的偏好设置工程，做实验的时候接着用就是了。收尾的地方，咱们还画了一张全卷的地图等您走到那里再展开。

## 令牌进了偏好设置文件，就是明文

实验的代码咱们写得很直白，往里写进去一个令牌样例（它是咱们编出来的示例，跟真实的凭据没有关系），再把文件原样地读回来：

```cpp
const QString path = QCoreApplication::applicationDirPath()
    + QStringLiteral("/reader-demo.conf");
{
    QSettings settings(path, QSettings::IniFormat);
    settings.setValue(QStringLiteral("sync/token"),
                      QStringLiteral("ghp_demo_not_a_real_token"));
}
QFile file(path);
if (file.open(QIODevice::ReadOnly)) {
    std::fprintf(stderr, "文件：%s\n内容：\n%s\n", qPrintable(path),
                 file.readAll().constData());
}
```

编译本篇工程用的是 Qt 6.12.0（Linux），咱们跑出来的结果是：

```text
文件：/tmp/gui-snippets-batch9/secrets-not-in-preferences/build/reader-demo.conf
内容：
[sync]
token=ghp_demo_not_a_real_token
```

随机器而异。那两行的目录是咱们临时工程里的位置，您机器上会是您自己的路径。

咱们要您看见的就是这几行。偏好设置文件是明文的，令牌写进去是什么样，您用文本编辑器打开它，看见的就是它本来的样子。同机的其他用户、同步盘、备份文件都照着这个样子扩散出去。所以本篇的立场立在这里：凭据咱们不写进偏好设置的，一个字符都没有往里进的。

## 凭据交给谁

OWASP 的《Secrets Management Cheat Sheet》（秘密管理清单）把原则讲得很直接：秘密的存放要集中，访问的权限要收到最小，能换的就定期换，笔者核对的是它公开的页面。桌面应用能落地的做法，咱们整理成了三条：

- 用户名、令牌、连接字符串这一类东西，交给的是操作系统的凭据保管机制来管，Windows、macOS、桌面 Linux 各带了一套，具体叫什么名、怎么调，您以所用系统的文档为准。
- 实在要落文件的凭据（比如批量任务的配置），文件的权限要收紧到只有当前用户能读，并且放进上一篇说的配置目录里，缓存和临时目录都是放不得它的。
- 凭据不进源码、不进日志、也不进剪贴板的常驻内容，源码、日志、剪贴板正是下面两段要说的地方。

## 剪贴板是会漏的口袋

复制密码、复制令牌这样的动作，是用户常做的，可剪贴板里的内容是不会自己消失的。Qt 里管这件事的是 `QClipboard`，它的模式有三种，枚举里写的是 `Clipboard`、`Selection` 与 `FindBuffer`，Linux 上三处各有各的内容，笔者按 Qt 6.9.1 的源码 `qtbase/src/gui/kernel/qclipboard.h` 核对过。咱们建议的做法是这样的。应用自己往剪贴板放了敏感内容的，就提供放手就清的时机，例如窗口失焦或者超时以后调用的 `clipboard->clear()`。用户自己复制的话，副本还待在剪贴板里的事，咱们就在界面上提示一声。这些做法是咱们按使用场景整理的，剪贴板在各个平台保留多久、别的程序怎么读，行为是各不相同的，您发布到哪个平台，就按那个平台的行为实测一遍。

## 诊断日志是隐私的高发区

日志的用处是排查问题，可它复制起来也是最快的。OWASP 的《Logging Cheat Sheet》（日志清单，笔者核对的是它的公开页面）在 Data to exclude 一节列得清楚：口令、访问令牌、连接字符串这类东西不该直接进日志，文件路径、内部网络地址这类要经过处理再落笔。咱们给桌面应用定的检查表是四行：

- 令牌和口令不进日志的，报错只报到失败了，不报到内容。
- 用户路径要打印的，截短到能定位问题就行，整条路径不落日志。
- 日志里要有用户能辨认的标识时，用会话标识，不用姓名和邮件地址。
- 发布以前的，咱们拿真实的日志样本读一遍，把令牌的样例串也搜一遍。

这四行是咱们给的做法建议，实测的数字要您自己拿日志工具核出来，改成顺手的说法就好。

## 第十七卷走到了哪里

卷收束的这一段，咱们带您把整卷的路再走一遍。这一卷讲的是组织会不断变化的应用：咱们从[《从设置窗口提取可以独立测试的阅读偏好》](/gui/17-apps-that-change/01-extract-testable-preferences)里，把偏好分出了能单独测试的一块，又把[《谁能改动当前文档：区分界面状态、业务数据和持久化记录》](/gui/17-apps-that-change/02-who-may-change-the-document)这一篇用上了，把会变的东西分了层。多窗口的冲突，它的裁决办法写在[《多个窗口同时编辑一项设置，决定冲突由谁解决》](/gui/17-apps-that-change/03-settings-conflict-between-windows)这一篇里了。流程画了出来，靠的是两篇状态图的（[《给导入流程画状态图，找出不能再次点击的命令》](/gui/17-apps-that-change/04-import-state-diagram)与[《用 Qt State Machine 表达暂停、恢复与失败重试》](/gui/17-apps-that-change/05-qstatemachine-pause-resume-retry)），Qt SCXML 那一篇给了图离开代码的出口。数据源那一篇留出了替换入口，导出那一篇把格式开成了插件，目录那一篇安排了三类文件的去处。到了这里，应用的骨架能变了，皮肉也能换了，隐私就是咱们给它们上的最后一把锁。下一卷的《测试、兼容与交付》，咱们把[《用 Qt Test 模拟键盘和鼠标，用 QSignalSpy 观察通知次数》](/gui/18-test-compat-deliver/01-qt-test-keyboard-mouse-qsignalspy)作为起点的，是这一卷的成果进自动测试的头一步。

## 官方文档参考

实验的输出来自 Qt 6.12.0（Linux），`QClipboard` 的三种模式笔者按 Qt 6.9.1 的源码（`qtbase/src/gui/kernel/qclipboard.h`）核对过。下列链接笔者都打开看过：

- [OWASP Cheat Sheet Series · Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)：秘密的集中存放、访问控制与轮换原则。
- [OWASP Cheat Sheet Series · Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)：Data to exclude 一节列出不该直接进日志的数据。
