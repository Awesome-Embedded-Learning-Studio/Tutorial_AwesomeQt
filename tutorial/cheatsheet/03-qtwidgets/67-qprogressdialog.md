---
title: "QProgressDialog 速查"
description: "QProgressDialog 怎么创建、怎么推进度、怎么接取消、怎么设收尾和忙碌指示，笔者按用法逐个讲。"
classes:
  - QProgressDialog
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QProgressDialog 速查

QProgressDialog 是配耗时任务的等待反馈对话框，您创建它、推进度、接取消、设收尾，一只对话框就转起来了。笔者在本页按用法把它的 API 讲一遍，它为什么这样表现、哪一步会出事，手册页里都写了，本页您只看怎么用。

## 创建，连同立即显示的设置

您调构造函数的时候，把描述文字、取消按钮的文字、进度范围和父对象一起传进去，对话框的壳就备好了：

```cpp
#include <QProgressDialog>

auto *progress = new QProgressDialog("正在处理...", "取消", 0, 200, this);
progress->setWindowModality(Qt::WindowModal);
progress->setWindowTitle("处理进度");
progress->setMinimumDuration(0);
```

`setMinimumDuration(0)` 让它一有进度就露面了，您不写的话，它默认等的是四秒。`setWindowModality(Qt::WindowModal)` 挡住的是同一窗口的操作，您要全挡就用 `Qt::ApplicationModal`。

## 循环里推进度：setLabelText、setRange 和 setValue

知道总步数的时候，您把范围设好，循环里一步一步地喂 `setValue()`，`setLabelText()` 随阶段换描述的话：

```cpp
progress->setRange(0, fileCount);
for (int i = 0; i < fileCount; ++i) {
    progress->setLabelText(
        QString("正在处理 %1/%2").arg(i + 1).arg(fileCount));
    progress->setValue(i);
    if (progress->wasCanceled())
        break;
}
progress->setValue(fileCount);
```

`setValue()` 喂到最大值的时候，对话框按默认的开关自动关闭了。您在循环里查 `wasCanceled()`，查到真的话就跳出循环来收尾。

## 响应取消：连 canceled 信号

用户点取消按钮、按 Esc、点标题栏的关闭钮，三个入口发的都是 `canceled`，您把自己的处理连上去就行：

```cpp
connect(progress, &QProgressDialog::canceled,
        worker, &Worker::cancel);
```

后台线程跑任务的时候，您拿 `canceled` 把取消的意图送回 worker，worker 在循环里查自己的标志收工。

## 收尾开关：setAutoClose 和 setAutoReset

任务到顶对话框自动关闭是默认的行为，您想在完成后留一只对话框给用户看结果的话，两个开关就得一起关了：

```cpp
progress->setAutoClose(false);
progress->setAutoReset(false);
```

只关 `autoClose` 的话，进度条会弹回零的，所以两个是一起关的。收尾的时机攥在您手里了，看完您调 `close()` 或者 `reset()` 都行。

## 忙碌指示：setRange(0, 0)

总步数不知道的时候，您调 `setRange(0, 0)`，进度条就进入忙碌指示了：

```cpp
progress->setRange(0, 0);
// 定时器里递增着喂，从 1 起数
progress->setValue(progress->value() + 1);
```

通用样式下的动画靠改值驱动，您拿定时器递增着喂就能动了，序列从 1 起数就好的。

## 常用的函数速览

| 函数 | 干什么 |
| --- | --- |
| `setLabelText()` | 换进度条上方那行描述 |
| `setLabel()` / `setBar()` / `setCancelButton()` | 换自带的标签、进度条、取消按钮 |
| `setRange()` / `setMinimum()` / `setMaximum()` | 设进度范围 |
| `setValue()` / `value()` | 推进度、读进度 |
| `wasCanceled()` | 读用户取消了没有 |
| `setMinimumDuration()` | 设出场前的等待时长 |
| `open(receiver, member)` | 显示并把 `canceled` 接到您的槽上，关闭时自动断开 |

## 另见

- [手册：QProgressDialog](/beginner/03-qtwidgets/67-qprogressdialog)，出场时机、取消的入口和忙碌指示的机制。
- [文档：QProgressDialog（Qt 6）](https://doc.qt.io/qt-6/qprogressdialog.html)。
