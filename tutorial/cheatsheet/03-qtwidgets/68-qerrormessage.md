---
title: "QErrorMessage 速查"
description: "QErrorMessage 怎么创建、怎么弹非致命错误、怎么用 type 分类、怎么接全局日志，笔者按用法逐个讲。"
classes:
  - QErrorMessage
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QErrorMessage 速查

QErrorMessage 是一种带复选框的错误弹窗，复选框是默认勾着的，勾着的意思是消息还会再显示，咱们用它给非致命、可以忽略的提示。它的表现为什么这样、抑制记录存在哪里，笔者都放在手册页里了，本页您只看怎么用。

## 创建，弹一条非致命错误

您创建的时候把父对象传进去，对话框就归父对象管了，`showMessage` 一调它就弹出来了，函数不等用户点就立刻返回了：

```cpp
#include <QErrorMessage>

auto *errors = new QErrorMessage(this);
errors->showMessage("无法加载配置文件 config.ini，将使用默认配置。");
```

您把 `showMessage` 调下去，弹出的对话框用户看完点掉了，程序就继续跑了。用户取消了一次勾选再关闭，同一条文字的消息以后就不弹了（`qerrormessage.cpp:292–302`）。

## 用 type 参数给消息分类

双参的 `showMessage` 多收一个 type 字符串，抑制的判定按 type 走，全文就不参与了（`qerrormessage.cpp:346`），同一条 type 下挡掉的是一整类的消息。咱们给三条同类的错误挂上同一个 `"NetworkError"`，用户对其中的一条取消了勾选，`doNotShowType` 里记下的就是它，另外两条下次直接不弹了：

```cpp
errors->showMessage("网络连接超时，正在使用缓存数据", "NetworkError");
errors->showMessage("镜像源不可达，正在使用本地缓存", "NetworkError");
```

您不传 type 的消息共享一个空的默认类别，判重算的就是全文。

## 接住全局日志：qtHandler

您想让 qWarning 和 qCritical 的输出弹到对话框里，启动的时候调一次静态的 `qtHandler()`，它创建了全局实例，并把内部的处理器装进了 qInstallMessageHandler（`qerrormessage.cpp:329–338`）：

```cpp
int main(int argc, char *argv[])
{
    QApplication app(argc, argv);
    QErrorMessage::qtHandler();
    qWarning() << "检测到非标准配置项";  // 弹窗，stderr 照旧有输出
    return app.exec();
}
```

它只放行默认类别的日志，您自定义的类别照旧走老路，消息也会转发给安装之前的处理器，stderr 的输出不丢（`qerrormessage.cpp:192–195`）。

## 富文本的消息正文

消息是按 HTML 渲染的（`qerrormessage.cpp:357`），正文里可以写简单的段落和加粗的标签。字符串里带了用户输入或者文件内容的时候，咱们转义之后再交进来：

```cpp
errors->showMessage(message.toHtmlEscaped());
```

咱们不转义 `<` 和 `>` 的话，它们就被当成标签解析了，显示缺了一块。

| API | 用法 |
| --- | --- |
| `showMessage(message)` | 弹一条消息，判重按全文 |
| `showMessage(message, type)` | 弹一条带类别的消息，判重按 type |
| `qtHandler()` | 返回全局实例，把默认类别的日志接进对话框 |

## 另见

- [手册：QErrorMessage](/beginner/03-qtwidgets/68-qerrormessage)，抑制复选框的方向、两道检查和 qtHandler 的关卡。
- [文档：QErrorMessage（Qt 6）](https://doc.qt.io/qt-6/qerrormessage.html)。
