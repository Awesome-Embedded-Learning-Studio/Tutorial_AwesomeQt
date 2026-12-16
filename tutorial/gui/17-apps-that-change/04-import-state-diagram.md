---
title: "给导入流程画状态图，找出不能再次点击的命令"
description: "咱们把导入流程的状态摆成一张图，给每个状态列一遍可用的命令，用 QAction 的 enabled 把图落到菜单上，第十六卷导入线程里那些不能重复点击的地方就在图上现了形。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 4 节 · Qt 6.12.0
  variant: verified
---

# 给导入流程画状态图，找出不能再次点击的命令

导入跑到一半的时候，用户是可以把开始导入的按钮再点上一遍的，这个窟窿咱们在第十六卷就见过它的代价，可当时咱们的注意力在线程上，命令的可用性只是顺手提过。这个窟窿是值得单独补一回的，咱们把导入流程的状态画成一张图，给每个状态把可用的命令、不能再次点击的命令都列了出来，然后拿 `QAction` 的 `enabled` 把图落到菜单上。您跟着做完，手里有一张状态图和一份逐状态的打印，您自己工程里哪个命令在哪个状态该灰下去，对着图就能答出来了。

您带着第十六卷的 `import_worker_` 和 `import_thread_` 过来就够了。咱们在[取消导入以后，临时文件和迟到的通知归谁处理](/gui/16-interruptible-long-tasks/10-cancel-import-cleanup)里清过现场，咱们这一篇接着用。行为笔者按 Qt 6.9.1 的官方文档核对，实验代码笔者在 Qt 6.12.0（Linux）上编译运行过。

## 把流程摆成图，状态是节点命令是边

动手的头一件事，咱们是把状态数出来。导入流程是从空闲起步的，用户点了一次导入，流程就进了导入中的状态。导入中是可以暂停的，进了暂停的状态。暂停里用户是可以继续的，也是可以取消的。失败的任务是要等重试的，进了重试等待。等不到重试的就是失败了，跑完的就是完成了。咱们数下来是六个状态，空闲、导入中、暂停、重试等待、失败、完成都在图上了，咱们把它们画成了节点：

> 配图待制作：咱们画导入流程的状态图，节点是六个的，转换箭头也画全了，不能再次点击的命令在对应节点旁标灰（对照：第十六卷[《在窗口里放一只走动的钟，观察批量导入何时阻塞界面》](/gui/16-interruptible-long-tasks/01-clock-in-the-window)里用钟的滴答和状态栏观察导入卡顿的办法，那里没有一张画出来的状态图）

图有了节点，咱们再给节点配命令。每个状态下用户手里能点的命令是不一样的，对应表咱们拿实验打印了一遍，具体成员是阅读器工程的示例：

| 状态 | 能点的命令（示例标注） | 不能再次点击的 |
| --- | --- | --- |
| 空闲 | 打开、导入 | 无 |
| 导入中 | 打开、暂停、取消 | 导入（`import_worker_` 的 `run()` 还在线程里跑） |
| 暂停 | 打开、继续、取消 | 导入、暂停（任务没退，再暂停没有意义） |
| 重试等待 | 打开、取消、重试 | 导入、暂停、继续 |
| 失败 | 打开、导入 | 其余全部 |
| 完成 | 打开 | 导入（文件已经导完，再点是重复导入） |

## 用 QAction 的 enabled 把图挂到菜单上

图画出来了，执行它的是 `QAction` 的 `enabled`。咱们给六条命令各建一个 `QAction`，状态一变咱们就照表拨一遍开关，该灰的该亮的都在代码里的一处说了算：

```cpp
if (name == QStringLiteral("import_action_")) {
    enabled = !busy && state != ImportState::kDone; // 导入中不能再次点击
} else if (name == QStringLiteral("pause_action_")) {
    enabled = importing; // 只有导入中能暂停
} else if (name == QStringLiteral("resume_action_")) {
    enabled = state == ImportState::kPaused;
} else if (name == QStringLiteral("cancel_action_")) {
    enabled = busy; // 空闲或已结束就没什么可取消
} else if (name == QStringLiteral("retry_action_")) {
    enabled = state == ImportState::kRetryWait; // 只有重试等待里能重试
}
```

