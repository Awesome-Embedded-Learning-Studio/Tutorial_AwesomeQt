---
title: "Qt Remote Objects：把一个对象共享给别的进程用"
description: "这一页讲 .rep 文件生成了哪两个类，READONLY 属性在副本端为什么改不动，副本写属性走的是哪条指令，waitForSource 等的是什么。行为对照 Qt 6.9.1 源码。"
classes:
  - QRemoteObjectHost
  - QRemoteObjectNode
  - QRemoteObjectReplica
current_status:
  title: 手册试稿待审
  detail: 笔者已按手册格式改写，正在打磨。
  variant: polishing
---

# Qt Remote Objects：把一个对象共享给别的进程用

Qt Remote Objects 管的是进程之间共享一个 QObject，您在一头改属性、发信号，另一头的副本就跟着变，字节流的打包和还原由模块代劳。相邻的路子有两条，一条是 QLocalSocket 和 QTcpSocket 加您自己写的协议，另一条是 D-Bus 这类的消息总线，它们传的是字节和消息，对象本身的接口得您自己对齐，而这里传的是属性和信号。

接口由您写在一份 `.rep` 文件里，repc 工具在构建期照它生成了两头的类，您创建源端的对象发布出去，副本端连上来就能拿到它的副本：

```cpp
// sensordata.rep
class SensorData
{
    PROP(double temperature);
    PROP(QString status);
    SLOT(void reset());
};
```

```cmake
find_package(Qt6 REQUIRED COMPONENTS RemoteObjects)
qt_add_repc_sources(demo sensordata.rep)   # 生成 rep_sensordata_source.h
qt_add_repc_replicas(demo sensordata.rep)  # 生成 rep_sensordata_replica.h
```

## .rep 文件在构建期生成了哪两个类

真正干活的是 repc 这个代码生成器，它把您在 `.rep` 里的声明翻成了两份 C++。源端那头生成的类叫 `SensorDataSimpleSource`，属性存成了成员变量，setter 直接改了成员再发通知信号。副本端那头生成的类叫 `SensorDataReplica`，您读到的属性是从源端同步过来的缓存。两头的类里，您声明的 `SLOT(void reset())` 都叫 `reset()`，副本端那个的实现是把自己的调用打包发到源端去（`repcodegenerator.cpp:953–975`），源端那头则是纯虚的槽，留给您继承下去填真正的处理逻辑（`repcodegenerator.cpp:955–957`）。

`push` 这个前缀容易让您误会，其实它不属于 `.rep` 里的 SLOT。它是给带 PUSH 修饰的属性用的，属性带了 PUSH，源端才有了 `pushTemperature()` 这样的入口，副本端的同名方法发的是槽调用（`repcodegenerator.cpp:929–945`）。普通的 SLOT 两端是同名配对的，所以咱们起方法名的时候不必加前缀去避让。

还有一个 `Changed` 信号是生成器白送的。您声明的每个属性（CONSTANT 的除外），两头的类里都多出了一份 `temperatureChanged(double)`，它是 Q_PROPERTY 的 NOTIFY 信号，源端的 setter 改完值发了它，副本端收到同步之后也把它发了出来（`repcodegenerator.cpp:884–897`），咱们把它当成属性变化的广播来接就好。

## READONLY 属性，副本端改不动

您给属性标了 READONLY，它的意思是这个值只有源端有权改，副本端能做的只有读。生成器是照这个意思落代码的：READONLY 的属性生成的 Q_PROPERTY 没有 WRITE 字段（`repcodegenerator.cpp:628–629`），副本端类里的 setter 都是 protected 的，您在子类外面没有入口去调它（`repcodegenerator.cpp:991–1004`）。

所以副本端想改一个 READONLY 属性是改不动的，生成器把道挡住了，您连编译那关都过不去。想让副本端把一个值送回源端的话，您有两条道可选：属性不带 READONLY，它就双向同步了。或者您声明一个 SLOT，副本端把槽调了，源端在槽的实现里改了自己的属性。咱们推荐后面这个，因为源端有了槽就能加校验，值进来之前您还有机会拦一道。

