---
title: "用 Qt State Machine 表达暂停、恢复与失败重试"
description: "咱们把上一篇的枚举状态图换成 ImportStateMachine 里的 QStateMachine，六个状态配八条转换，进入状态就打印名字，跑完开始、暂停、继续、失败、重试、完成的完整脚本，还记下机器异步启动教的一课。"
current_status:
  title: 示例有试跑记录
  detail: 第 17 章 · 第 5 节 · Qt 6.12.0
  variant: verified
---

# 用 Qt State Machine 表达暂停、恢复与失败重试

上一篇的状态图咱们是拿枚举加分支撑着的，上一篇的表格该灰谁就灰谁的，它是管用的，可是转换一多起来的话，`updateActions()` 里就得靠一堆布尔值互相凑了，流程长起来之后哪条边忘了连，编译器是不会提醒咱们的。换一个管家的时机到了，图就该交给 Qt 的状态机框架来跑了：`ImportStateMachine` 里立六个 `QState`，八条 `addTransition` 连出暂停、恢复、失败重试的路，咱们进了哪个状态的门，就打印哪个的名字出来。您跟着做完，手里有一台编译过、跑过完整脚本的机器，状态进入的次序咱们按原样贴了，您拿自己的流程对着写就行。

核对的口径咱们交代在前头。`QStateMachine` 是属于 Qt State Machine 模块的，CMake 里是要引 `StateMachine` 组件的，这一点笔者在 doc.qt.io 的 `QStateMachine` 类页面上核对过，页面的 CMake 一栏写着 `find_package(Qt6 REQUIRED COMPONENTS StateMachine)`。异步起步是有源码证据的，咱们在 6.9.1 的源码里就能翻到。文件名咱们数出来是 `qstatemachine.cpp`，它住的目录是 qtscxml/src/statemachine/，`start()` 咱们数到了第 2631 行，第 2643 行咱们看见它用 `Qt::QueuedConnection` 把 `_q_start` 排进了队列，起步是排到事件循环里才发生的。实验代码笔者是在 Qt 6.12.0（Linux）上编译并运行的，输出笔者按原样贴。

## 六个状态，八条转换

类声明咱们摆在下面，六个状态的指针是它的成员，外面能看见的只有六个槽和一个报状态的信号：

```cpp
class ImportStateMachine : public QObject
{
    Q_OBJECT

public:
    explicit ImportStateMachine(QObject* parent = nullptr);

signals:
    void stateEntered(const QString& name);

    // 请求信号是槽与转换之间的桥，外部代码只调槽
    void startRequested();
    void pauseRequested();
    void resumeRequested();
    void retryRequested();
    void failRequested();
    void finishRequested();

public slots:
    void start();
    void pause();
    void resume();
    void retry();
    void fail();
    void finish();

private:
    QStateMachine* machine_;
    QState* idle_state_;
    QState* running_state_;
    QState* paused_state_;
    QState* retry_wait_state_;
    QState* failed_state_;
    QState* done_state_;
};
```

转换咱们全部立在一个私有函数里，谁在哪个状态听见了哪个信号就往哪儿走，图上的八条边一眼看得全：

```cpp
idle_state_->addTransition(this, &ImportStateMachine::startRequested,
                           running_state_);
running_state_->addTransition(this, &ImportStateMachine::pauseRequested,
                              paused_state_);
paused_state_->addTransition(this, &ImportStateMachine::resumeRequested,
                             running_state_);
running_state_->addTransition(this, &ImportStateMachine::failRequested,
                              retry_wait_state_);
retry_wait_state_->addTransition(this, &ImportStateMachine::failRequested,
                                 failed_state_);
retry_wait_state_->addTransition(this, &ImportStateMachine::retryRequested,
                                 running_state_);
failed_state_->addTransition(this, &ImportStateMachine::retryRequested,
                             running_state_);
running_state_->addTransition(this, &ImportStateMachine::finishRequested,
                              done_state_);
```

您留意失败信号挂了两条边，这是咱们给失败设计的两段路：导入中报了失败的话，就进了重试等待，给自动重试留了一口气的余地。重试等待里又来了一次失败，才落到失败的状态。同一个信号从不同的状态出发去不同的地方，这正是状态机比一堆 `if` 强的地方，转换是跟着当前状态走的，咱们不用自己记。

上一篇画灰亮表的活，机器也是能顺手接走的。`QState` 给了咱们 `assignProperty()`，进入某个状态的时候，它把指定对象的指定属性设成指定的值，咱们把每条命令的 `enabled` 属性按表交给各状态去设，进了导入中就设 `pause_action_` 的 `enabled` 为 true，进了空闲就设回 false，上一篇拨开关的那个函数就退役了。灰亮的规则从此住进了状态里，您查“暂停的时候取消是不是灰的”，看一眼 `paused_state_` 的属性清单就有答案，不用再顺着拨开关的函数读下来。它的入口咱们在 doc.qt.io 的 `QState` 类页上核对过，签名是咱们在页面上抄下来的 `assignProperty(QObject* object, const char* name, const QVariant& value)`。

