---
title: "用分类日志追查只在一台电脑上出现的故障"
description: "咱们给导入功能装上 app.import 分类，用 QT_LOGGING_RULES 把日志关在平时、开在排障时，四组输出对照给您看。"
current_status:
  title: 示例有试跑记录
  detail: 第 18 章 · 第 3 节 · Qt 6.12.0
  variant: verified
---

# 用分类日志追查只在一台电脑上出现的故障

您大概遇过这样的场面：同一份程序，在同事的电脑上导入总是丢一张图，在您的电脑上怎么试都好好的。日志是排查的得力帮手，可它也有它的难处，全量开着的 debug 日志会把正常的运行淹掉，到了用户手里又不能一直开着。对付它的办法，是咱们用 QLoggingCategory 给日志分好类，平时的日志关着，排障时咱们用一条环境变量把需要的那类打开，故障的范围就一步步缩了下来。您带着第一卷[《给字号输入框加一个增大按钮，用断点和 qDebug 日志追踪数值变化》](/gui/01-first-window/03-increase-button-and-logs)里 qDebug 的用法就够了，那一篇教的东西这里都用得上。您读完之后，程序里哪儿慢了、哪儿丢了数据，都能靠分类日志在一台陌生的电脑上问出答案。下面的故障故事是咱们编的示例场景，代码和四组输出都是笔者在 Qt 6.12.0（Linux）上真实跑出来的，分类的行为按 Qt 6.9.1 的源码核对过。

## 给导入功能一个自己的分类

示例程序把一个目录里的照片导入资料库，导入的代码咱们给配上一个专门的日志分类：

```cpp
#include <QLoggingCategory>
Q_LOGGING_CATEGORY(lcImport, "app.import")
```

`lcImport` 是咱们代码里的分类对象，`"app.import"` 是它对外的名字，规则开关认的就是这个名字。命名的写法 Qt 有约定，名字由字母和数字加上点分出的层次组成，`qt` 开头的名字留给 Qt 自己的模块，这些笔者都在文档上核对过。日志的写法从 qDebug 换成了带分类的宏：

```cpp
qCDebug(lcImport) << "开始导入，目录" << dirPath << "候选文件" << files.count() << "张";
qCDebug(lcImport) << "已导入" << info.fileName() << bytes.size() << "字节，耗时"
                  << perFile.elapsed() << "毫秒";
qCWarning(lcImport) << "打不开" << info.fileName() << "错误" << file.errorString();
```

输出里每行前面的 app.import 前缀是默认消息处理器自己加的，它认出了消息的分类，您的输出想连级别一起带上，qSetMessagePattern 的 `%{category}` 占位符能排您要的格式。qCDebug 是咱们平铺正常进度的渠道，每张图的耗时、大小都在它的渠道里。qCWarning 是出了岔子才响的渠道，示例里打不开的文件走的就是它。渠道分开了，后面的开关才有的放矢。

## 默认是全开，规则负责关

这里有个跟直觉不一样的地方，咱们得把它说清楚。您可能以为自建的分类默认是关着的，其实 Qt 的默认行为是全开，debug 的消息也照印，只有 `qt` 开头的内部分类才默认关着 debug。这一点笔者对照的是 Qt 6.9.1 的源码 qloggingregistry.cpp，里面的 defaultCategoryFilter 写得明明白白。文档的 Default Category Configuration 一节也是同样的口径，两边的说法咱们都对过。发布环境里的安静靠的是规则而不是默认值，常见的配法就是咱们把 debug 全关了，再单独放行自己关心的那类。

咱们把规则写成一行一条的 `分类.级别 = true|false`，级别有 debug、info、warning、critical 的四档，名字里的 `*` 是通配。您的规则从 `QT_LOGGING_RULES` 环境变量进来，多条之间咱们用分号隔开。分类的名字还支持分层的写法，`app.import.file` 这样的子分类会落在 `app.import.*` 的通配之下，您想把分类细到每个工序一个，规则也能一层一层地放行。不想动环境变量的话，规则还能写进配置文件的 [Rules] 小节里，`QT_LOGGING_CONF` 指到的文件就是规则的来处，咱们要把排查配置长期留在同一处时，用它还是要省事一些的。排障时咱们也可以把规则交给代码来配，入口是咱们熟悉的 setFilterRules，它就住在 QLoggingCategory 的身上。