## 副本写属性，走的是属性写指令

属性不带 READONLY 的时候，您是可以在副本端直接 `setStatus("Alert")` 的。这里的 setter 看着是本地调用，其实它把新值装进了参数列表，往传输层发的是一条属性写指令（QMetaObject::WriteProperty），源端收到之后改自己的属性，再把新值广播回所有的副本（`repcodegenerator.cpp:845–856`）。

所以咱们说副本端的属性写是异步的。`sensor->setStatus("Alert")` 这一句返回的时候，您写的时候源端还没改，所以在副本端本地读 `status()` 读到的也还是旧值，要等源端的广播转回来了，副本的缓存和 `statusChanged` 信号才更新。您要是写完马上读，拿到的多半是刚写的之前的那个值，等 `statusChanged` 到了再读就稳了。源端这边就不一样了，`setStatus()` 是直接改成员变量的本地调用，改完就发了信号，顺序是实的。

## 副本连上之前，waitForSource 等的是什么

`acquire()` 拿回来的副本对象当时是空的，源端的属性值还没传过来。您调 `waitForSource(3000)`，它阻塞着等副本完成了初始化，也就是头一轮的属性值到齐，默认的超时是三万毫秒（`qremoteobjectreplica.h:41`）。GUI 线程里咱们不建议您这么等，它会卡住整个事件循环的，换成接 `initialized()` 信号就异步了，初始化完成的那一刻它发了出来（`qremoteobjectreplica.h:44–47`）。

副本对象里藏了一个状态机，您用 `state()` 能读回 `Uninitialized`、`Valid`、`Suspect`、`SignatureMismatch` 这几种取值（`qremoteobjectreplica.h:28–34`）。连接断了的时候副本进了 `Suspect`，源端重新上线了之后，同一份 `.rep` 两头的属性对不上了，副本就停在了 `SignatureMismatch`，不会自己恢复了，这时您要重新 acquire，或者去检查两头的 `.rep` 是不是同一份。信号 `stateChanged(State, State)` 每次切换的时候都发，咱们建议您把它接上，断了线您的界面才来得及提示。

## 源端怎么发布，副本端怎么连

源端这边您要起一个 QRemoteObjectHost 节点，`setHostUrl()` 定了传输，`local:xxx` 走的是本机的 QLocalSocket，`tcp://地址:端口` 走的是网络（`qremoteobjectnode.h:167–168`），然后 `enableRemoting(&source, "sensor")` 把您的对象挂了上去，第二个参数是您的发布名（`qremoteobjectnode.h:151`）。副本端那边您要起一个 QRemoteObjectNode，`connectToNode()` 连到了同一个地址，`acquire<SensorDataReplica>("sensor")` 按发布名把副本领了回来（`qremoteobjectnode.h:78`）。同一个节点上您可以发布多个对象，名字取不一样的就行。副本端要连几台源端机器的时候，您就建几个节点分别连。

发布名和 `.rep` 里的类名是两回事，对上的是名字而不是类：源端 `enableRemoting` 的时候叫 `sensor`，副本端去找的时候就得写 `sensor`，您改了其中的一头，另一头就领不到了。同一个进程里两头都跑也是合法的，`local:` 地址配上同一个进程的两份代码就能自测，教材里那篇演示副本断线后界面显示什么的文章走的就是这样的路。

## 另见

- [速查：Qt Remote Objects](/cheatsheet/05-other-modules/22-qtremoteobjects)，`.rep` 文件、发布和获取副本的速查卡。
- [教程：远端对象暂时不可用时，Qt Remote Objects 客户端显示什么](/gui/19-network-and-web/11-remote-objects-unavailable)，源端下线再上线时副本的状态序列。
- [文档：QRemoteObjectHost（Qt 6）](https://doc.qt.io/qt-6/qremoteobjecthost.html)
- [文档：QRemoteObjectNode（Qt 6）](https://doc.qt.io/qt-6/qremoteobjectnode.html)
- [文档：REPC 语法（Qt 6）](https://doc.qt.io/qt-6/qtremoteobjects-repc.html)
