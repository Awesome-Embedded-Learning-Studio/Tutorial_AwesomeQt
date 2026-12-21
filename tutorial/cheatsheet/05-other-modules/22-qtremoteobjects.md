---
title: "Qt Remote Objects 速查"
description: "这张卡讲 .rep 文件怎么写、源端怎么发布、副本端怎么连和拿数据，笔者按用法逐个讲。"
classes:
  - QRemoteObjectHost
  - QRemoteObjectNode
  - QRemoteObjectReplica
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# Qt Remote Objects 速查

Qt Remote Objects 让您把一个 QObject 共享给别的进程，您在一头发布另一头使用，属性和信号的同步由模块代劳。笔者在本页按用法把它的 API 讲一遍，开头是接口文件和 CMake 的写法，往后依次是发布、连接、取副本和读改属性的写法。它的表现为什么会这样，笔者都放在了手册页里，本页您只看怎么用。

## 写一份 .rep 接口文件，挂进 CMake

接口由您写在 `.rep` 文件里，PROP 声明了属性，SIGNAL 声明了信号，SLOT 声明的是副本端可以远程调用的方法：

```cpp
class SensorData
{
    PROP(double temperature READONLY);
    PROP(QString status);
    SLOT(void reset());
};
```

CMake 里您用两个函数把它挂进构建，repc 在构建期生成了两头的头文件，源端和副本端各自引用属于自己的头文件：

```cmake
find_package(Qt6 REQUIRED COMPONENTS Core RemoteObjects)
qt_add_repc_sources(server sensordata.rep)   # 生成 rep_sensordata_source.h
qt_add_repc_replicas(client sensordata.rep)  # 生成 rep_sensordata_replica.h
target_link_libraries(server PRIVATE Qt6::Core Qt6::RemoteObjects)
```

生成的类名是您写的类名加后缀，源端的是 `SensorDataSimpleSource`，副本端的是 `SensorDataReplica`，每个属性还各配了一个 `Changed` 信号。

## 源端发布对象：QRemoteObjectHost

源端这边您要起一个主机节点，`setHostUrl()` 定了传输方式，`enableRemoting()` 把您的对象挂了上去，第二个参数是您的发布名：

```cpp
#include <QRemoteObjectHost>
#include "rep_sensordata_source.h"

QRemoteObjectHost hostNode;
hostNode.setHostUrl(QUrl(QStringLiteral("local:sensordata"))); // 跨机器改 tcp://0.0.0.0:5555
SensorDataSimpleSource sensor;
sensor.setTemperature(22.0);
hostNode.enableRemoting(&sensor, QStringLiteral("sensor"));
```

`local:名字` 走的是本机的 QLocalSocket，`tcp://地址:端口` 走的是网络。发布名是副本端找对象用的钥匙，同一个节点上发布多个对象的时候，您的名字要错开。您想收回一个对象，调了 `disableRemoting(&sensor)` 就行。

## 副本端连接并取副本：QRemoteObjectNode

副本端这边您要起一个节点连了过去，`acquire()` 按发布名把副本领了回来，返回的是普通指针，节点的生命周期管着它：

```cpp
#include <QRemoteObjectNode>
#include "rep_sensordata_replica.h"

QRemoteObjectNode node;
node.connectToNode(QUrl(QStringLiteral("local:sensordata")));
auto *sensor = node.acquire<SensorDataReplica>(QStringLiteral("sensor"));
QObject::connect(sensor, &SensorDataReplica::initialized, [] { /* 副本就绪 */ });
```

刚领回来的副本还是空的，源端的初始值传到了之后才可用，您接 `initialized()` 信号等它，或者调了 `sensor->waitForSource(3000)` 阻塞着等三秒。GUI 线程里您接信号就好，阻塞会把界面卡住的。

## 读属性、改属性、接变化

副本端的属性读起来和本地对象一样，可写属性您直接用 setter 改，变化的通知您就用 `Changed` 信号来接：

```cpp
double t = sensor->temperature();
sensor->setStatus(QStringLiteral("Alert")); // 异步送到源端
QObject::connect(sensor, &SensorDataReplica::temperatureChanged,
                 [](double v) { qDebug() << "温度" << v; });
```

READONLY 属性只有源端能改的，副本端那边没有公开的 setter。您在副本端写完属性别马上读，它要等源端的广播转回来了，`Changed` 信号到了再读才是新值。

## 调用源端的槽

`.rep` 里的 SLOT 在副本端是同名的方法，您调它就是把请求送到了源端，源端在槽的实现里干活：

```cpp
sensor->reset(); // 源端 SensorDataSimpleSource::reset() 被调
```

源端那边生成的是纯虚槽，您继承 `SensorDataSimpleSource` 把它补上了，槽里改属性的话所有的副本都会收到通知。返回值不是 `void` 的槽，副本端拿到的是 `QRemoteObjectPendingReply`，您接它的 `finished()` 信号取结果。

| 用法 | 入口 | 效果 |
| --- | --- | --- |
| 定义接口 | `.rep` 文件加 `qt_add_repc_sources` / `qt_add_repc_replicas` | 构建期生成两头的类 |
| 发布对象 | `QRemoteObjectHost::enableRemoting(obj, 名字)` | 对象按名字共享出去 |
| 定传输 | `setHostUrl(QUrl("local:x"))` 或 `tcp://地址:端口` | 本机走 QLocalSocket，跨机器走 TCP |
| 取副本 | `QRemoteObjectNode::acquire<T>(名字)` | 领回远程副本 |
| 等初始化 | `waitForSource(毫秒)` 或接 `initialized()` | 初始属性值到齐 |
| 收变化 | 连 `<属性>Changed` 信号 | 源端改值时收到通知 |
| 远程调槽 | 副本端调 `.rep` 里的 SLOT 同名方法 | 请求送到源端执行 |

## 另见

- [手册：Qt Remote Objects](/beginner/05-other-modules/22-qtremoteobjects)，生成的两个类、READONLY 属性和副本状态机的机制。
- [文档：QRemoteObjectNode（Qt 6）](https://doc.qt.io/qt-6/qremoteobjectnode.html)，[QRemoteObjectHost](https://doc.qt.io/qt-6/qremoteobjecthost.html)、[REPC 语法](https://doc.qt.io/qt-6/qtremoteobjects-repc.html)。