## 一台电脑上的故障，四组输出看下来

示例目录里放了三张图，咱们把其中 b.jpg 的读权限拿掉，它就是问题电脑上的故障。跑之前有一件实事咱们得交代在头里，笔者的 Linux 把 Qt 的日志送进了 systemd 的 journal，不加 `QT_FORCE_STDERR_LOGGING=1` 的话终端一行都看不见，下面的四组输出全是加了这个变量、强制走 stderr 之后取的，您照着跑时把这个变量带上。程序咱们跑四遍，规则的开关一步步变：

咱们第一遍什么规则都不设，debug 和 warning 全都出来了：

```text
app.import: 开始导入，目录 "./photos" 候选文件 3 张
app.import: 已导入 "a.jpg" 2000 字节，耗时 0 毫秒
app.import: 打不开 "b.jpg" 错误 "Permission denied"
app.import: 已导入 "c.jpg" 2000 字节，耗时 0 毫秒
app.import: 导入结束，成功 2 张，跳过 1 张
```

咱们第二遍设上 `QT_LOGGING_RULES="*.debug=false"`，这是发布环境的常态，进度全安静了，warning 的声音还在：

```text
app.import: 打不开 "b.jpg" 错误 "Permission denied"
```

咱们第三遍在关闭的基础上把分类放行，用上了 `QT_LOGGING_RULES="*.debug=false;app.import.debug=true"`，排障的细节回来了，别的模块的 debug 依然关着：

```text
app.import: 开始导入，目录 "./photos" 候选文件 3 张
app.import: 已导入 "a.jpg" 2000 字节，耗时 0 毫秒
app.import: 打不开 "b.jpg" 错误 "Permission denied"
app.import: 已导入 "c.jpg" 2000 字节，耗时 0 毫秒
app.import: 导入结束，成功 2 张，跳过 1 张
```

咱们第四遍把 b.jpg 的权限还原，模拟修好之后的另一台电脑，同样的规则下日志里再没有 warning：

```text
app.import: 开始导入，目录 "./photos" 候选文件 3 张
app.import: 已导入 "a.jpg" 2000 字节，耗时 0 毫秒
app.import: 已导入 "b.jpg" 2000 字节，耗时 0 毫秒
app.import: 已导入 "c.jpg" 2000 字节，耗时 0 毫秒
app.import: 导入结束，成功 3 张，跳过 0 张
```

您把四组输出对下来，故障的形状就清楚了：发布环境的日志只有 warning，用户一跑起来的话，打不开 b.jpg 的线索自己就冒了出来。咱们让用户带着第三遍的环境变量再跑一次，每张图的耗时和大小都摆在了眼前，范围缩到了一个文件的权限问题上。规则是按顺序求值的，后面的规则覆盖前面的，所以 `*.debug=false` 放在前面、`app.import.debug=true` 放在后面，放行才不会被关掉的动作盖住。

您的日志要是在哪台电脑上没了踪影，就看看是不是也被收进了 journal，用 journalctl 翻一翻程序的输出，再配合刚才那个强制 stderr 的变量试一试，两条路咱们总有一条能把日志找回来。

## 官方文档参考

- [Qt 文档 · QLoggingCategory](https://doc.qt.io/qt-6/qloggingcategory.html)：分类的创建、默认配置与规则语法，笔者打开核对的是 Qt 6 文档当前版本，默认全开的口径也以这一页为准。
- defaultCategoryFilter 的实现住在 Qt 6.9.1 源码的 qtbase/src/corelib/io/qloggingregistry.cpp 里，默认值的口径以它为准，笔者核对了本地同版本的 qt_src 源码。
