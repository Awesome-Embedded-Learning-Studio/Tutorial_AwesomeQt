---
title: "远端对象暂时不可用时，Qt Remote Objects 客户端显示什么"
description: "咱们在同一进程里起源端和副本，把源端下线再上线，对着打印看 QRemoteObjectReplica 的状态序列，再把界面提示和退出前的拆解顺序安排好。"
current_status:
  title: 示例有试跑记录
  detail: 第 19 章 · 第 11 节 · Qt 6.12.0
  variant: verified
---

# 远端对象暂时不可用时，Qt Remote Objects 客户端显示什么

远端对象断连的提示，您在别的软件里见过不少，可远端暂时不可用的时候副本手里还剩什么、界面该答什么，咱们还是亲手把源端弄掉线一次才看得准。这一篇咱们用 Qt Remote Objects 把源端和副本放进同一个进程，您把源端下线再放回来，状态的变化咱们用打印对出来。读完了，您能说出副本状态序列里每一步的含义，界面的提示您知道挂在哪个状态上，退出怎么收尾咱们也给您看一轮本机的实况。

## 副本的状态就那么几种

副本的状态是 Qt 定的 `QRemoteObjectReplica::State` 枚举，枚举里的五个取值分别是 Uninitialized、Default、Valid、Suspect 和 SignatureMismatch，咱们要盯的是其中 Valid 和 Suspect 的两头。这些取值笔者在 6.9.1 源码的 `qremoteobjectreplica.h` 里核对过，本机 6.12.0 的头文件是一致的写法。Valid 是副本连上了源端、初始数据也到了，Suspect 是连接断了、副本进入怀疑的状态。配套的查询是 `isReplicaValid()`，界面的提示咱们就挂在 Valid 和 Suspect 的两头。

模块的授权笔者在 Qt 文档的模块页上核对过，模块页给的选项是商业许可、LGPL-3.0 或 GPL-2.0，您装包时按自己的发行包再核对。实验里用的动态副本走 `acquireDynamic()`，它不用编译器生成的副本类，咱们打印属性时拿 `property()` 读，两头都用的是运行时的名字。

## 同一进程里把源端弄下线

源端这边咱们起一个 `QRemoteObjectHost`，挂一个带属性的 `PingSource` 对象，地址用咱们挑的 `local:netlab-ro` 这样的本地套接字名：

```cpp
host_ = new QRemoteObjectHost(this);
host_->setHostUrl(QUrl(QStringLiteral("local:netlab-ro")));
host_->enableRemoting(source_, QStringLiteral("PingSource"));
```

副本这边咱们用 `QRemoteObjectNode` 连同一个地址，再由 `acquireDynamic()` 拿回咱们要的 `QRemoteObjectReplica*`，它的 `stateChanged` 信号咱们接进打印：

```cpp
node_ = new QRemoteObjectNode(this);
node_->connectToNode(QUrl(QStringLiteral("local:netlab-ro")));
replica_ = node_->acquireDynamic(QStringLiteral("PingSource"));
connect(replica_, &QRemoteObjectReplica::stateChanged, this,
        [this](int state, int oldState) { logReplicaState(state, oldState); });
```

下线的动作咱们做得干脆，您把 `source_` 和 `host_` 各自删掉，本地套接字的服务端就没了，客户端那头的连接跟着断。过几秒咱们新建 host 和 source，咱们重新调一遍 `enableRemoting()`，副本那头咱们不加任何代码，看它自己回不回来的。

## 输出对出来的一条状态线

本篇的代码笔者在 Qt 6.12.0（Linux）上编译运行过，`QT_QPA_PLATFORM=offscreen`，输出是程序自己打印的，状态名是笔者按枚举值翻译过来的：

```text
source online: host local:netlab-ro
replica state: Uninitialized -> Valid, isReplicaValid=true
replica interval=5 reachable=true
source going offline: deleting host and source
replica state: Valid -> Suspect, isReplicaValid=false
while suspect, replica interval reads 5
source online: host local:netlab-ro
replica state: Suspect -> Valid, isReplicaValid=true
replica interval=5 reachable=true
final replica isReplicaValid=true
```

输出的每一段咱们逐段读。副本上线的时候从 Uninitialized 直接走到了 Valid，属性的初值也跟着到了。源端被咱们一删，状态从 Valid 走到了 Suspect，`isReplicaValid()` 翻成了 false，这个时候副本手里的属性读出来还是旧值 5，数据是没有消失的，只是没人替它担保了。源端回来之后的那几秒里，咱们没动副本一行代码，它自己从 Suspect 走回了 Valid，重连这件事是 Qt Remote Objects 替咱们做的。

> 配图待制作：咱们看到的副本状态转换图，标出 Valid、Suspect 与属性旧值的关系（对照：源端下线前后您读到的 isReplicaValid）

## 界面的提示挂在状态上

提示的写法笔者不敢替您编数字，能给您的是实验里的观察。Suspect 期间属性读的是旧值，所以界面把旧值继续摆出来不算错，错的是不说明来历。您的状态栏在 `logReplicaState()` 里跟着改文案，Valid 的时候写“实时”，Suspect 的时候写“远端暂时连不上，下面是最后一次的数值”，用户就知道手里的数是几点的了。等它自己走回 Valid 的时候，您的文案跟着翻回实时，您一行重连代码都不用写。

退出怎么收尾，咱们只敢写本机的实况。笔者本机的 Qt 是 6.12.0（Linux），窗口对象按默认的析构次序直接退出去，进程就在收尾的时候段错误收场了，咱们看到的退出码是 139。换成您把副本 `deleteLater()` 掉、等一拍再把节点 `deleteLater()` 掉，退出码就是干净的 0。评审的机器上结果却是反过来的，同样的顺序析构拿到的是 134，直接退出反而干净，这个结果评审走查员如实报给了咱们。退出行为跟着您工程里的持有结构、删除时机和版本环境走，没有普适的次序可言，您按自己工程里的持有关系核对，咱们这个单机的观察您不必替咱们推广。

到这里的时候，这一卷的路咱们走完了。从 `QNetworkAccessManager` 的一次请求，到弱网下的进度与超时，到证书错误的解释，到 TCP 的消息边界和 UDP 的设备发现，到 WebSocket 的推送与恢复，再到这几篇的本地测试服务、本地接口、网页内容的限制、页面桥的收窄和远端对象的掉线，您手里的 net-lab 工程一路跟着长。网络这一层的活，就是把对方什么时候说话、说的算不算数，变成您代码里的判断，剩下的题目在设备连接和数据落库那两卷里接着等您。

## 官方文档参考

- [Qt 文档 · Qt Remote Objects](https://doc.qt.io/qt-6/qtremoteobjects-index.html)：模块说明、CMake 接入方式与授权条款，笔者打开核对过。