进入状态的广播咱们挂在每个状态的 `entered` 信号上，把状态的 `objectName()` 给发了出去，实验的打印全靠它：

```cpp
for (QState* state : states) {
    connect(state, &QState::entered, this, [this, state]() {
        emit stateEntered(state->objectName());
    });
}
```

还有一个静默失败咱们替您排掉了。上面那段里咱们创建的六个状态，父亲是咱们建的时候就挂好的 `machine_`（`new QState(machine_)` 这一步），这一步是不可以省的：状态对象是不以机器为父亲的，机器就起步不了，它发出来的 `qWarning` 在一部分环境里还看不见的，机器就安安静静地待在原地，跟后文要讲的那次学费是一个模样。您照着声明抄的时候，把每个 `new QState` 的参数都留成 `machine_`，这个跟头咱们就算替您填平了。

## 跑一遍完整脚本，次序原样贴出来

实验脚本咱们设计的是完整的一趟，脚本里咱们排了开始、暂停、继续、失败、重试、再失败、等待里又失败、从失败里重试，收尾这一趟咱们排在了末尾。请求咱们拿定时器隔 20 毫秒发一颗，完成态一进了咱们就退出，程序是在离屏模式下跑的，打印笔者按原样贴在下面：

```text
entered: idle_state_
entered: running_state_
entered: paused_state_
entered: running_state_
entered: retry_wait_state_
entered: running_state_
entered: retry_wait_state_
entered: failed_state_
entered: running_state_
entered: done_state_
```

咱们对着脚本逐段念。头两行说的是机器的起步加开始请求，空闲就进了导入中。跟着的 `paused_state_` 再回 `running_state_`，是暂停和继续走的那段。第五行的 `retry_wait_state_` 是第一次失败，导入中落进了等待。重试把它送回了导入中之后，等待又来了两回的，第二回里再失败的话，机器就在第七第八行落进了 `failed_state_`。最后的一次从失败里重试、收尾，`done_state_` 进了门，程序也就退出了。六个状态咱们手里的演示机器是全走到过的，暂停、恢复、失败重试这些词不再是注释里的打算，它们是打印里一行一行走过来的路。

> 配图待制作：咱们把实验脚本的事件序列和状态进入的次序画成时序图，九次进入一条线排开（对照：上一篇状态图里对应的八条转换边）

## 机器是异步启动的，这一课咱们交过学费

脚本第一版咱们写的不是上面这样，`machine.start()` 咱们直接摆在了构造函数后面，结果程序跑起来只有一行 `entered: idle_state_`，后面的请求全都石沉大海，定时器到点退出了进程。查下来是这样的：`QStateMachine::start()` 是异步的，机器要等事件循环转起来才进初始状态的，而请求信号挂的转换要等机器跑起来才受理，咱们在它起步之前发的 `startRequested` 是没人接的。咱们的改法是给起跑也排了一个 `QTimer::singleShot(0, ...)`，等事件循环转了起来，咱们再发请求，上面贴的次序就是改完之后的输出。这一课咱们记在这里：驱动状态机的代码，时机要排在机器起步之后的，排错了机器是不报错的，它只是安安静静地不理您。

机器替咱们兜了底的地方还有一处，咱们也得把它点出来。转换没连上的请求，机器是当没收到的：脚本要是停在失败的状态里去调 `pause()`，失败的状态上没有挂 `pauseRequested` 的边，机器是不报错也不挪窝的，它就停在原地等着下一条有用的请求。这对咱们是双刃的，好处是误发的请求不会把机器带进没画过的状态，坏处是漏画了一条边的时候没有任何声音提醒咱们，图是画对了还是画错了，还是得靠前面说的打印和测试数出来的。

八个槽六十行上下的实现，编译是过的，可它还没有跟 `import_worker_` 那个真的线程接起来，失败信号该由谁来发的，重试等待里要等多久的，这些答案是要等真线程进来再定的。要是流程大到外面工具也要读的地步，下一篇咱们看把状态图交给 Qt SCXML 的路走得通走不通。

## 官方文档参考

`QStateMachine` 的异步启动与信号转换，笔者按 doc.qt.io 的类页与 6.9.1 源码（qstatemachine.cpp 第 2631 行起的 `start()`）核对过。下列文档笔者都打开看过：

- [Qt 文档 · QStateMachine](https://doc.qt.io/qt-6/qstatemachine.html)：`start()` 的异步语义与 StateMachine 组件的 CMake 写法。
- [Qt 文档 · QState](https://doc.qt.io/qt-6/qstate.html)：`addTransition` 的信号版与 `entered` 信号的说明。
