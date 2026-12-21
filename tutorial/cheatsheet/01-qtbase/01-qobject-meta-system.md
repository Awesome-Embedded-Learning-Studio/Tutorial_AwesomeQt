---
title: "QObject 速查"
description: "QObject 怎么挂 parent、怎么声明 Q_OBJECT 和 Q_PROPERTY、怎么转类型、怎么读写动态属性、怎么遍历属性，笔者按用法逐个讲。"
classes:
  - QObject
current_status:
  title: 速查试稿待审
  detail: 笔者已按讲解的路数改写，正在打磨。
  variant: polishing
---

# QObject 速查

QObject 是 Qt 里几乎所有类的基类，您挂 parent、声明属性、转类型、查类名，用的都是它的函数。笔者在本页按用法把常用的 API 讲一遍，表现为什么会这样、哪一步会出事，笔者都放在手册页里，本页您只看怎么写。

## 创建，parent 参数一给就挂进对象树

您在构造函数里把 parent 传了进去，对象就归父对象管了，父对象销毁的时候它跟着被删，您不用写 delete：

```cpp
#include <QObject>

QObject *child = new QObject(parentObj);   // 挂进 parentObj 的对象树
const QObjectList &kids = parentObj->children();
child->setParent(nullptr);                 // 脱离对象树，之后您自己 delete
child->setObjectName("main-window");       // 起名，findChildren 按它找
```

`children()` 返回的是按创建次序排好的列表，您读它不用带参数。您调了 `setParent(nullptr)`，对象就脱离了父对象，挂在栈上的对象您也能这么摘出去。按名字找子对象您用 `findChild` 和 `findChildren`：

```cpp
QPushButton *okBtn = parentWidget->findChild<QPushButton *>("okButton");
QList<QLabel *> labels = parentWidget->findChildren<QLabel *>();
```

## Q_OBJECT 和 Q_PROPERTY 的标准写法

凡是继承了 QObject 又要用信号槽、属性或者元对象的类，您都要把 `Q_OBJECT` 写在类体的第一行：

```cpp
class TaskItem : public QObject
{
    Q_OBJECT
    Q_PROPERTY(QString title READ title WRITE setTitle NOTIFY titleChanged)
    Q_PROPERTY(int priority MEMBER m_priority NOTIFY priorityChanged)

public:
    QString title() const;
    void setTitle(const QString &title);

signals:
    void titleChanged();
    void priorityChanged();

private:
    int m_priority = 0;
};
```

笔者把它的三个键挨个讲，`READ` 和 `WRITE` 指定了读写函数，`NOTIFY` 指定了变更信号，三个键您都要在类里兑现。您想少写一遍读写函数的话，用 `MEMBER` 直接挂了成员变量，读写函数都省了，信号还得您自己发。继承 QObject 又写了拷贝的代码编译不过，QObject 把拷贝构造和赋值都删掉了，容器和参数里您放指针就好。

## qobject_cast，安全的向下转换

您手里有了一个 `QObject *`，想换回子类的指针，用的就是 `qobject_cast`，转换失败了就返回 `nullptr`，不会给您一个野指针：

```cpp
QObject *obj = new TaskItem("阅读官方文档", 3);
TaskItem *task = qobject_cast<TaskItem *>(obj);
if (task) {
    task->setCompleted(true);
}
delete obj;
```

目标类型要带了 `Q_OBJECT` 宏才算数，没带的编译器直接拦。从子类往基类转您直接赋值就行，cast 是多余的。

## setProperty 和 property，静态属性之外的动态属性

您调了 `setProperty` 写登记过的属性，走的是 `Q_PROPERTY` 那套，写了个没登记的名字就存成了动态属性，`property` 把两边的值都读得到了：

```cpp
TaskItem task("阅读官方文档", 3);
task.setProperty("priority", 0);          // 写登记过的属性
task.setProperty("assignee", "张三");     // 存成动态属性
QString who = task.property("assignee").toString();
qDebug() << task.dynamicPropertyNames();  // 只列动态的那批
task.setProperty("assignee", QVariant()); // 传无效值即删除
```

动态属性改了也没有 NOTIFY 信号，绑定和动画系统认不出它的，要通知的话您就老老实实用 `Q_PROPERTY` 声明。

## 遍历属性，metaObject 加 QMetaProperty

您想打印一个对象的所有属性，从 `metaObject()` 拿到了元对象，按下标逐个取了 `QMetaProperty`：

```cpp
const QMetaObject *meta = task.metaObject();
for (int i = 0; i < meta->propertyCount(); ++i) {
    QMetaProperty prop = meta->property(i);
    qDebug() << prop.name() << "=" << prop.read(&task);
}
```

`propertyCount()` 数的是整条继承链，QObject 的 `objectName` 也在里面。您想只要类里声明的那些，从 `propertyOffset()` 开始数就是了。类名您调 `metaObject()->className()` 就拿到了。

## 常用 API 速览

| 用途 | 函数 | 效果 |
| --- | --- | --- |
| 挂进对象树 | 构造传 `parent`、`setParent()` | 父对象销毁时自动删子对象 |
| 看子对象 | `children()`、`findChild`、`findChildren` | 按类型或名字找子对象 |
| 安全转换 | `qobject_cast<T *>(obj)` | 失败返回 `nullptr` |
| 类名 | `metaObject()->className()` | 返回 `"TaskItem"` 这样的名字 |
| 读写属性 | `setProperty()`、`property()` | 登记过的走 `Q_PROPERTY`，没登记的存成动态属性 |
| 列动态属性 | `dynamicPropertyNames()` | 只列 `setProperty` 加的那批 |
| 数属性 | `propertyCount()`、`propertyOffset()` | 含基类，跳过基类从 offset 开始 |

## 另见

- [手册：QObject](/beginner/01-qtbase/01-qobject-meta-system)，对象树的删除次序、Q_OBJECT 展开出的内容、动态属性的存储位置。
- [文档：QObject（Qt 6）](https://doc.qt.io/qt-6/qobject.html)，[The Property System（Qt 6）](https://doc.qt.io/qt-6/properties.html)。