这个写法的好处咱们点一下就明白，菜单、工具栏、右键菜单挂的都是同一个 `QAction`（[菜单、工具栏和快捷键共用一条 QAction 命令](/gui/08-window-commands-dialogs/02-qaction-shared-commands)里铺过底子），咱们把 `enabled` 一拨，三处的灰亮就一起变了，咱们不用逐个控件去追。状态机本身这一篇还是用枚举加分支撑着的，下一篇咱们把它换成 `QStateMachine`，表格里的规则原样搬过去。

每条转换边对应的动作，咱们也顺手对回了第十六卷的代码。空闲走到导入中的边，走的是启动 `import_thread_` 加上把 `import_worker_` 的 `run()` 排进事件队列的那几行。导入中到暂停、暂停回导入中的两条边，靠的是工作对象自己认的暂停标志，线程是活着的，活儿停不停由它说了算。任何忙碌的状态里点取消，进的都该是[取消导入以后，临时文件和迟到的通知归谁处理](/gui/16-interruptible-long-tasks/10-cancel-import-cleanup)里排好的清理次序，状态图的边只是把按钮的灰亮跟上，真正的活儿还是线程那边干的。您画自己工程的状态图的时候，咱们就照这个办法给每条边问上一句“边上是哪几行代码”，画出来的图才是接了地的。

咱们在灰下去还是藏起来之间替您想过了一回。`enabled` 设成了 false 是变灰，`setVisible(false)` 是整个藏掉的，咱们选的是变灰。理由咱们是这么想的：变灰的按钮还在老地方，取消两个字是看得见的，只是此刻它是点不动的，等流程进了下一个状态它又亮回来了。藏掉的按钮会把工具栏挤来挤去的，用户才熟悉了的位置就变了。命令的位置是用户肌肉记忆的一部分，咱们宁可让界面灰着，也不让它挪了窝。

## 实验里逐个状态点一遍名

书里的实验咱们已经替您跑过了。程序是离屏运行的，逐个状态咱们调了一遍拨开关的函数，把每回亮着的命令打印了出来，笔者按原样贴在下面：

```text
state 0 -> enabled: open_action_ import_action_
state 1 -> enabled: open_action_ pause_action_ cancel_action_
state 2 -> enabled: open_action_ resume_action_ cancel_action_
state 3 -> enabled: open_action_ cancel_action_ retry_action_
state 4 -> enabled: open_action_ import_action_
state 5 -> enabled: open_action_
```

咱们对两处要害。头一处是导入中的状态，`import_action_` 不在亮着的名单里，这正是第十六卷那个窟窿的封口，`run()` 还在 `import_thread_` 里跑的时候，再点一次导入的入口被 `enabled` 关上了。另一处是完成的状态，`import_action_` 也是灰的，文件已经导完了，再点就是重复导入了，咱们宁可比第十六卷的写法更紧一点。您对照上面的表逐行核，每个状态的名单都跟表格说的一样。

还有一句实话咱们得交代，灰掉的命令挡住了误点，可它挡不住正在跑的任务本身，取消之后临时文件是怎么清的，迟到的通知是归了谁的，咱们在[取消导入以后，临时文件和迟到的通知归谁处理](/gui/16-interruptible-long-tasks/10-cancel-import-cleanup)里都交代过了，图上的灰只是把入口收了起来。

机器的下一站是把图交给真正的状态机去执行，执行的时候哪条转换被走了、走了几回，就轮到观测的工具上场了。咱们在[用 Qt Test 模拟键盘和鼠标，用 QSignalSpy 观察通知次数](/gui/18-test-compat-deliver/01-qt-test-keyboard-mouse-qsignalspy)里会见到它的用法，到时候咱们把状态机的 `entered` 信号交给它挂上，图的画法是对是错，咱们在测试里一数就数出来了。

## 官方文档参考

`QAction` 的 `enabled` 属性与菜单工具栏的联动，笔者按 Qt 6.9.1 文档核对过。下列文档笔者都打开看过：

- [Qt 文档 · QAction](https://doc.qt.io/qt-6/qaction.html)：`enabled` 属性关掉时，挂它的菜单项与工具栏按钮一起变灰。
